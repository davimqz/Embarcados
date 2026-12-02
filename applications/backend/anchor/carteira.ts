// Carteira de teste da Cardano Preprod usada pelo serviço anchor (T5.3).
//
//   npm run carteira -- --nova   gera um mnemônico de 24 palavras e grava em applications/backend/.env (CARDANO_MNEMONICO)
//   npm run carteira             mostra o endereço e, com BLOCKFROST_PROJECT_ID, o saldo em tADA
//
// O mnemônico nunca é impresso: vai direto para o .env, que está no .gitignore (CLAUDE.md §3.1).
// Só Preprod (networkId 0, ADR 0001): esta carteira não deve receber ADA de verdade.

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BlockfrostProvider, MeshWallet } from "@meshsdk/core";

const CAMINHO_ENV = fileURLToPath(new URL("../.env", import.meta.url));

function lerMnemonicoDoEnv(): string[] | null {
  const valor = process.env.CARDANO_MNEMONICO?.trim();
  return valor ? valor.split(/\s+/) : null;
}

async function enderecoDe(palavras: string[]): Promise<string> {
  const carteira = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words: palavras } });
  await carteira.init();
  return carteira.getChangeAddress();
}

async function gerarNova(): Promise<void> {
  const conteudo = existsSync(CAMINHO_ENV) ? readFileSync(CAMINHO_ENV, "utf8") : "";
  if (/^\s*CARDANO_MNEMONICO\s*=/m.test(conteudo) || lerMnemonicoDoEnv()) {
    console.error("[CARTEIRA] já existe CARDANO_MNEMONICO no .env; nada foi alterado.");
    process.exitCode = 1;
    return;
  }
  const palavras = MeshWallet.brew() as string[];
  const quebra = conteudo === "" || conteudo.endsWith("\n") ? "" : "\n";
  appendFileSync(
    CAMINHO_ENV,
    `${quebra}\n# Carteira de teste da Preprod (npm run carteira -- --nova). NUNCA commitar.\nCARDANO_MNEMONICO="${palavras.join(" ")}"\n`,
  );
  console.log("[CARTEIRA] mnemônico de 24 palavras gravado em applications/backend/.env (CARDANO_MNEMONICO)");
  console.log(`[CARTEIRA] endereço Preprod: ${await enderecoDe(palavras)}`);
  console.log("[CARTEIRA] próximo passo: pedir tADA no faucet da Preprod para esse endereço");
}

async function mostrar(): Promise<void> {
  const palavras = lerMnemonicoDoEnv();
  if (!palavras) {
    console.error("[CARTEIRA] sem CARDANO_MNEMONICO no .env; rode `npm run carteira -- --nova`.");
    process.exitCode = 1;
    return;
  }
  const endereco = await enderecoDe(palavras);
  console.log(`[CARTEIRA] endereço Preprod: ${endereco}`);

  const chave = process.env.BLOCKFROST_PROJECT_ID?.trim();
  if (!chave) {
    console.log("[CARTEIRA] sem BLOCKFROST_PROJECT_ID no .env; saldo não consultado.");
    return;
  }
  if (!chave.startsWith("preprod")) {
    console.error("[CARTEIRA] BLOCKFROST_PROJECT_ID não é de Preprod (deve começar com 'preprod').");
    process.exitCode = 1;
    return;
  }
  const utxos = await new BlockfrostProvider(chave).fetchAddressUTxOs(endereco);
  const lovelace = utxos
    .flatMap((u) => u.output.amount)
    .filter((a) => a.unit === "lovelace")
    .reduce((soma, a) => soma + BigInt(a.quantity), 0n);
  console.log(`[CARTEIRA] saldo: ${Number(lovelace) / 1_000_000} tADA em ${utxos.length} UTxO(s)`);
}

await (process.argv.includes("--nova") ? gerarNova() : mostrar());
