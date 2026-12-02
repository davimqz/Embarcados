// Ancoragem dos lotes na Cardano Preprod (T5.3, ADR 0001).
// Cada lote com Merkle root vira uma transação com a root na metadata (label METADATA_LABEL, formato em
// docs/arquitetura.md §6). Só a root e o intervalo de ids vão on-chain, nunca dado bruto (CLAUDE.md §3.4).
//
// Uma transação por vez: a próxima só sai depois de a anterior entrar num bloco, para não gastar duas vezes o mesmo
// UTxO da carteira. Estados de um lote:
//   tx_hash NULL                     → na fila
//   tx_hash preenchido, ancorado_em NULL → enviado, esperando bloco (se passar de `prazoMs`, volta para a fila)
//   ancorado_em preenchido           → ancorado
// Tudo fica no SQLite, então o serviço pode ser reiniciado no meio sem perder nem duplicar envio.

import type { Lote, Lotes } from './lotes.ts';

// Label livre (não é do registro CIP-10). "3003" lembra o GRUPO3; trocar exige atualizar docs/arquitetura.md §6.
export const METADATA_LABEL = 3003;
export const METADATA_VERSAO = 1;

export type MetadataLote = {
  sistema: string;
  versao: number;
  lote: number;
  leituras: [number, number];
  quantidade: number;
  merkle_root: string;
};

export function metadataDoLote(lote: Lote): MetadataLote {
  if (!lote.merkle_root) throw new Error(`lote #${lote.id} sem merkle_root`);
  return {
    sistema: 'grupo3-silo',
    versao: METADATA_VERSAO,
    lote: lote.id,
    leituras: [lote.primeiro_id, lote.ultimo_id],
    quantidade: lote.quantidade,
    merkle_root: lote.merkle_root, // 64 caracteres hex: cabe no limite de 64 bytes por string da metadata
  };
}

// O que a ancoragem precisa da blockchain; cardano.ts implementa com Mesh + Blockfrost, os testes com um falso.
export interface Cadeia {
  // Monta, assina e envia a tx com a metadata; devolve o hash da tx.
  enviar(label: number, metadata: MetadataLote): Promise<string>;
  // Horário do bloco (ms UTC) se a tx já está num bloco; null se a rede ainda não a conhece.
  confirmacao(txHash: string): Promise<number | null>;
}

export type EventoAncoragem =
  | { tipo: 'enviado'; lote: Lote; txHash: string }
  | { tipo: 'ancorado'; lote: Lote; txHash: string; ancoradoEm: number }
  | { tipo: 'aguardando'; lote: Lote; txHash: string }
  | { tipo: 'expirado'; lote: Lote; txHash: string }
  | { tipo: 'falha'; lote: Lote; erro: string };

// O Mesh e a Blockfrost às vezes lançam string ou objeto em vez de Error; sem isto o log mostrava "undefined".
export function mensagemDe(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : JSON.stringify(erro);
  const limpo = (texto || String(erro)).replace(/\s+/g, ' ');
  return limpo.length > 300 ? `${limpo.slice(0, 300)}…` : limpo;
}

export class Ancoragem {
  private ocupado = false;
  private readonly lotes: Lotes;
  private readonly cadeia: Cadeia;
  private readonly prazoMs: number;

  // prazoMs: tx sem bloco depois disso é considerada perdida e o lote volta para a fila.
  constructor(lotes: Lotes, cadeia: Cadeia, prazoMs = 10 * 60_000) {
    this.lotes = lotes;
    this.cadeia = cadeia;
    this.prazoMs = prazoMs;
  }

  // Um passo: confere a tx em voo (se houver); se não houver nenhuma, envia o próximo lote.
  // Chamadas sobrepostas (timer mais rápido que a rede) são ignoradas.
  async passo(agoraMs = Date.now()): Promise<EventoAncoragem[]> {
    if (this.ocupado) return [];
    this.ocupado = true;
    const eventos: EventoAncoragem[] = [];
    try {
      const voo = this.lotes.emVoo();
      if (voo) {
        const txHash = voo.tx_hash as string;
        let ancoradoEm: number | null;
        try {
          ancoradoEm = await this.cadeia.confirmacao(txHash);
        } catch (erro) {
          eventos.push({ tipo: 'falha', lote: voo, erro: mensagemDe(erro) });
          return eventos;
        }
        if (ancoradoEm !== null) {
          this.lotes.marcarAncorado(voo.id, ancoradoEm);
          eventos.push({ tipo: 'ancorado', lote: voo, txHash, ancoradoEm });
          // O próximo sai só no passo seguinte: logo depois do bloco, a Blockfrost ainda lista a UTxO que esta tx
          // gastou, e a tx montada com ela é recusada (visto no teste ao vivo de 2026-12-01).
          return eventos;
        } else if (agoraMs - (voo.enviado_em ?? agoraMs) > this.prazoMs) {
          this.lotes.desfazerEnvio(voo.id);
          eventos.push({ tipo: 'expirado', lote: voo, txHash });
          return eventos; // reenvia no próximo passo
        } else {
          eventos.push({ tipo: 'aguardando', lote: voo, txHash });
          return eventos;
        }
      }

      const proximo = this.lotes.proximoParaAncorar();
      if (!proximo) return eventos;
      try {
        const txHash = await this.cadeia.enviar(METADATA_LABEL, metadataDoLote(proximo));
        this.lotes.marcarEnviado(proximo.id, txHash, agoraMs);
        eventos.push({ tipo: 'enviado', lote: proximo, txHash });
      } catch (erro) {
        eventos.push({ tipo: 'falha', lote: proximo, erro: mensagemDe(erro) }); // fica na fila
      }
      return eventos;
    } finally {
      this.ocupado = false;
    }
  }
}
