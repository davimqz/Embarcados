// Serviço anchor (M5): lê as leituras que o ingest grava no SQLite e fecha lotes de LOTE_MAX_LEITURAS leituras ou
// LOTE_MAX_SEGUNDOS de espera, o que vier primeiro (T5.1, decisão 9), cada um com a Merkle root das leituras (T5.2).
// O envio para a Cardano Preprod (T5.3) entra aqui depois. Roda ao lado do `npm run servidor`, no mesmo arquivo de banco.
//
// Uso: npm run anchor

import { BANCO_CAMINHO, LOTE_MAX_LEITURAS, LOTE_MAX_SEGUNDOS, agora } from '../comum/config.ts';
import { Lotes } from './lotes.ts';

const INTERVALO_MS = 5000; // de quanto em quanto tempo procura lotes prontos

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

function encerrar(): void {
  clearInterval(timer);
  lotes.fechar();
  console.log(`${agora()} [LOTE] Encerrado`);
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
