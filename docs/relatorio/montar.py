"""Monta o apêndice de código do relatório e o .zip para o Overleaf (T6.6).

Uso (da raiz do repositório ou de qualquer pasta):
    python docs/relatorio/montar.py

Gera, dentro de docs/relatorio/ (tudo fora do git):
  - codigo/             cópia dos arquivos do apêndice, com acentos e símbolos
                        trocados por ASCII (o listings do pdfLaTeX não lê UTF-8)
  - apendice-codigo.tex um \\lstinputlisting por arquivo
  - relatorio-overleaf.zip  projeto pronto: Overleaf > New Project > Upload Project

Só biblioteca padrão do Python. Nunca copia config.h nem .env.
"""

from __future__ import annotations

import unicodedata
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent


def pasta(*opcoes: str) -> Path:
    """Primeira pasta que existir (a estrutura antiga fica como reserva para branches de antes da T6.5)."""
    for o in opcoes:
        p = RAIZ / o
        if p.is_dir():
            return p
    raise SystemExit(f"[RELATORIO] nenhuma destas pastas existe: {', '.join(opcoes)}")


FIRMWARE = pasta("esp32-esp8266", "firmware")
BACKEND = pasta("applications/backend", "backend")

# (seção do apêndice, linguagem do listings, arquivos)
GRUPOS: list[tuple[str, str, list[Path]]] = [
    ("Firmware (ESP32, FreeRTOS)", "C++", [
        FIRMWARE / "src/main.cpp",
        FIRMWARE / "src/botao.cpp", FIRMWARE / "include/botao.h",
        FIRMWARE / "src/sensores.cpp", FIRMWARE / "include/sensores.h",
        FIRMWARE / "src/alerta.cpp", FIRMWARE / "include/alerta.h",
        FIRMWARE / "src/atuador.cpp", FIRMWARE / "include/atuador.h",
        FIRMWARE / "src/wifi_mqtt.cpp", FIRMWARE / "include/wifi_mqtt.h",
        FIRMWARE / "src/log_serial.cpp", FIRMWARE / "include/log_serial.h",
        FIRMWARE / "include/config.example.h",
        FIRMWARE / "platformio.ini",
    ]),
    ("Backend: ingestão e persistência", "TypeScript", [
        BACKEND / "ingest/contrato.ts",
        BACKEND / "ingest/banco.ts",
        BACKEND / "ingest/sequencia.ts",
        BACKEND / "ingest/servidor.ts",
        BACKEND / "comum/config.ts",
    ]),
    ("Backend: ancoragem na blockchain", "TypeScript", [
        BACKEND / "anchor/lotes.ts",
        BACKEND / "anchor/merkle.ts",
        BACKEND / "anchor/ancoragem.ts",
        BACKEND / "anchor/cardano.ts",
        BACKEND / "anchor/blockfrost.ts",
        BACKEND / "anchor/verificacao.ts",
    ]),
]

PROIBIDOS = {"config.h", ".env"}

TROCAS = {
    "→": "->", "←": "<-", "↔": "<->", "⇒": "=>", "≥": ">=", "≤": "<=", "≠": "!=",
    "×": "x", "÷": "/", "±": "+/-", "Ω": "ohm", "µ": "u", "μ": "u", "°": " graus",
    "—": "--", "–": "-", "·": "-", "•": "-", "…": "...", "“": '"', "”": '"',
    "‘": "'", "’": "'", "«": '"', "»": '"', "✓": "ok", "✗": "x", "²": "2", "³": "3",
    "\u00a0": " ", "\u00a7": "secao ",
}


def para_ascii(texto: str) -> tuple[str, set[str]]:
    saida, desconhecidos = [], set()
    for c in texto:
        if ord(c) < 128:
            saida.append(c)
        elif c in TROCAS:
            saida.append(TROCAS[c])
        else:
            base = unicodedata.normalize("NFKD", c).encode("ascii", "ignore").decode()
            if base:
                saida.append(base)
            else:
                saida.append("?")
                desconhecidos.add(c)
    return "".join(saida), desconhecidos


def main() -> None:
    import sys
    sys.stdout.reconfigure(encoding="utf-8")  # o console do Windows não é UTF-8
    destino = AQUI / "codigo"
    destino.mkdir(exist_ok=True)
    for velho in destino.rglob("*"):
        if velho.is_file():
            velho.unlink()

    tex = ["% Gerado por montar.py — não editar à mão.\n"]
    gerados: list[Path] = []
    for titulo, linguagem, arquivos in GRUPOS:
        tex.append(f"\\subsection{{{titulo}}}\n")
        for origem in arquivos:
            if origem.name in PROIBIDOS:
                raise SystemExit(f"[RELATORIO] arquivo proibido no apêndice: {origem}")
            if not origem.is_file():
                raise SystemExit(f"[RELATORIO] arquivo não encontrado: {origem}")
            rel = origem.relative_to(RAIZ).as_posix()
            texto, desconhecidos = para_ascii(origem.read_text(encoding="utf-8"))
            if desconhecidos:
                print(f"[RELATORIO] aviso: {rel} tinha {''.join(sorted(desconhecidos))} (trocado por ?)")
            alvo = destino / rel.replace("/", "__")
            alvo.write_text(texto, encoding="ascii", newline="\n")
            gerados.append(alvo)
            lang = "" if origem.suffix == ".ini" else f"language={linguagem},"
            tex.append(f"\\subsubsection*{{\\texttt{{\\detokenize{{{rel}}}}}}}\n")
            tex.append(f"\\lstinputlisting[{lang}]{{codigo/{alvo.name}}}\n")

    apendice = AQUI / "apendice-codigo.tex"
    apendice.write_text("".join(tex), encoding="utf-8", newline="\n")

    zip_saida = AQUI / "relatorio-overleaf.zip"
    fixos = ["relatorio.tex", "referencias.bib", "sbc-template.sty", "sbc.bst", "apendice-codigo.tex"]
    with zipfile.ZipFile(zip_saida, "w", zipfile.ZIP_DEFLATED) as z:
        for nome in fixos:
            z.write(AQUI / nome, nome)
        for fig in sorted((AQUI / "figuras").iterdir()):
            z.write(fig, f"figuras/{fig.name}")
        for arq in gerados:
            z.write(arq, f"codigo/{arq.name}")

    print(f"[RELATORIO] {len(gerados)} arquivos no apêndice")
    print(f"[RELATORIO] zip para o Overleaf: {zip_saida.relative_to(RAIZ).as_posix()}")


if __name__ == "__main__":
    main()
