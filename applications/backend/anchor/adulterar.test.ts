import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';

import { Banco, sha256 } from '../ingest/banco.ts';
import { validar } from '../ingest/contrato.ts';
import { alterarPayload } from './adulterar.ts';
import { Lotes } from './lotes.ts';

test('alterarPayload muda só o primeiro valor de sensor e mantém o JSON válido', () => {
  const p = '{"device_id":"esp32-t","ts":1795096306,"seq":7,"temperatura":23,"umidade":60}';
  const novo = alterarPayload(p);
  assert.equal(novo, '{"device_id":"esp32-t","ts":1795096306,"seq":7,"temperatura":24,"umidade":60}');
  assert.doesNotThrow(() => JSON.parse(novo));
  assert.equal(alterarPayload('{"device_id":"x","ts":1,"seq":2,"distancia_cm":10.3}'),
    '{"device_id":"x","ts":1,"seq":2,"distancia_cm":11.3}');
});

test('script copia o banco, adultera só a cópia e a verificação aponta a leitura', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'silo-adulterar-'));
  const origem = join(pasta, 'silo.db');
  const banco = new Banco(origem);
  for (let seq = 1; seq <= 3; seq++) {
    const texto = `{"device_id":"esp32-t","ts":${1795096305 + seq},"seq":${seq},"temperatura":23,"umidade":60,` +
      `"distancia_cm":10.3,"nivel_pct":19}`;
    const v = validar('grupo3/telemetria', Buffer.from(texto));
    assert.ok(v.ok);
    banco.gravar(v.topico, v.payload, Buffer.from(texto));
  }
  banco.fechar();
  const lotesOrigem = new Lotes(origem, { maxLeituras: 3, maxEsperaMs: 60_000 });
  const [lote] = lotesOrigem.fecharProntos();
  lotesOrigem.fechar();

  const rodar = (copia: string, acao: string) => execFileSync(process.execPath,
    ['anchor/adulterar.ts', origem, copia, acao, '2'], { encoding: 'utf8' });

  const c1 = join(pasta, 'payload.db');
  assert.match(rodar(c1, 'payload'), /hash não refeito/);
  const c2 = join(pasta, 'hash.db');
  rodar(c2, 'payload-e-hash');
  const c3 = join(pasta, 'apagar.db');
  rodar(c3, 'apagar');

  const recalc = (caminho: string) => {
    const l = new Lotes(caminho, { maxLeituras: 3, maxEsperaMs: 60_000 });
    const r = l.recalcular(lote);
    l.fechar();
    return r;
  };
  assert.deepEqual(recalc(origem), { quantidade: 3, merkle_root: lote.merkle_root, hash_divergente: [], faltando: [] });
  assert.deepEqual(recalc(c1).hash_divergente, [2]);
  assert.equal(recalc(c1).merkle_root, lote.merkle_root);
  assert.notEqual(recalc(c2).merkle_root, lote.merkle_root);
  assert.deepEqual(recalc(c2).hash_divergente, []);
  assert.deepEqual(recalc(c3).faltando, [2]);

  const db = new Database(c2, { readonly: true });
  const l2 = db.prepare('SELECT payload, hash FROM leituras WHERE id = 2').get() as { payload: string; hash: string };
  db.close();
  assert.equal(l2.hash, sha256(l2.payload));
  assert.match(l2.payload, /"temperatura":24/);

  // Não sobrescreve a cópia nem aceita a origem como destino.
  assert.throws(() => rodar(c1, 'apagar'));
  assert.throws(() => rodar(origem, 'apagar'));
  rmSync(pasta, { recursive: true, force: true });
});
