// Serviço anchor (M5): lê as leituras que o ingest grava no SQLite e fecha lotes de LOTE_MAX_LEITURAS leituras ou
// LOTE_MAX_SEGUNDOS de espera, o que vier primeiro (T5.1, decisão 9), cada um com a Merkle root das leituras (T5.2).
// Com BLOCKFROST_PROJECT_ID e CARDANO_MNEMONICO no .env, ancora cada lote na Cardano Preprod (T5.3, ancoragem.ts);
// sem eles, só fecha os lotes. Roda ao lado do `npm run servidor`, no mesmo arquivo de banco.
//
// Uso: npm run anchor

import { BANCO_CAMINHO, LOTE_MAX_LEITURAS, LOTE_MAX_SEGUNDOS, agora } from '../comum/config.ts';
import { Ancoragem, METADATA_LABEL, type EventoAncoragem } from './ancoragem.ts';
import { CadeiaPreprod, EXPLORER_TX, configDoAmbiente } from './cardano.ts';
import { Lotes } from './lotes.ts';

const INTERVALO_MS = 5000; // de quanto em quanto tempo procura lotes prontos
const INTERVALO_ANCORAGEM_MS = 20_000; // um bloco da Cardano sai a cada ~20 s

const lotes = new Lotes(BANCO_CAMINHO, { maxLeituras: LOTE_MAX_LEITURAS, maxEsperaMs: LOTE_MAX_SEGUNDOS * 1000 });
const existentes = lotes.todos();
console.log(`${agora()} [LOTE] Banco em ${BANCO_CAMINHO}: ${existentes.length} lote(s), ${lotes.pendentes} leitura(s) pendente(s)`);
for (const l of lotes.preencherRootsFaltantes()) {
  console.log(`${agora()} [LOTE] #${l.id} sem root (fechado antes da T5.2): root=${l.merkle_root}`);
}
console.log(`${agora()} [LOTE] Fecha a cada ${LOTE_MAX_LEITURAS} leituras ou ${LOTE_MAX_SEGUNDOS} s de espera`);

function verificar(): void {
  try {
    for (const l of lotes.fecharProntos()) {
      console.log(`${agora()} [LOTE] #${l.id} fechado por ${l.motivo}: leituras ${l.primeiro_id}–${l.ultimo_id} ` +
        `(${l.quantidade}) root=${l.merkle_root}`);
    }
  } catch (erro) {
    console.log(`${agora()} [LOTE] Falha ao fechar lotes: ${(erro as Error).message}`);
  }
}

verificar();
const timer = setInterval(verificar, INTERVALO_MS);

// --- Ancoragem na Preprod (T5.3) ---
let timerAncoragem: NodeJS.Timeout | undefined;
const config = configDoAmbiente();
if ('faltando' in config) {
  console.log(`${agora()} [CHAIN] Ancoragem desligada: falta ${config.faltando.join(' e ')} no .env`);
} else {
  try {
    const cadeia = await CadeiaPreprod.abrir(config);
    console.log(`${agora()} [CHAIN] Ancoragem na Preprod ligada, label ${METADATA_LABEL}, carteira ${cadeia.endereco}`);
    const ancoragem = new Ancoragem(lotes, cadeia);
    const ancorar = async () => {
      for (const e of await ancoragem.passo()) console.log(`${agora()} [CHAIN] ${descrever(e)}`);
    };
    void ancorar();
    timerAncoragem = setInterval(() => void ancorar(), INTERVALO_ANCORAGEM_MS);
  } catch (erro) {
    console.log(`${agora()} [CHAIN] Ancoragem desligada: ${(erro as Error).message}`);
  }
}

function descrever(e: EventoAncoragem): string {
  switch (e.tipo) {
    case 'enviado': return `#${e.lote.id} enviado: tx ${e.txHash}`;
    case 'aguardando': return `#${e.lote.id} esperando bloco: tx ${e.txHash}`;
    case 'ancorado': return `#${e.lote.id} ancorado em ${new Date(e.ancoradoEm).toISOString()}: ${EXPLORER_TX}${e.txHash}`;
    case 'expirado': return `#${e.lote.id} tx ${e.txHash} não entrou em bloco no prazo; volta para a fila`;
    case 'falha': return `#${e.lote.id} falha, tenta de novo depois: ${e.erro}`;
  }
}

function encerrar(): void {
  clearInterval(timer);
  clearInterval(timerAncoragem);
  lotes.fechar();
  console.log(`${agora()} [LOTE] Encerrado`);
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
