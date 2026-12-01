#!/usr/bin/env python3
"""Monta apoio/modus-operandi/modus-operandi.html (modo padrão; modo avançado liberado pelo login, mesmo código) e modus-operandi-editor.html (editor)
a partir desta pasta e da base do procs-muta. Perfis (equipe, avancado, editor): apoio/acessos.json (funções em apoio/ex-officio/api).

Fontes (todas no procs-muta):
  template.html · ementario.js · ementario.css      página e código
  ../../vade-mecum.json · usos_auto.json            Vade Mecum (temas, súmulas, jurisprudência, normas, regimento…) e usos localizados
  ../../../padrao/tipo-caso.json                    vocabulário do tipo de caso (matéria · tipo · aspecto), comum a processos e precedentes
  editorial_pecas.json                              estrutura das peças, forma, expressões a evitar e tensões
  editorial_d.js · editorial_d.css · editorial_apoios.json   Minuta-Matriz (arquitetura D) e apoios do canhoto
  roteiros.json                                     roteiro da minuta (mestre, espécie, assunto e transversais)
  nav_editorial.css                                 barra do cabeçalho, gêmea da do Ex Officio
  padrao_paginas.js · padrao_paginas.css            padrão comum das páginas: abertura, barra de consulta e trilho
  diretrizes_manual.html                            manual público de redação e roteiros; Padrões decisórios na Enciclopédia (acesso avançado)
  manual_sync.py                                    leva ao manual o que mudou em apoio/diretrizes.json
  ../../diretrizes.json · ../../repertorio.json     banco de redação e grafia de normas
  ../../../modelos/modelos.json · paragrafos.json   modelos-matriz e parágrafos-padrão
  ../../../modelos/matrizes-estruturais.json        moldes do Editorial por recurso e resultado
  ../../../precedentes/precedentes.jsonl · inteiros-teores/*.jsonl   ementário do Relator
  ../../referencias-rapidas.json                   referências rápidas ao lado dos modelos
  consulta.js · consulta.css                        caso na Minuta-Matriz (pauta ou prontuário), conformidade e material
  consulta_2886.js · consulta_2886.css · ../../../modelos/matrizes-2886.json   matriz modular de 28,86% na Minuta-Matriz
  ../../repertorio-normativo-complemento.json      dispositivos do repertório normativo além dos da planilha
  ../../../acervo/fonte.json                        partes, advogados e dados do processo, quando o processo está no acervo
Uso: python3 build.py
"""
import json, gzip, base64, pathlib, hashlib, re
H = pathlib.Path(__file__).resolve().parent
RAIZ = H.parents[2]
def js(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
def jl(p): return [json.loads(l) for l in p.read_text(encoding='utf-8').splitlines() if l.strip()]
ler = lambda p: json.loads(p.read_text(encoding='utf-8'))

dir_ = ler(RAIZ/'apoio/diretrizes.json')
rep = ler(RAIZ/'apoio/repertorio.json')
editorial = {'padrao': {'schema': dir_.get('schema'), 'versao': dir_.get('versao'), 'atualizadoEm': dir_.get('atualizadoEm'), 'registros': dir_['registros']},
             'normas': [r for r in rep['registros'] if r.get('categoria') == 'norma'],
             'pecas': ler(H/'editorial_pecas.json')}
# repertório normativo: dispositivos acrescentados no procs-muta (somam-se aos da planilha)
editorial['normasComplemento'] = ler(RAIZ/'apoio/repertorio-normativo-complemento.json')['registros']
# Recalcula as referências registradas nos julgados a cada geração do Compendium.
import sys
sys.path.insert(0, str(RAIZ/'scripts/repertorio'))
from atualizar_normas import gerar as gerar_normas
_NOVAS_NORMAS, _USOS_ATUAIS = gerar_normas(RAIZ, ler(RAIZ/'apoio/vade-mecum.json'), editorial['normasComplemento'], ler(H/'usos_auto.json'))
editorial['normasComplemento'] += _NOVAS_NORMAS
# quadro de entradas rápidas das Diretrizes (atualizado na hora pelo /api/rapidas no site)
editorial['rapidas'] = ler(RAIZ/'apoio/diretrizes-rapidas.json')['registros']
# matrizes estruturais (recurso × resultado, sem matéria): moldes do Editorial
def _js(v): return json.loads(v) if isinstance(v, str) else v
def _mold(m):
    return {'id': m['id'], 'nome': m.get('nomeModelo', ''), 'resultado': m.get('resultado', ''), 'classe': m.get('classe', ''), 'fonte': m.get('fonte', ''),
            'esq': _js(m.get('esqueletoModelo')) or {},
            'par': [{k: p.get(k) for k in ('posicao', 'ordem', 'versao', 'titulo', 'texto')} for p in (_js(m.get('paragrafosModelo')) or [])]}
# só as matrizes estruturais (recurso × resultado); os padrões de ED do mesmo arquivo já estão como alternativas do Editorial (editorial_pecas.json)
editorial['matrizes'] = [_mold(m) for m in ler(RAIZ/'modelos/matrizes-estruturais.json')['registros'] if m['id'].startswith('mod-matriz-trms-')]
K = ['id', 'processo', 'classe', 'classeSigla', 'especie', 'pronunciamento', 'orgao', 'dataJulgamento', 'dataPublicacao', 'assunto', 'temas',
     'ramoDireito', 'ementa', 'resultado', 'sentidoResultado', 'dispositivosCitados', 'jurisprudenciaCitada']
# inteiro teor: texto, arquivo, linha e partes do cabeçalho do PJe
it, itRef = {}, {}
for f in sorted((RAIZ/'precedentes/inteiros-teores').glob('*.jsonl')):
    for n, l in enumerate(f.read_text(encoding='utf-8').splitlines(), 1):
        if not l.strip(): continue
        r = json.loads(l)
        if r.get('inteiroTeor'):
            it[r['id']] = r['inteiroTeor']
            itRef[r['id']] = {'arq': str(f.relative_to(RAIZ)), 'ln': n, 'sha': hashlib.sha256(r['inteiroTeor'].encode('utf-8')).hexdigest()}
SEMDOC = re.compile(r'\s*[-–,]?\s*\b(CPF|CNPJ)\b:?\s*[\d.\-/]+|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b')
def limpa(v): return SEMDOC.sub('', v).strip(' -–,')
def partes_it(txt):
    cab = txt.split('RELATÓRIO')[0]
    out = []
    for m in re.finditer(r'^\s*([A-ZÁÉÍÓÚÇÃÕ][A-ZÁÉÍÓÚÇÃÕa-z /().]{2,40}):\s*(.+?)\s*$', cab, re.M):
        rot, val = re.sub(r'\s+', ' ', m.group(1)).strip(), m.group(2).strip()
        if rot.lower() in ('https', 'http', 'cep') or not val: continue
        out.append([rot, limpa(val)])
    return out
# acervo: dados do processo (sem telefones, e-mails ou CPF)
AC = {}
try:
    for a in ler(RAIZ/'acervo/fonte.json')['registros']:
        if a.get('processo'): AC[a['processo']] = a
except Exception:
    pass
PK = [('Polo ativo', 'polo_ativo'), ('Advogado do polo ativo', 'advogado_pa'), ('Polo passivo', 'polo_passivo'), ('Advogado do polo passivo', 'advogado_pp'),
      ('MPF', 'MPF'), ('Seção de origem', 'Seção de Origem'), ('Seção competente', 'Seção Competente'), ('Assunto CNJ', 'Assunto_Principal'),
      ('Distribuição', 'data_distribuição'), ('Valor da causa', 'Valor_da_Causa'), ('Prioridade', 'prioridade'), ('Etiquetas', 'Etiquetas')]
def proc_ac(a):
    o = []
    for rot, k in PK:
        v = str(a.get(k) or '').strip()
        if v and v not in ('####', 'nan', 'None'): o.append([rot, limpa(v)])
    return o
prec = []
for ln, r in enumerate((RAIZ/'precedentes/precedentes.jsonl').read_text(encoding='utf-8').splitlines(), 1):
    if not r.strip(): continue
    r = json.loads(r)
    x = {k: r[k] for k in K if r.get(k) not in (None, '', [], {})}
    cur, cat = r.get('curadoria') or {}, r.get('catalogacao') or {}
    if cur.get('tese'): x['tese'] = cur['tese']
    # tipo de caso "Matéria · tipo · aspecto distintivo" (padrao/tipo-caso.json), o mesmo dos processos;
    # o conferido na curadoria prevalece sobre o sugerido (scripts/catalogo/tipo_caso.py)
    if cur.get('tipoCaso') or cur.get('subassunto'): x['tipoCaso'] = cur.get('tipoCaso') or cur['subassunto']
    elif cat.get('tipoCasoSugerido'): x['tipoCaso'], x['tcSug'] = cat['tipoCasoSugerido'], True
    if cat.get('materia'): x['materia'] = cat['materia']
    if cur.get('especificidadesTags'): x['espTags'] = cur['especificidadesTags']
    if cur.get('especificidades'): x['esp'] = cur['especificidades']
    if cur.get('observacoes'): x['obs'] = cur['observacoes']
    if r.get('inteiroTeor'): x['inteiroTeor'] = True
    rt = {'arq': 'precedentes/precedentes.jsonl', 'ln': ln, 'cur': cur.get('status', '')}
    if r.get('fonte'): rt['fonte'] = r['fonte']
    if r.get('origens'): rt['origens'] = r['origens']
    if r.get('idAnterior'): rt['idAnt'] = r['idAnterior']
    if r['id'] in itRef: rt['it'] = itRef[r['id']]
    x['rast'] = rt
    pg = r.get('primeiroGrau') or {}
    pp = partes_it(it[r['id']]) if r['id'] in it else []
    pa = proc_ac(AC[r['processo']]) if r.get('processo') in AC else []
    if pg.get('juizo'): pa.insert(0, ['Juízo de origem', pg['juizo'] + (' · ' + pg['juiz'] if pg.get('juiz') else '')])
    if pp or pa: x['proc'] = {'pt': pp, 'ac': pa}
    prec.append(x)
mod = ler(RAIZ/'modelos/modelos.json')['registros']
par = ler(RAIZ/'modelos/paragrafos.json')['registros']
# usos dos parágrafos-padrão: trecho fixo mais longo encontrado nos inteiros teores da base
import unicodedata
def nzp(t): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', t or '').encode('ascii', 'ignore').decode().lower()).strip()
ITN = [(k, nzp(v)) for k, v in it.items()]
for p in par:
    ch = [c for c in (nzp(x) for x in re.split(r'\{[^}]*\}|\[[^\]]*\]|…|\.\.\.', p.get('texto') or '')) if len(c) >= 35]
    if not ch: continue
    lg = max(ch, key=len)
    u = [k for k, t in ITN if lg in t]
    if u and len(u) <= 0.6 * len(ITN): p['_usos'] = u
ref = ler(RAIZ/'apoio/referencias-rapidas.json')
# acervo resumido para preencher a peça pelo número do processo: classe, assunto e polos (sem documentos)
def _v(x):
    x = limpa(str(x or '').strip()); return '' if x in ('####', 'None', 'nan') else x
# ramo do direito para o cabeçalho da ementa: raiz do assunto principal na árvore do CNJ (SGT/TPU)
_SGT = ler(RAIZ/'apoio/assuntos-cnj.json').get('assuntos', {}) if (RAIZ/'apoio/assuntos-cnj.json').exists() else {}
_MAT = {'DIREITO ADMINISTRATIVO E OUTRAS MATÉRIAS DE DIREITO PÚBLICO': 'ADMINISTRATIVO', 'DIREITO À EDUCAÇÃO': 'ADMINISTRATIVO',
        'DIREITO DA SAÚDE': 'ADMINISTRATIVO', 'DIREITO DO CONSUMIDOR': 'CIVIL', 'DIREITO PROCESSUAL CIVIL E DO TRABALHO': 'PROCESSUAL CIVIL',
        'DIREITO DO TRABALHO': 'DO TRABALHO'}
_SGTN = {}
for _v0 in _SGT.values():
    _SGTN.setdefault(nzp(_v0.get('nome')), set()).add(_v0.get('ramo'))
def ramo_mat(a):
    r = None
    for f in ('Código_Assunto_Principal', 'DataJud · Código Assunto'):
        c = str(a.get(f) or '').split('.')[0].split(';')[0].strip()
        if c in _SGT and _SGT[c].get('ramo'):
            r = _SGT[c]['ramo']; break
    if not r:
        for f in ('Assunto_Principal', 'assunto_judicial', 'Assunto'):
            k = _SGTN.get(nzp(str(a.get(f) or '').split('(')[0]), ())
            if len(k) == 1:
                r = next(iter(k)); break
    if not r:
        return ''
    return _MAT.get(r, re.sub(r'^DIREITO\s+', '', r))
acx = {}
for n, a in AC.items():
    acx[n] = [_v(a.get('Classe') or a.get('classe_judicial')), _v(a.get('Assunto_Principal') or a.get('assunto_judicial')), _v(a.get('polo_ativo') or a.get('Polo_Ativo')), _v(a.get('polo_passivo') or a.get('Polo_Passivo')), ramo_mat(a)]
pacote = {'prec': prec, 'it': it, 'mod': mod, 'par': par, 'ref': ref, 'ac': acx}
# matrizes modulares de 28,86% (Minuta-Matriz com o caso): modelos/matrizes-2886.json
_M28 = RAIZ/'modelos/matrizes-2886.json'
if _M28.exists():
    pacote['m2886'] = ler(_M28)
    for _grupo in pacote['m2886']['grupos']:
        _grupo.setdefault('julgamento', 'ed' if _grupo['id'] in ('8', '3d') else 'agint' if _grupo['id'] == '9' else 'ap')
    if not any(m.get('id') == 'mod-cumprimento-acp-2886' for m in mod):
        mod.append({'id': 'mod-cumprimento-acp-2886', 'tipo': 'Modelo', 'formatoModelo': 'Modelo-matriz',
                    'nomeModelo': '28,86% — cumprimento individual da ACP', 'assunto': 'Cumprimento de sentença — reajuste de 28,86%',
                    'especieModelo': 'voto-matriz', 'pronunciamento': 'Voto', 'classe': 'Apelação, embargos de declaração e agravo interno',
                    'classeSigla': 'ApCiv', 'fonte': 'Matrizes do gabinete',
                    'esqueletoModelo': '{"_estrutura":"modular","_topicos":[]}', 'paragrafosModelo': '[]', 'modular': pacote['m2886']})
    # íntegra dos acórdãos-modelo (modelos/kit-2886): relatório, voto, ementa e acórdão de cada código
    _K = {}
    for _f in sorted((RAIZ/'modelos/kit-2886').glob('2886-*.txt')):
        _t = _f.read_text(encoding='utf-8'); _c = _f.name.split('_')[0]
        _ref = next((l for l in _t.split('\n') if l.startswith('Referência:')), '')
        _i = _t.find('\nRELATÓRIO\n')
        _K[_c] = {'ref': _ref.replace('Referência: ', ''), 'texto': _t[_i + 1:] if _i >= 0 else _t}
    pacote['m2886kit'] = _K
    try:
        import importlib.util as _iu
        _sp = _iu.spec_from_file_location('m2886', RAIZ/'scripts/modelos-matriz/matrizes_2886.py'); _mm = _iu.module_from_spec(_sp); _sp.loader.exec_module(_mm)
        for _x in _mm.conferir(pacote['m2886'])[0]: print('matriz 28,86% · ERRO:', _x)
    except Exception as _ex:
        print('matriz 28,86%: conferência não rodou:', _ex)
gz = base64.b64encode(gzip.compress(json.dumps(pacote, ensure_ascii=False, separators=(',', ':')).encode(), 9, mtime=0)).decode()
# Collegium (painel do /amicus, publicado como /amicus/collegium/fonte.html): o mesmo ementário com os julgados da Turma Regional de MS — os dos Gabs. B e C (precedentes/collegium)
# e a série do Relator, juntados na publicação por scripts/jurisprudencia/collegium_turma.py
gz_col = base64.b64encode(gzip.compress(json.dumps(dict(pacote, prec=[], it={}), ensure_ascii=False, separators=(',', ':')).encode(), 9, mtime=0)).decode()

js_ = js
EDJ = js(editorial)
t0 = (H/'template.html').read_text(encoding='utf-8')
JS = (H/'ementario.js').read_text(encoding='utf-8')
# Editorial · Minuta-Matriz (arquitetura D): folha com abas, canhoto do bloco e orientações; substitui a apresentação da página Peças
_AP = ler(H/'editorial_apoios.json')
_ROT = ler(H/'roteiros.json')  # catálogo de roteiros por posição, espécie e assunto (Minuta-Matriz)
_ORI = ler(H/'orientacoes.json')  # orientações editoriais e jurídicas por parte e bloco (balões da folha e capítulo das Diretrizes)
_ED = ((H/'editorial_d.js').read_text(encoding='utf-8').replace('/*__DAJ__*/{}', js(_AP['ajuda'])).replace('/*__DPREL__*/[]', js(_AP['preliminares'])).replace('/*__DEMP__*/{}', js(_AP['ementa'])).replace('/*__DROT__*/{}', js(_ROT)).replace('/*__DORI__*/{}', js(_ORI)))
_ANC = "$('#v-edit').addEventListener('click',function(e){"
assert JS.count(_ANC) == 1
JS = JS.replace(_ANC, _ED + '\n' + _ANC)
def blob_sha(p):
    b = p.read_bytes(); return hashlib.sha1(b'blob %d\0' % len(b) + b).hexdigest()
ENC_SUBS = [('vias', 'Recursos'), ('qual', 'Qual via?'), ('guias', 'Guias práticos'), ('rotina', 'Rotina do gabinete'), ('pje', 'Caixas e fluxos do PJe'),
            ('comp', 'Competência'), ('mat', 'Matérias'), ('lex', 'Léxico'), ('reg', 'Regimento'), ('padroes', 'Padrões decisórios')]
ENC_SECAO = ('<section id="v-enc" hidden>\n  <div class="sub" role="tablist" id="enc-sub">' + ''.join(f'<button data-s="{k}" aria-selected="{str(k == "vias").lower()}">{n}</button>' for k, n in ENC_SUBS) +
             '</div>\n  <div class="layout">\n    <aside id="enc-aside" aria-label="Navegação da enciclopédia"></aside>\n    <div class="content">\n      <div class="bar" id="enc-bar"><input class="q" id="enc-q" type="search" aria-label="Buscar na enciclopédia"></div>\n      <div id="enc-out"></div>\n    </div>\n  </div>\n</section>\n\n')
def troca(t, a, b):
    assert t.count(a) == 1, a[:70]
    return t.replace(a, b)
def montar(var):
    """var = 'compendio' (um só código: modo padrão para todos; modo avançado liberado pelo login, ver acesso.js)
             'editor'    (página do editor: grava no procs-muta pelo servidor; /editor/)"""
    t = t0
    js = JS.replace('/*__EDITOR__*/', ((H/'editor.js').read_text(encoding='utf-8') if var in ('editor', 'collectio') else '') + '\n' + (H/'consulta.js').read_text(encoding='utf-8') + '\n' + (H/'consulta_2886.js').read_text(encoding='utf-8'))
    css = (H/'ementario.css').read_text(encoding='utf-8') + (H/'consulta.css').read_text(encoding='utf-8') + (H/'consulta_2886.css').read_text(encoding='utf-8') + (H/'enciclopedia.css').read_text(encoding='utf-8') + (H/'editorial_d.css').read_text(encoding='utf-8')
    from escuro import escuro  # modo noturno de #v-edit (Minuta-Matriz, Modelos, Diretrizes), gerado de editorial_d.css
    css += escuro((H/'editorial_d.css').read_text(encoding='utf-8'))
    # abas do modo avançado: Minutário, Enunciados, Repertório e Enciclopédia (escondidas até o login com acesso; Modelos e Parágrafos são públicos)
    t = troca(t, '<button class="tab" role="tab" data-v="temas" aria-selected="true">Enunciados</button>', '<button class="tab" role="tab" data-v="temas" aria-selected="false" data-av hidden>Enunciados</button>')
    t = troca(t, '<button class="tab" role="tab" data-v="rep" aria-selected="false">Repertório</button>', '<button class="tab" role="tab" data-v="rep" aria-selected="false" data-av hidden>Repertório</button>')
    a = '    <button class="tab" role="tab" data-v="edit" aria-selected="false">Editorial</button>\n'
    t = troca(t, a, '    <button class="tab" role="tab" data-v="edit" aria-selected="false" hidden aria-hidden="true">Editorial</button>\n    <button class="tab" role="tab" data-v="enc" aria-selected="false" data-av hidden>Enciclopédia</button>\n')
    t = troca(t, '<section id="v-consulta" hidden>', ENC_SECAO + '<section id="v-consulta" hidden>')
    t = t.replace('<section id="v-temas">', '<section id="v-temas" hidden>', 1)
    # Diretrizes: manual de redação novo (documento próprio, embutido; Padrões decisórios só no acesso avançado)
    # o texto das regras, termos, conectivos, verbos e verificações vem de apoio/diretrizes.json (o que o editor altera)
    from manual_sync import sincroniza
    MANUAL, _rel = sincroniza((H/'diretrizes_manual.html').read_text(encoding='utf-8'), dir_)
    if _rel: print('manual de redação ← diretrizes:', _rel)
    from manual_sync import roteiros as _roteiros
    MANUAL = _roteiros(MANUAL, _ROT)  # Diretrizes públicas › Roteiros por assunto (fora do Minutário por ora)
    from manual_sync import orientacoes as _orientacoes
    MANUAL = _orientacoes(MANUAL, _ORI, ler(H/'editorial_pecas.json'))  # Diretrizes › 7. Orientações por parte e bloco (no Minutário, só em balão)
    from manual_sync import por_peca as _por_peca
    MANUAL = _por_peca(MANUAL)  # Diretrizes por peça: regras, questões, blocos e roteiros no capítulo de cada peça; 7 Matérias; 8 Conferência
    from manual_sync import regras_no_topo as _regras_no_topo
    MANUAL = _regras_no_topo(MANUAL)  # regras de elaboração por parte no alto da seção da parte (Relatório, Voto, Ementa…)
    from manual_sync import conferencia_na_parte1 as _conferencia_na_parte1
    MANUAL = _conferencia_na_parte1(MANUAL)  # Conferência da minuta (Roteiro-mestre) fecha a Parte I como capítulo 4
    from manual_sync import painel_pecas as _painel_pecas
    MANUAL = _painel_pecas(MANUAL)  # painel das peças: um cartão por peça no alto da Parte I
    from manual_sync import tipos_subtopico as _tipos_subtopico
    MANUAL = _tipos_subtopico(MANUAL)  # marca no sumário e nos índices: molde x regras, questões, blocos e roteiros
    t = troca(t, '<section id="v-dir" hidden>', '<script type="application/json" id="dir-manual">' + json.dumps(MANUAL, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n<section id="v-dir" hidden>')
    js = 'window.VDM_PUBLICO=true;\n' + js + '\n' + (H/'enciclopedia.js').read_text(encoding='utf-8') + '\n' + (H/'acesso.js').read_text(encoding='utf-8')
    # identidade gêmea do Ex Officio: cabeçalho, paleta e tema compartilhado (cmt-eq-tema)
    css += (H/'publico.css').read_text(encoding='utf-8') + (H/'acesso.css').read_text(encoding='utf-8')
    t = troca(t, '<div class="brand"><small>TRF3 · Gabinete CMT</small><b>Modus Operandi · Referenciais</b></div>',
              '<div class="brand tw"><i></i></div>')
    t = troca(t, '<header class="top">', '<header class="top nx">')
    ARR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
    a = '  <div class="right">\n'
    SV = lambda d: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'
    # sem Notificações e Diligências na barra do Compendium (ficam no Ex Officio)
    t = troca(t, a, a + '    <a class="mon-lnk" href="https://trf3-muta.vercel.app/caput/" target="_blank" rel="noopener" title="Abrir o Caput" data-av hidden>Caput ' + ARR + '</a>'
              + ('' if var in ('editor', 'collectio') else '<a class="mon-lnk" id="ed-lnk" href="/editor/" title="Abrir o editor do Compendium" hidden>Editor ' + ARR + '</a>') +
              '<button class="hb ic" id="eq-atu" type="button" onclick="location.reload()" title="Atualizar" aria-label="Atualizar">' + SV('<path d="M20 11a8 8 0 1 0-2.34 5.66"/><path d="M20 4v7h-7"/>') + '</button>\n')
    # barra unificada com o Ex Officio: cadernos no título e as seções na faixa de baixo
    i0 = t.index('  <nav class="tabs" role="tablist"'); i1 = t.index('</nav>', i0) + len('</nav>\n')
    secoes = t[i0:i1]; t = t[:i0] + t[i1:]
    abas = secoes[secoes.index('>') + 1:secoes.rindex('</nav>')]
    ordem = ['ement', 'edit', 'dir', 'temas', 'rep', 'enc']
    lin = {}
    for l in abas.strip().split('\n'):
        l = l.strip(); lin[l.split('data-v="')[1].split('"')[0]] = l
    abas = ''.join(lin[v] for v in ordem if v in lin)
    SL = '<span class="nx-sl" aria-hidden="true">/</span>'
    rotulo = ('<a class="eq-cmp nx-on" href="/amicus/collectio/" aria-current="page">Collectio<em>.</em></a>' if var == 'collectio' else '<a class="eq-cmp" href="/amicus/compendium/">Compendium</a>' + SL + '<span class="eq-cmp eq-ed nx-on" aria-current="page">Editor<em>.</em></span>' if var == 'editor'
              else '<a class="eq-cmp nx-on" href="/amicus/collegium/" aria-current="page">Collegium<em>.</em></a>' if var == 'collegium'
              else '<a class="eq-cmp nx-on" href="/amicus/compendium/" aria-current="page">Compendium<em>.</em></a>')
    k = t.index('<div class="brand tw"><i></i></div>\n') + len('<div class="brand tw"><i></i></div>\n')
    # barra editorial (Expediente), gêmea do Ex Officio: cadernos no título; as abas (.tab) seguem no cabeçalho, ocultas, e a faixa #cmp-nav as aciona
    # barra do Amicus Curiae, a mesma do Cortex: marca "CMT · Amicus Curiae", título da ferramenta e, à direita dele, o atalho do Ex Officio.
    # O Cortex não aparece aqui (nem o Compendium na barra do Cortex); o Ex Officio aparece nas duas.
    EXO = ('<nav class="nx-ir" aria-label="Outras ferramentas"><a class="nx-irl" href="/exofficio/#inicio" data-eqlink title="Ex Officio: pautas, cartões e ficha do processo">'
           + SV('<path d="M3 7h18M3 12h18M3 17h18"/>') + '<span>Ex Officio</span></a></nav>')
    t = t[:k] + ('  <div class="nx-bc"><span class="nx-ey">CMT · Amicus Curiae</span><nav class="nx-cad" aria-label="Amicus Curiae">' + rotulo + '</nav></div>' + EXO +
                 '<nav class="eqtabs eq-cpn" aria-label="Seções do Compendium"><span class="eq-grp"><span class="tabs eq-sec" role="tablist" aria-label="Seções do Compendium">' + abas + '</span></span></nav><span class="eqsp"></span>\n') + t[k:]
    a = '  </div>\n</header>\n'
    t = troca(t, a, '    <span id="ac-chip" class="ac-chip"></span>\n' + a)
    js += '\n' + (H/'eqnav.js').read_text(encoding='utf-8')
    js += '\n' + (H/'padrao_paginas.js').read_text(encoding='utf-8')   # padrão comum das páginas (abertura, barra, trilho)
    t = troca(t, "try{var th=localStorage.getItem('vdm-theme');if(th)document.documentElement.setAttribute('data-theme',th);}catch(e){}",
              "try{var th=localStorage.getItem('cmt-eq-tema')||'light';document.documentElement.setAttribute('data-theme',th);}catch(e){}")
    t = troca(t, "localStorage.setItem('vdm-theme',nv);", "localStorage.setItem('vdm-theme',nv);localStorage.setItem('cmt-eq-tema',nv);")
    pre = ''
    if var in ('editor', 'collectio'):
        cab = lambda p: {k: v for k, v in ler(p).items() if k != 'registros'}
        meta = {'repo': 'trf3bdutra/procs-muta', 'ramo': 'main', 'arquivos': {
            'modelos': {'path': 'modelos/modelos.json', 'sha': blob_sha(RAIZ/'modelos/modelos.json'), 'head': cab(RAIZ/'modelos/modelos.json')},
            'paragrafos': {'path': 'modelos/paragrafos.json', 'sha': blob_sha(RAIZ/'modelos/paragrafos.json'), 'head': cab(RAIZ/'modelos/paragrafos.json')},
            'pecas': {'path': 'apoio/modus-operandi/fonte/editorial_pecas.json', 'sha': blob_sha(H/'editorial_pecas.json')},
            'diretrizes': {'path': 'apoio/diretrizes.json', 'sha': blob_sha(RAIZ/'apoio/diretrizes.json')},
            'normas': {'path': 'apoio/repertorio-normativo-complemento.json', 'sha': blob_sha(RAIZ/'apoio/repertorio-normativo-complemento.json'), 'head': cab(RAIZ/'apoio/repertorio-normativo-complemento.json')}}}
        pre = '<script type="application/json" id="editor-meta">' + js_(meta) + '</script>\n'
        css += (H/'editor.css').read_text(encoding='utf-8')
        if var == 'collectio':
            js = 'window.VDM_COLLECTIO=true;window.VDM_EDITOR=false;window.VDM_PAGINA_EDITOR=true;\n' + js
            t = t.replace('<title>Modus Operandi</title>', '<title>Collectio · Modelos e parágrafos · Gabinete CMT</title>', 1)
            t = t.replace('<button data-s="dir" aria-selected="false">Diretrizes</button>', '<button data-s="par" aria-selected="false">Parágrafos</button>', 1)
            js += '\n' + (H/'collectio.js').read_text(encoding='utf-8')
            css += (H/'collectio.css').read_text(encoding='utf-8')
        else:
            js = 'window.VDM_EDITOR=true;window.VDM_PAGINA_EDITOR=true;\n' + js
            t = t.replace('<title>Modus Operandi</title>', '<title>Editor · Compendium · Gabinete CMT</title>', 1)
    elif var == 'collegium':
        t = t.replace('<title>Modus Operandi</title>', '<title>Collegium · Turma Regional de MS · Gabinete CMT</title>', 1)
        # só o Ementário: as demais seções (Editorial, Diretrizes, Enunciados, Repertório, Enciclopédia) ficam fora da página
        for v in ('temas', 'rep', 'edit', 'dir', 'enc'):
            t = re.sub(r'<button class="tab" role="tab" data-v="' + v + r'" aria-selected="(true|false)"([^>]*)>', r'<button class="tab" role="tab" data-v="' + v + r'" aria-selected="false"\2 hidden data-collegium-fora>', t)
        t = troca(t, '<button class="tab" role="tab" data-v="ement" aria-selected="false">', '<button class="tab" role="tab" data-v="ement" aria-selected="true">')
        t = troca(t, '<p>Precedentes do Relator: ementas, inteiros teores, catalogação e linha do tempo.</p>',
                  '<p>Julgados da Turma Regional de MS, do Relator e dos demais gabinetes: ementas, relatores, catalogação e linha do tempo.</p>')
        t = t.replace('<a class="mon-lnk" id="ed-lnk" href="/editor/" title="Abrir o editor do Compendium" hidden>', '<a class="mon-lnk" id="ed-lnk" href="/editor/" title="Abrir o editor do Compendium" hidden data-collegium-fora>', 1)
        js = ('window.EMENT_FONTE="/collegium/";window.EMENT_COLETA_ROT="Última coleta no DJEN";'
              'window.EMENT_COLETA_FONTE="Diário de Justiça Eletrônico Nacional (CNJ) · comunicaapi.pje.jus.br";'
              'window.EMENT_NOTA="Julgados da Turma Regional de Mato Grosso do Sul: a série do Relator Carlos Muta (Gab. A) e os julgados dos Gabs. B e C, '
              'publicados no Diário de Justiça Eletrônico Nacional (CNJ), sem curadoria. Use o filtro Relator para separar. Nos demais gabinetes, ramo, assunto e resultado '
              'vêm da ementa, por classificação automática; o texto guardado é a ementa e o resultado (acórdãos) ou a abertura e o dispositivo (monocráticas)";\n'
              + js + "\n;(function(){function vai(){var b=document.querySelector('.tab[data-v=\"ement\"]');if(b)b.click();"
              "document.querySelectorAll('[data-collegium-fora],#cmp-nav .cn-b:not([data-cn=ement]),#cmp-nav .cn-sep,#cmp-nav .cn-g').forEach(function(e){e.hidden=true;});}"
              "if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',vai);else vai();"
              "document.addEventListener('cmt-acesso',function(){setTimeout(vai,0);setTimeout(vai,400);});setTimeout(vai,300);})();")
    else:
        t = t.replace('<title>Modus Operandi</title>', '<title>Compendium · Gabinete CMT</title>', 1)
    css += (H/'nav_editorial.css').read_text(encoding='utf-8') + (H/'tema_editorial.css').read_text(encoding='utf-8') + (H/'padrao_paginas.css').read_text(encoding='utf-8')
    return t, js, css, pre
_TCV = json.loads((RAIZ/'padrao/tipo-caso.json').read_text(encoding='utf-8'))
TCJ = json.dumps({'materias': [{'nome': m['nome'], 'aliases': m.get('aliases', []), 'assuntos': m.get('assuntos', [])} for m in _TCV['materias']]}, ensure_ascii=False, separators=(',', ':'))
# campos automáticos (@apelido) das peças e modelos: apelidos da ficha do processo (padrao/ficha.json, scripts/ficha/apelidos.py)
# e os que a própria peça ou o caso calculam. Só nomes e rótulos: os valores vêm da ficha do processo aberto na Minuta-Matriz.
_FI = json.loads((RAIZ/'padrao/ficha.json').read_text(encoding='utf-8'))
_CA, _vis = [], set()
for _a in _FI['abas']:
    for _g in _a.get('grupos', []):
        for _c in _g.get('campos', []):
            _ap = _c.get('apelido')
            if not _ap or _ap in _vis:
                continue
            _vis.add(_ap)
            _CA.append({'a': _ap, 'r': _c.get('rotulo') or _c['chave'], 's': _c.get('secao') or '', 'c': _c['chave'], 'f': _c.get('fonte') or [], 't': _c.get('tipo'), 'cols': _c.get('colunas') or [], 'g': _a['aba'] + ' · ' + _g.get('grupo', '')})
# Colunas de tabelas extraídas pela HERO18810: aliases derivados do próprio esquema da ficha.
for _c in list(_CA):
    for _col in _c.get('cols', []):
        _ap = _c['a'] + '_' + _col['chave']
        if _ap in _vis:
            continue
        _vis.add(_ap)
        _CA.append(dict(_c, a=_ap, r=_c['r'] + ' · ' + _col['rotulo'], col=_col['chave'], t=_col.get('tipo'), cols=[]))
_ESP = [("razoes_primeiro_recurso", "Razões do primeiro recurso"), ("razoes_segundo_recurso", "Razões do segundo recurso"), ("razoes_agravo_interno", "Razões do agravo interno"), ("vicios_relatorio", "Vícios no relatório"), ("ementa_embargada_literal", "Ementa literal embargada"), ("sentenca_paragrafo", "Parágrafo da sentença"), ("parecer_sentido_redacional", "Sentido redacional do parecer"), ("dispositivo_voto", "Dispositivo do voto"), ("honorarios_recursais_texto", "Honorários recursais · solução conferida"), ("honorarios_ementa", "Honorários na ementa"), ("dispositivo_ementa_ficha", "Dispositivo da ementa pela ficha"), ("acordao_recorrido_id", "ID do acórdão recorrido"), ("decisao_agravada_id", "ID da decisão agravada"), ('razoes_recursais','Razões recursais compostas'), ('contrarrazoes_relatorio','Contrarrazões no relatório'), ('parecer_relatorio','Parecer no relatório'), ('caso_em_exame','Caso em exame'), ('questao_em_discussao','Questão em discussão'), ('abertura_relatorio','Abertura composta do relatório'), ('resultado_decisao_recorrida','Resultado da decisão recorrida'), ('comandos_dispositivos','Comandos dispositivos da origem'), ('frase_honorarios_origem','Honorários na origem'), ('processo', 'Número do processo'), ('ramo', 'Ramo do direito, pela árvore do CNJ'), ('recorrente', 'Recorrente'),
        ('resultado', 'Resultado, pelo dispositivo da peça'), ('conclusao', 'Conclusão do cabeçalho da ementa'), ('dispositivo_ementa', 'Item IV da ementa, pelo dispositivo'),
        ('classe_ementa', 'Classe, em maiúsculas (cabeçalho da ementa)'), ('assunto_ementa', 'Assunto, em maiúsculas (cabeçalho da ementa)')]
_ESP += [("recurso_1_parte", "Parte recorrente"), ("recurso_1_referencia", "ID do primeiro recurso"), ("recurso_1_razoes", "Razões e pedidos do primeiro recurso"), ("recurso_2_parte", "Segunda parte recorrente"), ("recurso_2_referencia", "ID do segundo recurso"), ("recurso_2_razoes", "Razões e pedidos do segundo recurso"), ("resposta_ocorrencia", "Situação das contrarrazões / contraminuta"), ("resposta_complemento", "IDs e preliminares da resposta"), ("parecer_manifestacao", "Sentido e ID da manifestação da PRR"), ("ed_vicio_redacao", "Vícios alegados"), ("ed_pontos_redacao", "Pontos dos embargos"), ("agint_parte", "Agravante"), ("agint_referencia", "ID do agravo interno"), ("agint_razoes", "Razões do agravo interno"), ("decisao_agravada_sintese", "Conteúdo da decisão agravada"), ("honorarios_solucao", "Solução dos honorários recursais"), ("dispositivo_conclusao", "Conclusão do pronunciamento"), ("relato_objeto", "Objeto e contexto do pronunciamento")]
CAJ = json.dumps({'campos': [{'a': x, 'r': r, 's': '*', 'g': 'Caso e peça'} for x, r in _ESP] + _CA}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
# data da última coleta da série histórica na Base de Jurisprudência do TRF-3
_MAN = ler(RAIZ/'precedentes/jurisprudencia/MANIFESTO.json')
COLETA = max(list((_MAN.get('coleta_original') or {}).values()) + [c.get('data') or '' for c in _MAN.get('coletas_incrementais') or []]
             or [_MAN.get('gerado_em') or ''])[:10]
_MANC = RAIZ/'precedentes/collegium/MANIFESTO.json'
COLETA_COL = ((ler(_MANC).get('ultima_coleta') or '') if _MANC.exists() else '')[:10]
def gerar_html(var):
    t, js, css, pre = montar(var)
    js = 'window.EMENT_COLETA=' + json.dumps(COLETA_COL if var == 'collegium' else COLETA) + ';\n' + js   # última coleta na Base de Jurisprudência do TRF-3 (abertura do Ementário)
    js = 'window.TIPO_CASO=' + TCJ + ';\n' + js   # vocabulário comum do tipo de caso (Ementário e Consulta)
    js = (RAIZ/'extensao/gerador.js').read_text(encoding='utf-8') + '\n' + js  # composição redacional comum à HERO18810
    js = 'window.CAMPOS_AUTO=' + CAJ + ';\n' + js   # campos automáticos (@apelido) da Minuta-Matriz e do editor (antes preso num comentário: a ficha não chegava à folha)
    for a, b in [('/*__USOS__*/', js_([] if var == 'collegium' else _USOS_ATUAIS)),
             ('/*__DATA__*/', (RAIZ/'apoio/vade-mecum.json').read_text(encoding='utf-8').strip().replace('</', '<\\/')),
             ('/*__EDITORIAL__*/', EDJ),
             ('<script type="application/octet-stream" id="modelos-gz">/*__MODELOS__*/</script>', '<script type="application/octet-stream" id="base-gz">' + (gz_col if var == 'collegium' else gz) + '</script>'),
             ('</style>', css + '</style>'),
             ('</script>\n</body>', '</script>\n' + pre + '<script>\n' + js + '</script>\n</body>')]:
        assert t.count(a) == 1, a[:60]
        t = t.replace(a, b)
    out = H.parent/('collectio.html' if var == 'collectio' else 'modus-operandi-editor.html' if var == 'editor' else 'collegium.html' if var == 'collegium' else 'modus-operandi.html')
    out.write_text(t, encoding='utf-8')
    print(f'ok {out} {len(t)//1024} KB · {len(prec)} precedentes, {len(it)} inteiros teores, {len(mod)} modelos, {len(par)} parágrafos')
gerar_html('compendio')
gerar_html('editor')
gerar_html('collectio')
gerar_html('collegium')
velho = H.parent/'modus-operandi-avancado.html'
if velho.exists():
    velho.unlink()   # o modo avançado agora é o próprio modus-operandi.html, liberado pelo login
