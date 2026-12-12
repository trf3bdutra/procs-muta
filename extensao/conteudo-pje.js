/* Muta · leitura do processo e do editor no PJe 2º grau (TRF-3)
   Roda nos quadros de pje2g.trf3.jus.br e de frontend-pje.app.trf3.jus.br (o painel de tarefas do PJe é
   carregado num quadro desse segundo endereço, e a tarefa aberta, com o editor, num quadro de pje2g dentro dele).
   Só lê o que está na tela: o número CNJ do processo aberto e, a pedido do painel, o texto do editor da minuta.
   Não clica, não grava e não envia nada ao tribunal; o número e o texto vão só ao painel da extensão.

   Critério do número, do mais forte para o mais fraco:
     3 · título da página com um único número (autos digitais);
     2 · cabeçalho da tarefa aberta ("ApCiv 5001289-76.2023.4.03.6006 - [Sessão] Aguardando a sessão")
         ou cabeçalho conhecido dos autos com um único número;
     1 · único número CNJ visível no quadro.
   Em listas de tarefas (vários números e nenhum cabeçalho), vale o processo escolhido na lista (clique no cartão ou
   na caixa de seleção); sem escolha, não informa nada.
   Informa também o contexto da tela (autos digitais, tarefa com editor) e o nome da tarefa (“[Sessão] Aguardando a sessão”,
   que indica o tipo de pronunciamento e os embargos de declaração) para o painel trocar de aba sozinho, e, a pedido:
   - a cronologia dos autos digitais (painel esquerdo: documentos com ID, tipo, descrição, data e hora), com o número
     interno do processo para baixar os documentos; com {tudo: true}, rola o painel esquerdo até carregar a cronologia inteira;
   - o conteúdo de um documento dos autos ({tipo: 'muta-doc', idp, id}): o mesmo download que o PJe oferece no botão do
     documento (GET, com a sessão de quem está logado); HTML vira texto, PDF segue para o painel extrair o texto. Só leitura. */
(function () {
  'use strict';
  var VERSAO = '0.20';
  if (window.__mutaPje === VERSAO) return;
  window.__mutaPje = VERSAO;
  /* 0.20 (26/11/2026) · nada fora do painel lateral, por padrão: travamento na tela dos autos digitais.
     Sem a escolha do usuário, o leitor não desenha nada nas páginas do PJe (selos, etiquetas redesenhadas, sinalizações
     ao lado do número, botões HERO/Etiquetas/Ocultar a lista, quadro do Desembargador, painel por etapa): só lê e informa
     o painel. Quem quiser esses elementos liga em Perfil › Na tela do PJe (muta-prazos.telaPje, só neste navegador).
     Quadros internos (about:, blob:, data:) — visualizador de documento, editor — não observam a página:
     leem uma vez e quando o quadro ganha foco; o editor continua lido pelo quadro de cima. */
  var QUADRO_INTERNO = /^(about|blob|data):/.test(location.protocol);
  var TELA = { on: window.HERO_PREVIA_PJE === true };
  function semTela() { return !TELA.on; }
  /* o que versões anteriores deixaram na página (aba aberta durante a atualização) */
  function limparInjetados() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('#hero-sinais-autos, #hero-sinais-cab, .muta-selos, #hero-dlg, #hero-cmt, #hero-modo-btn, #hero-etq-btn, #hero-col-btn, .htg, #hcm-css, #htg-css, #muta-selos-css, #hero-ic-css'), function (x) { x.remove(); });
      Array.prototype.forEach.call(document.querySelectorAll('.htg-oculto, .hero-col-oculta'), function (x) { x.classList.remove('htg-oculto', 'hero-col-oculta'); x.removeAttribute('data-htg-oculto'); });
      Array.prototype.forEach.call(document.querySelectorAll('.hero-etq'), function (el) {
        el.classList.remove('hero-etq', 'hero-solido', 'hero-suave', 'hero-contorno', 'hero-sym');
        ['data-hero-etq', 'data-hero-ic', 'data-hero-sym'].forEach(function (a) { el.removeAttribute(a); });
        el.style.removeProperty('--hc'); el.style.removeProperty('order');
      });
    } catch (e) {}
  }
  if (semTela()) limparInjetados();

  var CNJ = '(\\d{7}-\\d{2}\\.\\d{4}\\.\\d\\.\\d{2}\\.\\d{4})';
  /* sem \b no fim: no PJe o número pode vir colado ao texto seguinte (ícones sem texto entre eles) */
  var RE = new RegExp('(?<!\\d)' + CNJ + '(?!\\d)', 'g');
  var RE_CLASSE = new RegExp('\\b([A-Z][A-Za-z]{1,13})\\s+' + CNJ + '(?!\\d)');
  /* cabeçalho da tarefa no painel do PJe: classe, número, ícone de cópia e " - [Tarefa]" */
  var RE_TAREFA = new RegExp('\\b([A-Z][A-Za-z]{1,13})\\s+' + CNJ + '[^\\[]{0,24}?-\\s*\\[', 'g');
  var CABECALHOS = ['#navbar .titulo-topo', '.titulo-topo', '#pageHeader', '.header-processo',
    '#processoIdentificacao', '.dados-processo', '.cabecalho-tarefa', '.titulo-tarefa', 'h1', 'h2', 'h3'];

  function numeros(texto) {
    var m, vistos = {}, lista = [];
    RE.lastIndex = 0;
    while ((m = RE.exec(texto || ''))) if (!vistos[m[1]]) { vistos[m[1]] = 1; lista.push(m[1]); }
    return lista;
  }
  function classeDe(texto, numero) {
    var m = RE_CLASSE.exec(texto || '');
    return m && m[2] === numero ? m[1] : '';
  }
  /* nome da tarefa aberta, depois do número: "- [Sessão] Aguardando a sessão" */
  function nomeTarefa(texto, numero) {
    var re = new RegExp('\\b[A-Z][A-Za-z]{1,13}\\s+' + numero.replace(/[.\-]/g, '\\$&') + '[^\\[\\n]{0,24}?-\\s*(\\[[^\\]\\n]{1,60}\\][^\\n]{0,90})');
    var m = re.exec(texto || '');
    return m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  }
  function tarefa(texto) {
    var m, achados = {};
    RE_TAREFA.lastIndex = 0;
    while ((m = RE_TAREFA.exec(texto || ''))) achados[m[2]] = m[1];
    var k = Object.keys(achados);
    return k.length === 1 ? { numero: k[0], classe: achados[k[0]] } : null;
  }
  /* processo escolhido na lista de tarefas: clique no cartão ou na caixa de seleção (o cartão é o menor bloco com um só número) */
  var SEL = null, tfAnterior = '';
  function cartaoDe(el) {
    for (var e = el, i = 0; e && e !== document.body && i < 14; e = e.parentElement, i++) {
      var nn = numeros((e.innerText || e.textContent || '').slice(0, 4000));
      if (nn.length === 1) return { numero: nn[0], classe: classeDe(e.innerText || '', nn[0]) };
      if (nn.length > 1) return null;
    }
    return null;
  }
  /* cliques no editor, em campos de texto ou em documentos não escolhem processo (o texto da minuta cita outros números) */
  var FORA = '[contenteditable], .ProseMirror, textarea, select, input:not([type="checkbox"]), .ck-editor, .cke, .cke_editable, iframe, embed, object, .hcm, #hero-dlg';   /* 0.49.1: o quadro de sinalizações aberto não é cartão (tirava a faixa do cartão de origem) */
  function escolher(el) {
    if (!el || !el.closest || el.closest(FORA)) return;
    var c = cartaoDe(el);
    if (!c) return;
    SEL = { numero: c.numero, classe: c.classe, t: Date.now() };
    ultimo = null; agendar();
  }
  document.addEventListener('click', function (e) { try { if (e.isTrusted) escolher(e.target); } catch (x) {} }, true);
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.type !== 'checkbox') return;
    ultimo = null; agendar();
    if (t.checked) { escolher(t); return; }
    var c = cartaoDe(t);
    if (c && SEL && SEL.numero === c.numero) {
      var outro = Array.prototype.filter.call(document.querySelectorAll('input[type="checkbox"]'), function (x) { return x.checked; }).map(cartaoDe).filter(Boolean).pop();
      SEL = outro ? { numero: outro.numero, classe: outro.classe, t: Date.now() } : null;
      ultimo = null; agendar();
    }
  }, true);

  /* contexto da tela: autos digitais (cronologia à esquerda), tarefa com editor, tarefa, lista */
  function autosDigitais() { return !!document.getElementById('divTimeLine') || /listAutosDigitais|ConsultaProcesso\/Detalhe/i.test(location.pathname); }
  function temEditor() {
    var r = raizes();
    for (var i = 0; i < r.length; i++) {
      var el = r[i].querySelector('.ProseMirror, [contenteditable="true"], .ck-editor__editable, .cke_editable');
      if (el && (el.textContent || '').length >= 80 && visivel(el)) return true;
    }
    return Array.prototype.some.call(document.querySelectorAll('iframe'), function (f) {
      var d; try { d = f.contentDocument; } catch (e) { d = null; }
      return !!(d && d.body && (d.body.isContentEditable || d.designMode === 'on' || d.querySelector('.ProseMirror')) && (d.body.textContent || '').length >= 80 && visivel(f));
    });
  }
  function detectar() {
    var d = detectarNumero();
    if (d.numero && (d.via === 'tarefa' || d.via === 'seleção na lista')) {
      try { d.tarefa = nomeTarefa(document.body ? (document.body.innerText || '').slice(0, 300000) : '', d.numero); } catch (e) { d.tarefa = ''; }
    }
    d.ctx = autosDigitais() ? 'autos' : '';
    try { d.ed = !d.ctx && temEditor(); } catch (e) { d.ed = false; }
    if (!d.ctx) d.ctx = d.ed ? 'editor' : d.via === 'tarefa' ? 'tarefa' : d.via === 'seleção na lista' ? 'lista' : '';
    return d;
  }
  function detectarNumero() {
    var t = document.title || '', n = numeros(t);
    if (n.length === 1) return { numero: n[0], classe: classeDe(t, n[0]), forca: 3, via: 'título' };
    var corpo = document.body ? (document.body.innerText || '').slice(0, 300000) : '';
    var tf = tarefa(corpo), tfn = tf ? tf.numero : '';
    /* a tarefa aberta trocou depois da escolha na lista: vale a tarefa */
    if (tfn !== tfAnterior) { if (tfn && SEL && SEL.numero !== tfn && Date.now() - SEL.t > 1500) SEL = null; tfAnterior = tfn; }
    if (SEL && corpo.indexOf(SEL.numero) >= 0) return { numero: SEL.numero, classe: SEL.classe || (tf && tf.numero === SEL.numero ? tf.classe : ''), forca: 2, via: tf && tf.numero === SEL.numero ? 'tarefa' : 'seleção na lista' };
    if (tf) return { numero: tf.numero, classe: tf.classe, forca: 2, via: 'tarefa' };
    for (var i = 0; i < CABECALHOS.length; i++) {
      var el = document.querySelector(CABECALHOS[i]);
      if (!el) continue;
      var tx = (el.innerText || el.textContent || '').slice(0, 400), nn = numeros(tx);
      if (nn.length === 1) return { numero: nn[0], classe: classeDe(tx, nn[0]), forca: 2, via: 'cabeçalho' };
    }
    var todos = numeros(corpo);
    if (todos.length === 1) return { numero: todos[0], classe: classeDe(corpo, todos[0]), forca: 1, via: 'único na tela' };
    return { numero: '', classe: '', forca: 0, via: '' };
  }

  /* 0.67: caixas de liberação do editor na tarefa "Aguardando a sessão" (relatório, voto, ementa…): "marcadas/total" ou '' */
  function liberacaoEditor(tarefa) {
    if (!/aguardando\s+(a\s+)?sess/i.test(String(tarefa || ''))) return '';
    var R = raizes(), tot = 0, ok = 0;
    R.forEach(function (r) { Array.prototype.forEach.call(r.querySelectorAll('input[type="checkbox"]'), function (c) {
      if (!visivel(c)) return;
      var lb = (c.id && r.querySelector('label[for="' + c.id + '"]')) || c.closest('label') || c.parentElement, t = ((lb && (lb.innerText || lb.textContent)) || '') + ' ' + (c.title || '') + ' ' + (c.getAttribute('aria-label') || '');
      if (!/libera/i.test(t)) return; tot++; if (c.checked) ok++; }); });
    return tot ? ok + '/' + tot : '';
  }
  /* A autuação do PJe é a fonte primária da classe e do assunto TPU.
     Só lê os rótulos da área de identificação dos autos do CNJ reconhecido, nunca o texto da minuta ou das peças. */
  function autuacaoPje(d) {
    if (!d || !d.numero || d.ctx !== 'autos' || !document.body) return {};
    var texto = (document.body.innerText || '').slice(0,18000);
    var linhas = texto.split(/\r?\n/).map(function(x){return x.trim();}).filter(Boolean);
    var ci = linhas.findIndex(function(x){return /^classe judicial:?$/i.test(x);});
    if(ci<0||ci>100)return {};
    var ai = linhas.findIndex(function(x,i){return i>ci&&i<=ci+8&&/^assuntos?(?: principal)?:?$/i.test(x);});
    var classe=linhas[ci+1]||'', assunto=ai>=0?linhas[ai+1]||'':'';
    if(!classe||classe.length>200||!/\(\d+\)\s*$/.test(classe))return {};
    if(!assunto||assunto.length>500||/^(processo refer[eê]ncia|[oó]rg[aã]o julgador|compet[eê]ncia|relator|partes|valor da causa)$/i.test(assunto))assunto='';
    return {classe:classe,assunto:assunto};
  }
  var ultimo = null, espera = null, AUTC = { k: '', v: null, n: 0 };
  /* 0.20: a autuação lê o texto da página uma vez por processo (até 3 tentativas), não a cada mudança da tela */
  function autuacaoCache(d) {
    if (!d || !d.numero || d.ctx !== 'autos') return {};
    if (AUTC.k !== d.numero) AUTC = { k: d.numero, v: null, n: 0 };
    if (AUTC.v && AUTC.v.classe) return AUTC.v;
    if (AUTC.n >= 3) return AUTC.v || {};
    AUTC.n++; AUTC.v = autuacaoPje(d); return AUTC.v;
  }
  /* 0.20: nos autos digitais, com o processo já informado nesta página, não relê a tela a cada mudança (a cronologia
     carrega aos poucos e o visualizador muda o tempo todo); relê ao trocar de página, ao ganhar foco ou após 30 s */
  var AUTOK = { url: '', t: 0 };
  function informar() {
    espera = null;
    if (AUTOK.url === location.href && Date.now() - AUTOK.t < 30e3) return;
    var d;
    try { d = detectar(); } catch (e) { return; }
    if (d.ctx === 'autos' && d.numero && d.forca >= 2) AUTOK = { url: location.href, t: Date.now() }; else AUTOK = { url: '', t: 0 };
    try { d.lib = liberacaoEditor(d.tarefa); } catch (e) { d.lib = ''; }
    var aut=autuacaoCache(d);
    var chave = d.numero + '|' + d.classe + '|' + d.forca + '|' + d.ctx + '|' + d.ed + '|' + (d.tarefa || '') + '|' + d.lib + '|' + (aut.classe||'') + '|' + (aut.assunto||'');
    if (chave === ultimo) return;
    ultimo = chave;
    try { if (d.ctx === 'autos') sinaisAutos(d.numero); } catch (e) {}
    try { chrome.runtime.sendMessage({ tipo: 'muta-processo', numero: d.numero, classe: d.classe, forca: d.forca, via: d.via, ctx: d.ctx, ed: !!d.ed, tarefa: d.tarefa || '', lib: d.lib || '', classeJudicial: aut.classe||'', assuntoCNJ: aut.assunto||'', host: location.host }); }
    catch (e) { /* extensão recarregada: esta página fica sem vínculo até ser recarregada */ }
  }
  function agendar() { if (!espera) espera = setTimeout(informar, QUADRO_INTERNO ? 1500 : 1200); }

  /* ---------- editor da minuta (abas Lote, Comparar e Conformidade) ----------
     Procura editores de texto rico neste quadro: o editor do PJe (ProseMirror), iframes do CKEditor/TinyMCE de mesma
     origem, áreas editáveis e caixas de texto grandes; fica com o maior texto visível. Devolve o texto e os
     parágrafos com o estilo de cada um (classe, recuo, alinhamento, negrito e itálico), para a conformidade. Só lê. */
  var BLOCOS = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th';
  function limpa(t) { return String(t || '').replace(/ /g, ' ').replace(/​/g, '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim(); }
  function textoDe(el) { return limpa(el.innerText || el.textContent || ''); }
  function visivel(el) { try { var r = el.getBoundingClientRect(); return r.width > 40 && r.height > 20; } catch (e) { return false; } }
  function proporcao(bloco, teste) {
    var total = 0, marcado = 0, w = bloco.ownerDocument.createTreeWalker(bloco, NodeFilter.SHOW_TEXT, null);
    while (w.nextNode()) {
      var n = w.currentNode, len = (n.nodeValue || '').replace(/\s+/g, '').length;
      if (!len) continue;
      total += len;
      if (teste(n.parentElement)) marcado += len;
    }
    return total ? Math.round(100 * marcado / total) / 100 : 0;
  }
  function negrito(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (/^(B|STRONG)$/.test(e.tagName)) return true;
      if (/^(P|LI|TD|TH|DIV|BLOCKQUOTE|BODY)$/.test(e.tagName)) break;
    }
    try { var fw = el.ownerDocument.defaultView.getComputedStyle(el).fontWeight; return parseInt(fw, 10) >= 600 || fw === 'bold'; } catch (x) { return false; }
  }
  function italico(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (/^(I|EM)$/.test(e.tagName)) return true;
      if (/^(P|LI|TD|TH|DIV|BLOCKQUOTE|BODY)$/.test(e.tagName)) break;
    }
    try { return el.ownerDocument.defaultView.getComputedStyle(el).fontStyle === 'italic'; } catch (x) { return false; }
  }
  /* HTML leve do bloco: o texto com <b>, <i> e <u> onde houver (pela marca ou pelo estilo calculado); nada mais */
  function escH(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function leve(el, depth) {
    var out = '', view = el.ownerDocument && el.ownerDocument.defaultView;
    Array.prototype.forEach.call(el.childNodes, function (n) {
      if (n.nodeType === 3) { out += escH(n.nodeValue.replace(/[ \t\u00a0]+/g, ' ')); return; }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
      if (n.tagName === 'BR') { out += '<br>'; return; }
      var inner = depth > 12 ? escH(n.textContent || '') : leve(n, (depth || 0) + 1); if (!inner) return;
      var cs = null, cp = null; try { cs = view.getComputedStyle(n); cp = view.getComputedStyle(n.parentNode); } catch (e) {}
      var b = /^(B|STRONG)$/.test(n.tagName) || (cs && cp && parseInt(cs.fontWeight, 10) >= 600 && parseInt(cp.fontWeight, 10) < 600);
      var i = /^(I|EM)$/.test(n.tagName) || (cs && cp && cs.fontStyle === 'italic' && cp.fontStyle !== 'italic');
      var u = n.tagName === 'U' || (cs && cp && /underline/.test(cs.textDecorationLine || '') && !/underline/.test(cp.textDecorationLine || ''));
      if (u) inner = '<u>' + inner + '</u>'; if (i) inner = '<i>' + inner + '</i>'; if (b) inner = '<b>' + inner + '</b>';
      out += inner;
    });
    return out;
  }
  function paragrafos(raiz) {
    var lista = [], vistos = 0;
    var blocos = raiz.querySelectorAll(BLOCOS);
    Array.prototype.forEach.call(blocos, function (b) {
      if (vistos > 4000) return;
      if (b.querySelector(BLOCOS)) return; /* só os blocos folha */
      var t = textoDe(b);
      if (!t) return;
      vistos++;
      var cs = null; try { cs = b.ownerDocument.defaultView.getComputedStyle(b); } catch (e) {}
      lista.push({
        t: t, tag: b.tagName.toLowerCase(), cls: String(b.className || '').slice(0, 120),
        recuo: cs ? parseFloat(cs.textIndent) || 0 : 0, alinha: cs ? cs.textAlign : '',
        fmtConfiavel: !!cs, neg: cs ? proporcao(b, negrito) : null, ita: cs ? proporcao(b, italico) : null, h: (function () { try { var x = leve(b, 0).trim(); return /<(b|i|u)>/.test(x) ? x.slice(0, 20000) : ''; } catch (e) { return ''; } })(),
        cita: !!(b.closest && b.closest('blockquote')) || /cita/i.test(String(b.className || ''))
      });
    });
    if (!lista.length) { var tx = textoDe(raiz); if (tx) tx.split(/\n+/).forEach(function (l) { l = l.trim(); if (l) lista.push({ t: l, tag: 'p', cls: '', recuo: 0, alinha: '', fmtConfiavel: false, neg: null, ita: null, cita: false }); }); }
    return lista;
  }
  /* o documento e as shadow roots abertas (editores montados como componentes) */
  var RZ = { t: 0, l: null };
  function raizes() {
    if (RZ.l && Date.now() - RZ.t < 3000) return RZ.l;
    var lista = [document], i = 0;
    while (i < lista.length && lista.length < 60) {
      var r = lista[i++], els = r.querySelectorAll('*');
      for (var j = 0; j < els.length && lista.length < 60; j++) if (els[j].shadowRoot) lista.push(els[j].shadowRoot);
    }
    RZ.t = Date.now(); RZ.l = lista;
    return lista;
  }
  function todos(sel) {
    var out = [];
    raizes().forEach(function (r) { Array.prototype.push.apply(out, r.querySelectorAll(sel)); });
    return out;
  }
  function editores() {
    var c = [];
    function add(raiz, vis, fonte) {
      var ps = paragrafos(raiz), t = ps.map(function (p) { return p.t; }).join('\n');
      if (t.length >= 80) c.push({ t: t, ps: ps, vis: vis, fonte: fonte });
    }
    todos('.ProseMirror[contenteditable="true"], .ProseMirror').forEach(function (el) {
      if (el.parentElement && el.parentElement.closest('.ProseMirror')) return;
      add(el, visivel(el), 'editor do PJe');
    });
    Array.prototype.forEach.call(document.querySelectorAll('iframe'), function (f) {
      var d; try { d = f.contentDocument; } catch (e) { d = null; }
      if (!d || !d.body) return;
      var pm = d.querySelectorAll('.ProseMirror');
      if (pm.length) { Array.prototype.forEach.call(pm, function (el) { if (!(el.parentElement && el.parentElement.closest('.ProseMirror'))) add(el, visivel(f), 'editor do PJe'); }); return; }
      var b = d.body, ed = b.isContentEditable || d.designMode === 'on' || /cke_editable|mce-content-body|ck-content/.test(b.className || '');
      if (ed) add(b, visivel(f), /cke/.test(b.className || '') || /cke/.test(f.className || '') ? 'CKEditor' : /mce/.test(b.className || '') ? 'TinyMCE' : 'editor (iframe)');
    });
    if (!c.length) {
      todos('[contenteditable="true"], .ck-editor__editable, .cke_editable').forEach(function (el) {
        if (el.parentElement && el.parentElement.closest('[contenteditable="true"]')) return;
        add(el, visivel(el), el.classList.contains('ck-editor__editable') ? 'CKEditor 5' : 'área editável');
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('textarea'), function (el) {
      var v = el.value || '';
      if (v.length > 300) c.push({ t: v.trim(), ps: v.split(/\n+/).map(function (l) { return { t: l.trim(), tag: 'p', cls: '', recuo: 0, alinha: '', fmtConfiavel: false, neg: null, ita: null, cita: false }; }).filter(function (p) { return p.t; }), vis: visivel(el), fonte: 'caixa de texto' });
    });
    return c.sort(function (a, b) { return (b.vis - a.vis) || (b.t.length - a.t.length); });
  }
  /* ---------- autos digitais: a cronologia do painel esquerdo (documentos, movimentos e datas) ----------
     Lê #divTimeLine da página dos autos digitais: cada bloco tem os movimentos (em maiúsculas), os documentos
     ("ID - Tipo (descrição) - ID de origem N") e a hora; a data vem do separador anterior. Só lê. */
  var MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  function dataBr(t) {
    var m = /(\d{1,2})\s+([a-zç]{3})\.?\s+(\d{4})/i.exec(t || ''), mm = m && MESES[m[2].toLowerCase()];
    return mm ? ('0' + m[1]).slice(-2) + '/' + ('0' + mm).slice(-2) + '/' + m[3] : '';
  }
  var RE_DOC = /^(\d{6,12})\s*-\s*(.+?)(?:\s*-\s*ID de origem\s*(\d+))?\s*$/;
  function lerCronologia() {
    var tl = document.getElementById('divTimeLine');
    if (!tl) return null;
    var data = '', itens = [], jaVisto = {};
    Array.prototype.forEach.call(tl.querySelectorAll('.media'), function (m) {
      if (m.classList.contains('div-data-rolagem')) return; /* data flutuante da rolagem */
      if (m.classList.contains('data')) { var d = dataBr(m.textContent); if (d) data = d; return; }
      if (!m.classList.contains('interno')) return;
      var it = { data: data, hora: '', docs: [], movs: [], ativo: m.classList.contains('active') }, vistos = {};
      Array.prototype.forEach.call(m.querySelectorAll('a'), function (a) {
        var x = RE_DOC.exec(limpa(a.innerText || a.textContent).replace(/\s+/g, ' '));
        if (!x || vistos[x[1]] || jaVisto[x[1]]) return; /* a página repete a lista inteira em ordem crescente: vale a primeira */
        vistos[x[1]] = jaVisto[x[1]] = 1;
        var tipo = x[2], desc = '', p = /^(.*?)\s*\((.*)\)\s*$/.exec(tipo);
        if (p && p[1]) { tipo = p[1]; desc = p[2]; }
        it.docs.push({ id: x[1], tipo: tipo.trim(), desc: desc.trim(), origem: x[3] || '' });
      });
      limpa(m.innerText || m.textContent).split('\n').forEach(function (l) {
        l = l.replace(/\s+/g, ' ').trim();
        if (!l) return;
        if (/^\d{2}:\d{2}$/.test(l)) { it.hora = l; return; }
        if (RE_DOC.test(l)) return;
        if (l.length >= 6 && l === l.toUpperCase() && /[A-ZÀ-Ü]{3}/.test(l)) it.movs.push(l);
      });
      if (it.docs.length || (it.movs.length && it.hora)) itens.push(it);
    });
    return itens;
  }
  /* número interno do processo, que vai no endereço de download dos documentos ("download/TRF3/2g/<número>/<ID>") */
  function idInterno() {
    var tl = document.getElementById('divTimeLine'), m = tl ? /download\/TRF3\/2g\/(\d+)\//.exec(tl.innerHTML) : null;
    if (m) return m[1];
    m = /[?&]idProcesso=(\d+)/.exec(location.search) || /download\/TRF3\/2g\/(\d+)\//.exec(document.body ? document.body.innerHTML.slice(0, 400000) : '');
    return m ? m[1] : '';
  }
  /* o painel esquerdo carrega a cronologia aos poucos, ao rolar: rola até parar de crescer (no máximo 60 vezes) */
  function carregarTudo() {
    var sc = document.getElementById('divTimeLine:divEventosTimeLine') || document.querySelector('#divTimeLine [id$="divEventosTimeLine"]') || document.getElementById('divTimeLine');
    var conta = function () { var t = document.getElementById('divTimeLine'); return t ? t.querySelectorAll('a').length : 0; };
    var parado = 0, voltas = 0, topo = sc ? sc.scrollTop : 0;
    return new Promise(function (ok) {
      (function passo() {
        if (!sc || parado >= 3 || voltas++ >= 60) { if (sc) sc.scrollTop = topo; ok(); return; }
        var antes = conta(); sc.scrollTop = sc.scrollHeight; try { sc.dispatchEvent(new Event('scroll')); } catch (e) {}
        setTimeout(function () { parado = conta() > antes ? 0 : parado + 1; passo(); }, 700);
      })();
    });
  }
  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
      if (!msg || msg.tipo !== 'muta-autos') return;
      if (!document.getElementById('divTimeLine')) return;
      var feito = function () {
        var itens = lerCronologia() || [], d = detectar() || {};
        responder({ numero: d.numero || '', itens: itens, docs: itens.reduce(function (n, i) { return n + i.docs.length; }, 0), idp: idInterno(), host: location.host, url: location.host + location.pathname });
      };
      if (msg.tudo) { carregarTudo().then(feito); return true; }
      feito();
    });
  } catch (e) {}

  /* conteúdo de um documento dos autos: o download do próprio PJe (só leitura). PDF vai em base64 para o painel ler o texto. */
  function base64(buf) {
    var u = new Uint8Array(buf), s = '', k = 0x8000;
    for (var i = 0; i < u.length; i += k) s += String.fromCharCode.apply(null, u.subarray(i, i + k));
    return btoa(s);
  }
  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
      if (!msg || msg.tipo !== 'muta-doc') return;
      if (!document.getElementById('divTimeLine')) return;
      var idp = String(msg.idp || idInterno()), id = String(msg.id || '');
      if (!/^\d{3,}$/.test(idp) || !/^\d{5,}$/.test(id)) { responder({ erro: 'documento ou processo sem número' }); return; }
      var url = location.origin + '/pje/seam/resource/rest/pje-legacy/documento/download/TRF3/2g/' + idp + '/' + id;
      fetch(url, { credentials: 'include' }).then(function (r) {
        if (r.status !== 200) throw new Error('o PJe respondeu ' + r.status);
        var ct = String(r.headers.get('content-type') || '');
        return r.arrayBuffer().then(function (b) {
          var pdf = /pdf/i.test(ct) || new TextDecoder('latin1').decode(b.slice(0, 5)) === '%PDF-';
          if (pdf) {
            if (b.byteLength > 30 * 1024 * 1024) { responder({ erro: 'PDF grande demais para ler no painel (' + Math.round(b.byteLength / 1048576) + ' MB)', url: url }); return; }
            responder({ fmt: 'pdf', b64: base64(b), bytes: b.byteLength, url: url }); return;
          }
          var h = new TextDecoder('utf-8').decode(b), x = new DOMParser().parseFromString(h, 'text/html');
          x.querySelectorAll('script,style').forEach(function (e) { e.remove(); });
          var ps = [], hs = [], marcado = false;
          Array.prototype.forEach.call(x.body ? x.body.querySelectorAll('p,li,h1,h2,h3,h4,td,div') : [], function (e) {
            if (e.querySelector('p,li,h1,h2,h3,h4,td,div')) return;
            var t = (e.textContent || '').replace(/[ \t\u00a0]+/g, ' ').trim(); if (!t) return; ps.push(t);
            /* documento fora da página: o estilo calculado não existe; valem as marcas b/strong/i/em/u */
            var hh = ''; try { hh = leve(e, 0).trim(); } catch (er) {} if (/<(b|i|u)>/.test(hh)) marcado = true; hs.push(hh || escH(t));
          });
          var texto = ps.length ? ps.join('\n') : (x.body ? x.body.textContent : h).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
          responder({ fmt: 'html', texto: texto, html: marcado ? hs : null, bytes: b.byteLength, url: url });
        });
      }).catch(function (e) { responder({ erro: String(e && e.message || e), url: url }); });
      return true;
    });
  } catch (e) {}

  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
      if (!msg || msg.tipo !== 'muta-editor') return;
      var e = editores();
      if (!e.length) return;
      var d = detectar() || {};
      responder({ texto: e[0].t, paragrafos: e[0].ps, fonte: e[0].fonte, visivel: e[0].vis, outros: e.length - 1, numero: d.numero || '', url: location.host + location.pathname });
    });
  } catch (e) {}

  /* ---------- 0.83.9 · minuta do acórdão nos Autos digitais › Documentos ----------
     As peças ainda não juntadas (Relatório, Voto, Ementa) aparecem na aba Documentos com o botão Visualizar
     (popup visualizarExpediente.seam); o texto fica em #bdInnerContent. Só lê: GET da página de visualização.
     Sem a aba Documentos aberta, abre a aba (navbar:linkAbaDocumentos, só troca a vista) e espera a tabela. */
  function minutasNaTela() {
    var R = [];
    Array.prototype.forEach.call(document.querySelectorAll('table tr'), function (tr) {
      if (!/ainda n[ãa]o juntado/i.test(tr.textContent || '')) return;
      var a = tr.querySelector('a[title="Visualizar"]'); if (!a || !a.getAttribute('href')) return;
      var tipo = Array.prototype.map.call(tr.cells || [], function (c) { return (c.textContent || '').trim(); }).filter(function (t) { return /^(Relat[óo]rio|Voto|Ementa)$/i.test(t); })[0];
      if (tipo) R.push({ tipo: tipo, href: a.getAttribute('href') });
    });
    return R;
  }
  function esperarMinutas() {
    var L = minutasNaTela(); if (L.length) return Promise.resolve(L);
    var b = document.getElementById('navbar:linkAbaDocumentos'); if (!b) return Promise.reject(new Error('abra os Autos digitais do processo (aba Documentos)'));
    b.click();
    return new Promise(function (ok, nao) { var n = 0; (function passo() { var L2 = minutasNaTela(); if (L2.length) return ok(L2); if (++n > 30) return nao(new Error('nenhuma minuta (relatório, voto ou ementa) não juntada em Documentos')); setTimeout(passo, 500); })(); });
  }
  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
      if (!msg || msg.tipo !== 'muta-minutas-autos') return;
      if (!/listAutosDigitais\.seam/.test(location.pathname)) return;
      esperarMinutas().then(function (L) {
        return Promise.all(L.map(function (m) {
          return fetch(new URL(m.href, location.href), { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (h) {
            var d = new DOMParser().parseFromString(h, 'text/html'), c = d.querySelector('#bdInnerContent') || d.querySelector('.ProseMirror');
            var ps = c ? Array.prototype.map.call(c.querySelectorAll('p,h1,h2,h3,h4,li'), function (p) { return (p.textContent || '').replace(/\s+/g, ' ').trim(); }).filter(Boolean) : [];
            return { tipo: m.tipo, paragrafos: ps };
          });
        }));
      }).then(function (docs) { var d = detectar() || {}; responder({ docs: docs, numero: d.numero || '' }); }, function (e) { responder({ erro: e.message || String(e) }); });
      return true;
    });
  } catch (e) {}

  /* ---------- 0.25 · inserir no editor do PJe (parágrafo-padrão, citação de precedente) na posição do cursor ----------
     Cola como colagem comum (o editor converte o HTML no formato dele); sem cursor no editor, vai para o fim. */
  function editorAlvo() { return editoresEditaveis()[0] || null; }
  function editoresEditaveis() {
    var R = [];
    var ok = function (el, d) { if (el && visivel(el.ownerDocument === document ? el : (d.defaultView && d.defaultView.frameElement) || el)) R.push({ el: el, doc: d }); };
    todos('.ProseMirror[contenteditable="true"]').forEach(function (el) { if (!(el.parentElement && el.parentElement.closest('.ProseMirror'))) ok(el, document); });
    Array.prototype.forEach.call(document.querySelectorAll('iframe'), function (f) {
      var d; try { d = f.contentDocument; } catch (e) { d = null; } if (!d || !d.body) return;
      var pm = d.querySelector('.ProseMirror[contenteditable="true"]');
      if (pm) { if (visivel(f)) R.push({ el: pm, doc: d }); return; }
      if ((d.body.isContentEditable || d.designMode === 'on') && visivel(f)) R.push({ el: d.body, doc: d });
    });
    if (!R.length) todos('[contenteditable="true"], .ck-editor__editable').forEach(function (el) { if (!(el.parentElement && el.parentElement.closest('[contenteditable="true"]'))) ok(el, document); });
    return R;
  }
  function inserirNoEditor(html, texto) {
    var A = editorAlvo(); if (!A) return { erro: 'Nenhum editor de texto aberto nesta tela do PJe.' };
    var d = A.doc, w = d.defaultView, sel = w.getSelection(), rg = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    var dentro = rg && A.el.contains(rg.commonAncestorContainer);
    try { A.el.focus(); } catch (e) {}
    sel = w.getSelection();
    if (dentro) { sel.removeAllRanges(); sel.addRange(rg); }
    else { var fim = d.createRange(); fim.selectNodeContents(A.el); fim.collapse(false); sel.removeAllRanges(); sel.addRange(fim); }
    var colou = false;
    try {
      var dt = new w.DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', texto || '');
      var ev = new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      A.el.dispatchEvent(ev); colou = ev.defaultPrevented;
    } catch (e) {}
    if (!colou) { try { colou = d.execCommand('insertHTML', false, html); } catch (e) {} }
    return colou ? { ok: true, onde: dentro ? 'no cursor' : 'no fim do texto' } : { erro: 'O editor não aceitou a colagem automática; o texto foi copiado: cole com Ctrl+V.' };
  }
  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
      if (!msg || msg.tipo !== 'muta-inserir') return;
      if (!editorAlvo()) return;
      responder(inserirNoEditor(String(msg.html || ''), String(msg.texto || '')));
    });
  } catch (e) {}

  /* ---------- 0.78 · conformidade: trocar ou selecionar um trecho no editor (só o trecho; nunca salva) ----------
     Cada pedido traz o texto do parágrafo (como a leitura o devolveu), a posição e o trecho. Acha o bloco folha com o
     mesmo texto, a ocorrência do trecho mais próxima da posição e monta a seleção sobre os nós de texto. A troca entra
     como colagem de texto simples (o editor registra no desfazer, Ctrl+Z). */
  function textoLimpo(t) { return limpa(t); }
  function blocoDoTrecho(A, x) {
    var cands = [];
    Array.prototype.forEach.call(A.el.querySelectorAll(BLOCOS), function (b) { if (!b.querySelector(BLOCOS)) cands.push(b); });
    if (!cands.length) cands = [A.el];
    /* parágrafos de texto igual: vale a ocorrência que a análise apontou (a 1ª, a 2ª…) */
    var iguais = cands.filter(function (b) { return textoDe(b) === x.ptxt; });
    return iguais[Math.min(x.ocorr || 0, iguais.length - 1)] || null;
  }
  function rangeDoTrecho(A, x, bloco) {
    var d = A.doc, alvo = String(x.alvo || ''); if (!alvo || !bloco) return null;
    /* texto do bloco como a leitura o vê (espaços seguidos viram um, <br> vira espaço), com o mapa de cada caractere
       para o nó de origem: assim o trecho achado na análise é achado também aqui */
    var mapa = [], txt = '', tw = d.createTreeWalker(bloco, 5 /* SHOW_ELEMENT | SHOW_TEXT */, null), n;
    function poe(ch, ref) { var esp = /[\s\u00a0]/.test(ch); if (esp && (!txt || txt.charAt(txt.length - 1) === ' ')) return; txt += esp ? ' ' : ch; mapa.push(ref); }
    while ((n = tw.nextNode())) {
      if (n.nodeType === 1) { if (n.tagName === 'BR') poe(' ', { br: n }); continue; }
      for (var i = 0; i < n.data.length; i++) poe(n.data.charAt(i), { no: n, o: i });
    }
    var al = alvo.replace(/[\s\u00a0]+/g, ' '), melhor = -1, dist = 1e9, k = txt.indexOf(al);
    while (k >= 0) { var dd = Math.abs(k - (x.ini || 0)); if (dd < dist) { dist = dd; melhor = k; } k = txt.indexOf(al, k + 1); }
    if (melhor < 0) return null;
    var a = mapa[melhor], z = mapa[melhor + al.length - 1]; if (!a || !z) return null;
    var rg = d.createRange();
    if (a.br) rg.setStartBefore(a.br); else rg.setStart(a.no, a.o);
    if (z.br) rg.setEndAfter(z.br); else rg.setEnd(z.no, z.o + 1);
    return rg;
  }
  function trocarNoEditor(lista) {
    /* o editor certo é o que tem os parágrafos analisados (com mais de um editor na tela, não vale o primeiro) */
    var E = editoresEditaveis(); if (!E.length) return { erro: 'Nenhum editor de texto aberto nesta tela do PJe.' };
    var A = E.map(function (a) { return { a: a, n: lista.filter(function (x) { return !!blocoDoTrecho(a, x); }).length }; }).sort(function (p, q) { return q.n - p.n; })[0].a;
    var d = A.doc, w = d.defaultView, feitas = 0, falhas = 0;
    try { A.el.focus(); } catch (e) {}
    /* os blocos são achados antes de qualquer troca: várias no mesmo parágrafo chegam do fim para o começo */
    var blocos = lista.map(function (x) { return blocoDoTrecho(A, x); }), atual = {};
    lista.forEach(function (x, i) {
      /* se o editor redesenhou o parágrafo depois de uma troca, procura pelo texto já trocado */
      var ch = x.ptxt + '#' + (x.ocorr || 0);
      var bl = blocos[i] && blocos[i].isConnected ? blocos[i] : (atual[ch] ? blocoDoTrecho(A, { ptxt: atual[ch], ocorr: 0 }) : null);
      var rg = rangeDoTrecho(A, x, bl); if (!rg) { falhas++; return; }
      var sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      try { d.dispatchEvent(new w.Event('selectionchange')); } catch (e) {}
      try { var el = rg.startContainer.parentElement; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); } catch (e) {}
      if (x.novo == null) { feitas++; return; }
      var ok = false, novo = String(x.novo);
      if (novo) {
        try {
          var dt = new w.DataTransfer(); dt.setData('text/plain', novo);
          var ev = new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
          A.el.dispatchEvent(ev); ok = ev.defaultPrevented;
        } catch (e) {}
        if (!ok) { try { ok = d.execCommand('insertText', false, novo); } catch (e) {} }
      } else { try { ok = d.execCommand('delete', false); } catch (e) {} }
      if (ok) { feitas++; var base = atual[ch] || x.ptxt; if (base.slice(x.ini, x.fim) === x.alvo) atual[ch] = textoLimpo(base.slice(0, x.ini) + novo + base.slice(x.fim)); } else falhas++;
    });
    return { ok: true, feitas: feitas, falhas: falhas };
  }
  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
      if (!msg || msg.tipo !== 'muta-trocar') return;
      if (!editorAlvo()) return;
      responder(trocarNoEditor(Array.isArray(msg.lista) ? msg.lista : []));
    });
  } catch (e) {}

  /* ---------- 0.19 · selos na lista de tarefas (só no quadro do painel de tarefas; só leitura) ----------
     Em cada cartão da lista: etapa, quem minuta e quem corrige, urgência não apreciada, intercorrências, pendências,
     dias na tarefa, meta, sobrestamento, caso sensível e as etiquetas do gabinete que faltam no PJe (clique copia). */
  var ENR = { dados: {}, cat: null, cfg: null, t: 0, pedindo: false, tm: 0, pedidos: {} };
  /* a prévia do painel (/extensao/previa/) simula a lista do PJe com este mesmo script (scripts/extensao/previa/pje-shim.js) */
  /* 0.20: selos, sinalizações, etiquetas redesenhadas, botões e quadro do Desembargador só na prévia do site (nunca no PJe) */
  var LISTA_TELA = location.host === 'frontend-pje.app.trf3.jus.br' || window.HERO_PREVIA_PJE === true;
  var LISTA = LISTA_TELA && !semTela();
  function nrm(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  var CMTL = { d: null };
  var PDA = {};
  /* pendências do cartão: abrir e marcar sem acionar o clique do cartão do PJe */
  document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.getAttribute && d.getAttribute('data-hero-pd')) PDA[d.getAttribute('data-hero-pd')] = d.open; }, true);
  document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('.hf-pd')) e.stopPropagation(); }, true);
  document.addEventListener('change', function (e) {
    var c = e.target; if (!c || !c.getAttribute || !c.getAttribute('data-hero-pck')) return;
    e.stopPropagation();
    var k = c.getAttribute('data-hero-pck'), r = ENR.dados[k] || {}, L = (r.pendT && r.pendT.length ? r.pendT : r.pend) || [], l = L[+c.getAttribute('data-i')];
    if (l == null) return; c.disabled = true;
    try { chrome.runtime.sendMessage({ tipo: 'muta-sinal', cnj: k, campo: 'pd', acao: c.checked ? 'resolver' : 'reabrir', linha: String(l).replace(/^✓\s*/, '') }).then(function (j) {
      if (!j || j.erro) { c.checked = !c.checked; c.disabled = false; c.title = 'Não gravou: ' + ((j && j.erro) || 'sem resposta'); return; }
      if (j.resumo) ENR.dados[k] = j.resumo; agendarSelos();
    }, function () { c.disabled = false; }); } catch (x) { c.disabled = false; }
  }, true);
  function escS(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icCss() {
    var E = window.MutaEtiquetas; if (!E || !E.ICONES) return '';
    return Object.keys(E.ICONES).map(function (k) {
      var u = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + E.ICONES[k] + '</svg>');
      return '.hero-etq[data-hero-ic="' + k + '"]{--hi:url("' + u + '")}';
    }).join('');
  }
  function cssSelos() {
    if (document.getElementById('muta-selos-css')) return;
    var st = document.createElement('style'); st.id = 'muta-selos-css';
    st.textContent = '.muta-selos{display:flex;flex-wrap:wrap;gap:3px;margin:4px 0 2px;width:100%;max-width:100%;box-sizing:border-box;flex:1 0 100%;font:600 10.5px/1.2 system-ui,Segoe UI,sans-serif}' +
      '.muta-selos span{display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border-radius:9px;border:1px solid #d5dbe1;background:#fff;color:#33424c;white-space:nowrap}' +
      '.muta-selos .m-et{background:#eef3f7;border-color:#c9d6e0;color:#1f4f6b}.muta-selos .m-al{background:#fdecea;border-color:#efb3a9;color:#a8321f}' +
      '.muta-selos .m-av{background:#fff4e5;border-color:#f0c88a;color:#8a5a10}.muta-selos .m-ok{background:#eaf6ef;border-color:#b5dcc4;color:#2f6e4b}' +
      '.muta-selos .m-et-l{background:#1f4f6b;color:#fff;border-color:#1f4f6b}.muta-selos [data-muta-copia]{cursor:copy}.muta-selos .m-mu{color:#6b7a84}' +
      '.hero-etq{border-radius:6px!important;font-weight:700!important;box-shadow:none!important;text-shadow:none!important;padding-left:6px!important;padding-right:6px!important}' +
      '.hero-etq *{color:inherit!important;background:transparent!important}' +
      '.hero-solido{background:var(--hc)!important;color:#fff!important;border:1px solid var(--hc)!important}' +
      '.hero-suave{background:color-mix(in srgb,var(--hc) 13%,#fff)!important;color:var(--hc)!important;border:1px solid color-mix(in srgb,var(--hc) 40%,#fff)!important}' +
      '.hero-contorno{background:#fff!important;color:var(--hc)!important;border:1.5px solid var(--hc)!important}' +
      '.hero-etq[data-hero-ic]:not([data-hero-ic=""])::before{content:"";display:inline-block;width:10px;height:10px;margin-right:4px;vertical-align:-1px;background:currentColor;-webkit-mask:var(--hi) center/contain no-repeat;mask:var(--hi) center/contain no-repeat}' +
      icCss() +
      '.muta-selos .hs{all:unset;cursor:pointer;position:relative;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:6px;color:#5d6b78}' +
      '.muta-selos .hs:hover{background:#eef3f7;color:#1f4f6b}' +
      '.muta-selos .hs b{position:absolute;top:-5px;right:-5px;min-width:13px;height:13px;padding:0 3px;box-sizing:border-box;border-radius:7px;background:#e8710a;color:#fff;font:800 9px/13px system-ui,sans-serif;text-align:center}' +
      '.muta-selos .hs-vz{opacity:.55}.muta-selos .hs-vz:hover{opacity:1}' +
      '.muta-selos .hs-eq{display:inline-flex;gap:3px;align-items:center;margin-right:2px}.muta-selos .hs-eq>span{display:inline-flex;align-items:center;gap:3px;font:600 10.5px/16px system-ui,sans-serif;color:#2b4556;background:#eef3f7;border:1px solid #d3dde6;border-radius:9px;padding:0 6px 0 2px;white-space:nowrap}.muta-selos .hs-eq i{font:800 9px/13px system-ui,sans-serif;font-style:normal;color:#fff;background:#4a7ea6;border-radius:50%;width:13px;height:13px;text-align:center}.muta-selos .hs-eq>span+span i{background:#2e7d5b}' +
      '.muta-selos .hs-al{color:#b0402f}.muta-selos .hs-al b{background:#c62828}.muta-selos .hs-mu b{background:#4a7ea6}' +
      '.muta-selos .hf{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:1px 0}' +
      '.muta-selos .hf-c{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:12px;border:1px solid transparent;background:#eef0fb;color:#3f4aa0;font:600 10.5px/1.25 system-ui,sans-serif;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}' +
      '.muta-selos .hf-c-s{background:#5b63c7;color:#fff}.muta-selos .hf-c-o{background:#fff;border-color:#c9cdf0}.muta-selos .hf-c-t{background:#e4e7fa;white-space:normal}.muta-selos .hf-c-t small{font:700 7.5px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#7d84c4;margin-right:2px}' +
      '.muta-selos .hf-e{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:12px;border:1px solid #dfe4e8;background:#fff;color:#33424c;font:600 10.5px system-ui,sans-serif}.muta-selos .hf-e>i{width:7px;height:7px;border-radius:50%;background:var(--d,#9aa8b3)}' +
      '.muta-selos .hf-e-tr{--d:#9aa8b3}.muta-selos .hf-e-mi{--d:#1a7fc0}.muta-selos .hf-e-co{--d:#e8a10a}.muta-selos .hf-e-li{--d:#00796b}.muta-selos .hf-e-as{--d:#5a3fa0;background:#f6f2fd;border-color:#e0d6f6;color:#4b2f8f}.muta-selos .hf-e-ok{--d:#2f8a5a;background:#f1faf4;border-color:#cfe9d9;color:#2f6e4b}.muta-selos .hf-e-u{--d:#c62828;background:#fdecea;border-color:#efb3a9;color:#a8321f}' +
      '.muta-selos .hf-tf{border:0;background:none;padding:0 2px;color:#66737f;font:500 10.5px system-ui,sans-serif}' +
      '.muta-selos .hf-st{flex-wrap:nowrap;gap:6px;padding:3px 8px 3px 3px;border-radius:14px;background:var(--sb);border:1px solid var(--sl);color:var(--sc);font:500 11px/1.3 system-ui,sans-serif}' +
      '.muta-selos .hf-st-ag{--sb:#fff7e8;--sl:#f3d9a4;--sc:#7a4f0c}.muta-selos .hf-st-an{--sb:#eaf3fb;--sl:#c3dcf1;--sc:#145a8a}.muta-selos .hf-st-ur{--sb:#fdecea;--sl:#efb3a9;--sc:#a8321f}.muta-selos .hf-st-as{--sb:#f6f2fd;--sl:#dccff5;--sc:#4b2f8f}.muta-selos .hf-st-so{--sb:#f1f3f5;--sl:#d7dde3;--sc:#4b5a66}.muta-selos .hf-st-ok{--sb:#eef8f2;--sl:#c5e4d1;--sc:#2f6e4b}' +
      '.muta-selos .hf-si{flex:none;width:20px;height:20px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:var(--sc);color:#fff}' +
      '.muta-selos .hf-st>b{font:800 9.5px system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;flex:none}.muta-selos .hf-sc{border:0;background:none;padding:0;border-radius:0;color:inherit;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}.muta-selos .hf-st time{flex:none;font:600 10px system-ui,sans-serif;font-variant-numeric:tabular-nums;opacity:.75}' +
      '.hero-etq.hero-sym{font-size:0!important;line-height:0!important;width:20px!important;min-width:20px;height:20px!important;padding:0!important;border-radius:50%!important;display:inline-flex!important;align-items:center;justify-content:center;background:#2e7d32!important;border:1px solid #2e7d32!important;color:#fff!important;overflow:hidden;vertical-align:middle}' +
      '.hero-etq.hero-sym::before{width:12px!important;height:12px!important;margin:0!important}.hero-etq.hero-sym *{display:none!important}' +
      '.hero-etq.hero-sym[data-hero-sym=conf]{background:#fff!important;color:#2e7d32!important;border:1.5px dashed #2e7d32!important}' +
      '.hero-etq.hero-sym:hover{font-size:10px!important;line-height:1.6!important;width:auto!important;height:auto!important;padding:0 6px!important;border-radius:6px!important}.hero-etq.hero-sym:hover::before{margin-right:4px!important;width:10px!important;height:10px!important}.hero-etq.hero-sym:hover *{display:inline!important}' +
      '.muta-selos .hf-pd{flex-basis:100%;border:1px solid #f0c88a;border-radius:9px;background:#fffaf1;font:500 11px/1.35 system-ui,sans-serif;color:#5a4410}' +
      '.muta-selos .hf-pd summary{cursor:pointer;display:flex;align-items:center;gap:5px;padding:3px 8px;list-style:none;color:#8a5a10}.muta-selos .hf-pd summary::-webkit-details-marker{display:none}' +
      '.muta-selos .hf-pd summary::after{content:"";margin-left:auto;width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform .15s}.muta-selos .hf-pd[open] summary::after{transform:rotate(-135deg)}' +
      '.muta-selos .hf-pd summary b{font:800 9.5px system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase}.muta-selos .hf-pd summary i{font-style:normal;background:#e8710a;color:#fff;border-radius:8px;padding:0 5px;font:800 9.5px/14px system-ui,sans-serif}.muta-selos .hf-pd summary small{color:#8a97a3;font-weight:500}' +
      '.muta-selos .hf-pd ul{margin:0;padding:0 8px 6px;list-style:none;display:grid;gap:3px}.muta-selos .hf-pd label{display:flex;gap:6px;align-items:flex-start;cursor:pointer}.muta-selos .hf-pd input{margin:2px 0 0;accent-color:#2e7d32}' +
      '.muta-selos .hf-pd label>span{display:grid;border:0;background:none;padding:0;border-radius:0;white-space:normal;color:#33424c}.muta-selos .hf-pd label small{color:#8a97a3;font-size:10px}.muta-selos .hf-pd li.ok label>span{text-decoration:line-through;color:#8a97a3}' +
      '.muta-selos .hf-ic{flex-wrap:nowrap;gap:5px;overflow:hidden}.muta-selos .hf-ic .m-pes{flex:none}.muta-selos .hf-ic .m-trilha{flex:none;margin-left:2px}' +
      '.muta-selos.hero-sin-topo{width:auto;max-width:none;flex:none;position:absolute;top:5px;left:32px;z-index:3;margin:0;gap:4px;flex-wrap:nowrap;background:rgba(255,255,255,.85);border-radius:8px;padding:1px 3px;box-shadow:0 1px 2px rgba(0,0,0,.08)}' +
      '.muta-selos .hf-mov{flex-wrap:nowrap;gap:6px;color:#66737f;font:400 10.5px/1.3 system-ui,sans-serif;border-top:1px solid #eef0f3;padding-top:3px}.muta-selos .hf-mov>i{width:6px;height:6px;border-radius:50%;border:1.5px solid #9aa8b3;flex:none}' +
      '.muta-selos .hf-mt{border:0;background:none;padding:0;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#4b5a66;font-weight:400;border-radius:0}.muta-selos .hf-mov time{font:600 10px ui-monospace,Menlo,monospace;color:#7d8b96;flex:none}' +
      '.muta-selos .hf-px{flex-wrap:nowrap;align-items:flex-start;gap:7px;padding:5px 7px;border-radius:9px;border:1px solid #d6e6f5;background:linear-gradient(90deg,#f1f7fd,#fff)}' +
      '.muta-selos .hf-pi{flex:none;width:22px;height:22px;padding:0;border-radius:7px;border:1px solid #cfe2f4;background:#e6f1fb;color:#1a7fc0;display:grid;place-items:center}' +
      '.muta-selos .hf-pt{display:block;border:0;background:none;padding:0;white-space:normal;color:#1d2730;font:500 11px/1.35 system-ui,sans-serif;border-radius:0}.muta-selos .hf-pt small{display:block;font:700 8px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#4a7ea6;margin-bottom:1px}' +
      '.muta-selos .m-tc{flex-basis:100%;border:0;background:none;padding:0;gap:5px;color:#1f4f6b;white-space:normal}.muta-selos .m-tc small{font:700 8px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#8a97a3;flex:none}.muta-selos .m-tc b{font:600 11px/1.25 system-ui,sans-serif}' +
      '.muta-selos .m-as{background:#efe9fb;border-color:#cdbcf0;color:#4b2f8f}.muta-selos .m-as-u{background:#fdecea;border-color:#efb3a9;color:#a8321f}' +
      '.muta-selos .m-sgs{flex-basis:100%;display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:1px}.muta-selos .m-sgs>small{font:700 8px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#8a97a3;margin-right:2px}' +
      '.muta-selos .m-sg{border:1.2px dashed color-mix(in srgb,var(--hc) 60%,#fff);color:var(--hc);background:#fff;border-radius:6px;font-weight:700}.muta-selos .m-sg:hover{background:color-mix(in srgb,var(--hc) 10%,#fff)}.muta-selos .m-sg-t{--hc:#1f4f6b;border-style:solid}' +
      '.muta-selos.hero-autos{display:inline-flex;width:auto;max-width:none;flex:none;margin:0 0 0 8px;vertical-align:middle;gap:4px}' +
      '.muta-selos .m-pes{display:inline-flex;align-items:center;gap:5px;padding:2px 9px 2px 3px;border-radius:14px;border:1px solid #e0dccc;background:#fff;color:#1d2730}' +
      '.muta-selos .m-pes>i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font:700 9px system-ui,sans-serif;font-style:normal}' +
      '.muta-selos .m-pes-m>i{background:#e3f2ec;color:#2f6e4b}.muta-selos .m-pes-c>i{background:#ece7f8;color:#5a3fa0}' +
      '.muta-selos{align-items:center}.muta-selos .m-pes>span{display:grid;line-height:1.05;border:0;padding:0;background:none;border-radius:0}.muta-selos .m-pes small{font:600 7.5px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#8a97a3}.muta-selos .m-pes b{font:600 11px system-ui,sans-serif}' +
      '.muta-selos .m-trilha{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;padding:0 2px}' +
      '.muta-selos .m-trilha i{width:20px;height:20px;border-radius:50%;border:1.5px dashed #b7c2cb;background:#fff;color:#9aa8b3;display:grid;place-items:center;flex:none}' +
      '.muta-selos .m-trilha i.ok{border:1.5px solid #2f8a5a;color:#2f8a5a;background:#f1faf4}' +
      '.muta-selos .m-trilha b{width:10px;border-top:1.5px dashed #c3ccd3}.muta-selos .m-trilha small{font:600 10px system-ui,sans-serif;color:#7d8b96;margin-left:-1px}.muta-selos .m-trilha small.ok{color:#1d6b45}' +
      '#hero-dlg{position:fixed;inset:0;z-index:2147483600;background:rgba(15,25,35,.42);display:grid;place-items:center;font:13px/1.45 system-ui,Segoe UI,sans-serif;color:#1d2730}' +
      '#hero-dlg .hd-bx{width:min(1180px,96vw);max-height:88vh;display:flex;flex-direction:column;background:#fff;border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.3);overflow:hidden}' +
      '#hero-dlg header{display:flex;align-items:flex-start;gap:10px;padding:12px 16px;border-bottom:1px solid #e3e8ec}#hero-dlg header>div{flex:1}' +
      '#hero-dlg header b{display:block;font:700 15px ui-monospace,Menlo,monospace}#hero-dlg header small{color:#5d6b78}' +
      '#hero-dlg header button{all:unset;cursor:pointer;font-size:22px;line-height:1;padding:0 4px;color:#5d6b78}' +
      '#hero-dlg .hd-st{font-size:12px;color:#5d6b78;align-self:center}#hero-dlg .hd-st.ok{color:#2f6e4b}#hero-dlg .hd-st.err{color:#a8321f}' +
      '#hero-dlg .hd-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;flex:1;min-height:0;overflow:auto}' +
      '@media (max-width:900px){#hero-dlg .hd-g{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      '#hero-dlg .hd-c{display:flex;flex-direction:column;min-height:240px;border-right:1px solid #eef1f3;padding:10px 12px}#hero-dlg .hd-c:last-child{border-right:0}#hero-dlg .hd-c.fo{background:#fffaf0}' +
      '#hero-dlg .hd-cc{flex:1;overflow:auto}' +
      '#hero-dlg h4{margin:0 0 8px;font-size:13px;display:flex;align-items:center;gap:4px}#hero-dlg h4 i{font-style:normal;font-size:11px;color:#fff;background:#8a97a3;border-radius:8px;padding:0 6px;margin-left:auto}' +
      '#hero-dlg .hd-c[data-s=ic] h4 i{background:#c0412c}#hero-dlg .hd-c[data-s=pd] h4 i{background:#c98a1c}#hero-dlg .hd-c[data-s=av] h4 i{background:#d27b1c}#hero-dlg .hd-c[data-s=nt] h4 i{background:#4a7ea6}' +
      '#hero-dlg ul,#hero-dlg ol{margin:0;padding:0;list-style:none;display:grid;gap:6px}#hero-dlg ol{counter-reset:q}#hero-dlg ol li{counter-increment:q}#hero-dlg ol li p::before{content:"(" counter(q) ") ";font-weight:700;color:#5d6b78}' +
      '#hero-dlg li{display:flex;gap:7px;align-items:flex-start;border-left:3px solid #d5dbe1;padding:3px 0 3px 8px}#hero-dlg li input{margin-top:3px;flex:none;cursor:pointer}' +
      '#hero-dlg li.ok p{text-decoration:line-through;color:#8a97a3}#hero-dlg li.u{border-color:#c0412c}' +
      '#hero-dlg .hd-c[data-s=ic] li{border-color:#e07a66}#hero-dlg .hd-c[data-s=pd] li,#hero-dlg .hd-c[data-s=av] li{border-color:#e9b25c}#hero-dlg .hd-c[data-s=nt] li{border-color:#8fb3cf}' +
      '#hero-dlg li p{margin:0}#hero-dlg li small{color:#5d6b78;font-size:11px}#hero-dlg .hd-v{margin:0;color:#8a97a3;font-size:12px}' +
      '#hero-dlg .hd-sub{margin-bottom:10px}#hero-dlg .hd-sub>b{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#5d6b78;margin-bottom:4px}#hero-dlg .hd-sub>p{margin:0;font-size:12.5px;text-align:justify}' +
      '#hero-dlg header .hd-nv{font:600 12px system-ui,sans-serif;padding:5px 10px;border-radius:7px;background:#1f4f6b;color:#fff;align-self:center}#hero-dlg header .hd-nv[aria-expanded=true]{background:#5d6b78}' +
      '#hero-dlg .hd-novo{display:flex;gap:6px;align-items:center;padding:10px 16px;border-bottom:1px solid #e3e8ec;background:#f6f8fa}#hero-dlg .hd-novo select,#hero-dlg .hd-novo input{padding:6px 8px;border:1px solid #d5dbe1;border-radius:7px;font:inherit;background:#fff}' +
      '#hero-dlg .hd-novo input{flex:1;min-width:0}#hero-dlg .hd-novo button{all:unset;cursor:pointer;padding:6px 12px;border-radius:7px;background:#1f4f6b;color:#fff;font:600 12px system-ui,sans-serif}#hero-dlg .hd-novo .hd-cx{background:none;color:#5d6b78;text-decoration:underline}' +
      '#hero-dlg .hd-inc{display:flex;gap:4px;margin-top:8px}#hero-dlg .hd-inc input{flex:1;min-width:0;padding:5px 7px;border:1px solid #d5dbe1;border-radius:7px;font:inherit}' +
      '#hero-dlg .hd-inc button{all:unset;cursor:pointer;width:28px;text-align:center;border-radius:7px;background:#1f4f6b;color:#fff;font-weight:700}' +
      '#hero-dlg footer{padding:8px 14px;color:#8a97a3;font-size:11px}' +
      '.hero-col-oculta{display:none!important}.hero-col-oculta~*{max-width:100%!important;flex:1 1 100%!important;width:100%!important}' +
      '#hero-col-btn{position:fixed;left:50px;bottom:10px;z-index:2147483000;all:unset;position:fixed;left:50px;bottom:10px;cursor:pointer;padding:5px 10px;border-radius:16px;background:#1f4f6b;color:#fff;font:600 11.5px system-ui,Segoe UI,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.25)}' +
      '#hero-col-btn:hover{background:#163a50}' +
      '#hero-modo-btn{all:unset;position:fixed;left:50px;bottom:44px;z-index:2147483000;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:16px;background:#fff;color:#1f4f6b;border:1px solid #c9d6e0;font:600 11.5px system-ui,Segoe UI,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.18)}' +
      '#hero-modo-btn i{width:24px;height:13px;border-radius:7px;background:#2e7d32;position:relative;flex:none}#hero-modo-btn i::after{content:"";position:absolute;top:2px;left:13px;width:9px;height:9px;border-radius:50%;background:#fff;transition:left .15s}' +
      '#hero-modo-btn.off{color:#66737f}#hero-modo-btn.off i{background:#b7c2cb}#hero-modo-btn.off i::after{left:2px}#hero-modo-btn:focus-visible{outline:2px solid #1a7fc0;outline-offset:2px}' +
      '#hero-etq-btn{all:unset;position:fixed;left:50px;bottom:74px;z-index:2147483000;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:16px;background:#fff;color:#1f4f6b;border:1px solid #c9d6e0;font:600 11px/1.2 system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.12)}' +
      '#hero-etq-btn i{width:22px;height:12px;border-radius:6px;background:#2e7d32;position:relative;flex:none}#hero-etq-btn i::after{content:"";position:absolute;top:2px;left:12px;width:8px;height:8px;border-radius:50%;background:#fff;transition:left .15s}' +
      '#hero-etq-btn.off{color:#66737f}#hero-etq-btn.off i{background:#b7c2cb}#hero-etq-btn.off i::after{left:2px}#hero-etq-btn:focus-visible{outline:2px solid #1a7fc0;outline-offset:2px}';
    (document.head || document.documentElement).appendChild(st);
  }
  var RE_CAB1 = new RegExp('\\b([A-Z][A-Za-z]{1,13})\\s+' + CNJ + '[^\\[]{0,24}?-\\s*\\[');
  function ehCabecalho(el) {
    for (var e = el, i = 0; e && i < 3; e = e.parentElement, i++) { var t = (e.textContent || '').slice(0, 260); if (RE_CAB1.test(t) && t.length < 260) return e; }
    return null;
  }
  /* 0.41 · cabeçalho do processo aberto no painel do PJe (à direita da lista): os mesmos botões de sinalização */
  function sinaisCabecalho() {
    if (!LISTA || !document.body || modoDesligado()) { var v = document.getElementById('hero-sinais-cab'); if (v && modoDesligado()) v.remove(); return; }
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (x) { RE.lastIndex = 0; return RE.test(x.nodeValue) ? 1 : 3; } }), n, alvo = null, c = 0;
    while ((n = w.nextNode()) && c < 300 && !alvo) { c++; var el = n.parentElement; if (!el || el.closest('.muta-selos') || el.closest('input[type="checkbox"]')) continue; var h = ehCabecalho(el); if (h && !(h.querySelector && h.querySelector('input[type="checkbox"]'))) alvo = { el: el, numero: numeros(n.nodeValue)[0] }; }
    var box = document.getElementById('hero-sinais-cab');
    if (!alvo || !alvo.numero) { if (box) box.remove(); return; }
    var k = alvo.numero.replace(/\D/g, ''), r = ENR.dados[k];
    if (!r && !(ENR.pedidos[k] && Date.now() - ENR.pedidos[k] < 120e3)) { ENR.pedidos[k] = Date.now(); pedirSelos([k], {}); }
    if (!r && !ENR.t) return;
    cssSelos();
    var E = window.MutaEtiquetas, rr = r && E ? E.preparar(Object.assign({ _k: k }, r)) : null;
    var html = equipeHtml(rr, (alvo.el.parentElement || alvo.el).textContent) + ((rr ? sinaisHtml(k, rr) : '') || botaoVazio(k));
    if (!box || box.getAttribute('data-k') !== k || !box.isConnected) { if (box) box.remove(); box = document.createElement('span'); box.id = 'hero-sinais-cab'; box.className = 'muta-selos hero-autos'; box.setAttribute('data-k', k); alvo.el.insertAdjacentElement('afterend', box); }
    if (box.getAttribute('data-sig') !== html) { box.setAttribute('data-sig', html); box.innerHTML = ' ' + html + ' '; }
  }
  /* sem sinalização: um botão discreto que abre o quadro para incluir pendência, intercorrência ou nota */
  function botaoVazio(k) { return '<button type="button" class="hs hs-vz" data-hero-sin="pd" data-hero-k="' + k + '" title="Sinalizações: nenhuma. Clique para incluir pendência, intercorrência ou nota">' + ico('sino', 15) + '</button>'; }
  /* 0.41 · processos aguardando sessão: quem minutou e quem corrigiu, na faixa do topo do cartão */
  function aguardandoSessao(r, texto) { return /aguardando\s+(a\s+)?sess[ãa]o/i.test(((r && r.tarefa) || '') + ' ' + (texto || '').slice(0, 1500) + ' ' + tarefaAberta()); }
  function equipeHtml(r, texto) {
    if (!r || !aguardandoSessao(r, texto) || !(r.servidor || r.corretor)) return '';
    var nm = function (x) { return String(x || '').split(/\s+/)[0]; };
    return '<span class="hs-eq" title="Minuta: ' + escS(r.servidor || '—') + ' · Correção: ' + escS(r.corretor || '—') + '">' +
      (r.servidor ? '<span><i>M</i>' + escS(nm(r.servidor)) + '</span>' : '') + (r.corretor ? '<span><i>C</i>' + escS(nm(r.corretor)) + '</span>' : '') + '</span>';
  }
  function cartoesLista() {
    if (!LISTA || !document.body || document.getElementById('divTimeLine')) return [];
    /* 0.41: com um só processo na lista (e o mesmo aberto à direita), o cartão é o bloco com a caixa de seleção */
    var umSo = numeros((document.body.textContent || '').slice(0, 500000)).length < 2;
    var out = [], vistos = [], c = 0, n;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (x) { RE.lastIndex = 0; return RE.test(x.nodeValue) ? 1 : 3; } });
    while ((n = w.nextNode()) && c < 500) {
      c++;
      var el = n.parentElement; if (!el || (el.closest && (el.closest(FORA) || el.closest('.muta-selos')))) continue;
      var nn = numeros(n.nodeValue); if (nn.length !== 1) continue;
      /* o cabeçalho do processo aberto ("ApCiv 5001… - [Tarefa]") não é cartão da lista */
      if (ehCabecalho(el)) continue;
      /* 0.49.1: número citado dentro de outro cartão (etiqueta "CONEXO 0001006-…", partes etc.) não é cartão: vale o primeiro número do bloco com uma só caixa de seleção */
      if (!umSo) { var bl = null; for (var eb = el, ib = 0; eb && eb !== document.body && ib < 12; eb = eb.parentElement, ib++) { var cks = eb.querySelectorAll ? eb.querySelectorAll('input[type="checkbox"]').length : 0; if (cks === 1) { bl = eb; } else if (cks > 1) break; }
        if (bl && numeros((bl.textContent || '').slice(0, 8000))[0] !== nn[0]) continue; }
      var card = null;
      if (umSo) {
        for (var e1 = el, i1 = 0; e1 && e1 !== document.body && i1 < 10; e1 = e1.parentElement, i1++) {
          if (e1.querySelector && e1.querySelector('input[type="checkbox"]')) { var rc = e1.getBoundingClientRect(); if (rc.height > 0 && rc.height < 420 && rc.width < 700) card = e1; break; }
        }
        /* sobe até o cartão inteiro (com a faixa de ícones do topo): pai baixo, estreito e com uma só caixa de seleção */
        for (var i2 = 0; card && card.parentElement && card.parentElement !== document.body && i2 < 4; i2++) {
          var pa = card.parentElement, rp = pa.getBoundingClientRect();
          var extra = (pa.textContent || '').replace(/\s+/g, '').length - (card.textContent || '').replace(/\s+/g, '').length;
          if (rp.height >= 420 || rp.width >= 700 || extra > 14 || rp.height > card.getBoundingClientRect().height + 80 || pa.querySelectorAll('input[type="checkbox"]').length !== 1 || ehCabecalho(pa)) break;
          card = pa;
        }
      } else for (var e = el, i = 0; e && e !== document.body && i < 12; e = e.parentElement, i++) {
        var ne = numeros((e.textContent || '').slice(0, 8000));
        /* 0.49.1: outro número dentro do cartão (etiqueta "CONEXO 0001006-…", por exemplo) não o divide: vale o bloco com uma só caixa de seleção que começa pelo número do cartão */
        if (ne.length === 1 || (ne[0] === nn[0] && e.querySelectorAll && e.querySelectorAll('input[type="checkbox"]').length === 1 && e.getBoundingClientRect().height < 420)) card = e; else break;
      }
      if (!card || vistos.indexOf(card) >= 0) continue;
      vistos.push(card); out.push({ el: card, numero: nn[0], k: nn[0].replace(/\D/g, ''), tn: n });
    }
    return out;
  }
  /* 0.31 · uma linguagem por família de informação (pedido do gestor, 21/11/2026):
     classificação (seção, assunto, subassunto, especificidade, tipo de caso) = chips suaves índigo com ícone;
     estado atual (etapa, tarefa, designação, trilha, sinalizações) = pílula de etapa com ponto de cor + avatares;
     movimentação = linha de lista, texto cinza e data à direita; próxima providência = aviso com ícone em ladrilho;
     etiquetas sugeridas = contorno tracejado. */
  function etapaCls(et) { return /^Assinada|^Liberado/.test(et) ? 'ok' : /assinatura/i.test(et) ? 'as' : /libera/i.test(et) ? 'li' : /corre/i.test(et) ? 'co' : /minuta/i.test(et) ? 'mi' : 'tr'; }
  function selosHtml(r, cat, texto) {
    var E = window.MutaEtiquetas; if (!E || !r) return '';
    r = E.preparar(r); var h = [], et = E.etapa(r), txt = nrm(texto || '');
    /* classificação */
    var cl = [], chip = function (ic, t, tit, cls) { return '<span class="hf-c' + (cls ? ' ' + cls : '') + '" title="' + escS(tit) + '">' + ico(ic, 11) + escS(t) + '</span>'; };
    if (r.secao) cl.push(chip('secao', r.secao, 'Seção competente', 'hf-c-s'));
    if (r.assunto) cl.push(chip('etiqueta', r.assunto, 'Assunto'));
    (r.subassuntos || []).slice(0, 3).forEach(function (x) { cl.push(chip('camadas', x, 'Subassunto (DataJud)', 'hf-c-o')); });
    if (r.especificidade) cl.push(chip('alvo', r.especificidade.length > 70 ? r.especificidade.slice(0, 68).replace(/\s+\S*$/, '') + '…' : r.especificidade, 'Especificidade: ' + r.especificidade, 'hf-c-o'));
    if (r.tipoCaso) cl.push('<span class="hf-c hf-c-t" title="Tipo de caso na triagem' + (r.tema && r.tema !== r.tipoCaso ? ': ' + escS(r.tema) : '') + '">' + ico('balanca', 11) + '<small>Tipo de caso</small>' + escS(r.tipoCaso) + '</span>');
    /* o que já está no cartão (assunto na linha azul, seção como etiqueta) não se repete */
    cl = cl.filter(function (x) { var t = nrm(x.replace(/<small>[^<]*<\/small>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')); return t && txt.indexOf(t) < 0; });
    if (cl.length) h.push('<div class="hf hf-cls">' + cl.join('') + '</div>');
    /* estado atual: frase em gerúndio ("Aguardando contrarrazões", "Minutando · José"), com os dias */
    var cmt = (CMTL.d && CMTL.d[r._k]) || null, st = E.estado ? E.estado(r, { assinar: cmt }) : null;
    if (st) {
      var icS = { ag: 'ampulheta', an: 'lapis', ur: 'raio', as: 'lapis', so: 'pausa', ok: 'check' }[st.k] || 'relogio';
      h.push('<div class="hf hf-st hf-st-' + st.k + '" title="Estado atual' + (et ? ' · etapa no gabinete: ' + escS(et) : '') + (r.tarefa ? ' · tarefa no PJe: ' + escS(r.tarefa) : '') + '"><span class="hf-si">' + ico(icS, 11) + '</span><b>' + escS(st.v) + '</b><span class="hf-sc">' + escS(st.c) + '</span>' + (st.d != null ? '<time>há ' + st.d + ' d</time>' : '') + '</div>');
    }
    /* designação, trilha e sinalizações: só os ícones */
    var es = [];
    var pes = function (nome, rot, cls) { return '<span class="m-pes ' + cls + '" title="' + rot + ': ' + escS(nome) + '"><i>' + escS(E.iniciais(nome)) + '</i><span><small>' + rot + '</small><b>' + escS(String(nome).split(/\s+/)[0]) + '</b></span></span>'; };
    if (r.servidor) es.push(pes(r.servidor, 'Minuta', 'm-pes-m'));
    if (r.corretor) es.push(pes(r.corretor, 'Correção', 'm-pes-c'));
    if (r.servidor || r.corretor || r.minutado) {
      var br = function (x) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(x || ''); return m ? m[3] + '/' + m[2] : (x || ''); };
      var passo = function (ok, rot, data) { var nm = { 'Min.': 'Minutado', 'Corr.': 'Corrigido', 'Lib.': 'Liberado' }[rot] || rot, ic = { 'Min.': 'lapis', 'Corr.': 'check', 'Lib.': 'enviar' }[rot];
        return '<i class="tp' + (ok ? ' ok' : '') + '" title="' + nm + (ok ? (data ? ' em ' + escS(br(data)) : '') : ': pendente') + '">' + ico(ic, 11) + '</i>' + (ok && data && rot === 'Min.' ? '<small class="ok">' + escS(br(data)) + '</small>' : ''); };
      es.push('<span class="m-trilha" title="Trilha de produção">' + passo(!!r.minutado, 'Min.', r.minutado) + '<b></b>' + passo(!!r.corrigido, 'Corr.', r.corrigidoEm) + '<b></b>' + passo(!!(r.liberado || r.enviado), 'Lib.', r.liberadoEm) + '</span>');
    }
    r._falta = cat ? E.faltando(r, cat, texto) : [];
    /* as sinalizações não entram no corpo: vão para a faixa do topo do cartão (aplicarSelos) */
    (ENR.sin = ENR.sin || {})[r._k] = sinaisHtml(r._k, r, { semPd: true });
    if (es.length) h.push('<div class="hf hf-ic">' + es.join('') + '</div>');
    /* pendências recolhíveis no próprio cartão: marcar resolve na ficha */
    var pdT = (r.pendT && r.pendT.length ? r.pendT : r.pend) || [];
    if (pdT.length) {
      var abertas = pdT.filter(function (l) { return !/^✓/.test(l); }).length, res = pdT.length - abertas;
      h.push('<details class="hf-pd"' + (PDA[r._k] ? ' open' : '') + ' data-hero-pd="' + r._k + '"><summary>' + ico('alfinete', 11) + '<b>Pendências</b>' + (abertas ? '<i>' + abertas + '</i>' : '') + (res ? '<small>' + res + ' resolvida' + (res > 1 ? 's' : '') + '</small>' : '') + '</summary><ul>' +
        pdT.map(function (l, i) { var ok = /^✓/.test(l), tx = String(l).replace(/^✓\s*/, ''), pp = tx.split(/\s*·\s*/);
          return '<li class="' + (ok ? 'ok' : '') + '"><label><input type="checkbox" data-hero-pck="' + r._k + '" data-i="' + i + '"' + (ok ? ' checked' : '') + '><span>' + escS(pp[0]) + (pp.length > 1 ? '<small>' + escS(pp.slice(1).join(' · ')) + '</small>' : '') + '</span></label></li>'; }).join('') + '</ul></details>');
    }
    /* próxima providência */
    if (r.proxima) h.push('<div class="hf hf-px"><span class="hf-pi">' + ico('enviar', 12) + '</span><span class="hf-pt"><small>Próxima providência</small>' + escS(r.proxima) + '</span></div>');
    /* etiquetas sugeridas pela triagem do app e pelo catálogo, que ainda não estão no cartão: o clique copia (o PJe não é alterado) */
    var tem = nrm((r.etqPje || '') + ' ' + (texto || '')), sg = [];
    (r.etqTri || []).concat((r._falta || []).map(function (x) { return { e: x.nome, por: 'catálogo do gabinete' + (x.descricao ? ': ' + x.descricao : '') }; })).forEach(function (x) {
      if (!x || !x.e || tem.indexOf(nrm(x.e)) >= 0 || sg.some(function (y) { return nrm(y.e) === nrm(x.e); })) return; sg.push(x);
    });
    if (sg.length) {
      var chips = sg.slice(0, 8).map(function (x) { var c = E.categoriaDe ? E.categoriaDe(x.e, ENR.cat) : null;
        return '<span class="m-sg" style="--hc:' + escS((c && c.cor) || '#546e7a') + '" data-muta-copia="' + escS(x.e) + '" title="Sugerida: ' + escS(x.por || 'triagem') + ' · clique para copiar">+ ' + escS(x.e) + '</span>'; });
      h.push('<div class="m-sgs"><small>Sugeridas</small>' + chips.join('') + (sg.length > 1 ? '<span class="m-sg m-sg-t" data-muta-copia="' + escS(sg.map(function (x) { return x.e; }).join(', ')) + '" title="Copia todas as sugeridas, separadas por vírgula">copiar ' + sg.length + '</span>' : '') + '</div>');
    }
    return h.join('');
  }
  function pedirSelos(ks, textos) {
    if (ENR.pedindo || !ks.length) return; ENR.pedindo = true;
    try {
      /* textos: o que o cartão mostra (classe, partes, tarefa, prioridade, etiquetas), para o registro de chegadas do gestor */
      chrome.runtime.sendMessage({ tipo: 'muta-resumos', cnjs: ks, lista: true, textos: textos || {}, tarefa: tarefaAberta() }).then(function (r) {
        ENR.pedindo = false; ENR.t = Date.now();
        if (!r || r.erro) { ENR.erro = r && r.erro || 'sem resposta'; return; }
        ENR.erro = ''; Object.keys(r.resumos || {}).forEach(function (k) { ENR.dados[k] = r.resumos[k]; }); ENR.cat = r.catalogo; ENR.cfg = r.cfg; agendarSelos();
      }, function () { ENR.pedindo = false; });
    } catch (e) { ENR.pedindo = false; }
  }
  /* nome da tarefa aberta na lista (o item selecionado na árvore de tarefas ou o título da página) */
  function tarefaAberta() {
    var el = document.querySelector('[aria-selected="true"] .nome-tarefa, .tarefa-selecionada, li.active .nome, [class*="tarefa"][class*="selec"], [aria-current="page"]');
    var t = el ? el.textContent : '';
    return (t || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  function topoSinais(c, sh) {
    /* o hospedeiro é o bloco do cartão inteiro (com a faixa do topo), nunca o link do número */
    var host = c.el;
    for (var u = 0; u < 6 && host.parentElement && (/^(A|SPAN|B|STRONG|LABEL)$/.test(host.tagName) || host.getBoundingClientRect().height < 80) && numeros((host.parentElement.textContent || '').slice(0, 8000)).length === 1 && !(host.querySelector('input[type="checkbox"]') && host.getBoundingClientRect().height >= 80); u++) host = host.parentElement;
    var tp = null;
    Array.prototype.forEach.call(document.querySelectorAll('.hero-sin-topo[data-k="' + c.k + '"]'), function (x) { if (x.parentElement === host && !tp) tp = x; else x.remove(); });
    if (!sh) { if (tp) tp.remove(); return; }
    if (!tp) { tp = document.createElement('div'); tp.className = 'muta-selos hero-sin-topo'; tp.setAttribute('data-k', c.k); if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.insertBefore(tp, host.firstChild); }
    if (tp.getAttribute('data-sig') !== sh) { tp.setAttribute('data-sig', sh); tp.innerHTML = ' ' + sh + ' '; }
  }
  function aplicarSelos() {
    if (!LISTA) return;
    var C = cartoesLista(); if (!C.length) { try { sinaisCabecalho(); } catch (e) {} return; }
    cssSelos(); try { botaoModo(); botaoEtq(); } catch (e) {}
    /* modo HERO desligado: nada nos cartões e as etiquetas voltam ao desenho do PJe */
    if (modoDesligado()) { limparModo(); try { botaoColuna(C); } catch (e) {} return; }
    /* 0.48 · etiquetas personalizadas: liga/desliga para todos, no botão da lista (etqLigadas) */
    var etq = etqLigadas();
    if (etq) C.forEach(function (c) { try { estilizarEtiquetas(c.el); } catch (e) {} });
    else if (document.querySelector('.hero-etq')) limparEtiquetas();
    if (ENR.cfg && ENR.cfg.selos === false) { Array.prototype.forEach.call(document.querySelectorAll('.muta-selos'), function (x) { x.remove(); }); return; }
    var ks = C.map(function (c) { return c.k; });
    /* cada número é pedido no máximo uma vez a cada 2 minutos (o que o servidor não devolver não é pedido em laço) */
    var agora = Date.now(), novos = ks.filter(function (k) { return !ENR.pedidos[k] || agora - ENR.pedidos[k] > 120e3; });
    if (novos.length) {
      var tx = {}; C.forEach(function (c) { if (novos.indexOf(c.k) >= 0) tx[c.k] = (c.el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 700); });
      novos.forEach(function (k) { ENR.pedidos[k] = agora; }); pedirSelos(ks, tx);
    }
    cssSelos();
    try { botaoColuna(C); } catch (e) {}
    /* 0.36 · cartões e etiquetas do HERO ficam no modo em desenvolvimento (sino › Prazos); fora dele, só os ícones de sinalização */
    var dev = emDesenvolvimento();
    C.forEach(function (c) {
      var r = ENR.dados[c.k];
      /* sem ficha no servidor (depois da resposta): só o botão discreto, para registrar */
      if (!r) { if (ENR.t && Date.now() - (ENR.pedidos[c.k] || 0) < 600e3) topoSinais(c, botaoVazio(c.k)); return; }
      var box = c.el.querySelector('.muta-selos:not(.hero-sin-topo)');
      var texto = ((c.el.textContent || '').replace(box ? box.textContent : '', '')).slice(0, 4000); (ENR.textos = ENR.textos || {})[c.k] = texto;
      var html = '';
      if (dev) html = selosHtml(Object.assign({ _k: c.k }, r), ENR.cat, texto);
      else { var E = window.MutaEtiquetas, rr = E.preparar(Object.assign({ _k: c.k }, r)); rr._falta = ENR.cat ? E.faltando(rr, ENR.cat, texto) : []; (ENR.sin = ENR.sin || {})[c.k] = sinaisHtml(c.k, rr); }
      if (!html) { if (box) box.remove(); }
      else if (!box || box.getAttribute('data-sig') !== html) {
        if (!box) { box = document.createElement('div'); box.className = 'muta-selos'; pontoBloco(ancora(c), c.el).insertAdjacentElement('afterend', box); }
        box.setAttribute('data-sig', html); box.innerHTML = ' ' + html + ' '; /* espaços nas pontas: o texto do bloco não cola no número do processo */
      }
      /* botões de sinalização na faixa do topo do cartão (onde o PJe põe datas e ícones); sem sinalização, o botão discreto;
         aguardando sessão, também quem minutou e quem corrigiu */
      var rp = window.MutaEtiquetas ? window.MutaEtiquetas.preparar(Object.assign({ _k: c.k }, r)) : r;
      topoSinais(c, (dev ? '' : equipeHtml(rp, texto)) + ((ENR.sin || {})[c.k] || botaoVazio(c.k)));
    });
    diag(C);
    try { sinaisCabecalho(); } catch (e) {}
    try { quadroCmt(); } catch (e) {}
  }
  /* os selos vão logo abaixo da linha do número do processo: o cartão do PJe tem altura limitada e recolhe o fim */
  function ancora(c) {
    /* sobe enquanto o pai ainda é só a linha do número (com classe, ícones de copiar etc.) */
    var e = c.tn.parentElement, lim = (c.tn.nodeValue || '').trim().length + 40;
    for (var i = 0; e && e.parentElement && e.parentElement !== c.el && i < 6; i++) {
      if ((e.parentElement.textContent || '').replace(/\s+/g, ' ').trim().length > lim) break;
      e = e.parentElement;
    }
    return e && e !== c.el ? e : (c.el.firstElementChild || c.el);
  }
  /* o bloco não pode entrar numa linha flexível ou grade (vira uma coluna estreita ao lado do número):
     sobe até o ancestral cujo pai empilha os filhos na vertical */
  function pontoBloco(a, card) {
    var e = a;
    for (var i = 0; e && e.parentElement && e !== card && i < 8; i++) {
      var ps = getComputedStyle(e.parentElement), flexLinha = /flex/.test(ps.display) && !/column/.test(ps.flexDirection), grade = /grid/.test(ps.display);
      if (!flexLinha && !grade) return e;
      if (e.parentElement === card) return e;
      e = e.parentElement;
    }
    return e || a;
  }
  /* diagnóstico: o que o leitor achou na lista (console e quadro de cima), para conferir quando os selos não aparecem */
  var DIAG = '';
  function diag(C) {
    var com = C.filter(function (c) { return ENR.dados[c.k]; }).length, x = C.length + '/' + com + '/' + (ENR.erro || '') + '/' + document.querySelectorAll('.muta-selos').length;
    if (x === DIAG) return; DIAG = x;
    var o = { cartoes: C.length, comFicha: com, selos: document.querySelectorAll('.muta-selos').length, erro: ENR.erro || '', exemplo: C[0] ? (C[0].el.textContent || '').replace(/\s+/g, ' ').slice(0, 160) : '' };
    try { console.info('[HERO18810] lista do PJe', o); } catch (e) {}
    try { window.parent.postMessage({ hero18810: 'diag', o: o }, '*'); } catch (e) {}
  }
  /* ---------- sinalizações: ícones com contagem; o clique abre o quadro com avisos, intercorrências, pendências e notas ---------- */
  function sinaisDe(r) {
    var E = window.MutaEtiquetas, cfg = ENR.cfg || (E && E.CFG) || {}; r = E.preparar(Object.assign({}, r));
    var av = [];
    if (r.dias != null && r.dias >= (cfg.tarefaDias || 30)) av.push(r.dias + ' dias na tarefa' + (r.tarefa ? ' (' + r.tarefa + ')' : ''));
    if (/intempest/i.test(r.tempest || '')) av.push('Tempestividade: ' + r.tempest);
    if (/nao recolhido|sem comprovante|a menor|tesouro/i.test((r.preparo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) av.push('Preparo: ' + r.preparo);
    if (/irregular/i.test(r.repres || '')) av.push('Representação: ' + r.repres);
    if (/aguardando|vista a abrir/i.test(r.mpfSit || '')) av.push('MPF: ' + r.mpfSit);
    if (r.meta) av.push('Meta do CNJ'); if (r.sobr) av.push('Sobrestado'); if (r.sens) av.push('Caso sensível');
    (r._falta || []).forEach(function (x) { av.push('Etiqueta a incluir no PJe: ' + x.nome + (x.descricao ? ' (' + x.descricao + ')' : '')); });
    /* 0.49: avisos incluídos pela equipe (triagem.Avisos), os em aberto */
    (r.avM || []).forEach(function (l) { av.push(String(l).replace(/\s*·\s*[^·]{2,40}?\s*·\s*\d{2}\/\d{2}(?:\/\d{4})?(?: \d{2}:\d{2})?(?:\s*·\s*tr-[a-z0-9-]+)?(?:\s*·\s*ed\. [^·]{2,40}? \d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?)?$/, '')); });
    return { r: r, urg: r.urgPend ? ['Urgência não apreciada' + (r.urg ? ': ' + r.urg : '') + (r.urgDias != null ? ' · há ' + r.urgDias + ' dia(s)' : '') + (r.urgNivel ? ' · ' + r.urgNivel : '')] : [],
      av: av, ic: r.ic || [], pd: r.pend || [], nt: r.notas || [] };
  }
  var SIN = [['urg', 'ampulheta', 'Urgência', 'al'], ['av', 'sino', 'Avisos', 'av'], ['ic', 'triangulo', 'Intercorrências', 'al'], ['pd', 'alfinete', 'Pendências', 'av'], ['nt', 'nota', 'Notas', 'mu']];
  function ico(k, n) { var E = window.MutaEtiquetas; return E && E.svg ? E.svg(k, n) : ''; }
  function sinaisHtml(k, r, op) {
    if (!k) return ''; var S0 = sinaisDe(r), h = '';
    SIN.forEach(function (x) { var n = S0[x[0]].length; if (!n || (op && op.semPd && x[0] === 'pd')) return;
      h += '<button type="button" class="hs hs-' + x[3] + '" data-hero-sin="' + x[0] + '" data-hero-k="' + k + '" title="' + x[2] + ': ' + escS(S0[x[0]].slice(0, 3).join(' | ')) + (n > 3 ? ' …' : '') + ' — clique para ver">' + ico(x[1], 15) + '<b>' + n + '</b></button>'; });
    return h;
  }
  function linhaSin(l) {
    var p = String(l).split(/\s*·\s*/), m = /^\d{2}\/\d{2}\/\d{4}/.test(p[0]);
    var tx = m ? p.slice(2).join(' · ') || p[1] : p[0], meta = m ? [p.length > 2 ? p[1] : '', p[0]] : p.slice(1);
    return '<li><p>' + escS(tx) + '</p>' + (meta.filter(Boolean).length ? '<small>' + escS(meta.filter(Boolean).join(' · ')) + '</small>' : '') + '</li>';
  }
  /* quadro: Avisos | Intercorrências | Pendências | Notas (síntese e questões) lado a lado; marcar resolve e o campo inclui, na ficha */
  function itemSin(l, campo, i) {
    var ok = /^✓/.test(l), txt = String(l).replace(/^✓\s*/, ''), p = txt.split(/\s*·\s*/), dt = /^\d{2}\/\d{2}\/\d{4}/.test(p[0]);
    var corpo = dt ? p.slice(2).join(' · ') || p[1] : p[0], meta = (dt ? [p.length > 2 ? p[1] : '', p[0]] : p.slice(1)).filter(Boolean).join(' · ');
    return '<li class="' + (ok ? 'ok' : '') + '">' + (campo !== 'nt' ? '<input type="checkbox" data-hd-ck="' + campo + '" data-hd-i="' + i + '"' + (ok ? ' checked' : '') + ' title="' + (ok ? 'Reabrir' : 'Marcar como resolvida') + '">' : '') +
      '<div><p>' + escS(corpo) + '</p>' + (meta ? '<small>' + escS(meta) + '</small>' : '') + '</div></li>';
  }
  function dialogoSinais(k, foco) {
    var r = ENR.dados[k] || {};
    cssSelos();
    var E = window.MutaEtiquetas, S0 = sinaisDe(Object.assign({ _falta: E && ENR.cat ? E.faltando(E.preparar(Object.assign({}, r)), ENR.cat, (ENR.textos || {})[k] || (autosDigitais() ? (document.body.innerText || '').slice(0, 20000) : '')) : [] }, r)), x = S0.r;
    var fmt = k.replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/, '$1-$2.$3.$4.$5.$6');
    var d = document.getElementById('hero-dlg'), novo = !d;
    if (!d) { d = document.createElement('div'); d.id = 'hero-dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); document.body.appendChild(d); }
    d.setAttribute('aria-label', 'Sinalizações do processo ' + fmt); d.setAttribute('data-k', k); d._foco = foco;
    var avT = r.avT || [], nAvM = (r.avM || []).length;
    var pend = (r.pendT && r.pendT.length ? r.pendT : r.pend || []), ic = (r.icT && r.icT.length ? r.icT : r.ic || []), nt = r.notas || [], qs = r.questoes || [];
    var abertas = function (L) { return L.filter(function (l) { return !/^✓/.test(l); }).length; };
    var col = function (id, ic0, tit, n, corpo, inc) { return '<section class="hd-c' + (foco === id ? ' fo' : '') + '" data-s="' + id + '"><h4>' + ic0 + ' ' + tit + ' <i>' + n + '</i></h4><div class="hd-cc">' + corpo + '</div>' +
      (inc ? '<form class="hd-inc" data-hd-inc="' + id + '"><input type="text" placeholder="' + inc + '" aria-label="' + inc + '"><button type="submit">+</button></form>' : '') + '</section>'; };
    var lista = function (L, campo, vz) { return L.length ? '<ul>' + L.map(function (l, i) { return itemSin(l, campo, i); }).join('') + '</ul>' : '<p class="hd-v">' + vz + '</p>'; };
    var avisos = S0.urg.map(function (u) { return '<li class="u"><div><p>' + escS(u) + '</p></div></li>'; }).join('') + S0.av.slice(0, S0.av.length - nAvM).map(function (a) { return '<li><div><p>' + escS(a) + '</p></div></li>'; }).join('') +
      avT.map(function (l, i) { return itemSin(l, 'av', i); }).join('');
    var notasCorpo = (x.sintese ? '<div class="hd-sub"><b>Síntese</b><p>' + escS(x.sintese) + '</p></div>' : '') +
      (qs.length ? '<div class="hd-sub"><b>Questões</b><ol>' + qs.map(function (q) { return '<li><p>' + escS(q.replace(/^\(?\d+[).]\s*/, '')) + '</p></li>'; }).join('') + '</ol></div>' : '') +
      '<div class="hd-sub"><b>Notas</b>' + lista(nt, 'nt', 'Nenhuma nota.') + '</div>';
    d.innerHTML = '<div class="hd-bx"><header><div><b>' + fmt + '</b><small>' + escS([E ? E.etapa(x) : '', x.servidor ? 'Minuta: ' + x.servidor : '', x.corretor ? 'Correção: ' + x.corretor : '', x.tarefa ? 'Tarefa: ' + x.tarefa : ''].filter(Boolean).join(' · ')) + '</small></div><span class="hd-st" id="hd-st"></span><button type="button" class="hd-nv" data-hd-novo aria-expanded="' + (d._novo ? 'true' : 'false') + '">+ Incluir</button><button type="button" data-hd-x aria-label="Fechar">×</button></header>' +
      /* 0.49: incluir aviso, intercorrência, pendência ou nota num só campo, no alto, com o seletor do tipo (como "Incluir nota" no prontuário) */
      (d._novo ? '<form class="hd-novo" data-hd-novo-f><select aria-label="Tipo">' + [['av', 'Aviso'], ['ic', 'Intercorrência'], ['pd', 'Pendência'], ['nt', 'Nota']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (d._tipo || (/^(av|ic|pd|nt)$/.test(foco || '') ? foco : 'pd')) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
        '<input type="text" maxlength="600" placeholder="Descreva e tecle Enter" aria-label="Texto"><button type="submit">Incluir</button><button type="button" class="hd-cx" data-hd-novo>cancelar</button></form>' : '') +
      '<div class="hd-g">' +
      col('av', ico('sino', 14), 'Avisos', S0.urg.length + S0.av.length, avisos ? '<ul>' + avisos + '</ul>' : '<p class="hd-v">Nenhum aviso.</p>') +
      col('ic', ico('triangulo', 14), 'Intercorrências', abertas(ic), lista(ic, 'ic', 'Nenhuma intercorrência.')) +
      col('pd', ico('alfinete', 14), 'Pendências', abertas(pend), lista(pend, 'pd', 'Nenhuma pendência.')) +
      col('nt', ico('nota', 14), 'Notas', nt.length, notasCorpo) +
      '</div><footer>Marcar resolve (✓) e "+ Incluir" acrescenta: grava na ficha do processo, com o seu login do painel. Esc fecha.</footer></div>';
    d._L = { av: avT, ic: ic, pd: pend, nt: nt };
    var nv = d.querySelector('.hd-novo input'); if (nv) nv.focus();
    if (novo) {
      var fechar = function () { d.remove(); document.removeEventListener('keydown', esc, true); };
      var esc = function (e) { if (e.key === 'Escape' && !(e.target && e.target.closest && e.target.closest('.hd-inc,.hd-novo'))) fechar(); };
      document.addEventListener('keydown', esc, true);
      d.addEventListener('click', function (e) {
        if (e.target === d || (e.target.closest && e.target.closest('[data-hd-x]'))) return fechar();
        var nb = e.target.closest && e.target.closest('[data-hd-novo]');
        if (nb) { var sl = d.querySelector('.hd-novo select'); if (sl) d._tipo = sl.value; d._novo = !d._novo; dialogoSinais(d.getAttribute('data-k'), d._foco); }
      });
      d.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('.hd-novo select')) d._tipo = e.target.value; });
      d.addEventListener('change', function (e) {
        var c = e.target; if (!c.dataset || !c.dataset.hdCk) return;
        var L = d._L[c.dataset.hdCk] || [], linha = L[Number(c.dataset.hdI)];
        gravarSinal(d.getAttribute('data-k'), { campo: c.dataset.hdCk, acao: c.checked ? 'resolver' : 'reabrir', linha: linha }, c.dataset.hdCk);
      });
      d.addEventListener('submit', function (e) {
        var f = e.target;
        if (f.hasAttribute && f.hasAttribute('data-hd-novo-f')) {
          e.preventDefault(); var tp = f.querySelector('select').value, tv = (f.querySelector('input').value || '').trim(); if (!tv) return;
          d._novo = false; d._tipo = tp; gravarSinal(d.getAttribute('data-k'), { campo: tp, acao: 'incluir', texto: tv }, tp); return;
        }
        if (!f.dataset || !f.dataset.hdInc) return; e.preventDefault();
        var t = f.querySelector('input'), v = (t.value || '').trim(); if (!v) return;
        gravarSinal(d.getAttribute('data-k'), { campo: f.dataset.hdInc, acao: 'incluir', texto: v }, f.dataset.hdInc);
      });
    }
    var f0 = d.querySelector('.hd-c.fo'); if (f0) f0.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function gravarSinal(k, pedido, foco) {
    var st = document.getElementById('hd-st'); if (st) { st.textContent = 'Gravando…'; st.className = 'hd-st'; }
    Array.prototype.forEach.call(document.querySelectorAll('#hero-dlg input,#hero-dlg button[type=submit]'), function (x) { x.disabled = true; });
    try {
      chrome.runtime.sendMessage(Object.assign({ tipo: 'muta-sinal', cnj: k }, pedido)).then(function (j) {
        if (!j || j.erro) { var s2 = document.getElementById('hd-st'); if (s2) { s2.textContent = 'Não gravou: ' + ((j && j.erro) || 'sem resposta'); s2.className = 'hd-st err'; } Array.prototype.forEach.call(document.querySelectorAll('#hero-dlg input,#hero-dlg button'), function (x) { x.disabled = false; }); return; }
        if (j.resumo) ENR.dados[k] = j.resumo;
        DIAG = ''; dialogoSinais(k, foco);
        var s3 = document.getElementById('hd-st'); if (s3) { s3.textContent = 'Gravado na ficha'; s3.className = 'hd-st ok'; }
        try { agendarSelos(); if (autosDigitais()) { AUT.t = 0; } } catch (e) {}
      }, function () { var s4 = document.getElementById('hd-st'); if (s4) { s4.textContent = 'Recarregue a página (a extensão foi atualizada).'; s4.className = 'hd-st err'; } });
    } catch (e) { if (st) { st.textContent = 'Recarregue a página.'; st.className = 'hd-st err'; } }
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-hero-sin]'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); dialogoSinais(b.getAttribute('data-hero-k'), b.getAttribute('data-hero-sin'));
  }, true);
  /* cabeçalho dos autos digitais: os mesmos ícones ao lado do número do processo */
  var AUT = { k: '', t: 0 };
  function sinaisAutos(numero) {
    if (semTela() || !autosDigitais() || !numero) return;
    var k = numero.replace(/\D/g, ''); if (k.length !== 20) return;
    var pintar = function () {
      var r = ENR.dados[k]; if (!r && !AUT.ok) return;
      cssSelos();
      var alvo = null; for (var i = 0; i < CABECALHOS.length && !alvo; i++) { var el = document.querySelector(CABECALHOS[i]); if (el && (el.textContent || '').indexOf(numero) >= 0) alvo = el; }
      /* sem cabeçalho conhecido: o primeiro texto com o número no alto da página */
      if (!alvo) { var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, c = 0; while ((n = w.nextNode()) && c < 4000 && !alvo) { c++; if ((n.nodeValue || '').indexOf(numero) < 0) continue; var pe = n.parentElement; if (!pe || pe.closest('.muta-selos,#hero-dlg')) continue; var rc = pe.getBoundingClientRect(); if (rc.height > 0 && rc.top < 220) alvo = pe; } }
      if (!alvo) return;
      var box = document.getElementById('hero-sinais-autos');
      var E = window.MutaEtiquetas, et = E && r ? E.etapa(E.preparar(Object.assign({}, r))) : '';
      var rr = r && E ? E.preparar(Object.assign({}, r)) : null;
      var html = (et ? '<span class="m-et">' + escS(et) + '</span>' : '') + equipeHtml(rr, document.title + ' ' + (alvo.textContent || '')) + ((r ? sinaisHtml(k, r) : '') || botaoVazio(k));
      if (!box) { box = document.createElement('span'); box.id = 'hero-sinais-autos'; box.className = 'muta-selos hero-autos'; alvo.insertAdjacentElement('afterend', box); }
      if (box.getAttribute('data-sig') !== html) { box.setAttribute('data-sig', html); box.innerHTML = html; }
    };
    if (ENR.dados[k] && AUT.k === k && Date.now() - AUT.t < 120e3) return pintar();
    AUT = { k: k, t: Date.now() };
    try { chrome.runtime.sendMessage({ tipo: 'muta-resumos', cnjs: [k], lista: false }).then(function (x) { AUT.ok = true; if (x && x.resumos) { Object.keys(x.resumos).forEach(function (q) { ENR.dados[q] = x.resumos[q]; }); ENR.cat = x.catalogo || ENR.cat; ENR.cfg = x.cfg || ENR.cfg; } pintar(); }, function () {}); } catch (e) {}
  }
  /* redesenho das etiquetas do PJe nos cartões: cada tipo (padrao/etiquetas-gabinete.json › categorias) com cor, estilo e ícone
     próprios, e os tipos mais importantes primeiro. Só muda a aparência; nada é gravado no PJe. */
  var RE_DATA = /\d{2}-\d{2}-\d{2}/;
  function chipsDo(card) {
    var out = [], L = card.querySelectorAll('span,a,div,button,label,li,mat-chip,small,b');
    for (var i = 0; i < L.length && out.length < 40; i++) {
      var el = L[i];
      if (el.closest('.muta-selos') || out.some(function (o) { return o.contains(el); })) continue;
      var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 80) continue;
      RE.lastIndex = 0; if (RE.test(t) || /^\d+\s*\/\s*\d+$/.test(t) || RE_DATA.test(t)) continue;
      var q = el.getBoundingClientRect(); if (q.height < 12 || q.height > 34 || q.width < 14 || q.width > 460) continue;
      var bg = ''; try { bg = getComputedStyle(el).backgroundColor; } catch (e) {}
      var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(bg || '');
      if (!m || (m[4] != null && Number(m[4]) < 0.2) || (+m[1] > 244 && +m[2] > 244 && +m[3] > 244)) continue;
      out.push(el);
    }
    return out;
  }
  function estilizarEtiquetas(card) {
    var E = window.MutaEtiquetas; if (!E || !E.categoriaDe || !etqLigadas()) return;
    var cats = (ENR.cat && ENR.cat.categorias && ENR.cat.categorias.length) ? ENR.cat.categorias : E.CATEGORIAS;
    chipsDo(card).forEach(function (el) {
      var nome = (el.textContent || '').replace(/\s+/g, ' ').replace(/\s*(×|✕|✖|close|clear|cancel)\s*$/i, '').trim(); if (!nome) return;
      var c = E.categoriaDe(nome, ENR.cat); if (!c) return;
      var sig = c.id + '|' + c.cor + '|' + nome; if (el.getAttribute('data-hero-etq') === sig) return;
      el.setAttribute('data-hero-etq', sig); el.setAttribute('data-hero-ic', c.icone || ''); el.title = c.nome + ' · ' + nome;
      el.classList.remove('hero-solido', 'hero-suave', 'hero-contorno'); el.classList.add('hero-etq', 'hero-' + (c.estilo || 'suave'));
      el.style.setProperty('--hc', c.cor || '#546e7a');
      /* APTO vira só o símbolo (círculo com visto); o nome volta ao passar o mouse */
      if (/^apto\b/i.test(nome)) { el.classList.add('hero-sym'); el.setAttribute('data-hero-sym', /conferir/i.test(nome) ? 'conf' : 'ok'); el.setAttribute('data-hero-ic', 'check'); el.setAttribute('aria-label', nome); }
      else { el.classList.remove('hero-sym'); el.removeAttribute('data-hero-sym'); }
      var rk = cats.map(function (x) { return x.id; }).indexOf(c.id); el.style.setProperty('order', String(rk < 0 ? 50 : rk));
    });
  }
  /* ---------- 0.34 · liga/desliga o modo HERO na própria lista (selos, sinalizações, sugeridas e redesenho das etiquetas) ----------
     Guarda em muta-prazos (o mesmo do sino › Prazos): selos e etqEstilo juntos. Vale para toda a equipe só neste navegador. */
  function emDesenvolvimento() { return !!(ENR.cfg && ENR.cfg.dev === true); }
  function limparEtiquetas() {
    Array.prototype.forEach.call(document.querySelectorAll('.hero-etq'), function (el) {
      el.classList.remove('hero-etq', 'hero-solido', 'hero-suave', 'hero-contorno', 'hero-sym');
      ['data-hero-etq', 'data-hero-ic', 'data-hero-sym'].forEach(function (a) { el.removeAttribute(a); });
      el.style.removeProperty('--hc'); el.style.removeProperty('order');
    });
  }
  /* 0.48 · etiquetas personalizadas do PJe (cor, estilo e ícone por tipo): cada usuário liga ou desliga (muta-prazos › etqPers);
     sem escolha, valem como antes — só no modo em desenvolvimento e com o redesenho ligado */
  function etqLigadas() { var c = ENR.cfg || {}; return c.etqPers === true || (c.etqPers !== false && c.dev === true && c.etqEstilo !== false); }
  function gravarPref(o) {
    ENR.cfg = Object.assign({}, ENR.cfg || {}, o);
    try { chrome.storage.local.get('muta-prazos').then(function (v) { return chrome.storage.local.set({ 'muta-prazos': Object.assign({}, v['muta-prazos'] || {}, o) }); }); } catch (x) {}
  }
  function botaoEtq() {
    var b = document.getElementById('hero-etq-btn'), off = !etqLigadas();
    if (modoDesligado()) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'hero-etq-btn';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var liga = !etqLigadas(); gravarPref(liga ? { etqPers: true, etqEstilo: true } : { etqPers: false });
        botaoEtq(); aplicarSelos();
      }, true);
      document.body.appendChild(b);
    }
    b.className = off ? 'off' : '';
    b.setAttribute('aria-pressed', off ? 'false' : 'true');
    b.innerHTML = '<i></i>Etiquetas ' + (off ? 'do PJe' : 'personalizadas');
    b.title = off ? 'Ligar as etiquetas personalizadas: cada tipo com cor, estilo e ícone do gabinete' : 'Desligar as etiquetas personalizadas: voltam ao desenho do PJe';
  }
  function modoDesligado() { var c = ENR.cfg || {}; return c.selos === false && c.etqEstilo === false; }
  window.MutaModo = { desligado: modoDesligado, dev: emDesenvolvimento };
  function limparModo() {
    Array.prototype.forEach.call(document.querySelectorAll('.muta-selos'), function (x) { x.remove(); });
    limparEtiquetas();
  }
  function botaoModo() {
    var b = document.getElementById('hero-modo-btn'), off = modoDesligado();
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'hero-modo-btn';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var liga = modoDesligado();
        ENR.cfg = Object.assign({}, ENR.cfg || {}, { selos: liga, etqEstilo: liga });
        try { chrome.storage.local.get('muta-prazos').then(function (o) { var c = Object.assign({}, o['muta-prazos'] || {}, { selos: liga, etqEstilo: liga }); return chrome.storage.local.set({ 'muta-prazos': c }); }); } catch (x) {}
        ENR.pedidos = {}; botaoModo(); botaoEtq(); aplicarSelos();
      }, true);
      document.body.appendChild(b);
    }
    b.className = off ? 'off' : '';
    b.setAttribute('aria-pressed', off ? 'false' : 'true');
    b.innerHTML = '<i></i>HERO ' + (off ? 'desligado' : 'ligado');
    b.title = off ? 'Ligar o HERO18810 nos cartões (sinalizações; no modo em desenvolvimento, também estado, designação, trilha, sugeridas e etiquetas redesenhadas)' : 'Desligar o HERO18810 nos cartões: voltam ao desenho do PJe';
  }
  /* a escolha guardada vale desde o início da página (sem piscar os selos antes de desligar) */
  function lerCfgLista() { try { chrome.storage.local.get('muta-prazos').then(function (o) { if (o && o['muta-prazos']) { ENR.cfg = Object.assign({}, ENR.cfg || {}, o['muta-prazos']); agendarSelos(); } }); } catch (e) {} }
  /* outra aba ou o sino mudou a escolha: vale aqui também */
  try { chrome.storage.onChanged.addListener(function (ch, area) { if (area === 'local' && ch['muta-prazos'] && LISTA) { ENR.cfg = Object.assign({}, ENR.cfg || {}, ch['muta-prazos'].newValue || {}); ENR.pedidos = {}; agendarSelos(); } }); } catch (e) {}
  /* recolher a coluna da lista (à esquerda) para dar espaço ao editor e à tarefa aberta; a escolha fica neste navegador */
  var COL = { el: null, btn: null };
  function colunaLista(C) {
    if (COL.el && document.contains(COL.el)) return COL.el;
    if (!C.length) return null;
    var vw = window.innerWidth || 1200;
    for (var e = C[0].el, i = 0; e && e !== document.body && i < 25; e = e.parentElement, i++) {
      var q = e.getBoundingClientRect(), p = e.parentElement ? e.parentElement.getBoundingClientRect() : null;
      if (q.width > 150 && q.width < vw * 0.55 && p && p.width > vw * 0.75 && e.parentElement.children.length >= 2) { COL.el = e; return e; }
    }
    return null;
  }
  function botaoColuna(C) {
    var col = colunaLista(C); if (!col) return;
    var oculta = false; try { oculta = localStorage.getItem('hero18810:lista-oculta') === '1'; } catch (e) {}
    col.classList.toggle('hero-col-oculta', oculta);
    if (!COL.btn || !document.contains(COL.btn)) {
      var b = document.createElement('button'); b.type = 'button'; b.id = 'hero-col-btn';
      b.addEventListener('click', function () { var c0 = COL.el; if (!c0) return; var o = !c0.classList.contains('hero-col-oculta'); try { localStorage.setItem('hero18810:lista-oculta', o ? '1' : '0'); } catch (e) {} botaoColuna(cartoesLista()); });
      document.body.appendChild(b); COL.btn = b;
    }
    COL.btn.textContent = oculta ? '⇥ Mostrar a lista' : '⇤ Ocultar a lista';
    COL.btn.title = oculta ? 'Mostrar de novo a coluna da lista de processos' : 'Recolher a coluna da lista de processos para dar espaço ao editor (HERO18810)';
  }
  /* ---------- 0.30 · quadro do Desembargador na coluna "Para assinatura" do painel do usuário ----------
     Só para o perfil desembargador e para o gestor (o service worker decide). Vai no topo da coluna cujo título fala em
     assinatura; nos cartões da lista, o selo "Para assinar" marca os processos submetidos à assinatura no app. */
  var RX_AS = /^(para assinatura|para assinar|assinaturas?|assinar( decis[ãa]o| minuta| documentos?)?|aguardando assinatura|documentos para assinatura|minutas para assinatura)\b/i;
  function tituloAssinatura() {
    if (CMTL.h && document.contains(CMTL.h) && RX_AS.test((CMTL.h.textContent || '').trim())) return CMTL.h;
    CMTL.h = null;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (x) { var t = x.nodeValue.trim(); return t.length > 5 && t.length < 60 && /assin/i.test(t) ? 1 : 3; } }), n, c = 0;
    while ((n = w.nextNode()) && c < 80) {
      c++;
      var el = n.parentElement; if (!el || el.closest('.hcm, .muta-selos, ' + FORA)) continue;
      if (!RX_AS.test(n.nodeValue.replace(/\(\d+\)|\d+\s*$/g, '').trim())) continue;
      /* sobe enquanto o pai ainda é só o título (com contador, ícone) */
      /* sobe só enquanto o pai tem a altura do próprio título (a barra azul); não sobe até a coluna inteira */
      for (var i = 0; i < 3 && el.parentElement && (el.parentElement.textContent || '').replace(/\s+/g, ' ').trim().length < 70 && el.parentElement.getBoundingClientRect().height <= Math.max(el.getBoundingClientRect().height + 12, 64); i++) el = el.parentElement;
      /* só o título de uma coluna de verdade: largo e visível (o menu lateral do PJe também diz "Assinaturas", num item estreito) */
      var q = el.getBoundingClientRect(); if (q.width < 160 || q.height < 12) continue;
      var st = getComputedStyle(el); if (st.visibility === 'hidden' || st.display === 'none' || +st.opacity === 0) continue;
      if (el.closest('nav, aside, [role="navigation"], [role="menu"], .menu, .sidebar, .side-nav, .menu-lateral')) continue;
      var o = colunaDe(el), cw = (o.col || el.parentElement || el).getBoundingClientRect().width; if (cw < 280) continue;
      CMTL.h = el; return el;
    }
    return null;
  }
  /* a coluna: o ancestral estreito (até 60% da tela) que fica abaixo do título */
  function colunaDe(h) {
    var vw = window.innerWidth || 1200;
    /* a coluna é o primeiro ancestral da largura do título que tem mais filhos (o corpo, "Nenhum resultado"); o quadro entra dentro dela, logo abaixo do título */
    var hw = h.getBoundingClientRect().width;
    for (var e = h.parentElement, i = 0; e && e !== document.body && i < 10; e = e.parentElement, i++) {
      var q = e.getBoundingClientRect(); if (q.width > vw * 0.62 || q.width > hw + 40) break;
      if (e.children.length >= 2) return { col: e, depois: filhoQueContem(e, h) };
    }
    return { col: null, depois: h };
  }
  function filhoQueContem(col, h) { for (var e = h; e && e.parentElement !== col; e = e.parentElement) {} return e || h; }
  function cmtPedir(forcar) {
    if (CMTL.pedindo) return; CMTL.pedindo = true;
    try { chrome.runtime.sendMessage({ tipo: 'muta-cmt', forcar: !!forcar }).then(function (v) { CMTL.pedindo = false; cmtDados(v); }, function () { CMTL.pedindo = false; }); } catch (e) { CMTL.pedindo = false; }
  }
  function cmtDados(v) {
    CMTL.v = v; CMTL.t = Date.now(); CMTL.d = {};
    ((v && v.assinatura) || []).forEach(function (a) { CMTL.d[String(a.cnj || '').replace(/\D/g, '')] = a; });
    quadroCmt(); agendarSelos();
  }
  function quadroCmt() {
    if (!LISTA || !window.MutaCmt) return;
    var v = CMTL.v, box = document.getElementById('hero-cmt');
    if (!v || v.fora || !emDesenvolvimento() || (ENR.cfg && ENR.cfg.cmtPje === false)) { if (box) box.remove(); return; }
    var h = tituloAssinatura();
    if (!h) { if (box) box.remove(); if (CMTL.diag !== 'sem') { CMTL.diag = 'sem'; try { console.info('[HERO18810] coluna "Para assinatura" não encontrada nesta tela'); } catch (e) {} } return; }
    window.MutaCmt.css(document);
    if (!box || !document.contains(box)) {
      box = document.createElement('div'); box.id = 'hero-cmt';
      var o = colunaDe(h); (o.depois || h).insertAdjacentElement('afterend', box);
      window.MutaCmt.bind(box, function (m) { return chrome.runtime.sendMessage(m); }, function (dados, alternar) {
        if (alternar) { try { localStorage.setItem('hero18810:cmt-recolhido', CMTL.rec ? '0' : '1'); } catch (e) {} }
        if (dados) cmtDados(dados); else pintarCmt(true);
      });
      if (CMTL.diag !== 'sim') { CMTL.diag = 'sim'; try { console.info('[HERO18810] quadro do Desembargador em', (h.textContent || '').trim().slice(0, 60)); } catch (e) {} }
    }
    pintarCmt();
  }
  function pintarCmt(forca) {
    var box = document.getElementById('hero-cmt'); if (!box) return;
    try { CMTL.rec = localStorage.getItem('hero18810:cmt-recolhido') === '1'; } catch (e) {}
    var html = window.MutaCmt.html(CMTL.v, { pje: true, recolhido: CMTL.rec });
    if (!forca && box.getAttribute('data-sig') === html) return;
    /* não repinta enquanto alguém escreve no quadro */
    var foco = document.activeElement; if (!forca && foco && box.contains(foco) && /TEXTAREA|SELECT|INPUT/.test(foco.tagName)) return;
    box.setAttribute('data-sig', html); box.innerHTML = html;
  }
  function agendarSelos() { if (!LISTA) return; clearTimeout(ENR.tm); ENR.tm = setTimeout(function () { try { aplicarSelos(); } catch (e) {} }, 700); }
  /* 0.20: o desenho na lista do PJe só começa quando o usuário liga "Na tela do PJe" (e para quando desliga) */
  var LIGADA = false;
  function ligarLista() {
    if (!LISTA_TELA || !TELA.on) return;
    LISTA = true; ENR.pedidos = {};
    lerCfgLista(); setTimeout(function () { cmtPedir(); }, 300);
    if (LIGADA) { agendarSelos(); return; }
    LIGADA = true;
    setInterval(function () { if (LISTA && !document.hidden) cmtPedir(); }, 60e3);
    if (document.body) new MutationObserver(agendarSelos).observe(document.body, { childList: true, subtree: true });
    agendarSelos();
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('.muta-selos [data-muta-copia]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      var t = b.getAttribute('data-muta-copia'), o = b.innerHTML;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = 'copiado'; setTimeout(function () { b.innerHTML = o; }, 1300); }, function () {});
    }, true);
    try { chrome.runtime.onMessage.addListener(function (msg) { if (msg && msg.tipo === 'muta-selos-atualizar') { ENR.pedidos = {}; ENR.cfg = null; agendarSelos(); } }); } catch (e) {}
  }
  function desligarTela() { TELA.on = false; LISTA = false; clearTimeout(ENR.tm); limparInjetados(); }
  function aplicarTela(cfg) {
    if (window.HERO_PREVIA_PJE === true) { ligarLista(); return; }
    var on = !!(cfg && cfg.telaPje === true);
    if (on === TELA.on) return;
    if (on) { TELA.on = true; ligarLista(); ultimo = null; AUTOK.t = 0; agendar(); } else desligarTela();
  }
  try { chrome.storage.local.get('muta-prazos').then(function (o) { aplicarTela(o && o['muta-prazos']); }, function () {}); } catch (e) {}
  try { chrome.storage.onChanged.addListener(function (ch, area) { if (area === 'local' && ch['muta-prazos']) aplicarTela(ch['muta-prazos'].newValue || {}); }); } catch (e) {}
  if (window.HERO_PREVIA_PJE === true) ligarLista();

  informar();
  /* 0.20: sem characterData (digitação, relógios e o visualizador mudam texto o tempo todo); quadros internos não observam */
  if (document.body && !QUADRO_INTERNO) new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('focus', function () { ultimo = null; AUTOK.t = 0; agendar(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { ultimo = null; AUTOK.t = 0; agendar(); } });
  /* o painel pede de novo quando o registro da aba se perdeu (aba recarregada, extensão atualizada) */
  try { chrome.runtime.onMessage.addListener(function (msg) { if (msg && msg.tipo === 'muta-reinformar') { ultimo = null; AUTOK.t = 0; agendar(); } }); } catch (e) {}
})();
