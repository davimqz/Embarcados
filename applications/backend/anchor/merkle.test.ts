import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sha256 } from '../ingest/banco.ts';
import { merkleRoot } from './merkle.ts';

// Folhas = SHA-256 de 'a'..'e'. Roots esperadas calculadas fora do Node, em Python (hashlib), com a mesma regra:
//   n = [bytes.fromhex(f) for f in folhas]
//   while len(n) > 1: n = [sha256(n[i] + n[i+1]) if i+1 < len(n) else n[i] for i in range(0, len(n), 2)]
const F = ['a', 'b', 'c', 'd', 'e'].map((s) => sha256(s));

test('lote com 1 leitura: a root é o próprio hash', () => {
  assert.equal(merkleRoot(F.slice(0, 1)), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
});

test('lote com 2 leituras: SHA-256 da concatenação dos bytes', () => {
  assert.equal(merkleRoot(F.slice(0, 2)), 'e5a01fee14e0ed5c48714f22180f25ad8365b53f9779f79dc4a3d7e93963f94a');
});

test('número ímpar de folhas: o último nó sobe sem ser duplicado', () => {
  assert.equal(merkleRoot(F.slice(0, 3)), '7075152d03a5cd92104887b476862778ec0c87be5c2fa1c0a90f87c49fad6eff');
  assert.equal(merkleRoot(F), 'd71f8983ad4ee170f8129f1ebcdd7440be7798d8e1c80420bf11f1eced610dba');
  // Com duplicação (estilo Bitcoin), [a, b, c] e [a, b, c, c] dariam a mesma root; aqui não.
  assert.notEqual(merkleRoot([F[0], F[1], F[2]]), merkleRoot([F[0], F[1], F[2], F[2]]));
});

test('qualquer mudança de conteúdo ou de ordem muda a root', () => {
  const base = merkleRoot(F);
  assert.notEqual(merkleRoot([F[1], F[0], ...F.slice(2)]), base, 'ordem trocada');
  assert.notEqual(merkleRoot([...F.slice(0, 4), sha256('E')]), base, 'uma folha alterada');
  assert.notEqual(merkleRoot(F.slice(0, 4)), base, 'uma folha a menos');
});

test('recusa lote vazio e folha que não é SHA-256 em hex minúsculo', () => {
  assert.throws(() => merkleRoot([]), /sem leituras/);
  assert.throws(() => merkleRoot([F[0].toUpperCase()]), /folha 0/);
  assert.throws(() => merkleRoot([F[0], 'abc']), /folha 1/);
});
