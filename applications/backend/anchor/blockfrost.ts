// Acesso de leitura à Blockfrost (Cardano Preprod, ADR 0001), sem o Mesh SDK: o servidor do painel usa para a
// verificação dos lotes (T5.4) e não precisa da carteira. Só Preprod: a chave precisa começar com "preprod".

import type { LeitorMetadata } from './verificacao.ts';

export const BLOCKFROST_URL = 'https://cardano-preprod.blockfrost.io/api/v0';
export const EXPLORER_TX = 'https://preprod.cardanoscan.io/transaction/';

export class LeitorBlockfrost implements LeitorMetadata {
  private readonly projectId: string;

  constructor(projectId: string) {
    if (!projectId.startsWith('preprod')) {
      throw new Error('BLOCKFROST_PROJECT_ID não é de Preprod (deve começar com "preprod"); mainnet é proibida');
    }
    this.projectId = projectId;
  }

  // GET /txs/{hash}/metadata → [{ label: "3003", json_metadata: {...} }, ...]; 404 se a tx não existe.
  async metadata(txHash: string, label: number): Promise<unknown | null> {
    if (!/^[0-9a-f]{64}$/.test(txHash)) return null;
    const resposta = await fetch(`${BLOCKFROST_URL}/txs/${txHash}/metadata`, { headers: { project_id: this.projectId } });
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new Error(`Blockfrost respondeu ${resposta.status} ao ler a metadata de ${txHash}`);
    const itens = (await resposta.json()) as { label: string; json_metadata: unknown }[];
    return itens.find((i) => i.label === String(label))?.json_metadata ?? null;
  }
}
