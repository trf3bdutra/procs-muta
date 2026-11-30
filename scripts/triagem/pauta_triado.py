#!/usr/bin/env python3
"""Processo incluído em pauta oficial conta como triado.

Lê as pautas oficiais de hoje em diante (acervo/sessoes/AAAA-MM-DD.json › itens, com data igual ou posterior ao dia
corrente em Mato Grosso do Sul; a prévia e a seleção prévia não contam) e, na ficha
(acervo/operacional.json), nos registros que já existem, marca `triagem.Status da triagem` = "Triado" e, se o destino estiver vazio,
`producao.Destino` = "Sessão". Não mexe em "A reconferir", não troca destino já registrado e não preenche
"Destino - Confirmado por" (a conferência continua sendo da pessoa). Sessões já realizadas ficam de fora: o processo
julgado pode voltar à triagem (embargos de declaração, agravo interno, retratação) e precisa de nova análise. Roda no workflow pauta-triado.yml a cada
gravação de pauta; uso manual: python3 scripts/triagem/pauta_triado.py [--raiz .] [--seco]
"""
import argparse, datetime, json, os, re, sys

PAUTA = re.compile(r'^\d{4}-\d{2}-\d{2}\.json$')


def hoje_ms():
    return (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=4)).strftime('%Y-%m-%d')


def cnjs_pautados(pasta, desde=None):
    """CNJ -> data da sessão, só das pautas com data >= desde (padrão: hoje em MS)."""
    desde = desde or hoje_ms()
    out = {}
    for nome in sorted(os.listdir(pasta)):
        if not PAUTA.match(nome) or nome[:10] < desde:
            continue
        try:
            dados = json.load(open(os.path.join(pasta, nome), encoding='utf-8'))
        except (OSError, ValueError):
            continue
        for it in dados.get('itens') or []:
            c = str((it or {}).get('cnj') or '').strip()
            if c:
                out[c] = nome[:-5]
    return out


def aplicar(ficha, pautados):
    """Altera a ficha em memória; devolve a lista de (processo, sessão, campos alterados)."""
    regs = ficha.setdefault('registros', [])
    idx = {r.get('processo'): r for r in regs}
    mud = []
    for cnj, sessao in sorted(pautados.items()):
        r = idx.get(cnj)
        if r is None:  # fora da ficha (ex.: pauta antiga de processo que já saiu do acervo): não cria registro
            continue
        t = r.setdefault('triagem', {}); p = r.setdefault('producao', {})
        campos = []
        st = str(t.get('Status da triagem') or '').strip()
        if st != 'Triado' and not re.search(r'reconfer', st, re.I):
            t['Status da triagem'] = 'Triado'; campos.append('Status da triagem')
        if not str(p.get('Destino') or '').strip():
            p['Destino'] = 'Sessão'; campos.append('Destino')
        if campos:
            mud.append((cnj, sessao, campos))
    return mud


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--raiz', default='.')
    ap.add_argument('--seco', action='store_true', help='só mostra o que mudaria')
    a = ap.parse_args(argv)
    fic = os.path.join(a.raiz, 'acervo/operacional.json')
    ficha = json.load(open(fic, encoding='utf-8'))
    mud = aplicar(ficha, cnjs_pautados(os.path.join(a.raiz, 'acervo/sessoes')))
    for cnj, s, c in mud:
        print(f'{cnj} (pauta {s}): {", ".join(c)}')
    print(f'{len(mud)} processo(s) pautado(s) marcados como triados.')
    if mud and not a.seco:
        ficha['atualizado_em'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        with open(fic, 'w', encoding='utf-8') as f:
            f.write(json.dumps(ficha, ensure_ascii=False, indent=1) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
