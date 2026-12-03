// Decide quando avisar o operador e monta o texto do aviso (T6.7, bônus do enunciado: alertas por app de mensagens).
//
// Entra só mensagem já validada pelo contrato (ingest/contrato.ts). Avisa em duas situações:
//   - grupo3/alerta mudou de estado (ATIVO ↔ NORMAL);
//   - grupo3/status mudou de estado (placa caiu pelo LWT ou voltou).
// Os dois tópicos são retidos. A mensagem retida que chega ao assinar só registra o estado conhecido, para o serviço
// não repetir o aviso a cada reinício; a exceção é um alerta ATIVO, avisado uma vez ao subir (o operador precisa
// saber que o silo já está em alerta). Repetição do mesmo estado (ex.: a placa reinicia e publica de novo o
// alerta com seq 1) não gera aviso.

import { TOPICOS } from '../comum/config.ts';

export type Aviso = { texto: string };

const FUSO = 'America/Recife';

// ts do contrato (segundos UTC, ou null sem NTP) → "03/12/2026, 14:05:09".
export function formatarHora(ts: unknown): string {
  if (typeof ts !== 'number') return 'sem horário (placa sem NTP)';
  return new Date(ts * 1000).toLocaleString('pt-BR', { timeZone: FUSO });
}

const NOME_MOTIVO: Record<string, string> = { TEMPERATURA: 'temperatura acima de 30 °C', UMIDADE: 'umidade acima de 70%' };

function leitura(p: Record<string, unknown>): string {
  const t = typeof p.temperatura === 'number' ? `${p.temperatura} °C` : '—';
  const u = typeof p.umidade === 'number' ? `${p.umidade}%` : '—';
  return `Temperatura: ${t} · Umidade: ${u}`;
}

export function textoAlerta(p: Record<string, unknown>, inicial = false): string {
  const linhas: string[] = [];
  if (p.alerta === 'ATIVO') {
    linhas.push(inicial ? '🚨 Silo em ALERTA (estado atual ao iniciar o notificador)' : '🚨 ALERTA no silo');
    const motivos = Array.isArray(p.motivos) ? p.motivos.map((m) => NOME_MOTIVO[String(m)] ?? String(m)) : [];
    if (motivos.length > 0) linhas.push(`Motivo: ${motivos.join(' e ')}`);
  } else {
    linhas.push('✅ Silo voltou ao NORMAL');
  }
  linhas.push(leitura(p), `Placa: ${String(p.device_id)}`, `Leitura: ${formatarHora(p.ts)}`);
  return linhas.join('\n');
}

export function textoStatus(p: Record<string, unknown>, recebidoEm: Date): string {
  const hora = recebidoEm.toLocaleString('pt-BR', { timeZone: FUSO });
  const titulo = p.status === 'offline' ? '⚠️ Placa do silo OFFLINE (sem conexão com o broker)' : '🔌 Placa do silo de volta ONLINE';
  return `${titulo}\nPlaca: ${String(p.device_id)}\nRecebido: ${hora}`;
}

export class Notificador {
  // Último estado conhecido por tópico e placa ("grupo3/alerta|esp32-…" → "ATIVO").
  private readonly estados = new Map<string, string>();

  avaliar(topico: string, p: Record<string, unknown>, retida: boolean, recebidoEm = new Date()): Aviso | null {
    let estado: string;
    if (topico === TOPICOS.alerta) estado = String(p.alerta);
    else if (topico === TOPICOS.status) estado = String(p.status);
    else return null;

    const chave = `${topico}|${String(p.device_id)}`;
    const anterior = this.estados.get(chave);
    this.estados.set(chave, estado);
    if (anterior === estado) return null;

    if (topico === TOPICOS.alerta) {
      // Primeira notícia da placa: só avisa se já estiver em alerta.
      if (anterior === undefined) return estado === 'ATIVO' ? { texto: textoAlerta(p, retida) } : null;
      return { texto: textoAlerta(p) };
    }
    // status: o retido só registra; ao vivo, avisa a primeira queda e qualquer mudança depois.
    if (anterior === undefined) return retida || estado === 'online' ? null : { texto: textoStatus(p, recebidoEm) };
    return { texto: textoStatus(p, recebidoEm) };
  }
}
