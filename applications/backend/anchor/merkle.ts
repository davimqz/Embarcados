// Merkle root dos lotes (T5.2). Regra, também em docs/arquitetura.md, para qualquer pessoa recalcular:
// - folhas: os 32 bytes do SHA-256 de cada leitura (coluna leituras.hash), em ordem de leituras.id;
// - nó interno: SHA-256(bytes do filho esquerdo || bytes do filho direito);
// - nível com quantidade ímpar: o último nó sobe sem mudar (não é duplicado, para que duas listas diferentes
//   nunca deem a mesma root, como acontece com a duplicação do Bitcoin);
// - lote com uma leitura: a root é o próprio hash dela.
// A saída é o hex minúsculo de 64 caracteres, no mesmo formato de leituras.hash.

import { createHash } from 'node:crypto';

const HEX_SHA256 = /^[0-9a-f]{64}$/;

export function merkleRoot(folhas: readonly string[]): string {
  if (folhas.length === 0) throw new Error('lote sem leituras não tem Merkle root');
  let nivel: Buffer[] = folhas.map((h, i) => {
    if (!HEX_SHA256.test(h)) throw new Error(`folha ${i} não é um SHA-256 em hex minúsculo: ${h}`);
    return Buffer.from(h, 'hex');
  });
  while (nivel.length > 1) {
    const acima: Buffer[] = [];
    for (let i = 0; i < nivel.length; i += 2) {
      if (i + 1 === nivel.length) acima.push(nivel[i]);
      else acima.push(createHash('sha256').update(nivel[i]).update(nivel[i + 1]).digest());
    }
    nivel = acima;
  }
  return nivel[0].toString('hex');
}
