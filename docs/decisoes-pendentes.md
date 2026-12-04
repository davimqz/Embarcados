# Decisões pendentes para fechar o projeto

> Atualizado em 2026-10-22: itens 1–10 e 12 decididos; falta o 11 (integrantes). Criado em 2026-10-20, com o M1 fechado (tag `v0.1.0`).
> Cada item diz **o que decidir**, **por que importa**, **as opções**, **a recomendação** e **o que fica travado** até a decisão.
> Ao decidir um item, registre a resposta aqui (campo **Decisão**) e, se for estrutural, numa ADR em `docs/decisoes/`.

## Já decidido

| Assunto | Decisão | Onde está registrado |
|---|---|---|
| Tema | Controle de lotes de um **silo de grãos** | `CLAUDE.md` §1, T0.5 |
| Rede blockchain | **Cardano Preprod** (Mesh SDK + Blockfrost, hash na metadata) | [ADR 0001](decisoes/0001-rede-blockchain.md) |
| Dashboard | **Web própria**: Vite + React + TS + Tailwind + shadcn/ui + Recharts, alimentada pelo backend via WebSocket | [ADR 0002](decisoes/0002-dashboard.md) |
| Backend | Node.js + TypeScript · Fastify · mqtt.js · better-sqlite3 | [ADR 0002](decisoes/0002-dashboard.md), `CLAUDE.md` §2 |
| Contrato MQTT dos botões | `grupo3/silo/evento` e `grupo3/status` (LWT) | [`topicos-mqtt.md`](topicos-mqtt.md) |
| Adiantar o M3 sem a placa | Sim, com um simulador da placa; o M3 só fecha depois do M2 testado na placa (2026-10-27) | `TASKS.md`, seção M3 |

## Resumo do que falta

| # | Decisão | Urgência | Trava |
|---|---|---|---|
| 1 | ~~Qual sensor~~ ✅ DHT11 + HC-SR04 | — | T0.5, T0.6, todo o M2 |
| 2 | ~~Qual atuador~~ ✅ dois LEDs | — | T2.4, T4.3 |
| 3 | ~~Pinagem~~ ✅ (confirmar na montagem) | — | `docs/arquitetura.md`, T2.1 |
| 4 | ~~Intervalo de leitura~~ ✅ 5 s | — | T2.1, critério do M2 |
| 5 | ~~Limiar do alerta~~ ✅ 30 °C / 70% | — | T2.3 |
| 6 | ~~Broker~~ ✅ Mosquitto no notebook + hotspot | — | M3, demo |
| 7 | ~~Onde roda~~ ✅ tudo no notebook | — | M3, M4 |
| 8 | ~~Saldo após reboot~~ ✅ backend recalcula | — | T4.x |
| 9 | ~~Tamanho do lote~~ ✅ 5 min ou 50 leituras | — | T5.1 |
| 10 | ~~Fonte das regras~~ ✅ `docs/regras/` | — | consistência |
| 11 | ~~Integrantes do grupo~~ ✅ cinco integrantes | — | README, apresentação |
| 12 | ~~Design system~~ ✅ só os tokens | — | M4 |
| 13 | ~~Função e pinos dos dois LEDs RGB~~ ✅ dois LEDs comuns nos botões | — | T2.3, T2.4, T2.6 |
| 14 | ~~Ventilação: fica, sai ou vira outro comando~~ ✅ decidido em 2026-12-03 | — | T2.4, T4.3, T0.7 |

---

## 1. Qual sensor 🔴

**O que decidir:** qual sensor faz a leitura periódica do silo.

**Por que importa:** o M2 exige **telemetria contínua**: uma task que lê o sensor de tempos em tempos e publica em
`grupo3/telemetria`, com `seq` sem buracos por 10 minutos. Os botões não servem para isso, porque só geram eventos
quando alguém aperta. Sem o sensor, também não dá para fechar o contrato da telemetria (T0.6) nem a arquitetura (T0.5).

| Opção | O que mede | No silo | Prós | Contras |
|---|---|---|---|---|
| **DHT22** | Temperatura e umidade | Calor e umidade são o que estraga o grão armazenado | 1 fio de dados; biblioteca pronta; precisão boa (±0,5 °C) | Lê no máximo a cada 2 s |
| DHT11 | Temperatura e umidade | Idem | Mais barato | Precisão pior (±2 °C, passo de 1 °C) |
| HC-SR04 | Distância (ultrassom) | Nível de grão no silo (distância do topo) | Dá um "quanto tem no silo" visual | Precisa de 2 pinos; o eco funciona a 5 V e exige divisor de tensão para o ESP32 (3,3 V) |
| DHT22 + HC-SR04 | Os dois | Clima + nível | Dashboard mais rico | Duas tasks de leitura e mais fiação; mais trabalho no M2 |

**Recomendação:** **DHT22**. Encaixa no tema (conservação do grão), tem um limiar de alerta natural (item 5) e é o
mais simples de ligar. O HC-SR04 pode entrar depois como extra, se sobrar tempo.

**Destrava:** T0.5 (`docs/arquitetura.md`), T0.6 (payload de `grupo3/telemetria`) e T2.1–T2.3.

**Decisão (2026-10-22):** **DHT11 (módulo) + HC-SR04**, os dois já no M2. O grupo tem o DHT11, não o DHT22: a precisão
cai para ±2 °C, o que basta para o alerta. O HC-SR04 mede o nível de grão (distância do topo). O TCRT5000 que o grupo
tem fica de reserva, sem uso previsto.

## 2. Qual atuador 🔴

**O que decidir:** o que a placa liga e desliga quando recebe um comando remoto.

**Por que importa:** a T2.4 exige que a placa **assine `grupo3/cmd`** e acione algo; a T4.3 exige um botão no dashboard
que mande esse comando. Também define o payload de `grupo3/cmd` no contrato MQTT.

| Opção | Simula | Prós | Contras |
|---|---|---|---|
| **LED** | Ventilação ligada/desligada | Nenhum risco; 1 resistor | Visualmente simples |
| Relé | Ventilação do silo (carga real) | Mais realista; "clique" audível na demo | Precisa de módulo relé; cuidado com a alimentação (muitos módulos são de 5 V) |
| Buzzer | Alarme sonoro | Chama atenção no alerta | Barulho na apresentação; não é bem "comando" |

**Recomendação:** **relé (ou LED, se não tiver relé) representando a ventilação do silo**. Isso fecha a história do
projeto: a temperatura sobe → alerta no dashboard → operador liga a ventilação pelo dashboard → a placa aciona o relé.
O buzzer pode ser usado junto, como alarme local do limiar (T2.3).

**Destrava:** T2.4, T4.3, contrato de `grupo3/cmd`.

**Decisão (2026-10-22):** **dois LEDs**, sem relé nem buzzer (o grupo não tem):
- **LED de ventilação** (verde/azul): aciona só por comando remoto em `grupo3/cmd`. Ventilação **sempre manual**, sem modo
  automático.
- **LED de alerta** (vermelho): a própria placa acende quando passa do limiar (T2.3), mesmo sem rede.

## 3. Pinagem 🔴

**O que decidir:** em quais GPIOs ligar o sensor e o atuador.

**Por que importa:** vai para o `docs/arquitetura.md` (exigido pela T0.5) e para o firmware. Alguns pinos do ESP32
atrapalham o boot ou não servem para todo uso.

**Já em uso:** GPIO 19 (botão amarelo, entrada) e GPIO 21 (botão vermelho, saída).

**Sugestão (se não houver motivo para outra):**

| Componente | GPIO | Observação |
|---|---|---|
| DHT22 (dados) | **4** | Livre, sem função especial no boot. Resistor de 10 kΩ de pull-up entre dados e 3,3 V, se o módulo não tiver |
| Relé / LED (ventilação) | **23** | Saída digital comum. LED com resistor de 220–330 Ω |
| Buzzer (se usado) | **22** | Saída digital comum |
| HC-SR04 (se usado) | TRIG **26**, ECHO **27** | ECHO com divisor de tensão (5 V → 3,3 V) |

**Evitar:** GPIO 0, 2, 5, 12 e 15 (definem o modo de boot), 6–11 (memória flash), 1 e 3 (Serial) e 34–39 (só entrada,
servem apenas para leitura).

**Decisão (2026-10-22, confirmar depois de montar):** DHT11 → GPIO 4 · LED ventilação → GPIO 23 · LED alerta → GPIO 22 ·
HC-SR04 TRIG → GPIO 26, ECHO → GPIO 27 (com divisor de tensão). Os LEDs do grupo são RGB de cátodo comum: usar só
um canal de cada (vermelho com 220 Ω no alerta; azul ou verde com 100 Ω na ventilação).

**Atualização (2026-11-19, protótipo montado e testado):** DHT11 → **GPIO 25** · HC-SR04 TRIG → **GPIO 5**, ECHO →
**GPIO 14** · botões 19/21 e LEDs 22/23 sem mudança. Vale a tabela de `docs/arquitetura.md` §2.

## 4. Intervalo de leitura do sensor 🟡

**O que decidir:** de quanto em quanto tempo a placa lê e publica a telemetria.

**Por que importa:** define quantas mensagens a demo do M2 gera (critério: 10 min sem buracos), o volume do banco no
M3 e quantos lotes vão para a blockchain no M5. O DHT22 não pode ser lido mais rápido que a cada 2 s.

**Opções:** 2 s (300 leituras em 10 min; o gráfico mexe bastante) · **5 s** (120 leituras) · 10 s (60) · 60 s (realista
para um silo, mas a demo fica parada).

**Recomendação:** **5 s**. O gráfico se mexe na apresentação, e o volume continua pequeno. Fica num `#define`, fácil de
mudar.

**Decisão (2026-10-22):** **5 s**.

## 5. Limiar do alerta 🟡

**O que decidir:** a partir de que valor a placa gera um alerta (T2.3), publicado como evento e mostrado no dashboard.

**Por que importa:** é o que dá sentido ao sensor na demo; também define o critério de teste da T2.3.

**Recomendação para grão armazenado:** alerta se **temperatura > 30 °C** ou **umidade relativa > 70%**. Para a demo,
basta segurar o sensor na mão ou soprar nele para passar do limiar. Para evitar que o alerta fique ligando e desligando
perto do limite, ele só volta ao normal 2 °C ou 5% abaixo do limiar.

**Decisão (2026-10-22):** alerta com **temperatura > 30 °C ou umidade > 70%**; volta ao normal abaixo de **28 °C e 65%**.

## 6. Broker MQTT da apresentação 🟡

**O que decidir:** em qual broker a placa e o backend se conectam.

**Por que importa:** hoje o firmware usa o `test.mosquitto.org`, que é **público**: qualquer pessoa vê e publica nos
tópicos, e ele pode cair ou ficar lento no dia da apresentação. O broker da turma (`172.26.113.122:1883`) estava fora do
ar em 2026-10-20.

| Opção | Prós | Contras |
|---|---|---|
| Broker da turma | Oficial da disciplina | Estava fora do ar; IP precisa ser confirmado com os professores |
| **Mosquitto no notebook** | Sob controle do grupo; funciona sem internet | O `config.h` precisa do IP do notebook, que muda conforme a rede; o firewall do Windows tem que liberar a porta 1883 |
| `test.mosquitto.org` | Já funciona | Público e sem garantia |

**Recomendação:** **perguntar aos professores** se o broker da turma estará no ar e é obrigatório. Se não for, usar o
**Mosquitto no notebook** na apresentação, de preferência com o notebook e a placa num hotspot de celular, para o IP
não mudar.

**Decisão (2026-10-22):** **Mosquitto no notebook do Davi**, com o notebook e a placa no **hotspot de um celular** (IP estável, sem depender do Wi-Fi da faculdade). O IP do notebook vai no `config.h`, e o firewall do Windows libera a porta 1883.

## 7. Onde o sistema roda na apresentação 🟡

**O que decidir:** se backend, banco e dashboard rodam no notebook ou na nuvem.

**Por que importa:** o backend precisa ficar conectado ao broker o tempo todo e usa SQLite, um arquivo local. A maioria
das hospedagens gratuitas desliga o serviço quando ninguém acessa e não guarda arquivos.

**Recomendação:** **tudo local no notebook** (backend, SQLite e dashboard em `localhost`). A única coisa externa é a
Cardano Preprod, acessada pela Blockfrost. Se quiserem um link público depois, dá para hospedar só o dashboard, mas não
é necessário para avaliar.

**Decisão (2026-10-22):** **tudo local no notebook** (broker, backend, SQLite e dashboard). Só a Cardano Preprod, via Blockfrost, fica externa.

## 8. Saldo do silo depois de um reboot 🟢

**O que decidir:** o que acontece com o saldo do silo (entradas − saídas) quando a placa reinicia.

**Por que importa:** hoje os contadores ficam na memória da placa e **voltam a zero no reboot**: o dashboard mostraria um
silo "vazio" depois de uma queda de energia.

| Opção | Como funciona |
|---|---|
| **Backend recalcula** | O backend soma todos os eventos guardados no SQLite e mostra o saldo real; a placa continua mandando os contadores, mas eles viram informação de diagnóstico |
| Placa guarda na flash | O firmware salva os contadores na NVS (memória que sobrevive ao reboot) |

**Recomendação:** **backend recalcula**. Os eventos já vão para o banco no M3, e a blockchain vai provar exatamente
esses eventos. A fonte de verdade fica no lugar que é auditado.

**Decisão (2026-10-22):** **o backend recalcula** o saldo a partir dos eventos no SQLite. Os contadores da placa viram diagnóstico.

## 9. Tamanho do lote ancorado na blockchain 🟢

**O que decidir:** quantas leituras entram em cada lote cuja Merkle root vai para a Cardano (T5.1).

**Por que importa:** cada lote é uma transação, que custa uma taxa (~0,2 tADA) e leva de 20 s a 1 min para confirmar.
Lotes pequenos geram muitas transações; lotes grandes demoram para aparecer na demo.

**Recomendação:** **fechar um lote a cada 5 minutos ou 50 leituras, o que vier primeiro**. Com leitura a cada 5 s, a
demo do M5 mostra um lote novo a cada ~4 minutos. Dá para reduzir na hora da apresentação.

**Decisão (2026-10-22):** fechar um lote a cada **5 minutos ou 50 leituras**, o que vier primeiro.

## 10. Fonte oficial das regras 🟢

**O que decidir:** qual documento manda quando as regras divergirem.

**Por que importa:** as regras de tasks, commits e marcos estão **em dois lugares**: no `CLAUDE.md` e em
`docs/regras/*.md` (que veio do PR #1). Se um for atualizado sem o outro, vão se contradizer. Exemplo já existente:
`docs/regras/tasks.md` pede evidências como `T1.3-...` (T maiúsculo), e as do M1 foram salvas como `t1.3-...`.

**Recomendação:** `docs/regras/` como fonte oficial (é público e organizado por assunto), e o `CLAUDE.md` com um resumo
que aponta para lá. Depois, renomear as evidências do M1 para o padrão.

**Decisão (2026-10-22):** **`docs/regras/` é a fonte oficial**; o `CLAUDE.md` passa a resumir e apontar para lá (ajuste e renomeação das evidências do M1 ainda a fazer).

## 11. Integrantes do grupo ✅

**O que decidir:** nome e GitHub de cada integrante e quem fica responsável por quais tasks.

**Por que importa:** o README e o `CLAUDE.md` §1 ainda estão com "a preencher", e as tasks do M2 em diante não têm
responsável. Isso aparece na avaliação.

**Decisão (2026-12-03):** Davi Marques Oliveira, Luiz Felipe Andreto Nogueira, Caio Ferreira Lira de Oliveira,
Júlia Sales Novais e Luis Guilherme Lauria, com os e-mails institucionais no README e no relatório.

## 12. Design system completo no repositório 🟢

**O que decidir:** se o arquivo completo do design system usado no dashboard pode ficar no repositório, que é público.

**Por que importa:** a ADR 0002 já registra os tokens principais (cores, tipografia, shell). O arquivo original
descreve outro produto (com o nome e a marca dele). Se ele for de uso restrito, não deve ser publicado.

**Recomendação:** guardar só os tokens adaptados, em `dashboard/` e no tema do Tailwind, sem o nome do produto original.

**Decisão (2026-10-22):** **só os tokens adaptados** vão para o repositório, sem o nome nem a marca do produto original.

---

## 13. Função e pinos dos dois LEDs RGB ✅

O firmware acende o LED de alerta no GPIO 22 e o LED da ventilação no GPIO 23, que era a montagem antiga, com um LED.
A montagem nova, testada na T2.6, tem **dois LEDs RGB**: LED 1 em R=15, G=2, B=4 e LED 2 em R=26, G=32, B=33.
Se a placa for gravada como está, os sensores e os botões funcionam, mas os LEDs não acendem.

**Falta decidir:** o que cada LED (e cada cor) indica, por exemplo LED 1 vermelho = alerta de clima.
**Depois disso:** trocar `LED_ALERTA_PIN` (`esp32-esp8266/include/alerta.h`) e `LED_VENTILACAO_PIN`
(`esp32-esp8266/include/atuador.h`) e atualizar `docs/arquitetura.md`. Isso dá para fazer sem a placa; testar, só com ela.

**Decisão (2026-11-26, montagem do grupo):** dois LEDs comuns no lugar dos RGB. **Vermelho no GPIO 23 = alerta** de
clima · **amarelo no GPIO 22 = ventilação** (comando remoto). Aplicado na T2.10.

**Revisão (2026-12-03, T2.12):** os dois LEDs passaram a **confirmar os botões**: amarelo (GPIO 22) acende com o
botão de entrada e vermelho (GPIO 23) com o de saída. O alerta e a ventilação ficaram sem LED (decisão 14).

## 14. Ventilação ✅

Hoje cada parte do projeto diz uma coisa diferente:

- **Firmware (T2.4):** aceita o comando `grupo3/cmd` para ligar a ventilação e acende um LED representando o ventilador.
- **Painel (T4.5):** o botão da ventilação foi tirado porque o grupo não tinha como ligar um ventilador.
- **Silo 3D (T0.7):** o modelo tem o espaço de uma ventoinha de 120 mm.

| Opção | O que muda |
|---|---|
| a) Tem ventilação | O botão volta ao painel; a placa acende o LED ou liga a ventoinha (12 V + MOSFET) |
| b) Não tem ventilação | O comando sai do firmware e do contrato; a ventoinha sai do modelo ou fica só como enfeite |
| c) O comando vira outra coisa | Mesmo tópico `grupo3/cmd`, outro atuador (ex.: LED de "silo em manutenção") |

O contrato MQTT (`docs/topicos-mqtt.md`) só muda depois da decisão.

**Decisão (2026-12-03, Davi):** **a) só pelo MQTT, sem atuador físico.** A placa continua assinando `grupo3/cmd`,
aceita `LIGAR`/`DESLIGAR` e confirma o estado em `grupo3/ventilacao` (retido), o que cumpre o comando remoto do
roteiro (T2.4/T4.3). Desde a T2.12 nenhum LED representa a ventilação, e a ventoinha de 120 mm do modelo 3D fica
ligada direto na fonte própria, sempre ligada. O contrato MQTT não muda. O botão da ventilação volta ao painel na T4.3.

---

## Ordem sugerida para fechar o projeto

1. **Agora:** decidir os itens 1–3 → fechar T0.5 e T0.6 → tag `v0.0.0` (M0).
2. **M2 — Sensoriamento** (`v0.2.0`): itens 4 e 5. Leitura do sensor, telemetria, alerta e comando do atuador.
3. **M3 — Ingestão** (`v0.3.0`): itens 6 e 7. Backend grava tudo no SQLite com o hash de cada mensagem.
4. **M4 — Dashboard** (`v0.4.0`): itens 8 e 12. Tempo real, online/offline, botão da ventilação e histórico.
5. **M5 — Blockchain** (`v0.5.0`): item 9. Lotes ancorados na Preprod e tela de verificação (positiva e com adulteração).
6. **M6 — Fechamento** (`v1.0.0`): itens 10 e 11. README final, diagrama, roteiro da demo de 5 min e revisão de segredos.

### Antes de cada marco, tenha em mãos

| Marco | Precisa ter |
|---|---|
| M2 | Sensor e atuador montados na protoboard |
| M3 | Node.js 20+ instalado no notebook; broker definido (item 6) |
| M5 | Carteira de teste Cardano com tADA do [faucet da Preprod](https://docs.cardano.org/cardano-testnets/tools/faucet); chave de API da [Blockfrost](https://blockfrost.io) para a Preprod |
| M6 | Revisão de segredos no histórico: o nome da rede Wi-Fi aparece em commits antigos (ver T6.4) |
