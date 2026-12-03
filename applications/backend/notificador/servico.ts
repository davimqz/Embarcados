// Serviço notificador (T6.7): assina grupo3/alerta e grupo3/status e avisa pelo Telegram quando o silo entra ou sai
// do alerta, ou quando a placa cai (LWT). Bônus do enunciado: "alertas por apps de mensagens instantâneas".
//
//   npm run notificador              → serviço (precisa de TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID no .env)
//   npm run notificador -- --chats   → lista os chats que falaram com o bot, para achar o TELEGRAM_CHAT_ID
//   npm run notificador -- --teste   → manda uma mensagem de teste e sai
//
// Não grava nada e não publica no broker: só lê os tópicos do contrato. Se o Telegram falhar, registra no log e segue.

import mqtt from 'mqtt';

import { MQTT_URL, TOPICOS, agora } from '../comum/config.ts';
import { validar } from '../ingest/contrato.ts';
import { Notificador } from './mensagens.ts';
import { chatsRecentes, enviarMensagem } from './telegram.ts';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID ?? '';
const args = process.argv.slice(2);

function sair(msg: string): never {
  console.error(`${agora()} [NOTIF] ${msg}`);
  process.exit(1);
}

if (!TOKEN) sair('Falta TELEGRAM_BOT_TOKEN no .env (crie o bot com o @BotFather; ver applications/backend/README.md).');

if (args.includes('--chats')) {
  const chats = await chatsRecentes(TOKEN).catch((e: Error) => sair(e.message));
  if (chats.length === 0) console.log('Nenhum chat recente. Mande qualquer mensagem ao bot (ou adicione-o a um grupo) e rode de novo.');
  for (const c of chats) console.log(`TELEGRAM_CHAT_ID=${c.id}   # ${c.nome}`);
  process.exit(0);
}

if (!CHAT_ID) sair('Falta TELEGRAM_CHAT_ID no .env (descubra com `npm run notificador -- --chats`).');

if (args.includes('--teste')) {
  await enviarMensagem(TOKEN, CHAT_ID, '🧪 Teste do notificador do silo (GRUPO3): o bot está configurado.').catch((e: Error) =>
    sair(e.message),
  );
  console.log(`${agora()} [NOTIF] Mensagem de teste enviada`);
  process.exit(0);
}

// --- serviço ---
const notificador = new Notificador();
const topicos = [TOPICOS.alerta, TOPICOS.status];
// Envios em fila, para os avisos chegarem na ordem em que aconteceram.
let fila: Promise<void> = Promise.resolve();

function avisar(texto: string): void {
  fila = fila.then(async () => {
    try {
      await enviarMensagem(TOKEN, CHAT_ID, texto);
      console.log(`${agora()} [NOTIF] Enviado: ${texto.split('\n')[0]}`);
    } catch (e) {
      console.log(`${agora()} [NOTIF] Falha ao enviar (${(e as Error).message}): ${texto.split('\n')[0]}`);
    }
  });
}

const cliente = mqtt.connect(MQTT_URL, {
  clientId: `silo-notificador-${Math.random().toString(16).slice(2, 8)}`,
  reconnectPeriod: 3000,
  connectTimeout: 10_000,
});

cliente.on('connect', () => {
  console.log(`${agora()} [MQTT] Conectado a ${MQTT_URL}`);
  cliente.subscribe(topicos, { qos: 1 }, (erro) => {
    if (erro) console.log(`${agora()} [MQTT] Falha ao assinar: ${erro.message}`);
    else console.log(`${agora()} [MQTT] Assinado: ${topicos.join(', ')}`);
  });
});
cliente.on('reconnect', () => console.log(`${agora()} [MQTT] Reconectando a ${MQTT_URL}...`));
cliente.on('offline', () => console.log(`${agora()} [MQTT] Sem conexão com o broker`));
cliente.on('error', (erro) => console.log(`${agora()} [MQTT] Erro: ${erro.message}`));

cliente.on('message', (topico, bruto, pacote) => {
  const v = validar(topico, bruto);
  if (!v.ok) {
    console.log(`${agora()} [MQTT] Ignorada em ${topico} (${v.motivo})`);
    return;
  }
  const aviso = notificador.avaliar(v.topico, v.payload, pacote.retain);
  const estado = v.payload.alerta ?? v.payload.status;
  console.log(`${agora()} [MQTT] ${topico} ${String(estado)}${pacote.retain ? ' (retida)' : ''}${aviso ? ' → aviso' : ''}`);
  if (aviso) avisar(aviso.texto);
});

process.on('SIGINT', () => {
  console.log(`${agora()} [NOTIF] Encerrando`);
  cliente.end(false, {}, () => process.exit(0));
});

console.log(`${agora()} [NOTIF] Notificador do silo: avisos pelo Telegram no chat ${CHAT_ID}`);
