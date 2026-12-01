#!/usr/bin/env python3
"""Controle das minutas de uma sessão: precedente do Relator usado, % de texto literal, padrão do texto,
versão no Cortex, situação no PJe, sem paradigma e pendências.

Gera:
  acervo/controle/minutas/<sessao>.json      — uma linha por item (lida pelo Cortex: /api/painel?lote=1&controle=<sessao>)
  acervo/controle/paradigmas/<proc15>.json   — o texto do precedente dividido nas partes da minuta (Cortex: &paradigma=<proc15>)
  (opcional) --xlsx <arquivo>                — a mesma tabela em planilha

Os campos de `manual` de cada linha (situação no PJe, tipo de voto, % medido na revisão, paradigmas acrescentados,
observações, conferência) são preservados a cada nova geração; só os campos calculados são refeitos.

% literal: parte das palavras da minuta (voto sem o cabeçalho; ementa inteira) que está em algum trecho de 6 ou mais
palavras seguidas igual ao de um precedente do Relator usado como modelo. Nomes, IDs, datas e valores do caso contam
como não literais; 85% a 100% indica cópia fiel do modelo.

Uso: python3 scripts/controle/minutas_controle.py --sessao 2026-12-07 [--servidor Bruno] [--xlsx saida.xlsx]
"""
import argparse, glob, gzip, json, os, re, unicodedata
from datetime import date

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
K = 6
CAB = 'O Desembargador Federal Carlos Muta (Relator):'
RX = re.compile(r'(\d{7}-\d{2}\.\d{4})')
EH_RELATOR = re.compile(r'HIROKI|CARLOS MUTA|ELIANA BORGES DE MELLO MARCELO', re.I)


def ler(p, padrao=None):
    try:
        with open(os.path.join(RAIZ, p), encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return padrao


def gravar(p, dados):
    caminho = os.path.join(RAIZ, p)
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    with open(caminho, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, indent=1)
        f.write('\n')


def norm(w):
    return ''.join(c for c in unicodedata.normalize('NFKD', w.lower()) if not unicodedata.combining(c))


def palavras(s):
    return [norm(w) for w in re.findall(r'\w+', s)]


def shingles(textos):
    out = set()
    for t in textos:
        w = palavras(t)
        for j in range(len(w) - K + 1):
            out.add(tuple(w[j:j + K]))
    return out


def cobertura(paras, ref):
    """(% literal, trechos sem correspondência com 12+ palavras)"""
    tot = cov = 0
    trechos = []
    for p in paras:
        ow = re.findall(r'\w+', p)
        w = [norm(x) for x in ow]
        c = [False] * len(w)
        for j in range(len(w) - K + 1):
            if tuple(w[j:j + K]) in ref:
                for q in range(j, j + K):
                    c[q] = True
        tot += len(w)
        cov += sum(c)
        j = 0
        while j < len(w):
            if c[j]:
                j += 1
                continue
            k = j
            while k < len(w) and not c[k]:
                k += 1
            if k - j >= 12:
                trechos.append((k - j, ' '.join(ow[j:k])))
            j = k
    trechos.sort(reverse=True)
    return (round(100 * cov / tot) if tot else None), [t for _, t in trechos[:3]]


def desachatar(t):
    """Inteiro teor sem quebras de linha (parte da Base de Jurisprudência vem assim): recupera os títulos das partes
    e quebra o texto em frases, para que a divisão e o lado a lado funcionem."""
    t = re.sub(r'\s+(RELAT[ÓO]RIO|VOTO|EMENTA|AC[ÓO]RD[ÃA]O)\s+(?=[A-ZÀ-Ú0-9"“(])', r'\n\1\n', t)
    t = re.sub(r'\s+(?=(?:[IVX]+\. [A-ZÀ-Ú]|\d{1,2}\. [A-ZÀ-Ú]))', '\n', t)
    return re.sub(r'(?<=[a-zà-ú0-9)\]”"][.;:])\s+(?=[A-ZÀ-Ú“"])', '\n', t)


def secoes_do_inteiro_teor(t):
    """Mesma divisão do Cortex (previa.html › fotoPub): RELATÓRIO / VOTO / EMENTA / ACÓRDÃO."""
    t = t or ''
    if t.count('\n') < 5 and len(t) > 2000:
        t = desachatar(t)
    ps = [p.strip() for p in re.split(r'\n+', t) if p.strip()]

    def ix(rx, de=0):
        for k in range(max(de, 0), len(ps)):
            if re.match(rx, ps[k]):
                return k
        return -1
    s = {'relatorio': [], 'voto': [], 'ementa': [], 'acordao': []}
    R = ix(r'^RELAT[ÓO]RIO$')
    V = ix(r'^VOTO$', R + 1)
    E = ix(r'^EMENTA$', max(V, R) + 1)
    A = ix(r'^AC[ÓO]RD[ÃA]O$', max(E, V, R) + 1)
    fim = lambda *xs: next((x for x in xs if x > -1), None)
    if R > -1:
        s['relatorio'] = ps[R + 1:fim(V, E, A)]
    if V > -1:
        s['voto'] = ps[V + 1:fim(E, A)]
    if E > -1:
        s['ementa'] = ps[E + 1:fim(A)]
    if A > -1:
        s['acordao'] = ps[A + 1:]
    if R < 0 and V < 0:
        s['voto'] = ps
    return s


def corpus(querem):
    """processo (15 primeiros caracteres) → lista de textos do Relator encontrados no repositório."""
    achou = {}

    def add(k, fonte, relator, data, classe, secoes):
        if sum(len(' '.join(v)) for v in secoes.values()) < 500:
            return
        achou.setdefault(k, []).append({'processo': k, 'fonte': fonte, 'relator': relator or '', 'data': data or '',
                                        'classe': classe or '', 'secoes': secoes})
    for f in sorted(glob.glob(os.path.join(RAIZ, 'precedentes/jurisprudencia/acordaos/*.json.gz'))):
        for r in json.load(gzip.open(f)).get('registros', []):
            k = (r.get('numero_processo') or '')[:15]
            if k in querem and EH_RELATOR.search(r.get('relator') or ''):
                add(k, 'Base de Jurisprudência do TRF-3 (' + os.path.basename(f)[:4] + ')', r.get('relator'),
                    r.get('data_julgamento_iso'), r.get('classe_sigla'), secoes_do_inteiro_teor(r.get('inteiro_teor')))
    p = os.path.join(RAIZ, 'precedentes/inteiros-teores/2026.jsonl')
    if os.path.exists(p):
        for l in open(p, encoding='utf-8'):
            r = json.loads(l)
            k = (r.get('processo') or '')[:15]
            t = r.get('inteiroTeor') or ''
            m = re.search(r'RELATOR[^:\n]*:\s*([^\n]+)', t)
            if k in querem and m and EH_RELATOR.search(m.group(1)):
                d = re.search(r'-(\d{4})(\d{2})(\d{2})-', r.get('id', ''))
                add(k, 'Inteiros teores 2026', m.group(1).strip(), '-'.join(d.groups()) if d else '', '',
                    secoes_do_inteiro_teor(t))
    for f in glob.glob(os.path.join(RAIZ, 'acervo/minutas/padroes-relator-*/*.json')):
        m = json.load(open(f, encoding='utf-8'))
        k = (m.get('processo') or '')[:15]
        if k in querem:
            add(k, 'Acórdão assinado pelo Relator (' + os.path.basename(os.path.dirname(f)) + ')', 'CARLOS MUTA',
                m.get('sessao') or m.get('atualizado_em'), '', m.get('secoes') or {})
    return achou


def vigente(arq):
    m = json.load(open(arq, encoding='utf-8'))
    v = {}
    if m.get('vigente'):
        vf = os.path.join(os.path.dirname(arq), 'versoes', m['processo'][:10], m['vigente'] + '.json')
        if os.path.exists(vf):
            v = json.load(open(vf, encoding='utf-8'))
    return m, v


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sessao', required=True)
    ap.add_argument('--servidor', default='', help='só os itens deste minutante (vazio: todos)')
    ap.add_argument('--xlsx', default='')
    a = ap.parse_args()
    ses = ler('acervo/sessoes/' + a.sessao + '.json')
    itens = [i for i in ses['itens'] if not a.servidor or i.get('servidor') == a.servidor]
    minutas = {}
    for f in glob.glob(os.path.join(RAIZ, 'acervo/minutas/*/*.json')):
        try:
            m = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        if isinstance(m, dict) and m.get('sessao') == a.sessao and m.get('processo'):
            minutas[m['processo']] = f
    saida = 'acervo/controle/minutas/' + a.sessao + '.json'
    antes = {l['processo']: l for l in (ler(saida, {}) or {}).get('itens', [])}
    linhas, querem = [], set()
    for i in itens:
        arq = minutas.get(i['cnj'])
        m, v = vigente(arq) if arq else ({}, {})
        man = (antes.get(i['cnj']) or {}).get('manual') or {}
        ref = ' '.join(filter(None, [v.get('origem'), m.get('origem'), json.dumps(v.get('fontes') or {}, ensure_ascii=False)]))
        precs = [c for c in dict.fromkeys(RX.findall(ref) + list(man.get('paradigmas') or [])) if c != i['cnj'][:15]]
        querem.update(precs)
        linhas.append((i, arq, m, v, man, precs))
    textos = corpus(querem)
    for k, lst in textos.items():
        partes = lambda x: sum(1 for v in x['secoes'].values() if v)
        melhor = max(lst, key=lambda x: (x['fonte'].startswith('Acórdão assinado'), partes(x) >= 3, x['data']))
        gravar('acervo/controle/paradigmas/' + k + '.json', dict(melhor, schema='gabcmt.paradigma', fontes=[x['fonte'] for x in lst]))
    out = []
    for i, arq, m, v, man, precs in linhas:
        sec = v.get('secoes') or m.get('secoes') or {}
        do_rel = [c for c in precs if c in textos]
        # o texto inteiro de cada precedente, emendado: trechos que atravessam a divisão de parágrafos também contam
        ref = shingles(' '.join(t for s in x['secoes'].values() for t in s) for c in do_rel for x in textos[c])
        voto, ementa = sec.get('voto') or [], sec.get('ementa') or []
        pv, tv = cobertura(voto[1:] if voto and voto[0].strip() == CAB else voto, ref) if ref and voto else (None, [])
        pe, te = cobertura(ementa, ref) if ref and ementa else (None, [])
        item2 = next((p for p in ementa if re.match(r'^\s*2\.', p)), '')
        fo = (v.get('fontes') or {}).get('voto') or []
        rot = ' '.join(filter(None, [m.get('rotulo'), v.get('origem'), m.get('origem')])).lower()
        pend = [p for p in (m.get('pendencias') or []) if isinstance(p, str)]
        pend += [p.get('desc') for p in (((i.get('ctl') or {}).get('cartao') or {}).get('pendencias') or [])
                 if isinstance(p, dict) and not p.get('ok') and p.get('desc') not in pend]
        out.append({
            'item': str(i['item']), 'processo': i['cnj'], 'partes': i.get('partes', ''), 'assunto': i.get('assunto', ''),
            'servidor': i.get('servidor', ''), 'corretor': i.get('corretor', ''), 'resultado': (i.get('ctl') or {}).get('resJulg', ''),
            'lote': m.get('lote', ''), 'vigente': m.get('vigente', ''), 'versoes': len(m.get('versoes') or []), 'rotulo': m.get('rotulo', ''),
            'paradigmas': [{'processo': c, 'classe': textos[c][0]['classe'], 'data': max(x['data'] for x in textos[c]), 'relator': 'Carlos Muta'} for c in do_rel],
            'outros': [c for c in precs if c not in textos],
            'literal': {'voto': pv, 'ementa': pe},
            'origemParagrafos': {'igual': sum(1 for x in fo if (x or '').startswith('=')), 'adaptado': sum(1 for x in fo if (x or '').startswith('~')), 'total': len(fo)} if fo else None,
            'trechosProprios': (tv + te)[:3],
            'padrao': {'ementaItem2': item2.strip().startswith('2. A discussão consiste em') if item2 else None,
                       'cabecalhoVoto': (voto[0].strip() == CAB) if voto else None},
            'semParadigma': ('sem paradigma' in rot or 'pendente de validação do relator' in rot or not do_rel) if man.get('semParadigma') is None else man['semParadigma'],
            'pendencias': pend,
            'manual': man,
        })
    # recorte por --servidor: as linhas dos outros minutantes (e o que se anotou nelas) continuam no arquivo
    feitos = {o['processo'] for o in out}
    out += [l for k, l in antes.items() if k not in feitos]
    ordem = {str(i['item']): n for n, i in enumerate(ses['itens'])}
    out.sort(key=lambda o: ordem.get(str(o['item']), 10 ** 6))
    gravar(saida, {'schema': 'gabcmt.controle-minutas', 'sessao': a.sessao, 'gerado_em': date.today().isoformat(),
                   'metodo': '%% literal: palavras da minuta em trechos de %d+ palavras iguais aos do precedente do Relator' % K, 'itens': out})
    print(saida, len(out), 'itens;', len(textos), 'paradigmas')
    if a.xlsx:
        from planilha_controle import planilha
        planilha([o for o in out if not a.servidor or o.get('servidor') == a.servidor], a.xlsx, a.sessao)


if __name__ == '__main__':
    main()
