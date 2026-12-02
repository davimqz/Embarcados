import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Banco } from '../ingest/banco.ts';
import { validar } from '../ingest/contrato.ts';
import { Lotes, type LimitesLote } from './lotes.ts';
import { merkleRoot } from './merkle.ts';

const MIN = 60_000;
const LIMITES: LimitesLote = { maxLeituras: 5, maxEsperaMs: 5 * MIN };

// Banco do ingest e Lotes do anchor em conexões separadas no mesmo arquivo, como em produção.
function abrir(limites = LIMITES) {
  const pasta = mkdtempSync(join(tmpdir(), 'silo-lotes-'));
  const caminho = join(pasta, 'silo.db');
  const banco = new Banco(caminho);
  const lotes = new Lotes(caminho, limites);
  let seq = 0;
  const gravar = (recebidoEm: number) => {
    seq += 1;
    const texto = `{"device_id":"esp32-t","ts":${1795096305 + seq},"seq":${seq},"temperatura":23,"umidade":60,` +
      `"distancia_cm":10.3,"nivel_pct":19}`;
    const v = validar('grupo3/telemetria', Buffer.from(texto));
    assert.ok(v.ok);
    return banco.gravar(v.topico, v.payload, Buffer.from(texto), recebidoEm).id;
  };
  const reabrir = () => {
    lotes.fechar();
    return new Lotes(caminho, limites);
  };
  const limpar = (l: Lotes) => {
    l.fechar();
    banco.fechar();
    rmSync(pasta, { recursive: true, force: true });
  };
  return { banco, lotes, gravar, reabrir, limpar };
}

test('cria a tabela lotes vazia e não fecha lote sem leituras', () => {
  const { lotes, limpar } = abrir();
  assert.deepEqual(lotes.fecharProntos(0), []);
  assert.deepEqual(lotes.todos(), []);
  limpar(lotes);
});

test('fecha por quantidade ao juntar maxLeituras pendentes', () => {
  const { lotes, gravar, limpar } = abrir();
  for (let i = 0; i < 4; i++) gravar(1000 + i);
  assert.deepEqual(lotes.fecharProntos(2000), [], '4 de 5, ainda dentro do tempo');
  gravar(1004);
  const [lote, ...resto] = lotes.fecharProntos(2000);
  assert.deepEqual(resto, []);
  assert.equal(lote.motivo, 'quantidade');
  assert.deepEqual([lote.primeiro_id, lote.ultimo_id, lote.quantidade, lote.fechado_em], [1, 5, 5, 2000]);
  assert.equal(lotes.pendentes, 0);
  limpar(lotes);
});

test('fecha por tempo quando a leitura pendente mais antiga espera maxEsperaMs', () => {
  const { lotes, gravar, limpar } = abrir();
  gravar(0);
  gravar(MIN);
  assert.deepEqual(lotes.fecharProntos(5 * MIN - 1), [], 'um milissegundo antes do limite');
  const [lote] = lotes.fecharProntos(5 * MIN);
  assert.equal(lote.motivo, 'tempo');
  assert.deepEqual([lote.primeiro_id, lote.ultimo_id, lote.quantidade], [1, 2, 2]);
  limpar(lotes);
});

test('um acúmulo grande vira vários lotes de quantidade e o resto espera o tempo', () => {
  const { lotes, gravar, limpar } = abrir();
  for (let i = 0; i < 12; i++) gravar(i);
  const fechados = lotes.fecharProntos(1000);
  assert.deepEqual(fechados.map((l) => [l.primeiro_id, l.ultimo_id, l.motivo]),
    [[1, 5, 'quantidade'], [6, 10, 'quantidade']]);
  assert.equal(lotes.pendentes, 2);
  const [ultimo] = lotes.fecharProntos(10 + 5 * MIN);
  assert.deepEqual([ultimo.primeiro_id, ultimo.ultimo_id, ultimo.motivo], [11, 12, 'tempo']);
  limpar(lotes);
});

test('toda leitura entra em exatamente um lote, sem buraco nem sobreposição, mesmo reiniciando', () => {
  const { lotes, gravar, reabrir, limpar } = abrir();
  let t = 0;
  for (let i = 0; i < 7; i++) gravar((t += 1000));
  lotes.fecharProntos(t);
  const reaberto = reabrir();
  for (let i = 0; i < 9; i++) gravar((t += 1000));
  reaberto.fecharProntos(t);
  reaberto.fecharProntos(t + 5 * MIN);

  const todos = reaberto.todos();
  assert.equal(todos[0].primeiro_id, 1);
  for (let i = 1; i < todos.length; i++) assert.equal(todos[i].primeiro_id, todos[i - 1].ultimo_id + 1);
  assert.equal(todos.at(-1)!.ultimo_id, 16);
  assert.equal(todos.reduce((n, l) => n + l.quantidade, 0), 16);
  assert.equal(reaberto.pendentes, 0);
  limpar(reaberto);
});

test('recusa limites inválidos', () => {
  assert.throws(() => new Lotes(':memory:', { maxLeituras: 0, maxEsperaMs: MIN }));
  assert.throws(() => new Lotes(':memory:', { maxLeituras: 5, maxEsperaMs: Number.NaN }));
});

test('lote fecha com a Merkle root dos hashes das suas leituras, em ordem de id', () => {
  const { banco, lotes, gravar, limpar } = abrir();
  for (let i = 0; i < 7; i++) gravar(i);
  const [lote] = lotes.fecharProntos(1000);
  const hashes = banco.todas().filter((l) => l.id >= 1 && l.id <= 5).map((l) => l.hash);
  assert.equal(lote.merkle_root, merkleRoot(hashes));
  assert.equal(lotes.todos()[0].merkle_root, lote.merkle_root, 'gravada na tabela');
  assert.deepEqual(lotes.recalcular(lote), { quantidade: 5, merkle_root: lote.merkle_root, hash_divergente: [], faltando: [] });
  limpar(lotes);
});

test('recalcular acusa leitura alterada ou apagada depois do fechamento', () => {
  const { lotes, gravar, limpar } = abrir();
  for (let i = 0; i < 5; i++) gravar(i);
  const [lote] = lotes.fecharProntos(1000);
  // Acesso direto ao banco, como faria quem adultera o arquivo (roteiro da T5.5).
  const db = (lotes as unknown as { db: import('better-sqlite3').Database }).db;
  db.prepare("UPDATE leituras SET hash = ? WHERE id = 3").run('0'.repeat(64));
  assert.notEqual(lotes.recalcular(lote).merkle_root, lote.merkle_root);
  db.prepare('DELETE FROM leituras WHERE id = 3').run();
  assert.equal(lotes.recalcular(lote).quantidade, 4);
  limpar(lotes);
});

test('preenche a root de lotes fechados antes da T5.2', () => {
  const { lotes, gravar, limpar } = abrir();
  for (let i = 0; i < 5; i++) gravar(i);
  const [lote] = lotes.fecharProntos(1000);
  const db = (lotes as unknown as { db: import('better-sqlite3').Database }).db;
  db.prepare('UPDATE lotes SET merkle_root = NULL').run();
  const [preenchido, ...resto] = lotes.preencherRootsFaltantes();
  assert.deepEqual(resto, []);
  assert.equal(preenchido.merkle_root, lote.merkle_root);
  assert.deepEqual(lotes.preencherRootsFaltantes(), [], 'segunda chamada não tem o que fazer');
  limpar(lotes);
});
