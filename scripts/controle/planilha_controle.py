"""Planilha do controle das minutas (mesmos dados de acervo/controle/minutas/<sessao>.json)."""
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.table import Table, TableStyleInfo
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule
from openpyxl.utils import get_column_letter as L

SITUACOES = ['Salva no PJe (texto do Cortex)', 'No PJe, texto atual', 'No PJe, texto anterior (pequenas diferenças)',
             'No PJe, versão antiga do Cortex', 'Não lançada (aguarda ok)', 'Não conferido', 'Liberada', 'Assinada']
VERDE, AMARELO, VERMELHO = 'C6EFCE', 'FFEB9C', 'FFC7CE'


def _sim(b):
    return '' if b is None else ('Sim' if b else 'Não')


def _fill(c):
    return PatternFill('solid', fgColor=c)


def planilha(linhas, arquivo, sessao):
    wb = Workbook()
    ws = wb.active
    ws.title = 'Controle'
    H = ['Item', 'Processo', 'Partes', 'Coleção no Cortex', 'Resultado', 'Precedente do Muta usado', 'Outros citados como base',
         'Muta é relator do modelo?', '% literal voto', '% literal ementa', '% medido na revisão', 'Origem por parágrafo do voto',
         'Trechos sem correspondência no modelo (amostra)', 'Ementa: item 2 "A discussão consiste em"', 'Voto: 1ª linha é o cabeçalho do Relator',
         'Versão vigente no Cortex', 'Nº de versões', 'Situação no PJe', 'Tipo de voto (PJe)', 'Detalhe do PJe', 'Sem paradigma',
         'Pendências a confirmar', 'Observações', 'Conferido por', 'Conferido em']
    ws.append(['Controle das minutas da sessão de ' + '/'.join(reversed(sessao.split('-'))) + ' · Cortex (procs-muta) e acórdãos do Relator'])
    ws.append(['% literal = parte do texto da minuta que aparece igual (trechos de 6 ou mais palavras seguidas) num acórdão do Muta usado como modelo. '
               'Dados do caso (nomes, IDs, datas, valores) contam como não literais: 85% a 100% indica cópia fiel do modelo.'])
    ws.append([])
    ws.append(H)
    pend = []
    for o in linhas:
        m = o.get('manual') or {}
        par = '; '.join(f"{p['classe'] or 'ApCiv'} {p['processo']}" + (f" ({p['data'][8:10]}/{p['data'][5:7]}/{p['data'][:4]})" if len(p.get('data') or '') >= 10 else '')
                        for p in o['paradigmas'])
        rel = 'Sim' if o['paradigmas'] and not o['outros'] else ('Parcial' if o['paradigmas'] else 'Não')
        op = o.get('origemParagrafos')
        ops = f"{op['igual']} iguais e {op['adaptado']} adaptados, de {op['total']}" if op and (op['igual'] or op['adaptado']) else ''
        ps = list(m.get('pendencias') or []) + [p for p in o['pendencias'] if p not in (m.get('pendencias') or [])]
        for p in ps:
            pend.append([int(o['item']), o['processo'], p, 'Aberta', None, ''])
        ws.append([int(o['item']), o['processo'], o['partes'], o['lote'], o['resultado'], par, '; '.join(o['outros']), rel,
                   o['literal']['voto'], o['literal']['ementa'], m.get('pctRevisao'), ops,
                   ' | '.join('“' + t[:110] + ('…' if len(t) > 110 else '') + '”' for t in o['trechosProprios'][:2]),
                   _sim(o['padrao']['ementaItem2']), _sim(o['padrao']['cabecalhoVoto']), o['vigente'] or 'atual (sem histórico)', o['versoes'] or 1,
                   m.get('pje') or 'Não conferido', m.get('tipoVoto') or '', m.get('pjeDetalhe') or '', 'Sim' if o['semParadigma'] else 'Não',
                   '\n'.join('• ' + p for p in ps), m.get('obs') or '', m.get('conferidoPor') or '', m.get('conferidoEm') or ''])
    n = ws.max_row
    t = Table(displayName='Controle', ref=f'A4:{L(len(H))}{n}')
    t.tableStyleInfo = TableStyleInfo(name='TableStyleMedium2', showRowStripes=True)
    ws.add_table(t)
    ws['A1'].font = Font(bold=True, size=13)
    ws['A2'].font = Font(italic=True, size=9, color='555555')
    for k, w in enumerate([6, 26, 34, 12, 14, 40, 24, 10, 9, 9, 9, 18, 50, 12, 12, 11, 8, 26, 9, 34, 9, 60, 46, 12, 12], 1):
        ws.column_dimensions[L(k)].width = w
    largas = {3, 6, 7, 12, 13, 20, 22, 23}
    for r in ws.iter_rows(min_row=5, max_row=n):
        for c in r:
            c.alignment = Alignment(vertical='top', wrap_text=c.column in largas)
    for c in ws[4]:
        c.alignment = Alignment(wrap_text=True, vertical='center')
    ws.row_dimensions[4].height = 48
    ws.freeze_panes = 'C5'
    for col in 'IJK':
        rg = f'{col}5:{col}{n}'
        ws.conditional_formatting.add(rg, CellIsRule(operator='greaterThanOrEqual', formula=['85'], fill=_fill(VERDE)))
        ws.conditional_formatting.add(rg, CellIsRule(operator='between', formula=['50', '84'], fill=_fill(AMARELO)))
        ws.conditional_formatting.add(rg, CellIsRule(operator='lessThan', formula=['50'], fill=_fill(VERMELHO)))
    ws.conditional_formatting.add(f'U5:U{n}', CellIsRule(operator='equal', formula=['"Sim"'], fill=_fill(VERMELHO)))
    ws.conditional_formatting.add(f'N5:O{n}', CellIsRule(operator='equal', formula=['"Não"'], fill=_fill(AMARELO)))
    ws.conditional_formatting.add(f'H5:H{n}', CellIsRule(operator='notEqual', formula=['"Sim"'], fill=_fill(VERMELHO)))
    # opções numa aba oculta: rótulos com vírgula ("No PJe, texto atual") não cabem numa lista escrita na validação
    wl = wb.create_sheet('Listas')
    wl.sheet_state = 'hidden'
    listas = {}
    for k, vals in enumerate((SITUACOES, ['Sim', 'Não'], ['Sim', 'Parcial', 'Não'], ['Aberta', 'Resolvida', 'Com o Relator', 'Descartada']), 1):
        for r, v in enumerate(vals, 1):
            wl.cell(r, k, v)
        listas[tuple(vals)] = f"=Listas!${L(k)}$1:${L(k)}${len(vals)}"
    for rg, vals in ((f'R5:R{n}', SITUACOES), (f'U5:U{n}', ['Sim', 'Não']), (f'N5:O{n}', ['Sim', 'Não']), (f'H5:H{n}', ['Sim', 'Parcial', 'Não'])):
        dv = DataValidation(type='list', formula1=listas[tuple(vals)], allow_blank=True)
        ws.add_data_validation(dv)
        dv.add(rg)
    w2 = wb.create_sheet('Pendências')
    w2.append(['Item', 'Processo', 'Pendência', 'Situação', 'Resolvida em', 'Como foi resolvida'])
    for r in pend:
        w2.append(r)
    t2 = Table(displayName='Pendencias', ref=f'A1:F{max(w2.max_row, 2)}')
    t2.tableStyleInfo = TableStyleInfo(name='TableStyleMedium7', showRowStripes=True)
    w2.add_table(t2)
    for k, w in enumerate([6, 26, 90, 14, 12, 40], 1):
        w2.column_dimensions[L(k)].width = w
    for r in w2.iter_rows(min_row=2):
        for c in r:
            c.alignment = Alignment(vertical='top', wrap_text=c.column in (3, 6))
    dv = DataValidation(type='list', formula1=listas[('Aberta', 'Resolvida', 'Com o Relator', 'Descartada')])
    w2.add_data_validation(dv)
    dv.add(f'D2:D{w2.max_row}')
    w2.conditional_formatting.add(f'D2:D{w2.max_row}', CellIsRule(operator='equal', formula=['"Aberta"'], fill=_fill(AMARELO)))
    w2.freeze_panes = 'C2'
    w3 = wb.create_sheet('Precedentes')
    w3.append(['Precedente', 'Classe', 'Julgamento', 'Relator', 'Itens que o usam como modelo'])
    uso = {}
    for o in linhas:
        for p in o['paradigmas']:
            uso.setdefault(p['processo'], [p, []])[1].append(o['item'])
        for c in o['outros']:
            uso.setdefault(c, [None, []])[1].append(o['item'])
    for c, (p, its) in sorted(uso.items()):
        w3.append([c, (p or {}).get('classe', ''), (p or {}).get('data', ''), 'Des. Fed. Carlos Muta' if p else 'Fora do corpus do Relator (outro relator ou referência)', ', '.join(its)])
    t3 = Table(displayName='Precedentes', ref=f'A1:E{w3.max_row}')
    t3.tableStyleInfo = TableStyleInfo(name='TableStyleLight9', showRowStripes=True)
    w3.add_table(t3)
    for k, w in enumerate([18, 10, 12, 50, 50], 1):
        w3.column_dimensions[L(k)].width = w
    w4 = wb.create_sheet('Resumo', 0)
    w4['A1'] = 'Resumo · controle das minutas'
    w4['A1'].font = Font(bold=True, size=13)
    S = 'Controle[Situação no PJe]'
    rows = [('Minutas (itens)', '=COUNTA(Controle[Item])'),
            ('Salvas no PJe com o texto do Cortex', f'=COUNTIF({S},"Salva no PJe (texto do Cortex)")'),
            ('No PJe com texto atual', f'=COUNTIF({S},"No PJe, texto atual")'),
            ('No PJe com texto anterior ou versão antiga', f'=COUNTIF({S},"No PJe, texto anterior (pequenas diferenças)")+COUNTIF({S},"No PJe, versão antiga do Cortex")'),
            ('Não lançadas ou não conferidas', f'=COUNTIF({S},"Não lançada (aguarda ok)")+COUNTIF({S},"Não conferido")'),
            ('Sem paradigma do Muta', '=COUNTIF(Controle[Sem paradigma],"Sim")'),
            ('Voto com 85% ou mais de texto literal', '=COUNTIF(Controle[% literal voto],">=85")'),
            ('Voto com menos de 50% de texto literal', '=COUNTIF(Controle[% literal voto],"<50")'),
            ('Ementa fora do padrão novo (item 2)', '=COUNTIF(Controle[Ementa: item 2 "A discussão consiste em"],"Não")'),
            ('Pendências abertas', '=COUNTIF(Pendencias[Situação],"Aberta")')]
    for k, (a, b) in enumerate(rows, 3):
        w4.cell(k, 1, a)
        w4.cell(k, 2, b)
    w4.column_dimensions['A'].width = 48
    r0 = 4 + len(rows)
    for k, t in enumerate(['Como atualizar',
                           '• Situação no PJe, Sem paradigma, Muta é relator, Ementa e Voto têm lista de opções: escolha na seta da célula.',
                           '• Ao resolver uma pendência, mude a Situação na aba Pendências para "Resolvida" e anote a data e como.',
                           '• Conferido por / Conferido em: marque o que você já leu e aprovou.',
                           '• O resumo se recalcula sozinho. Os % literais vêm do Cortex: quando a versão mudar, peça para regerar a planilha.',
                           '• Cores: verde 85% ou mais, amarelo 50% a 84%, vermelho abaixo de 50% ou modelo de outro relator.'], r0):
        w4.cell(k, 1, t).font = Font(bold=(k == r0))
    wb.save(arquivo)
