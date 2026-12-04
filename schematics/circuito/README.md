# Circuito

![Esquemático do circuito](circuito.png)

| Arquivo | O que é |
|---|---|
| `circuito.png` | Esquemático da montagem final (o mesmo do relatório, gerado por `docs/relatorio/gerar_circuito.py`) |
| `diagram.json` | Projeto do [Wokwi](https://wokwi.com): em um projeto ESP32 novo, cole o conteúdo na aba `diagram.json` |

O Wokwi não tem o DHT11, então o `diagram.json` usa o DHT22, que tem a mesma pinagem (VCC, DATA, GND).

## Pinagem (ESP32 DevKit V1)

| Componente | GPIO | Observação |
|---|---|---|
| DHT11 (módulo de 3 pinos) | 25 | O módulo já tem o resistor de pull-up |
| HC-SR04 TRIG | 5 | |
| HC-SR04 ECHO | 14 | Por divisor resistivo de 1 kΩ e 2 kΩ (5 V → 3,3 V) |
| Botão de entrada de lote | 19 | `INPUT_PULLUP`, ISR na borda de descida |
| Botão de saída de lote | 21 | `INPUT_PULLUP`, ISR na borda de descida |
| LED amarelo (confirma a entrada) | 22 | Resistor de 220 Ω |
| LED vermelho (confirma a saída) | 23 | Resistor de 220 Ω |

Detalhes da montagem, componentes e justificativa dos pinos em [`docs/arquitetura.md` §2](../../docs/arquitetura.md#2-hardware).
O modelo 3D do silo está em [`../silo-3d/`](../silo-3d/).
