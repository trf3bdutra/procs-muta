/* HERO18810 0.84 · aba Gabinete (pedido do gestor, 11/12/2026).
   - 0.84.1: no alto da face Gabinete, o Para deliberar (gestao.js › paraDeliberarHtml), que saiu das Notificações.
   - Face Gabinete: o painel "Gabinete." do /cmt (Painel do Desembargador), com os mesmos dados (/api/painel?cmt=1, lidos por
     gestao.js › lerDel e guardados em MutaGestao._X.dados): calendário do mês com os marcos das sessões e a produção por dia,
     marcos das próximas sessões, marcos da semana e equipe e ausências (produtividade pelas regras do gabinete). Só lê.
     Desembargador e gestor (o mesmo critério das deliberações, gestao.js › pode).
   - Chegadas e Pauta: o Monitoramento (monitor.js, #panel-mon) vira subaba do Gabinete, para quem o vê (o gestor e quem ele
     designar). 0.87.1: pacote único, com monitor.js para todos; quem não vê o Monitoramento fica só com a face Gabinete.
   - As subabas (#gb-modos no Gabinete, #gb-modos-m no Monitoramento) sobem para o cabeçalho por hero-subnav.js.
   - Marcos da semana: a data em destaque é a do marco (no /cmt aparecia a da sessão); a sessão vai ao lado. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var app = $('gbn-app');
  if (!app) return;
  var G = { mes: null };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function br(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function ddmm(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[3] + '/' + m[2] : ''; }
  function site() { return (window.Muta && window.Muta.SITE) || 'https://www.gabinete-cmt.com'; }
  function quem() { var S = window.MutaSessao, e = S && S.estado ? S.estado() : {}; return { on: e.estado === 'on', gestor: !!e.gestor, des: e.perfil === 'desembargador' }; }
  /* 12/12/2026 (pedido do gestor): o painel é do perfil — Desembargador, Servidor, Assessor ou Desenvolvedor; o desenvolvedor
     escolhe num menu como ver as subabas (MutaPerfil.verComo, o mesmo "ver como" da HERO) */
  function nivelP() { return window.MutaPerfil && MutaPerfil.nivel ? MutaPerfil.nivel() : ''; }
  function devReal() { return !!(window.MutaPerfil && MutaPerfil.real && MutaPerfil.real() === 'desenvolvedor'); }
  function pode(q) { var n = nivelP(); return q.on && (n ? (n === 'desenvolvedor' || n === 'desembargador') : (q.gestor || q.des)); }
  var PNOME = { desenvolvedor: 'Desenvolvedor', desembargador: 'Desembargador', assessor: 'Assessor', servidor: 'Servidor' };
  function rotuloP() { var n = nivelP() || 'desembargador';
    /* 0.89.3 (pedido do gestor): o desenvolvedor escolhe o "ver como" no balão do perfil (alertas.js › data-ap-vc); aqui fica só o rótulo */
    return '<span class="gbn-ey">Painel do ' + (PNOME[n] || 'Desembargador') + '</span>'; }
  function mon() { return !!(window.MutaPerfil && MutaPerfil.monitor && MutaPerfil.monitor() && window.MutaMonitor); }
  function X() { return (window.MutaGestao && MutaGestao._X) || {}; }
  function aberto(id) { var p = $(id); return !!(p && !p.hidden); }
  function dias(a, b) { return Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5); }
  function svg(d, n) { return '<svg viewBox="0 0 24 24" width="' + (n || 14) + '" height="' + (n || 14) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }

  /* ---------- subabas: Gabinete · Chegadas · Pauta ---------- */
  /* 12/12/2026 (pedido do gestor) · Gabinete = Gabinete · Deliberações (pauta e decisões); Monitoramento é aba própria, com
     Chegadas (com as urgências) · Sensíveis · Metas · Sobrestados · Monocráticas · Votos e acórdãos, cada uma com o seu relatório */
  /* 0.88.34 (pedido do gestor): o Monitoramento rastreia o PJe — Entradas · Tarefas · Sessões · Vigiados (Sensíveis, Metas e
     Sobrestados como filtros); as Monocráticas (controle da produção) vão às Deliberações */
  /* 0.88.35 (pedido do gestor): separado pelo objeto monitorado — Acervo (entradas, com as urgências, e saídas do gabinete — votos
     liberados, decisões assinadas, publicações e quem deixou as tarefas —, com o painel das atualizações do DataJud e do DJEN) ·
     Não triados · Minutas e votos (estado das minutas e liberação dos votos das pautas ativas, app e PJe) · Vigiados */
  var MV = [['acervo', 'Acervo', 'Acervo: entradas (com as urgências) e saídas do gabinete, e as atualizações do DataJud e do DJEN'], ['ntri', 'Triagem', 'Triagem: o funil da Triagem do Ex Officio (não triados, com pendência, prontos para monocrática e para sessão) e a triagem inicial das chegadas'], ['pautas', 'Minutas e votos', 'Estado das minutas e liberação dos votos das pautas ativas (app e PJe), com as deliberações da pauta'], ['vig', 'Vigiados', 'Vigiados: casos sensíveis, Metas do CNJ e sobrestados'], ['mono', 'Monocráticas', 'Monocráticas terminativas: minutadas, assinadas e publicadas']];
  var ACK = { chegadas: 1, tarefas: 1, saidas: 1, atual: 1 };
  var VIGK = { sens: 1, metas: 1, sobr: 1 };
  function vista() { return aberto('panel-mon') ? ((window.MutaMonitor && MutaMonitor.vista && MutaMonitor.vista()) || 'chegadas') : G.dec ? 'del' : 'gab'; }
  function chegadas() { var L = mon() && MutaMonitor.lista ? MutaMonitor.lista() || [] : []; return { n: L.length, urg: L.filter(function (x) { return x.urg; }).length }; }
  /* 0.87 (pedido do gestor): no modo Gabinete, três botões no rodapé — Calendário (#tab-gab), Chegadas e liberações (#tab-cl:
     Chegadas, do Monitoramento, e Deliberações, do Gabinete) e Monitoramento (#tab-mon: Sensíveis · Metas · Sobrestados · Monocráticas ·
     Votos e acórdãos). A linha das subabas mostra só as do grupo aberto; o botão do rodapé marcado é o do grupo. */
  /* 12/12/2026 (pedido do gestor): três botões no rodapé — Calendário, Deliberações e Monitoramento (as Chegadas vão ao Monitoramento) */
  function grupo() { if (aberto('panel-mon')) return vista() === 'mono' ? 'cl' : 'mon'; if (aberto('panel-gab')) return G.dec ? 'cl' : 'cal'; return ''; }
  function modos() {
    var q = quem(), v = vista(), c = chegadas(), nd = decN(), gr = grupo();
    var CL = [], MO = [];

    if (pode(q)) CL.push(['del', 'Deliberações' + (nd.n ? ' ' + nd.n : ''), 'Deliberações da pauta e decisões a assinar' + (nd.u ? ', ' + nd.u + ' com urgência' : '')]);
    if (mon()) MO = MV.filter(function (b) { return b[0] !== 'mono'; }).map(function (b) { return b[0] === 'acervo' ? ['acervo', 'Acervo' + (c.n ? ' ' + c.n : ''), c.n ? c.n + (c.n === 1 ? ' chegada' : ' chegadas') + (c.urg ? ', ' + c.urg + ' com urgência' : '') + ' · ' + b[2] : b[2]] : b; });
    if (mon()) CL.push(MV[4]); /* 0.88.34: Monocráticas nas Deliberações */
    var QV = { gab: 'o Calendário', del: 'as Deliberações', acervo: 'o Acervo', chegadas: 'o Acervo', tarefas: 'o Acervo', saidas: 'o Acervo', atual: 'o Acervo', ntri: 'a Triagem', vig: 'os Vigiados', sens: 'os Vigiados', metas: 'os Vigiados', sobr: 'os Vigiados', mono: 'as Monocráticas', pautas: 'as Minutas e votos' };
    /* 0.88.25 (pedido do gestor): uma faixa só com todas as subabas do Gabinete, como a do Repertório */
    var B = gr === 'mon' ? MO : gr === 'cl' ? CL.filter(function (b) { return b[0] === 'del' || b[0] === 'mono'; }) : [];
    var vs = VIGK[v] ? 'vig' : ACK[v] ? 'acervo' : v;
    var html = '';
    if (B.length) {
      var emMon = aberto('panel-mon'), qOn = emMon ? !!(window.MutaMonitor && MutaMonitor.quemAberto && MutaMonitor.quemAberto()) : !!G.quem;
      var qb = q.gestor ? '<button type="button" role="tab" class="gb-ic" data-gb="quem" data-ic="1" aria-selected="false" aria-pressed="' + qOn + '" title="Quem vê ' + (QV[v] || 'esta subaba') + '">' + svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', 15) + '</button>' : '';
      html = B.map(function (b) { var bt = '<button type="button" role="tab" data-gb="' + b[0] + '" aria-selected="' + (vs === b[0]) + '" title="' + esc(b[2]) + '"' + ((b[0] === 'acervo' && c.urg) || (b[0] === 'del' && nd.u) ? ' data-urg="1"' : '') + '>' + esc(b[1]) + '</button>'; return (b[0] === 'pautas' || b[0] === 'del') ? bt + pautaSel() : bt; }).join('') + qb;
    }
    ['gb-modos', 'gb-modos-m'].forEach(function (id) { var n = $(id); if (n && n.innerHTML !== html) n.innerHTML = html; });
    /* o botão do rodapé marcado é o do grupo */
    if (gr) { var T = { cal: 'tab-gab', cl: 'tab-cl', mon: 'tab-mon' }; ['tab-gab', 'tab-cl', 'tab-mon'].forEach(function (id) { var t = $(id); if (t) { t.setAttribute('aria-selected', String(T[gr] === id)); t.tabIndex = T[gr] === id ? 0 : -1; } });
      try { localStorage.setItem('hero-modo-gab-ult', gr); } catch (e) {}
      if (gr === 'cl') G.clUlt = v; if (gr === 'mon') G.monUlt = v; }
    else { ['tab-gab', 'tab-cl', 'tab-mon'].forEach(function (id) { var t = $(id); if (t) t.setAttribute('aria-selected', 'false'); }); }
    badge();
  }
  /* número no botão Gabinete do cabeçalho: as chegadas (vermelho com urgência), para quem vê o Monitoramento */
  function badge() {
    /* 0.88.25: o número das chegadas volta ao botão Gabinete (Chegadas e liberações saiu do rodapé) */
    var b = $('gab-badge'); if (!b) return;
    /* 12/12/2026: as chegadas são do Monitoramento; o número vai ao botão dele */
    var tmb = $('tab-mon') && $('tab-mon').querySelector('.nav-text b'); if (tmb && !tmb.contains(b)) tmb.appendChild(b);
    var c = chegadas(), n = c.urg || c.n;
    b.hidden = !n; b.textContent = n ? String(n) : ''; b.classList.toggle('tu-urg', !!c.urg);
    b.title = n ? (c.urg ? c.urg + ' chegada(s) com urgência' : c.n + ' chegada(s) hoje') : '';
  }
  function decN() { var x = X(), j = x.dados; if (!j) return { n: 0, u: 0 }; var A = ((j.assinar || {}).assinatura) || []; return { n: A.length, u: A.filter(function (a) { return a.urg; }).length }; }
  function pautaRef() { return ''; }
  /* 0.86.3 (pedido do gestor): o seletor da pauta no próprio botão Pautas, na linha das subabas */
  function pautaSel() { var M = window.MutaMonitor; if (!M || !M.ativas) return ''; var A = M.ativas(), r = M.ref ? M.ref() : ''; if (!A.length) return '';
    return '<select class="gb-ref" data-gb-ref aria-label="Pauta" title="Pauta de referência">' + A.map(function (x) { return '<option value="' + esc(x.date) + '"' + (x.date === r ? ' selected' : '') + '>' + esc(ddmm(x.date)) + (x.naoPublicada ? '*' : '') + '</option>'; }).join('') + '</select>'; }
  function ir(v) {
    if (v === 'quem') { if (aberto('panel-mon')) { if (MutaMonitor.quem) MutaMonitor.quem(); } else { G.quem = !G.quem; pintar(); } modos(); return; }
    if (v === 'dec') v = 'del';
    if (v === 'gab' || v === 'del') { G.dec = v === 'del'; G.viaIr = true; try { if (window.MutaAbas) MutaAbas.ir('gab'); } finally { G.viaIr = false; } pintar(); modos(); return; }
    if (!mon()) return;
    if (!aberto('panel-mon') && window.MutaAbas) { G.viaIr = true; try { MutaAbas.ir('mon'); } finally { G.viaIr = false; } }
    if (MutaMonitor.ir) MutaMonitor.ir(v);
    modos();
  }
  /* 0.87: Chegadas e liberações abre a última subaba do grupo (ou Chegadas, ou Deliberações para quem não vê o Monitoramento) */
  function irCl() { if (pode(quem())) return ir('del'); if (mon()) return ir('chegadas'); }
  (function () { var t = $('tab-cl'); if (t) t.addEventListener('click', function (e) { e.preventDefault(); irCl(); }); })();
  ['gb-modos', 'gb-modos-m'].forEach(function (id) {
    var n = $(id); if (!n) return;
    n.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-gb]'); if (b) ir(b.dataset.gb); });
    n.addEventListener('change', function (e) { var s = e.target.closest && e.target.closest('[data-gb-ref]'); if (s && window.MutaMonitor && MutaMonitor.trocarRef) { MutaMonitor.trocarRef(s.value); modos(); if (G.dec) pintar(); } });
  });
  /* aberto pela navegação (prontuario.js › abrirAba): quem só vê o Monitoramento vai direto às Chegadas */
  function abrir(n) {
    if (G.viaIr) { modos(); return; }
    if (n === 'gab' && !pode(quem()) && mon()) { ir('chegadas'); return; }
    /* 0.87: o botão Calendário abre o calendário; o Monitoramento abre a última subaba dele (não as Chegadas, que ficam em Chegadas e liberações) */
    if (n === 'gab') { G.dec = false; pintar(); }
    if (n === 'mon' && mon() && MutaMonitor.ir && G.monUlt && G.monUlt !== vista() && G.monUlt !== 'mono') { MutaMonitor.ir(G.monUlt); }
    else if (n === 'mon' && mon() && MutaMonitor.ir && vista() === 'mono') { MutaMonitor.ir('chegadas'); }
    modos();
  }

  /* ---------- calendário do mês (como cmtCal) ---------- */
  var MARCOS = { pautarAte: ['P', 'Pautar até'], inicioPreparacao: ['I', 'Início da preparação'], entregaMinutas: ['E', 'Entrega das minutas'], liberacao: ['L', 'Liberação'] };
  function sessoes3(j) { var hj = j.hoje || ''; return (j.agenda || []).filter(function (s) { return s.date >= hj; }).sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(0, 3); }
  function mesNome(d) { return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d); }
  function calendario(j) {
    var m = G.mes || new Date(Date.parse((j.hoje || '2026-01-01').slice(0, 7) + '-01T12:00:00Z')); G.mes = m;
    var y = m.getUTCFullYear(), mo = m.getUTCMonth(), ini = new Date(Date.UTC(y, mo, 1)), nd = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), off = ini.getUTCDay();
    var cor = {}, marca = {}, prod = j.producao || {}, tv = 0, tm = 0;
    sessoes3(j).forEach(function (s, i) { cor[s.date] = i; });
    (j.agenda || []).forEach(function (s) {
      Object.keys(MARCOS).forEach(function (k) { var d = (s.marcos || {})[k]; if (d) (marca[d] = marca[d] || []).push({ l: MARCOS[k][0], s: s.date, t: MARCOS[k][1] + ' · sessão de ' + br(s.date) }); });
      (marca[s.date] = marca[s.date] || []).push({ l: 'S', s: s.date, t: 'Sessão de julgamento · ' + br(s.date), ses: true });
    });
    var h = '', total = Math.ceil((off + nd) / 7) * 7;
    for (var c = 0; c < total; c++) {
      var dt = new Date(Date.UTC(y, mo, c - off + 1)), iso = dt.toISOString().slice(0, 10), den = dt.getUTCMonth() === mo, mk = marca[iso] || [];
      var cls = 'gbn-d' + (den ? '' : ' fora') + (iso === j.hoje ? ' hoje' : '') + (iso === (j.pauta || {}).date ? ' sel' : '');
      var sel = mk.map(function (x) { var ci = cor[x.s]; return '<b class="gbn-mk' + (ci != null ? ' s' + ci : '') + (x.ses ? ' ch' : '') + '" title="' + esc(x.t) + '">' + x.l + '</b>'; }).join('');
      var pr = prod[iso] || null, barras = '';
      if (den && pr && (pr.voto || pr.mono)) {
        tv += pr.voto || 0; tm += pr.mono || 0;
        barras = '<span class="gbn-pd">' + (pr.voto ? '<i class="v" style="height:' + Math.min(13, 3 + pr.voto * 2.2) + 'px" title="' + pr.voto + ' minutas de voto"></i><em>' + pr.voto + '</em>' : '') +
          (pr.mono ? '<i class="m" style="height:' + Math.min(13, 3 + pr.mono * 2.2) + 'px" title="' + pr.mono + ' monocráticas"></i><em class="o">' + pr.mono + '</em>' : '') + '</span>';
      } else if (den && iso <= j.hoje) barras = '<span class="gbn-pd vz">0 · 0</span>';
      h += '<div class="' + cls + '" title="' + esc(mk.map(function (x) { return x.t; }).join(' · ')) + '"><span class="gbn-dn">' + dt.getUTCDate() + '</span>' + (sel ? '<span class="gbn-mks">' + sel + '</span>' : '') + barras + '</div>';
    }
    return '<div class="gbn-cal-h"><button type="button" class="gbn-mb" data-gbn-mes="-1" aria-label="Mês anterior">‹</button><b>' + esc(mesNome(ini)) + '</b><button type="button" class="gbn-mb" data-gbn-mes="1" aria-label="Próximo mês">›</button><button type="button" class="gbn-hoje" data-gbn-mes="0">Hoje</button></div>' +
      '<div class="gbn-wk" aria-hidden="true"><b>D</b><b>S</b><b>T</b><b>Q</b><b>Q</b><b>S</b><b>S</b></div><div class="gbn-dg">' + h + '</div>' +
      '<div class="gbn-tot"><span><i class="v"></i>' + tv + ' minutas de voto no mês</span><span><i class="m"></i>' + tm + ' monocráticas no mês</span></div>';
  }
  /* 12/12/2026 (pedido do gestor) · Próximas sessões no desenho dos indicadores das sessões em preparação: a data e "sessão · em N dias";
     o próximo marco na cor da fase (Pautar verde, Preparação roxo, Entrega ouro, Liberação azul); a régua dos marcos até a sessão — feitos
     cheios, o próximo em anel com o nome embaixo, os seguintes vazados — com o traço vermelho de hoje; e os números da pauta */
  var FASE_COR = { pautarAte: '#2e8a57', inicioPreparacao: '#7a4fb0', entregaMinutas: '#a57829', liberacao: '#1d5f8a', sessao: '#173f3d' };
  var FASE_ROT = { pautarAte: 'Pautar', inicioPreparacao: 'Preparação', entregaMinutas: 'Entrega', liberacao: 'Liberação', sessao: 'Sessão' };
  function marcos(j) {
    var S = sessoes3(j), hj = j.hoje || '', ks = Object.keys(MARCOS), SS = j.sessoes || [];
    if (!S.length) return '<p class="gbn-vz">Sem sessões à frente no calendário.</p>';
    return S.map(function (s, ix) {
      var P = ks.filter(function (k) { return (s.marcos || {})[k]; }).map(function (k) { return { k: k, d: s.marcos[k] }; }).concat([{ k: 'sessao', d: s.date }]);
      var pi = -1; P.forEach(function (x, i) { if (pi < 0 && x.d >= hj) pi = i; }); if (pi < 0) pi = P.length - 1;
      var px = P[pi], cor = FASE_COR[px.k] || '#173f3d', n = dias(s.date, hj), N = P.length;
      var pos = function (i) { return N > 1 ? i / (N - 1) * 100 : 50; };
      /* hoje entre o último marco feito e o próximo, pela data */
      var hp = 0; if (pi > 0) { var a = P[pi - 1], b = P[pi], tot = Math.max(1, dias(b.d, a.d)), fe = Math.max(0, Math.min(tot, dias(hj, a.d))); hp = pos(pi - 1) + (pos(pi) - pos(pi - 1)) * fe / tot; }
      var dots = P.map(function (x, i) { var st = i < pi ? 'f' : i === pi ? 'a' : 'v'; return '<i class="gbn-tk-d ' + st + '" style="left:' + pos(i) + '%" title="' + esc((MARCOS[x.k] ? MARCOS[x.k][1] : 'Sessão de julgamento') + ' · ' + br(x.d)) + '"></i>' + (i === pi ? '<small class="gbn-tk-r" style="left:' + pos(i) + '%">' + esc(FASE_ROT[x.k]) + '</small>' : ''); }).join('');
      var q = SS.filter(function (x) { return x.date === s.date; })[0] || {}, np = q.processos || s.processos || 0;
      return '<div class="gbn-sp" style="--fc:' + cor + '"><p class="gbn-sp-1"><b>' + esc(ddmm(s.date)) + '</b> sessão' + (s.hora ? ' · ' + esc(s.hora) : '') + ' · ' + (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias') + (s.publicada === false ? ' <i class="gbn-sp-np" title="Pauta ainda não publicada">*</i>' : '') + '</p>' +
        '<p class="gbn-sp-2">' + esc(MARCOS[px.k] ? MARCOS[px.k][1] : 'Sessão de julgamento') + ' ' + esc(ddmm(px.d)) + '</p>' +
        '<div class="gbn-tk" aria-hidden="true"><span class="gbn-tk-l"></span><span class="gbn-tk-c" style="width:' + (pi > 0 ? hp : 0) + '%"></span>' + (pi > 0 && px.d !== hj ? '<b class="gbn-tk-h" style="left:' + hp + '%" title="hoje"></b>' : '') + dots + '</div>' +
        '<p class="gbn-sp-3"><b>' + np + '</b> processos&nbsp;&nbsp;<b>' + (q.minutadas || 0) + '</b> entregues<br><b>' + (q.liberadas || 0) + '</b> liberados</p></div>';
    }).join('');
  }
  /* as três próximas sessões, um marco por linha (como cmtMarcos; sem uso desde 12/12/2026) */
  function marcosLista(j) {
    var S = sessoes3(j), hj = j.hoje || '', ks = Object.keys(MARCOS), DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    if (!S.length) return '<p class="gbn-vz">Sem sessões à frente no calendário.</p>';
    return S.map(function (s, ix) {
      var prox = null; ks.forEach(function (k) { var x = (s.marcos || {})[k]; if (x && x >= hj && !prox) prox = k; });
      var lin = function (nome, x, pr) {
        if (!x) return '<li class="vz"><span>' + esc(nome) + '</span><b>não informado</b></li>';
        var d = new Date(x + 'T12:00:00Z'), q = dias(x, hj), st = x < hj ? 'ok' : pr ? 'pr' : '', fx = x < hj ? 'cumprido' : q === 0 ? 'hoje' : q === 1 ? 'amanhã' : 'em ' + q + ' dias';
        return '<li class="' + st + '"><span>' + esc(nome) + '</span><b>' + esc(ddmm(x)) + ' <i>' + DS[d.getUTCDay()] + '</i></b><em>' + fx + '</em></li>';
      };
      var n = dias(s.date, hj);
      return '<div class="gbn-s3 s' + ix + '"><p><b>' + esc(br(s.date)) + '</b>' + (s.hora ? ' <i>' + esc(s.hora) + '</i>' : '') + '</p>' +
        '<p class="gbn-k2">' + (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias') + (s.processos ? ' · ' + s.processos + ' processos' : '') + '</p>' +
        '<ul class="gbn-mls">' + ks.map(function (k) { return lin(MARCOS[k][1], (s.marcos || {})[k], k === prox); }).join('') + lin('Sessão de julgamento', s.date, false) + '</ul></div>';
    }).join('');
  }
  function quando(n) { return n < 0 ? (n === -1 ? 'ontem' : 'há ' + (-n) + ' dias') : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias'; }
  /* marcos da semana: a data do marco em destaque e a sessão ao lado */
  function semana(j) {
    var L = j.prazos || [];
    if (!L.length) return '<p class="gbn-vz">Nenhum marco nesta semana.</p>';
    return L.map(function (x) {
      return '<div class="gbn-it' + (x.dias < 0 ? ' passado' : x.dias <= 2 ? ' atencao' : '') + '"><b>' + esc(br(x.data || x.sessao)) + '</b><span>' + esc(x.marco) + (x.sessao ? ' <small>· sessão de ' + esc(ddmm(x.sessao)) + '</small>' : '') + '</span><time>' + quando(x.dias) + '</time></div>';
    }).join('');
  }
  /* equipe: produtividade pelas regras do gabinete (como pdvPinta); sem ela, minutas e correções nas pautas publicadas */
  function equipe(j) {
    var P = j.produtividade, eq = j.equipe || [], f = function (n) { return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ','); };
    if (!P || P.erro || !(P.linhas || []).length) {
      return eq.length ? eq.map(function (x) { return '<div class="gbn-it"><b>' + esc(x.nome) + '</b><span>' + (x.minutasFeitas || 0) + '/' + (x.minutas || 0) + ' minutas · ' + (x.correcoesFeitas || 0) + '/' + (x.correcoes || 0) + ' correções</span></div>'; }).join('') : '<p class="gbn-vz">Sem produção registrada.</p>';
    }
    return '<p class="gbn-pdk">Pontos de ' + esc(br(P.de)) + ' a ' + esc(br(P.ate)) + ' · ' + P.diasUteis + (P.diasUteis === 1 ? ' dia útil' : ' dias úteis') + '</p>' + P.linhas.map(function (x) {
      var pc = x.pct == null ? null : x.pct, cls = !x.entra ? 'fora' : pc >= 100 ? 'ok' : pc >= P.pertoMeta ? 'perto' : 'baixo', w = pc == null ? 0 : Math.min(100, pc);
      var det = [x.votos ? x.votos + (x.votos === 1 ? ' voto' : ' votos') : '', x.eds ? x.eds + ' ED/AgInt' : '', x.monos ? x.monos + (x.monos === 1 ? ' monocrática' : ' monocráticas') : '', x.correcoes ? x.correcoes + (x.correcoes === 1 ? ' correção' : ' correções') : '', x.pendentes ? x.pendentes + ' na pauta por minutar' : ''].filter(Boolean).join(' · ') || 'sem produção no período';
      return '<div class="gbn-pdv ' + cls + '" title="' + esc(x.situacao || '') + '"><b>' + esc(x.nome) + '</b><span class="gbn-pdv-n">' + f(x.pontos) + (x.entra ? ' <small>/ ' + f(x.meta) + ' pt</small>' : ' pt') + '</span>' +
        (x.entra ? '<span class="gbn-bar"><i style="width:' + w + '%"></i></span><span class="gbn-pc">' + (pc == null ? '—' : pc + '%') + '</span>' : '<span class="gbn-bar fora"></span><span class="gbn-pc">fora</span>') +
        '<small class="gbn-pdv-d">' + esc(det) + '</small></div>';
    }).join('');
  }
  function ausencias(j) {
    var A = j.ausencias || [];
    return A.length ? A.map(function (x) { return '<div class="gbn-it"><b>' + esc(br(x.de)) + (x.ate && x.ate !== x.de ? ' a ' + esc(ddmm(x.ate)) : '') + '</b><span>' + esc(x.nome) + ' · ' + esc(x.tipo) + '</span></div>'; }).join('') : '<p class="gbn-vz">Nenhuma ausência no período.</p>';
  }
  /* 0.88.36 · entradas e saídas do dia: chegadas registradas (com as urgências) e saídas do gabinete (votos liberados, decisões e
     acórdãos assinados, publicações, quem saiu); lidas do Ex Officio a cada 2 min; clicar leva ao Monitoramento › Acervo */
  var ES = { j: null, t: 0, lendo: false, erro: '' };
  function lerES(forca) {
    var S = window.MutaSessao; if (!S || !S.api || ES.lendo || (!forca && ES.j && Date.now() - ES.t < 120e3)) return;
    ES.lendo = true;
    S.api('/api/pauta?fontes=1&objetos=1&dias=1').then(function (j) { ES.j = j; ES.t = Date.now(); ES.erro = ''; ES.lendo = false; pintar(); }, function (e) { ES.lendo = false; ES.erro = (e && e.message) || String(e); pintar(); });
  }
  function esHtml() {
    lerES();
    if (!ES.j) return '<p class="gbn-vz' + (ES.erro ? ' err' : '') + '">' + esc(ES.erro || 'Lendo as entradas e saídas…') + '</p>';
    var E = ES.j.entradas || { n: 0, urg: 0 }, C = (ES.j.saidas || {}).cont || {}, nS = Object.keys(C).reduce(function (a, k) { return a + C[k]; }, 0);
    var it = function (n, r, cls) { return '<li class="' + (cls || '') + (n ? '' : ' z') + '"><b>' + n + '</b><span>' + r + '</span></li>'; };
    var ir = mon() ? ' data-gb-ir="acervo"' : '';
    return '<div class="gbn-es2"><div class="gbn-es-c ent"' + ir + '><p class="gbn-es-t"><span>Entradas</span><b>' + E.n + '</b></p><ul>' + it(E.urg, 'com urgência', 'urg') + it(E.n - E.urg, 'sem urgência') + '</ul></div>' +
      '<div class="gbn-es-c sai"' + ir + '><p class="gbn-es-t"><span>Saídas</span><b>' + nS + '</b></p><ul>' + it(C.liberacao || 0, 'votos liberados', 'lib') + it((C.assinatura || 0) + (C.acordao || 0), 'decisões e acórdãos assinados', 'ass') + it(C.publicacao || 0, 'publicações', 'pub') + it(C.saiu || 0, 'saíram do gabinete', 'sai') + '</ul></div></div>';
  }
  app.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-gb-ir]'); if (b) ir(b.dataset.gbIr); });
  function secao(cls, titulo, sub, corpo) { return '<section class="gbn-q ' + cls + '"><h2>' + titulo + '<span class="gbn-sp"></span>' + (sub ? '<span class="gbn-n">' + esc(sub) + '</span>' : '') + '</h2>' + corpo + '</section>'; }
  function pintar() {
    var q = quem();
    if (!q.on) { app.innerHTML = '<p class="gbn-vz">Entre na sua conta para ver o Gabinete.</p>'; return; }
    if (!pode(q)) { app.innerHTML = (devReal() ? '<div class="gbn-topo">' + rotuloP() + '</div>' : '') + (mon() ? '' : '<p class="gbn-vz">Neste perfil, o Gabinete mostra só as subabas liberadas (Chegadas e Pautas para quem vê o Monitoramento).</p>'); return; }
    var x = X(), j = x.dados;
    /* 0.88.1 (pedido do gestor): sem os botões Atualizar e Abrir no site; o atualizar do cabeçalho vale para todas as telas */
    var topo = '<div class="gbn-topo">' + rotuloP() + '</div>';
    if (x.erro && !j) { app.innerHTML = topo + '<p class="gbn-vz err">' + esc(x.erro) + '</p>'; return; }
    if (!j) { app.innerHTML = topo + '<p class="gbn-vz">Lendo o painel…</p>'; return; }
    /* 0.86.6: quem vê o Gabinete e as Decisões — regra fixa (Desembargador e gestor) */
    if (G.quem) topo += '<div class="gbn-quem"><b>Quem vê ' + (G.dec ? 'as Deliberações' : 'o Gabinete') + '</b><span>Desembargador e gestor. A regra é fixa, sem designação.</span></div>';
    var S = sessoes3(j), au = (j.ausencias || []).length;
    /* 0.86.3 (pedido do gestor): Decisões (subaba): as decisões a assinar, com urgência primeiro; o Para deliberar saiu do Gabinete */
    /* 12/12/2026 (pedido do gestor): Deliberações = as da pauta (dúvidas, pedidos e votos para liberar, pela pauta escolhida no botão) e as decisões a assinar */
    if (G.dec && window.MutaGestao && MutaGestao.pausado && MutaGestao.pausado()) { app.innerHTML = topo + '<div class="gbn-delib gbn-dec">' + MutaGestao.decisoesHtml() + '</div>'; return; } /* 0.89.4: pausado por ora */
    if (G.dec) { var MG = window.MutaGestao || {}; app.innerHTML = topo + '<div class="gbn-delib gbn-dec"><h3 class="gbn-dh">Pauta</h3>' + ((MG.pautaDelibHtml && MG.pautaDelibHtml()) || '<p class="muted">Nenhuma dúvida, pedido ou voto para liberar na pauta.</p>') + '<h3 class="gbn-dh">Decisões</h3>' + (MG.decisoesHtml ? MG.decisoesHtml() : '') + '</div>'; return; }
    app.innerHTML = topo +
      secao('gbn-cal', 'Calendário do <em>gabinete.</em>', 'produção por dia', calendario(j) +
        /* 0.86.3: as ausências num rodapé expansível do calendário, como eventos (Equipe e ausências saiu) */
        '<details class="gbn-aus"' + (G.ausAb ? ' open' : '') + '><summary>Ausências<span class="gbn-n">' + au + '</span></summary><div class="gbn-lst">' + ausencias(j) + '</div></details>') +
      /* 0.88.36 (pedido do gestor): depois do rodapé do calendário, o indicador das entradas e saídas do dia (api/_fontes.js › objetos, dias=1) */
      secao('gbn-es', 'Entradas e saídas <em>do dia.</em>', ES.j ? ddmm(ES.j.hoje) : '', esHtml()) +
      secao('gbn-mar', 'Próximas <em>sessões.</em>', S.length ? S.length + (S.length === 1 ? ' sessão' : ' sessões') : '', '<div class="gbn-ses3">' + marcos(j) + '</div>') +
      secao('gbn-sem', 'Marcos da <em>semana.</em>', (j.prazos || []).length ? (j.prazos.length + (j.prazos.length === 1 ? ' marco' : ' marcos')) : '', '<div class="gbn-lst">' + semana(j) + '</div>');
  }
  app.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-gbn-mes],[data-gbn]'); if (!b) return;
    if (b.dataset.gbn === 'ler') { if (window.MutaGestao && MutaGestao.abrir) MutaGestao.abrir('gab'); return; }
    var j = X().dados || {}, k = Number(b.dataset.gbnMes) || 0;
    if (!k) G.mes = null;
    else { var m = G.mes || new Date(Date.parse((j.hoje || '2026-01-01').slice(0, 7) + '-01T12:00:00Z')); G.mes = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + k, 1, 12)); }
    pintar();
  });
  app.addEventListener('keydown', function (e) { e.stopPropagation(); });

  /* as subabas acompanham o painel aberto e a vista do Monitoramento */
  if (window.MutationObserver) ['panel-gab', 'panel-mon'].forEach(function (id) { var p = $(id); if (p) new MutationObserver(modos).observe(p, { attributes: true, attributeFilter: ['hidden', 'data-mon'] }); });
  document.addEventListener('hero:chegadas', modos);
  document.addEventListener('hero:perfil', function () { modos(); pintar(); });
  document.addEventListener('hero:vercomo', function () { try { modos(); pintar(); } catch (e) {} });
  app.addEventListener('change', function (e) { var s = e.target.closest && e.target.closest('[data-gbn-vc]'); if (!s || !window.MutaPerfil || !MutaPerfil.verComo) return; MutaPerfil.verComo(s.value === 'desenvolvedor' ? '' : s.value); modos(); pintar(); });
  if (window.MutaSessao && MutaSessao.ouvir) MutaSessao.ouvir(function () { G.mes = null; modos(); pintar(); });
  window.MutaPainelGab = { abrir: abrir, pintar: pintar, modos: modos, ir: ir, pode: function (q) { return pode(q || quem()); } };
  modos();
})();
