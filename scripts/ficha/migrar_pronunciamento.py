# -*- coding: utf-8 -*-
"""Quatro pronunciamentos (12/12/2026, pedido do gestor): despacho, decisão interlocutória (a de urgência dentro dela),
decisão monocrática terminativa (art. 932) e acórdão (padrao/vocabulario.json › pronunc).

Converte, em acervo/operacional.json, os valores antigos de producao › Mono - Tipo de ato pelo vocabulário
(decisão de urgência → interlocutória; homologação, admissibilidade e retratação → monocrática do art. 932).
Só troca o texto do campo; não mexe em mais nada. Pode rodar de novo (sem nada a mudar, não grava).

Uso: python3 scripts/ficha/migrar_pronunciamento.py [--seco]
"""
import json, re, sys
from pathlib import Path

R = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / 'scripts'))
import vocabulario as V  # noqa: E402

K = 'Mono - Tipo de ato'


def main():
    seco = '--seco' in sys.argv
    p = R / 'acervo/operacional.json'
    txt = p.read_text(encoding='utf-8')
    trocas = []

    def troca(m):
        v = json.loads(m.group(2))
        n = V.norm('pronunc', v) if v else v
        if n and n != v:
            trocas.append((v, n))
            return m.group(1) + json.dumps(n, ensure_ascii=False)
        return m.group(0)

    novo = re.sub(r'("' + re.escape(K) + r'"\s*:\s*)("(?:[^"\\]|\\.)*")', troca, txt)
    for a, b in sorted(set(trocas)):
        print(f'{a!r} → {b!r}: {trocas.count((a, b))}')
    if not trocas:
        print('nada a mudar')
        return
    json.loads(novo)
    if not seco:
        p.write_text(novo, encoding='utf-8')
        print('gravado:', p.relative_to(R))


if __name__ == '__main__':
    main()
