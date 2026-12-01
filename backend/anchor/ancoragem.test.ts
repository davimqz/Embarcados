import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Banco } from '../ingest/banco.ts';
import { validar } from '../ingest/contrato.ts';
import { Ancoragem, METADATA_LABEL, mensagemDe, metadataDoLote, type Cadeia, type MetadataLote } from './ancoragem.ts';
import { configDoAmbiente } from './cardano.ts';
import { Lotes } from './lotes.ts';

const MIN = 60_000;
const T0 = 1_795_000_000_000;

// Cadeia falsa: guarda o que foi enviado; a tx só "entra em bloco" quando o teste manda.
class CadeiaFalsa implements Cadeia {
  enviadas: { label: number; metadata: MetadataLote; txHash: string }[] = [];
  blocos = new Map<string, number>();
  falharEnvio = false;
  falharConsulta = false;

  async enviar(label: number, metadata: MetadataLote): Promise<string> {
    if (this.falharEnvio) throw new Error('rede fora');
    const txHash = `tx${this.enviadas.length + 1}`.padEnd(64, '0');
    this.enviadas.push({ label, metadata, txHash });
    return txHash;
  }

  async confirmacao(txHash: string): Promise<number | null> {
    if (this.falharConsulta) throw new Error('Blockfrost 500');
    return this.blocos.get(txHash) ?? null;
  }
}

// Banco com `n` lotes fechados de 2 leituras cada.
function abrir(n: number) {
  const pasta = mkdtempSync(join(tmpdir(), 'silo-ancoragem-'));
  const caminho = join(pasta, 'silo.db');
  const banco = new Banco(caminho);
  const limites = { maxLeituras: 2, maxEsperaMs: 5 * MIN };
  for (let seq = 1; seq <= 2 * n; seq++) {
    const texto = `{"device_id":"esp32-t","ts":${1795096305 + seq},"seq":${seq},"temperatura":23,"umidade":60,` +
      `"distancia_cm":10.3,"nivel_pct":19}`;
    const v = validar('grupo3/telemetria', Buffer.from(texto));
    assert.ok(v.ok);
    banco.gravar(v.topico, v.payload, Buffer.from(texto), T0);
  }
  let lotes = new Lotes(caminho, limites);
  assert.equal(lotes.fecharProntos(T0).length, n);
  const cadeia = new CadeiaFalsa();
  const reabrir = () => {
    lotes.fechar();
    lotes = new Lotes(caminho, limites);
    return lotes;
  };
  const limpar = () => {
    lotes.fechar();
    banco.fechar();
    rmSync(pasta, { recursive: true, force: true });
  };
  return { lotes: () => lotes, cadeia, reabrir, limpar };
}

test('metadata leva só root, intervalo e quantidade, com strings de até 64 bytes', () => {
  const { lotes, limpar } = abrir(1);
  const [lote] = lotes().todos();
  const meta = metadataDoLote(lote);
  assert.deepEqual(meta, {
    sistema: 'grupo3-silo', versao: 1, lote: lote.id,
    leituras: [lote.primeiro_id, lote.ultimo_id], quantidade: 2, merkle_root: lote.merkle_root,
  });
  for (const v of Object.values(meta)) if (typeof v === 'string') assert.ok(Buffer.byteLength(v) <= 64);
  limpar();
});

test('envia um lote por vez e só manda o próximo depois do bloco', async () => {
  const { lotes, cadeia, limpar } = abrir(2);
  const anc = new Ancoragem(lotes(), cadeia);

  const e1 = await anc.passo(T0);
  assert.deepEqual(e1.map((e) => e.tipo), ['enviado']);
  assert.equal(cadeia.enviadas[0].label, METADATA_LABEL);
  assert.equal(cadeia.enviadas[0].metadata.lote, 1);
  assert.equal(lotes().todos()[0].tx_hash, cadeia.enviadas[0].txHash);
  assert.equal(lotes().todos()[0].ancorado_em, null);

  // Sem bloco: espera e não envia o lote 2.
  assert.deepEqual((await anc.passo(T0 + MIN)).map((e) => e.tipo), ['aguardando']);
  assert.equal(cadeia.enviadas.length, 1);

  // Bloco chega: marca o 1 e só envia o 2 no passo seguinte.
  cadeia.blocos.set(cadeia.enviadas[0].txHash, T0 + 30_000);
  assert.deepEqual((await anc.passo(T0 + 2 * MIN)).map((e) => e.tipo), ['ancorado']);
  assert.equal(cadeia.enviadas.length, 1);
  assert.deepEqual((await anc.passo(T0 + 2 * MIN + 20_000)).map((e) => e.tipo), ['enviado']);
  const [l1, l2] = lotes().todos();
  assert.equal(l1.ancorado_em, T0 + 30_000);
  assert.equal(l2.tx_hash, cadeia.enviadas[1].txHash);

  cadeia.blocos.set(cadeia.enviadas[1].txHash, T0 + 3 * MIN);
  assert.deepEqual((await anc.passo(T0 + 4 * MIN)).map((e) => e.tipo), ['ancorado']);
  assert.deepEqual(await anc.passo(T0 + 5 * MIN), []);
  limpar();
});

test('falha de envio deixa o lote na fila e tenta de novo no próximo passo', async () => {
  const { lotes, cadeia, limpar } = abrir(1);
  const anc = new Ancoragem(lotes(), cadeia);
  cadeia.falharEnvio = true;
  const [falha] = await anc.passo(T0);
  assert.equal(falha.tipo, 'falha');
  assert.equal(lotes().todos()[0].tx_hash, null);

  cadeia.falharEnvio = false;
  assert.deepEqual((await anc.passo(T0 + MIN)).map((e) => e.tipo), ['enviado']);
  limpar();
});

test('falha ao consultar a tx não muda o estado', async () => {
  const { lotes, cadeia, limpar } = abrir(1);
  const anc = new Ancoragem(lotes(), cadeia);
  await anc.passo(T0);
  cadeia.falharConsulta = true;
  assert.deepEqual((await anc.passo(T0 + 20 * MIN)).map((e) => e.tipo), ['falha']);
  assert.equal(lotes().todos()[0].tx_hash, cadeia.enviadas[0].txHash);
  limpar();
});

test('tx que não entra em bloco no prazo volta para a fila e é reenviada', async () => {
  const { lotes, cadeia, limpar } = abrir(1);
  const anc = new Ancoragem(lotes(), cadeia, 10 * MIN);
  await anc.passo(T0);
  assert.deepEqual((await anc.passo(T0 + 10 * MIN)).map((e) => e.tipo), ['aguardando']);
  assert.deepEqual((await anc.passo(T0 + 11 * MIN)).map((e) => e.tipo), ['expirado']);
  assert.equal(lotes().todos()[0].tx_hash, null);
  assert.deepEqual((await anc.passo(T0 + 12 * MIN)).map((e) => e.tipo), ['enviado']);
  assert.equal(cadeia.enviadas.length, 2);
  limpar();
});

test('reiniciar o serviço com tx em voo não reenvia o lote', async () => {
  const { lotes, cadeia, reabrir, limpar } = abrir(1);
  await new Ancoragem(lotes(), cadeia).passo(T0);
  const anc = new Ancoragem(reabrir(), cadeia);
  assert.deepEqual((await anc.passo(T0 + MIN)).map((e) => e.tipo), ['aguardando']);
  cadeia.blocos.set(cadeia.enviadas[0].txHash, T0 + 2 * MIN);
  assert.deepEqual((await anc.passo(T0 + 3 * MIN)).map((e) => e.tipo), ['ancorado']);
  assert.equal(cadeia.enviadas.length, 1);
  limpar();
});

test('passos sobrepostos não enviam duas vezes', async () => {
  const { lotes, cadeia, limpar } = abrir(2);
  const anc = new Ancoragem(lotes(), cadeia);
  const [a, b] = await Promise.all([anc.passo(T0), anc.passo(T0)]);
  assert.equal(a.length + b.length, 1);
  assert.equal(cadeia.enviadas.length, 1);
  limpar();
});

test('configuração aponta o que falta no .env', () => {
  assert.deepEqual(configDoAmbiente({}), { faltando: ['BLOCKFROST_PROJECT_ID', 'CARDANO_MNEMONICO'] });
  assert.deepEqual(configDoAmbiente({ BLOCKFROST_PROJECT_ID: 'preprodX', CARDANO_MNEMONICO: ' a b ' }),
    { blockfrostProjectId: 'preprodX', mnemonico: 'a b' });
});

test('erro que não é Error vira texto legível no evento', () => {
  assert.equal(mensagemDe(new Error('sem saldo')), 'sem saldo');
  assert.equal(mensagemDe('BadInputsUTxO'), 'BadInputsUTxO');
  assert.equal(mensagemDe({ status: 400, data: 'x' }), '{"status":400,"data":"x"}');
  assert.equal(mensagemDe(undefined), 'undefined');
  assert.ok(mensagemDe('a'.repeat(500)).length <= 301);
});
