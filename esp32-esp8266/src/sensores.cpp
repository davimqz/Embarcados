#include <Arduino.h>
#include <DHTesp.h>
#include <math.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "config.h"  // pode sobrescrever SILO_DIST_VAZIO_CM / SILO_DIST_CHEIO_CM e os NTC_*
#include "sensores.h"
#include "log_serial.h"
#include "alerta.h"

#define SONAR_AMOSTRAS 3          // mediana de 3 medidas descarta um eco perdido ou refletido
#define SONAR_PAUSA_MS 60         // o HC-SR04 pede >= 60 ms entre medidas, para o eco anterior sumir
#define SONAR_TIMEOUT_US 30000    // ~5 m de ida e volta; sem eco até lá, a medida falhou
#define SONAR_MIN_CM 2.0f         // abaixo disso o HC-SR04 não mede
#define SONAR_MAX_CM 400.0f

#define NTC_AMOSTRAS 16           // média de 16 leituras tira o ruído do ADC (~1 ms no total)
#define NTC_BRUTO_MIN 20          // ADC perto de 0: NTC solto (sem 3V3) ou pino em curto com o GND
#define NTC_BRUTO_MAX 4075        // ADC perto de 4095: resistor fixo solto ou pino em curto com o 3V3
#define NTC_VCC_MV 3300.0f
#define NTC_T_NOMINAL_K 298.15f   // 25 °C, temperatura em que o NTC vale NTC_R_NOMINAL

QueueHandle_t xFilaTelemetria = NULL;

static DHTesp dht;

void sensoresIniciar() {
    pinMode(SONAR_TRIG_PIN, OUTPUT);
    digitalWrite(SONAR_TRIG_PIN, LOW);
    pinMode(SONAR_ECHO_PIN, INPUT);
    dht.setup(DHT_PIN, DHTesp::DHT11);
    analogReadResolution(12);
    analogSetPinAttenuation(NTC_PIN, ADC_11db);  // faixa até ~3,1 V
}

// Uma medida em cm, ou NAN se não houve eco.
static float medirDistanciaCm() {
    // Pulso de 10 µs no TRIG: curto demais para vTaskDelay, que tem resolução de 1 ms.
    digitalWrite(SONAR_TRIG_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(SONAR_TRIG_PIN, LOW);

    unsigned long us = pulseIn(SONAR_ECHO_PIN, HIGH, SONAR_TIMEOUT_US);
    if (us == 0) {
        return NAN;
    }
    // Som a ~343 m/s: 58 µs de ida e volta por cm.
    return us / 58.0f;
}

static float medianaDistanciaCm() {
    float medidas[SONAR_AMOSTRAS];
    int validas = 0;

    for (int i = 0; i < SONAR_AMOSTRAS; i++) {
        float cm = medirDistanciaCm();
        if (!isnan(cm) && cm >= SONAR_MIN_CM && cm <= SONAR_MAX_CM) {
            medidas[validas++] = cm;
        }
        vTaskDelay(pdMS_TO_TICKS(SONAR_PAUSA_MS));
    }

    if (validas == 0) {
        return NAN;
    }

    // Ordenação por inserção: no máximo 3 itens.
    for (int i = 1; i < validas; i++) {
        float v = medidas[i];
        int j = i - 1;
        while (j >= 0 && medidas[j] > v) {
            medidas[j + 1] = medidas[j];
            j--;
        }
        medidas[j + 1] = v;
    }
    return medidas[validas / 2];
}

static int calcularNivelPct(float distanciaCm) {
    float pct = (SILO_DIST_VAZIO_CM - distanciaCm) * 100.0f / (SILO_DIST_VAZIO_CM - SILO_DIST_CHEIO_CM);
    if (pct < 0.0f) {
        pct = 0.0f;
    } else if (pct > 100.0f) {
        pct = 100.0f;
    }
    return (int)lroundf(pct);
}

// Temperatura do NTC em °C, ou NAN se o NTC está solto ou em curto.
static float lerNtcCelsius() {
    uint32_t somaBruto = 0;
    uint32_t somaMv = 0;
    for (int i = 0; i < NTC_AMOSTRAS; i++) {
        somaBruto += analogRead(NTC_PIN);
        somaMv += analogReadMilliVolts(NTC_PIN);  // já usa a calibração de fábrica do ADC
    }
    // A falha é vista pelo bruto: a calibração nunca devolve menos de ~140 mV, nem com o pino no GND.
    uint32_t bruto = somaBruto / NTC_AMOSTRAS;
    if (bruto < NTC_BRUTO_MIN || bruto > NTC_BRUTO_MAX) {
        return NAN;
    }
    float mv = somaMv / (float)NTC_AMOSTRAS;
    if (mv <= 0.0f || mv >= NTC_VCC_MV) {
        return NAN;
    }
    // NTC em cima do divisor: a tensão no pino sobe quando o NTC esquenta (a resistência cai).
    float rNtc = NTC_R_FIXO * (NTC_VCC_MV - mv) / mv;
    // Equação beta: 1/T = 1/T0 + ln(R/R0)/beta.
    float invT = 1.0f / NTC_T_NOMINAL_K + logf(rNtc / NTC_R_NOMINAL) / NTC_BETA;
    return 1.0f / invT - 273.15f;
}

static void lerSensores(LeituraSilo *l) {
    l->ts = time(nullptr);

    TempAndHumidity th = dht.getTempAndHumidity();
    l->dhtOk = dht.getStatus() == DHTesp::ERROR_NONE && !isnan(th.temperature) && !isnan(th.humidity);
    l->temperatura = l->dhtOk ? (int)lroundf(th.temperature) : 0;
    l->umidade = l->dhtOk ? (int)lroundf(th.humidity) : 0;
    if (!l->dhtOk) {
        logSerial("[SENSOR] Falha no DHT11: %s\n", dht.getStatusString());
    }

    float cm = medianaDistanciaCm();
    l->sonarOk = !isnan(cm);
    // 1 casa decimal, como no contrato; a resolução do HC-SR04 é ~3 mm.
    l->distanciaCm = l->sonarOk ? roundf(cm * 10.0f) / 10.0f : 0.0f;
    l->nivelPct = l->sonarOk ? calcularNivelPct(l->distanciaCm) : 0;
    if (!l->sonarOk) {
        logSerial("[SENSOR] Falha no HC-SR04: sem eco valido.\n");
    }

    float tf = lerNtcCelsius();
    l->ntcOk = !isnan(tf);
    l->temperaturaFundo = l->ntcOk ? roundf(tf * 10.0f) / 10.0f : 0.0f;
    if (!l->ntcOk) {
        logSerial("[SENSOR] Falha no NTC do fundo: solto ou em curto.\n");
    }
}

void TaskSensores(void *pvParameters) {
    LeituraSilo leitura;
    bool folgaRegistrada = false;
    uint32_t seq = 0;

    // Período fixo pelo relógio do RTOS: o tempo gasto na leitura (~200 ms) não acumula atraso.
    TickType_t proximaLeitura = xTaskGetTickCount();

    for (;;) {
        lerSensores(&leitura);
        leitura.seq = ++seq;

        char temp[8] = "falha";
        char umid[8] = "falha";
        char dist[12] = "falha";
        char nivel[8] = "falha";
        char fundo[12] = "falha";
        if (leitura.dhtOk) {
            snprintf(temp, sizeof(temp), "%d C", leitura.temperatura);
            snprintf(umid, sizeof(umid), "%d%%", leitura.umidade);
        }
        if (leitura.sonarOk) {
            snprintf(dist, sizeof(dist), "%.1f cm", leitura.distanciaCm);
            snprintf(nivel, sizeof(nivel), "%d%%", leitura.nivelPct);
        }
        if (leitura.ntcOk) {
            snprintf(fundo, sizeof(fundo), "%.1f C", leitura.temperaturaFundo);
        }
        logSerial("[SENSOR] seq=%u temperatura=%s umidade=%s fundo=%s distancia=%s nivel=%s\n",
                  (unsigned)leitura.seq, temp, umid, fundo, dist, nivel);

        // O LED de alerta responde aqui, sem depender da rede.
        alertaAvaliar(&leitura);

        // Fila cheia (broker fora há mais de 1 min): descarta a leitura nova, e o buraco aparece no seq.
        if (xQueueSend(xFilaTelemetria, &leitura, 0) != pdPASS) {
            logSerial("[ERRO] Fila de telemetria cheia. Leitura %u descartada.\n", (unsigned)leitura.seq);
        }

        // Uma vez só, depois da primeira leitura completa: quanto do stack nunca foi usado.
        if (!folgaRegistrada) {
            folgaRegistrada = true;
            logSerial("[SENSOR] Folga de stack da TaskSensores: %u bytes\n",
                      (unsigned)uxTaskGetStackHighWaterMark(NULL));
        }

        vTaskDelayUntil(&proximaLeitura, pdMS_TO_TICKS(LEITURA_INTERVALO_MS));
    }
}
