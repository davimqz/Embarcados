// Teste de montagem: HC-SR04, DHT11, dois termistores (NTC), dois botões e dois LEDs.
// Imprime no serial a cada 2 s a distância, temperatura/umidade e os dois NTCs,
// e na hora em que cada botão é apertado/solto. Enquanto um botão está
// apertado, o LED da mesma cor fica aceso (só neste teste: no firmware do
// silo os botões não acendem LED).
#include <Arduino.h>
#include <DHT.h>

#define PINO_TRIG      5
#define PINO_ECHO      14
#define PINO_DHT       25
#define PINO_VERMELHO  21   // botão para o GND (usa pull-up interno)
#define PINO_AMARELO   19
#define LED_VERMELHO   23   // LED -> resistor -> GPIO; outra perna no GND
#define LED_AMARELO    22
#define PINO_NTC_A     34   // ADC1, só entrada (funciona com Wi-Fi ligado)
#define PINO_NTC_B     35   // ADC1, só entrada

// NTC 10k / beta 3950 com resistor fixo de 10k (T2.8). Montagem medida na T2.8:
// 3V3 — NTC — GPIO — 10k — GND (a tensão sobe quando o NTC esquenta).
#define R_FIXO       10000.0f
#define R_NOMINAL    10000.0f
#define BETA         3950.0f
#define T_NOMINAL_K  298.15f
#define AMOSTRAS_NTC 16

DHT dht(PINO_DHT, DHT11);

int estadoVermelho = HIGH;
int estadoAmarelo  = HIGH;
unsigned long ultimaLeitura = 0;

float lerDistanciaCm() {
  digitalWrite(PINO_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PINO_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PINO_TRIG, LOW);
  unsigned long us = pulseIn(PINO_ECHO, HIGH, 30000);  // timeout ~5 m
  if (us == 0) return -1;
  return us / 58.0f;
}

float celsius(float rNtc) {
  return 1.0f / (1.0f / T_NOMINAL_K + logf(rNtc / R_NOMINAL) / BETA) - 273.15f;
}

// Imprime tensão e temperatura nas duas montagens possíveis do divisor:
// a certa é a que mostra a temperatura ambiente e SOBE ao aquecer o NTC com os dedos.
void imprimirNtc(int pino) {
  uint32_t somaMv = 0, somaBruto = 0;
  for (int i = 0; i < AMOSTRAS_NTC; i++) {
    somaBruto += analogRead(pino);
    somaMv += analogReadMilliVolts(pino);
  }
  uint32_t bruto = somaBruto / AMOSTRAS_NTC;
  float v = somaMv / (float)AMOSTRAS_NTC / 1000.0f;
  const float vcc = 3.3f;
  Serial.printf("  |  [NTC D%d] bruto=%4lu V=%.3f", pino, (unsigned long)bruto, v);
  // Pelo bruto: a calibração (analogReadMilliVolts) nunca devolve menos de ~0,14 V.
  if (bruto < 20)        Serial.print(" ~0 V: sem 3V3 no NTC, NTC solto ou pino no GND");
  else if (bruto > 4075) Serial.print(" ~3,3 V: resistor de 10k solto ou pino no 3V3");
  else Serial.printf(" T=%5.1f C (NTC no 3V3) / %5.1f C (NTC no GND)",
                     celsius(R_FIXO * (vcc - v) / v), celsius(R_FIXO * v / (vcc - v)));
}

void checarBotao(int pino, int led, int &estadoAnterior, const char *nome) {
  int agora = digitalRead(pino);
  if (agora != estadoAnterior) {
    delay(20);  // debounce simples
    agora = digitalRead(pino);
    if (agora != estadoAnterior) {
      estadoAnterior = agora;
      digitalWrite(led, agora == LOW ? HIGH : LOW);
      Serial.printf("[BOTAO] %s %s\n", nome, agora == LOW ? "APERTADO" : "solto");
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PINO_TRIG, OUTPUT);
  pinMode(PINO_ECHO, INPUT);
  pinMode(PINO_VERMELHO, INPUT_PULLUP);
  pinMode(PINO_AMARELO, INPUT_PULLUP);
  pinMode(LED_VERMELHO, OUTPUT);
  pinMode(LED_AMARELO, OUTPUT);
  digitalWrite(LED_VERMELHO, LOW);
  digitalWrite(LED_AMARELO, LOW);
  analogReadResolution(12);
  analogSetPinAttenuation(PINO_NTC_A, ADC_11db);  // faixa até ~3,1 V
  analogSetPinAttenuation(PINO_NTC_B, ADC_11db);

  // Diagnóstico do DHT: sem pull-up interno, a linha DATA em repouso tem que estar HIGH.
  pinMode(PINO_DHT, INPUT);
  delay(500);
  Serial.printf("\n[DHT11] linha DATA em repouso (sem pull-up interno): %s\n",
                digitalRead(PINO_DHT) ? "HIGH (ok)" : "LOW -> sem pull-up, sem VCC, em curto ou fio no pino errado");

  dht.begin();
  delay(1000);
  Serial.println("\n=== Teste de montagem ===");
  Serial.printf("Botões em repouso: vermelho=%s amarelo=%s (esperado: HIGH/HIGH)\n",
                digitalRead(PINO_VERMELHO) ? "HIGH" : "LOW",
                digitalRead(PINO_AMARELO) ? "HIGH" : "LOW");
}

void loop() {
  checarBotao(PINO_VERMELHO, LED_VERMELHO, estadoVermelho, "VERMELHO (D21)");
  checarBotao(PINO_AMARELO, LED_AMARELO, estadoAmarelo, "AMARELO (D19)");

  if (millis() - ultimaLeitura >= 2000) {  // DHT11 aceita no máx. 1 leitura por segundo
    ultimaLeitura = millis();

    float d = lerDistanciaCm();
    if (d < 0) Serial.print("[HCSR04] sem eco (confira VCC 5V, TRIG D5, ECHO D14)");
    else       Serial.printf("[HCSR04] %.1f cm", d);

    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (isnan(t) || isnan(h)) Serial.print("  |  [DHT11] falha na leitura (confira D25, 3V3, GND, pull-up)");
    else                      Serial.printf("  |  [DHT11] %.1f C  %.1f %%", t, h);
    imprimirNtc(PINO_NTC_A);
    imprimirNtc(PINO_NTC_B);
    Serial.println();
  }
}
