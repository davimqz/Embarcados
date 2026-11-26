// Lotes de leituras do serviço anchor (T5.1).
// Cada lote é um intervalo contínuo de ids da tabela `leituras` (primeiro_id..ultimo_id), fechado quando junta
// `maxLeituras` leituras pendentes ou quando a mais antiga pendente espera `maxEsperaMs` (decisão 9: 50 leituras ou
// 5 min). Como o id das leituras só cresce, "pendente" é tudo depois do último lote: toda leitura entra em exatamente
// um lote, sem buraco nem sobreposição, mesmo reiniciando o serviço. A quantidade fica gravada para que uma leitura
// apagada depois apareça na verificação (T5.5). merkle_root e tx_hash são preenchidos na T5.2 e na T5.3.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

import { ESQUEMA as ESQUEMA_LEITURAS } from '../ingest/banco.ts';

const ESQUEMA_LOTES = `
CREATE TABLE IF NOT EXISTS lotes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  primeiro_id INTEGER NOT NULL, -- intervalo de leituras.id, inclusive nas duas pontas
  ultimo_id   INTEGER NOT NULL,
  quantidade  INTEGER NOT NULL, -- leituras no intervalo quando o lote fechou
  fechado_em  INTEGER NOT NULL, -- milissegundos UTC
  motivo      TEXT    NOT NULL CHECK (motivo IN ('quantidade', 'tempo')),
  merkle_root TEXT,             -- T5.2
  tx_hash     TEXT,             -- T5.3
  ancorado_em INTEGER           -- T5.3, milissegundos UTC
);
`;

export type Lote = {
  id: number;
  primeiro_id: number;
  ultimo_id: number;
  quantidade: number;
  fechado_em: number;
  motivo: 'quantidade' | 'tempo';
  merkle_root: string | null;
  tx_hash: string | null;
  ancorado_em: number | null;
};

export type LimitesLote = { maxLeituras: number; maxEsperaMs: number };

type Pendente = { id: number; recebido_em: number };

export class Lotes {
  private readonly db: Database.Database;
  private readonly limites: LimitesLote;

  // Abre o mesmo arquivo SQLite do ingest (BANCO_CAMINHO), numa conexão própria; o WAL deixa os dois escreverem.
  constructor(caminho: string, limites: LimitesLote) {
    if (!(limites.maxLeituras >= 1) || !(limites.maxEsperaMs >= 0)) {
      throw new Error(`limites de lote inválidos: ${JSON.stringify(limites)}`);
    }
    this.limites = limites;
    if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });
    this.db = new Database(caminho);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(ESQUEMA_LEITURAS);
    this.db.exec(ESQUEMA_LOTES);
  }

  // Fecha todos os lotes que já atingiram um dos limites e devolve os fechados, em ordem.
  fecharProntos(agoraMs = Date.now()): Lote[] {
    const fechados: Lote[] = [];
    for (;;) {
      const lote = this.fecharUm(agoraMs);
      if (!lote) return fechados;
      fechados.push(lote);
    }
  }

  // Uma transação por lote: ler os pendentes e gravar o lote acontecem sem outra escrita no meio.
  private fecharUm = (agoraMs: number): Lote | null =>
    this.db.transaction((): Lote | null => {
      const pendentes = this.db.prepare(
        `SELECT id, recebido_em FROM leituras
         WHERE id > (SELECT coalesce(max(ultimo_id), 0) FROM lotes) ORDER BY id LIMIT ?`,
      ).all(this.limites.maxLeituras) as Pendente[];
      if (pendentes.length === 0) return null;

      let motivo: Lote['motivo'];
      if (pendentes.length >= this.limites.maxLeituras) motivo = 'quantidade';
      else if (agoraMs - pendentes[0].recebido_em >= this.limites.maxEsperaMs) motivo = 'tempo';
      else return null;

      const linha = {
        primeiro_id: pendentes[0].id,
        ultimo_id: pendentes[pendentes.length - 1].id,
        quantidade: pendentes.length,
        fechado_em: agoraMs,
        motivo,
      };
      const { lastInsertRowid } = this.db.prepare(
        `INSERT INTO lotes (primeiro_id, ultimo_id, quantidade, fechado_em, motivo)
         VALUES (@primeiro_id, @ultimo_id, @quantidade, @fechado_em, @motivo)`,
      ).run(linha);
      return { id: Number(lastInsertRowid), ...linha, merkle_root: null, tx_hash: null, ancorado_em: null };
    }).immediate();

  todos(): Lote[] {
    return this.db.prepare('SELECT * FROM lotes ORDER BY id').all() as Lote[];
  }

  // Leituras ainda fora de lote.
  get pendentes(): number {
    return (this.db.prepare(
      'SELECT count(*) AS n FROM leituras WHERE id > (SELECT coalesce(max(ultimo_id), 0) FROM lotes)',
    ).get() as { n: number }).n;
  }

  fechar(): void {
    this.db.close();
  }
}
