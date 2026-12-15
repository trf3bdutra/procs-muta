#!/usr/bin/env python3
"""Migração das monocráticas para o padrão único (15/12/2026, pedido do gestor).

Proposta e decisões: https://claude.ai/artifact/FRNS3qVU7e27T2nCBAKVHW

Preenche na ficha (acervo/operacional.json, seção `controles`) os campos novos do grupo Monocrática:
`Monocrática - Certeza`, `Monocrática - Etapa` e `Monocrática - Origem`. Regras:

- Só grava em campo vazio. O que alguém já registrou à mão não muda.
- Nada é adivinhado: o que não corresponde com segurança a um valor fechado vai para a planilha de
  conferência (relatorios/monocraticas/conferencia-AAAA-MM-DD.csv), sem tocar na ficha.
- Todo valor gravado pela migração leva `Monocrática - Origem` = "migracao_15_12".
- Certeza: a leitura da Triagem de Gabinete (acervo/triagem-gabinete/2026-12-12.json, 2ª rodada) ou as
  marcas ALTA/MEDIA/BAIXA de `Lote - Variações`. Se as duas existem e divergem, vai para a conferência.
- Resultado (`Voto - Resultado`): só troca um sinônimo exato do vocabulário (`padrao/vocabulario.json ›
  resJulg`) pelo valor fechado. "Ato a proferir: …" e textos livres vão para a conferência (no prontuário,
  "levar ao ato prévio").
- Despacho e decisão interlocutória gravados como pronunciamento de processo com destino Monocrática
  vão para a conferência: são atos prévios e não contam como monocrática terminativa.
- Hipótese "Linha do gabinete" sem inciso vai para a conferência.
- `--trazer-triagem`: processos que a Triagem de Gabinete propõe como monocrática e cuja ficha está
  sem destino recebem Destino = Monocrática (nunca troca destino já registrado).
- `--minutadas`: números (CNJ) cuja minuta já foi escrita; recebem Etapa = Minutada.

Uso: python3 scripts/ficha/migrar_mono_padrao.py [--gravar] [--trazer-triagem] [--minutadas CNJ,CNJ,...]
Sem --gravar, só mostra o que faria e escreve a conferência.
"""
import argparse, csv, datetime, json, pathlib, re, unicodedata

R = pathlib.Path(__file__).resolve().parents[2]
OP = R / 'acervo/operacional.json'
TG = R / 'acervo/triagem-gabinete/2026-12-12.json'
VOC = R / 'padrao/vocabulario.json'
ORIGEM = 'migracao_15_12'
TERMINATIVA = 'Decisão monocrática (art. 932)'
CERTEZAS = {'alta': 'Alta', 'media': 'Média', 'baixa': 'Baixa'}


def sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFD', str(s)) if unicodedata.category(c) != 'Mn').lower().strip()


def certeza_de(valor):
    return CERTEZAS.get(sem_acento(valor or ''))


def certeza_lote(variacoes):
    marcas = {sem_acento(t) for t in str(variacoes or '').split(';')}
    achadas = {CERTEZAS[m] for m in marcas if m in CERTEZAS}
    return achadas.pop() if len(achadas) == 1 else ('?' if achadas else None)


def pendencias_abertas(texto):
    linhas = [l.strip() for l in str(texto or '').splitlines() if l.strip()]
    return [l for l in linhas if not l.startswith('✓')]


def sim(v):
    return sem_acento(v) in ('sim', 'true', '1') or (isinstance(v, str) and re.match(r'\d{4}-\d{2}-\d{2}', v))


def etapa_de(p, c, certeza, aberta):
    if p.get('Mono - Data da publicação') or sim(p.get('Publicado')):
        return 'Publicada'
    if p.get('Data da Assinatura') or sim(p.get('Assinado')):
        return 'Assinada'
    if p.get('MINUTADO') or sim(p.get('Minuta no PJe')):
        return 'Minutada'
    if not certeza:
        return 'Candidata'
    if certeza == 'Alta' and not aberta and p.get('Destino - Situação') != 'Pendente' \
            and p.get('Mono - Tipo de ato', TERMINATIVA) in ('', TERMINATIVA):
        return 'Apta para minutar'
    return 'Triada'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--gravar', action='store_true')
    ap.add_argument('--trazer-triagem', action='store_true')
    ap.add_argument('--minutadas', default='')
    ap.add_argument('--data', default=datetime.date.today().isoformat())
    a = ap.parse_args()

    raw = OP.read_text(encoding='utf-8')
    op = json.loads(raw)
    sinon = {sem_acento(k): v for k, v in json.loads(VOC.read_text(encoding='utf-8'))['campos']['resJulg']['sinonimos'].items()}
    fechados = {sem_acento(o[0]): o[0] for o in json.loads(VOC.read_text(encoding='utf-8'))['campos']['resJulg']['opcoes']}
    analises = json.loads(TG.read_text(encoding='utf-8'))['analises'] if TG.exists() else {}
    minutadas = {x.strip() for x in a.minutadas.split(',') if x.strip()}

    conf, cont = [], {}

    def conta(k):
        cont[k] = cont.get(k, 0) + 1

    def confere(cnj, tema, atual, nota):
        conf.append({'processo': cnj, 'tema': tema, 'valor atual': str(atual)[:300], 'o que conferir': nota})

    for r in op['registros']:
        cnj = r.get('processo')
        p = r.get('producao') or {}
        t = r.get('triagem') or {}
        an = analises.get(cnj) or {}
        if a.trazer_triagem and not p.get('Destino') and str(an.get('destino_proposto', '')).startswith('Monocrática'):
            p['Destino'] = 'Monocrática'
            r['producao'] = p
            r.setdefault('controles', {})['Monocrática - Origem'] = ORIGEM
            conta('destino trazido da Triagem de Gabinete')
        if p.get('Destino') != 'Monocrática':
            continue
        c = dict(r.get('controles') or {})
        conta('monocráticas na ficha')
        mexeu = False

        # certeza
        dp = str(an.get('destino_proposto', '') or '')
        c_tg = certeza_de(an.get('certeza')) if dp.startswith('Monocrática') else None
        if dp and not dp.startswith('Monocrática'):
            confere(cnj, 'Destino', f'Triagem 12/12 propõe: {dp}', 'a análise de 12/12 não confirma a monocrática; o gestor confirma o destino (a certeza dela não foi usada)')
        c_lote = certeza_lote(p.get('Lote - Variações'))
        if c_lote == '?':
            confere(cnj, 'Certeza', p.get('Lote - Variações'), 'mais de uma certeza nas marcas do lote')
            c_lote = None
        if c_tg and c_lote and c_tg != c_lote:
            confere(cnj, 'Certeza', f'Triagem 12/12: {c_tg} · lote: {c_lote}', 'as duas leituras divergem; definir na terceira leitura')
            nova = None
        else:
            nova = c_tg or c_lote
        if cnj in minutadas and not nova:
            nova = 'Alta'
        if c.get('Monocrática - Certeza'):
            if nova and c['Monocrática - Certeza'] != nova:
                confere(cnj, 'Certeza', c['Monocrática - Certeza'], f'a leitura sugere {nova}; ficou o registrado')
        elif nova:
            c['Monocrática - Certeza'] = nova
            mexeu = True
            conta(f'certeza {nova}')
        certeza = c.get('Monocrática - Certeza')
        if certeza == 'Média' and not c.get('Monocrática - Ponto incerto'):
            conta('média sem ponto incerto')

        # pronunciamento
        ato = p.get('Mono - Tipo de ato') or ''
        if ato and ato != TERMINATIVA:
            confere(cnj, 'Pronunciamento', ato, 'ato prévio, não monocrática terminativa: registrar como pendência e ato prévio')
            conta(f'pronunciamento {ato}')

        # hipótese
        h = t.get('Hipóteses Monocrática') or ''
        if h.startswith('Linha do gabinete'):
            confere(cnj, 'Hipótese do art. 932', h, 'indicar o inciso e o precedente')
            conta('linha do gabinete sem inciso')
        elif not h:
            conta('sem hipótese')

        # resultado
        res = (p.get('Voto - Resultado') or '').strip()
        if res:
            k = sem_acento(res)
            if k in fechados:
                if fechados[k] != res:
                    p['Voto - Resultado'] = fechados[k]; mexeu = True; conta('resultado normalizado')
            elif k in sinon:
                p['Voto - Resultado'] = sinon[k]; mexeu = True; conta('resultado normalizado')
            else:
                if k.startswith('ato a proferir') and '(voto)' in k:
                    nota = 'o teor diz julgamento por voto (sessão), mas o destino é Monocrática: o gestor confirma o destino'
                    conta('teor de voto com destino Monocrática')
                elif k.startswith('ato a proferir'):
                    nota = 'teor de ato prévio: usar "levar ao ato prévio" no prontuário'
                else:
                    nota = 'texto livre: escolher o resultado do vocabulário'
                confere(cnj, 'Resultado', res, nota)
                conta('resultado a conferir')

        # etapa
        aberta = pendencias_abertas(t.get('O que falta sanar'))
        etapa = 'Minutada' if cnj in minutadas and not (p.get('Data da Assinatura') or p.get('Mono - Data da publicação')) \
            else etapa_de(p, c, certeza, aberta)
        if not c.get('Monocrática - Etapa'):
            c['Monocrática - Etapa'] = etapa
            mexeu = True
            conta(f'etapa {etapa}')
        if mexeu and not c.get('Monocrática - Origem'):
            c['Monocrática - Origem'] = ORIGEM
        if c != (r.get('controles') or {}):
            r['controles'] = c

    for cnj in minutadas:
        if not any(r.get('processo') == cnj and (r.get('producao') or {}).get('Destino') == 'Monocrática' for r in op['registros']):
            confere(cnj, 'Minuta', '', 'minuta escrita, mas a ficha não tem destino Monocrática')

    out = R / f'relatorios/monocraticas/conferencia-{a.data}.csv'
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open('w', encoding='utf-8-sig', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=['processo', 'tema', 'valor atual', 'o que conferir'], delimiter=';')
        w.writeheader(); w.writerows(sorted(conf, key=lambda x: (x['tema'], x['processo'])))
    for k in sorted(cont):
        print(f'{cont[k]:5d}  {k}')
    print(f'{len(conf):5d}  linhas na conferência ({out.relative_to(R)})')
    if a.gravar:
        OP.write_text(json.dumps(op, ensure_ascii=False, indent=1) + ('\n' if raw.endswith('\n') else ''), encoding='utf-8')
        print('ficha gravada')


if __name__ == '__main__':
    main()
