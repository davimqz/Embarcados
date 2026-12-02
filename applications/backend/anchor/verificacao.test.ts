import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';

import { Banco, sha256 } from '../ingest/banco.ts';
import { validar } from '../ingest/contrato.ts';
import { METADATA_LABEL, metadataDoLote } from './ancoragem.ts';
import { Lotes } from './lotes.ts';
import { Verificador, lerMetadataLote, type LeitorMetadata } from './verificacao.ts';

const T0 = 1_795_000_000_000;

// Cadeia falsa: metadata por tx, como a Blockfrost devolveria em json_metadata.
class LeitorFalso implements LeitorMetadata {
  metadatas = new Map<string, unknown>();
  consultas = 0;
  falhar = false;
  async metadata(txHash: string, label: number): Promise<unknown | null> {
    this.consultas++;
    if (this.falhar) throw new Error('Blockfrost 503');
    assert.equal(label, METADATA_LABEL);
    return this.metadatas.get(txHash) ?? null;
  }
}

// Banco com 2 lotes de 3 leituras; o lote 1 ancorado (metadata no leitor falso), o 2 só fechado.
function abrir() {
  const pasta = mkdtempSync(join(tmpdir(), 'silo-verificacao-'));
  const caminho = join(pasta, 'silo.db');
  const banco = new Banco(caminho);
  for (let seq = 1; seq <= 6; seq++) {
    const texto = `{"device_id":"esp32-t","ts":${1795096305 + seq},"seq":${seq},"temperatura":23,"umidade":60,` +
      `"distancia_cm":10.3,"nivel_pct":19}`;
    const v = validar('grupo3/telemetria', Buffer.from(texto));
    assert.ok(v.ok);
    banco.gravar(v.topico, v.payload, Buffer.from(texto), T0);
  }
  const lotes = new Lotes(caminho, { maxLeituras: 3, maxEsperaMs: 60_000 });
  const [l1] = lotes.fecharProntos(T0);
  const tx = 'ab'.repeat(32);
  lotes.marcarEnviado(l1.id, tx, T0);
  lotes.marcarAncorado(l1.id, T0 + 20_000);
  const leitor = new LeitorFalso();
  leitor.metadatas.set(tx, JSON.parse(JSON.stringify(metadataDoLote(l1)))); // como volta do JSON da Blockfrost
  const sql = new Database(caminho); // "invasor" com acesso direto ao arquivo
  const limpar = () => {
    sql.close();
    lotes.fechar();
    banco.fechar();
    rmSync(pasta, { recursive: true, force: true });
  };
  return { lotes, leitor, sql, tx, l1, limpar };
}

test('lote íntegro: as três roots batem e o resultado traz a tx', async () => {
  const { lotes, leitor, tx, l1, limpar } = abrir();
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.ok(r);
  assert.equal(r.situacao, 'integro');
  assert.deepEqual(r.divergencias, []);
  assert.equal(r.recalculado.merkle_root, l1.merkle_root);
  assert.equal(r.onchain?.merkle_root, l1.merkle_root);
  assert.equal(r.recalculado.quantidade, 3);
  assert.equal(r.tx_hash, tx);
  limpar();
});

test('payload alterado sem refazer o hash: a root ainda bate, mas a leitura é apontada', async () => {
  const { lotes, leitor, sql, l1, limpar } = abrir();
  const alvo = l1.primeiro_id + 1;
  sql.prepare("UPDATE leituras SET payload = replace(payload, '\"temperatura\":23', '\"temperatura\":99') WHERE id = ?").run(alvo);
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.equal(r?.situacao, 'adulterado');
  assert.equal(r?.recalculado.merkle_root, l1.merkle_root);
  assert.deepEqual(r?.recalculado.hash_divergente, [alvo]);
  assert.deepEqual(r?.divergencias, [`payload alterado (não bate com o SHA-256 gravado): #${alvo}`]);
  limpar();
});

test('payload e hash alterados juntos: só a root on-chain denuncia', async () => {
  const { lotes, leitor, sql, l1, limpar } = abrir();
  const alvo = l1.primeiro_id + 1;
  const { payload } = sql.prepare('SELECT payload FROM leituras WHERE id = ?').get(alvo) as { payload: string };
  const novo = payload.replace('"temperatura":23', '"temperatura":99');
  sql.prepare('UPDATE leituras SET payload = ?, hash = ? WHERE id = ?').run(novo, sha256(novo), alvo);
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.equal(r?.situacao, 'adulterado');
  assert.deepEqual(r?.recalculado.hash_divergente, []);
  assert.deepEqual(r?.divergencias, ['root recalculada das leituras difere da on-chain']);
  limpar();
});

test('leitura apagada: quantidade e root divergem e o id aparece como apagado', async () => {
  const { lotes, leitor, sql, l1, limpar } = abrir();
  sql.prepare('DELETE FROM leituras WHERE id = ?').run(l1.primeiro_id + 1);
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.equal(r?.situacao, 'adulterado');
  assert.deepEqual(r?.divergencias, [
    '2 leitura(s) no banco, 3 on-chain',
    `leitura(s) apagada(s): #${l1.primeiro_id + 1}`,
    'root recalculada das leituras difere da on-chain',
  ]);
  limpar();
});

test('só o lote adulterado acusa: o vizinho continua íntegro', async () => {
  const { lotes, leitor, sql, l1, limpar } = abrir();
  const l2 = lotes.obter(2)!;
  const tx2 = 'ef'.repeat(32);
  lotes.marcarEnviado(l2.id, tx2, T0);
  lotes.marcarAncorado(l2.id, T0 + 40_000);
  leitor.metadatas.set(tx2, JSON.parse(JSON.stringify(metadataDoLote(lotes.obter(2)!))));
  sql.prepare('DELETE FROM leituras WHERE id = ?').run(l1.ultimo_id);
  const v = new Verificador(lotes, leitor);
  assert.equal((await v.verificar(l1.id))?.situacao, 'adulterado');
  assert.equal((await v.verificar(l2.id))?.situacao, 'integro');
  limpar();
});

test('banco reescrito por inteiro (leituras e root do lote): a cadeia ainda acusa', async () => {
  const { lotes, leitor, sql, l1, limpar } = abrir();
  sql.prepare('UPDATE leituras SET hash = ? WHERE id = ?').run('11'.repeat(32), l1.primeiro_id);
  const forjada = lotes.recalcular(l1).merkle_root;
  sql.prepare('UPDATE lotes SET merkle_root = ? WHERE id = ?').run(forjada, l1.id);
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.equal(r?.situacao, 'adulterado');
  assert.equal(r?.gravado.merkle_root, r?.recalculado.merkle_root);
  assert.deepEqual(r?.divergencias, [
    `payload alterado (não bate com o SHA-256 gravado): #${l1.primeiro_id}`,
    'root recalculada das leituras difere da on-chain',
    'root gravada no lote difere da on-chain',
  ]);
  limpar();
});

test('tx_hash trocado para uma tx sem a metadata do projeto: adulterado', async () => {
  const { lotes, leitor, sql, l1, limpar } = abrir();
  sql.prepare('UPDATE lotes SET tx_hash = ? WHERE id = ?').run('cd'.repeat(32), l1.id);
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.equal(r?.situacao, 'adulterado');
  assert.match(r?.divergencias[0] ?? '', /não existe ou não tem metadata/);
  limpar();
});

test('lote sem tx confirmada sai como não ancorado, sem consultar a cadeia', async () => {
  const { lotes, leitor, limpar } = abrir();
  const r = await new Verificador(lotes, leitor).verificar(2);
  assert.equal(r?.situacao, 'nao_ancorado');
  assert.equal(r?.onchain, null);
  assert.equal(leitor.consultas, 0);
  limpar();
});

test('Blockfrost fora ou sem chave: indisponível, sem acusar adulteração', async () => {
  const { lotes, leitor, l1, limpar } = abrir();
  leitor.falhar = true;
  const r = await new Verificador(lotes, leitor).verificar(l1.id);
  assert.equal(r?.situacao, 'indisponivel');
  assert.match(r?.erro ?? '', /503/);
  const semChave = await new Verificador(lotes, null).verificar(l1.id);
  assert.equal(semChave?.situacao, 'indisponivel');
  limpar();
});

test('metadata confirmada fica em cache; lote inexistente devolve undefined', async () => {
  const { lotes, leitor, l1, limpar } = abrir();
  const v = new Verificador(lotes, leitor);
  await v.verificar(l1.id);
  await v.verificar(l1.id);
  assert.equal(leitor.consultas, 1);
  assert.equal(await v.verificar(99), undefined);
  limpar();
});

test('metadata fora do formato é recusada com o motivo', () => {
  assert.match(lerMetadataLote(null) as string, /não é um objeto/);
  assert.match(lerMetadataLote({ sistema: 'outro' }) as string, /outro sistema/);
  assert.match(lerMetadataLote({ sistema: 'grupo3-silo', versao: 1, lote: 1 }) as string, /fora do formato/);
  const ok = lerMetadataLote({ sistema: 'grupo3-silo', versao: 1, lote: 1, leituras: [1, 3], quantidade: 3, merkle_root: 'a'.repeat(64) });
  assert.equal(typeof ok, 'object');
});
