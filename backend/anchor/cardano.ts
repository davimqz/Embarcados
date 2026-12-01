// Implementação real de `Cadeia` (ancoragem.ts): Cardano Preprod via Mesh SDK (monta e assina a tx) e Blockfrost
// (UTxOs, parâmetros, envio e consulta). ADR 0001. Só Preprod: a chave da Blockfrost precisa começar com "preprod".

import { BlockfrostProvider, MeshTxBuilder, MeshWallet } from '@meshsdk/core';

import type { Cadeia, MetadataLote } from './ancoragem.ts';

const BLOCKFROST_URL = 'https://cardano-preprod.blockfrost.io/api/v0';
export const EXPLORER_TX = 'https://preprod.cardanoscan.io/transaction/';

export type ConfigCardano = { blockfrostProjectId: string; mnemonico: string };

// Lê BLOCKFROST_PROJECT_ID e CARDANO_MNEMONICO do ambiente; devolve o que falta para a ancoragem ligar.
export function configDoAmbiente(env = process.env): ConfigCardano | { faltando: string[] } {
  const blockfrostProjectId = env.BLOCKFROST_PROJECT_ID?.trim() ?? '';
  const mnemonico = env.CARDANO_MNEMONICO?.trim() ?? '';
  const faltando = [
    ...(blockfrostProjectId ? [] : ['BLOCKFROST_PROJECT_ID']),
    ...(mnemonico ? [] : ['CARDANO_MNEMONICO']),
  ];
  return faltando.length ? { faltando } : { blockfrostProjectId, mnemonico };
}

export class CadeiaPreprod implements Cadeia {
  private readonly projectId: string;
  private readonly provedor: BlockfrostProvider;
  private readonly carteira: MeshWallet;
  readonly endereco: string;

  private constructor(projectId: string, provedor: BlockfrostProvider, carteira: MeshWallet, endereco: string) {
    this.projectId = projectId;
    this.provedor = provedor;
    this.carteira = carteira;
    this.endereco = endereco;
  }

  static async abrir(config: ConfigCardano): Promise<CadeiaPreprod> {
    if (!config.blockfrostProjectId.startsWith('preprod')) {
      throw new Error('BLOCKFROST_PROJECT_ID não é de Preprod (deve começar com "preprod"); mainnet é proibida');
    }
    const provedor = new BlockfrostProvider(config.blockfrostProjectId);
    const carteira = new MeshWallet({
      networkId: 0,
      fetcher: provedor,
      submitter: provedor,
      key: { type: 'mnemonic', words: config.mnemonico.split(/\s+/) },
    });
    await carteira.init();
    return new CadeiaPreprod(config.blockfrostProjectId, provedor, carteira, await carteira.getChangeAddress());
  }

  async enviar(label: number, metadata: MetadataLote): Promise<string> {
    const utxos = await this.carteira.getUtxos();
    if (utxos.length === 0) throw new Error(`carteira sem UTxO (pegar tADA no faucet): ${this.endereco}`);
    const semAssinatura = await new MeshTxBuilder({ fetcher: this.provedor })
      .metadataValue(label, metadata)
      .changeAddress(this.endereco)
      .selectUtxosFrom(utxos)
      .complete();
    const assinada = await this.carteira.signTx(semAssinatura);
    return this.carteira.submitTx(assinada);
  }

  async confirmacao(txHash: string): Promise<number | null> {
    const resposta = await fetch(`${BLOCKFROST_URL}/txs/${txHash}`, { headers: { project_id: this.projectId } });
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new Error(`Blockfrost respondeu ${resposta.status} ao consultar ${txHash}`);
    const tx = (await resposta.json()) as { block_time: number };
    return tx.block_time * 1000;
  }
}
