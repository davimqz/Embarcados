# Arquitetura

> Tema: controle de lotes de um **silo de grãos**. Decisões de origem em [`decisoes-pendentes.md`](decisoes-pendentes.md)
> (itens 1–5), [ADR 0001](decisoes/0001-rede-blockchain.md) e [ADR 0002](decisoes/0002-dashboard.md).
> Contrato MQTT em [`topicos-mqtt.md`](topicos-mqtt.md).

## 1. Visão geral

O sistema como está na `main` (T6.2). O primeiro diagrama mostra as partes e o caminho dos dados; o segundo, por
dentro do firmware, está na §4.
Versões em imagem: [sistema](entregas/M6/T6.2-diagrama.png) · [firmware](entregas/M6/T6.2-diagrama-firmware.png).

```mermaid
flowchart LR
    subgraph placa["ESP32 DevKit V1 · FreeRTOS"]
        direction TB
        hw["Botões GPIO 19/21<br/>DHT11 GPIO 25 · HC-SR04 GPIO 5/14<br/>LEDs GPIO 22/23"]
        fw["Tasks + filas<br/>(diagrama da §4)"]
        hw --- fw
    end
    sim["Simulador da placa<br/>npm run simulador<br/>(modo sem placa)"]
    broker[("Broker MQTT :1883<br/>aedes (dev) · Mosquitto · HiveMQ")]
    subgraph backend["applications/backend (Node 24 + TypeScript)"]
        direction TB
        ingest["ingest/servidor.ts<br/>valida contrato · confere seq<br/>Fastify: /ws e /api"]
        db[("SQLite silo.db<br/>leituras (payload + SHA-256)<br/>ocorrencias_seq · lotes")]
        anchor["anchor/servico.ts<br/>lote → Merkle root → tx"]
        ingest --> db
        anchor <--> db
    end
    painel["applications/frontend<br/>Vite + React<br/>Controle · Dashboard · Histórico · Integridade"]
    chain[("Cardano Preprod<br/>metadata label 3003")]
    bf["Blockfrost API"]
    notif["notificador/servico.ts<br/>npm run notificador"]
    tg(["Telegram<br/>celular do operador"])

    fw -- "publica telemetria, silo/evento,<br/>alerta, ventilacao, status (LWT)" --> broker
    broker -- "grupo3/cmd" --> fw
    sim -. "mesmo contrato" .-> broker
    broker -- "assina grupo3/#" --> ingest
    ingest -- "WebSocket /ws + REST /api" --> painel
    anchor -- "tx com a root (Mesh SDK)" --> bf
    bf --> chain
    ingest -. "verificação" .-> bf
    broker -- "grupo3/alerta, grupo3/status" --> notif
    notif -- "Bot API (HTTPS)" --> tg
```

| Trecho | Protocolo | Detalhe |
|---|---|---|
| placa ↔ broker | MQTT 3.1.1 (PubSubClient), porta 1883 | Contrato em [`topicos-mqtt.md`](topicos-mqtt.md): JSON com `device_id`, `ts` (NTP) e `seq` por tópico; LWT `offline` retido em `grupo3/status` |
| broker → `servidor` | MQTT (mqtt.js) | Valida cada payload (`ingest/contrato.ts`), confere o `seq` (`ingest/sequencia.ts`) e grava o payload bruto com o SHA-256 (`ingest/banco.ts`) |
| `servidor` → painel | WebSocket `/ws` + REST `/api` (Fastify) | ADR 0002; o histórico e a verificação dos lotes saem do SQLite |
| `anchor` → Preprod | HTTPS na Blockfrost (Mesh SDK) | Uma tx por lote, só com a Merkle root e o intervalo de ids na metadata (§6); nenhum dado bruto on-chain |

O padrão do firmware vem da AP02 e foi mantido em todas as partes novas: **ISR ou período → task → fila →
`TaskComunicacao`**. Nenhuma task fala com a rede além da `TaskComunicacao`, e nenhuma task lê variável de outra: tudo
passa por fila.

## 2. Hardware

### Componentes

| Qtd | Componente | Papel no silo |
|---|---|---|
| 1 | ESP32 DevKit V1 (módulo ESP-WROOM-32, 30 pinos) | Controlador |
| 1 | DHT11 (módulo de 3 pinos) | Temperatura e umidade no topo do silo |
| 1 | Termistor NTC 10 kΩ (β 3950) + resistor 10 kΩ | Montado no fundo do silo, mas fora da telemetria: deixado de lado em 2026-12-03 (T2.9) |
| 1 | HC-SR04 | Nível de grão (distância do topo até a superfície) |
| 2 | Botão táctil | Amarelo = entrada de lote · vermelho = saída de lote |
| 1 | LED 5 mm amarelo | Confirma o aperto do botão de entrada (GPIO 22, T2.12) |
| 1 | LED 5 mm vermelho | Confirma o aperto do botão de saída (GPIO 23, T2.12) |
| 2 | Resistor 220 Ω | Em série com cada LED (amarelo e vermelho) |
| 1 | Ventoinha 120 × 120 × 25 mm, 12 V + fonte própria | Ventilação do silo, sempre ligada (sem ligação com a ESP32) |
| 2 | Resistor 1 kΩ + 2 kΩ (ou 1 kΩ + 2 × 1 kΩ em série) | Divisor de tensão do ECHO do HC-SR04 |
| 1 | Protoboard de 400 pontos (com trilhos de alimentação) | ESP32 encaixado nela + resistores. Um trilho com 3,3 V (DHT11) e o outro com 5 V do VIN (HC-SR04) |
| — | Jumpers | Ligações até os sensores, LEDs e botões, que ficam no corpo e na tampa do silo |

Ficam de fora: TCRT5000 (reserva) e potenciômetro. A escotilha **abre com a mão** e não tem eletrônica.

### Pinagem

| Componente | Pino do componente | Liga em |
|---|---|---|
| Botão entrada (amarelo) | um lado / outro lado | GPIO 19 / GND (`INPUT_PULLUP`) |
| Botão saída (vermelho) | um lado / outro lado | GPIO 21 / GND (`INPUT_PULLUP`) |
| DHT11 (módulo de 3 pinos) | `+` · `out` · `-` | 3V3 · **GPIO 25** · GND (o pull-up de 10 kΩ já vem no módulo) |
| HC-SR04 | VCC · TRIG · ECHO · GND | **VIN (5 V)** · **GPIO 5** · divisor → **GPIO 14** · GND |
| NTC do fundo do silo | duas pernas | 3V3 — NTC — **GPIO 34** — 10 kΩ — GND (montagem conferida na T2.8; a tensão sobe quando esquenta) |
| LED do botão de saída (vermelho) | ânodo (perna longa) · cátodo (perna curta) | **GPIO 23** → 220 Ω → ânodo · cátodo → GND · aceso enquanto a saída está apertada (T2.12) |
| LED do botão de entrada (amarelo) | ânodo (perna longa) · cátodo (perna curta) | **GPIO 22** → 220 Ω → ânodo · cátodo → GND · aceso enquanto a entrada está apertada (T2.12) |

Desde a T2.12, alerta e ventilação **não têm LED**: continuam publicados em `grupo3/alerta` e `grupo3/ventilacao` e aparecem no painel.

**Divisor do ECHO** (o HC-SR04 responde com 5 V e o ESP32 aceita até 3,3 V):

```
ECHO ──[ 1 kΩ ]──┬── GPIO 14
                 │
              [ 2 kΩ ]
                 │
                GND          → 5 V × 2/3 ≈ 3,3 V
```

O VIN só tem 5 V com a placa ligada pelo USB. Todos os GND são comuns.
Pinos a evitar: 0, 2, 5, 12 e 15 (boot), 6–11 (flash), 1 e 3 (Serial), 34–39 (só entrada).
O GPIO 5 é exceção aceita: o TRIG do HC-SR04 é entrada de alta impedância e não muda o nível do pino no boot.
O GPIO 34 serve ao NTC justamente por ser só entrada: é ADC1, que continua funcionando com o Wi-Fi ligado (o ADC2 não).

Pinagem conferida na placa em 2026-11-19 com `esp32-esp8266/teste-montagem/` (botões, DHT11 e HC-SR04 respondendo).
O esquemático do Wokwi fica em `schematics/circuito/diagram.json` (o Wokwi não tem DHT11; o desenho usa o DHT22, que tem a mesma pinagem).

## 3. Medidas para a impressão 3D

> **Medidas dos anúncios da Casa da Robótica, onde o grupo comprou as peças; o que o anúncio não informa usa a medida
> padrão do modelo mais comum** (marcado como "padrão"; o HC-SR04, a protoboard e a placa do ESP32 não têm medida no anúncio). Como
> podem variar ±1 mm entre fabricantes, o modelo usa folgas maiores que o normal: **+0,5 mm em furos** e **+1 mm em
> bolsos e encaixes**. Antes de imprimir o silo, imprimir uma **plaquinha de teste** (~10 min) com os furos do HC-SR04,
> de um LED e de um botão, e conferir com as peças reais.

| Peça | Medida adotada (mm) | Furo / bolso no modelo (mm) | Observação |
|---|---|---|---|
| ESP32 DevKit V1 (30 pinos, micro-USB — anúncio) | Placa 51,5 × 28,3 · altura 13 (pinos embaixo + módulo em cima) · micro-USB centralizado num lado curto | Bolso 52,5 × 29,3 · abertura do USB 12 × 8 | Sem furos de fixação: prender por trilho ou bolso. Deixar acesso aos botões BOOT/EN, ao lado do USB |
| HC-SR04 | Placa 45 × 20 × 1,6 · transdutores Ø16, 12 de altura, centros a 26 · 4 pinos num lado longo | 2 furos Ø16,5 com centros a 26 · rebaixo 46 × 21 para a placa | Os transdutores atravessam a tampa virados para baixo; os pinos ficam para cima, dentro da capa |
| DHT11 (módulo, com cabos) | **23 × 12 × 5 com terminais (anúncio)** | Bolso 24 × 13 × 6 · janela 16 × 12,5 na frente do sensor | Janela ou grade para o ar do silo chegar no sensor. Se a peça real tiver plaquinha maior (~32 × 14), aumentar o bolso para 33 × 15 |
| Protoboard 400 pontos | 82 × 55 × 8,5 (padrão) | Bolso 83 × 56 | Fica na base com o ESP32 encaixado nela, o USB virado para a parede da base |
| Botão táctil 12 × 12 com capa (kit KP25) | **Corpo 12 × 12 × 7 (anúncio)** · capa Ø11,5 e altura total ~13 (padrão, o anúncio não informa) | Furo Ø12,5 para a capa | Fica por dentro da parede, só a capa aparece |
| LED RGB 5 mm, 4 pernas | **Ø5 (anúncio)** · aba Ø5,8 · altura 8,6 (padrão) | Furo Ø5,5 | A aba segura o LED por dentro; prever espaço atrás para as 4 pernas |
| Jumper (conector) | +12 de altura acima do pino | — | Somar em toda peça com jumper encaixado |

### Restrições do silo

Modelo pronto em [`schematics/silo-3d/`](../schematics/silo-3d/) (T0.7): STLs, script paramétrico e instruções de
impressão e montagem.

- **Volume da impressora: 12 × 12 × 12 cm.** O silo foi dividido em peças que cabem nesse cubo:

  | Peça | Medida externa | Conteúdo |
  |---|---|---|
  | Base + tampa da base | 112 × 112 × 45 + 7 mm | Protoboard com o ESP32 (altura interna de ~40 mm); **botões e LEDs no painel da frente**; USB na lateral |
  | Corpo do silo | Ø104 × 112 mm (parede de 2 mm) | Grão; escotilha de entrada (em cima) e de saída (embaixo), deslizantes; conduíte externo para os fios |
  | Tampa do silo + capa | Ø104 × 8 mm + 57 × 52 × 17 mm | HC-SR04 com os transdutores atravessando a tampa; DHT11 num bolso embaixo da tampa |

  Montado, o silo fica com ~18 cm de altura. Botões e LEDs ficaram na base, e não no corpo, para os fios não passarem
  pelo grão.
- **Passagem dos fios:** HC-SR04 (4 fios) e DHT11 (3 fios) descem por um conduíte (Ø8 por dentro) atrás do corpo até a
  base.
- **HC-SR04 na tampa, apontando para baixo.** Ele não mede a menos de ~2–3 cm: o grão cheio precisa ficar pelo menos 3 cm
  abaixo dos transdutores. Sobram **~8 cm de coluna útil de grão**. O HC-SR04 tem resolução de ~3 mm, o que dá ~25
  níveis distintos, suficiente para mostrar o nível em % no dashboard. O feixe abre ~15°: com 10 cm de diâmetro interno
  e ~11 cm de altura, o som não bate na parede.
- **DHT11 embaixo da tampa**, virado para dentro do silo, acima do grão e longe do ESP32 (que esquenta).
- **Escotilhas manuais.** Sem sensor nem atuador; os botões registram a entrada e a saída de cada lote.

## 4. Tasks FreeRTOS

Conferido com os `xTaskCreatePinnedToCore`, `xQueueCreate` e `xSemaphoreCreate*` de `esp32-esp8266/src/main.cpp` na
`main` (T6.2). Toda criação tem o retorno checado: se uma falhar, `setup()` chama `travar()`, que registra o erro
no serial e para ali, em vez de seguir com um handle nulo.

### Diagrama do firmware

```mermaid
flowchart LR
    subgraph n1["Núcleo 1 (APP_CPU)"]
        direction TB
        isrE["isrBotao · GPIO 19<br/>IRAM_ATTR, FALLING"]
        isrS["isrBotao · GPIO 21<br/>IRAM_ATTR, FALLING"]
        semE{{"semáforo binário<br/>entrada"}}
        semS{{"semáforo binário<br/>saída"}}
        tbE["TaskBotaoEntrada<br/>prio 2 · 3072 B"]
        tbS["TaskBotaoSaida<br/>prio 2 · 3072 B"]
        ts["TaskSensores<br/>prio 1 · 4096 B · a cada 5 s<br/>DHT11 + HC-SR04 + limiar"]
        ta["TaskAtuador<br/>prio 1 · 3072 B"]
        ledE(["LED amarelo GPIO 22"])
        ledS(["LED vermelho GPIO 23"])
        isrE -- "xSemaphoreGiveFromISR" --> semE --> tbE
        isrS -- "xSemaphoreGiveFromISR" --> semS --> tbS
        tbE -- "digitalWrite" --> ledE
        tbS -- "digitalWrite" --> ledS
    end

    fB[["xFilaBotao<br/>10 × EventoSilo"]]
    fT[["xFilaTelemetria<br/>12 × LeituraSilo"]]
    fA[["xFilaAlerta<br/>4 × AlertaSilo"]]
    fC[["xFilaComando<br/>4 × ComandoVentilacao"]]
    fV[["xFilaVentilacao<br/>4 × EstadoVentilacao"]]

    subgraph n0["Núcleo 0 (PRO_CPU, com a pilha do Wi-Fi)"]
        tc["TaskComunicacao<br/>prio 1 · 8192 B<br/>Wi-Fi · MQTT · LWT · NTP"]
        cb["callback MQTT<br/>(grupo3/cmd)"]
        tc --- cb
    end

    tbE --> fB
    tbS --> fB
    ts --> fT
    ts --> fA
    cb --> fC --> ta
    ta --> fV
    fB -- "1º" --> tc
    fA -- "2º" --> tc
    fV -- "3º" --> tc
    fT -- "4º" --> tc
    tc <-- "MQTT" --> net(("Broker"))
```

Os números nas setas que chegam à `TaskComunicacao` são a ordem em que ela esvazia as filas a cada volta.

O mesmo diagrama em imagem: [`docs/entregas/M6/T6.2-diagrama-firmware.png`](entregas/M6/T6.2-diagrama-firmware.png).

### Tasks

| Task | Núcleo | Prioridade | Stack (bytes) | Ativação | Justificativa |
|---|---|---|---|---|---|
| `TaskBotaoEntrada` | 1 | **2** | 3072 | Semáforo da ISR do GPIO 19 | A maior prioridade do sistema: um aperto é um evento humano que não se repete e não pode esperar uma leitura de sensor nem uma reconexão. Ela confirma o aperto (50 ms em LOW, amostrado a cada 5 ms), põe o evento na fila e espera soltar + 200 ms de debounce, com `vTaskDelay`, sem espera ativa. A stack de 3072 cobre o `logSerial` (`vsnprintf`) e a struct do evento |
| `TaskBotaoSaida` | 1 | **2** | 3072 | Semáforo da ISR do GPIO 21 | Mesmo código (`TaskBotao`) com outro parâmetro (`Botao`), uma task por botão: um botão segurado não bloqueia o outro |
| `TaskSensores` | 1 | 1 | 4096 | Periódica, 5 s (`vTaskDelayUntil`) | Abaixo dos botões, porque a leitura tolera atraso: o `vTaskDelayUntil` mantém a cadência mesmo se uma volta atrasar. No núcleo 1, longe do Wi-Fi: o `pulseIn` do HC-SR04 fica em espera ativa por até ~30 ms por medida (mediana de 3), e o DHT11 é lido numa seção crítica de ~5 ms. Aplica o limiar de alerta na mesma volta. A stack tem mais folga que a dos botões, por causa da biblioteca do DHT e da formatação de floats no log; a folga real (`uxTaskGetStackHighWaterMark`) sai no log da primeira leitura |
| `TaskAtuador` | 1 | 1 | 3072 | Bloqueada em `xFilaComando` | O trabalho por comando é atualizar o estado e confirmar na fila (sem LED desde a T2.12: o `digitalWrite` fica sob `#ifdef LED_VENTILACAO_PIN`); a latência do comando vem da rede, então a task fica abaixo dos botões. O JSON do comando é lido no callback, na stack da `TaskComunicacao`, e por isso esta stack é pequena |
| `TaskComunicacao` | **0** | 1 | **8192** | Laço com `vTaskDelay` de 10 ms (fila com itens) ou 50 ms (filas vazias) | Única task que usa a rede. Fica no núcleo 0, junto com a pilha do Wi-Fi/lwIP do ESP-IDF, e deixa o núcleo 1 livre para os botões e os sensores. A maior stack do sistema, porque o cliente MQTT, o `JsonDocument` do ArduinoJson e o callback de `grupo3/cmd` rodam nela. Prioridade 1: as tasks internas do Wi-Fi do ESP-IDF já rodam bem acima, e nenhuma outra task da aplicação roda no núcleo 0 |
| `loopTask` (Arduino) | 1 | 1 | (padrão) | `vTaskDelay(1000)` | O `loop()` não faz nada além de dormir; todo o trabalho está nas tasks acima |

Os botões estão acima da `TaskSensores` e da `TaskAtuador`, no mesmo núcleo. Assim, quando a ISR dá o semáforo, o
`portYIELD_FROM_ISR` troca de contexto na hora para a task do botão, mesmo se uma leitura estiver em andamento (fora
da seção crítica do DHT11).

### Filas, semáforos e ISRs

| Objeto | Tipo · tamanho | Quem produz | Quem consome | Se encher ou esvaziar |
|---|---|---|---|---|
| `isrBotao` (×2) | ISR, `IRAM_ATTR`, borda de descida nos GPIO 19 e 21 | o botão (`attachInterruptArg`, com o `Botao` como argumento) | — | Só chama `xSemaphoreGiveFromISR` e `portYIELD_FROM_ISR`: sem `Serial`, sem `delay`, sem trava de tempo (quem filtra o ruído é a task) |
| `botaoEntrada.sem`, `botaoSaida.sem` | semáforo binário | `isrBotao` | `TaskBotaoEntrada` / `TaskBotaoSaida` (`portMAX_DELAY`) | Depois do debounce, a task zera o semáforo (`xSemaphoreTake(sem, 0)`), descartando os repiques do mesmo aperto |
| `xFilaBotao` | fila, 10 × `EventoSilo` (tipo + `ts`) | as duas tasks de botão (espera de 10 ms) | `TaskComunicacao` → `grupo3/silo/evento` | Cheia: o evento é descartado com `[ERRO]` no log. Dez apertos sem rede é mais que uma demo produz |
| `xFilaTelemetria` | fila, 12 × `LeituraSilo` | `TaskSensores` (sem espera) | `TaskComunicacao` → `grupo3/telemetria` | 12 leituras = 1 min de broker fora. Cheia: a leitura nova é descartada, e o buraco aparece no `seq` (o backend registra em `ocorrencias_seq`) |
| `xFilaAlerta` | fila, 4 × `AlertaSilo` | `TaskSensores`, só na mudança de estado (com histerese) | `TaskComunicacao` → `grupo3/alerta` (retido) | Muda pouco por causa da histerese; 4 itens bastam |
| `xFilaComando` | fila, 4 × `ComandoVentilacao` | callback MQTT de `grupo3/cmd`, que roda na `TaskComunicacao`, depois de validar o JSON | `TaskAtuador` (`portMAX_DELAY`) | Cheia: o comando é descartado com log; o backend percebe porque o `cmd_seq` não volta |
| `xFilaVentilacao` | fila, 4 × `EstadoVentilacao` | `TaskAtuador` (estado do boot e cada comando) | `TaskComunicacao` → `grupo3/ventilacao` (retido) | Confirma o comando com o `cmd_seq` |
| `xMutexSerial` | mutex | — | `logSerial()`, chamado por todas as tasks | Evita linhas do serial misturadas entre os dois núcleos. Criado antes de qualquer task; nunca usado em ISR |

**Nenhum item sai da fila antes de ser publicado.** A `TaskComunicacao` faz `xQueuePeek`, publica e só então
`xQueueReceive`. Se a publicação falhar (broker caiu no meio), o item continua na fila e sai na próxima volta, em
ordem. Com o broker fora, a task não consome nada, e as filas seguram os eventos até a reconexão (T1.3).

**Ordem de esvaziamento:** botões → alerta → ventilação → telemetria, um item por volta, recomeçando pelos botões.
Depois de uma queda, um aperto novo sai antes das até 12 leituras acumuladas.

**Por que o alerta não tem task própria (T2.3):** o limiar é avaliado dentro da `TaskSensores`, logo depois de cada
leitura, e o LED acende sem passar pela rede. Uma task de alerta acordada por notify não compensaria: o notify carrega
só 32 bits, e o evento precisa da leitura inteira (`ts`, temperatura, umidade). Seria preciso uma fila do mesmo jeito,
mais uma stack, só para repassar dados.

**Efeito da `TaskSensores` nos botões:** a biblioteca DHTesp desliga as interrupções do núcleo 1 por ~5 ms durante a
leitura do DHT11. A borda do botão não se perde, porque o GPIO a guarda e a ISR roda logo depois. Um aperto no meio
de uma medida do HC-SR04 pode atrasar o `pulseIn` e estragar aquela medida, mas a mediana de 3 a descarta.

**Medido na placa (2026-12-03):** a `TaskSensores` usa no pico 1856 dos 4096 bytes de stack (folga de 2240 bytes,
`docs/entregas/M2/t2.1-boot.log`). Os LEDs dos GPIO 22 (amarelo) e 23 (vermelho) confirmam os apertos dos botões
desde a T2.12 e são acesos pela própria `TaskBotao`. O alerta e a ventilação ficaram sem LED: o alerta é publicado em
`grupo3/alerta`, e a ventilação existe só no MQTT (decisão 14).

## 5. Tópicos MQTT

| Tópico | Direção | Situação |
|---|---|---|
| `grupo3/silo/evento` | ESP32 → broker | ✅ M1 |
| `grupo3/status` (LWT) | ESP32/broker → assinantes | ✅ M1 |
| `grupo3/telemetria` | ESP32 → broker | ✅ M2 (T2.2): leitura a cada 5 s |
| `grupo3/alerta` (retido) | ESP32 → broker | ✅ M2 (T2.3): mudança de estado do alerta |
| `grupo3/cmd` | backend → ESP32 | ✅ M2 (T2.4), painel na T4.3: ligar/desligar a ventilação (só MQTT, decisão 14) |
| `grupo3/ventilacao` (retido) | ESP32 → broker | ✅ M2 (T2.4), painel na T4.3: estado da ventilação, confirma o comando |

Detalhes e exemplos em [`topicos-mqtt.md`](topicos-mqtt.md).

## 6. Integridade dos dados (M5)

O serviço `anchor` (`applications/backend/anchor/`) lê a tabela `leituras` do SQLite e agrupa as leituras em **lotes**: intervalos
contínuos de `id`, fechados a cada 50 leituras ou 5 minutos, o que vier primeiro (T5.1, decisão 9). Cada lote recebe
uma **Merkle root**, que é o único dado que vai para a Cardano Preprod (T5.3, ADR 0001).

### Regra da Merkle root (T5.2)

Qualquer pessoa com o banco consegue recalcular a root de um lote seguindo esta regra:

1. **Folhas:** para cada leitura do lote, em ordem crescente de `leituras.id`, os 32 bytes do SHA-256 dos bytes do
   payload exatamente como chegaram do broker (coluna `leituras.hash`, em hex).
2. **Nó interno:** `SHA-256(esquerdo || direito)`, sobre os 32 bytes de cada filho (não sobre o texto hex).
3. **Nível com quantidade ímpar:** o último nó sobe para o nível de cima sem mudar. Ele **não** é duplicado: com a
   duplicação usada no Bitcoin, as listas `[a, b, c]` e `[a, b, c, c]` dariam a mesma root.
4. **Lote com uma leitura:** a root é o próprio hash dela.
5. **Saída:** hex minúsculo de 64 caracteres, gravado em `lotes.merkle_root`.

```
               root = H( H(H(a‖b) ‖ H(c‖d)) ‖ e )
               /                                \
     H(H(a‖b) ‖ H(c‖d))                        e   (sobe sozinho nos dois níveis)
       /          \
   H(a‖b)       H(c‖d)
   /   \        /   \
  a     b      c     d        (a..e = leituras.hash, em ordem de id)
```

A tabela `lotes` guarda também a **quantidade** de leituras, para que uma leitura apagada apareça na verificação
mesmo que o intervalo de ids continue o mesmo. A implementação está em `applications/backend/anchor/merkle.ts`. O script
`applications/backend/anchor/conferir_roots.py` recalcula todas as roots só com a biblioteca padrão do Python, sem depender do
código do backend.

### Ancoragem na Cardano Preprod (T5.3)

Cada lote com root vira **uma transação** na Preprod, enviada pelo serviço `anchor` (`applications/backend/anchor/ancoragem.ts`
e `cardano.ts`, Mesh SDK + Blockfrost) com a carteira de teste do `.env` (`npm run carteira`). A transação só devolve
o troco para a própria carteira; o que importa é a **metadata**, no label `3003`:

```json
{
  "3003": {
    "sistema": "grupo3-silo",
    "versao": 1,
    "lote": 12,
    "leituras": [551, 600],
    "quantidade": 50,
    "merkle_root": "9f2c…(64 hex)"
  }
}
```

| Campo | Significado |
|---|---|
| `sistema` | identifica as transações deste projeto |
| `versao` | versão deste formato; muda se algum campo mudar |
| `lote` | `lotes.id` no SQLite |
| `leituras` | `[primeiro_id, ultimo_id]`: intervalo de `leituras.id`, inclusive nas duas pontas |
| `quantidade` | leituras no intervalo quando o lote fechou |
| `merkle_root` | root do lote pela regra acima (64 caracteres hex, o limite de uma string na metadata) |

O label `3003` foi escolhido livremente (lembra o GRUPO3) e não vem do registro CIP-10. Nenhum dado de sensor vai
on-chain, só a root e os números do intervalo (CLAUDE.md §3.4).

**Estados do lote** (colunas de `lotes`): sem `tx_hash` → na fila; com `tx_hash` e sem `ancorado_em` → enviado, esperando
bloco (`enviado_em` guarda a hora do envio); com `ancorado_em` → ancorado, com o horário do bloco. Sai **uma
transação por vez**: a próxima só é montada depois de a anterior entrar num bloco, para não gastar duas vezes o mesmo
UTxO. Se o envio falhar (rede, Blockfrost, saldo), o lote continua na fila e é tentado de novo em 20 s. Uma transação
que não entra em bloco em 10 minutos é dada como perdida e o lote é reenviado. Como tudo fica no SQLite, o serviço
pode ser reiniciado no meio sem duplicar envio.

### Verificação de um lote (T5.4)

`GET /api/lotes/:id/verificacao` (servidor do painel) e a aba **Integridade** do frontend comparam, para um lote:

| Root | De onde vem |
|---|---|
| recalculada | as leituras que estão **agora** na tabela `leituras`, no intervalo do lote, pela regra acima |
| gravada | `lotes.merkle_root`, escrita quando o lote fechou |
| on-chain | metadata do label `3003` da transação `lotes.tx_hash`, lida na Blockfrost (`/txs/{hash}/metadata`) |

A transação é a fonte de verdade, porque o banco pode ser alterado inteiro (leituras **e** lotes) e ela não. O resultado é:

- **íntegro:** a root recalculada e a gravada são iguais à on-chain, e a quantidade e o intervalo também batem;
- **adulterado:** alguma dessas comparações falha, ou a transação não existe ou não tem a metadata do label `3003`
  (o `tx_hash` do banco foi trocado). As divergências vêm listadas;
- **não ancorado:** o lote ainda não tem transação confirmada, então não há o que comparar;
- **indisponível:** a Blockfrost não respondeu ou falta `BLOCKFROST_PROJECT_ID`; isso não acusa adulteração.

Além das roots, a verificação refaz o SHA-256 do `payload` de cada leitura do lote e compara com a coluna `hash` (T5.5).
Isso aponta **qual** leitura foi mexida quando alguém edita o payload e não refaz o hash (a root, que usa a coluna
`hash`, continuaria igual). Uma leitura apagada aparece pelo id, quando o intervalo estava completo ao fechar o lote
(quantidade on-chain = `ultimo_id − primeiro_id + 1`). Se o invasor editar o payload **e** refizer o hash, a root
recalculada deixa de bater com a on-chain e o lote é acusado, mas não dá para dizer qual das leituras mudou: a
cadeia guarda só a root, não as folhas.

| Adulteração | O que a verificação mostra |
|---|---|
| payload editado, hash mantido | `payload alterado (não bate com o SHA-256 gravado): #id` |
| payload e hash editados | `root recalculada das leituras difere da on-chain` |
| leitura apagada | quantidade diferente, `leitura(s) apagada(s): #id` e root diferente |
| root do lote reescrita | `root gravada no lote difere da on-chain` |
| `tx_hash` trocado | a tx não existe ou não tem a metadata do label `3003` |

A metadata de uma transação confirmada não muda, então o servidor a guarda em memória depois da primeira leitura. A
verificação só lê a cadeia: precisa da chave da Blockfrost, mas não da carteira (`applications/backend/anchor/blockfrost.ts`,
sem o Mesh SDK).

## 7. Alertas pelo Telegram (T6.7)

Funcionalidade extra (Nota 1 do enunciado). O serviço `notificador` (`applications/backend/notificador/`) é mais um
assinante do broker, ao lado do `ingest`: lê `grupo3/alerta` e `grupo3/status`, valida com o mesmo contrato do ingest
e manda uma mensagem pela Bot API do Telegram quando o silo entra ou sai do alerta ou quando a placa cai pelo LWT.

```
Broker ──grupo3/alerta, grupo3/status──► notificador ──HTTPS (Bot API)──► Telegram (celular do operador)
```

A decisão de alertar continua na placa (limiar com histerese, LED aceso mesmo sem rede); o notificador só repassa a
mudança de estado. Ele não depende do banco nem do servidor do painel, então pode rodar em qualquer máquina com acesso
ao broker e à internet.
