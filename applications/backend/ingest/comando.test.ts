import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SequenciaComandos, ehValorVentilacao, montarComando } from './comando.ts';

test('monta o payload de grupo3/cmd do contrato, com ts em segundos', () => {
  assert.deepEqual(montarComando('esp32-t', 5, 'LIGAR', 1_792_500_100_999), {
    device_id: 'esp32-t',
    ts: 1_792_500_100,
    seq: 5,
    comando: 'VENTILACAO',
    valor: 'LIGAR',
  });
});

test('aceita só LIGAR e DESLIGAR', () => {
  assert.ok(ehValorVentilacao('LIGAR'));
  assert.ok(ehValorVentilacao('DESLIGAR'));
  for (const v of ['ligar', 'TALVEZ', '', null, undefined, 1]) assert.equal(ehValorVentilacao(v), false, String(v));
});

test('o seq dos comandos continua do maior cmd_seq conhecido', () => {
  const nova = new SequenciaComandos(null);
  assert.equal(nova.proximo(), 1);
  assert.equal(nova.proximo(), 2);
  const retomada = new SequenciaComandos(902);
  assert.equal(retomada.proximo(), 903);
});
