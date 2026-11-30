#!/usr/bin/env python3
"""Processo triado que volta ao gabinete com embargos de declaração, agravo interno ou juízo de retratação volta a "A triar".

Lê a tarefa atual no PJe (acervo/fonte.json › tarefa_atual e data_entrada_tarefa) e, na ficha (acervo/operacional.json),
devolve `triagem.Status da triagem` de "Triado" para "A triar" quando o processo está numa tarefa de entrada desses
recursos (fora das tarefas de sessão: ED ou agravo pautado segue a regra do triado automático da pauta).
Não reabre se a triagem foi confirmada no dia da entrada na tarefa ou depois ("Destino - Confirmado em") ou se o
"Tipo de Julgamento" já registra o recurso da tarefa (sinal de que a triagem atual já é desse recurso), e reabre uma
vez só por entrada (marca em `triagem._reaberta`: "AAAA-MM-DD · tarefa"); nova triagem depois disso fica valendo.
Uso: python3 scripts/triagem/reabrir_triagem.py [--raiz .] [--seco]
"""
import argparse, datetime, json, os, re, sys

GATILHO = re.compile(r'embargos de declara|\[ED\]|agravo interno|\[Ag\.? ?Int|retrata', re.I)
SESSAO = re.compile(r'^\s*\[Sess', re.I)


def iso(s):
    s = str(s or '').strip()
    m = re.match(r'(\d{2})/(\d{2})/(\d{4})', s)
    return f'{m.group(3)}-{m.group(2)}-{m.group(1)}' if m else s[:10]


ESPECIE = [(re.compile(r'embargos de declara|\[ED\]', re.I), re.compile(r'embargos de declara', re.I)),
           (re.compile(r'agravo interno|\[Ag\.? ?Int', re.I), re.compile(r'agravo interno', re.I)),
           (re.compile(r'retrata', re.I), re.compile(r'retrata', re.I))]


def ja_triado_para(tarefa, tipo):
    return any(t.search(tarefa) and j.search(str(tipo or '')) for t, j in ESPECIE)


def gatilho(tarefa):
    t = str(tarefa or '')
    return bool(GATILHO.search(t)) and not SESSAO.match(t)


def aplicar(ficha, fonte_regs):
    idx = {r.get('processo'): r for r in ficha.get('registros', [])}
    mud = []
    for f in fonte_regs:
        tarefa = f.get('tarefa_atual') or ''
        if not gatilho(tarefa):
            continue
        r = idx.get(f.get('processo'))
        if not r:
            continue
        t = r.setdefault('triagem', {})
        if str(t.get('Status da triagem') or '').strip() != 'Triado':
            continue
        if ja_triado_para(tarefa, t.get('Tipo de Julgamento')):
            continue
        entrada = iso(f.get('data_entrada_tarefa'))
        marca = f'{entrada} · {tarefa}'
        if t.get('_reaberta') == marca:
            continue
        conf = iso(t.get('Destino - Confirmado em'))
        if conf and entrada and conf >= entrada:
            continue
        t['Status da triagem'] = 'A triar'
        t['_reaberta'] = marca
        mud.append((r['processo'], marca))
    return mud


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--raiz', default='.')
    ap.add_argument('--seco', action='store_true')
    a = ap.parse_args(argv)
    fic = os.path.join(a.raiz, 'acervo/operacional.json')
    ficha = json.load(open(fic, encoding='utf-8'))
    fonte = json.load(open(os.path.join(a.raiz, 'acervo/fonte.json'), encoding='utf-8')).get('registros', [])
    mud = aplicar(ficha, fonte)
    for p, m in mud:
        print(f'{p}: reaberta ({m})')
    print(f'{len(mud)} triagem(ns) reaberta(s).')
    if mud and not a.seco:
        ficha['atualizado_em'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        open(fic, 'w', encoding='utf-8').write(json.dumps(ficha, ensure_ascii=False, indent=1) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
