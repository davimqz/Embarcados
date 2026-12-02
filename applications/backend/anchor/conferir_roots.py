# Recalcula, fora do Node, o SHA-256 de cada payload e a Merkle root de cada lote (regra da T5.2, em
# docs/arquitetura.md) e compara com o que está gravado no banco. Só usa a biblioteca padrão do Python.
# Uso: python applications/backend/anchor/conferir_roots.py applications/backend/dados/silo.db
import hashlib, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
def raiz(folhas):
    n = [bytes.fromhex(f) for f in folhas]
    while len(n) > 1:
        n = [hashlib.sha256(n[i] + n[i + 1]).digest() if i + 1 < len(n) else n[i] for i in range(0, len(n), 2)]
    return n[0].hex()
ok = True
for lid, a, b, qtd, gravada in db.execute('SELECT id, primeiro_id, ultimo_id, quantidade, merkle_root FROM lotes ORDER BY id'):
    linhas = db.execute('SELECT payload, hash FROM leituras WHERE id BETWEEN ? AND ? ORDER BY id', (a, b)).fetchall()
    hashes_ok = all(hashlib.sha256(p.encode('utf-8')).hexdigest() == h for p, h in linhas)
    calc = raiz([h for _, h in linhas])
    bate = calc == gravada and len(linhas) == qtd and hashes_ok
    ok &= bate
    print(f'lote #{lid} leituras {a}-{b} ({len(linhas)}/{qtd}) hashes={"ok" if hashes_ok else "DIVERGEM"} '
          f'root python={calc[:16]}... gravada={gravada[:16]}... {"BATE" if bate else "NAO BATE"}')
print('todas as roots batem' if ok else 'HA DIVERGENCIA')
