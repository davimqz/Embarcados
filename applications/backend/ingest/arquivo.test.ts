import { test } from 'node:test';
import assert from 'node:assert/strict';

import { interpretar, type Mensagem } from './arquivo.ts';

const tel = (seq: number, ts: number | null) =>
  JSON.stringify({ device_id: 'esp32-t', ts, seq, temperatura: 23, umidade: 60, distancia_cm: 10.3, nivel_pct: 19 });

function msg(topico: string, texto: string): Mensagem {
  const r = interpretar(topico, texto);
  assert.ok(r.ok, `deveria aceitar: ${texto}`);
  return r.mensagem;
}

test('aceita telemetria do contrato sem alterar o payload', () => {
  const r = interpretar('grupo3/telemetria', tel(7, 1795096305));
  assert.ok(r.ok);
  assert.deepEqual(r.mensagem, { topico: 'grupo3/telemetria', payload: JSON.parse(tel(7, 1795096305)) });
});

test('aceita ts null (relógio ainda sem NTP) e status sem seq', () => {
  assert.ok(interpretar('grupo3/telemetria', tel(1, null)).ok);
  assert.ok(interpretar('grupo3/status', '{"device_id":"esp32-t","status":"offline"}').ok);
});

test('descarta JSON inválido, sem device_id, sem seq e tópico fora do painel', () => {
  assert.equal(interpretar('grupo3/telemetria', 'oi').ok, false);
  assert.equal(interpretar('grupo3/telemetria', '{"seq":1,"ts":null}').ok, false);
  assert.equal(interpretar('grupo3/alerta', '{"device_id":"x","ts":null}').ok, false);
  assert.equal(interpretar('grupo3/status', '{"device_id":"x","status":"talvez"}').ok, false);
  assert.equal(interpretar('grupo3/cmd', '{"device_id":"x","seq":1,"ts":null}').ok, false);
});
