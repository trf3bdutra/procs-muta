"""Manual de redação (diretrizes_manual.html) em dia com apoio/diretrizes.json.

O manual é um documento diagramado à mão; o banco de redação é o que o editor do
Desembargador altera. No build, este módulo leva ao manual o que mudou no banco,
sem refazer o desenho:

- regra com título já no manual: Preferir e Evitar passam a ter o texto do banco
  (só quando o texto difere; as remissões do manual ficam quando nada mudou);
- regra com título novo: entra na seção onde moram as regras do mesmo grupo;
- termos (preferências sem título), conectivos e verbos ausentes: nova linha na
  tabela correspondente, com a contagem de linhas da legenda atualizada;
- o retrato JSON das verificações automáticas (alertas e correções) é renovado.

Retorna o HTML e um relatório curto do que foi alterado.
"""
import collections
import html
import json
import re
import unicodedata


def _nz(s):
    s = unicodedata.normalize('NFKD', html.unescape(re.sub(r'<[^>]+>', ' ', s or '')))
    s = s.encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'[^a-z0-9/§ ]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def _e(s):
    return html.escape(s or '', quote=False)


def _secao_de(H, pos):
    s = None
    for m in re.finditer(r'<div class="mn-sec" id="(mn-[^"]+)"', H):
        if m.start() > pos:
            break
        s = m.group(1)
    return s


def _fim_da_secao(H, sid):
    i = H.find('<div class="mn-sec" id="%s"' % sid)
    if i < 0:
        return -1
    prox = [p for p in (H.find('<div class="mn-sec" id="', i + 10), H.find('</section>', i)) if p >= 0]
    fim = min(prox)
    # a secao fecha com </div> logo antes do proximo bloco
    return H.rfind('</div>', i, fim)


def _linha_tabela(H, sid, linha, rot):
    """Acrescenta <tr> na tabela da seção sid e atualiza a legenda (N linhas)."""
    i = H.find('id="%s"' % sid)
    if i < 0:
        return H, False
    j = H.find('</tbody>', i)
    if j < 0:
        return H, False
    H = H[:j] + linha + H[j:]
    c = re.compile(r'<i>(\d+) linhas?</i>')
    m = c.search(H, i, j)
    if m:
        n = int(m.group(1)) + 1
        H = H[:m.start()] + '<i>%d linhas</i>' % n + H[m.end():]
    return H, True


def _celulas(H, sid, cls=None):
    i = H.find('id="%s"' % sid)
    j = H.find('</tbody>', i)
    if i < 0 or j < 0:
        return set()
    bloco = H[i:j]
    pad = r'<td class="%s">(.*?)</td>' % cls if cls else r'<tr><td>(.*?)</td>'
    out = set()
    for c in re.findall(pad, bloco, flags=re.S):
        c = re.sub(r'<div class="meta">.*?</div>', '', c, flags=re.S)
        for parte in re.split(r'·', html.unescape(re.sub(r'<[^>]+>', '', c))):
            k = _nz(parte)
            if k:
                out.add(k)
    return out


def sincroniza(H, diretrizes):
    reg = diretrizes.get('registros') or []
    rel = collections.Counter()

    # 1. regras com título (grupos A a G)
    grupo_sec = collections.defaultdict(collections.Counter)
    pref = [r for r in reg if r.get('tipo') == 'preferencia' and r.get('titulo')]
    for r in pref:
        p = H.find('<h4>' + _e(r['titulo']) + '</h4>')
        if p >= 0:
            grupo_sec[r.get('grupo') or ''][_secao_de(H, p)] += 1
    for r in pref:
        h4 = '<h4>' + _e(r['titulo']) + '</h4>'
        p = H.find(h4)
        if p >= 0:
            fim = H.find('</div>', p)
            corpo = H[p + len(h4):fim]
            for rot, cls, campo in (('Preferir', 'ok', 'preferir'), ('Evitar', 'no', 'evitar')):
                novo = (r.get(campo) or '').strip()
                pad = re.compile(r'<p><span class="xlb %s">%s</span>(.*?)</p>' % (cls, rot), re.S)
                m = pad.search(corpo)
                if m and _nz(m.group(1)) == _nz(novo):
                    continue
                if m and novo:
                    corpo = corpo[:m.start(1)] + _e(novo) + corpo[m.end(1):]
                elif m and not novo:
                    corpo = corpo[:m.start()] + corpo[m.end():]
                elif novo:
                    para = '<p><span class="xlb %s">%s</span>%s</p>' % (cls, rot, _e(novo))
                    if cls == 'ok':
                        corpo = para + corpo
                    else:
                        corpo = corpo + para
                else:
                    continue
                rel['regras atualizadas'] += 1
            H = H[:p + len(h4)] + corpo + H[fim:]
            continue
        # regra nova: vai para a seção do seu grupo
        cand = grupo_sec.get(r.get('grupo') or '')
        sid = cand.most_common(1)[0][0] if cand else None
        if not sid:
            rel['regras sem lugar'] += 1
            continue
        fim = _fim_da_secao(H, sid)
        if fim < 0:
            rel['regras sem lugar'] += 1
            continue
        nums = re.findall(r'<span class="rn"[^>]*>([0-9A-Z]+)\.(\d+)([a-z]?)</span>', H[H.find('id="%s"' % sid):fim])
        rn = ''
        if nums:
            cap, n, suf = nums[-1]
            usados = set(re.findall(r'<span class="rn"[^>]*>(%s\.\d+[a-z]?)</span>' % re.escape(cap), H))
            prox = '%s.%02d' % (cap, int(n) + 1)
            if prox in usados:
                for letra in 'abcdefghij':
                    prox = '%s.%s%s' % (cap, n, letra)
                    if prox not in usados:
                        break
            rn = '<span class="rn" title="Número da regra neste capítulo">%s</span>' % prox
        div = ('<div class="mn-r">' + rn + '<h4>' + _e(r['titulo']) + '</h4>' +
               ('<p><span class="xlb ok">Preferir</span>' + _e(r['preferir']) + '</p>' if r.get('preferir') else '') +
               ('<p><span class="xlb no">Evitar</span>' + _e(r['evitar']) + '</p>' if r.get('evitar') else '') + '</div>')
        H = H[:fim] + div + H[fim:]
        rel['regras novas'] += 1

    # 2. termos (preferências sem título)
    tem = _celulas(H, 'mn-vocabulario-0', 'tok') | _celulas(H, 'mn-grafias-0', 'tok')
    evi = _celulas(H, 'mn-vocabulario-0', 'tno') | _celulas(H, 'mn-grafias-0', 'tno')
    partes = lambda t: [_nz(x) for x in re.split(r'\s/\s|·', t or '') if _nz(x)]
    for r in reg:
        if r.get('tipo') == 'preferencia' and not r.get('titulo') and r.get('preferir'):
            if _nz(r['preferir']) in tem or all(x in tem for x in partes(r['preferir'])) or (r.get('evitar') and all(x in evi for x in partes(r['evitar']))):
                continue
            linha = '<tr><td class="tok">%s</td><td class="tno">%s</td><td>%s</td></tr>' % (_e(r['preferir']), _e(r.get('evitar')), _e(r.get('observacao')))
            H, ok = _linha_tabela(H, 'mn-vocabulario-0', linha, 'Termos')
            if ok:
                tem.add(_nz(r['preferir']))
                rel['termos novos'] += 1

    # 3. conectivos e verbos
    tem = _celulas(H, 'mn-vocabulario-1')
    for r in reg:
        if r.get('tipo') == 'conectivo' and r.get('expressao') and _nz(r['expressao']) not in tem:
            linha = '<tr><td><b>%s</b></td><td>%s</td></tr>' % (_e(r['expressao'].rstrip(' ,:')), _e(r.get('funcao')))
            H, ok = _linha_tabela(H, 'mn-vocabulario-1', linha, 'Conectivos')
            if ok:
                tem.add(_nz(r['expressao']))
                rel['conectivos novos'] += 1
    tem = _celulas(H, 'mn-vocabulario-2')
    for r in reg:
        if r.get('tipo') == 'verbo' and r.get('verbo') and _nz(r['verbo']) not in tem:
            linha = '<tr><td><b>%s</b></td><td>%s</td></tr>' % (_e(r['verbo']), _e(' · '.join(x for x in (r.get('construcao'), r.get('emprego')) if x)))
            H, ok = _linha_tabela(H, 'mn-vocabulario-2', linha, 'Verbos')
            if ok:
                tem.add(_nz(r['verbo']))
                rel['verbos novos'] += 1

    # 4. retrato das verificações automáticas
    m = re.search(r'(<script type="application/json" id="verificacoes-automaticas">)(.*?)(</script>)', H, re.S)
    if m:
        try:
            snap = json.loads(m.group(2))
        except ValueError:
            snap = {}
        snap['origem'] = 'apoio/diretrizes.json (%s)' % (diretrizes.get('atualizadoEm') or '')
        al = [r for r in reg if r.get('tipo') == 'alerta']
        co = [r for r in reg if r.get('tipo') == 'correcao']
        if snap.get('alertas') != al or snap.get('correcoes') != co:
            rel['verificações renovadas'] += 1
        snap['alertas'] = al
        snap['correcoes'] = co
        txt = json.dumps(snap, ensure_ascii=False, indent=1).replace('</', '<\\/')
        H = H[:m.start(2)] + txt + H[m.end(2):]
    return H, dict(rel)


if __name__ == '__main__':
    import sys
    from pathlib import Path
    raiz = Path(__file__).resolve().parents[3]
    src = Path(__file__).with_name('diretrizes_manual.html')
    H, rel = sincroniza(src.read_text(encoding='utf-8'), json.loads((raiz / 'apoio/diretrizes.json').read_text(encoding='utf-8')))
    print(rel or 'manual em dia com as diretrizes')
    if '-w' in sys.argv:
        src.write_text(H, encoding='utf-8')


# Diretrizes públicas › Roteiros de conferência da minuta, agrupados por finalidade.
_ROT_GRUPOS = (('mestre', 'Roteiro-mestre'), ('especie', 'Por espécie processual'), ('assunto', 'Por matéria'), ('transversal', 'Temas transversais'))


def roteiros(H, rot):
    import html as _h
    e = lambda x: _h.escape(str(x or ''), quote=True)
    blocos = rot.get('blocos') or []
    ordem = [(g, titulo, [b for b in blocos if b.get('g') == g]) for g, titulo in _ROT_GRUPOS]
    ordem = [(g, titulo, L) for g, titulo, L in ordem if L]
    if not ordem or 'id="mn-roteiros"' in H:
        return H
    grupos_html, grupos_ix, grupos_toc = [], [], []
    n = ness = 0
    bi = 0
    for gi, (g, titulo, L) in enumerate(ordem, 1):
        gid = 'roteiros-grupo-' + g
        grupos_ix.append('<a href="#mn-%s" data-mngo="%s"><b>10.%d</b>%s</a>' % (gid, gid, gi, e(titulo)))
        rotas_toc = []
        rotas_html = []
        for b in L:
            sid = 'roteiro-%d' % bi
            nome = 'Conferência integral' if g == 'mestre' else b.get('nome') or 'Roteiro'
            rotas_toc.append('<li><a href="#mn-%s" data-mngo="%s">%s</a></li>' % (sid, sid, e(nome)))
            corpo = ''
            por_pos = {}
            for it in b.get('itens') or []:
                por_pos.setdefault(it.get('pos') or '', []).append(it)
            for pos, itens in por_pos.items():
                corpo += '<h5 class="mn-h5">%s</h5>' % e(pos)
                for it in sorted(itens, key=lambda x: not x.get('e')):
                    n += 1
                    ness += 1 if it.get('e') else 0
                    corpo += ('<div class="mn-r rt-item"><span class="rn" title="Número da pergunta no roteiro">R.%02d</span><h4>%s%s</h4>' %
                              (n, e(it.get('q')), ' <span class="rt-ess">essencial</span>' if it.get('e') else '')
                              + ('<p><span class="xlb ok">Orientação</span>%s</p>' % e(it['o']) if it.get('o') else '')
                              + ('<p class="mn-obs rt-f"><b>Fórmula</b> %s</p>' % e(it['f']) if it.get('f') else '')
                              + ('<p class="mn-obs"><b>Fonte:</b> %s</p>' % e(it['fn']) if it.get('fn') else '')
                              + '</div>')
            nota = '<p class="mn-lead">%s</p>' % e(b['nota']) if b.get('nota') else ''
            rotas_html.append('<div class="mn-r rt-route" id="mn-%s"><h4>%s</h4>%s%s</div>' %
                              (sid, e(nome), nota, corpo))
            bi += 1
        grupos_html.append('<div class="mn-sec rt-group" id="mn-%s"><h3><span class="h3n">10.%d</span>%s</h3>%s</div>' %
                           (gid, gi, e(titulo), ''.join(rotas_html)))
        grupos_toc.append('<li><a href="#mn-%s" data-mngo="%s">%s</a><ol>%s</ol></li>' %
                          (gid, gid, e(titulo), ''.join(rotas_toc)))
    cap = ('<section class="mn-cap" id="mn-roteiros" data-aba="manual"><h2><span>10</span>Roteiros de conferência da minuta</h2>'
           '<div class="cap-meta"><span class="cap-st">%d grupos · %d roteiros · %d perguntas · %d essenciais</span>'
           '<nav class="cap-ix" aria-label="Grupos de roteiros">%s</nav></div>'
           '<p class="mn-lead">Roteiro-mestre, conferências por espécie processual, matéria e temas transversais. Cada pergunta identifica o ponto a verificar e, quando pertinente, traz orientação, fórmula de redação e fonte. Os roteiros incorporam as orientações jurídicas e processuais vigentes do gabinete.</p>%s</section>') % (
               len(ordem), bi, n, ness, ''.join(grupos_ix), ''.join(grupos_html))
    css = ('<style>.rt-ess{font:600 9.5px var(--sans,Inter,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:#805b18;border:1px solid #d9c49a;border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:2px}'
           '.rt-f{white-space:pre-wrap}.rt-route{margin:12px 0 18px;padding:10px 12px;border:1px solid var(--line);background:var(--paper)}'
           '.rt-route>h4{margin:0 0 6px}.rt-group{scroll-margin-top:18px}.rt-item{margin-left:10px}</style>')
    a = '<section class="mn-cap" id="mn-vocabulario"'
    if a not in H:
        return H
    H = H.replace(a, cap + a, 1)
    t = '<div class="lab tp" data-aba="manual">Anexos</div>'
    if t in H:
        H = H.replace(t, '<div class="lab tp" data-aba="manual">Roteiros de conferência</div><ol data-aba="manual"><li><a href="#mn-roteiros" data-mngo="roteiros">Roteiros da minuta</a><ol>%s</ol></li></ol>%s' %
                      (''.join(grupos_toc), t), 1)
    return H.replace('</head>', css + '</head>', 1) if '</head>' in H else css + H


# Diretrizes › 7 e 8. Regras de elaboração e questões jurídicas/processuais, seguidas das regras específicas de cada bloco
# (editorial_pecas.json › elementos), que saíram do canhoto do Minutário; lá ficam só em balão sobre a folha.
def orientacoes(H, ori, pecas):
    import html as _h
    e = lambda x: _h.escape(str(x or ''), quote=True)
    if 'id="mn-orientacoes"' in H or 'id="mn-questoes"' in H:
        return H
    partes = ori.get('partes') or {}
    itens = ori.get('itens') or []
    ordem = [p for p in partes if any(i.get('pid') == p for i in itens)]
    import re as _re
    _sig = _re.compile(r'^(CPC|CF|STJ|STF|CNJ|MPF|MS|ED|TRF|TNU|INSS|EC|ACP|I|II|III|IV|V|VI|VII|VIII|IX|X)$')
    def cap(x):
        ws = _re.split(r'(\s+)', x)
        out = []
        for i, w in enumerate(ws):
            c = _re.sub(r'[^A-Za-zÀ-ÿ]', '', w)
            if _sig.match(c) or (len(c) == 1 and i == len(ws) - 1):
                out.append(w)
                continue
            w = w.lower()
            out.append(w[:1].upper() + w[1:] if i == 0 else w)
        return ''.join(out)
    def montar(pid, chave, numero):
        selecionados = [(i, i.get(chave) or []) for i in itens if i.get('pid') == pid and i.get(chave)]
        if not selecionados:
            return '', '', 0
        sid = 'orientacoes-%s' % pid if chave == 'ed' else 'questoes-%s' % pid
        rotulo = partes[pid]
        corpo = ''
        n = 0
        for it, pares in selecionados:
            n += len(pares)
            corpo += '<div class="mn-r"><h4>%s</h4>' % e(it.get('rotulo'))
            if chave == 'ed':
                corpo += ''.join('<p><span class="xlb ok">%s</span>%s</p>' % (e(cap(t)), e(x)) for t, x in pares)
            else:
                corpo += ''.join('<p class="mn-obs"><b>%s.</b> %s</p>' % (e(cap(t)), e(x)) for t, x in pares)
            corpo += '</div>'
        sec = '<div class="mn-sec" id="%s"><h3><span class="h3n">%s</span>%s</h3>%s</div>' % (sid, numero, e(rotulo), corpo)
        link = '<a href="#%s" data-mngo="%s"><b>%s</b>%s</a>' % (sid, sid, numero, e(rotulo))
        toc = '<li><a href="#%s" data-mngo="%s">%s</a></li>' % (sid, sid, e(rotulo))
        return sec, link, n
    ed_secs, ed_ix, ed_toc, ed_count = [], [], [], 0
    ju_secs, ju_ix, ju_toc, ju_count = [], [], [], 0
    for pid in ordem:
        sec, link, n = montar(pid, 'ed', '7.%d' % (len(ed_secs)+1))
        if sec:
            ed_secs.append(sec); ed_ix.append(link); ed_toc.append('<li><a href="#orientacoes-%s" data-mngo="orientacoes-%s">%s</a></li>' % (pid, pid, e(partes[pid]))); ed_count += n
        sec, link, n = montar(pid, 'ju', '8.%d' % (len(ju_secs)+1))
        if sec:
            ju_secs.append(sec); ju_ix.append(link); ju_toc.append('<li><a href="#questoes-%s" data-mngo="questoes-%s">%s</a></li>' % (pid, pid, e(partes[pid]))); ju_count += n
    # Regras específicas de cada bloco da peça integram as regras de elaboração.
    corpo, nr = '', 0
    for p in pecas.get('pecas') or []:
        els = [x for x in p.get('elementos') or [] if x.get('r')]
        if not els:
            continue
        corpo += '<h5 class="mn-h5">%s</h5>' % e(p.get('t') or p.get('id'))
        for x in els:
            nr += len(x['r'])
            corpo += '<div class="mn-r"><h4>%s</h4><ul class="mn-ul">%s</ul></div>' % (e(x.get('n')), ''.join('<li>%s</li>' % e(r) for r in x['r']))
    if corpo:
        sid = 'orientacoes-blocos'
        ed_secs.append('<div class="mn-sec" id="%s"><h3><span class="h3n">7.%d</span>Regras dos blocos, por peça</h3>%s</div>' % (sid, len(ed_secs)+1, corpo))
        ed_ix.append('<a href="#%s" data-mngo="%s"><b>7.%d</b>Regras dos blocos, por peça</a>' % (sid, sid, len(ed_secs)))
        ed_toc.append('<li><a href="#%s" data-mngo="%s">Regras dos blocos, por peça</a></li>' % (sid, sid))
    sec_ed = ('<section class="mn-cap" id="mn-orientacoes" data-aba="manual"><h2><span>7</span>Regras de elaboração por parte e bloco</h2>'
              '<div class="cap-meta"><span class="cap-st">%d seções · %d regras de redação · %d regras de bloco</span><nav class="cap-ix" aria-label="Regras de elaboração">%s</nav></div>'
              '<p class="mn-lead">Padrões de elaboração e composição de cada parte da minuta, além das regras específicas dos blocos. Estas são orientações de estrutura e redação, distintas das questões jurídicas e processuais.</p>%s</section>') % (len(ed_secs), ed_count, nr, ''.join(ed_ix), ''.join(ed_secs))
    sec_ju = ('<section class="mn-cap" id="mn-questoes" data-aba="manual"><h2><span>8</span>Questões jurídicas e processuais</h2>'
              '<div class="cap-meta"><span class="cap-st">%d seções · %d orientações</span><nav class="cap-ix" aria-label="Questões jurídicas e processuais">%s</nav></div>'
              '<p class="mn-lead">Orientações de enquadramento jurídico e processual fixadas para a elaboração dos votos. Não são regras meramente formais de redação; devem ser aplicadas conforme a matéria, os fatos e o direito vigente.</p>%s</section>') % (len(ju_secs), ju_count, ''.join(ju_ix), ''.join(ju_secs))
    a = '<section class="mn-cap" id="mn-prev"'
    if a not in H:
        return H
    H = H.replace(a, sec_ed + sec_ju + a, 1)
    t = '<li><a href="#mn-normas" data-mngo="normas">6. Normas, referências e remissões</a></li>'
    if t in H:
        nav = ('<li><a href="#mn-orientacoes" data-mngo="orientacoes">7. Regras de elaboração por parte e bloco</a><ol>%s</ol></li>'
               '<li><a href="#mn-questoes" data-mngo="questoes">8. Questões jurídicas e processuais</a><ol>%s</ol></li>') % (''.join(ed_toc), ''.join(ju_toc))
        H = H.replace(t, t + nav, 1)
    return H


# Diretrizes por peça (pedido do dutra, 01/12/2026): tudo o que vale para uma peça fica no capítulo dela.
# Só muda ordem e agrupamento: nenhum texto sai, e os ids antigos continuam no documento (âncoras).
# 1 Acórdão, 2 Decisão monocrática e 3 Despacho recebem as regras por parte (antigo 7), as questões jurídicas e
# processuais (antigo 8), as regras dos blocos e os roteiros da espécie (antigo 10.2); 7 Matérias reúne as
# orientações previdenciárias (antigo 9), os roteiros por matéria e os temas transversais; 8 Conferência da minuta
# fica com o roteiro-mestre.
def _bloco(H, ident, tag=None):
    """(início, fim) do elemento com id=ident, contando o aninhamento da própria tag."""
    import re as _re
    m = _re.search(r'<(div|section|span)\b[^>]*\bid="%s"' % _re.escape(ident), H)
    if not m:
        return None
    t = m.group(1)
    rx = _re.compile(r'<(/?)%s\b[^>]*>' % t)
    d = 0
    for x in rx.finditer(H, m.start()):
        d += -1 if x.group(1) else 1
        if d == 0:
            return m.start(), x.end()
    return None


def _tira(H, ident):
    b = _bloco(H, ident)
    if not b:
        return H, ''
    return H[:b[0]] + H[b[1]:], H[b[0]:b[1]]


def _miolo(div):
    """Conteúdo de um .mn-sec sem o h3."""
    import re as _re
    div = _re.sub(r'^<div\b[^>]*>', '', div, 1)
    div = div[:div.rfind('</div>')]
    return _re.sub(r'^\s*<h3>.*?</h3>', '', div, 1, flags=_re.S)


def por_peca(H):
    import re as _re
    if 'id="mn-materias"' in H or 'id="mn-estrutura"' not in H:
        return H
    PARTES = {'estrutura': ('relatorio', 'voto', 'ementa', 'acordao'), 'monocratica': ('monocratica',), 'despacho': ('despacho',)}
    ROT = {'Apelação cível': 'estrutura', 'Agravo de instrumento': 'estrutura', 'Agravo interno': 'estrutura',
           'Embargos de declaração': 'estrutura', 'Remessa necessária': 'estrutura',
           'Cumprimento contra a Fazenda': 'estrutura', 'Decisão monocrática': 'monocratica'}
    nomes = {}
    for k, v in (('relatorio', 'Relatório'), ('voto', 'Voto'), ('ementa', 'Ementa'), ('acordao', 'Proclamação'),
                 ('monocratica', 'Decisão monocrática'), ('despacho', 'Despacho')):
        nomes[k] = v
    # 1. tira os blocos das seções antigas
    ori, que = {}, {}
    for p in nomes:
        H, ori[p] = _tira(H, 'orientacoes-' + p)
        H, que[p] = _tira(H, 'questoes-' + p)
    H, blocos = _tira(H, 'orientacoes-blocos')
    grupos = {}
    for g in ('mestre', 'especie', 'assunto', 'transversal'):
        H, grupos[g] = _tira(H, 'mn-roteiros-grupo-' + g)
    H, prev = _tira(H, 'mn-prev')
    leads = {}
    for s in ('mn-orientacoes', 'mn-questoes', 'mn-roteiros'):
        H, x = _tira(H, s)
        m = _re.search(r'<p class="mn-lead">.*?</p>', x, _re.S)
        leads[s] = m.group(0) if m else ''
        m = _re.search(r'<span class="cap-st">([^<]*)</span>', x)
        leads[s + '-st'] = m.group(1) if m else ''
    m = _re.search(r'<p class="mn-lead">.*?</p>', prev, _re.S) if prev else None
    leads['mn-prev'] = m.group(0) if m else ''
    # 2. regras dos blocos, separadas por peça pelo título h5
    bl = {'estrutura': '', 'monocratica': '', 'despacho': ''}
    if blocos:
        for h5, corpo in _re.findall(r'(<h5 class="mn-h5">.*?</h5>)(.*?)(?=<h5 class="mn-h5">|\Z)', _miolo(blocos), _re.S):
            t = _re.sub('<[^>]+>', '', h5)
            dest = 'monocratica' if t.startswith('Decisão monocrática') else 'despacho' if t.startswith('Despacho') else 'estrutura'
            bl[dest] += h5 + corpo
    # 3. roteiros por espécie, cada um na sua peça
    rot = {'estrutura': '', 'monocratica': ''}
    if grupos['especie']:
        g = grupos['especie']
        for rid in _re.findall(r'<div class="mn-r rt-route" id="(mn-roteiro-\d+)">', g):
            b = _bloco(g, rid)
            r = g[b[0]:b[1]]
            nome = _re.sub('<[^>]+>', '', _re.search(r'<h4>(.*?)</h4>', r).group(1))
            rot[ROT.get(nome, 'estrutura')] += r
    # 4. acrescenta ao capítulo de cada peça
    def junta(cap, n0):
        b = _bloco(H, 'mn-' + cap)
        if not b:
            return H
        sec = H[b[0]:b[1]]
        novos, ix = [], []
        def add(sid, titulo, corpo, ancoras=''):
            num = '%s.%d' % (n0, len(_re.findall(r'<div class="mn-sec"', sec)) + len(novos) + 1)
            novos.append('<div class="mn-sec" id="mn-%s"><h3><span class="h3n">%s</span>%s</h3>%s%s</div>' % (sid, num, titulo, ancoras, corpo))
            ix.append('<a href="#mn-%s" data-mngo="%s"><b>%s</b>%s</a>' % (sid, sid, num, titulo))
        ps = PARTES[cap]
        c = ''.join(('' if len(ps) == 1 else '<h5 class="mn-h5" id="mn-orientacoes-%s">%s</h5>' % (p, nomes[p])) + '<span id="orientacoes-%s"></span>' % p + _miolo(ori[p]) for p in ps if ori[p])
        if c:
            add(cap + '-regras', 'Regras de elaboração por parte', leads['mn-orientacoes'] + c, '<span id="mn-orientacoes"></span>' if cap == 'estrutura' else '')
        c = ''.join(('' if len(ps) == 1 else '<h5 class="mn-h5" id="mn-questoes-%s">%s</h5>' % (p, nomes[p])) + '<span id="questoes-%s"></span>' % p + _miolo(que[p]) for p in ps if que[p])
        if c:
            add(cap + '-questoes', 'Questões jurídicas e processuais', leads['mn-questoes'] + c, '<span id="mn-questoes"></span>' if cap == 'estrutura' else '')
        if bl.get(cap):
            add(cap + '-blocos', 'Regras dos blocos', bl[cap], '<span id="orientacoes-blocos"></span>' if cap == 'estrutura' else '')
        if rot.get(cap):
            extra = ''
            if cap == 'monocratica':
                extra = '<p class="mn-obs">Ver também o roteiro do agravo de instrumento, em <a href="#mn-estrutura-roteiros" data-mngo="estrutura-roteiros">1. Acórdão › Roteiros por espécie</a>.</p>'
            add(cap + '-roteiros', 'Roteiros por espécie' if cap == 'estrutura' else 'Roteiro de conferência', extra + rot[cap],
                '<span id="mn-roteiros-grupo-especie"></span>' if cap == 'estrutura' else '')
        if not novos:
            return H
        sec2 = sec[:sec.rfind('</section>')] + ''.join(novos) + '</section>'
        sec2 = sec2.replace('</nav></div>', ''.join(ix) + '</nav></div>', 1)
        tot = len(_re.findall(r'<div class="mn-sec"', sec2))
        sec2 = _re.sub(r'(<span class="cap-st">)\d+ seç(ões|ão)', lambda m: '%s%d seções' % (m.group(1), tot), sec2, 1)
        return H[:b[0]] + sec2 + H[b[1]:]
    H = junta('estrutura', '1')
    H = junta('monocratica', '2')
    H = junta('despacho', '3')
    # 5. 7 Matérias e 8 Conferência da minuta, depois de 6 Normas
    subs, ix = [], []
    def sub(sid, titulo, corpo, ancoras=''):
        num = '7.%d' % (len(subs) + 1)
        subs.append('<div class="mn-sec" id="mn-%s"><h3><span class="h3n">%s</span>%s</h3>%s%s</div>' % (sid, num, titulo, ancoras, corpo))
        ix.append('<a href="#mn-%s" data-mngo="%s"><b>%s</b>%s</a>' % (sid, sid, num, titulo))
    if prev:
        k = 0
        while True:
            b = _bloco(prev, 'mn-prev-%d' % k)
            if not b:
                break
            div = prev[b[0]:b[1]]
            t = _re.sub('<[^>]+>', '', _re.search(r'<h3>.*?</h3>', div, _re.S).group(0))
            t = _re.sub(r'^\s*\d+(\.\d+)?\s*', '', t).strip()
            sub('prev-%d' % k, 'Previdenciário · ' + t, (leads['mn-prev'] if k == 0 else '') + _miolo(div), '<span id="mn-prev"></span>' if k == 0 else '')
            k += 1
    for g, titulo in (('assunto', 'Roteiros por matéria'), ('transversal', 'Temas transversais')):
        if grupos[g]:
            sub('materias-' + g, titulo, _miolo(grupos[g]), '<span id="mn-roteiros-grupo-%s"></span>' % g)
    mat = ('<section class="mn-cap" id="mn-materias" data-aba="manual"><h2><span>7</span>Matérias</h2>'
           '<div class="cap-meta"><span class="cap-st">%d seções</span><nav class="cap-ix" aria-label="Seções do capítulo">%s</nav></div>'
           '<p class="mn-lead">Orientações e roteiros de conferência que dependem da matéria do processo, e temas que atravessam as matérias.</p>%s</section>') % (len(subs), ''.join(ix), ''.join(subs))
    conf = ''
    if grupos['mestre']:
        conf = ('<section class="mn-cap" id="mn-conferencia" data-aba="manual"><h2><span>8</span>Conferência da minuta</h2>'
                '<div class="cap-meta"><span class="cap-st">Catálogo de roteiros: ' + leads['mn-roteiros-st'] + '</span></div>'
                '<p class="mn-lead">Roteiro-mestre para a conferência integral de qualquer minuta; os roteiros da espécie estão no capítulo de cada peça e os da matéria, no capítulo 7.</p>'
                '%s<span id="mn-roteiros"></span><div class="mn-sec" id="mn-roteiros-grupo-mestre"><h3><span class="h3n">8.1</span>Roteiro-mestre</h3>%s</div></section>') % (leads['mn-roteiros'], _miolo(grupos['mestre']))
    b = _bloco(H, 'mn-normas')
    if b:
        H = H[:b[1]] + mat + conf + H[b[1]:]
    # 6. sumário: refeito a partir dos capítulos
    def itens(cap):
        b = _bloco(H, 'mn-' + cap)
        if not b:
            return ''
        sec = H[b[0]:b[1]]
        out = ''
        for sid, num, t in _re.findall(r'<div class="mn-sec" id="mn-([^"]+)"><h3><span class="h3n">([^<]*)</span>(.*?)</h3>', sec):
            out += '<li><a href="#mn-%s" data-mngo="%s">%s</a></li>' % (sid, sid, _re.sub('<[^>]+>', '', t))
        return '<ol>%s</ol>' % out if out else ''
    def li(cap, rot):
        return '<li><a href="#mn-%s" data-mngo="%s">%s</a>%s</li>' % (cap, cap, rot, itens(cap))
    toc = ('<div class="lab tp" data-aba="manual">Parte I · Peças</div><ol data-aba="manual">%s%s%s</ol>'
           '<div class="lab tp" data-aba="manual">Parte II · Redação</div><ol data-aba="manual">%s%s%s</ol>'
           '<div class="lab tp" data-aba="manual">Parte III · Matérias e conferência</div><ol data-aba="manual">%s%s</ol>') % (
        li('estrutura', '1. Acórdão'), li('monocratica', '2. Decisão monocrática'), li('despacho', '3. Despacho'),
        li('frase', '4. Construção textual'), li('citacao', '5. Citação de precedentes'), li('normas', '6. Normas, referências e remissões'),
        li('materias', '7. Matérias'), li('conferencia', '8. Conferência da minuta'))
    i = H.find('<div class="lab tp" data-aba="manual">Parte I</div>')
    j = H.find('<div class="lab tp" data-aba="manual">Anexos</div>')
    if i >= 0 and j > i:
        H = H[:i] + toc + H[j:]
    return H


def painel_pecas(H):
    """Painel das peças no alto da Parte I: um cartão por peça (molde, aprofundamento e atalhos), montado do próprio manual."""
    import re as _re
    if 'id="mn-pecas"' in H or 'id="mn-estrutura"' not in H:
        return H
    caps = [('estrutura', 'Colegiado: ementa, relatório, voto e proclamação'), ('monocratica', 'Relator decide sozinho (art. 932 do CPC)'),
            ('despacho', 'Impulso do processo, sem dispositivo')]
    ini = [_re.search(r'<section class="mn-cap" id="mn-%s"' % c, H) for c, _ in caps]
    if not all(ini):
        return H
    fundo = ('regras', 'questoes', 'blocos', 'roteiros')
    cards = []
    for (cap, sub), m in zip(caps, ini):
        fim = H.find('<section class="mn-cap"', m.end())
        S = H[m.start():fim if fim > 0 else len(H)]
        num, tit = _re.search(r'<h2><span>([^<]+)</span>(.*?)</h2>', S).groups()
        lead = _re.search(r'<p class="mn-lead">(.*?)</p>', S)
        secs = _re.findall(r'<a href="#mn-([^"]+)" data-mngo="[^"]+"><b>([^<]+)</b>([^<]+)</a>', S)
        def conta(ident):
            i = S.find('id="mn-%s"' % ident)
            if i < 0:
                return 0
            j = S.find('<div class="mn-sec" id="mn-', i + 10)
            return S[i:j if j > 0 else len(S)].count('class="mn-r')
        molde = [(i, n, t) for i, n, t in secs if i.split('-')[-1] not in fundo]
        apro = [(i, n, t) for i, n, t in secs if i.split('-')[-1] in fundo]
        seq = ''.join('<a href="#mn-%s" data-mngo="%s">%s</a>' % (i, i, t.strip()) for i, n, t in molde)
        ap = ''.join('<li><a href="#mn-%s" data-mngo="%s"><b>%s</b>%s</a><span class="pc-n">%s</span></li>' %
                     (i, i, n, t.strip(), (lambda k: '%d regra%s' % (k, 's' if k != 1 else '') if k else '')(conta(i))) for i, n, t in apro)
        tot = S.count('class="mn-r')
        cards.append(
            '<article class="pc-card" data-pccap="%s">' % cap +
            '<header><span class="pc-num">%s</span><div><h3><a href="#mn-%s" data-mngo="%s">%s</a></h3><p class="pc-sub">%s</p></div>'
            '<span class="pc-nov" data-pcnov="%s" hidden></span></header>' % (num, cap, cap, tit, sub, cap) +
            ('<p class="pc-lead">%s</p>' % lead.group(1) if lead else '') +
            '<div class="pc-k">Molde</div><nav class="pc-seq" aria-label="Molde da peça">%s</nav>' % seq +
            ('<div class="pc-k">Aprofundar</div><ul class="pc-ap">%s</ul>' % ap if ap else '') +
            '<footer><a class="pc-abrir" href="#mn-%s" data-mngo="%s">Abrir capítulo</a><span class="pc-tot">%d regras</span></footer></article>' % (cap, cap, tot))
    css = ('<style id="pc-css">.mn-pecas{margin:0 0 28px}.mn-pecas>.mn-parte{margin-bottom:6px}.mn-pecas>p.pc-intro{margin:0 0 12px;color:var(--mut);font-size:13px}'
           '.pc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}'
           '.pc-card{display:flex;flex-direction:column;gap:7px;border:1px solid var(--line2);border-top:3px solid var(--gold);border-radius:8px;background:var(--paper);padding:12px 14px}'
           '.pc-card header{display:flex;align-items:flex-start;gap:10px}.pc-card header>div{flex:1;min-width:0}'
           '.pc-num{flex:none;font:800 12px var(--sans);color:var(--gold);border:1.5px solid var(--gold);border-radius:8px;min-width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center}'
           '.pc-card h3{margin:0;font:700 16px/1.25 var(--serif)}.pc-card h3 a{color:var(--ink);text-decoration:none}.pc-card h3 a:hover{color:var(--acc)}'
           '.pc-sub{margin:2px 0 0;font:italic 12px var(--serif);color:var(--mut)}'
           '.pc-nov{flex:none;background:#a57829;color:#fff;border-radius:9px;padding:1px 7px;font:700 10px var(--sans);white-space:nowrap}'
           '.pc-lead{margin:0;font-size:13px;line-height:1.45;color:var(--ink2)}'
           '.pc-k{font:800 9.5px var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--gold);margin-top:2px}'
           '.pc-seq{display:flex;flex-wrap:wrap;gap:4px 6px;font-size:12.5px}.pc-seq a{color:var(--acc);text-decoration:none;white-space:nowrap}.pc-seq a:hover{text-decoration:underline}'
           '.pc-seq a:not(:last-child):after{content:"›";color:var(--mut);margin-left:6px}'
           '.pc-ap{list-style:none;margin:0;padding:0;display:grid;gap:3px;font-size:12.5px}.pc-ap li{display:flex;gap:6px;align-items:baseline}'
           '.pc-ap a{flex:1;color:var(--ink2);text-decoration:none}.pc-ap a:hover{color:var(--acc)}.pc-ap b{font:800 10px var(--sans);color:var(--acc);margin-right:6px}'
           '.pc-n{font-size:11px;color:var(--mut);white-space:nowrap}'
           '.pc-card footer{margin-top:auto;padding-top:8px;border-top:1px solid var(--line);display:flex;align-items:center;gap:8px}'
           '.pc-abrir{background:var(--acc);color:var(--paper)!important;text-decoration:none;border-radius:6px;padding:5px 10px;font:600 12px var(--sans)}'
           '.pc-tot{margin-left:auto;font-size:11px;color:var(--mut)}@media print{.mn-pecas{display:none}}</style>')
    painel = ('<section class="mn-pecas" id="mn-pecas" data-aba="manual">' + css +
              '<p class="mn-parte">Parte I · Peças · visão geral</p><p class="pc-intro">Escolha a peça: o molde mostra a ordem das partes e o aprofundamento leva às regras, questões e roteiros do capítulo. A conferência final de qualquer peça fica no <a href="#mn-conferencia" data-mngo="conferencia">capítulo 4</a>, que fecha esta parte.</p>'
              '<div class="pc-grid">' + ''.join(cards) + '</div></section>')
    k = ini[0].start()
    return H[:k] + painel + H[k:]


def tipos_subtopico(H):
    """Distingue no sumário, nos índices dos capítulos e no painel das peças o molde (partes da peça) do aprofundamento
    (regras, questões, blocos e roteiros), com uma marca por tipo."""
    import re as _re
    if 'id="tp-css"' in H:
        return H
    H = _re.sub(r'data-mngo="([a-z0-9-]+-(regras|questoes|blocos|roteiros))"', r'data-mngo="\1" data-tp="\2"', H)
    H = _re.sub(r'<li>(<a href="#mn-[a-z0-9-]+" data-mngo="[a-z0-9-]+" data-tp=)', r'<li class="ap">\1', H)
    css = ('<style id="tp-css">'
           '.mn-toc li.ap a{font-size:12.5px;display:flex;gap:6px;align-items:baseline}'
           '.mn-toc li:not(.ap)+li.ap{margin-top:5px;padding-top:5px;border-top:1px dashed var(--line2)}'
           '.mn-toc a[data-tp]::before,.pc-ap a[data-tp]::before{flex:none;font:800 9px/15px var(--sans);letter-spacing:.04em;border-radius:4px;padding:0 4px;color:#fff;align-self:center}'
           '[data-tp="regras"]{--tp:#1f5a55}[data-tp="questoes"]{--tp:#6b4ea0}[data-tp="blocos"]{--tp:#2c6a9a}[data-tp="roteiros"]{--tp:#8c6d38}'
           '.mn-toc a[data-tp]::before,.pc-ap a[data-tp]::before{background:var(--tp)}'
           'a[data-tp="regras"]::before{content:"REGRAS"}a[data-tp="questoes"]::before{content:"QUESTÕES"}a[data-tp="blocos"]::before{content:"BLOCOS"}a[data-tp="roteiros"]::before{content:"ROTEIRO"}'
           '.cap-ix a[data-tp]::before{content:none}.cap-ix a[data-tp]{border-style:dashed;border-color:var(--tp)}.cap-ix a[data-tp] b{background:var(--tp);color:#fff}'
           '.pc-ap a[data-tp]{display:flex;gap:6px;align-items:baseline}.pc-ap a[data-tp] b{display:none}'
           'html[data-theme=dark] [data-tp="regras"]{--tp:#4f9c95}html[data-theme=dark] [data-tp="questoes"]{--tp:#9a80cc}html[data-theme=dark] [data-tp="blocos"]{--tp:#5c97c4}html[data-theme=dark] [data-tp="roteiros"]{--tp:#b8954f}'
           '.mn-legtp{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 10px;font-size:11px;color:var(--mut);align-items:center}'
           '.mn-legtp span[data-tp]{font:800 9px/15px var(--sans);letter-spacing:.04em;border-radius:4px;padding:0 5px;color:#fff;background:var(--tp);text-transform:uppercase}.mn-legtp em{font-style:normal;width:100%}'
           '</style>')
    leg = ('<div class="mn-legtp" aria-label="Tipos de subtópico"><em>Sem marca, as partes do molde; com marca, o aprofundamento:</em>'
           '<span data-tp="regras">Regras</span><span data-tp="questoes">Questões</span>'
           '<span data-tp="blocos">Blocos</span><span data-tp="roteiros">Roteiros</span></div>')
    H = H.replace('<div class="lab" style="margin-top:0">Sumário</div>', css + '<div class="lab" style="margin-top:0">Sumário</div>', 1)  # sem legenda: as etiquetas falam por si
    return H


def regras_no_topo(H):
    """Regras de elaboração por parte no alto da seção da parte a que se referem (Relatório, Voto, Ementa, Proclamação;
    Estrutura e Dispositivo da monocrática e do despacho). A seção "Regras de elaboração por parte" sai; os ids antigos
    ficam como âncoras e as seções seguintes do capítulo são renumeradas."""
    import re as _re
    ALVO = {'estrutura': {'relatorio': 'estrutura-0', 'voto': 'estrutura-1', 'ementa': 'estrutura-2', 'acordao': 'estrutura-3'},
            'monocratica': {'Relato': 'monocratica-0', 'Marco decisório e fundamentação': 'monocratica-0',
                            'Dispositivo': 'monocratica-1', 'Fecho': 'monocratica-1'},
            'despacho': {'Despacho': 'despacho-0'}}
    for cap, mapa in ALVO.items():
        ini = H.find('<div class="mn-sec" id="mn-%s-regras">' % cap)
        if ini < 0:
            continue
        r = _bloco(H, 'mn-%s-regras' % cap)
        if not r or r[0] != ini:
            continue
        sec = H[r[0]:r[1]]
        num = _re.search(r'<span class="h3n">([\d.]+)</span>', sec).group(1)
        miolo = sec[sec.find('</h3>') + 5:sec.rfind('</div>')]
        ancoras = ''.join(_re.findall(r'<span id="[^"]+"></span>', miolo.split('<h5')[0].split('<div class="mn-r')[0]))
        miolo = _re.sub(r'<p class="mn-lead">.*?</p>', '', miolo, count=1)
        grupos = {}
        if cap == 'estrutura':
            for m in _re.finditer(r'<h5 class="mn-h5" id="mn-orientacoes-([a-z]+)">.*?</h5>(.*?)(?=<h5 class="mn-h5"|$)', miolo, _re.S):
                k = m.group(1)
                corpo = m.group(2)
                grupos.setdefault(mapa.get(k, 'estrutura-0'), []).append('<span id="mn-orientacoes-%s"></span>' % k + corpo)
        else:
            resto = miolo
            for m in _re.finditer(r'<div class="mn-r"><h4>(.*?)</h4>', miolo):
                b = _bloco_div(miolo, m.start())
                grupos.setdefault(mapa.get(m.group(1), list(mapa.values())[0]), []).append(b)
                resto = resto.replace(b, '', 1)
            ancoras += ''.join(_re.findall(r'<span id="[^"]+"></span>', resto))
        H = H[:ini] + H[ini + len(sec):]
        primeiro = True
        for alvo, partes in grupos.items():
            m = _re.search(r'<div class="mn-sec" id="mn-%s"><h3>.*?</h3>' % _re.escape(alvo), H)
            if not m:
                continue
            caixa = ('<div class="mn-ep">' + ('<span id="mn-%s-regras"></span>' % cap + ancoras if primeiro else '') +
                     '<p class="mn-ep-k"><span data-tp="regras">Regras</span>de elaboração desta parte</p>' + ''.join(partes) + '</div>')
            primeiro = False
            H = H[:m.end()] + caixa + H[m.end():]
        # sumário, índice do capítulo e renumeração das seções seguintes
        H = _re.sub(r'<li><a href="#mn-%s-regras" data-mngo="%s-regras">[^<]*</a></li>' % (cap, cap), '', H)
        H = _re.sub(r'<a href="#mn-%s-regras" data-mngo="%s-regras"><b>[^<]*</b>[^<]*</a>' % (cap, cap), '', H)
        a = H.find('<section class="mn-cap" id="mn-%s"' % cap)
        z = H.find('<section class="mn-cap"', a + 10)
        z = z if z > 0 else len(H)
        pre, n0 = num.rsplit('.', 1)
        n0 = int(n0)
        def menos(mm):
            p, n = mm.group(2).rsplit('.', 1)
            return mm.group(1) + (p + '.' + str(int(n) - 1) if p == pre and int(n) > n0 else mm.group(2)) + mm.group(3)
        S = _re.sub(r'(<span class="h3n">)([\d.]+)(</span>)', menos, H[a:z])
        S = _re.sub(r'(<b>)(\d+\.\d+)(</b>)', menos, S)
        S = _re.sub(r'(<span class="cap-st">)(\d+)( seç)', lambda mm: mm.group(1) + str(int(mm.group(2)) - 1) + mm.group(3), S, count=1)
        H = H[:a] + S + H[z:]
    if 'id="ep-css"' not in H and 'class="mn-ep"' in H:
        css = ('<style id="ep-css">.mn-ep{margin:6px 0 18px;padding:2px 0 2px 14px;border-left:3px solid #1f5a55}'
               '.mn-ep-k{display:flex;gap:6px;align-items:center;margin:0 0 6px;font:700 10.5px var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--mut)}'
               '.mn-ep-k span{font:800 9px/15px var(--sans);letter-spacing:.04em;border-radius:4px;padding:0 5px;color:#fff;background:#1f5a55}'
               'html[data-theme=dark] .mn-ep{border-left-color:#4f9c95}html[data-theme=dark] .mn-ep-k span{background:#4f9c95}</style>')
        H = H.replace('<div class="mn-ep">', css + '<div class="mn-ep">', 1)
    return H


def _bloco_div(T, i):
    """Bloco <div ...>…</div> equilibrado que começa em T[i]."""
    import re as _re
    n = 0
    for m in _re.finditer(r'<div\b|</div>', T[i:]):
        n += 1 if m.group(0) != '</div>' else -1
        if n == 0:
            return T[i:i + m.end()]
    return T[i:]


def conferencia_na_parte1(H):
    """Conferência da minuta (Roteiro-mestre) passa a fechar a Parte I · Peças como capítulo 4, logo depois do Despacho;
    Redação vira 5 a 7 e Matérias, 8 (Parte III só de matérias). Ids mantidos."""
    import re as _re
    if 'id="mn-conferencia"' not in H or '<span>4</span>Conferência' in H:
        return H
    r = _bloco(H, 'mn-conferencia')
    if not r:
        return H
    conf = H[r[0]:r[1]]
    H = H[:r[0]] + H[r[1]:]
    k = H.find('<section class="mn-cap" id="mn-frase"')
    if k < 0:
        return H[:r[0]] + conf + H[r[0]:]
    H = H[:k] + conf + H[k:]
    NOVO = {'conferencia': ('8', '4'), 'frase': ('4', '5'), 'citacao': ('5', '6'), 'normas': ('6', '7'), 'materias': ('7', '8')}
    for cap, (a, b) in NOVO.items():
        i = H.find('<section class="mn-cap" id="mn-%s"' % cap)
        if i < 0:
            continue
        j = H.find('</section>', i)
        z = H.find('<section class="mn-cap"', i + 10)
        z = z if z > 0 else len(H)
        S = H[i:z]
        S = S.replace('<h2><span>%s</span>' % a, '<h2><span>@%s</span>' % b, 1)
        S = _re.sub(r'(<span class="h3n">|<b>)%s\.(\d+)(</span>|</b>)' % a, lambda m: m.group(1) + '@' + b + '.' + m.group(2) + m.group(3), S)
        H = H[:i] + S + H[z:]
        H = H.replace('data-mngo="%s">%s. ' % (cap, a), 'data-mngo="%s">@%s. ' % (cap, b), 1)
    H = H.replace('<span>@', '<span>').replace('class="h3n">@', 'class="h3n">').replace('<b>@', '<b>').replace('">@', '">')
    # sumário: o item da conferência vai para o fim da Parte I
    m = _re.search(r'<li><a href="#mn-conferencia" data-mngo="conferencia">', H)
    if m:
        d, p = 0, m.start()
        for x in _re.finditer(r'<(/?)li\b[^>]*>', H[m.start():]):
            d += -1 if x.group(1) else 1
            if d == 0:
                p = m.start() + x.end()
                break
        li = H[m.start():p]
        H = H[:m.start()] + H[p:]
        alvo = '</ol><div class="lab tp" data-aba="manual">Parte II'
        q = H.find(alvo)
        if q > 0:
            H = H[:q] + li + H[q:]
    H = H.replace('Parte III · Matérias e conferência', 'Parte III · Matérias')
    H = H.replace('os da matéria, no capítulo 7.', 'os da matéria, no capítulo 8.')
    return H
