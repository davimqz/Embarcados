// Teste de bancada: confere se o termistor (NTC) no GPIO34 está lendo.
// A cada 1 s imprime no monitor serial (115200): leitura bruta do ADC, tensão no pino
// e a temperatura calculada nas duas montagens possíveis do divisor.
// A montagem certa é a que mostra a temperatura ambiente (~25-30 °C) e SOBE quando
// você segura o termistor com os dedos.
#include <Arduino.h>

#define PINO_TERMISTOR 34      // ADC1_CH6, só entrada (funciona com Wi-Fi ligado)

// Valores típicos de NTC de módulo/kit. Ajuste se o seu for diferente.
#define R_FIXO        10000.0f // resistor do divisor (ohms)
#define R_NOMINAL     10000.0f // resistência do NTC a 25 °C (ohms)
#define BETA          3950.0f  // coeficiente beta do NTC
#define T_NOMINAL_K   298.15f  // 25 °C em kelvin
#define AMOSTRAS      16       // média para tirar ruído do ADC

// Temperatura (°C) pela equação beta a partir da resistência do NTC.
static float celsius(float rNtc) {
  float invT = 1.0f / T_NOMINAL_K + logf(rNtc / R_NOMINAL) / BETA;
  return 1.0f / invT - 273.15f;
}

static void TaskTesteTermistor(void *) {
  for (;;) {
    uint32_t somaBruto = 0, somaMv = 0;
    for (int i = 0; i < AMOSTRAS; i++) {
      somaBruto += analogRead(PINO_TERMISTOR);
      somaMv += analogReadMilliVolts(PINO_TERMISTOR);  // já usa a calibração de fábrica
    }
    uint32_t bruto = somaBruto / AMOSTRAS;
    float v = (somaMv / (float)AMOSTRAS) / 1000.0f;
    const float vcc = 3.3f;

    Serial.printf("[TERMISTOR] bruto=%4lu  V=%.3f", (unsigned long)bruto, v);

    if (bruto < 20) {
      Serial.println("  -> ~0 V: pino em curto com GND ou divisor sem 3V3");
    } else if (bruto > 4075) {
      Serial.println("  -> ~3,3 V: termistor/resistor solto ou pino em curto com 3V3");
    } else {
      // A) 3V3 — R_FIXO — GPIO34 — NTC — GND
      float rA = R_FIXO * v / (vcc - v);
      // B) 3V3 — NTC — GPIO34 — R_FIXO — GND
      float rB = R_FIXO * (vcc - v) / v;
      Serial.printf("  | NTC no GND: R=%6.0f ohm T=%5.1f C  | NTC no 3V3: R=%6.0f ohm T=%5.1f C\n",
                    rA, celsius(rA), rB, celsius(rB));
    }
    vTaskDelay(pdMS_TO_TICKS(1000));
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetPinAttenuation(PINO_TERMISTOR, ADC_11db);  // faixa até ~3,1 V
  Serial.println("\n[TERMISTOR] teste de bancada no GPIO34");

  if (xTaskCreate(TaskTesteTermistor, "TesteTermistor", 3072, nullptr, 1, nullptr) != pdPASS) {
    Serial.println("[TERMISTOR] ERRO: falha ao criar a task");
  }
}

void loop() {
  vTaskDelay(portMAX_DELAY);
}
