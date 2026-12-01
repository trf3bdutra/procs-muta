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
