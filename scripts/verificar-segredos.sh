#!/usr/bin/env bash
# Procura segredos em todo o histórico do git (todas as branches e tags). T6.4.
#
# Uso (na raiz do repositório, no Git Bash): bash scripts/verificar-segredos.sh
#
# 1. Lê os valores reais de esp32-esp8266/include/config.h e applications/backend/.env (que ficam fora do git)
#    e procura cada um em todos os commits. Os valores nunca são impressos: só a contagem e os arquivos.
# 2. Procura padrões genéricos (ID da Blockfrost, chave privada Cardano/BIP32, PEM, skey em cborHex).
# 3. Lista os arquivos sensíveis (config.h, .env, chaves, .db) que já entraram em algum commit.
#
# Sai com código 1 se achar senha do Wi-Fi, chave da Blockfrost, mnemônico, padrão genérico ou
# arquivo sensível. O SSID só gera aviso: ele já está no histórico do M1 (decisão em
# docs/entregas/M6/T6.4-revisao-segredos.md).

set -u
cd "$(git rev-parse --show-toplevel)" || exit 2

falhou=0
revs=$(git rev-list --all)
echo "Commits analisados (todas as refs): $(echo "$revs" | wc -l)"

# Arquivos (commit:caminho) que contêm o texto literal $1. O valor não aparece na saída.
procurar() {
  echo "$revs" | xargs -n 200 git grep -I -F -l -e "$1" 2>/dev/null
}

relatar() { # nome, valor, grave(1/0)
  local nome=$1 valor=$2 grave=$3
  if [ -z "$valor" ]; then echo "  $nome: (sem valor local, não verificado)"; return; fi
  local achados n msgs
  achados=$(procurar "$valor")
  n=$(printf '%s' "$achados" | grep -c . || true)
  msgs=$(git log --all --format=%B | grep -cF -e "$valor" || true)
  echo "  $nome: $n arquivo(s)-versão, $msgs mensagem(ns) de commit"
  if [ "$n" -gt 0 ]; then printf '%s\n' "$achados" | cut -d: -f2- | sort | uniq -c | sed 's/^/      /'; fi
  if [ "$((n + msgs))" -gt 0 ] && [ "$grave" = 1 ]; then falhou=1; fi
}

define_de() { grep -E "#define $1" "$2" 2>/dev/null | sed -E 's/.*"(.*)".*/\1/'; }
# Valor igual ao do config.example.h (config.h copiado e ainda não preenchido) não é segredo.
valor_define() {
  local real
  real=$(define_de "$1" esp32-esp8266/include/config.h)
  [ "$real" = "$(define_de "$1" esp32-esp8266/include/config.example.h)" ] || echo "$real"
}
valor_env() { grep -E "^$1=" applications/backend/.env 2>/dev/null | cut -d= -f2- | tr -d '"\r'; }

echo
echo "1) Valores reais dos arquivos de configuração locais"
relatar "senha do Wi-Fi (WIFI_PASSWORD)" "$(valor_define WIFI_PASSWORD)" 1
relatar "chave da Blockfrost" "$(valor_env BLOCKFROST_PROJECT_ID)" 1
mnem=$(valor_env CARDANO_MNEMONICO)
if [ -n "$mnem" ]; then
  # Procura trechos de 3 palavras: pega o mnemônico mesmo se estiver quebrado em linhas.
  relatar "mnemônico (palavras 1-3)" "$(echo "$mnem" | awk '{print $1" "$2" "$3}')" 1
  relatar "mnemônico (palavras 11-13)" "$(echo "$mnem" | awk '{print $11" "$12" "$13}')" 1
  relatar "mnemônico (3 últimas)" "$(echo "$mnem" | awk '{print $(NF-2)" "$(NF-1)" "$NF}')" 1
else
  relatar "mnemônico" "" 1
fi
relatar "SSID do Wi-Fi (aviso)" "$(valor_define WIFI_SSID)" 0

echo
echo "2) Padrões genéricos"
padrao() { # nome, regex
  local achados
  achados=$(echo "$revs" | xargs -n 200 git grep -I -E -l -e "$2" 2>/dev/null | cut -d: -f2- | sort -u)
  if [ -n "$achados" ]; then
    echo "  $1: ENCONTRADO em"; printf '%s\n' "$achados" | sed 's/^/      /'; falhou=1
  else
    echo "  $1: nada"
  fi
}
padrao "ID de projeto Blockfrost" '(mainnet|preprod|preview)[A-Za-z0-9]{32}'
padrao "chave privada Cardano/BIP32" '(ed25519e?_sk|xprv|acct_xsk|root_xsk|addr_xsk)1[0-9a-z]{20,}'
padrao "chave PEM" 'BEGIN [A-Z ]*PRIVATE KEY'
padrao "skey em cborHex" '"cborHex": *"58[0-9a-f]{60,}'

echo
echo "3) Arquivos sensíveis que já entraram em algum commit"
sens=$(git log --all --format= --name-only | sort -u \
  | grep -E '(^|/)(config\.h|\.env(\..*)?|[^/]*\.(skey|vkey|key|pem|mnemonic|db|sqlite3?)|wallet[^/]*\.json)$' \
  | grep -v -E '\.example(\.h)?$')
if [ -n "$sens" ]; then echo "$sens" | sed 's/^/  ENCONTRADO: /'; falhou=1; else echo "  nenhum"; fi

echo
if [ "$falhou" = 1 ]; then echo "RESULTADO: há segredo no histórico. Ver acima."; exit 1; fi
echo "RESULTADO: nenhum segredo no histórico (o SSID, se listado, é aviso conhecido)."
