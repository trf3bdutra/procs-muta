/* HERO 0.90.0 · Etiquetas no PJe (painel lateral). Pedido do gestor (12/12/2026): etiquetar no PJe pela extensão.
   Quadro "No PJe" do processo aberto: lê as etiquetas que o processo tem agora no PJe, inclui (do cadastro do gabinete) e
   remove, sempre com confirmação na própria tela. As sugeridas (triagem) e as devidas pelo catálogo que faltam viram
   "Etiquetar N no PJe". A gravação é do service worker (etiquetar-fundo.js), pela sessão do PJe aberta no Chrome.
   Uso: MutaEtiquetar.vaga(cnj, sugeridas) devolve o lugar do quadro no HTML; o quadro se monta e se redesenha sozinho.
   Qualquer botão com data-etqpje-inc='["nome",…]' e data-etqpje-cnj abre a confirmação de inclusão do processo. */
(function () {
  'use strict';
  var S = function (v) { return v == null ? '' : String(v).trim(); };
  var esc = function (v) { return S(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var UP = function (v) { return S(v).toUpperCase(); };
  var mesma = function (a, b) { return UP(a) === UP(b); };
  var chave = function (cnj) { var k = S(cnj).replace(/\D/g, ''); return k.length === 20 ? k : ''; };
  var lista = function (v) { return (Array.isArray(v) ? v : S(v).split(/\s*[;,|]\s*/)).map(S).filter(Boolean); };
  var temChrome = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage;
  var P = {}; /* estado por processo: { tags, lidoEm, lendo, erro, tarefa, conf: { incluir, remover, criar }, gravando, msg: [], digitado } */
  var CAD = { L: null, lendo: false, erro: '' };
  var ses = function () { return (window.MutaSessao && window.MutaSessao.estado()) || {}; };
  var soLeitura = function () { return !!(window.MUTA_WEB && window.MUTA_WEB.leitura) || !temChrome; };
  function pedir(msg) { return chrome.runtime.sendMessage(msg).then(function (r) { return r || { ok: false, erro: 'a extensão não respondeu' }; }, function (e) { return { ok: false, erro: e.message || String(e) }; }); }
  function hora(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  function ler(k) {
    var p = P[k] = P[k] || {};
    if (p.lendo || !temChrome) return;
    p.lendo = true; p.erro = ''; pintar(k);
    pedir({ tipo: 'hero-etq-ler', numero: k, tarefa: S((window.MutaProntuarioBridge && window.MutaProntuarioBridge.tarefaAtual && window.MutaProntuarioBridge.tarefaAtual()) || '') }).then(function (r) {
      p.lendo = false;
      if (r.ok) { p.tags = r.etiquetas || []; p.lidoEm = Date.now(); p.tarefa = r.tarefa || p.tarefa; } else p.erro = r.erro || 'falhou';
      pintar(k);
    });
  }
  function cadastro(renovar) {
    if (CAD.lendo || (!renovar && CAD.L) || !temChrome) return;
    CAD.lendo = true;
    pedir({ tipo: 'hero-etq-cadastro', renovar: !!renovar }).then(function (r) {
      CAD.lendo = false; if (r.ok) { CAD.L = r.etiquetas || []; CAD.erro = ''; } else CAD.erro = r.erro || 'falhou';
      Object.keys(P).forEach(pintar);
    });
  }
  function noCadastro(n) { return !CAD.L ? null : CAD.L.some(function (t) { return mesma(t.nome, n); }); }
  function propor(cnj, incluir, remover) {
    var k = chave(cnj); if (!k || soLeitura()) return;
    var p = P[k] = P[k] || {}, c = p.conf || { incluir: [], remover: [] };
    lista(incluir).forEach(function (n) { if (!c.incluir.some(function (x) { return mesma(x, n); }) && !(p.tags || []).some(function (t) { return mesma(t.nome, n); })) c.incluir.push(n); });
    lista(remover).forEach(function (n) { if (!c.remover.some(function (x) { return mesma(x, n); })) c.remover.push(n); });
    p.conf = c.incluir.length || c.remover.length ? c : null; p.msg = [];
    cadastro(false); if (!p.tags && !p.lendo) ler(k);
    pintar(k);
    var el = document.querySelector('.etqpje[data-etqpje="' + k + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }
  function confirmar(k) {
    var p = P[k]; if (!p || !p.conf || p.gravando) return;
    var c = p.conf, s = ses();
    p.gravando = true; p.msg = []; pintar(k);
    pedir({ tipo: 'hero-etq-aplicar', numero: k, tarefa: p.tarefa || '', incluir: c.incluir, remover: c.remover, criar: !!c.criar, quem: s.usuario || '' }).then(function (r) {
      p.gravando = false;
      if (!r.ok) { p.msg = [{ estado: 'falhou', nome: '', obs: r.erro || 'falhou' }]; pintar(k); return; }
      p.tags = r.etiquetas || p.tags; p.lidoEm = Date.now(); p.conf = null; p.msg = r.resultado || [];
      if (window.MutaAlertas && window.MutaAlertas.esquecer) window.MutaAlertas.esquecer(k);
      pintar(k); avisar(k);
    });
  }
  function avisar(k) { try { document.dispatchEvent(new CustomEvent('muta:etqpje', { detail: { chave: k } })); } catch (e) {} }

  var EST = { incluida: ['ok', 'incluída'], removida: ['ok', 'removida'], 'ja-tinha': ['', 'já estava no PJe'], 'nao-tinha': ['', 'não estava no PJe'],
    'nao-existe': ['av', 'não existe no cadastro do PJe; não incluída'], automatica: ['av', 'automática do PJe; não removida'], 'sem-conferencia': ['av', 'enviada; confira no PJe'], falhou: ['err', 'falhou'] };
  function chip(t, podeTirar) {
    var cat = window.MutaEtiquetas && window.MutaEtiquetas.categoriaDe ? window.MutaEtiquetas.categoriaDe(t.nome) : null, cor = cat && /^#[0-9a-f]{3,8}$/i.test(cat.cor || '') ? cat.cor : '#6b7280';
    return '<span class="etq-c etqpje-c' + (t.auto ? ' auto' : '') + '" style="--c:' + cor + '" title="' + esc(t.auto ? 'Posta pela automação do PJe' : t.nome) + '"><i></i>' + esc(t.nome) +
      (podeTirar && !t.auto ? '<button type="button" class="etqpje-x" data-etqpje-rem="' + esc(t.nome) + '" title="Remover do PJe" aria-label="Remover ' + esc(t.nome) + ' do PJe">×</button>' : '') + '</span>';
  }
  function corpo(k, sug) {
    var p = P[k] || {}, ro = soLeitura(), s = ses(), h = '';
    var st = p.lendo ? 'lendo no PJe…' : p.erro ? '' : p.lidoEm ? 'lido às ' + hora(p.lidoEm) : '';
    h += '<div class="etq-cat-h"><b>No PJe agora</b><span class="etqpje-st"><small class="muted">' + esc(st) + '</small>' + (temChrome ? '<button type="button" class="lnk" data-etqpje-ler' + (p.lendo ? ' disabled' : '') + '>' + (p.tags ? 'Reler' : 'Ler') + '</button>' : '') + '</span></div>';
    if (p.erro) h += '<p class="etqpje-err">Não consegui ler as etiquetas: ' + esc(p.erro) + '</p>';
    if (p.tags) h += '<div class="etq-cs">' + (p.tags.length ? p.tags.map(function (t) { return chip(t, !ro && !p.gravando); }).join('') : '<small class="muted">Nenhuma etiqueta no PJe</small>') + '</div>';
    var falta = p.tags ? sug.filter(function (n) { return !p.tags.some(function (t) { return mesma(t.nome, n); }); }) : [];
    if (falta.length && !ro) h += '<div class="etqpje-sug"><small class="muted">Sugeridas que faltam no PJe:</small> ' + falta.map(function (n) { return chip({ nome: n }, false).replace('etqpje-c', 'etqpje-c f'); }).join('') +
      ' <button type="button" class="btn line sm" data-etqpje-cnj="' + k + '" data-etqpje-inc="' + esc(JSON.stringify(falta)) + '">Etiquetar ' + falta.length + ' no PJe</button></div>';
    if (!ro) {
      var dl = 'etqpje-dl-' + k;
      h += '<div class="etqpje-add"><input type="text" list="' + dl + '" data-etqpje-in placeholder="Incluir etiqueta do PJe…" value="' + esc(p.digitado || '') + '" aria-label="Etiqueta do PJe a incluir">' +
        '<button type="button" class="btn line sm" data-etqpje-add>Incluir</button><datalist id="' + dl + '">' + (CAD.L || []).map(function (t) { return '<option value="' + esc(t.nome) + '">'; }).join('') + '</datalist></div>' +
        (CAD.erro ? '<small class="etqpje-err">Cadastro de etiquetas do PJe: ' + esc(CAD.erro) + '</small>' : '');
    }
    if (p.conf && !ro) {
      var c = p.conf, novas = c.incluir.filter(function (n) { return noCadastro(n) === false; });
      h += '<div class="etqpje-conf" role="group" aria-label="Confirmar no PJe"><p><b>Gravar no PJe, processo ' + esc(k.slice(0, 7) + '-' + k.slice(7, 9) + '.' + k.slice(9, 13) + '.' + k.slice(13, 14) + '.' + k.slice(14, 16) + '.' + k.slice(16)) + '</b></p>' +
        (c.incluir.length ? '<p>Incluir: ' + c.incluir.map(function (n) { return '<span class="etqpje-n' + (noCadastro(n) === false ? ' nova' : '') + '">' + esc(n) + '</span>'; }).join(', ') + '</p>' : '') +
        (c.remover.length ? '<p>Remover: ' + c.remover.map(function (n) { return '<span class="etqpje-n rem">' + esc(n) + '</span>'; }).join(', ') + '</p>' : '') +
        (novas.length ? (s.gestor ? '<label class="etqpje-criar"><input type="checkbox" data-etqpje-criar' + (c.criar ? ' checked' : '') + '> Criar no PJe ' + (novas.length === 1 ? 'a etiqueta nova' : 'as ' + novas.length + ' etiquetas novas') + ' (nome fora do cadastro do gabinete)</label>'
          : '<p class="etqpje-av">' + (novas.length === 1 ? 'A etiqueta marcada não existe' : 'As etiquetas marcadas não existem') + ' no cadastro do PJe e fica' + (novas.length === 1 ? '' : 'm') + ' de fora. Etiqueta nova, só o gestor cria.</p>') : '') +
        '<div class="bar"><button type="button" class="btn solid sm" data-etqpje-ok' + (p.gravando ? ' disabled' : '') + '>' + (p.gravando ? 'Gravando no PJe…' : 'Confirmar') + '</button><button type="button" class="btn line sm" data-etqpje-no' + (p.gravando ? ' disabled' : '') + '>Cancelar</button></div></div>';
    }
    if (p.msg && p.msg.length) h += '<ul class="etqpje-res">' + p.msg.map(function (x) { var e = EST[x.estado] || ['', x.estado]; return '<li class="' + e[0] + '">' + (x.nome ? '<b>' + esc(x.nome) + '</b> · ' : '') + esc(e[1]) + (x.obs ? ' <small class="muted">(' + esc(x.obs) + ')</small>' : '') + '</li>'; }).join('') + '</ul>';
    return h;
  }
  function montar(el) {
    var k = el.getAttribute('data-etqpje'); el.setAttribute('data-m', '1');
    var p = P[k] = P[k] || {};
    if (!p.tags && !p.lendo && !p.erro) ler(k);
    var ativo = document.activeElement, foco = ativo && el.contains(ativo) && ativo.hasAttribute('data-etqpje-in') ? [ativo.selectionStart, ativo.selectionEnd] : null;
    el.innerHTML = corpo(k, lista(el.getAttribute('data-etqpje-sug')));
    if (foco) { var inp = el.querySelector('[data-etqpje-in]'); if (inp) { inp.focus(); try { inp.setSelectionRange(foco[0], foco[1]); } catch (e) {} } }
  }
  function pintar(k) { Array.prototype.forEach.call(document.querySelectorAll('.etqpje[data-etqpje="' + k + '"]'), montar); }
  if (typeof MutationObserver !== 'undefined' && document.body) {
    new MutationObserver(function () { Array.prototype.forEach.call(document.querySelectorAll('.etqpje:not([data-m])'), montar); }).observe(document.body, { childList: true, subtree: true });
  }
  /* cliques do quadro (e dos botões "Etiquetar N no PJe" de fora dele): fase de captura, para o painel não tratar o mesmo clique */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-etqpje-ler],[data-etqpje-rem],[data-etqpje-add],[data-etqpje-inc],[data-etqpje-ok],[data-etqpje-no],[data-etqpje-criar]');
    if (!b) return;
    var box = b.closest('.etqpje'), k = chave(b.getAttribute('data-etqpje-cnj') || (box && box.getAttribute('data-etqpje')));
    if (!k) return;
    if (!b.hasAttribute('data-etqpje-criar')) { e.preventDefault(); e.stopPropagation(); }
    var p = P[k] = P[k] || {};
    if (b.hasAttribute('data-etqpje-ler')) { ler(k); cadastro(true); return; }
    if (b.hasAttribute('data-etqpje-rem')) { propor(k, [], [b.getAttribute('data-etqpje-rem')]); return; }
    if (b.hasAttribute('data-etqpje-inc')) { var L = []; try { L = JSON.parse(b.getAttribute('data-etqpje-inc')); } catch (x) {} propor(k, L, []); return; }
    if (b.hasAttribute('data-etqpje-add')) { var inp = box && box.querySelector('[data-etqpje-in]'), v = lista(inp ? inp.value : ''); if (!v.length) return; p.digitado = ''; propor(k, v, []); return; }
    if (b.hasAttribute('data-etqpje-ok')) { confirmar(k); return; }
    if (b.hasAttribute('data-etqpje-no')) { p.conf = null; pintar(k); return; }
    if (b.hasAttribute('data-etqpje-criar')) { if (p.conf) p.conf.criar = !!b.checked; return; }
  }, true);
  document.addEventListener('input', function (e) { var t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-etqpje-in')) return; var box = t.closest('.etqpje'), k = box && box.getAttribute('data-etqpje'); if (k) { (P[k] = P[k] || {}).digitado = t.value; cadastro(false); } }, true);
  document.addEventListener('keydown', function (e) { var t = e.target; if (e.key !== 'Enter' || !t || !t.hasAttribute || !t.hasAttribute('data-etqpje-in')) return; e.preventDefault(); e.stopPropagation(); var a = t.closest('.etqpje').querySelector('[data-etqpje-add]'); if (a) a.click(); }, true);
  document.addEventListener('focusin', function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-etqpje-in')) cadastro(false); }, true);

  window.MutaEtiquetar = {
    /* lugar do quadro no HTML do painel */
    vaga: function (cnj, sugeridas) { var k = chave(cnj); if (!k || !temChrome) return ''; return '<div class="etq-cat etqpje" data-etqpje="' + k + '" data-etqpje-sug="' + esc(lista(sugeridas).join('; ')) + '"></div>'; },
    /* nomes das etiquetas lidas agora no PJe ('' enquanto não leu) */
    atuaisTexto: function (cnj) { var p = P[chave(cnj)]; return p && p.tags ? p.tags.map(function (t) { return t.nome; }).join('; ') : ''; },
    lidas: function (cnj) { var p = P[chave(cnj)]; return !!(p && p.tags); },
    propor: propor, ler: function (cnj) { var k = chave(cnj); if (k) ler(k); },
    _P: P
  };
})();
