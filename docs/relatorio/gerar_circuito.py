"""Gera figuras/circuito.png (esquemático do protótipo) para o relatório.

Uso (precisa de schemdraw + matplotlib, só para esta figura):
    python -m pip install schemdraw matplotlib
    python docs/relatorio/gerar_circuito.py

A pinagem segue a Tabela de componentes do relatório (docs/arquitetura.md §2,
T2.5/T2.10/T2.11). Se a fiação mudar, ajuste aqui e gere de novo.
"""
from pathlib import Path

import schemdraw
import schemdraw.elements as elm

SAIDA = Path(__file__).parent / "figuras" / "circuito.png"
ESP = 3.0  # espaçamento entre pinos do ESP32 (cabe um resistor vertical + terra)

schemdraw.config(fontsize=11, unit=2)

with schemdraw.Drawing(show=False) as d:
    # ---------------- ESP32 ----------------
    esp = d.add(elm.Ic(
        pins=[
            # o schemdraw distribui os pinos de baixo para cima: lista invertida
            elm.IcPin(name="GPIO35", side="left", anchorname="g35"),
            elm.IcPin(name="GPIO34", side="left", anchorname="g34"),
            elm.IcPin(name="GPIO25", side="left", anchorname="g25"),
            elm.IcPin(name="GPIO22", side="right", anchorname="g22"),
            elm.IcPin(name="GPIO23", side="right", anchorname="g23"),
            elm.IcPin(name="GPIO21", side="right", anchorname="g21"),
            elm.IcPin(name="GPIO19", side="right", anchorname="g19"),
            elm.IcPin(name="GPIO14", side="right", anchorname="g14"),
            elm.IcPin(name="GPIO5", side="right", anchorname="g5"),
            elm.IcPin(name="3V3", side="top", anchorname="v33"),
            elm.IcPin(name="VIN", side="top", anchorname="vin"),
            elm.IcPin(name="GND", side="bottom", anchorname="gnd"),
        ],
        pinspacing=ESP, edgepadH=1.0, edgepadW=1.5, leadlen=0.6,
    ).label("ESP32\nDevKit V1", "center", fontsize=13))

    d.add(elm.Vdd().at(esp.v33).label("3V3"))
    d.add(elm.Vdd().at(esp.vin).label("5 V"))
    d.add(elm.Ground().at(esp.gnd))

    # ---------------- lado esquerdo: DHT11 e NTCs ----------------
    # DHT11 (módulo com pull-up embutido)
    fio = d.add(elm.Line().left(6).at(esp.g25))
    dht = d.add(elm.Ic(
        pins=[
            elm.IcPin(name="OUT", side="right", anchorname="out"),
            elm.IcPin(name="+", side="top", anchorname="vcc"),
            elm.IcPin(name="−", side="bottom", anchorname="gnd"),
        ],
        pinspacing=1.0, edgepadH=0.6, edgepadW=1.6, leadlen=0.5,
    ).theta(0).anchor("out").at(fio.end).label("DHT11", "center", ofst=(-0.5, 0)))
    d.add(elm.Vdd().at(dht.vcc).label("3V3"))
    d.add(elm.Ground().at(dht.gnd))

    # NTCs: 3V3 — NTC 10k — GPIO — 10k — GND
    for pino, nome in ((esp.g34, "NTC1"), (esp.g35, "NTC2")):
        d.add(elm.Line().left(1.5).at(pino))
        no = d.add(elm.Dot())
        d.add(elm.Thermistor().left().label(f"{nome}\n10 kΩ", "top"))
        d.add(elm.Vdd().label("3V3"))
        d.add(elm.Resistor().down().at(no.center).label("10 kΩ", "bottom", ofst=0.15)
              .length(1.6))
        d.add(elm.Ground())

    # ---------------- lado direito: HC-SR04, botões, LEDs ----------------
    # HC-SR04 com divisor no ECHO (5 V -> 3,3 V)
    d.add(elm.Line().right(1.5).at(esp.g14))
    no_echo = d.add(elm.Dot())
    r1k = d.add(elm.Resistor().right().label("1 kΩ"))
    d.add(elm.Resistor().down().at(no_echo.center).label("2 kΩ", "bottom", ofst=0.15)
          .length(1.6))
    d.add(elm.Ground())
    sonar = d.add(elm.Ic(
        pins=[
            elm.IcPin(name="ECHO", side="left", anchorname="echo"),
            elm.IcPin(name="TRIG", side="left", anchorname="trig"),
            elm.IcPin(name="GND", side="right", anchorname="gnd"),
            elm.IcPin(name="VCC", side="right", anchorname="vcc"),
        ],
        pinspacing=ESP, edgepadH=0.6, edgepadW=1.0, leadlen=0.5,
    ).theta(0).anchor("echo").at(r1k.end).label("HC-SR04", "center"))
    d.add(elm.Line().at(esp.g5).to(sonar.trig))
    d.add(elm.Line().right(0.6).at(sonar.vcc))
    d.add(elm.Vdd().label("5 V"))
    d.add(elm.Line().right(0.6).at(sonar.gnd))
    d.add(elm.Ground())

    # Botões com INPUT_PULLUP (fecham para o GND)
    for pino, rotulo in ((esp.g19, "Entrada\n(amarelo)"), (esp.g21, "Saída\n(vermelho)")):
        d.add(elm.Line().right(1.5).at(pino))
        d.add(elm.Button().right().label(rotulo, "bottom"))
        d.add(elm.Line().right(0.5))
        d.add(elm.Ground())

    # LEDs
    for pino, resistor, rotulo, cor in (
        (esp.g23, "220 Ω", "Alerta", "red"),
        (esp.g22, "R", "Ventilação", "#c9a000"),
    ):
        d.add(elm.Line().right(1.5).at(pino))
        d.add(elm.Resistor().right().label(resistor))
        d.add(elm.LED().right().color(cor).label(rotulo, "top"))
        d.add(elm.Ground())

    d.save(str(SAIDA), dpi=200)

print(f"gerado {SAIDA}")
