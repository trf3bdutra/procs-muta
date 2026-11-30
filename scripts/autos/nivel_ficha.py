#!/usr/bin/env python3
"""Inteiro teor na ficha: fonte única é o arquivo acervo/autos/<CNJ>.json.gz (gravado pela extensão).

Para cada arquivo, grava em `origem` da ficha (acervo/operacional.json):
  - "Autos - Inteiro teor": Completo (todo documento com texto) · Lacunas em peças secundárias ·
    Peça essencial sem texto (sentença, decisão, recurso, contrarrazões, procuração, parecer ou inicial sem texto);
  - "Autos - Peças essenciais sem texto": IDs e tipos dessas peças;
  - "Autos - Extraído em" e "Autos - Total", quando vazios ou de extração anterior.
Também grava acervo/controles/inteiro-teor.csv (processo, nível, extraído em, documentos, peças essenciais sem texto),
que as planilhas importam (IMPORTDATA do arquivo bruto no GitHub); ninguém marca extração à mão.
Processo sem arquivo fica sem os campos.
Uso: python3 scripts/autos/nivel_ficha.py [--raiz .] [--seco]
"""
import argparse, csv, datetime, glob, gzip, io, json, os, re, sys

ESSENCIAL = re.compile(r'senten[çc]a|decis[ãa]o|apela[çc][ãa]o|agravo|recurso|contrarraz|contramin|embargos de declara|'
                       r'procura[çc][ãa]o|parecer|peti[çc][ãa]o inicial', re.I)


def _json(v):
    while isinstance(v, str) and v[:1] in '[{':
        try:
            v = json.loads(v)
        except ValueError:
            break
    return v


def nivel(caminho):
    d = {k: _json(v) for k, v in json.loads(gzip.open(caminho).read()).items()}
    lista = [r for r in (d.get('lista') or []) if isinstance(r, list) and len(r) >= 3]
    tipo = {str(r[0]): str(r[1]) for r in lista}
    desc = {str(r[0]): str(r[2]) for r in lista}
    faltam = [str(x) for x in (d.get('faltam') or [])]
    ess = [f'{i} ({tipo.get(i, "?")})' for i in faltam if ESSENCIAL.search(tipo.get(i, '') + ' ' + desc.get(i, ''))]
    n = 'Completo' if not faltam else ('Peça essencial sem texto' if ess else 'Lacunas em peças secundárias')
    return d.get('cnj'), {'nivel': n, 'essenciais': '; '.join(ess), 'extraido_em': str(d.get('extraido_em') or '')[:10],
                          'total': str(len(lista))}


def aplicar(ficha, niveis):
    idx = {r.get('processo'): r for r in ficha.get('registros', [])}
    mud = 0
    for cnj, a in niveis.items():
        r = idx.get(cnj)
        if not r:
            continue
        o = r.setdefault('origem', {})
        antes = json.dumps(o, sort_keys=True, ensure_ascii=False)
        o['Autos - Inteiro teor'] = a['nivel']
        o['Autos - Peças essenciais sem texto'] = a['essenciais']
        if a['extraido_em'] and str(o.get('Autos - Extraído em') or '') < a['extraido_em']:
            o['Autos - Extraído em'] = a['extraido_em']
            o['Autos - Total'] = a['total']
        elif not str(o.get('Autos - Total') or '').strip():
            o['Autos - Total'] = a['total']
        mud += json.dumps(o, sort_keys=True, ensure_ascii=False) != antes
    return mud


def csv_texto(niveis):
    b = io.StringIO()
    w = csv.writer(b, lineterminator='\n')
    w.writerow(['processo', 'inteiro_teor', 'extraido_em', 'documentos', 'pecas_essenciais_sem_texto'])
    for cnj in sorted(niveis):
        a = niveis[cnj]
        w.writerow([cnj, a['nivel'], a['extraido_em'], a['total'], a['essenciais']])
    return b.getvalue()


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--raiz', default='.')
    ap.add_argument('--seco', action='store_true')
    a = ap.parse_args(argv)
    niveis = {}
    for f in sorted(glob.glob(os.path.join(a.raiz, 'acervo/autos/*.json.gz'))):
        try:
            cnj, v = nivel(f)
        except Exception as e:  # arquivo corrompido não para o resto
            print('ilegível:', f, e)
            continue
        if cnj:
            niveis[cnj] = v
    fic = os.path.join(a.raiz, 'acervo/operacional.json')
    ficha = json.load(open(fic, encoding='utf-8'))
    mud = aplicar(ficha, niveis)
    print(f'{len(niveis)} arquivo(s) de autos; {mud} ficha(s) atualizada(s).')
    cp = os.path.join(a.raiz, 'acervo/controles/inteiro-teor.csv')
    novo = csv_texto(niveis)
    if not a.seco and (not os.path.exists(cp) or open(cp, encoding='utf-8').read() != novo):
        open(cp, 'w', encoding='utf-8').write(novo)
    if mud and not a.seco:
        ficha['atualizado_em'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        open(fic, 'w', encoding='utf-8').write(json.dumps(ficha, ensure_ascii=False, indent=1) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
