// Servidor do painel (T4.6): assina os tópicos da placa no broker, valida cada mensagem contra o contrato (T3.1)
// grava todas as válidas no SQLite com o SHA-256 do payload bruto (T3.2) e repassa ao frontend as do painel.
// As inválidas são rejeitadas com o motivo no log e não são gravadas. O seq de cada placa e tópico é conferido (T3.3):
// buracos e reboots ficam no log e em ocorrencias_seq; duplicatas também, e não são gravadas nem repassadas.
//   WebSocket  /ws              → ao conectar, as mensagens recentes; depois, cada mensagem nova
//   REST       /api/mensagens   → ?desde=&ate=&topicos=a,b (ts em segundos UTC), a partir do SQLite (T4.4)
//   REST       /api/saude       → estado da conexão com o broker
// Cada mensagem vai como { topico, payload }, com o payload exatamente como a placa publicou.
//
// Uso: npm run servidor

import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import type { WebSocket } from 'ws';
import mqtt from 'mqtt';

import { BANCO_CAMINHO, MQTT_URL, SERVIDOR_PORTA, TOPICOS, agora } from '../comum/config.ts';
import { TOPICOS_PAINEL, ehDoPainel } from './arquivo.ts';
import { Banco, sha256 } from './banco.ts';
import { TOPICOS_INGEST, validar } from './contrato.ts';
import { ControleSeq, descrever } from './sequencia.ts';

const JANELA_RECENTE_S = 10 * 60; // a tela ao vivo mostra 10 min de leituras

const banco = new Banco(BANCO_CAMINHO);
console.log(`${agora()} [DB] Banco em ${BANCO_CAMINHO} (${banco.total} leitura(s) gravada(s))`);
const controleSeq = new ControleSeq();
const fluxos = banco.ultimasPorFluxo();
for (const f of fluxos) controleSeq.retomar(f.device_id, f.topico, f.seq, f.hash);
console.log(`${agora()} [SEQ] Retomado o último seq de ${fluxos.length} fluxo(s) (placa × tópico) do banco`);
const clientes = new Set<WebSocket>();

// --- MQTT ---
const mqttCliente = mqtt.connect(MQTT_URL, {
  clientId: `silo-painel-${Math.random().toString(16).slice(2, 8)}`,
  reconnectPeriod: 3000,
  connectTimeout: 10_000,
});

mqttCliente.on('connect', () => {
  console.log(`${agora()} [MQTT] Conectado a ${MQTT_URL}`);
  mqttCliente.subscribe([...TOPICOS_INGEST], { qos: 1 }, (erro) => {
    if (erro) console.log(`${agora()} [MQTT] Falha ao assinar: ${erro.message}`);
    else console.log(`${agora()} [MQTT] Assinado: ${TOPICOS_INGEST.join(', ')}`);
  });
});
mqttCliente.on('reconnect', () => console.log(`${agora()} [MQTT] Reconectando a ${MQTT_URL}...`));
mqttCliente.on('offline', () => console.log(`${agora()} [MQTT] Sem conexão com o broker`));
// Conexão recusada chega como AggregateError, com message vazia; o code (ex.: ECONNREFUSED) diz o motivo.
mqttCliente.on('error', (erro) =>
  console.log(`${agora()} [MQTT] Erro: ${erro.message || (erro as NodeJS.ErrnoException).code || erro.name}`));

mqttCliente.on('message', (topico, bruto, pacote) => {
  const v = validar(topico, bruto);
  if (!v.ok) {
    console.log(`${agora()} [MQTT] Rejeitada em ${topico} (${v.motivo}): ${bruto.toString().slice(0, 200)}`);
    return;
  }
  const recebidoEm = Date.now();
  const seq = Number.isInteger(v.payload.seq) ? (v.payload.seq as number) : null;
  const analise = controleSeq.analisar(v.payload.device_id, v.topico, seq, sha256(bruto));
  for (const o of analise.ocorrencias) {
    const retida = pacote.retain ? ' (mensagem retida)' : '';
    console.log(`${agora()} [SEQ] ${v.topico} ${v.payload.device_id}: ${descrever(o)}${retida}`);
    try {
      banco.registrarOcorrencia(v.topico, v.payload.device_id, o, recebidoEm);
    } catch (erro) {
      console.log(`${agora()} [DB] Falha ao registrar ocorrência de seq: ${(erro as Error).message}`);
    }
  }
  if (!analise.gravar) return; // duplicata: já está no banco e já foi ao painel
  try {
    const l = banco.gravar(v.topico, v.payload, bruto, recebidoEm);
    console.log(`${agora()} [DB] #${l.id} ${l.topico} seq=${l.seq ?? '-'} sha256=${l.hash.slice(0, 16)}…`);
  } catch (erro) {
    console.log(`${agora()} [DB] Falha ao gravar ${topico}: ${(erro as Error).message}`);
  }
  if (!ehDoPainel(v.topico)) {
    // Válida, mas o painel não mostra este tópico (grupo3/ventilacao, decisão 14 em aberto).
    console.log(`${agora()} [MQTT] ${topico} ${JSON.stringify(v.payload)} (válida; fora do painel)`);
    return;
  }
  const mensagem = { topico: v.topico, payload: v.payload };
  const texto = JSON.stringify(mensagem);
  console.log(`${agora()} [MQTT] ${topico} ${JSON.stringify(v.payload)} → ${clientes.size} painel(is)`);
  for (const ws of clientes) {
    if (ws.readyState === ws.OPEN) ws.send(texto);
  }
});

// --- HTTP / WebSocket ---
const app = Fastify();
await app.register(websocket);

app.get('/ws', { websocket: true }, (ws) => {
  clientes.add(ws);
  const recentes = banco.recentes(JANELA_RECENTE_S, TOPICOS_PAINEL, [TOPICOS.status, TOPICOS.alerta]);
  console.log(`${agora()} [WS] Painel conectado (${clientes.size} aberto(s)); enviando ${recentes.length} mensagem(ns) recente(s)`);
  for (const m of recentes) ws.send(JSON.stringify(m));
  ws.on('close', () => {
    clientes.delete(ws);
    console.log(`${agora()} [WS] Painel desconectado (${clientes.size} aberto(s))`);
  });
});

app.get<{ Querystring: { desde?: string; ate?: string; topicos?: string } }>('/api/mensagens', async (req, res) => {
  const desde = Number(req.query.desde ?? 0);
  const ate = Number(req.query.ate ?? Math.floor(Date.now() / 1000));
  if (!Number.isFinite(desde) || !Number.isFinite(ate)) {
    return res.code(400).send({ erro: 'desde e ate devem ser números (segundos UTC)' });
  }
  // Só os tópicos que o painel entende, mesmo que o pedido traga outros.
  const pedidos = req.query.topicos ? req.query.topicos.split(',') : TOPICOS_PAINEL;
  return banco.consultar(desde, ate, pedidos.filter(ehDoPainel));
});

app.get('/api/saude', async () => ({
  broker: MQTT_URL,
  conectado: mqttCliente.connected,
  gravadas: banco.total,
  ocorrencias_seq: banco.totalOcorrencias,
  paineis: clientes.size,
}));

await app.listen({ port: SERVIDOR_PORTA, host: '127.0.0.1' });
console.log(`${agora()} [HTTP] Servidor do painel em http://localhost:${SERVIDOR_PORTA} (WebSocket em /ws)`);
