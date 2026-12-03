# Projeto Embarcados — IoT + Blockchain

Projeto da disciplina **Sistemas Embarcados** (CESAR School) · Grupo 3.

## Integrantes

| Nome | GitHub |
|---|---|
| Davi Marques Oliveira | [@davimqz](https://github.com/davimqz) |
| _a preencher_ | |

Controle de lotes de um **silo de grãos** com **ESP32 + FreeRTOS + MQTT + painel web**. Uma camada de **blockchain**
(Cardano Preprod, testnet) ancora a Merkle root de cada lote de leituras, o que prova que os dados gravados não foram
adulterados.

```
ESP32 (ISR → semáforo → task → fila → TaskComunicacao)
   │ MQTT 1883
   ▼
Broker ──► servidor (valida + SQLite + WebSocket) ──► painel web (Vite + React)
                   │
                   ▼
              SQLite ◄── anchor (lote → Merkle root → tx na Cardano Preprod)
```

Arquitetura completa, tasks do FreeRTOS e regra da Merkle root em [`docs/arquitetura.md`](docs/arquitetura.md).

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `esp32-esp8266/` | Firmware: projeto PlatformIO do ESP32 |
| `applications/backend/` | Broker de desenvolvimento, simulador da placa, `ingest/` (servidor do painel + SQLite) e `anchor/` (lotes + Cardano) |
| `applications/frontend/` | Painel web: controle, dashboard, histórico e integridade (Vite + React + TS) |
| `schematics/` | Circuito (Wokwi) e modelo 3D do silo |
| `scripts/` | Utilitários (`verificar-segredos.sh`) |
| `docs/` | Arquitetura, contrato MQTT ([`topicos-mqtt.md`](docs/topicos-mqtt.md)), ADRs, relatório e evidências por marco |

---

## Como rodar, passo a passo

Há dois modos. Os passos 1–2 valem para os dois.

| Modo | Para quê | Passos |
|---|---|---|
| **Sem placa** | Desenvolver ou demonstrar sem hardware: o simulador publica o mesmo que o firmware | 1, 2, 4, 5, 6, 7 (e 8–9 para a blockchain) |
| **Com placa** | Sistema real | 1, 2, 3, 5, 6, 7 (e 8–9) |

Os comandos estão em sintaxe de shell (Git Bash no Windows). Cada parte roda num terminal próprio.

### 1. Pré-requisitos

| Ferramenta | Versão testada | Para |
|---|---|---|
| Git | qualquer | clonar |
| Node.js | **24** (o backend exige ≥ 24: ele roda os `.ts` direto, sem compilar) | backend e frontend |
| PlatformIO Core (CLI ou extensão do VS Code) | 6.2 | firmware (só no modo com placa) |
| Python | 3.x, só biblioteca padrão | opcional: conferir as roots sem o backend |
| ESP32 DevKit V1 + cabo micro-USB de dados | — | só no modo com placa |

Montagem e pinagem da placa: [`docs/arquitetura.md` §2](docs/arquitetura.md#2-hardware).

```bash
git clone https://github.com/davimqz/Embarcados.git
cd Embarcados
```

### 2. Configuração

Os segredos ficam em dois arquivos que estão no `.gitignore` e **nunca** são commitados. Cada um tem um modelo
versionado:

```bash
cp esp32-esp8266/include/config.example.h esp32-esp8266/include/config.h   # só no modo com placa
cp applications/backend/.env.example applications/backend/.env
```

| Arquivo | O que preencher |
|---|---|
| `esp32-esp8266/include/config.h` | `WIFI_SSID`, `WIFI_PASSWORD`, `MQTT_BROKER` (IP ou host) e `MQTT_PORT` |
| `applications/backend/.env` | `MQTT_URL` (o **mesmo** broker do `config.h`); para a blockchain, `BLOCKFROST_PROJECT_ID` e `CARDANO_MNEMONICO` (passo 8) |

Sem `.env`, o backend usa os padrões: broker em `mqtt://localhost:1883`, painel na porta 3000, banco em
`applications/backend/dados/silo.db`. Todas as variáveis estão comentadas no `.env.example`.

Antes de qualquer push importante, confira que nenhum segredo entrou no histórico:

```bash
bash scripts/verificar-segredos.sh
```

### 3. Firmware (modo com placa)

```bash
cd esp32-esp8266
pio run                       # compila (precisa do config.h do passo 2)
pio run -t upload             # grava; se não conectar, segure o botão BOOT da placa até começar a gravar
pio device monitor            # serial a 115200 baud
```

Feche o monitor serial antes de gravar: a porta COM fica ocupada. No log aparecem `[WIFI]`, `[MQTT]`, `[NTP]`, as
leituras `[SENSOR]` a cada 5 s e os apertos de botão. Se o broker cair, a placa reconecta sozinha, e o broker publica
`offline` em `grupo3/status` pelo LWT.

O que a placa publica e assina: [`docs/topicos-mqtt.md`](docs/topicos-mqtt.md). A pasta `esp32-esp8266/teste-montagem/`
é um projeto PlatformIO separado só para testar a fiação na bancada.

### 4. Broker e simulador (modo sem placa)

```bash
cd applications/backend
npm install

npm run broker                # terminal 1: broker MQTT local (aedes) na porta 1883, mostra cada mensagem
npm run simulador             # terminal 2: a "placa" simulada
```

No terminal do simulador: `a`/`e` aquecem/esfriam, `u`/`s` umedecem/secam, `1`/`2` apertam os botões de
entrada/saída e `q` sai (o broker publica o `offline` pelo LWT, como numa placa desligada). Opções (intervalo, perda e
repetição de mensagens, falha do sensor) em [`applications/backend/README.md`](applications/backend/README.md).

O `applications/backend/.npmrc` tem `ignore-scripts=true`: o `npm install` usa o binário que já vem pronto no
`better-sqlite3`, em vez de compilá-lo, e assim não precisa do Visual Studio no Windows. O `npm test` e o `npm run`
continuam funcionando normalmente.

**Com placa**, pule este passo: use o broker do `config.h` (Mosquitto no notebook, ou um broker público como
`broker.hivemq.com`) e aponte o `MQTT_URL` do `.env` para ele. Para usar o broker local com a placa, o `MQTT_BROKER`
do `config.h` é o IP do notebook na rede Wi-Fi.

### 5. Ingestão: servidor do painel

```bash
cd applications/backend
npm install                   # se ainda não rodou no passo 4
npm test                      # testes do contrato, seq, banco, lotes, Merkle, ancoragem e verificação
npm run servidor              # terminal 3: http://localhost:3000
```

O servidor assina os tópicos `grupo3/*`, valida cada payload contra o contrato e grava toda mensagem válida na tabela
`leituras` do SQLite, com o payload bruto e o SHA-256. Também detecta `seq` faltante ou duplicado (tag `[SEQ]` no log).
Para o painel, ele serve WebSocket em `/ws` e REST em `/api`. Para conferir se está tudo ligado:

```bash
curl http://localhost:3000/api/saude
```

Rotas e regras em [`applications/backend/README.md`](applications/backend/README.md). Se a porta 3000 estiver ocupada,
use `SERVIDOR_PORTA=3099 npm run servidor` e, no passo 6, `SERVIDOR_URL=http://localhost:3099 npm run dev`.

### 6. Painel web (frontend)

```bash
cd applications/frontend
npm install
npm run dev                   # terminal 4: http://localhost:5173
```

| Endereço | O que mostra |
|---|---|
| <http://localhost:5173> | Dados do servidor do passo 5 (placa real ou simulador) |
| <http://localhost:5173/?dados=demo> | Dados gerados no próprio navegador, sem backend nenhum (selo **Simulado**) |

O painel tem quatro abas: **Controle**, **Dashboard**, **Histórico** (com exportação CSV) e **Integridade**.
`npm run build` checa os tipos e gera o build de produção em `dist/`.

### 7. Ancoragem: serviço anchor

```bash
cd applications/backend
npm run anchor                # terminal 5, ao lado do servidor (os dois usam o mesmo silo.db)
```

O anchor fecha um **lote** a cada 50 leituras ou 5 minutos, o que vier primeiro, e calcula a **Merkle root** dos
hashes das leituras do lote. Para a demo, reduza os limites no `.env`: `LOTE_MAX_LEITURAS=10` e
`LOTE_MAX_SEGUNDOS=60`. Sem as chaves do passo 8, ele só fecha os lotes. Com as chaves, ele também envia cada root
para a Cardano Preprod.

Para recalcular as roots sem o código do backend, só com Python:

```bash
python anchor/conferir_roots.py dados/silo.db
```

### 8. Carteira de teste e Blockfrost (uma vez só)

**Só testnet (Preprod).** Nunca use uma carteira com ADA de verdade.

1. Crie um projeto **Cardano preprod** em <https://blockfrost.io> e ponha o Project ID (começa com `preprod`) em
   `BLOCKFROST_PROJECT_ID` no `applications/backend/.env`.
2. Gere a carteira. O mnemônico de 24 palavras vai direto para o `.env` e não é impresso:

   ```bash
   cd applications/backend
   npm run carteira -- --nova    # grava CARDANO_MNEMONICO no .env e mostra o endereço
   ```

3. Peça tADA para esse endereço no faucet: <https://docs.cardano.org/cardano-testnets/tools/faucet> (Preprod Testnet,
   campo API Key vazio).
4. Confira o saldo com `npm run carteira`. Cada ancoragem custa ~0,17 tADA.

Reinicie o `npm run anchor`: a cada lote, o log mostra o link da transação no explorer
(`https://preprod.cardanoscan.io/transaction/<tx_hash>`), com a root na metadata (label `3003`). O servidor do passo 5
também precisa ser reiniciado para ler a chave da Blockfrost, que a verificação usa.

### 9. Verificação e demonstração de adulteração

Na aba **Integridade** do painel, **Verificar** recalcula a root do lote com as leituras que estão no banco agora e
compara com a root gravada na transação: o lote sai **íntegro**, **adulterado**, **não ancorado** ou **indisponível**
(sem Blockfrost). A verificação só precisa do `BLOCKFROST_PROJECT_ID`, não do mnemônico.

Para mostrar a adulteração sendo detectada, adultere uma **cópia** do banco (o script nunca mexe na origem):

```bash
cd applications/backend
npm run adulterar -- dados/silo.db dados/adulterado.db payload 45      # modos: payload | payload-e-hash | apagar
SERVIDOR_PORTA=3099 BANCO_CAMINHO=dados/adulterado.db npm run servidor
```

Abra o painel apontando para esse servidor (`SERVIDOR_URL=http://localhost:3099 npm run dev`) e clique em
**Verificar todos**: só o lote da leitura 45 sai adulterado, com a leitura apontada. Roteiro completo em
[`docs/entregas/M5/T5.5-roteiro.md`](docs/entregas/M5/T5.5-roteiro.md).

### Resumo dos terminais

| Terminal | Pasta | Comando | Modo |
|---|---|---|---|
| 1 | `applications/backend` | `npm run broker` | sem placa |
| 2 | `applications/backend` | `npm run simulador` | sem placa |
| — | `esp32-esp8266` | `pio run -t upload` e `pio device monitor` | com placa |
| 3 | `applications/backend` | `npm run servidor` | ambos |
| 4 | `applications/frontend` | `npm run dev` | ambos |
| 5 | `applications/backend` | `npm run anchor` | ambos |

---

## Como trabalhamos

- **[`CLAUDE.md`](CLAUDE.md)**: regras do projeto (segredos, FreeRTOS, commits, branches, roadmap).
- **[`TASKS.md`](TASKS.md)**: backlog. Nenhum código entra sem uma task.
- **[`docs/decisoes-pendentes.md`](docs/decisoes-pendentes.md)**: o que ainda falta decidir para fechar o projeto.
- Regras detalhadas de [tasks](docs/regras/tasks.md) · [commits](docs/regras/commits.md) · [marcos](docs/regras/marcos.md).
- Commits em Conventional Commits em português, com `Refs: T<marco>.<n>`.
  Template: `git config commit.template .gitmessage`.
- Uma branch por task: `m<x>/t<x>.<n>-slug`.
