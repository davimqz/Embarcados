// Tópicos e formato das mensagens do painel (T4.6).
// A validação do contrato fica em contrato.ts (T3.1); o histórico vem do SQLite (banco.ts, T4.4).

import { TOPICOS } from '../comum/config.ts';
import { validar, type Payload } from './contrato.ts';

// Tópicos que o frontend entende (applications/frontend/src/dados/tipos.ts). grupo3/ventilacao saiu da interface na T4.5.
export const TOPICOS_PAINEL = [TOPICOS.status, TOPICOS.telemetria, TOPICOS.evento, TOPICOS.alerta] as const;
export type TopicoPainel = (typeof TOPICOS_PAINEL)[number];

export type { Payload };

// O mesmo formato que o frontend recebe pelo WebSocket: tópico + payload do contrato, sem alteração.
export type Mensagem = { topico: TopicoPainel; payload: Payload };

export type Resultado = { ok: true; mensagem: Mensagem } | { ok: false; motivo: string };

export function ehDoPainel(topico: string): topico is TopicoPainel {
  return (TOPICOS_PAINEL as readonly string[]).includes(topico);
}

// Valida contra o contrato (contrato.ts) e aceita só os tópicos que o painel entende.
export function interpretar(topico: string, bruto: Buffer | string): Resultado {
  if (!ehDoPainel(topico)) return { ok: false, motivo: 'tópico fora do painel' };
  const v = validar(topico, bruto);
  if (!v.ok) return v;
  return { ok: true, mensagem: { topico, payload: v.payload } };
}
