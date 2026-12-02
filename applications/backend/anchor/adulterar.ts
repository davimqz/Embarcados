// Demonstração de adulteração (T5.5): copia o banco e altera UMA leitura na cópia, como faria alguém com acesso
// direto ao arquivo SQLite. O banco de origem nunca é alterado. Depois é só subir o servidor do painel apontando para a
// cópia (BANCO_CAMINHO) e verificar os lotes na aba Integridade: o lote da leitura sai "adulterado", os outros não.
//
//   npm run adulterar -- <origem.db> <copia.db> <acao> <id da leitura>
//
// Ações:
//   payload          troca o payload e deixa o hash como estava (a verificação aponta a leitura)
//   payload-e-hash   troca o payload e refaz o SHA-256 (só a root on-chain denuncia; não dá para apontar qual)
//   apagar           apaga a leitura (a quantidade e a root não batem; o id aparece como apagado)

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import Database from 'better-sqlite3';

import { sha256 } from '../ingest/banco.ts';

export const ACOES = ['payload', 'payload-e-hash', 'apagar'] as const;
export type Acao = (typeof ACOES)[number];

type Linha = { id: number; topico: string; payload: string; hash: string };

// Muda o primeiro número do payload que não seja device_id/ts/seq (um valor de sensor ou de contagem), somando 1.
// Mantém o JSON válido e o resto dos bytes igual, para a alteração ser mínima.
export function alterarPayload(payload: string): string {
  const obj = JSON.parse(payload) as Record<string, unknown>;
  const campo = Object.keys(obj).find((k) => !['device_id', 'ts', 'seq'].includes(k) && typeof obj[k] === 'number');
  if (!campo) return payload.replace(/}\s*$/, ',"adulterado":true}');
  const re = new RegExp(`("${campo}"\\s*:\\s*)(-?\\d+(?:\\.\\d+)?)`);
  return payload.replace(re, (_, chave: string, valor: string) => `${chave}${Number(valor) + 1}`);
}

// Aplica a ação numa conexão já aberta na cópia. Devolve a linha antes e depois (undefined se apagada).
export function adulterar(db: Database.Database, acao: Acao, id: number): { antes: Linha; depois?: Linha } {
  const ler = db.prepare('SELECT id, topico, payload, hash FROM leituras WHERE id = ?');
  const antes = ler.get(id) as Linha | undefined;
  if (!antes) throw new Error(`leitura #${id} não existe no banco`);
  if (acao === 'apagar') {
    db.prepare('DELETE FROM leituras WHERE id = ?').run(id);
    return { antes };
  }
  const payload = alterarPayload(antes.payload);
  const hash = acao === 'payload-e-hash' ? sha256(payload) : antes.hash;
  db.prepare('UPDATE leituras SET payload = ?, hash = ? WHERE id = ?').run(payload, hash, id);
  return { antes, depois: ler.get(id) as Linha };
}

async function main(): Promise<void> {
  const [origem, copia, acao, idTexto] = process.argv.slice(2);
  const id = Number(idTexto);
  if (!origem || !copia || !ACOES.includes(acao as Acao) || !Number.isInteger(id)) {
    console.error(`uso: npm run adulterar -- <origem.db> <copia.db> <${ACOES.join('|')}> <id da leitura>`);
    process.exit(2);
  }
  if (resolve(origem) === resolve(copia)) throw new Error('a cópia não pode ser o próprio banco de origem');
  if (existsSync(copia)) throw new Error(`${copia} já existe; escolha outro caminho (o script não sobrescreve)`);

  // backup() copia de forma consistente, incluindo o que ainda está no -wal da origem.
  const fonte = new Database(origem, { readonly: true, fileMustExist: true });
  await fonte.backup(copia);
  fonte.close();

  const db = new Database(copia);
  const lote = db.prepare('SELECT id FROM lotes WHERE ? BETWEEN primeiro_id AND ultimo_id').get(id) as
    { id: number } | undefined;
  const { antes, depois } = adulterar(db, acao as Acao, id);
  db.close();

  console.log(`[ADULTERAR] cópia ${copia} criada a partir de ${origem} (origem intacta)`);
  console.log(`[ADULTERAR] leitura #${id} (${antes.topico}), lote ${lote ? `#${lote.id}` : 'nenhum'}, ação ${acao}`);
  console.log(`[ADULTERAR] antes:  ${antes.payload}`);
  console.log(`[ADULTERAR]         hash ${antes.hash}`);
  if (depois) {
    console.log(`[ADULTERAR] depois: ${depois.payload}`);
    console.log(`[ADULTERAR]         hash ${depois.hash}${depois.hash === antes.hash ? ' (igual: hash não refeito)' : ' (refeito)'}`);
  } else {
    console.log('[ADULTERAR] depois: linha apagada');
  }
  console.log(`[ADULTERAR] agora: BANCO_CAMINHO=${copia} npm run servidor e verificar o lote na aba Integridade`);
}

if (import.meta.main) {
  main().catch((erro: unknown) => {
    console.error(`[ADULTERAR] erro: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exit(1);
  });
}
