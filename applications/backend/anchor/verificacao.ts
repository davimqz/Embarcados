// Verificação de um lote contra a root on-chain (T5.4).
// Compara três coisas:
//   - a root recalculada AGORA com as leituras que estão na tabela `leituras` (Lotes.recalcular);
//   - a root gravada na tabela `lotes` quando o lote fechou;
//   - a root da metadata da transação na Cardano Preprod (label METADATA_LABEL, docs/arquitetura.md §6).
// O lote só é íntegro se as três baterem e se a quantidade e o intervalo de ids também baterem com os da metadata.
// Quando dá, a divergência aponta a leitura (T5.5): payload que não bate com o próprio hash, ou id apagado.
// A cadeia é a fonte de verdade: o banco pode ter sido alterado inteiro (leituras e lotes), a transação não.

import { METADATA_LABEL, mensagemDe, type MetadataLote } from './ancoragem.ts';
import type { Lote, Lotes, Recalculo } from './lotes.ts';

export type Situacao =
  | 'integro'       // as roots e a quantidade batem com a metadata on-chain
  | 'adulterado'    // alguma coisa no banco não bate com a metadata on-chain
  | 'nao_ancorado'  // o lote ainda não tem transação confirmada: nada a comparar
  | 'indisponivel'; // não deu para consultar a cadeia (Blockfrost fora do ar ou chave ausente)

export type ResultadoVerificacao = {
  lote: number;
  situacao: Situacao;
  intervalo: [number, number];
  recalculado: Recalculo; // a partir das leituras atuais
  gravado: { merkle_root: string | null; quantidade: number };     // na tabela lotes, ao fechar
  onchain: MetadataLote | null;
  tx_hash: string | null;
  ancorado_em: number | null;
  divergencias: string[];
  erro?: string;
  verificado_em: number;
};

// O que a verificação precisa da blockchain: a metadata do label do projeto numa tx, ou null se a tx não existe ou
// não tem esse label. Falha de rede lança.
export interface LeitorMetadata {
  metadata(txHash: string, label: number): Promise<unknown | null>;
}

// Confere o formato da metadata lida da cadeia; devolve o motivo se não for de um lote deste sistema.
export function lerMetadataLote(bruta: unknown): MetadataLote | string {
  if (typeof bruta !== 'object' || bruta === null) return 'metadata não é um objeto';
  const m = bruta as Record<string, unknown>;
  if (m.sistema !== 'grupo3-silo') return `metadata de outro sistema (${JSON.stringify(m.sistema)})`;
  if (m.versao !== 1) return `versão de metadata desconhecida (${JSON.stringify(m.versao)})`;
  const l = m.leituras;
  if (!Number.isInteger(m.lote) || !Number.isInteger(m.quantidade) || !Array.isArray(l) || l.length !== 2 ||
    !l.every(Number.isInteger) || typeof m.merkle_root !== 'string' || !/^[0-9a-f]{64}$/.test(m.merkle_root)) {
    return 'metadata com campos faltando ou fora do formato';
  }
  return {
    sistema: m.sistema, versao: m.versao, lote: m.lote as number,
    leituras: [l[0], l[1]], quantidade: m.quantidade as number, merkle_root: m.merkle_root,
  };
}

function listaIds(ids: number[]): string {
  const mostrar = ids.slice(0, 10).map((id) => `#${id}`).join(', ');
  return ids.length > 10 ? `${mostrar} e mais ${ids.length - 10}` : mostrar;
}

// Compara o lote (gravado e recalculado) com a metadata on-chain. Função pura: base dos testes.
export function comparar(lote: Lote, recalculado: ResultadoVerificacao['recalculado'], onchain: MetadataLote): string[] {
  const d: string[] = [];
  if (onchain.lote !== lote.id) d.push(`a metadata é do lote #${onchain.lote}, não do #${lote.id}`);
  if (onchain.leituras[0] !== lote.primeiro_id || onchain.leituras[1] !== lote.ultimo_id) {
    d.push(`intervalo on-chain ${onchain.leituras[0]}–${onchain.leituras[1]}, no banco ${lote.primeiro_id}–${lote.ultimo_id}`);
  }
  if (recalculado.quantidade !== onchain.quantidade) {
    d.push(`${recalculado.quantidade} leitura(s) no banco, ${onchain.quantidade} on-chain`);
  }
  // Ids apagados só são certos se o intervalo estava completo quando o lote fechou (a quantidade on-chain diz isso).
  if (onchain.quantidade === lote.ultimo_id - lote.primeiro_id + 1 && recalculado.faltando.length) {
    d.push(`leitura(s) apagada(s): ${listaIds(recalculado.faltando)}`);
  }
  if (recalculado.hash_divergente.length) {
    d.push(`payload alterado (não bate com o SHA-256 gravado): ${listaIds(recalculado.hash_divergente)}`);
  }
  if (recalculado.merkle_root !== onchain.merkle_root) d.push('root recalculada das leituras difere da on-chain');
  if (lote.merkle_root !== onchain.merkle_root) d.push('root gravada no lote difere da on-chain');
  return d;
}

export class Verificador {
  private readonly lotes: Lotes;
  private readonly leitor: LeitorMetadata | null;
  // A metadata de uma tx confirmada não muda: guarda para não consultar a Blockfrost a cada verificação.
  private readonly cache = new Map<string, MetadataLote>();

  // leitor null: Blockfrost não configurada; todo lote ancorado sai como 'indisponivel'.
  constructor(lotes: Lotes, leitor: LeitorMetadata | null) {
    this.lotes = lotes;
    this.leitor = leitor;
  }

  // undefined se o lote não existe.
  async verificar(id: number, agoraMs = Date.now()): Promise<ResultadoVerificacao | undefined> {
    const lote = this.lotes.obter(id);
    if (!lote) return undefined;
    const recalculado = this.lotes.recalcular(lote);
    const base: ResultadoVerificacao = {
      lote: lote.id,
      situacao: 'nao_ancorado',
      intervalo: [lote.primeiro_id, lote.ultimo_id],
      recalculado,
      gravado: { merkle_root: lote.merkle_root, quantidade: lote.quantidade },
      onchain: null,
      tx_hash: lote.tx_hash,
      ancorado_em: lote.ancorado_em,
      divergencias: [],
      verificado_em: agoraMs,
    };
    if (!lote.tx_hash || lote.ancorado_em === null) return base;
    if (!this.leitor) return { ...base, situacao: 'indisponivel', erro: 'BLOCKFROST_PROJECT_ID ausente no .env' };

    let onchain = this.cache.get(lote.tx_hash);
    if (!onchain) {
      let bruta: unknown;
      try {
        bruta = await this.leitor.metadata(lote.tx_hash, METADATA_LABEL);
      } catch (erro) {
        return { ...base, situacao: 'indisponivel', erro: mensagemDe(erro) };
      }
      // O lote foi confirmado com esta tx; se ela não existe ou não tem a metadata, o tx_hash do banco foi trocado.
      if (bruta === null) {
        return { ...base, situacao: 'adulterado', divergencias: [`a tx do lote não existe ou não tem metadata no label ${METADATA_LABEL}`] };
      }
      const lida = lerMetadataLote(bruta);
      if (typeof lida === 'string') return { ...base, situacao: 'adulterado', divergencias: [lida] };
      onchain = lida;
      this.cache.set(lote.tx_hash, onchain);
    }

    const divergencias = comparar(lote, recalculado, onchain);
    return { ...base, onchain, divergencias, situacao: divergencias.length ? 'adulterado' : 'integro' };
  }
}
