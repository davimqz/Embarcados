"""Gera figuras/circuito.png (esquemático do protótipo) para o relatório.

Uso (precisa de schemdraw + matplotlib, só para esta figura):
    python -m pip install schemdraw matplotlib
    python docs/relatorio/gerar_circuito.py

A pinagem segue o firmware da main (esp32-esp8266/include/*.h) e a Tabela de
componentes do relatório (docs/arquitetura.md §2, T2.5/T2.12):
  - tampa do silo: DHT11 no GPIO 25, HC-SR04 com TRIG no 5 e ECHO no 14 (divisor);
  - painel da base: botões nos GPIO 19/21 e LEDs de confirmação nos 22/23;
  - ventoinha: fonte de 12 V própria, sem ligação com a ESP32.
O NTC (T2.9) ficou fora do protótipo final e não aparece. Se a fiação mudar,
ajuste aqui e gere de novo.
"""
from pathlib import Path

import schemdraw
import schemdraw.elements as elm

SAIDA = Path(__file__).parent / "figuras" / "circuito.png"
ESP = 3.4  # espaçamento entre pinos do ESP32
AMARELO = "#b58900"
VERMELHO = "#c62828"
CINZA = "#555555"

schemdraw.config(fontsize=11, unit=2)

with schemdraw.Drawing(show=False) as d:
    # ---------------- ESP32 ----------------
    # o schemdraw distribui os pinos de cada lado de baixo para cima
    esp = d.add(elm.Ic(
        pins=[
            elm.IcPin(name="GPIO14", side="left", anchorname="g14"),
            elm.IcPin(name="GPIO5", side="left", anchorname="g5"),
            elm.IcPin(name="GPIO25", side="left", anchorname="g25"),
            elm.IcPin(name="GPIO23", side="right", anchorname="g23"),
            elm.IcPin(name="GPIO22", side="right", anchorname="g22"),
            elm.IcPin(name="GPIO21", side="right", anchorname="g21"),
            elm.IcPin(name="GPIO19", side="right", anchorname="g19"),
            elm.IcPin(name="3V3", side="top", anchorname="v33"),
            elm.IcPin(name="VIN", side="top", anchorname="vin"),
            elm.IcPin(name="GND", side="bottom", anchorname="gnd"),
        ],
        pinspacing=ESP, edgepadH=1.0, edgepadW=1.6, leadlen=0.6,
    ).label("ESP32\nDevKit V1\n\nFreeRTOS\nWi-Fi + MQTT", "center", fontsize=12))

    d.add(elm.Vdd().at(esp.v33).label("3V3"))
    d.add(elm.Vdd().at(esp.vin).label("5 V (USB)"))
    d.add(elm.Ground().at(esp.gnd))

    # ---------------- esquerda: sensores da tampa do silo ----------------
    # DHT11 (módulo de 3 pinos, com pull-up de 10 kΩ embutido), no alto
    fio_dht = d.add(elm.Line().left(2.4).at(esp.g25))
    dht = d.add(elm.Ic(
        pins=[
            elm.IcPin(name="OUT", side="right", anchorname="out"),
            elm.IcPin(name="+", side="top", anchorname="vcc"),
            elm.IcPin(name="−", side="bottom", anchorname="gnd"),
        ],
        pinspacing=1.0, edgepadH=0.6, edgepadW=2.2, leadlen=0.5,
    ).theta(0).anchor("out").at(fio_dht.end)
        .label("DHT11\n(temp./umid.)", "center", ofst=(-0.3, 0)))
    v_dht = d.add(elm.Vdd().at(dht.vcc).label("3V3"))
    gnd_dht = d.add(elm.Ground().at(dht.gnd))

    # HC-SR04: ECHO em 5 V passa por divisor 1 kΩ / 2 kΩ (≈ 3,3 V no GPIO 14)
    d.add(elm.Line().left(1.8).at(esp.g14))
    no_echo = d.add(elm.Dot())
    r1k = d.add(elm.Resistor().left().label("1 kΩ"))
    fio_r1k = d.add(elm.Line().left(0.6))
    r2k = d.add(elm.Resistor().down().at(no_echo.center).length(1.8)
                .label("2 kΩ", "bottom", ofst=0.15))
    gnd_div = d.add(elm.Ground())
    sonar = d.add(elm.Ic(
        pins=[
            elm.IcPin(name="ECHO", side="right", anchorname="echo"),
            elm.IcPin(name="TRIG", side="right", anchorname="trig"),
            elm.IcPin(name="GND", side="left", anchorname="gnd"),
            elm.IcPin(name="VCC", side="left", anchorname="vcc"),
        ],
        pinspacing=ESP, edgepadH=0.6, edgepadW=1.3, leadlen=0.5,
    ).theta(0).anchor("echo").at(fio_r1k.end).label("HC-SR04\n(nível)", "center"))
    d.add(elm.Line().at(esp.g5).to(sonar.trig))
    d.add(elm.Line().left(0.6).at(sonar.vcc))
    v_sonar = d.add(elm.Vdd().label("5 V"))
    d.add(elm.Line().left(0.6).at(sonar.gnd))
    gnd_sonar = d.add(elm.Ground())

    d.add(elm.EncircleBox([dht, v_dht, gnd_dht, sonar, v_sonar, gnd_sonar, r1k, r2k, gnd_div],
                          padx=0.6, pady=0.5)
          .linestyle("--").color(CINZA)
          .label("Tampa do silo (sensores)", "top", fontsize=11, color=CINZA))

    # ---------------- direita: painel frontal da base ----------------
    painel = []
    # Botões com INPUT_PULLUP: fecham para o GND e geram borda de descida (ISR)
    for pino, rotulo, cor in ((esp.g19, "Entrada de lote", AMARELO),
                              (esp.g21, "Saída de lote", VERMELHO)):
        d.add(elm.Line().right(1.6).at(pino))
        painel.append(d.add(elm.Button().right().color(cor).label(rotulo, "bottom")))
        painel.append(d.add(elm.Line().right(1.4)))
        painel.append(d.add(elm.Ground()))

    # LEDs de confirmação: acesos do aperto confirmado até o fim do debounce (T2.12)
    for pino, resistor, rotulo, cor in ((esp.g22, "220 Ω", "LED amarelo (entrada)", AMARELO),
                                        (esp.g23, "220 Ω", "LED vermelho (saída)", VERMELHO)):
        d.add(elm.Line().right(1.6).at(pino))
        painel.append(d.add(elm.Resistor().right().label(resistor)))
        painel.append(d.add(elm.LED().right().color(cor).label(rotulo, "bottom")))
        painel.append(d.add(elm.Line().right(1.8)))
        painel.append(d.add(elm.Ground()))

    d.add(elm.EncircleBox(painel, padx=0.6, pady=0.6)
          .linestyle("--").color(CINZA)
          .label("Painel frontal da base", "top", fontsize=11, color=CINZA))

    # ---------------- ventoinha: circuito independente ----------------
    base = esp.gnd
    fonte = d.add(elm.SourceV().up().at((base[0] - 4.5, base[1] - 4.6))
                  .label("12 V", "left"))
    d.add(elm.Line().right(1.5))
    motor = d.add(elm.Motor().down().label("Ventoinha\n120 mm", "right"))
    d.add(elm.Line().left(1.5))
    d.add(elm.EncircleBox([fonte, motor], padx=0.9, pady=0.5)
          .linestyle("--").color(CINZA)
          .label("Ventilação (fonte própria,\nsem ligação com a ESP32)", "bottom",
                 fontsize=10, color=CINZA))

    d.save(str(SAIDA), dpi=200)

# PNG sem canal alfa (fundo branco): o pdflatex embute RGBA bem mais devagar,
# e o Overleaf grátis tem limite de tempo de compilação.
from PIL import Image  # vem junto com o matplotlib

with Image.open(SAIDA) as im:
    fundo = Image.new("RGB", im.size, "white")
    fundo.paste(im, mask=im.convert("RGBA").split()[-1])
fundo.save(SAIDA, optimize=True)

print(f"gerado {SAIDA}")
