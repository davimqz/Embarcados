import { useEffect, useState } from "react";
import { Fan, LoaderCircle, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ValorVentilacao, Ventilacao } from "@/dados/tipos";
import { formatarHora } from "@/lib/formato";
import { cn } from "@/lib/utils";

/** Sem o cmd_seq de volta nesse tempo, o comando é dado como não confirmado. */
const ESPERA_MS = 5000;

type Props = {
  ventilacao: Ventilacao | null;
  online: boolean;
  comandar: (valor: ValorVentilacao) => Promise<number>;
};

type Pendente = { seq: number; valor: ValorVentilacao };

/**
 * Ventilação do silo (T4.3, decisão 14): só pelo MQTT, sem atuador físico. O botão pede ao backend, que publica em
 * grupo3/cmd; o estado só muda quando a placa confirma em grupo3/ventilacao com o cmd_seq do comando.
 */
export function CardVentilacao({ ventilacao, online, comandar }: Props) {
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Confirmação: chegou grupo3/ventilacao com o seq do comando (pode chegar antes de o fetch terminar).
  useEffect(() => {
    if (pendente && ventilacao?.cmd_seq === pendente.seq) {
      setPendente(null);
      setAviso(null);
    }
  }, [ventilacao, pendente]);

  useEffect(() => {
    if (!pendente) return;
    const t = setTimeout(() => {
      setAviso(`A placa não confirmou o comando ${pendente.seq} em 5 s. Confira se ela está online.`);
      setPendente(null);
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [pendente]);

  const ligada = ventilacao?.ventilacao === "LIGADA";
  const proximo: ValorVentilacao = ligada ? "DESLIGAR" : "LIGAR";

  const enviar = async () => {
    setAviso(null);
    setEnviando(true); // trava o botão já no clique, antes de o backend responder com o seq
    try {
      const seq = await comandar(proximo);
      setPendente({ seq, valor: proximo });
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  const esperando = enviando || pendente !== null;

  return (
    <Card className="md:col-span-2 xl:col-span-1">
      <CardHeader>
        <CardTitle>Ventilação</CardTitle>
        <Badge tom={ventilacao === null ? "neutro" : ligada ? "laranja" : "neutro"} ponto>
          {ventilacao === null ? "Sem estado" : ligada ? "Ligada" : "Desligada"}
        </Badge>
      </CardHeader>
      <CardContent className="flex items-start gap-4">
        <Fan aria-hidden className={cn("size-10 shrink-0", ligada ? "animate-spin text-laranja [animation-duration:2s]" : "text-texto-2/50")} />
        <div className="min-w-0 flex-1 space-y-3">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-1.5 [&>dd]:mb-1.5 sm:[&>dd]:mb-0">
            <dt className="text-texto-2">Último comando</dt>
            <dd className="font-mono text-xs leading-5">{ventilacao?.cmd_seq != null ? `seq ${ventilacao.cmd_seq}` : "nenhum desde o boot"}</dd>
            <dt className="text-texto-2">Desde</dt>
            <dd>{ventilacao ? formatarHora(ventilacao.ts) : "—"}</dd>
          </dl>
          <Button onClick={enviar} disabled={!online || esperando} variante={ligada ? "contorno" : "primario"} className="w-full sm:w-auto">
            {esperando ? (
              <>
                <LoaderCircle aria-hidden className="size-4 animate-spin" />
                Aguardando a placa…
              </>
            ) : ligada ? (
              "Desligar ventilação"
            ) : (
              "Ligar ventilação"
            )}
          </Button>
          {aviso && (
            <p role="alert" className="flex items-start gap-2 text-xs text-[#c4141d]">
              <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              {aviso}
            </p>
          )}
        </div>
      </CardContent>
      <p className="border-t border-borda px-5 py-3 text-xs text-texto-2">
        Comando em <code className="font-mono">grupo3/cmd</code>; o estado muda quando a placa confirma em{" "}
        <code className="font-mono">grupo3/ventilacao</code>. Sem atuador físico.
      </p>
    </Card>
  );
}
