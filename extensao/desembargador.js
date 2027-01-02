/* HERO · versão do Desembargador (1/1/2027, pedido do gestor)
   Para o perfil desembargador (login do Dr. Carlos Muta; o desenvolvedor vê assim pelo "ver como"), o rodapé fica só com
   Deliberações e Diligências (como antes) e os abaixo. 0.90.8: a Correção saiu daqui e mora no painel dele no aplicativo
   (/cmt/#cmt-correcao); com texto no editor do PJe aparece "Encaminhar para correção" (correcao-fundo.js leva o texto).
     Processo   · a ficha do processo compacta, numa aba só, com o que está preenchido (gabinete.js › hpFichaDes), sem editar
     Correção   · a de sempre (Revisão e Conformidade)
     Urgências  · as urgências atuais (pedidos não apreciados: tutelas, liminares, efeito suspensivo…), em que pé estão, e as chegadas com urgência
     Acervo     · decisões terminativas no dia e no mês, entradas do dia por tipo e o perfil de entrada do mês (comparado ao mês anterior)
   Nada se apaga: as outras abas (Autos, Repertório, Calendário, Monitoramento) só saem do rodapé neste perfil. Os dados são os do site: /api/painel?cmt=1 (urgências) e
   /api/pauta?fontes=1&objetos=1 (entradas e saídas, api/_fontes.js › objetos). O desenho é o das demais telas (gbn-q, hc, gbn-es2). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var D = { urg: null, urgT: 0, urgErro: '', mes: null, ant: null, acT: 0, acErro: '', lendo: {} };
  function ses() { return window.MutaSessao && MutaSessao.estado ? MutaSessao.estado() : null; }
  function ativo() { var S = ses(); return !!(S && S.estado === 'on' && window.MutaPerfil && MutaPerfil.nivel && MutaPerfil.nivel() === 'desembargador'); }
  function api(u) { return window.MutaSessao && MutaSessao.api ? MutaSessao.api(u) : Promise.reject(new Error('sem sessão')); }
  function hoje() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); }
  function ddmm(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] : ''; }
  function sigla(c) { c = String(c || ''); try { if (window.ClassesCNJ && ClassesCNJ.sigla) { var s = ClassesCNJ.sigla(c); if (s && s.s) return s.s; if (typeof s === 'string' && s) return s; } } catch (e) {} var m = /^([A-Za-z]{2,10})\s+-\s+/.exec(c); return m ? m[1] : c.split(/\s+/).slice(0, 3).join(' '); }
  function secao(cls, titulo, sub, corpo) { return '<section class="gbn-q ' + cls + '"><h2>' + titulo + '<span class="gbn-sp"></span>' + (sub ? '<span class="gbn-n">' + esc(sub) + '</span>' : '') + '</h2>' + corpo + '</section>'; }
  function hc(o) { return window.MutaCartao && MutaCartao.hc ? MutaCartao.hc(o) : '<p>' + esc(o.t || '') + '</p>'; }
  function vazio(t) { return '<p class="gbn-vz">' + esc(t) + '</p>'; }

  /* ---------- rodapé: só Processo, Correção, Urgências e Acervo ---------- */
  function rotular(id, b, sm) { var t = $(id); if (!t) return; var B = t.querySelector('.nav-text b'), M = t.querySelector('.nav-text small');
    if (B) { if (!('orig' in B.dataset)) B.dataset.orig = B.innerHTML; B.innerHTML = b == null ? B.dataset.orig : esc(b); }
    if (M) { if (!('orig' in M.dataset)) M.dataset.orig = M.textContent; M.textContent = sm == null ? M.dataset.orig : sm; } }
  var atual = null;
  function aplicar() {
    var on = ativo(), h = document.documentElement; if (on === atual) return; atual = on;
    if (on) h.dataset.heroDes = '1'; else delete h.dataset.heroDes;
    ['tab-urgd', 'tab-acd'].forEach(function (id) { var b = $(id); if (b) b.hidden = !on; });
    rotular('tab-pront', on ? 'Processo em tela' : null, on ? 'Ficha do processo em tela' : null);
    rotular('tab-acd', on ? 'Monitor' : null, on ? 'Decisões, entradas e perfil do mês' : null);
    /* o Monitor fica logo depois de Processo em tela (gestao.js › gestaoNaFaixa faz o mesmo nas próximas montagens) */
    var tp = $('tab-pront'), ta = $('tab-acd'), gG = document.querySelector('#pv-nav-main>.hc-g.hc-gab');
    if (tp && ta) { if (on) { if (tp.nextElementSibling !== ta) tp.parentNode.insertBefore(ta, tp.nextSibling); } else if (gG && ta.parentNode !== gG) gG.appendChild(ta); }
    casca();
    if (on) { lerUrg(false); edLigar(); } else edDesligar();
    /* quem estava numa aba que saiu do rodapé volta ao Processo */
    if (on) { var ab = document.querySelector('.nav [role=tab][aria-selected=true]'), ok = ['tab-pront', 'tab-urgd', 'tab-acd', 'tab-cl', 'tab-dil'];
      if (ab && ok.indexOf(ab.id) < 0 && window.MutaAbas && MutaAbas.ir) { try { MutaAbas.ir('pront'); } catch (e) {} } }
  }

  /* ---------- Urgências ---------- */
  function lerUrg(forca) {
    if (!ativo() || D.lendo.u || (!forca && D.urg && Date.now() - D.urgT < 60e3)) return;
    D.lendo.u = true;
    var dI = new Date(Date.parse(hoje() + 'T12:00:00Z') - 13 * 864e5).toISOString().slice(0, 10);
    Promise.all([api('/api/painel?cmt=1'), api('/api/pauta?fontes=1&objetos=1&de=' + dI + '&ate=' + hoje()).catch(function () { return null; })]).then(function (r) {
      D.urg = { lista: (r[0] && r[0].urgencias) || [], chegadas: ((r[1] && r[1].entradas && r[1].entradas.itens) || []).filter(function (x) { return x.urg; }) }; D.urgT = Date.now(); D.urgErro = '';
    }, function (e) { D.urgErro = 'Não consegui ler as urgências: ' + (e && e.message || e); }).then(function () { D.lendo.u = false; badge(); pintarUrg(); });
  }
  /* em que pé está: chegou (sem quem minute), em minuta, corrigida, liberada para assinatura */
  var FASES = [['chegou', 'Chegou', 'sem responsável pela minuta'], ['minuta', 'Em minuta', 'com quem minuta'], ['revisao', 'Revisão', 'minutada, em correção'], ['assinar', 'Para assinar', 'liberada para a sua assinatura']];
  function fase(x) { return x.dataLiberacao ? 'assinar' : x.dataCorrecao || x.dataMinuta ? 'revisao' : x.servidor ? 'minuta' : 'chegou'; }
  function badge() { var b = $('urgd-badge'); if (!b) return; var n = D.urg ? D.urg.lista.length : 0; b.textContent = n || ''; b.hidden = !n; }
  function pintarUrg() {
    var app = $('urgd-app'); if (!app || $('panel-urgd').hidden) return;
    if (D.urgErro && !D.urg) { app.innerHTML = vazio(D.urgErro); return; }
    if (!D.urg) { app.innerHTML = vazio('Lendo as urgências…'); return; }
    var L = D.urg.lista, porF = {}, porT = {};
    L.forEach(function (x) { var f = fase(x); (porF[f] = porF[f] || []).push(x); var t = x.tipo || 'Pedido urgente'; porT[t] = (porT[t] || 0) + 1; });
    var nums = '<div class="gbn-es2 hd-n4">' + FASES.map(function (f) { var n = (porF[f[0]] || []).length; return '<div class="gbn-es-c hd-f-' + f[0] + '"><p class="gbn-es-t"><span>' + esc(f[1]) + '</span><b>' + n + '</b></p><ul><li class="z"><span>' + esc(f[2]) + '</span></li></ul></div>'; }).join('') + '</div>';
    var tipos = Object.keys(porT).sort(function (a, b) { return porT[b] - porT[a]; });
    var tp = tipos.length ? '<ul class="hd-chips">' + tipos.map(function (t) { return '<li><b>' + porT[t] + '</b> ' + esc(t) + '</li>'; }).join('') + '</ul>' : '';
    var card = function (x) { var f = fase(x), fr = FASES.filter(function (y) { return y[0] === f; })[0];
      var esp = x.espera == null ? '' : x.espera <= 0 ? 'pedido hoje' : 'há ' + x.espera + (x.espera === 1 ? ' dia' : ' dias');
      var pessoas = [x.servidor ? 'minuta: ' + x.servidor : '', x.corretor ? 'correção: ' + x.corretor : ''].filter(Boolean).join(' · ');
      return hc({ p: 'dec', k: 'urg', tag: x.tipo || 'Pedido urgente', st: esc(fr[1]) + (x.nivel ? ' · ' + esc(x.nivel) : ''), stCls: f === 'assinar' ? 'pend' : (x.espera || 0) >= 15 ? 'urg' : '',
        t: x.assunto || sigla(x.classe) || 'Caso sem assunto no acervo', quem: sigla(x.classe), cnj: x.cnj, meta: esp ? '<span class="' + ((x.espera || 0) >= 15 ? 'venc' : '') + '">' + esc(esp) + '</span>' : '',
        corpo: (pessoas ? '<p class="hc-mm">' + esc(pessoas) + '</p>' : '') + (x.situacao ? '<p class="hc-mm">' + esc(x.situacao) + '</p>' : '') }); };
    var lista = FASES.map(function (f) { var X = porF[f[0]] || []; if (!X.length) return ''; return '<p class="gbn-k">' + esc(f[1]) + ' · ' + X.length + '</p>' + X.map(card).join(''); }).join('');
    var ch = D.urg.chegadas.slice(0, 30).map(function (x) { return hc({ p: 'not', k: 'urg', tag: (x.motivos || [])[0] || 'Com urgência', t: x.assunto || sigla(x.classe) || x.tarefa || 'Processo', quem: sigla(x.classe), cnj: x.cnj, meta: esc(ddmm(x.data)) + (x.tarefa ? ' · ' + esc(x.tarefa) : '') }); }).join('');
    app.innerHTML =
      secao('hd-urg', 'Urgências <em>atuais.</em>', L.length ? L.length + ' em aberto' : 'nenhuma', nums + tp + (lista || vazio('Nenhum pedido urgente aguardando apreciação.'))) +
      secao('hd-chg', 'Chegadas com <em>urgência.</em>', 'últimos 14 dias', ch || vazio('Nenhuma chegada com urgência nos últimos 14 dias.'));
  }

  /* ---------- Acervo ---------- */
  function mesDe(d) { return d.slice(0, 7) + '-01'; }
  function fimMesAnt(d) { return new Date(Date.parse(mesDe(d) + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10); }
  function lerAc(forca) {
    if (!ativo() || D.lendo.a || (!forca && D.mes && Date.now() - D.acT < 120e3)) return;
    D.lendo.a = true; var h = hoje(), fa = fimMesAnt(h);
    Promise.all([api('/api/pauta?fontes=1&objetos=1&de=' + mesDe(h) + '&ate=' + h), api('/api/pauta?fontes=1&objetos=1&de=' + mesDe(fa) + '&ate=' + fa).catch(function () { return null; })]).then(function (r) {
      D.mes = r[0]; D.ant = r[1]; D.acT = Date.now(); D.acErro = '';
    }, function (e) { D.acErro = 'Não consegui ler o acervo: ' + (e && e.message || e); }).then(function () { D.lendo.a = false; pintarAc(); });
  }
  var TERM = function (x) { return x.tipo === 'assinatura' && (/932|terminativ/i.test(x.ato || '') || (!x.ato && /monocr/i.test(x.destino || ''))); };
  function conta(L, f) { return L.filter(f).length; }
  function barras(M, A, rot) {
    var ks = Object.keys(M).sort(function (a, b) { return M[b] - M[a]; }).slice(0, 10); if (!ks.length) return vazio('Sem entradas registradas.');
    var mx = Math.max.apply(null, ks.map(function (k) { return M[k]; }));
    return '<ol class="hd-bar">' + ks.map(function (k) { var a = A ? (A[k] || 0) : null, d = a == null ? '' : M[k] > a ? '<em class="up" title="mês anterior: ' + a + '">▲ ' + (M[k] - a) + '</em>' : M[k] < a ? '<em class="dn" title="mês anterior: ' + a + '">▼ ' + (a - M[k]) + '</em>' : '<em title="igual ao mês anterior">=</em>';
      return '<li><span class="hd-bar-k" title="' + esc(k) + '">' + esc(rot ? rot(k) : k) + '</span><span class="hd-bar-t"><i style="width:' + Math.max(4, Math.round(100 * M[k] / mx)) + '%"></i></span><b>' + M[k] + '</b>' + d + '</li>'; }).join('') + '</ol>';
  }
  function pintarAc() {
    var app = $('acd-app'); if (!app || $('panel-acd').hidden) return;
    if (D.acErro && !D.mes) { app.innerHTML = vazio(D.acErro); return; }
    if (!D.mes) { app.innerHTML = vazio('Lendo o acervo…'); return; }
    var h = D.mes.hoje || hoje(), S = (D.mes.saidas && D.mes.saidas.itens) || [], E = (D.mes.entradas && D.mes.entradas.itens) || [], EA = (D.ant && D.ant.entradas && D.ant.entradas.itens) || [];
    var dia = function (x) { return x.data === h; };
    var tH = conta(S, function (x) { return TERM(x) && dia(x); }), tM = conta(S, TERM), acH = conta(S, function (x) { return x.tipo === 'acordao' && dia(x); }), acM = conta(S, function (x) { return x.tipo === 'acordao'; }), lbM = conta(S, function (x) { return x.tipo === 'liberacao'; });
    var num = function (cls, rot, n, ls) { return '<div class="gbn-es-c ' + cls + '"><p class="gbn-es-t"><span>' + rot + '</span><b>' + n + '</b></p><ul>' + ls.map(function (l) { return '<li class="' + (l[0] ? '' : 'z') + '"><b>' + l[0] + '</b><span>' + esc(l[1]) + '</span></li>'; }).join('') + '</ul></div>'; };
    var pl = function (n, um, v) { return n === 1 ? um : v; };
    var dec = '<div class="gbn-es2">' + num('sai', 'Terminativas hoje', tH, [[acH, pl(acH, 'acórdão assinado', 'acórdãos assinados')]]) + num('sai', 'Terminativas no mês', tM, [[acM, pl(acM, 'acórdão assinado', 'acórdãos assinados')], [lbM, pl(lbM, 'voto liberado', 'votos liberados')]]) + '</div>';
    var eH = E.filter(dia), porCl = {}; eH.forEach(function (x) { var k = sigla(x.classe) || 'sem classe'; porCl[k] = (porCl[k] || 0) + 1; });
    var uH = eH.filter(function (x) { return x.urg; }).length, uM = E.filter(function (x) { return x.urg; }).length;
    var ent = '<div class="gbn-es2">' + num('ent', 'Entraram hoje', eH.length, [[uH, 'com urgência'], [eH.length - uH, 'sem urgência']]) + num('ent', 'Entraram no mês', E.length, [[uM, 'com urgência'], [E.length - uM, 'sem urgência']]) + '</div>' +
      (eH.length ? '<ul class="hd-chips">' + Object.keys(porCl).sort(function (a, b) { return porCl[b] - porCl[a]; }).map(function (k) { return '<li><b>' + porCl[k] + '</b> ' + esc(k) + '</li>'; }).join('') + '</ul>' : '');
    var agrupa = function (L) { var c = {}, a = {}; L.forEach(function (x) { var k = sigla(x.classe) || 'sem classe', s = x.assunto || 'sem assunto'; c[k] = (c[k] || 0) + 1; a[s] = (a[s] || 0) + 1; }); return { c: c, a: a }; };
    var M = agrupa(E), A = agrupa(EA), antes = !E.length && EA.length;
    var base = antes ? A : M, cmp = antes ? null : (D.ant ? A : null);
    var perfil = (antes ? '<p class="gbn-vz">Nenhuma entrada neste mês ainda; abaixo, o perfil do mês anterior.</p>' : '') +
      '<p class="gbn-k">Por classe</p>' + barras(base.c, cmp && cmp.c) + '<p class="gbn-k">Por assunto</p>' + barras(base.a, cmp && cmp.a);
    var nP = antes ? EA.length : E.length;
    app.innerHTML =
      secao('hd-dec', 'Decisões <em>terminativas.</em>', 'assinadas', '<p class="gbn-vz">Monocráticas terminativas (art. 932) assinadas; ao lado, acórdãos e votos.</p>' + dec) +
      secao('hd-ent', 'Entradas <em>do dia.</em>', ddmm(h), ent) +
      secao('hd-per', 'Perfil de entrada <em>' + (antes ? 'do mês anterior.' : 'do mês.') + '</em>', nP + pl(nP, ' entrada', ' entradas'), perfil + (cmp ? '<p class="gbn-vz">▲▼ diferença em relação ao mês anterior.</p>' : ''));
  }


  /* ---------- Encaminhar para correção (0.90.8) ---------- */
  var ED0 = null, edOn = false;
  function edEstado() { var E = window.MutaEditor && MutaEditor.estado ? MutaEditor.estado() : null; return E && !E.erro && S(E.texto) ? E : null; }
  function S(v) { return String(v == null ? '' : v).trim(); }
  function edLigar() {
    if (!window.MutaEditor) return;
    if (!edOn) { edOn = true; if (!ED0) { ED0 = MutaEditor.automaticoLigado ? MutaEditor.automaticoLigado() : false; MutaEditor.ouvir(function () { pintarCor(); }); } if (MutaEditor.automatico) MutaEditor.automatico(true); }
    pintarCor();
  }
  function edDesligar() { if (edOn && window.MutaEditor && MutaEditor.automatico && !ED0) MutaEditor.automatico(false); edOn = false; pintarCor(); }
  function pintarCor(msg) {
    var b = $('hd-cor'), E = ativo() ? edEstado() : null;
    if (!E) { if (b) b.hidden = true; return; }
    if (!b) { b = document.createElement('div'); b.id = 'hd-cor'; b.className = 'hd-cor'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Texto no editor do PJe'); document.body.appendChild(b); }
    var n = (E.paragrafos || []).length, num = S(E.numero);
    b.innerHTML = '<span class="hd-cor-ok" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>' +
      '<span class="hd-cor-t"><b>Texto no editor</b><small>' + esc((num ? num + ' · ' : '') + n + (n === 1 ? ' parágrafo' : ' parágrafos')) + '</small></span>' +
      '<button type="button" class="hd-cor-b" data-hd-cor' + (msg === '…' ? ' disabled' : '') + '>' + (msg === '…' ? 'Abrindo…' : 'Encaminhar para correção') + ' <span aria-hidden="true">↗</span></button>' +
      (msg && msg !== '…' ? '<p class="hd-cor-m">' + esc(msg) + '</p>' : '');
    b.hidden = false;
    var nv = document.querySelector('nav.nav') || document.querySelector('.nav'); if (nv) document.documentElement.style.setProperty('--hd-nav-h', Math.round(nv.getBoundingClientRect().height) + 'px');
  }
  function encaminhar() {
    var E = edEstado(); if (!E) return;
    var g = window.MutaGabinete, cnj = g && g.cnj ? g.cnj() : '', S0 = ses() || {};
    var m = { tipo: 'hero-correcao-guardar', texto: E.texto, paragrafos: E.paragrafos, numero: E.numero, fonte: E.fonte, cnj: cnj, quem: S0.nome || S0.usuario || '' };
    if (window.MUTA_PREVIA || !(window.chrome && chrome.runtime && chrome.runtime.sendMessage)) {
      try { localStorage.setItem('hero-correcao-previa', JSON.stringify(Object.assign({ em: Date.now() }, m))); } catch (e) {}
      window.open('/cmt/#cmt-correcao', '_blank'); pintarCor('Aberto numa aba nova (prévia).'); return;
    }
    pintarCor('…');
    chrome.runtime.sendMessage(m).then(function (r) { pintarCor(r && r.ok ? 'Aberto no painel do aplicativo.' : 'Não abriu: ' + ((r && r.erro) || 'a HERO não respondeu')); },
      function (e) { pintarCor('Não abriu: ' + ((e && e.message) || 'erro')); });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-hd-cor]'); if (b) { e.preventDefault(); encaminhar(); } });

  /* ---------- casca (1/1/2027): a marca desce para o canto de baixo; o quadro do perfil abre os balões do cabeçalho ---------- */
  function casca() {
    var m = $('hd-marca');
    if (!ativo()) { if (m) m.remove(); return; }
    ['tab-pront', 'tab-cl', 'tab-dil', 'tab-urgd', 'tab-acd'].forEach(function (id) { var b = $(id), B = b && b.querySelector('.nav-text b'); if (b && B && !b.title) b.title = B.textContent.trim(); });
    if (!m) { m = document.createElement('div'); m.id = 'hd-marca'; m.setAttribute('aria-label', 'HERO18810');
      m.innerHTML = '<svg aria-hidden="true" fill="currentColor" viewBox="0 0 64 72"><path d="M31 0v18c0 7-5 12-12 12H0l8-8h9c6 0 10-4 10-10V4zM33 72V54c0-7 5-12 12-12h19l-8 8h-9c-6 0-10 4-10 10v8zM0 34h18c7 0 12 5 12 12v18l-8-8v-9c0-6-4-10-10-10H4zM64 38H46c-7 0-12-5-12-12V8l8 8v9c0 6 4 10 10 10h8z"/></svg><span>HERO <i>18810</i></span>';
      document.body.appendChild(m); }
  }
  /* clicar no quadro do perfil mostra (ou recolhe) os balões; fora dele, recolhe */
  document.addEventListener('click', function (e) {
    if (!ativo()) return; var u = document.querySelector('.hero-header-utilities'); if (!u) return;
    if (e.target.closest && e.target.closest('#tu-sino')) { u.classList.toggle('hd-ut-on'); return; }
    if (!(e.target.closest && e.target.closest('.hero-header-utilities'))) u.classList.remove('hd-ut-on');
  }, true);
  function abrir(n) { if (n === 'urgd') { pintarUrg(); lerUrg(false); } else if (n === 'acd') { pintarAc(); lerAc(false); } }
  /* o ↻ do cabeçalho relê tudo */
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tu-atu]'); if (b && ativo()) { lerUrg(true); lerAc(true); } }, true);
  document.addEventListener('hero:perfil', aplicar);
  if (window.MutaSessao && MutaSessao.ouvir) MutaSessao.ouvir(function () { atual = null; aplicar(); });
  setTimeout(aplicar, 0);
  window.MutaDes = { ativo: ativo, abrir: abrir, aplicar: aplicar, cor: pintarCor, _D: D };
})();
