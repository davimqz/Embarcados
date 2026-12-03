import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Banco, sha256 } from './banco.ts';
import { validar } from './contrato.ts';

const TEL = '{"device_id":"esp32-t","ts":1795096305,"seq":7,"temperatura":23,"umidade":60,"distancia_cm":10.3,"nivel_pct":19}';

function gravarValida(banco: Banco, topico: string, texto: string, recebidoEm?: number) {
  const v = validar(topico, Buffer.from(texto));
  assert.ok(v.ok, `deveria aceitar: ${texto}`);
  return banco.gravar(v.topico, v.payload, Buffer.from(texto), recebidoEm);
}

test('sha256 de um payload fixo bate com o valor conhecido', () => {
  // echo -n 'abc' | sha256sum
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('hash gravado de um payload de telemetria fixo bate com o valor calculado fora do Node', () => {
  // printf '%s' "$TEL" | sha256sum
  const esperado = '51698c1d8abfb64f939cbab1378b050fdc8cd2654bf9ce744f80ee367e708406';
  assert.equal(sha256(TEL), esperado);
  const banco = new Banco(':memory:');
  assert.equal(gravarValida(banco, 'grupo3/telemetria', TEL).hash, esperado);
  banco.fechar();
});

test('grava tópico, device_id, seq, ts, recebimento, payload bruto e hash', () => {
  const banco = new Banco(':memory:');
  gravarValida(banco, 'grupo3/telemetria', TEL, 1795096306123);
  const [l] = banco.todas();
  assert.deepEqual(l, {
    id: 1,
    topico: 'grupo3/telemetria',
    device_id: 'esp32-t',
    seq: 7,
    ts: 1795096305,
    recebido_em: 1795096306123,
    payload: TEL,
    hash: sha256(TEL),
  });
  banco.fechar();
});

test('preserva o payload byte a byte, sem reformatar o JSON', () => {
  const banco = new Banco(':memory:');
  const torto = '{ "device_id" : "esp32-t", "ts":null,"seq":1,  "temperatura":23,"umidade":60,"distancia_cm":10.30,"nivel_pct":19 }';
  const l = gravarValida(banco, 'grupo3/telemetria', torto);
  assert.equal(banco.todas()[0].payload, torto);
  assert.equal(l.ts, null);
  banco.fechar();
});

test('status sem seq nem ts vira null nas colunas', () => {
  const banco = new Banco(':memory:');
  const l = gravarValida(banco, 'grupo3/status', '{"device_id":"esp32-t","status":"online"}');
  assert.equal(l.seq, null);
  assert.equal(l.ts, null);
  banco.fechar();
});

test('hash recalculado do banco bate; adulterar o payload é detectado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'silo-'));
  const caminho = join(dir, 'sub', 'teste.db'); // pasta inexistente: o banco cria sozinho
  try {
    const banco = new Banco(caminho);
    gravarValida(banco, 'grupo3/telemetria', TEL);
    gravarValida(banco, 'grupo3/telemetria', TEL.replace('"seq":7', '"seq":8'));
    assert.deepEqual(banco.conferirHashes(), []);
    banco.fechar();

    // Reabre o mesmo arquivo (persistiu) e altera uma linha por fora, como na demonstração do M5.
    const reaberto = new Banco(caminho);
    assert.equal(reaberto.total, 2);
    (reaberto as unknown as { db: { exec(sql: string): void } }).db
      .exec(`UPDATE leituras SET payload = replace(payload, '"temperatura":23', '"temperatura":99') WHERE id = 2`);
    assert.deepEqual(reaberto.conferirHashes().map((l) => l.id), [2]);
    reaberto.fechar();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('recusa bytes que não são UTF-8 válido em vez de gravar texto trocado', () => {
  const banco = new Banco(':memory:');
  const bytes = Buffer.concat([Buffer.from('{"device_id":"esp32-t","x":"'), Buffer.from([0xff]), Buffer.from('"}')]);
  assert.throws(() => banco.gravar('grupo3/status', { device_id: 'esp32-t' }, bytes));
  assert.equal(banco.total, 0);
  banco.fechar();
});

// --- Histórico do painel (T4.4) ---

const PAINEL = ['grupo3/status', 'grupo3/telemetria', 'grupo3/silo/evento', 'grupo3/alerta'];
const tel = (seq: number, ts: number | null) =>
  JSON.stringify({ device_id: 'esp32-t', ts, seq, temperatura: 23, umidade: 60, distancia_cm: 10.3, nivel_pct: 19 });
const STATUS = '{"device_id":"esp32-t","status":"online"}';
const ALERTA = '{"device_id":"esp32-t","ts":110,"seq":1,"alerta":"ATIVO","motivos":["UMIDADE"],"temperatura":23,"umidade":95}';
const VENT = '{"device_id":"esp32-t","ts":2001,"seq":1,"ventilacao":"DESLIGADA","cmd_seq":null}';

test('consulta por período usa o ts da placa, ou a chegada quando ts é null', () => {
  const banco = new Banco(':memory:');
  gravarValida(banco, 'grupo3/telemetria', tel(1, null), 1000_000);
  gravarValida(banco, 'grupo3/telemetria', tel(2, 2000), 2005_000);
  gravarValida(banco, 'grupo3/status', STATUS, 2010_000);
  assert.deepEqual(banco.consultar(0, 1500, PAINEL).map((m) => m.payload.seq), [1]);
  assert.deepEqual(banco.consultar(1500, 3000, ['grupo3/telemetria']).map((m) => m.payload.seq), [2]);
  assert.equal(banco.consultar(0, 3000, PAINEL).length, 3);
  banco.fechar();
});

test('consulta devolve o payload como a placa publicou e só os tópicos pedidos', () => {
  const banco = new Banco(':memory:');
  gravarValida(banco, 'grupo3/telemetria', TEL);
  gravarValida(banco, 'grupo3/ventilacao', VENT);
  const r = banco.consultar(0, 2_000_000_000, PAINEL);
  assert.deepEqual(r, [{ topico: 'grupo3/telemetria', payload: JSON.parse(TEL) }]);
  banco.fechar();
});

test('recentes traz a janela e o último status e alerta, mesmo antigos', () => {
  const banco = new Banco(':memory:');
  gravarValida(banco, 'grupo3/status', STATUS, 100_000);
  gravarValida(banco, 'grupo3/alerta', ALERTA);
  gravarValida(banco, 'grupo3/telemetria', tel(1, 120));
  gravarValida(banco, 'grupo3/telemetria', tel(2, 5000));
  const r = banco.recentes(600, PAINEL, ['grupo3/status', 'grupo3/alerta'], 5100);
  assert.deepEqual(r.map((m) => m.topico), ['grupo3/status', 'grupo3/alerta', 'grupo3/telemetria']);
  assert.equal(r[2]!.payload.seq, 2);
  banco.fechar();
});

test('recentes não repete o status que já está dentro da janela', () => {
  const banco = new Banco(':memory:');
  gravarValida(banco, 'grupo3/status', STATUS, 5050_000);
  gravarValida(banco, 'grupo3/telemetria', tel(1, 5060));
  const r = banco.recentes(600, PAINEL, ['grupo3/status', 'grupo3/alerta'], 5100);
  assert.deepEqual(r.map((m) => m.topico), ['grupo3/status', 'grupo3/telemetria']);
  banco.fechar();
});

test('histórico continua igual depois de fechar e reabrir o banco', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'silo-hist-'));
  try {
    const caminho = join(pasta, 'silo.db');
    let banco = new Banco(caminho);
    for (let i = 1; i <= 3; i++) gravarValida(banco, 'grupo3/telemetria', tel(i, 1000 + i));
    const antes = banco.consultar(0, 2000, PAINEL);
    banco.fechar();
    banco = new Banco(caminho);
    assert.deepEqual(banco.consultar(0, 2000, PAINEL), antes);
    assert.equal(antes.length, 3);
    banco.fechar();
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('maior cmd_seq confirmado em grupo3/ventilacao, ou null sem confirmação', () => {
  const banco = new Banco(':memory:');
  assert.equal(banco.maiorCmdSeq(), null);
  gravarValida(banco, 'grupo3/ventilacao', '{"device_id":"esp32-t","ts":null,"seq":1,"ventilacao":"DESLIGADA","cmd_seq":null}');
  assert.equal(banco.maiorCmdSeq(), null);
  gravarValida(banco, 'grupo3/ventilacao', '{"device_id":"esp32-t","ts":1796310395,"seq":2,"ventilacao":"LIGADA","cmd_seq":901}');
  gravarValida(banco, 'grupo3/ventilacao', '{"device_id":"esp32-t","ts":1796310399,"seq":3,"ventilacao":"DESLIGADA","cmd_seq":902}');
  assert.equal(banco.maiorCmdSeq(), 902);
  banco.fechar();
});
