# TASKS — Backlog vivo

> Formato e regras em `CLAUDE.md` §4. Status: `todo | doing | review | done | blocked`.
> Responsável `—` = ainda não atribuído; o grupo distribui.

**Marco atual:** M2 — Sensoriamento (em review, aguardando o teste na placa; T2.9 todo) · M3, M4, M5 e M6 adiantados sem a placa (exceções, ver cada marco) · M0 (`v0.0.0`) e M1 (`v0.1.0`) fechados

> **Decisões em aberto:** ver [`docs/decisoes-pendentes.md`](docs/decisoes-pendentes.md) — o que falta decidir para cada marco, com opções e recomendação.

> **Nota (2026-10-20):** T1.2, T1.3, T1.4 e T1.5 foram implementadas na branch `m1/wip-botoes-silo`
> enquanto este arquivo estava fora do repositório, e registradas aqui depois. Os commits dessa branch
> não têm `Refs:` nem seguem a regra de uma branch por task.

---

## M0 — Fundação (setup e decisões) · tag `v0.0.0`

### T0.1 — Criar estrutura de pastas, .gitignore e README inicial
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** criar o esqueleto de pastas definido em `CLAUDE.md` §2, um `.gitignore` que bloqueie segredos e artefatos de build, e um README inicial.
- **Critérios de aceite:**
  - [x] Pastas `docs/{decisoes,entregas}`, `firmware/`, `backend/{ingest,anchor}`, `dashboard/` existem no repo
  - [x] `.gitignore` cobre `config.h`, `.env`, `.pio/`, `node_modules/`, `*.db`, chaves/mnemônicos
  - [x] README descreve o projeto, a estrutura e aponta para `CLAUDE.md` e `TASKS.md`
- **Evidência:** `docs/entregas/M0/t0.1-estrutura.txt` (saída de `git ls-files`)

### T0.2 — Migrar código da AP02 para firmware/ com config.h
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.1
- **Descrição:** trazer o projeto PlatformIO da AP02 para `firmware/` sem mudar comportamento, movendo SSID, senha, IP do broker e nº do grupo para `config.h` (ignorado) com `config.example.h` versionado.
- **Critérios de aceite:**
  - [x] `pio run` em `firmware/` compila sem erros
  - [x] Nenhum segredo em arquivo versionado (`git grep` por SSID/senha/IP retorna vazio)
  - [x] Build falha com mensagem clara se `config.h` não existir
- **Evidência:** `docs/entregas/M0/t0.2-pio-run.log`

### T0.3 — Registrar ADR 0001: escolha da testnet blockchain
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** decidir entre Cardano Preprod e EVM testnet (Sepolia/Amoy) e registrar o porquê em `docs/decisoes/0001-rede-blockchain.md`. Decisão do grupo.
- **Critérios de aceite:**
  - [x] ADR com contexto, opções, decisão e consequências
  - [x] Campo "Rede blockchain" do `CLAUDE.md` §1 preenchido
- **Evidência:** [`docs/decisoes/0001-rede-blockchain.md`](docs/decisoes/0001-rede-blockchain.md) — Cardano Preprod

### T0.4 — Registrar ADR 0002: dashboard Node-RED vs web
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** escolher a tecnologia do dashboard e registrar em `docs/decisoes/0002-dashboard.md`. Decisão do grupo.
- **Critérios de aceite:**
  - [x] ADR com contexto, opções, decisão e consequências
  - [x] Linha "Dashboard" da stack no `CLAUDE.md` §2 atualizada
- **Evidência:** [`docs/decisoes/0002-dashboard.md`](docs/decisoes/0002-dashboard.md) — web própria (Vite + React + TS)

### T0.5 — Definir tema/sensor e escrever docs/arquitetura.md
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** fechar o domínio do projeto e o(s) sensor(es)/atuador(es) usados; documentar a arquitetura em `docs/arquitetura.md`. Decisão do grupo.
- **Tema confirmado em 2026-10-20:** controle de lotes de um silo de grãos, com botão amarelo (GPIO 19) = entrada e vermelho (GPIO 21) = saída (ver T1.5).
- **Hardware decidido em 2026-10-22:** DHT11 + HC-SR04, LED de alerta e LED de ventilação (itens 1–5 de [`docs/decisoes-pendentes.md`](docs/decisoes-pendentes.md)). Escotilha do silo manual, sem eletrônica.
- **Critérios de aceite:**
  - [x] Campo "Tema/domínio" do `CLAUDE.md` §1 preenchido
  - [x] `docs/arquitetura.md` com diagrama, componentes, tasks FreeRTOS previstas e pinagem
- **Medidas para a impressão 3D:** o grupo optou por usar as medidas padrão das peças, sem medir (§3 do `arquitetura.md`), com folgas maiores e uma peça de teste antes do silo. A pinagem é conferida na montagem (M2).
- **Evidência:** `docs/arquitetura.md`

### T0.6 — Criar docs/topicos-mqtt.md com contrato inicial
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.5
- **Descrição:** registrar o contrato de tópicos e payloads (legado `/botao/status` + `/<grupo>/status`, `/<grupo>/telemetria`, `/<grupo>/cmd`) antes de qualquer implementação.
- **Critérios de aceite:**
  - [x] Cada tópico com direção, QoS, retain e exemplo de payload JSON (`device_id`, `ts`, `seq`)
  - [x] Payload de telemetria reflete o sensor definido em T0.5: `grupo3/telemetria` com temperatura e umidade (DHT11) e distância/nível (HC-SR04)
  - [x] `grupo3/cmd` definido (ventilação manual), com confirmação em `grupo3/ventilacao`; alerta por limiar em `grupo3/alerta`
- **Observações:** cada tópico tem o seu próprio `seq`; o `ts` da telemetria é o da leitura. O PubSubClient só publica em QoS 0.
- **Evidência:** `docs/topicos-mqtt.md`

### T0.7 — Modelar o silo em 3D e gerar os STLs
- **Marco:** M0
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.5
- **Descrição:** gerar as peças do silo para a impressora do grupo (12 × 12 × 12 cm) a partir das medidas do §3 de `docs/arquitetura.md`, com o modelo paramétrico versionado em `hardware/silo-3d/`. Pedido do grupo, fora do roadmap original.
- **Critérios de aceite:**
  - [x] Script gera base, tampa da base, corpo, tampa do silo, capa do sensor, escotilha e peça de teste em STL
  - [x] Toda peça cabe em 120 × 120 × 120 mm e é sólida fechada (manifold)
  - [x] README com orientação de impressão, quantidade de cada peça e montagem
  - [x] Ventoinha 120 × 120 × 25 entre a base e a tampa da base (parafusos M3) e caminho do ar: rasgos na base, tampa da base, piso do silo e respiros furados
  - [x] ~~Peça de teste impressa e conferida com o HC-SR04, um LED e um botão~~ — o grupo imprimiu o silo inteiro e montou o protótipo com o HC-SR04, os LEDs e os botões nos encaixes (fotos no relatório, `docs/relatorio/figuras/prototipo*.jpg`), o que cobre o que a peça de teste conferiria
  - [x] Tampa da base e tampa do silo em 2D (DXF, `hardware/silo-3d/dxf/`), com o mesmo número de furos e a mesma área da chapa que os STLs
- **Evidência:** `hardware/silo-3d/stl/` e `step/` (versão reparada, enviada ao professor em 2026-10-29), `docs/entregas/M0/t0.7-silo-3d.png` (prévia) e fotos do silo impresso e montado (`docs/relatorio/figuras/prototipo.jpg`, `prototipo-tampa.jpg`, `prototipo-fiacao.jpg`)

---

## M1 — Firmware base robusto · tag `v0.1.0` · **fechado em 2026-10-20**

Resumo e evidências: [`docs/entregas/M1/README.md`](docs/entregas/M1/README.md).

**Critério do marco:** desconectar o broker e reconectar sem reset; LWT visível no broker.

### T1.1 — Modularizar o firmware em wifi_mqtt.* e botao.*
- **Marco:** M1
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T1.3
- **Descrição:** tirar do `main.cpp` a conexão Wi-Fi/MQTT e a leitura dos botões, sem mudar comportamento. Fica depois da T1.3 para não mover código que ainda vai mudar.
- **Critérios de aceite:**
  - [x] Módulos `wifi_mqtt.{h,cpp}`, `botao.{h,cpp}` e `log_serial.{h,cpp}` (headers em `include/`); `main.cpp` fica com o `setup()` e a `TaskComunicacao` (regra do silo: contadores e JSON)
  - [x] `pio run` sem warnings novos
  - [x] Mesmo teste da T1.5 na placa dá o mesmo resultado (3 entradas + 3 saídas → `saldo:0`)
- **Evidência:** `docs/entregas/M1/t1.1-modularizacao.log`

### T1.2 — Publicar eventos em JSON com ArduinoJson
- **Marco:** M1
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.6
- **Descrição:** trocar o payload de texto por JSON com `device_id`, `ts`, `seq` e `evento`, no tópico `grupo3/silo/evento`.
- **Critérios de aceite:**
  - [x] Contrato registrado em `docs/topicos-mqtt.md` antes do código
  - [x] Payload com `device_id`, `ts`, `seq`, `evento` + contadores `entradas`, `saidas`, `saldo`
  - [x] `seq` sobe de 1 em 1 sem buracos (log: 1 a 6)
  - [x] Placa publica em `grupo3/silo/evento`; o legado `/botao/status` foi descontinuado
- **Evidência:** `docs/entregas/M1/t1.2-t1.4-json-ntp.log` · commit `63305ac`

### T1.3 — Reconexão Wi-Fi/MQTT resiliente + LWT
- **Marco:** M1
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T1.2
- **Descrição:** reconectar sem travar a `TaskComunicacao` (uma tentativa a cada 5 s) e publicar o estado da placa em `grupo3/status`, com o `offline` vindo do LWT. Evento só sai da fila depois de publicado, para não se perder numa queda.
- **Critérios de aceite:**
  - [x] Tópico `grupo3/status` registrado em `docs/topicos-mqtt.md`
  - [x] `pio run` compila sem warnings novos
  - [x] `{"status":"online"}` retido em `grupo3/status` ao conectar
  - [x] Após a queda da conexão MQTT, a placa reconecta sozinha em ≤ 5 s, sem reset
  - [x] Botão apertado durante a queda é publicado na volta, com o `seq` seguinte — verificado no boot, com o MQTT ainda conectando (`docs/entregas/M1/t1.1-modularizacao.log`)
  - [x] Placa desligada → broker publica `{"status":"offline"}` em ≤ ~25 s (24 s no teste)
- **Evidência:** `docs/entregas/M1/t1.3-reconexao-lwt.log` (monitor serial + mensagens do broker)

### T1.4 — Sincronizar horário via NTP para o ts
- **Marco:** M1
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T1.2
- **Descrição:** acertar o relógio via SNTP (UTC) e marcar o `ts` no momento do aperto, levando-o pela fila junto com o evento.
- **Critérios de aceite:**
  - [x] `ts` em segundos Unix UTC, coerente com o horário real (log de 2026-10-20 ~11h46 BRT)
  - [x] `ts` vai como `null` enquanto o NTP não sincronizou
  - [x] `ts` é o horário do aperto, não o da publicação
- **Evidência:** `docs/entregas/M1/t1.2-t1.4-json-ntp.log` · commit `63305ac`

### T1.5 — Contar entrada e saída de lotes do silo com dois botões
- **Marco:** M1
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.2
- **Descrição:** estender o botão da AP02 para dois botões (entrada e saída), mantendo o padrão ISR → semáforo → task → fila → comunicação, com uma `TaskBotao` por botão. Task registrada depois de implementada; histórico em `docs/sessoes/2026-10-15-botoes-silo.md`.
- **Critérios de aceite:**
  - [x] Amarelo (GPIO 19) = entrada, vermelho (GPIO 21) = saída, ambos com `INPUT_PULLUP`
  - [x] 3 entradas + 3 saídas na placa → `saldo=0`, sem eventos fantasmas
  - [x] Modo de diagnóstico de pinos removido do firmware
- **Evidência:** `docs/entregas/M1/t1.2-t1.4-json-ntp.log` · commits `1df4aa3`, `04d84a8`, `206418e`

## M2 — Sensoriamento · tag `v0.2.0`

**Critério do marco:** telemetria contínua com `seq` sem buracos por 10 min.

> **Fechado em 2026-12-03 (tag `v0.2.0`):** 131 mensagens de telemetria seguidas na placa real, `seq` 4–134 sem
> buracos (`docs/entregas/M2/t2.2-telemetria.log`). Ficaram de fora, por decisão do Davi: o NTC (T2.8/T2.9 `blocked`)
> e o teste de volta do alerta para `NORMAL` (T2.3). A T2.6 (teste dos LEDs RGB, que saíram do projeto) segue em
> `review` só por falta da foto.

> O protótipo ainda não foi montado: o código das tasks do M2 é escrito e compilado antes, e cada task fica em
> `review` até ser testada na placa, com a evidência salva em `docs/entregas/M2/`.

### T2.1 — Ler o DHT11 e o HC-SR04 numa task periódica
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.6
- **Descrição:** criar a `TaskSensores` (módulo `sensores.*`), que a cada 5 s lê temperatura e umidade (DHT11, GPIO 4) e a distância até o grão (HC-SR04, TRIG 26 / ECHO 27), calcula o nível em % e registra a leitura no log serial. A publicação fica para a T2.2.
- **Critérios de aceite:**
  - [x] `pio run` sem warnings novos (`docs/entregas/M2/t2.1-pio-run.log`)
  - [x] Na placa, uma linha `[SENSOR]` a cada 5 s com temperatura, umidade, distância e nível coerentes (Placa em 2026-12-03: 22–24 °C, 82–95 %, 10,3–11,4 cm; o HC-SR04 acompanhou um objeto no teste de montagem)
  - [x] Com o DHT11 ou o HC-SR04 desligado, o campo dele sai como falha, sem travar a task (Placa em 2026-12-03: falhas do DHT11 por mau contato saíram como `falha`/`null` e a task seguiu, 131 leituras seguidas)
  - [x] Os botões continuam contando entradas e saídas com a `TaskSensores` rodando (4 eventos durante o teste de 10 min)
  - [x] Prioridade, stack e núcleo justificados em `docs/arquitetura.md` §4; folga de stack registrada no log (2240 de 4096 bytes, `docs/entregas/M2/t2.1-boot.log`)
- **Evidência:** `docs/entregas/M2/t2.1-pio-run.log` + `docs/entregas/M2/t2.1-boot.log` + `docs/entregas/M2/m2-placa-2026-12-03-serial.log` (linhas `[SENSOR]` da placa real)

### T2.2 — Publicar a telemetria em grupo3/telemetria
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.1
- **Descrição:** a `TaskSensores` põe cada leitura numa fila própria, e a `TaskComunicacao` publica em `grupo3/telemetria` conforme o contrato, com `seq` próprio do tópico e o `ts` da leitura.
- **Critérios de aceite:**
  - [x] Payload igual ao de `docs/topicos-mqtt.md` (campos com falha saem como `null`)
  - [x] 10 min de telemetria no broker com `seq` sem buracos: 131 mensagens, seq 4–134, em 2026-12-03 (`docs/entregas/M2/t2.2-telemetria.log`)
  - [x] Leituras feitas durante uma queda do broker são publicadas na volta, em ordem, até o tamanho da fila (Placa em 2026-12-03, no boot: leituras 1–3 feitas antes do MQTT conectar saíram em ordem na conexão, `t2.1-boot.log`; queda no meio da operação não foi provocada)
- **Em review:** código compilado (`pio run` sem warnings, `docs/entregas/M2/t2.2-pio-run.log`); falta rodar 10 min na placa. Dá para testar sem os sensores ligados: temperatura e umidade saem `null`; ligar o ECHO ao GND para a distância também sair `null` em vez de ruído do pino solto.
- **Evidência:** `docs/entregas/M2/t2.2-telemetria.log` (mensagens do broker)

### T2.3 — Acender o LED de alerta por limiar e publicar em grupo3/alerta
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.2
- **Descrição:** ao cruzar 30 °C / 70% (volta em 28 °C / 65%), a placa acende o LED vermelho (GPIO 22), mesmo sem rede, e publica a mudança de estado em `grupo3/alerta` (retido).
- **Critérios de aceite:**
  - [x] ~~acende o LED~~ e publica `"ATIVO"` com o motivo (Placa em 2026-12-03: `ATIVO` por `UMIDADE`, sala a 82–95 %; o LED saiu na T2.12)
  - [ ] Ao esfriar abaixo de 28 °C e 65%, ~~o LED apaga e~~ sai `"NORMAL"`, sem piscar perto do limite — **não testado na placa**: a sala não ficou abaixo de 65 %; Davi decidiu fechar sem este teste (2026-12-03)
  - [x] ~~Com o broker fora, o LED continua respondendo ao limiar~~ — sem LED desde a T2.12; o alerta foi avaliado no boot antes da conexão (`[ALERTA] ATIVO` em `t2.1-boot.log`)
- **Observações:** o alerta roda dentro da `TaskSensores`, sem notify (motivo em `docs/arquitetura.md` §4). A volta para `NORMAL` está coberta pelos testes do simulador, que repete a mesma regra (T6.7, `docs/entregas/M6/T6.7-notificador-simulador.log`), mas não pela placa.
- **Evidência:** `docs/entregas/M2/t2.3-pio-run.log` + `docs/entregas/M2/t2.1-boot.log` (`[ALERTA] ATIVO` antes da conexão) + `docs/entregas/M2/m2-placa-2026-12-03-serial.log` (publicação em `grupo3/alerta`)

### T2.4 — Ligar a ventilação por comando em grupo3/cmd
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.2
- **Descrição:** a placa assina `grupo3/cmd`, a `TaskComunicacao` repassa o comando por fila à `TaskAtuador`, que liga/desliga o LED de ventilação (GPIO 23) e confirma em `grupo3/ventilacao` (retido).
- **Critérios de aceite:**
  - [x] `LIGAR`/`DESLIGAR` publicado à mão no broker volta em `grupo3/ventilacao` com o `cmd_seq` em < 1 s (~850 ms na placa, 2026-12-03). O LED saiu na T2.12 (decisão 14: ventilação só pelo MQTT)
  - [x] Comando com JSON inválido, `device_id` de outra placa ou valor desconhecido é descartado com log (também comando desconhecido)
  - [x] Depois de um reboot a ventilação começa desligada e publica `"DESLIGADA"`
- **Em review:** todos os critérios testados na placa em 2026-12-03 (`docs/entregas/M2/t2.4-comando.log`); falta só o merge na `main`.
- **Evidência:** `docs/entregas/M2/t2.4-comando.log` + vídeo do LED

### T2.5 — Ajustar a pinagem do firmware ao protótipo montado
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.4
- **Descrição:** o protótipo foi montado e testado com `firmware/teste-montagem/` (2026-11-19). O firmware, o esquemático e a pinagem documentada passam a seguir a placa: DHT11 no GPIO 25, TRIG no 5, ECHO no 14, botões no 19/21, LEDs no 22/23.
- **Critérios de aceite:**
  - [x] Sensores no firmware: DHT11 no GPIO 25, TRIG no 5, ECHO no 14; `pio run` sem warnings novos
  - [x] LEDs de alerta e ventilação mantidos no 22 (vermelho) e 23 (azul), sem conflito com o DHT11
  - [x] `docs/arquitetura.md` §2, `docs/decisoes-pendentes.md` e `hardware/esquematico/diagram.json` mostram a pinagem nova
  - [x] Teste de montagem na placa: botões, DHT11 e HC-SR04 respondendo (`firmware/teste-montagem/`)
  - [x] Firmware principal na placa: linhas `[SENSOR]` com temperatura, umidade e distância coerentes (Placa em 2026-12-03, `m2-placa-2026-12-03-serial.log`)
- **Evidência:** `docs/entregas/M2/m2-placa-2026-12-03-serial.log` (monitor serial do firmware principal) + `docs/entregas/M2/t2.11-bancada.log`

### T2.6 — Testar na bancada os dois LEDs RGB
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** programa de teste separado do firmware (env `teste-rgb` no PlatformIO) que passa cada LED RGB por vermelho, verde, azul, amarelo, ciano, magenta, branco e apagado, para conferir a montagem antes de usar os LEDs no firmware. Task registrada depois de implementada.
- **Critérios de aceite:**
  - [x] `pio run -e teste-rgb` e `pio run -e esp32dev` compilam; o firmware principal não inclui `src/testes/`
  - [x] Pinos: LED 1 R=GPIO15, G=GPIO2, B=GPIO4 · LED 2 R=GPIO26, G=GPIO32, B=GPIO33 (o R do LED 2 saiu do GPIO35, que só funciona como entrada)
  - [x] As 8 cores aparecem nos dois LEDs na placa (confirmado pelo grupo)
- **Observações:** os LEDs RGB testados aqui saíram da montagem em 2026-11-26 (decisão 13): o protótipo final usa dois LEDs comuns, que confirmam os botões (T2.12). O env `teste-rgb` continua compilando (`docs/entregas/M6/T6.5-estrutura.log`).
- **Evidência:** confirmação do grupo na bancada (2026-11) + `docs/entregas/M6/T6.5-estrutura.log` (`pio run -e teste-rgb`); os LEDs que ficaram aparecem em `docs/relatorio/figuras/prototipo.jpg`

### T2.8 — Testar na bancada o termistor no GPIO34
- **Marco:** M2
- **Status:** blocked
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** programa de teste separado do firmware (env `teste-termistor` no PlatformIO) que lê o NTC no GPIO34 e imprime a leitura bruta, a tensão e a temperatura nas duas montagens possíveis do divisor, para conferir a ligação antes de integrar (T2.9). Task registrada depois de implementada.
- **Critérios de aceite:**
  - [x] `pio run -e teste-termistor` compila; o firmware principal não inclui `src/testes/`
  - [x] Leitura estável em repouso (variação ≤ 0,01 V) e longe de 0 V / 3,3 V
  - [x] Aquecer com os dedos muda a leitura e ela volta ao soltar; montagem identificada: `3V3 — NTC — GPIO34 — 10k — GND` (21,5 °C em repouso, 28,8 °C com o dedo)
  - [ ] Temperatura do NTC a até ±2 °C do DHT11 lado a lado (confere `BETA` e `R_NOMINAL`)
- **Bloqueio (2026-12-03):** o NTC foi deixado de lado junto com a T2.9; o último critério (±2 °C do DHT11) só volta se o grupo trouxer o NTC de volta.
- **Evidência:** `docs/entregas/M2/t2.8-termistor.log`

### T2.9 — Integrar o termistor do fundo do silo na TaskSensores e na telemetria
- **Marco:** M2
- **Status:** blocked
- **Responsável:** Davi
- **Depende de:** T2.8
- **Descrição:** a `TaskSensores` passa a ler o NTC (GPIO34, montagem da T2.8) a cada 5 s, junto com o DHT11 e o HC-SR04, e a leitura vai no campo novo `temperatura_fundo` de `grupo3/telemetria`. Decisão do grupo (2026-12-03): o NTC do D34 fica no fundo do silo e o DHT11 no topo; o NTC do GPIO35 (T2.11) fica fora. Alerta por limiar do NTC fica fora desta task.
- **Critérios de aceite:**
  - [x] Campo novo registrado em `docs/topicos-mqtt.md` (tipo número \| `null`, °C com 1 casa) **antes** do código; `docs/arquitetura.md` §2 com o GPIO34
  - [x] Pino em `sensores.h`; resistor fixo, R nominal e beta com padrão em `sensores.h` e sobrescrevíveis no `config.h` (documentados no `config.example.h`); leitura com média de amostras e `analogReadMilliVolts`
  - [x] NTC desconectado ou em curto (ADC perto de 0 ou de 4095) sai como `null`, sem travar a task (placa em 2026-12-03, NTC solto no começo do teste: `fundo=falha` e `"temperatura_fundo":null`)
  - [ ] Na placa, linha `[SENSOR]` com a temperatura do NTC; segurar o NTC sobe o valor; payload no broker com o campo novo (em 2026-12-03 o campo chegou ao broker, mas o NTC leu 15–18 °C com o DHT11 em 24 °C e oscilando ±1 °C: conferir fiação/resistor e repetir)
  - [x] Validador do `ingest` aceita o campo (`npm test` passando, 68 testes) e o simulador publica o campo; `pio run` sem warnings novos
- **Bloqueio (2026-12-03):** na placa o NTC leu 15–18 °C com o DHT11 em 24 °C, oscilando ±1 °C. Davi decidiu deixar o NTC de lado: a função `sensoresLerNtcCelsius()` fica no firmware, mas sem chamada, e o campo `temperatura_fundo` saiu da telemetria, do log `[SENSOR]`, do contrato, do validador e do simulador (o painel nunca chegou a mostrá-lo). Destrava quando o grupo conferir a fiação/resistor e decidir trazer o NTC de volta.
- **Evidência:** `docs/entregas/M2/t2.9-termistor.log` (monitor serial + mensagens do broker)

### T2.10 — Trocar os pinos dos LEDs para a fiação montada
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.3, T2.4
- **Descrição:** o grupo montou um LED vermelho no GPIO 23 e um amarelo no GPIO 22 (antes estavam no 35, que só funciona como entrada, e no 32). O firmware passa a usar o 23 para o alerta e o 22 para a ventilação, para o vermelho continuar sendo o alerta. Fecha a decisão 13 de `docs/decisoes-pendentes.md`.
- **Critérios de aceite:**
  - [x] `LED_ALERTA_PIN` = 23 e `LED_VENTILACAO_PIN` = 22; `pio run -e esp32dev` sem warnings novos
  - [x] `docs/arquitetura.md` §2, `docs/decisoes-pendentes.md` §13 e `hardware/esquematico/diagram.json` com a pinagem nova
  - [x] Bancada: segurar o botão amarelo acende o LED amarelo (D22) e o vermelho acende o LED vermelho (D23) (confirmado pelo Davi em 2026-12-03, no firmware principal)
  - [x] ~~Na placa: comando `ligar` em `grupo3/cmd` acende o LED amarelo e `desligar` apaga~~ — substituído pela T2.12 (LEDs só confirmam os botões)
  - [x] ~~acende o LED vermelho e~~ publica em `grupo3/alerta` com umidade > 70% (Placa em 2026-12-03; LED substituído pela T2.12)
- **Evidência:** `docs/entregas/M2/m2-placa-2026-12-03-serial.log` + `docs/entregas/M2/t2.4-comando.log` + foto dos LEDs no protótipo (`docs/relatorio/figuras/prototipo.jpg`)

### T2.11 — Testar na bancada a montagem completa do checkpoint
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.8, T2.10
- **Descrição:** o `esp32-esp8266/teste-montagem` confere num único upload todo o hardware do checkpoint: DHT11, HC-SR04, botões, LEDs e o NTC do GPIO34. O grupo chegou a ligar um segundo NTC no GPIO35, mas decidiu (2026-12-03) deixá-lo fora do projeto; o teste voltou a ler só o D34. A integração do NTC na telemetria é a T2.9.
- **Critérios de aceite:**
  - [x] `pio run` do `teste-montagem` sem warnings
  - [x] ~~NTC D34 com temperatura ambiente plausível~~ — NTC deixado de lado em 2026-12-03 (T2.9 blocked)
  - [x] DHT11, HC-SR04, botões e LEDs (D22/D23) respondendo (DHT11 e HC-SR04 em `t2.11-bancada-2026-12-03.log`; botões e LEDs no firmware principal no mesmo dia)
- **Observações:** o log de 2026-12-01 (`t2.11-bancada.log`) foi feito com os dois NTCs ainda sem alimentação (leitura 0 V) e não vale como evidência final.
- **Evidência:** `docs/entregas/M2/t2.11-bancada-2026-12-03.log` (o `t2.11-bancada.log` de 01/12 é a tentativa com os NTCs sem alimentação)

### T2.12 — Usar os LEDs dos GPIO 22/23 como confirmação dos botões
- **Marco:** M2
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.10
- **Descrição:** no teste na placa de 2026-12-03, os dois LEDs ficaram acesos direto (alerta pela umidade de 95% e ventilação ligada por comando). Davi decidiu que os LEDs servem para confirmar o aperto: amarelo (GPIO 22) com o botão de entrada (amarelo), vermelho (GPIO 23) com o de saída (vermelho). Repete a lógica da T2.7 (que usava os GPIO 33/32) na pinagem montada. Alerta e ventilação ficam sem LED e continuam no MQTT.
- **Critérios de aceite:**
  - [x] `pio run -e esp32dev` sem warnings novos
  - [x] Na placa: apertar a entrada acende o amarelo e apertar a saída acende o vermelho, junto com a linha `[BOTAO]`; soltar apaga (após o debounce de 200 ms) — confirmado pelo Davi em 2026-12-03 (`docs/entregas/M2/m2-placa-2026-12-03-serial.log`)
  - [x] Na placa: alerta ativo e comando `LIGAR` em `grupo3/cmd` não acendem LED, mas continuam publicando em `grupo3/alerta` / `grupo3/ventilacao` (Placa em 2026-12-03, confirmado pelo Davi; `t2.4-comando.log`)
  - [x] `docs/arquitetura.md` §2 com a função nova dos LEDs
- **Observações:** a `TaskBotao` acende o LED do próprio botão ao confirmar o aperto e apaga depois do debounce; a ISR não muda. `LED_ALERTA_PIN` e `LED_VENTILACAO_PIN` deixaram de ser definidos, e o código dos dois LEDs fica sob `#ifdef` (basta definir um GPIO livre para voltar). Substitui a T2.7 (GPIO 33/32, branch não mesclada).
- **Evidência:** `docs/entregas/M2/m2-placa-2026-12-03-serial.log` (linhas `[BOTAO]`) + `docs/entregas/M2/t2.4-comando.log` + foto dos LEDs no painel do protótipo (`docs/relatorio/figuras/prototipo.jpg`)

## M3 — Ingestão e persistência · tag `v0.3.0`

**Critério do marco:** 100% das mensagens do M2 persistidas; testes passando.

> **Fechado em 2026-12-03 (tag `v0.3.0`), com a placa real:** banco novo só com dados da placa; telemetria `seq` 58–176
> (119 de 119) e eventos `seq` 3–9 (7 de 7) gravados, 0 ocorrências de seq; `npm test` 67/67
> (`docs/entregas/M3/m3-placa-real-banco.txt`, `docs/entregas/M3/m3-placa-real-servidor.log`).

> **Exceção à regra "não pular marco" (decidida pelo grupo em 2026-10-27):** o M3 começou antes de o M2 ser testado
> na placa, porque o protótipo ainda não foi montado e o backend não depende do hardware, só do contrato MQTT
> (`docs/topicos-mqtt.md`). Até a placa ficar pronta, um **simulador** (T3.0) publica as mesmas mensagens que o firmware
> do M2. Condições:
> - o M3 só **fecha** (tag `v0.3.0`) depois de o M2 fechar (`v0.2.0`) e de o critério acima ser repetido com a placa real;
> - evidências feitas com o simulador ficam marcadas como `-simulador` no nome do arquivo;
> - o simulador segue o contrato, não o contrário: se o firmware e o simulador divergirem, vale o contrato.

### T3.0 — Criar o simulador da placa e o broker de desenvolvimento
- **Marco:** M3
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T0.6
- **Descrição:** projeto Node.js + TypeScript em `backend/` com um simulador que publica o que o firmware do M2 publica (status com LWT, telemetria a cada 5 s, eventos dos botões, alerta com histerese, resposta a `grupo3/cmd`) e um broker MQTT local para desenvolver sem instalar o Mosquitto. Pedida pela exceção acima, fora do roadmap original.
- **Critérios de aceite:**
  - [x] `npm run broker` sobe um broker em `localhost:1883`
  - [x] `npm run simulador` publica nos 5 tópicos da placa, com payloads iguais aos exemplos do contrato
  - [x] Comando `LIGAR` em `grupo3/cmd` volta em `grupo3/ventilacao` com o `cmd_seq`; comandos inválidos são descartados
  - [x] Opções para simular perda e repetição de mensagens (para testar a T3.3)
  - [x] `npm run build` (checagem de tipos) sem erros
- **Observações:** teclas (ou linhas na entrada) aquecem, esfriam e apertam os botões, para a demo e para roteiros de teste. Como rodar: `backend/README.md`.
- **Evidência:** `docs/entregas/M3/t3.0-simulador.log` (logs do simulador e do broker: telemetria, perda, repetição, falha de sensor, comandos, alerta com histerese, retidos e LWT)

### T3.1 — Assinar os tópicos da placa e validar o schema no serviço ingest
- **Marco:** M3
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.0
- **Descrição:** o serviço `ingest` assina os tópicos publicados pela placa e valida cada payload contra o contrato; mensagem inválida é rejeitada com o motivo no log.
- **Critérios de aceite:**
  - [x] Assina `grupo3/silo/evento`, `grupo3/telemetria`, `grupo3/alerta`, `grupo3/ventilacao` e `grupo3/status`
  - [x] Payload fora do contrato (JSON inválido, campo faltando, tipo errado) é rejeitado com o motivo no log
  - [x] Reconecta sozinho se o broker cair
- **Observações:** validador escrito à mão em `backend/ingest/contrato.ts`, sem dependência nova (o contrato é pequeno e o motivo da rejeição sai em português). Campos a mais são aceitos. `grupo3/ventilacao` é validado, mas não vai ao painel (decisão 14). Testes em `contrato.test.ts` (15 testes no total, todos passando).
- **Evidência:** `docs/entregas/M3/t3.1-ingest-simulador.log` (6 payloads rejeitados com motivo; broker derrubado e reconexão em 6 s)

### T3.2 — Persistir as mensagens no SQLite com hash SHA-256
- **Marco:** M3
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.1
- **Descrição:** gravar cada mensagem válida na tabela `leituras`, com o payload bruto exatamente como chegou e o SHA-256 dele, base da Merkle root do M5.
- **Critérios de aceite:**
  - [x] Tabela `leituras` com tópico, `device_id`, `seq`, `ts`, horário de recebimento, payload bruto e hash
  - [x] O hash gravado bate com o SHA-256 do payload recalculado a partir do banco
  - [x] O banco é criado sozinho na primeira execução e fica fora do git
- **Observações:** `backend/ingest/banco.ts` com better-sqlite3 (já previsto na stack e no ADR 0002). Grava as mensagens válidas dos cinco tópicos; o hash é o SHA-256 dos bytes recebidos do broker, e o payload é guardado como texto sem reformatar (bytes que não são UTF-8 são recusados para o hash continuar recalculável). `.gitignore` passou a cobrir também `*.db-wal`/`*.db-shm` (modo WAL). Testes em `banco.test.ts` (hash conhecido, colunas, payload byte a byte, adulteração detectada); 21 testes no total, todos passando.
- **Evidência:** `docs/entregas/M3/t3.2-dump-simulador.txt` (20 linhas gravadas do simulador em 60 s, 0 com hash divergente)

### T3.3 — Detectar seq faltante ou duplicado e registrar
- **Marco:** M3
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.2
- **Descrição:** por placa e por tópico, comparar o `seq` com o anterior e registrar buracos, duplicatas e reboots (seq que volta a 1).
- **Critérios de aceite:**
  - [x] Buraco (ex.: 7 → 9) registrado com o intervalo faltante
  - [x] Duplicata (mesmo `seq` e mesmo payload) registrada e não gravada de novo
  - [x] Reboot (`seq` menor que o anterior) registrado como reboot, não como erro
- **Observações:** lógica em `backend/ingest/sequencia.ts` (sem dependência nova); ocorrências no log (`[SEQ]`) e na tabela `ocorrencias_seq`. Duplicata = mesmo SHA-256 já visto no boot atual, o que pega também reentrega fora de ordem; não é gravada nem repassada ao painel. `seq` menor ou igual com payload novo = reboot; se o novo boot não começou em 1, também registra o buraco 1..seq-1. O servidor retoma o último `seq` de cada fluxo do banco ao subir. Limitação: a primeira mensagem de um fluxo desconhecido não tem com o que comparar (no teste, a perda de `grupo3/ventilacao` seq 1 não virou buraco). `/api/saude` passou a mostrar `ocorrencias_seq`. Testes em `sequencia.test.ts`; 28 testes no total, todos passando.
- **Evidência:** `docs/entregas/M3/t3.3-seq-simulador.log` (simulador com `--perda 0.15 --repeticao 0.15` por 60 s + reboot: 13/13 perdas de telemetria acusadas, 12/12 duplicatas descartadas, 0 linhas repetidas no banco, 2 reboots) e `docs/entregas/M3/t3.3-npm-test.log`

### T3.4 — Testar o validador, o hash e a detecção de seq
- **Marco:** M3
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.3
- **Descrição:** testes automáticos (`npm test`) do validador do contrato, do hash e da detecção de `seq`, sem precisar de broker externo.
- **Critérios de aceite:**
  - [x] Um caso válido e casos inválidos para cada tópico
  - [x] Hash conhecido para um payload fixo
  - [x] Buraco, duplicata e reboot cobertos
  - [x] `npm test` passa
- **Observações:** a maior parte dos testes já tinha entrado com T3.1–T3.3 (`contrato.test.ts`, `banco.test.ts`, `sequencia.test.ts`). Esta task conferiu cada critério e fechou a única lacuna: o hash conhecido agora é de um payload real de telemetria (calculado fora do Node com `sha256sum`) e é conferido também na coluna `hash` gravada. 29 testes, todos passando; `tsc --noEmit` limpo.
- **Evidência:** `docs/entregas/M3/t3.4-npm-test.log`

## M4 — Dashboard · tag `v0.4.0`

> **Exceção à regra "não pular marco" (pedida em 2026-11-17, a referendar pelo grupo):** o enunciado da disciplina
> cobra um **protótipo do front-end** no Check Point (17/11) e dá 15 pts ao dashboard. A T4.0 adianta a tela com
> **dados simulados no navegador**, sem depender do M2 nem do M3. Condições (as mesmas da exceção do M3):
> - o M4 só **fecha** (tag `v0.4.0`) depois de M2 e M3 fecharem, com o critério do marco repetido com a placa real;
> - evidências feitas com dados simulados ficam marcadas como `-simulador` no nome do arquivo;
> - a fonte simulada segue o contrato (`docs/topicos-mqtt.md`); se divergirem, vale o contrato.

> **Fechado em 2026-12-03 (tag `v0.4.0`), com a placa real:** botões e telemetria no painel em < 2 s (T4.6), ventilação
> ligada e desligada pelo painel com confirmação da placa em ~1 s (T4.3), histórico do SQLite (T4.4). T4.0 e T4.5
> (protótipo e abas, do Luiz) fechadas junto, com os critérios já marcados.

### T4.0 — Criar o protótipo do dashboard com dados simulados
- **Marco:** M4
- **Status:** done
- **Responsável:** Luiz Felipe
- **Depende de:** T0.4, T0.6
- **Descrição:** projeto `dashboard/` (Vite + React + TS + Tailwind + Recharts, ADR 0002) com a tela de visão geral alimentada por uma fonte simulada que segue o contrato MQTT, atrás de uma interface (`FonteDados`) que o WebSocket do backend vai implementar depois. Pedida pela exceção acima.
- **Critérios de aceite:**
  - [x] `npm run build` (tipos + bundle) sem erros nem avisos
  - [x] Gráfico de temperatura/umidade com os limiares do alerta; nível de grão e saldo de lotes
  - [x] Selo online/offline (LWT) e último `seq` por tópico
  - [x] Botão da ventilação só muda de estado quando chega `grupo3/ventilacao` com o `cmd_seq` do comando; sem confirmação em 5 s, avisa
  - [x] Aviso de alerta com a histerese do contrato (ATIVO > 30 °C / 70 %; NORMAL < 28 °C e < 65 %)
  - [x] Tela marcada como **Simulado** e painel para simular a placa (clima, botões, queda)
  - [x] Sem estouro horizontal em 375 px nem em 1440 px
- **Observações:** a troca pela fonte real está descrita em `frontend/README.md` (pasta renomeada na T4.5). O histórico (T4.4) e a tela de integridade (M5) aparecem desabilitados no menu.
- **Evidência:** `docs/entregas/M4/T4.0-dashboard-desktop-simulador.png`, `docs/entregas/M4/T4.0-dashboard-celular-simulador.png`, `docs/entregas/M4/T4.0-npm-run-build.log`

### T4.5 — Organizar o frontend em abas de controle, dashboard e histórico
- **Marco:** M4
- **Status:** done
- **Responsável:** Luiz Felipe
- **Depende de:** T4.0
- **Descrição:** pedido do grupo em 2026-11-19 para cobrir o "visualização, interação e gestão" do enunciado: renomear `dashboard/` para `frontend/` e dividir a tela em três abas (**Controle**, **Dashboard** com mais gráficos e indicadores, **Histórico** em forma de log). Ainda com dados simulados, na mesma exceção da T4.0.
- **Critérios de aceite:**
  - [x] Pasta `frontend/`, com `CLAUDE.md`, README e ADR 0002 apontando para ela
  - [x] Controle: estado da placa, estado do alerta (LED vermelho) e movimentação de lotes
  - [x] Sem ventilação na interface: o grupo não tem como ligar/desligar um ventilador (pedido de 2026-11-19)
  - [x] Dashboard: ao vivo + indicadores e gráficos de 1 h / 6 h / 24 h (médias, mín./máx., tempo em alerta, lotes por hora, nível, falhas do DHT11)
  - [x] Histórico: log com filtro por tipo e período, busca e exportação CSV
  - [x] Nenhum gráfico com eixo duplo (temperatura e umidade separados)
  - [x] Navegação no celular (barra inferior) sem estouro horizontal em 375 px
  - [x] `npm run build` sem erros nem avisos
- **Observações:** a fonte simulada ganhou 24 h de histórico (1 leitura/min, semente fixa) e a interface `FonteDados` ganhou `consultar()`, que o backend vai implementar como REST (T4.4).
- **Evidência:** `docs/entregas/M4/T4.5-{controle,dashboard,historico}-desktop-simulador.png`, `docs/entregas/M4/T4.5-{dashboard,historico}-celular-simulador.png`, `docs/entregas/M4/T4.5-npm-run-build.log`

### T4.6 — Ligar o frontend à placa real por WebSocket
- **Marco:** M4
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.0, T4.5
- **Descrição:** servidor mínimo em `backend/ingest/` (Fastify) que assina os tópicos da placa no broker e repassa cada mensagem `{ topico, payload }` por WebSocket, com um buffer em memória para o histórico; no frontend, uma `FonteWebSocket` no lugar da `FonteSimulada`. Ainda sem SQLite nem validação completa (T3.1–T3.2 entram depois neste mesmo servidor). Mesma exceção de ordem dos marcos da T4.0.
- **Critérios de aceite:**
  - [x] `npm run servidor` no `backend/` conecta no broker do `.env` e loga cada mensagem recebida
  - [x] Navegador recebe por `ws://localhost:3000/ws` o buffer ao conectar e as mensagens novas em tempo real
  - [x] `GET /api/mensagens?desde=&ate=&topicos=` responde a consulta do histórico a partir do buffer
  - [x] Frontend abre com a fonte real por padrão (sem selo **Simulado**); `?dados=demo` volta ao simulado
  - [x] Com a placa ligada, apertar um botão ou mexer no HC-SR04 aparece no dashboard em < 2 s (2026-12-03: botões máx. 1,74 s e telemetria máx. 1,72 s contando do `ts` da placa; broker → painel ≤ 6 ms; `docs/entregas/M4/T4.6-latencia-placa.log`)
  - [x] `npm test` e `npm run build` passam no `backend/` e `npm run build` no `frontend/`
- **Observações:** testado em 2026-11-19 com broker local + simulador (WebSocket e REST) e contra o broker.hivemq.com, recebendo o alerta e o status retidos da placa real. Teste com a placa ligada em 2026-12-03 (prints do dashboard e do controle com a placa online).
- **Evidência:** `docs/entregas/M4/T4.6-dashboard-placa.png` e `docs/entregas/M4/T4.6-servidor.log`

### T4.3 — Ligar e desligar a ventilação pelo painel
- **Marco:** M4
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.4, T4.6
- **Descrição:** decisão 14 (2026-12-03): a ventilação fica só no MQTT, e o botão volta ao painel. O painel pede ao backend (`POST /api/cmd/ventilacao`), o backend publica em `grupo3/cmd` (contrato já previa: "o dashboard pede ao backend, e o backend publica") e repassa `grupo3/ventilacao` ao painel, que só muda o estado quando chega o `cmd_seq` do comando.
- **Critérios de aceite:**
  - [x] `POST /api/cmd/ventilacao` com `{ "valor": "LIGAR" | "DESLIGAR" }` publica em `grupo3/cmd` o payload do contrato (`device_id` da placa vista por último, `ts`, `seq` crescente, `comando`, `valor`) e devolve o `seq`; valor inválido → 400, sem placa vista → 409, broker fora → 503
  - [x] O `seq` do comando continua crescendo depois de reiniciar o servidor (retomado do maior `cmd_seq` gravado)
  - [x] `grupo3/ventilacao` chega ao painel pelo WebSocket e o estado retido aparece ao abrir
  - [x] Aba Controle: card da ventilação com estado e botão; o estado só muda com o `cmd_seq` de volta; sem confirmação em 5 s, avisa
  - [x] Na placa real: clicar no painel liga e desliga a ventilação, confirmado em `grupo3/ventilacao` em < 2 s (~1,0 s ligar, ~0,9 s desligar, 2026-12-03)
  - [x] `npm test` no backend e `npm run build` no frontend sem erros nem avisos
- **Observações:** o card do alerta deixou de falar em LED (saiu na T2.12). O Histórico ganhou o tipo **Ventilação**.
- **Evidência:** `docs/entregas/M4/T4.3-ventilacao-placa.log`, `T4.3-controle-{antes,aguardando,ligada,celular}.png`, `T4.3-npm-test.log` (71 testes), `T4.3-npm-run-build.log`

### T4.4 — Servir o histórico do painel a partir do SQLite
- **Marco:** M4
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.2, T4.6
- **Descrição:** o `/api/mensagens` e as mensagens recentes enviadas ao abrir o `/ws` passam a vir da tabela `leituras` (T3.2), e não mais do arquivo em memória da T4.6, que some ao reiniciar o servidor. O formato `{ topico, payload }` não muda, então o frontend fica igual. Mesma exceção de ordem dos marcos da T4.0.
- **Critérios de aceite:**
  - [x] `GET /api/mensagens?desde=&ate=&topicos=` responde a partir do SQLite, pelo `ts` da placa (ou pela chegada, quando o `ts` é `null`), só com os tópicos do painel
  - [x] Ao abrir o `/ws`, o painel recebe os últimos 10 min e o último status e alerta, mesmo que antigos
  - [x] Reiniciar o servidor não apaga o histórico: a mesma consulta devolve as mesmas mensagens antes e depois
  - [x] Testes da consulta no `npm test`; `npm run build` passa
- **Observações:** o status retido (`grupo3/status`, sem `seq`) é gravado de novo a cada vez que o servidor sobe; não afeta a consulta, mas duplica a linha. Registrado no `backend/README.md`; corrigir se atrapalhar a T5.1.
- **Evidência:** `docs/entregas/M4/T4.4-historico-sqlite-simulador.log` (consulta antes e depois de reiniciar) + `docs/entregas/M4/T4.4-npm-test.log`

_Tasks T4.1–T4.3 a detalhar._

## M5 — Camada Blockchain · tag `v0.5.0`

**Critério do marco:** lote ancorado visível no explorer; verificação positiva e negativa funcionando.

> **Repetido com a placa real em 2026-12-03:** lote #1 (leituras 1–50 da placa) ancorado na Preprod
> (tx `9f6053df…b65c08`), verificação positiva `integro` e as duas negativas (payload alterado; payload e hash
> alterados) apontando adulteração (`docs/entregas/M5/T5-placa-real-verificacao.log`).
>
> **Fechado em 2026-12-03 (tag `v0.5.0`)**, depois do M4.

> **Exceção à regra "não pular marco" (pedida por Davi em 2026-11-26, a referendar pelo grupo):** o M5 começa com
> M2 e M4 ainda em review, porque a ingestão já persiste no SQLite (T3.2) e o serviço `anchor` só lê o banco, sem
> depender da placa. Condições (as mesmas das exceções do M3 e do M4):
> - o M5 só **fecha** (tag `v0.5.0`) depois de M2, M3 e M4 fecharem, com um lote de leituras da placa real ancorado;
> - evidências feitas com o simulador ficam marcadas como `-simulador` no nome do arquivo;
> - só Cardano Preprod (ADR 0001); só hashes on-chain, nunca payload.

### T5.1 — Agrupar as leituras gravadas em lotes no serviço anchor
- **Marco:** M5
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T3.2
- **Descrição:** serviço `backend/anchor/` (`npm run anchor`) que lê a tabela `leituras` e fecha lotes de **50 leituras ou 5 minutos, o que vier primeiro** (decisão 9), registrando cada lote numa tabela `lotes`. Base da Merkle root (T5.2).
- **Critérios de aceite:**
  - [x] Tabela `lotes` com o intervalo de `id` das leituras, a quantidade e o horário de fechamento, criada sozinha no mesmo banco
  - [x] Fecha um lote ao juntar 50 leituras pendentes, ou quando a mais antiga pendente espera 5 min (limites configuráveis no `.env`)
  - [x] Toda leitura entra em exatamente um lote, sem buraco nem sobreposição, mesmo reiniciando o serviço
  - [x] Testes no `npm test`; `npm run build` passa
- **Observações:** `backend/anchor/lotes.ts` + `servico.ts`, sem dependência nova; processo separado do ingest, no mesmo arquivo SQLite (WAL). O lote guarda o intervalo de ids, não marca as leituras: a tabela `leituras` não muda. O fechamento de cada lote é uma transação `immediate`, então nem dois anchors rodando juntos (aconteceu por acidente no teste) geram sobreposição. Lotes incluem todos os tópicos gravados, inclusive o status retido duplicado a cada subida do servidor (ver T4.4). 37 testes, todos passando.
- **Evidência:** `docs/entregas/M5/T5.1-lotes-simulador.log` + `docs/entregas/M5/T5.1-npm-test.log`

### T5.2 — Calcular a Merkle root de cada lote
- **Marco:** M5
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T5.1
- **Descrição:** Merkle root SHA-256 sobre os hashes das leituras do lote, em ordem de `id`, gravada no lote; regra de montagem (folha ímpar, ordem) documentada em `docs/arquitetura.md` para qualquer pessoa recalcular.
- **Critérios de aceite:**
  - [x] Root de um conjunto fixo de hashes bate com o valor calculado fora do Node
  - [x] Lote com 1, 2 e número ímpar de folhas coberto nos testes
  - [x] `merkle_root` gravada em `lotes` ao fechar
- **Observações:** `backend/anchor/merkle.ts`, sem dependência nova. Nó ímpar sobe sem duplicar (a duplicação do Bitcoin deixaria `[a,b,c]` e `[a,b,c,c]` com a mesma root). A root é calculada na mesma transação que fecha o lote; lotes antigos sem root são preenchidos quando o serviço sobe. `Lotes.recalcular()` devolve a root e a quantidade atuais do intervalo, base da T5.4. `backend/anchor/conferir_roots.py` recalcula tudo em Python, fora do Node. 45 testes, todos passando.
- **Evidência:** `docs/entregas/M5/T5.2-merkle-simulador.log` + `docs/entregas/M5/T5.2-npm-test.log`

### T5.3 — Registrar a Merkle root na Cardano Preprod e salvar o tx_hash
- **Marco:** M5
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T5.2
- **Descrição:** para cada lote com root, enviar uma transação na Preprod com a root na metadata (Mesh SDK + Blockfrost, ADR 0001) e gravar `tx_hash` no lote. Precisa de chave da Blockfrost e de carteira de teste com tADA no `.env`.
- **Critérios de aceite:**
  - [x] Formato da metadata (label e campos) registrado em `docs/arquitetura.md`
  - [x] Lote ancorado aparece no explorer da Preprod com a root na metadata
  - [x] `tx_hash` gravado no lote; lote com falha de envio é tentado de novo depois
  - [x] Mnemônico e chave só no `.env`; `.env.example` atualizado
- **Observações:** `backend/anchor/ancoragem.ts` (uma tx por vez, estado no SQLite, reenvio se a tx não entrar em bloco em 10 min), `cardano.ts` (Mesh SDK + Blockfrost) e `carteira.ts` (`npm run carteira`, grava o mnemônico no `.env` sem imprimir). Teste ao vivo em 2026-12-01: 12 lotes ancorados, metadata conferida pela API da Blockfrost, reinício no meio sem reenvio. Logo depois de um bloco, a Blockfrost ainda listava a UTxO gasta e o envio seguinte falhava uma vez (a nova tentativa passava); o próximo envio passou a esperar um passo depois do bloco. 54 testes.
- **Evidência:** `docs/entregas/M5/T5.3-anchor-simulador.log` + `docs/entregas/M5/T5.3-npm-test.log` + `docs/entregas/M5/T5.3-explorer.md` · lote #1: https://preprod.cardanoscan.io/transaction/78109c3efceebf1abf08f1805632d843792162dadf8f4d06af4cfa993602c74a

### T5.4 — Verificar um lote contra a root on-chain
- **Marco:** M5
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T5.3
- **Descrição:** endpoint `GET /api/lotes/:id/verificacao` (e tela de integridade no frontend) que recalcula a root a partir do banco, busca a da transação na Blockfrost e compara.
- **Critérios de aceite:**
  - [x] Lote íntegro: verificação positiva mostrando as duas roots e o link da tx
  - [x] Tela de integridade no frontend lista os lotes e verifica cada um
- **Observações:** `backend/anchor/verificacao.ts` compara três roots (recalculada das leituras atuais, gravada no lote e a da metadata on-chain) mais a quantidade e o intervalo; resultado `integro | adulterado | nao_ancorado | indisponivel` com a lista de divergências. Blockfrost fora do ar ou sem chave dá `indisponivel`, nunca acusa adulteração; tx inexistente ou sem o label 3003 dá `adulterado` (tx_hash trocado). `anchor/blockfrost.ts` lê a metadata sem o Mesh SDK (o servidor não precisa da carteira); metadata confirmada fica em cache. Servidor ganhou `GET /api/lotes` e `GET /api/lotes/:id/verificacao`; frontend ganhou a aba **Integridade** (`#/integridade`, "Verificar" por lote e "Verificar todos", um de cada vez). `vite.config.ts` aceita `SERVIDOR_URL` (porta 3000 ocupada pelo VS Code nesta máquina). Teste ao vivo em 2026-12-01 numa cópia do banco da T5.3: os 12 lotes saíram íntegros contra a Preprod; alterando o hash de uma leitura na cópia, só o lote #5 saiu adulterado (a demonstração formal é a T5.5). Sem dependência nova. 63 testes.
- **Evidência:** `docs/entregas/M5/T5.4-verificacao-positiva-simulador.png` + `docs/entregas/M5/T5.4-verificacao-simulador.log` + `docs/entregas/M5/T5.4-npm-test.log`

### T5.5 — Demonstrar a detecção de adulteração
- **Marco:** M5
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T5.4
- **Descrição:** roteiro (e script) que altera uma linha de `leituras` num lote ancorado e mostra a verificação falhando, apontando a leitura adulterada.
- **Critérios de aceite:**
  - [x] Alterar 1 payload → verificação negativa daquele lote, os outros continuam positivos
  - [x] Apagar 1 leitura → verificação negativa
- **Observações:** a verificação da T5.4 recalculava a root pela coluna `hash`, então editar só o `payload` passaria como íntegro. `Lotes.recalcular` agora refaz o SHA-256 de cada payload (`hash_divergente`) e lista os ids que sumiram do intervalo (`faltando`); a verificação aponta a leitura (`payload alterado …: #45`, `leitura(s) apagada(s): #95`). Se o invasor refizer também o hash, o lote é acusado pela root on-chain, mas sem dizer qual leitura (a cadeia só tem a root). `backend/anchor/adulterar.ts` (`npm run adulterar`) copia o banco com `backup()` e adultera só a cópia (`payload`, `payload-e-hash`, `apagar`); não sobrescreve nem aceita a origem como destino. Teste ao vivo em 2026-12-01 com o banco da T5.3 contra a Preprod: em cada caso só o lote mexido saiu adulterado, os outros 11 íntegros. Regra em `docs/arquitetura.md` §6, roteiro em `docs/entregas/M5/T5.5-roteiro.md`. Sem dependência nova. 67 testes.
- **Evidência:** `docs/entregas/M5/T5.5-verificacao-negativa-simulador.png` + `docs/entregas/M5/T5.5-verificacao-negativa-apagar-simulador.png` + `docs/entregas/M5/T5.5-verificacao-simulador.log` + `docs/entregas/M5/T5.5-roteiro.md` + `docs/entregas/M5/T5.5-npm-test.log`

## M6 — Fechamento e apresentação · tag `v1.0.0`

**Critério do marco:** qualquer pessoa do grupo sobe o sistema inteiro seguindo o README; demo de 5 min ensaiada; nenhum segredo no histórico.

> **Exceção à regra "não pular marco" (pedida por Davi em 2026-12-01, a referendar pelo grupo):** o M6 começa com M2
> ainda em review (esperando a placa) e M3/M4/M5 sem tag, porque T6.1, T6.2 e T6.4 não dependem do hardware.
> Condições:
> - o M6 só **fecha** (tag `v1.0.0`) depois de M2–M5 fecharem;
> - o README (T6.1), o diagrama (T6.2) e a varredura de segredos (T6.4) são **revistos** depois do teste na placa, para
>   refletir a pinagem e o fluxo finais;
> - a T6.3 (roteiro da demo) só começa com a placa funcionando de ponta a ponta.

### T6.1 — Escrever o README final com o passo a passo de cada parte
- **Marco:** M6
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T5.5
- **Descrição:** o README hoje cobre firmware e backend por cima. Ele passa a ter o passo a passo, do clone à demo: pré-requisitos (versões), `config.h` e `.env`, gravar a placa, broker, `servidor`, `anchor`, frontend, carteira Preprod e verificação. Quem nunca viu o projeto consegue subir tudo sozinho.
- **Critérios de aceite:**
  - [x] Seções: pré-requisitos, configuração (`config.h`, `.env`), firmware, broker, ingest, anchor, frontend, carteira/Blockfrost, verificação/adulteração
  - [x] Cada comando do README foi executado num clone limpo e funciona (log salvo) — feito em 2026-12-03, menos gravar/monitorar a placa, faucet e verificação contra a cadeia (ver Observações)
  - [x] Modo sem placa (simulador) e modo com placa explicados
- **Observações:** README reescrito em 9 passos, com uma tabela de modo (sem placa × com placa) e um resumo dos terminais. Em 2026-12-03, num clone limpo (Node 24.19, npm 11.17, PlatformIO 6.2), passaram: `verificar-segredos.sh`, `pio run` (esp32dev + teste-rgb), `npm install` + `npm test` (67), broker + simulador + `servidor` (`/api/saude` com 64 gravadas), `anchor` (6 lotes), `npm run build` e `npm run dev` do frontend (proxy `/api/lotes` ok), `conferir_roots.py` (todas batem), `npm run carteira -- --nova` (carteira descartável) e `npm run adulterar`. O teste achou dois problemas, corrigidos nesta task: (1) com npm 11, o `npm install` do backend rodava `node-gyp rebuild` no better-sqlite3 e falhava sem o Visual Studio, embora o pacote traga os binários prontos; `applications/backend/.npmrc` com `ignore-scripts=true` resolve (nenhuma outra dependência tem script de instalação); (2) `verificar-segredos.sh` acusava os valores de exemplo de um `config.h` recém-copiado; agora ignora valores iguais aos do `config.example.h`. Também corrigidos os `cd backend`/`cd frontend` antigos dos READMEs de `applications/`. **Fica em review** até rodar os passos com a placa (gravar, monitor, broker real) e uma ancoragem real seguindo só o README, conforme a exceção do M6.
- **Atualização 2026-12-03 (noite):** os passos fora do clone limpo (gravar e monitorar a placa, faucet, verificação contra a cadeia) rodaram nas sessões com a placa real (M2–M5). O README ganhou os integrantes, o link do PDF, as fotos e telas, os diagramas em PNG e o passo 10 (Telegram).
- **Evidência:** `docs/entregas/M6/T6.1-clone-limpo.log` + evidências da placa real em `docs/entregas/M2/`–`M5/`

### T6.2 — Desenhar o diagrama final e justificar as decisões de FreeRTOS
- **Marco:** M6
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.10
- **Descrição:** diagrama da arquitetura como ela ficou (placa → broker → ingest/SQLite → painel e anchor → Preprod) e uma tabela com cada task do firmware: prioridade, stack, núcleo, período e o porquê. É o material que a banca cobra da disciplina.
- **Critérios de aceite:**
  - [x] Diagrama em `docs/arquitetura.md` (Mermaid ou imagem versionada) batendo com o código da `main`
  - [x] Tabela de tasks com prioridade, stack, núcleo e justificativa, conferida com os `xTaskCreatePinnedToCore` do firmware
  - [x] Filas, semáforos e ISRs listados com quem produz e quem consome
- **Observações:** `docs/arquitetura.md` §1 tem um diagrama Mermaid do sistema (placa/simulador → broker → `servidor` + SQLite → painel; `anchor` → Blockfrost → Preprod), mais a tabela de protocolos por trecho. A §4 tem um diagrama Mermaid do firmware por núcleo (ISRs, semáforos, 5 tasks, 5 filas, ordem de esvaziamento) e as tabelas de tasks (núcleo, prioridade, stack, ativação, justificativa) e de objetos (ISR, semáforos, filas, mutex: tipo, tamanho, produtor, consumidor, o que acontece se encher). Tudo conferido com `main.cpp`, `botao.cpp`, `sensores.cpp`, `alerta.cpp` e `atuador.cpp` da `main` em 2026-12-03. **Pendente:** (1) o PNG da evidência: a renderização com o mermaid-cli (Chrome headless) foi bloqueada pela política de permissões da sessão; dá para exportar no <https://mermaid.live> ou pelo próprio GitHub; (2) com a placa, a folga real das stacks (`uxTaskGetStackHighWaterMark`) e a pinagem final dos LEDs (T2.10 troca 22/23; T2.7 põe LEDs nos botões, GPIO 32/33), que estão fora da `main`. Nenhuma das duas muda tasks, filas ou prioridades.
- **Atualização 2026-12-03 (noite):** o diagrama do firmware passou a mostrar os LEDs 22/23 acesos pelas tasks dos botões (T2.12), e o do sistema ganhou o notificador do Telegram (T6.7). Os dois foram renderizados em PNG (Mermaid no Chrome headless).
- **Evidência:** `docs/entregas/M6/T6.2-diagrama.png` + `docs/entregas/M6/T6.2-diagrama-firmware.png` · fonte Mermaid em `docs/arquitetura.md` §1 e §4

### T6.3 — Escrever o roteiro da demo de 5 min e o checklist pré-apresentação
- **Marco:** M6
- **Status:** todo
- **Responsável:** —
- **Depende de:** T6.1, M2 fechado
- **Descrição:** roteiro cronometrado (quem fala, o que aparece na tela, o que se aperta na placa) e checklist da véspera (bateria, rede, broker, saldo tADA, Blockfrost, banco limpo, plano B se a rede cair).
- **Critérios de aceite:**
  - [ ] Roteiro em `docs/entregas/M6/T6.3-roteiro-demo.md` cobrindo botão → painel (< 2 s), telemetria, lote ancorado no explorer e adulteração detectada
  - [ ] Checklist com plano B para cada ponto que depende de internet
  - [ ] Um ensaio cronometrado registrado (≤ 5 min)
- **Evidência:** `docs/entregas/M6/T6.3-roteiro-demo.md` + vídeo do ensaio

### T6.4 — Revisar segredos no histórico do git
- **Marco:** M6
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** procurar em todos os commits (todas as branches e tags, locais e no GitHub) senha do Wi-Fi, chave da Blockfrost, mnemônico, chaves privadas e arquivos sensíveis, e deixar um script que repita a busca na véspera da apresentação.
- **Critérios de aceite:**
  - [x] Os valores reais de `config.h` e `backend/.env` procurados em todo o histórico, sem imprimir os valores
  - [x] Padrões genéricos (ID Blockfrost, chave Cardano/BIP32, PEM, skey) e arquivos sensíveis commitados verificados
  - [x] Cada achado com decisão registrada (apagar do histórico ou manter, e por quê)
  - [x] Script reexecutável que sai com erro se achar segredo
- **Observações:** 156 commits de todas as refs (locais e `origin/*`) em 2026-12-01. Senha do Wi-Fi, chave da Blockfrost e mnemônico nunca entraram no git; nenhum padrão de chave nem arquivo sensível commitado. Único achado: o **SSID** do Wi-Fi do M1 continua nos commits anteriores a `85046cb` (já no GitHub). Davi decidiu **não reescrever o histórico** (o SSID é transmitido pela própria rede e a senha nunca vazou; reescrever exigiria force push de tudo). `scripts/verificar-segredos.sh` repete a busca: rodar de novo na véspera da apresentação (ver exceção do M6). Sem dependência nova.
- **Evidência:** `docs/entregas/M6/T6.4-revisao-segredos.md` + `docs/entregas/M6/T6.4-verificar-segredos.log`

### T6.5 — Reorganizar as pastas na estrutura exigida pelo enunciado
- **Marco:** M6
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** o enunciado (seção 6) exige `README.md`, `/docs`, `/applications`, `/esp32-esp8266` e `/schematics`, e a falta delas tira nota em "GitHub (Organização)". Mover as pastas com `git mv` (histórico preservado) e corrigir os caminhos nos docs vivos, scripts e comentários.
- **Mapa:** `firmware/` → `esp32-esp8266/` · `backend/` → `applications/backend/` · `frontend/` → `applications/frontend/` · `hardware/esquematico/` → `schematics/circuito/` · `hardware/silo-3d/` → `schematics/silo-3d/`
- **Critérios de aceite:**
  - [x] As cinco entradas do enunciado existem na raiz e `firmware/`, `backend/`, `frontend/` e `hardware/` não existem mais
  - [x] `pio run` passa em `esp32-esp8266/` e em `esp32-esp8266/teste-montagem/`
  - [x] `npm test` passa em `applications/backend/` e `npm run build` em `applications/frontend/`
  - [x] `scripts/verificar-segredos.sh` acha o `config.h` e o `.env` nos caminhos novos e passa
  - [x] `.gitignore`, `CLAUDE.md`, `README.md`, `docs/arquitetura.md` e READMEs das pastas com os caminhos novos
- **Observações:** feito com `git mv` (histórico preservado). Os caminhos relativos do código (`../.env`, `../dados/silo.db`, proxy do Vite) não mudaram, porque `backend/` e `frontend/` se moveram inteiros. `config.h`, `.env`, `silo.db`, `node_modules/` e `.pio/` foram junto com as pastas. Os logs de bancada da T2.11 (não commitados) ficaram num `git stash` da branch dela. Tasks já fechadas, ADRs e evidências antigas continuam com os caminhos da época (são registro histórico); o mapa acima traduz.
- **Evidência:** `docs/entregas/M6/T6.5-estrutura.log`

### T6.6 — Montar o esqueleto do relatório CSBC em LaTeX
- **Marco:** M6
- **Status:** done
- **Responsável:** Davi
- **Depende de:** —
- **Descrição:** o enunciado pede o relatório no template SBC (introdução, metodologia, resultados, códigos em apêndice), entregue como `Projeto_Embarcados_Grupo3.pdf` até 03/12. Pela regra da disciplina, IA só revisa o texto: aqui entram só o esqueleto, as tabelas e figuras tiradas do repo, o apêndice de código e as referências; o texto corrido é do grupo.
- **Critérios de aceite:**
  - [x] `docs/relatorio/` com o template SBC e as seções na ordem do enunciado (~~marcadores `[A ESCREVER]`~~: o texto foi todo redigido)
  - [x] Tabelas (componentes e pinagem, tasks do FreeRTOS, filas e semáforos, tópicos MQTT, resultados) conferidas com o código da `main`
  - [x] `docs/relatorio/montar.py` copia o código do apêndice e gera o `.zip` (o Overleaf grátis estoura o tempo de compilação; o PDF final é compilado localmente com MiKTeX, sem erro e sem referência indefinida)
  - [x] Seção de declaração de uso de IA presente
- **Evidência:** `docs/Projeto_Embarcados_Grupo3.pdf` (53 páginas, compilado com MiKTeX: pdflatex → bibtex → pdflatex ×2)
- **Atualização 2026-12-03:** o professor autorizou IA também na redação; o texto de todas as seções foi redigido
  (580c50c) e o bug do `sbc-template.sty` no TeX Live 2026 foi corrigido (236ea37). Pendências para fechar:
  - **Sem a placa (dá para fazer agora)**
    - [x] Grupo ler o PDF inteiro e corrigir o que não reconhecer (revisão aplicada em 5eae90a)
    - [x] Conferir a declaração de uso de IA (já no modelo do enunciado)
    - [x] ~~Ter a autorização do professor por escrito~~ — autorização dada em 2026-12-03; a menção foi tirada da declaração (815daad)
    - [x] Resistor do LED amarelo (D22): 220 Ω, no esquemático e na tabela de pinagem
  - **Depende de decisão do grupo**
    - [x] Decisão 14 (ventilação): comando remoto ficou (só MQTT, T4.3); seta "cmd" mantida, ventoinha sempre ligada
  - **Com a placa em mãos**
    - [x] Pinos dos LEDs: amarelo 22 / vermelho 23 confirmando os botões (T2.12); tabela, texto e esquemático atualizados
    - [x] 10 min de telemetria sem buracos de `seq` (M2) → Tabela 5 preenchida
    - [x] Tempo placa → painel ≤ 1,74 s (T4.6) → Tabela 5 e Discussão ajustadas; lotes da placa real (M5) incluídos
    - [x] Fotos do protótipo (`figuras/prototipo*.jpg`, Figura do protótipo); esquemático redesenhado sem o NTC
  - **Entrega (até 03/12, 23h59)**
    - [x] ~~`python docs/relatorio/montar.py` → subir o zip no Overleaf → baixar o PDF~~ → compilado localmente com MiKTeX (o Overleaf grátis cortava a compilação antes do bibtex)
    - [x] Salvar o PDF como `docs/Projeto_Embarcados_Grupo3.pdf` (o enunciado pede o PDF em `/docs`)
    - [x] Merge na `main` e push (PRs #5, #7, #8 e #9; repositório público)
    - [ ] Enviar no Classroom: o PDF + o link do GitHub (fora do repositório, a cargo do Davi; não bloqueia o repositório)

### T6.7 — Avisar pelo Telegram quando o silo entrar em alerta ou a placa cair
- **Marco:** M6
- **Status:** done
- **Responsável:** Davi
- **Depende de:** T2.3, T1.3
- **Descrição:** bônus do enunciado (Nota 1: "alertas por e-mail ou apps de mensagens instantâneas", até 10 pts). Serviço `notificador` no backend que assina `grupo3/alerta` e `grupo3/status` e manda mensagem pelo Telegram nas mudanças de estado. Escolha do Telegram (e não e-mail) por Davi em 2026-12-03: bot em 1 min e sem dependência nova.
- **Critérios de aceite:**
  - [x] `npm run notificador` avisa ATIVO e NORMAL do alerta (com motivos e leitura) e a queda/volta da placa (LWT)
  - [x] Mensagem retida ao subir não repete aviso (só um alerta já ATIVO é avisado uma vez); mesmo estado repetido não avisa
  - [x] Falha do Telegram vai para o log sem derrubar o serviço e sem imprimir o token
  - [x] `--chats` descobre o `TELEGRAM_CHAT_ID` e `--teste` manda uma mensagem de teste
  - [x] Testes unitários (decisão de aviso, texto, cliente da Bot API com fetch falso) e teste de ponta a ponta com broker de dev + simulador
  - [x] Mensagem real recebida no Telegram (print do celular: teste, alerta, normal e placa offline, 2026-12-03, via simulador)
- **Observações:** nenhum tópico novo: o contrato só ganhou a nota de assinantes. Token e chat_id ficam no `.env` (modelo no `.env.example`). Sem dependência nova (`fetch` nativo do Node). No teste de ponta a ponta o token é falso de propósito: o Telegram responde 401, o que mostra que cada envio foi disparado na hora certa. 81 testes.
- **Evidência:** `docs/entregas/M6/T6.7-notificador-simulador.log` + `docs/entregas/M6/T6.7-telegram-real-simulador.log` (bot real, 3 avisos entregues em 2026-12-03) + `docs/entregas/M6/T6.7-npm-test.log` + `docs/entregas/M6/T6.7-telegram.jpg` (print do celular)
