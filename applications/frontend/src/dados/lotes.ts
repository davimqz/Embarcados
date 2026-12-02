// Lotes ancorados na Cardano Preprod e a verificação de cada um (T5.4).
// REST do servidor do painel (applications/backend/ingest/servidor.ts), pelo proxy do Vite: /api/lotes e /api/lotes/:id/verificacao.

export type Lote = {
  id: number;
  primeiro_id: number;
  ultimo_id: number;
  quantidade: number;
  fechado_em: number; // ms UTC
  motivo: "quantidade" | "tempo";
  merkle_root: string | null;
  tx_hash: string | null;
  ancorado_em: number | null; // ms UTC, horário do bloco
  enviado_em: number | null;
  explorer: string | null;
};

export type Situacao = "integro" | "adulterado" | "nao_ancorado" | "indisponivel";

export type Verificacao = {
  lote: number;
  situacao: Situacao;
  intervalo: [number, number];
  recalculado: { merkle_root: string | null; quantidade: number };
  gravado: { merkle_root: string | null; quantidade: number };
  onchain: { lote: number; leituras: [number, number]; quantidade: number; merkle_root: string } | null;
  tx_hash: string | null;
  ancorado_em: number | null;
  divergencias: string[];
  erro?: string;
  verificado_em: number;
  explorer: string | null;
};

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) {
    const corpo = (await r.json().catch(() => null)) as { erro?: string } | null;
    throw new Error(corpo?.erro ?? `servidor respondeu ${r.status}`);
  }
  return (await r.json()) as T;
}

export const listarLotes = () => json<Lote[]>("/api/lotes");
export const verificarLote = (id: number) => json<Verificacao>(`/api/lotes/${id}/verificacao`);
