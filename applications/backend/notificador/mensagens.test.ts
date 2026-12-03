import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TOPICOS } from '../comum/config.ts';
import { Notificador, formatarHora, textoAlerta } from './mensagens.ts';

const ativo = {
  device_id: 'esp32-t',
  ts: 1_792_500_040,
  seq: 3,
  alerta: 'ATIVO',
  motivos: ['TEMPERATURA', 'UMIDADE'],
  temperatura: 31,
  umidade: 72,
};
const normal = { ...ativo, seq: 4, alerta: 'NORMAL', motivos: [], temperatura: 27, umidade: 60 };
const offline = { device_id: 'esp32-t', status: 'offline' };
const online = { device_id: 'esp32-t', status: 'online' };

test('avisa a entrada e a saída do alerta, sem repetir o mesmo estado', () => {
  const n = new Notificador();
  assert.equal(n.avaliar(TOPICOS.alerta, normal, false), null, 'primeiro NORMAL não avisa');
  assert.match(n.avaliar(TOPICOS.alerta, ativo, false)!.texto, /ALERTA no silo/);
  assert.equal(n.avaliar(TOPICOS.alerta, { ...ativo, seq: 1 }, false), null, 'reboot no mesmo estado não avisa');
  assert.match(n.avaliar(TOPICOS.alerta, normal, false)!.texto, /voltou ao NORMAL/);
});

test('alerta retido ATIVO ao subir avisa uma vez; NORMAL retido não avisa', () => {
  const n = new Notificador();
  assert.match(n.avaliar(TOPICOS.alerta, ativo, true)!.texto, /estado atual ao iniciar/);
  assert.equal(n.avaliar(TOPICOS.alerta, ativo, true), null, 'reconexão ao broker reentrega o retido: não repete');
  assert.equal(new Notificador().avaliar(TOPICOS.alerta, normal, true), null);
});

test('cada placa tem o seu estado', () => {
  const n = new Notificador();
  assert.ok(n.avaliar(TOPICOS.alerta, ativo, false));
  assert.ok(n.avaliar(TOPICOS.alerta, { ...ativo, device_id: 'esp32-outra' }, false));
});

test('avisa a queda da placa pelo LWT e a volta, mas não o status retido', () => {
  const n = new Notificador();
  assert.equal(n.avaliar(TOPICOS.status, online, true), null);
  assert.match(n.avaliar(TOPICOS.status, offline, false)!.texto, /OFFLINE/);
  assert.equal(n.avaliar(TOPICOS.status, offline, false), null);
  assert.match(n.avaliar(TOPICOS.status, online, false)!.texto, /ONLINE/);

  assert.equal(new Notificador().avaliar(TOPICOS.status, offline, true), null, 'offline retido ao subir não avisa');
  assert.match(new Notificador().avaliar(TOPICOS.status, offline, false)!.texto, /OFFLINE/, 'queda ao vivo avisa');
  assert.equal(new Notificador().avaliar(TOPICOS.status, online, false), null, 'online ao vivo como 1ª notícia não avisa');
});

test('ignora tópicos que não geram aviso', () => {
  assert.equal(new Notificador().avaliar(TOPICOS.telemetria, { device_id: 'x', temperatura: 40 }, false), null);
});

test('texto do alerta traz motivos, leitura, placa e hora de Recife', () => {
  const t = textoAlerta(ativo);
  assert.match(t, /Motivo: temperatura acima de 30 °C e umidade acima de 70%/);
  assert.match(t, /Temperatura: 31 °C · Umidade: 72%/);
  assert.match(t, /Placa: esp32-t/);
  assert.match(t, new RegExp(formatarHora(ativo.ts)));
  assert.match(textoAlerta({ ...normal, temperatura: null, ts: null }), /Temperatura: — .*\n.*\nLeitura: sem horário/);
});

test('formata o ts em segundos UTC no fuso de Recife (UTC-3)', () => {
  assert.equal(formatarHora(0), '31/12/1969, 21:00:00');
  assert.match(formatarHora(null), /sem horário/);
});
