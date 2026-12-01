// Lotes de leituras do serviço anchor (T5.1).
// Cada lote é um intervalo contínuo de ids da tabela `leituras` (primeiro_id..ultimo_id), fechado quando junta
// `maxLeituras` leituras pendentes ou quando a mais antiga pendente espera `maxEsperaMs` (decisão 9: 50 leituras ou
// 5 min). Como o id das leituras só cresce, "pendente" é tudo depois do último lote: toda leitura entra em exatamente
// um lote, sem buraco nem sobreposição, mesmo reiniciando o serviço. A quantidade fica gravada para que uma leitura
// apagada depois apareça na verificação (T5.5). A Merkle root (T5.2, merkle.ts) é calculada na mesma transação que
// fecha o lote, sobre os hashes das leituras. A ancoragem na Preprod (T5.3, ancoragem.ts) preenche tx_hash e
// enviado_em ao enviar a transação e ancorado_em quando ela entra num bloco.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

import { ESQUEMA as ESQUEMA_LEITURAS, sha256 } from '../ingest/banco.ts';
import { merkleRoot } from './merkle.ts';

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
  ancorado_em INTEGER,          -- T5.3, milissegundos UTC (horário do bloco)
  enviado_em  INTEGER           -- T5.3, milissegundos UTC (envio da tx ainda não confirmada)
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
  enviado_em: number | null;
};

export type LimitesLote = { maxLeituras: number; maxEsperaMs: number };

type Pendente = { id: number; recebido_em: number; hash: string };

// Root recalculada a partir do que está hoje no banco, para comparar com a gravada (T5.4/T5.5).
// `hash_divergente`: leituras cujo payload não bate mais com o SHA-256 gravado (payload editado sem refazer o hash).
// `faltando`: ids do intervalo que não estão mais na tabela. Só quer dizer "apagada" se o intervalo estava completo
// quando o lote fechou (quantidade = ultimo_id - primeiro_id + 1); quem decide isso é a verificação.
export type Recalculo = {
  quantidade: number;
  merkle_root: string | null;
  hash_divergente: number[];
  faltando: number[];
};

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
    // Bancos criados antes da T5.3 não têm enviado_em.
    const colunas = this.db.prepare('PRAGMA table_info(lotes)').all() as { name: string }[];
    if (!colunas.some((c) => c.name === 'enviado_em')) this.db.exec('ALTER TABLE lotes ADD COLUMN enviado_em INTEGER');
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
        `SELECT id, recebido_em, hash FROM leituras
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
        merkle_root: merkleRoot(pendentes.map((p) => p.hash)),
      };
      const { lastInsertRowid } = this.db.prepare(
        `INSERT INTO lotes (primeiro_id, ultimo_id, quantidade, fechado_em, motivo, merkle_root)
         VALUES (@primeiro_id, @ultimo_id, @quantidade, @fechado_em, @motivo, @merkle_root)`,
      ).run(linha);
      return { id: Number(lastInsertRowid), ...linha, tx_hash: null, ancorado_em: null, enviado_em: null };
    }).immediate();

  // Lotes fechados antes da T5.2 ficaram sem root: calcula agora, a partir das leituras atuais do intervalo.
  // Só serve para bancos de desenvolvimento; lotes novos já nascem com a root.
  preencherRootsFaltantes(): Lote[] {
    return this.db.transaction((): Lote[] => {
      const sem = this.db.prepare('SELECT * FROM lotes WHERE merkle_root IS NULL ORDER BY id').all() as Lote[];
      const gravar = this.db.prepare('UPDATE lotes SET merkle_root = ? WHERE id = ?');
      const preenchidos: Lote[] = [];
      for (const l of sem) {
        const { merkle_root } = this.recalcular(l);
        if (merkle_root === null) continue; // intervalo vazio: nada a calcular
        gravar.run(merkle_root, l.id);
        preenchidos.push({ ...l, merkle_root });
      }
      return preenchidos;
    }).immediate();
  }

  // Recalcula a root do intervalo do lote com as leituras que estão no banco agora. As folhas continuam sendo a coluna
  // `hash` (regra da T5.2); o SHA-256 de cada payload é refeito à parte para apontar a leitura editada (T5.5).
  recalcular(lote: Pick<Lote, 'primeiro_id' | 'ultimo_id'>): Recalculo {
    const linhas = this.db.prepare(
      'SELECT id, payload, hash FROM leituras WHERE id BETWEEN ? AND ? ORDER BY id',
    ).all(lote.primeiro_id, lote.ultimo_id) as { id: number; payload: string; hash: string }[];
    const presentes = new Set(linhas.map((l) => l.id));
    const faltando: number[] = [];
    for (let id = lote.primeiro_id; id <= lote.ultimo_id; id++) if (!presentes.has(id)) faltando.push(id);
    return {
      quantidade: linhas.length,
      merkle_root: linhas.length ? merkleRoot(linhas.map((l) => l.hash)) : null,
      hash_divergente: linhas.filter((l) => sha256(l.payload) !== l.hash).map((l) => l.id),
      faltando,
    };
  }

  // --- Ancoragem (T5.3) ---

  // Lote com transação enviada e ainda não confirmada. A ancoragem manda uma tx por vez, então há no máximo um.
  emVoo(): Lote | undefined {
    return this.db.prepare(
      'SELECT * FROM lotes WHERE tx_hash IS NOT NULL AND ancorado_em IS NULL ORDER BY id LIMIT 1',
    ).get() as Lote | undefined;
  }

  // Lote mais antigo com root e sem transação.
  proximoParaAncorar(): Lote | undefined {
    return this.db.prepare(
      'SELECT * FROM lotes WHERE merkle_root IS NOT NULL AND tx_hash IS NULL ORDER BY id LIMIT 1',
    ).get() as Lote | undefined;
  }

  marcarEnviado(id: number, txHash: string, enviadoEm: number): void {
    this.db.prepare('UPDATE lotes SET tx_hash = ?, enviado_em = ?, ancorado_em = NULL WHERE id = ?')
      .run(txHash, enviadoEm, id);
  }

  marcarAncorado(id: number, ancoradoEm: number): void {
    this.db.prepare('UPDATE lotes SET ancorado_em = ? WHERE id = ?').run(ancoradoEm, id);
  }

  // A tx sumiu (não entrou em bloco no prazo): o lote volta para a fila e é enviado de novo.
  desfazerEnvio(id: number): void {
    this.db.prepare('UPDATE lotes SET tx_hash = NULL, enviado_em = NULL WHERE id = ? AND ancorado_em IS NULL').run(id);
  }

  todos(): Lote[] {
    return this.db.prepare('SELECT * FROM lotes ORDER BY id').all() as Lote[];
  }

  obter(id: number): Lote | undefined {
    return this.db.prepare('SELECT * FROM lotes WHERE id = ?').get(id) as Lote | undefined;
  }

  // Os `limite` lotes mais novos, do mais novo para o mais antigo (tela de integridade, T5.4).
  recentes(limite: number): Lote[] {
    return this.db.prepare('SELECT * FROM lotes ORDER BY id DESC LIMIT ?').all(limite) as Lote[];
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
