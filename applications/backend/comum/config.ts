// Configuração lida do ambiente (.env, carregado pelo `node --env-file-if-exists`).

import { fileURLToPath } from 'node:url';

export const MQTT_URL = process.env.MQTT_URL ?? 'mqtt://localhost:1883';
export const GRUPO = process.env.GRUPO ?? '3';
export const BROKER_PORTA = Number(process.env.BROKER_PORTA ?? 1883);
export const SERVIDOR_PORTA = Number(process.env.SERVIDOR_PORTA ?? 3000);
// Arquivo SQLite do ingest (T3.2). Padrão: applications/backend/dados/silo.db, independente da pasta de onde se roda.
export const BANCO_CAMINHO = process.env.BANCO_CAMINHO ?? fileURLToPath(new URL('../dados/silo.db', import.meta.url));
// Lotes do serviço anchor (T5.1, decisão 9): fecha a cada N leituras ou T segundos de espera, o que vier primeiro.
export const LOTE_MAX_LEITURAS = Number(process.env.LOTE_MAX_LEITURAS ?? 50);
export const LOTE_MAX_SEGUNDOS = Number(process.env.LOTE_MAX_SEGUNDOS ?? 300);

// Contrato em docs/topicos-mqtt.md.
export const TOPICOS = {
  evento: `grupo${GRUPO}/silo/evento`,
  status: `grupo${GRUPO}/status`,
  telemetria: `grupo${GRUPO}/telemetria`,
  alerta: `grupo${GRUPO}/alerta`,
  cmd: `grupo${GRUPO}/cmd`,
  ventilacao: `grupo${GRUPO}/ventilacao`,
} as const;

// Horário no formato do log: 2026-10-27 14:05:09.
export function agora(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
    `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
