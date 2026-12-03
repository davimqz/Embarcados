# Backend do silo

Node.js 24 + TypeScript. O Node roda os `.ts` direto (remove os tipos), sem etapa de compilação; `npm run build` só
checa os tipos.

| Pasta | O que é | Task |
|---|---|---|
| `comum/` | Configuração (`.env`) e nomes dos tópicos | T3.0 |
| `broker/` | Broker MQTT de desenvolvimento (aedes), para não precisar instalar o Mosquitto | T3.0 |
| `simulador/` | Simulador da placa: publica o mesmo que o firmware do M2 | T3.0 |
| `ingest/` | Servidor do painel (MQTT → WebSocket/REST, T4.6), validação do contrato (`contrato.ts`, T3.1), SQLite (`banco.ts`, T3.2) | T4.6, T3.1–T3.3 |
| `anchor/` | Serviço de ancoragem: lotes de leituras (`lotes.ts`, T5.1) com Merkle root (`merkle.ts`, T5.2), ancoragem na Cardano Preprod (`ancoragem.ts`, `cardano.ts`, T5.3) e verificação contra a root on-chain (`verificacao.ts`, `blockfrost.ts`, T5.4) | T5.1–T5.4 |

## Como rodar

```sh
cd applications/backend
npm install
cp .env.example .env      # opcional: sem .env valem os padrões (broker em localhost:1883)

npm run broker            # terminal 1: broker local, mostra cada mensagem publicada
npm run simulador         # terminal 2: a "placa"
```

## Servidor do painel (frontend com dados reais)

```sh
npm run servidor          # assina o broker do .env e serve o painel em http://localhost:3000
npm test                  # testes do validador do contrato, da sequência, do banco, do histórico e dos lotes
```

O `servidor` (`ingest/servidor.ts`) assina os cinco tópicos da placa (`grupo3/status`, `grupo3/telemetria`,
`grupo3/silo/evento`, `grupo3/alerta` e `grupo3/ventilacao`) e valida cada payload contra o contrato
(`ingest/contrato.ts`, campo a campo, conforme `docs/topicos-mqtt.md`). Payload fora do contrato (JSON inválido, campo
faltando, tipo ou valor errado) é **rejeitado** e aparece no log com o motivo. As mensagens válidas dos cinco tópicos
são repassadas ao painel como `{ topico, payload }`, com o payload sem alteração (`grupo3/ventilacao` voltou ao painel na
T4.3, decisão 14 em `docs/decisoes-pendentes.md`). Se o broker cair, o servidor tenta
reconectar a cada 3 s:

| Rota | O que faz |
|---|---|
| `ws://localhost:3000/ws` | Ao conectar, manda as mensagens dos últimos 10 min (mais o último status e alerta); depois, cada mensagem nova |
| `GET /api/mensagens?desde=&ate=&topicos=a,b` | Histórico por período (`ts` em segundos UTC; mensagem com `ts: null` usa a hora de chegada) |
| `GET /api/saude` | Broker, conexão, linhas gravadas no SQLite, ocorrências de `seq` e painéis abertos |
| `GET /api/lotes?limite=200` | Lotes do serviço anchor, do mais novo ao mais antigo, com o link da tx no explorer (T5.4) |
| `POST /api/cmd/ventilacao` | Corpo `{ "valor": "LIGAR" \| "DESLIGAR" }`: publica em `grupo3/cmd` para a última placa vista e devolve `{ seq, device_id }`; a placa confirma em `grupo3/ventilacao` com esse `seq` no `cmd_seq`. O `seq` continua do maior `cmd_seq` gravado. 400 valor inválido · 409 nenhuma placa vista · 503 broker fora (T4.3) |
| `GET /api/lotes/:id/verificacao` | Root recalculada do banco × root gravada × root on-chain do lote: `integro`, `adulterado`, `nao_ancorado` ou `indisponivel` (T5.4) |

**Toda mensagem válida** (os cinco tópicos, inclusive `grupo3/ventilacao`) é gravada no SQLite, na tabela `leituras`:
tópico, `device_id`, `seq`, `ts` (`null` em `grupo3/status` ou sem NTP), `recebido_em` (ms UTC da chegada), o
**payload bruto** exatamente como veio do broker e o **SHA-256** desses bytes (base da Merkle root do M5). O banco
(`applications/backend/dados/silo.db`, ou `BANCO_CAMINHO` no `.env`) é criado sozinho na primeira execução e fica fora do git.
Mensagens rejeitadas pelo contrato não são gravadas.

O **`seq`** de cada placa e tópico é conferido com o anterior (`ingest/sequencia.ts`). Cada ocorrência sai no log com
a tag `[SEQ]` e vai para a tabela `ocorrencias_seq`:

| Tipo | Quando | Grava em `leituras`? |
|---|---|---|
| `buraco` | `seq` pulou (ex.: 7 → 9); guarda o intervalo perdido (`faltando_de`..`faltando_ate`) | sim |
| `duplicata` | mesmo `seq` e mesmo payload (SHA-256) de uma mensagem já recebida neste boot | **não**, nem vai ao painel |
| `reboot` | `seq` menor ou igual ao anterior com payload novo: a placa reiniciou (não é erro) | sim |

Ao subir, o servidor retoma o último `seq` de cada fluxo a partir do banco, então reiniciar o backend não gera reboot
falso e a mensagem retida que o broker reentrega vira duplicata. A primeira mensagem de um fluxo que o banco ainda não
conhece não é comparada com nada (perder justamente ela não aparece como buraco).

O WebSocket e o `/api/mensagens` leem do SQLite (T4.4), então o histórico do painel sobrevive a reiniciar o servidor.
Voltam os cinco tópicos da placa, com o último `grupo3/status`, `grupo3/alerta` e `grupo3/ventilacao` mesmo antigos. O `grupo3/status` não tem `seq`, então
o status retido que o broker reentrega a cada vez que o servidor sobe é gravado de novo (uma linha a mais por
reinício).

Com a placa real, o `.env` aponta para o mesmo broker do `config.h` do firmware:

```sh
MQTT_URL=mqtt://broker.hivemq.com:1883
```

No terminal do simulador, as teclas mudam o silo: `a`/`e` aquecer/esfriar, `u`/`s` umedecer/secar, `1`/`2` botão de
entrada/saída e `q` sair (o broker publica o `offline` pelo LWT, como numa placa desligada).

Opções do simulador (depois de `--`):

| Opção | Padrão | Efeito |
|---|---|---|
| `--intervalo <ms>` | 5000 | Intervalo da telemetria |
| `--device <id>` | `esp32-grupo3-sim0001` | `device_id` |
| `--perda <0..1>` | 0 | Chance de não publicar uma mensagem (buraco no `seq`) |
| `--repeticao <0..1>` | 0 | Chance de publicar a mesma mensagem duas vezes |
| `--falha-sensor <0..1>` | 0 | Chance de uma leitura sair com `null` |
| `--sem-botoes` | — | Desliga os apertos automáticos de botão |

Exemplo, para testar a detecção de `seq` (T3.3):

```sh
npm run simulador -- --intervalo 1000 --perda 0.1 --repeticao 0.1
```

Para mandar um comando à placa (simulada ou real), publique em `grupo3/cmd` conforme `docs/topicos-mqtt.md`.

## Serviço anchor (lotes para a blockchain)

```sh
npm run anchor            # ao lado do `npm run servidor`, no mesmo arquivo SQLite (BANCO_CAMINHO)
```

Lê a tabela `leituras` e fecha um **lote** a cada `LOTE_MAX_LEITURAS` leituras (padrão 50) ou quando a leitura
pendente mais antiga espera `LOTE_MAX_SEGUNDOS` (padrão 300), o que vier primeiro (decisão 9). Cada lote vira uma
linha em `lotes` com o intervalo de ids (`primeiro_id`..`ultimo_id`), a quantidade e o motivo (`quantidade` ou
`tempo`). Como o id das leituras só cresce, o serviço retoma de onde parou depois de cair, sem repetir nem pular
leitura. Cada lote fecha com a **Merkle root** dos hashes das suas leituras (`merkle_root`; regra em
`docs/arquitetura.md` §6).

### Ancoragem na Cardano Preprod (T5.3)

Com `BLOCKFROST_PROJECT_ID` e `CARDANO_MNEMONICO` no `.env`, o mesmo `npm run anchor` envia cada lote para a
Preprod, uma transação por vez, com a root na metadata (label `3003`, formato em `docs/arquitetura.md` §6), e grava
`tx_hash` e `ancorado_em` (horário do bloco). Sem essas variáveis, o serviço só fecha os lotes. Só testnet: a chave
precisa começar com `preprod`.

Preparar a carteira de teste, uma vez:

1. Crie um projeto **Cardano preprod** em <https://blockfrost.io> e ponha o Project ID em `BLOCKFROST_PROJECT_ID`
   no `.env` (nunca no `.env.example`).
2. `npm run carteira -- --nova` gera o mnemônico de 24 palavras **direto no `.env`** (não imprime) e mostra o endereço.
3. Peça tADA em <https://docs.cardano.org/cardano-testnets/tools/faucet> (Preprod Testnet, campo API Key vazio).
4. `npm run carteira` mostra o saldo. Cada ancoragem custa ~0,17 tADA.

O log mostra o link de cada transação no explorer (`https://preprod.cardanoscan.io/transaction/<tx_hash>`).

Para conferir as roots sem o código do backend (só Python, biblioteca padrão):

```sh
python anchor/conferir_roots.py dados/silo.db
```

Para a demo, reduza os limites no `.env` (ex.: `LOTE_MAX_LEITURAS=10`, `LOTE_MAX_SEGUNDOS=60`).

### Verificação dos lotes (T5.4)

O `npm run servidor` serve `GET /api/lotes/:id/verificacao`, que a aba **Integridade** do frontend usa ("Verificar" em
cada lote ou "Verificar todos"). Ele precisa só do `BLOCKFROST_PROJECT_ID` no `.env`, não do mnemônico. Sem a chave,
os lotes ancorados aparecem como "cadeia indisponível". Regra e estados em `docs/arquitetura.md` §6.

Se a porta 3000 estiver ocupada, rode o servidor em outra (`SERVIDOR_PORTA=3099`) e o frontend com
`SERVIDOR_URL=http://localhost:3099 npm run dev`.

### Demonstração de adulteração (T5.5)

`npm run adulterar -- <origem.db> <copia.db> <payload|payload-e-hash|apagar> <id da leitura>` copia o banco e altera
uma leitura **só na cópia** (a origem nunca é tocada; o script não sobrescreve arquivo existente). Depois, suba o
servidor com `BANCO_CAMINHO=<copia.db>` e clique em "Verificar todos" na aba Integridade: só o lote daquela leitura sai
adulterado. Roteiro completo em `docs/entregas/M5/T5.5-roteiro.md`.

## Alertas pelo Telegram (T6.7)

Bônus do enunciado ("alertas por apps de mensagens instantâneas"). `npm run notificador` assina `grupo3/alerta` e
`grupo3/status` e manda uma mensagem pelo Telegram quando:

- o silo entra em **ALERTA** (com os motivos e a leitura) ou volta ao **NORMAL**;
- a placa cai (`offline` publicado pelo broker como LWT) ou volta a ficar `online`.

Configuração (uma vez):

1. No Telegram, fale com o **@BotFather**, mande `/newbot` e copie o token para `TELEGRAM_BOT_TOKEN` no `.env`.
2. Mande qualquer mensagem ao bot (ou adicione-o ao grupo da equipe) e rode `npm run notificador -- --chats`. Copie a
   linha `TELEGRAM_CHAT_ID=...` para o `.env`.
3. `npm run notificador -- --teste` manda uma mensagem de teste e sai.

Regras: os dois tópicos são retidos, então a mensagem retida que chega ao subir só registra o estado (o serviço não
repete aviso a cada reinício); a exceção é um alerta já ATIVO, avisado uma vez ao subir. O mesmo estado repetido (a
placa reinicia e publica o alerta de novo com `seq` 1) não gera aviso. Se o Telegram falhar, o erro vai para o log e o
serviço continua. Sem dependência nova: usa o `fetch` do Node.

Com o simulador, `a` (aquecer) dispara o alerta, `e` (esfriar) o normaliza e `q` derruba a placa (LWT).

## O simulador e a placa

O simulador existe porque o M3 foi adiantado antes de o protótipo ser montado (exceção registrada no `TASKS.md`,
seção M3). Ele segue o contrato de `docs/topicos-mqtt.md` e repete as regras do firmware (limiar com histerese,
validação de comandos, `seq` por tópico). Se os dois divergirem, vale o contrato.

Para usar a placa real, basta não rodar o simulador e apontar o `config.h` do firmware para o mesmo broker.
