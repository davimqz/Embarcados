import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, ExternalLink, Link2, Loader2, RefreshCw, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EstadoVazio } from "@/components/EstadoVazio";
import { listarLotes, verificarLote, type Lote, type Verificacao } from "@/dados/lotes";
import { plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

type Estado = { tipo: "verificando" } | { tipo: "pronto"; r: Verificacao } | { tipo: "erro"; mensagem: string };

const SITUACOES = {
  integro: { rotulo: "Íntegro", tom: "ok", icone: ShieldCheck },
  adulterado: { rotulo: "Adulterado", tom: "erro", icone: ShieldAlert },
  nao_ancorado: { rotulo: "Ainda não ancorado", tom: "neutro", icone: ShieldQuestion },
  indisponivel: { rotulo: "Cadeia indisponível", tom: "aviso", icone: ShieldQuestion },
} as const;

const curto = (h: string | null) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : "—");

/** Aba Integridade (T5.4): lista os lotes e confere cada um contra a Merkle root gravada na Cardano Preprod. */
export function Integridade() {
  const [lotes, setLotes] = useState<Lote[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [estados, setEstados] = useState<Record<number, Estado>>({});
  const [abertos, setAbertos] = useState<Set<number>>(new Set());
  const [emLote, setEmLote] = useState(false);

  const carregar = useCallback(() => {
    listarLotes()
      .then((l) => (setLotes(l), setErro(null)))
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : "falha ao listar lotes"));
  }, []);
  useEffect(carregar, [carregar]);

  const verificar = useCallback(async (id: number) => {
    setEstados((s) => ({ ...s, [id]: { tipo: "verificando" } }));
    try {
      const r = await verificarLote(id);
      setEstados((s) => ({ ...s, [id]: { tipo: "pronto", r } }));
      if (r.situacao === "adulterado") setAbertos((a) => new Set(a).add(id));
    } catch (e) {
      setEstados((s) => ({ ...s, [id]: { tipo: "erro", mensagem: e instanceof Error ? e.message : "falha" } }));
    }
  }, []);

  // Um de cada vez: respeita o limite de requisições da Blockfrost e mostra o progresso linha a linha.
  const verificarTodos = async () => {
    if (!lotes) return;
    setEmLote(true);
    for (const l of lotes) await verificar(l.id);
    setEmLote(false);
  };

  const alternar = (id: number) =>
    setAbertos((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const prontos = Object.values(estados).flatMap((e) => (e.tipo === "pronto" ? [e.r] : []));
  const integros = prontos.filter((r) => r.situacao === "integro").length;
  const adulterados = prontos.filter((r) => r.situacao === "adulterado").length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold">Integridade dos dados</h2>
          <p className="text-sm text-texto-2">
            Cada lote de leituras tem a Merkle root gravada numa transação da Cardano Preprod. Verificar recalcula a root com as leituras que estão
            no banco agora e compara com a da transação: qualquer leitura alterada ou apagada muda a root.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variante="contorno" tamanho="sm" className="h-9" onClick={carregar} aria-label="Atualizar lista de lotes">
            <RefreshCw aria-hidden className="size-4" />
          </Button>
          <Button tamanho="sm" className="h-9" disabled={!lotes?.length || emLote} onClick={verificarTodos}>
            {emLote ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ShieldCheck aria-hidden className="size-4" />}
            Verificar todos
          </Button>
        </div>
      </div>

      {prontos.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-live="polite">
          <Badge tom="ok" ponto>{plural(integros, "lote íntegro", "lotes íntegros")}</Badge>
          {adulterados > 0 && <Badge tom="erro" ponto>{plural(adulterados, "lote adulterado", "lotes adulterados")}</Badge>}
          <Badge>{plural(prontos.length, "verificado", "verificados")} de {lotes?.length ?? 0}</Badge>
        </div>
      )}

      <Card className="min-w-0">
        <CardContent className="px-0 pb-0">
          {erro ? (
            <p className="px-5 py-8 text-sm text-erro">
              Não foi possível listar os lotes ({erro}). A tela precisa do servidor do backend (<code>npm run servidor</code>).
            </p>
          ) : lotes === null ? (
            <p className="px-5 py-8 text-sm text-texto-2">Carregando…</p>
          ) : lotes.length === 0 ? (
            <div className="p-5">
              <EstadoVazio icone={Link2} titulo="Nenhum lote fechado ainda" detalhe="Rode o npm run anchor: ele junta as leituras em lotes e ancora cada um na Preprod." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-borda text-left">
                    <th scope="col" className="rotulo px-5 py-2 font-semibold">Lote</th>
                    <th scope="col" className="rotulo py-2 font-semibold">Leituras</th>
                    <th scope="col" className="rotulo py-2 font-semibold">Ancorado em</th>
                    <th scope="col" className="rotulo py-2 font-semibold">Transação</th>
                    <th scope="col" className="rotulo px-5 py-2 text-right font-semibold">Verificação</th>
                  </tr>
                </thead>
                <tbody>
                  {lotes.map((l) => {
                    const e = estados[l.id];
                    const aberto = abertos.has(l.id) && e?.tipo === "pronto";
                    const adulterado = e?.tipo === "pronto" && e.r.situacao === "adulterado";
                    return (
                      <Fragment key={l.id}>
                        <tr className={cn("border-b border-borda/60", adulterado && "bg-erro/5")}>
                          <td className="px-5 py-2.5 font-mono text-xs font-semibold">#{l.id}</td>
                          <td className="py-2.5 tabular-nums">
                            {plural(l.quantidade, "leitura", "leituras")}
                            <span className="ml-1.5 font-mono text-xs text-texto-2">ids {l.primeiro_id}–{l.ultimo_id}</span>
                          </td>
                          <td className="py-2.5 font-mono text-xs whitespace-nowrap tabular-nums text-texto-2">
                            {l.ancorado_em ? fmt.format(l.ancorado_em) : l.tx_hash ? "esperando bloco" : "na fila"}
                          </td>
                          <td className="py-2.5">
                            {l.explorer ? (
                              <a href={l.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-laranja-escuro hover:underline">
                                {curto(l.tx_hash)} <ExternalLink aria-hidden className="size-3" />
                              </a>
                            ) : (
                              <span className="text-xs text-texto-2">—</span>
                            )}
                          </td>
                          <td className="px-5 py-2.5">
                            <div className="flex items-center justify-end gap-2">
                              <Resultado estado={e} />
                              {e?.tipo === "pronto" && (
                                <Button variante="fantasma" tamanho="sm" onClick={() => alternar(l.id)} aria-expanded={aberto} aria-label={`Detalhes do lote ${l.id}`}>
                                  <ChevronDown aria-hidden className={cn("size-4 transition-transform", aberto && "rotate-180")} />
                                </Button>
                              )}
                              <Button variante="contorno" tamanho="sm" disabled={e?.tipo === "verificando"} onClick={() => verificar(l.id)}>
                                Verificar
                              </Button>
                            </div>
                          </td>
                        </tr>
                        {aberto && (
                          <tr className="border-b border-borda/60 bg-fundo">
                            <td colSpan={5} className="px-5 py-4">
                              <Detalhes r={e.r} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Resultado({ estado }: { estado: Estado | undefined }) {
  if (!estado) return <span className="text-xs text-texto-2">não verificado</span>;
  if (estado.tipo === "verificando")
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-texto-2">
        <Loader2 aria-hidden className="size-3.5 animate-spin" /> consultando a Preprod…
      </span>
    );
  if (estado.tipo === "erro") return <Badge tom="aviso" title={estado.mensagem}>Falhou</Badge>;
  const s = SITUACOES[estado.r.situacao];
  const Icone = s.icone;
  return (
    <Badge tom={s.tom} title={estado.r.erro}>
      <Icone aria-hidden className="size-3.5" />
      {s.rotulo}
    </Badge>
  );
}

/** As três roots lado a lado: a recalculada do banco, a gravada no lote e a da transação on-chain. */
function Detalhes({ r }: { r: Verificacao }) {
  const onchain = r.onchain?.merkle_root ?? null;
  const linhas = [
    { rotulo: "Recalculada agora (banco)", root: r.recalculado.merkle_root, qtd: r.recalculado.quantidade },
    { rotulo: "Gravada no lote", root: r.gravado.merkle_root, qtd: r.gravado.quantidade },
    { rotulo: "On-chain (metadata da tx)", root: onchain, qtd: r.onchain?.quantidade ?? null },
  ];
  return (
    <div className="grid gap-3">
      <dl className="grid gap-2">
        {linhas.map((x) => {
          const bate = onchain !== null && x.root === onchain;
          return (
            <div key={x.rotulo} className="grid gap-1 sm:grid-cols-[13rem_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
              <dt className="rotulo">{x.rotulo}</dt>
              <dd className={cn("font-mono text-xs break-all", onchain !== null && !bate && "text-[#c4141d]")}>{x.root ?? "—"}</dd>
              <dd className="text-xs text-texto-2 tabular-nums">{x.qtd === null ? "" : plural(x.qtd, "leitura", "leituras")}</dd>
            </div>
          );
        })}
      </dl>
      {r.divergencias.length > 0 && (
        <ul className="grid gap-1 text-sm text-[#c4141d]">
          {r.divergencias.map((d) => (
            <li key={d} className="flex items-start gap-2">
              <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {d}
            </li>
          ))}
        </ul>
      )}
      {r.erro && <p className="text-sm text-[#7a5c00]">{r.erro}</p>}
      <p className="text-xs text-texto-2">
        Verificado às {fmt.format(r.verificado_em)}
        {r.explorer && (
          <>
            {" · "}
            <a href={r.explorer} target="_blank" rel="noreferrer" className="text-laranja-escuro hover:underline">
              ver a transação no Cardanoscan
            </a>
          </>
        )}
      </p>
    </div>
  );
}
