/* HERO · Monitoramento (0.80.0) — aba do gestor e de quem ele designar (perfil.js › monitor, api/acesso.js › monitoramento).
   - Entradas: processos que chegaram nas tarefas do PJe (fundo.js › chegadas, storage.local "muta-chegadas"), urgentes primeiro.
     Em cada um, "Ler e preencher" abre os autos e a HERO lê tudo, preenche a ficha e grava o inteiro teor no acervo
     (ronda-fundo.js › abrirAutos, autos.js › lerAoAbrir); a urgência pode ser confirmada ou afastada com fundamento
     (ficha: triagem.Urgência - Apreciação "Afastada · sem urgência" e Urgência - Observação; api/pendencias.js encerra o aviso).
   - 0.83 · duas vistas no alto (Chegadas | Pautas, localStorage "hero-mon-vista"): Chegadas são as entradas acima;
     Pautas é o monitoramento das pautas ativas do app (ronda.js, #ronda-app), com a ronda de cada sessão do PJe.
     "Quem vê" vira botão do cabeçalho (só o gestor).
   - 0.83.1 · em Pautas, abaixo da ronda, as Solicitações e as Sustentações (pauta.js, #pauta-app), que saíram da aba Pauta:
     o botão Pauta da barra abre o Controle de pauta do site (prontuario.js › abrirAba).
   - 0.83.12 · duas abas (pedido do gestor): CHEGADAS — análise das tarefas por onde os processos chegam (quantos por tarefa,
     urgentes, lidos e triados; clicar filtra), e a triagem de cada um: inteiro teor (Ler e preencher), categorização
     (classe, assunto, tipo de caso) e ficha (triado e destino), pelos resumos da ficha (/api/pauta?fichas=); PAUTAS —
     deliberações sobre a pauta (Solicitações e Sustentações, pauta.js; dúvidas e diligências em aberto sobre processos das
     pautas ativas, /api/pendencias) e o estado de cada voto (ronda.js: app × PJe, com "Atualizar no app").
     A aba Comunicação mostra só o resumo das chegadas (compactoHtml), com o atalho para cá.
   - Quem vê: só o gestor designa (GET/PUT /api/acesso?monitoramento=1); os designados também recebem os avisos das entradas. */
(function () {
  'use strict';
  var host = document.getElementById('mon-app');
  if (!host || !window.chrome || !chrome.storage) return;
  var M = { ref: '', fDel: '', sol: null, ped: null, cheg: [], lidos: {}, dec: {}, dias: 1, abrindo: {}, erro: {}, afastar: '', equipe: null, quem: null, salvando: false, msgQuem: '', vista: 'chegadas', quemAberto: false, nPautas: null, fechado: false, fichas: {}, lendoFichas: false, tarefa: '', duv: null, erroDuv: '' };
  var VISTAS = ['chegadas', 'tarefas', 'saidas', 'atual', 'ntri', 'sens', 'metas', 'sobr', 'mono', 'pautas']; /* 0.88.34: Vigiados = sens | metas | sobr · 0.88.35: Saídas, Não triados; Tarefas dentro das Chegadas */
  try { var v0 = localStorage.getItem('hero-mon-vista'); if (VISTAS.indexOf(v0) >= 0) M.vista = v0; } catch (e) {}

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(k) { return window.Muta && Muta.formatarCnj ? Muta.formatarCnj(k) : k; }
  function hora(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function ses() { return window.MutaSessao; }
  function gestorReal() { return window.MutaPerfil && MutaPerfil.real() === 'desenvolvedor'; }
  function visivel() { var p = document.getElementById('panel-mon'); return !!(p && !p.hidden); }
  function dg(v) { return String(v || '').replace(/\D/g, ''); }
  /* ---------- estrutura da aba: abas no alto; Pautas = deliberações (Solicitações, Sustentações, dúvidas) e votos (ronda) ---------- */
  var tabs = document.createElement('div'); tabs.id = 'mon-vistas';
  /* 0.83.13 (revisto a pedido do gestor): Pautas = uma linha de contadores — Deliberações (retirada, adiamento, inclusão,
     dúvidas) | Solicitações (sustentação oral, por videoconferência, preferência) — e a lista enxuta, uma linha por item,
     como no Controle de pauta; a lista completa com as ações (pauta.js) fica recolhida abaixo. O estado dos votos vira uma
     faixa no pé, expansível como a Conformidade (#mon-radar), com o radar da pauta atual no título e a ronda dentro. */
  var duvHost = document.createElement('div'); duvHost.id = 'mon-delib'; duvHost.className = 'gx-app';
  var delD = document.createElement('details'); delD.id = 'mon-delib-d'; delD.className = 'mon-delib-d'; delD.innerHTML = '<summary>Deliberações e solicitações da pauta</summary>';
  var gerir = document.createElement('details'); gerir.id = 'mon-gerir'; gerir.innerHTML = '<summary>Lista completa e ações (Solicitações | Sustentações)</summary>';
  var radar = document.createElement('details'); radar.id = 'mon-radar'; radar.className = 'mon-radar';
  radar.innerHTML = '<summary><span class="mr-t">Votos</span><span class="mr-s" id="mr-s"></span><span class="hero-conf-chevron" aria-hidden="true"></span></summary><div class="mr-b"></div>';
  (function montar() {
    var w = host.parentNode, ra = document.getElementById('ronda-app'), pa = document.getElementById('pauta-app');
    if (!w) return;
    w.insertBefore(tabs, host);
    /* 0.88.37 (pedido do gestor): em Minutas e votos, a ronda (estado de cada voto) sai do pé e fica aberta no alto; as deliberações
       e solicitações da pauta vão para baixo, recolhidas (#mon-delib-d), com a lista completa e as ações */
    if (ra) radar.querySelector('.mr-b').appendChild(ra);
    w.appendChild(radar);
    delD.appendChild(duvHost); w.appendChild(delD);
    if (pa) { gerir.appendChild(pa); w.appendChild(gerir); }
    try { radar.open = localStorage.getItem('hero-mon-radar') !== '0'; } catch (e) { radar.open = true; }
    try { delD.open = localStorage.getItem('hero-mon-delib') === '1'; } catch (e) {}
    delD.addEventListener('toggle', function () { try { localStorage.setItem('hero-mon-delib', delD.open ? '1' : '0'); } catch (e) {} });
    radar.addEventListener('toggle', function () { try { localStorage.setItem('hero-mon-radar', radar.open ? '1' : '0'); } catch (e) {} });
  })();
  /* radar da pauta atual no título da faixa (ronda.js › radar) */
  function pintarRadar() {
    var el = document.getElementById('mr-s'); if (!el) return;
    var r = window.MutaRonda && MutaRonda.radar ? MutaRonda.radar() : null;
    if (!r) { el.innerHTML = '<span class="muted">nenhuma pauta ativa</span>'; return; }
    var seg = function (n, rot, cls) { return n ? '<span class="mr-g ' + cls + '" title="' + rot + '"><b>' + n + '</b> ' + rot + '</span>' : ''; };
    el.innerHTML = '<span class="mr-d">' + esc(String(r.date).split('-').reverse().slice(0, 2).join('/')) + '</span>' +
      (r.ronda ? seg(r.sem, 'sem voto', 'sem') + seg(r.com, 'com voto', 'com') + seg(r.lib, 'liberados', 'lib') + seg(r.atu, 'a atualizar', 'atu') + seg(r.conf, 'a conferir', 'conf') + (r.sem + r.com + r.lib ? '' : '<span class="muted">sem processos do gabinete</span>')
        : '<span class="muted">' + r.total + ' na pauta · sem ronda</span>') + (r.rodando ? '<span class="mr-rod">rondando…</span>' : '');
  }

  function carregar() {
    return chrome.storage.local.get(['muta-chegadas', 'hero-lidos', 'hero-urg-decisoes']).then(function (o) {
      M.cheg = o['muta-chegadas'] || []; M.lidos = o['hero-lidos'] || {}; M.dec = o['hero-urg-decisoes'] || {};
    }).catch(function () {}).then(function () { pintar(); lerFichas(); avisar(); });
  }
  function avisar() { pintarCab(); document.dispatchEvent(new CustomEvent('hero:chegadas')); }
  /* resumos da ficha de cada chegada: inteiro teor, categorização e triagem */
  function lerFichas() {
    var S = ses(); if (!S || !S.api || !S.estado || S.estado().estado !== 'on' || M.lendoFichas) return;
    var K = lista().map(function (x) { return dg(x.k); }).filter(function (k) { return k.length === 20; }).slice(0, 150);
    if (!K.length) return;
    M.lendoFichas = true;
    S.api('/api/pauta?fichas=' + K.join(',')).then(function (j) { Object.assign(M.fichas, (j && j.resumos) || {}); }, function () {})
      .then(function () { M.lendoFichas = false; pintar(); });
  }
  function lista() {
    return listaTodas().filter(function (x) { return !M.tarefa || (x.tarefa || 'Sem tarefa informada') === M.tarefa; });
  }
  function listaTodas() {
    var corte = Date.now() - M.dias * 864e5, vistos = {};
    return M.cheg.filter(function (x) { if (Date.parse(x.em) < corte || vistos[x.k]) return false; vistos[x.k] = 1; return true; })
      .sort(function (a, b) { return (b.urg ? 1 : 0) - (a.urg ? 1 : 0) || Date.parse(b.em) - Date.parse(a.em); });
  }

  function item(x) {
    var lido = M.lidos[x.k], dec = M.dec[x.k], err = M.erro[x.k];
    var chips = (x.motivos || []).map(function (m) { return '<span class="mo-chip' + (x.urg ? ' mo-urg' : '') + '">' + esc(m) + '</span>'; }).join('');
    var f = M.fichas[dg(x.k)] || {}, cat = [f.classe, f.assunto].filter(Boolean).join(' · ');
    var estadoUrg = dec ? '<p class="mo-dec ' + (dec.tipo === 'afastada' ? 'mo-dec-af' : 'mo-dec-ok') + '">' + (dec.tipo === 'afastada' ? 'Urgência afastada · ' + esc(dec.fundamento) : 'Urgência confirmada') + ' <span>' + esc(dec.por) + ', ' + esc(hora(dec.em)) + '</span></p>' : '';
    var acoesUrg = x.urg && !dec ? '<button type="button" class="lnk" data-mo="conf:' + esc(x.k) + '">confirmar urgência</button><button type="button" class="lnk" data-mo="afa:' + esc(x.k) + '">afastar</button>' : '';
    var form = M.afastar === x.k ? '<form class="mo-afa" data-mo-form="' + esc(x.k) + '"><label>Por que não é urgente<textarea name="f" rows="2" required maxlength="600" placeholder="Fundamento do afastamento"></textarea></label><div class="mo-act"><button type="submit" class="btn solid sm">Registrar afastamento</button><button type="button" class="btn line sm" data-mo="cancelar">Cancelar</button></div></form>' : '';
    var ler = lido ? '<span class="mo-ok">✓ lido ' + esc(hora(lido.em).slice(-5)) + '</span>'
      : M.abrindo[x.k] ? '<span class="muted">abrindo…</span>'
      : '<button type="button" class="btn solid xs" data-mo="ler:' + esc(x.k) + '" data-tarefa="' + esc(x.tarefa || '') + '" title="Abre os autos, lê tudo, preenche a ficha e grava o inteiro teor">Ler e preencher</button>';
    /* 0.83.13: linha enxuta, como no Controle de pauta — pontos das etapas, número, motivos e hora; abaixo, tarefa e categoria; ações em texto */
    return '<li class="mo-it mo-row' + (x.urg ? ' mo-it-urg' : '') + '"><div class="mo-l1">' + etapas(x) + '<code>' + esc(fmt(x.k)) + '</code>' + (window.MutaPjeAbrir ? MutaPjeAbrir.botao(x.k, x.tarefa) : '') + chips + '<time class="muted">' + esc(hora(x.em).slice(-5)) + '</time></div>' +
      '<div class="mo-l2"><span class="muted">' + esc([x.tarefa, cat].filter(Boolean).join(' · ')) + '</span><span class="mo-act">' + ler + acoesUrg + '</span></div>' + estadoUrg +
      form + (err ? '<p class="status err">' + esc(err) + '</p>' : '') + '</li>';
  }

  /* 0.83.12 · o caminho da triagem de cada chegada: inteiro teor → categorização → ficha */
  function etapas(x) {
    var f = M.fichas[dg(x.k)], lido = M.lidos[x.k];
    if (!f && !lido) return M.lendoFichas ? '<span class="mo-dots muted">…</span>' : '';
    f = f || {};
    var it = f.inteiroTeor || (lido ? 'Lido e gravado' : ''), cat = [f.classe, f.assunto, f.tipoCaso].filter(Boolean).join(' · ');
    var fic = !f.registrado ? 'Sem ficha' : f.triado ? 'Triado' + (f.destino ? ' · ' + f.destino : '') : f.destino ? 'A triar · destino ' + f.destino : 'A triar';
    var d = function (rot, val, ok) { return '<i class="' + (ok ? 'ok' : 'pend') + '" title="' + esc(rot + ': ' + val) + '">' + rot.charAt(0) + '</i>'; };
    return '<span class="mo-dots" aria-label="' + esc('Inteiro teor: ' + (it || 'não lido') + '; categoria: ' + (cat || 'não categorizado') + '; ficha: ' + fic) + '">' +
      d('Inteiro teor', it || 'não lido', !!it && !/sem texto/i.test(it)) + d('Categoria', cat || 'não categorizado', !!(f.classe && f.assunto)) + d('Ficha', fic, !!f.triado) + '</span>';
  }
  /* análise das tarefas: por onde os processos chegam */
  function tarefasHtml() {
    var G = {}, T = listaTodas();
    T.forEach(function (x) {
      var t = x.tarefa || 'Sem tarefa informada', g = G[t] = G[t] || { n: 0, urg: 0, lidos: 0, triados: 0 }, f = M.fichas[dg(x.k)] || {};
      g.n++; if (x.urg) g.urg++; if (M.lidos[x.k] || f.inteiroTeor) g.lidos++; if (f.triado) g.triados++;
    });
    var nomes = Object.keys(G).sort(function (a, b) { return G[b].n - G[a].n || a.localeCompare(b); });
    if (!nomes.length) return '';
    return '<table class="mo-tt"><thead><tr><th>Tarefa</th><th title="Chegadas no período">Cheg.</th><th title="Urgências, liminares e tutelas">Urg.</th><th title="Inteiro teor lido e gravado">Lidos</th><th title="Triados na ficha">Triados</th></tr></thead><tbody>' +
      nomes.map(function (t) { var g = G[t]; return '<tr data-mo="tarefa:' + esc(t) + '" class="' + (M.tarefa === t ? 'sel' : '') + '" tabindex="0" title="Filtrar as chegadas desta tarefa"><td>' + esc(t) + '</td><td>' + g.n + '</td><td' + (g.urg ? ' class="u"' : '') + '>' + g.urg + '</td><td>' + g.lidos + '</td><td>' + g.triados + '</td></tr>'; }).join('') +
      '</tbody></table>' + (M.tarefa ? '<p class="mo-filtro">Só <b>' + esc(M.tarefa) + '</b> · <button type="button" class="lnk" data-mo="tarefa:">ver todas</button></p>' : '');
  }
  function indicador(L) {
    var urg = L.filter(function (x) { return x.urg; }), ind = { lim: 0, tut: 0, urg: 0 };
    urg.forEach(function (x) { var m = (x.motivos || []).join(' ').toLowerCase(); if (/liminar/.test(m)) ind.lim++; else if (/tutela/.test(m)) ind.tut++; else ind.urg++; });
    var partes = [ind.urg ? ind.urg + (ind.urg > 1 ? ' urgências' : ' urgência') : '', ind.lim ? ind.lim + (ind.lim > 1 ? ' liminares' : ' liminar') : '', ind.tut ? ind.tut + (ind.tut > 1 ? ' tutelas' : ' tutela') : ''].filter(Boolean);
    return '<span class="hn-n hn-ind' + (urg.length ? ' hn-n-urg' : '') + '" title="Urgências, liminares e tutelas entre os recém-chegados">' + (partes.length ? partes.join(' · ') : 'sem urgências, liminares ou tutelas') + '</span>';
  }
  /* resumo para a aba Comunicação: o indicador e a lista curta, com o atalho para o Monitoramento › Chegadas */
  function compactoHtml() {
    if (!(window.MutaPerfil && MutaPerfil.monitor())) return '';
    var L = listaTodas();
    return '<details class="hn-sec mo-cheg"' + (M.fechado ? '' : ' open') + '><summary><b>Recém-chegados ao gabinete</b><span class="hn-n">' + L.length + '</span>' + indicador(L) + '</summary>' +
      (L.length ? '<ol class="mo-lc">' + L.slice(0, 8).map(function (x) {
        return '<li class="' + (x.urg ? 'u' : '') + '"><code>' + esc(fmt(x.k)) + '</code>' + (window.MutaPjeAbrir ? MutaPjeAbrir.botao(x.k, x.tarefa) : '') + '<span class="muted">' + esc(x.tarefa || '') + (x.motivos && x.motivos.length ? ' · ' + esc(x.motivos.join(', ')) : '') + '</span></li>';
      }).join('') + '</ol>' + (L.length > 8 ? '<p class="muted mo-vz">e mais ' + (L.length - 8) + '.</p>' : '') : '<p class="muted mo-vz">Nenhuma chegada hoje.</p>') +
      '<p class="mo-ir"><button type="button" class="btn line sm" data-mo-ir="chegadas">Triar no Monitoramento ›</button></p></details>';
  }
  /* dúvidas e diligências em aberto sobre processos das pautas ativas */
  function lerDuvidas() {
    var S = ses(); if (!S || !S.api || !window.MutaRonda) return;
    var A = MutaRonda.ativas(); if (!A.length) { M.duv = []; M.sol = []; M.ped = []; pintarDuv(); return; }
    Promise.all([S.api('/api/pendencias'), S.api('/api/sessoes?pedidos=1').catch(function () { return {}; })].concat(A.map(function (s) { return S.api('/api/pauta?data=' + s.date + '&solicitacoes=1').catch(function () { return {}; }); }))).then(function (r) {
      var mapa = {}, datas = {}, sol = [];
      A.forEach(function (s) { datas[s.date] = 1; });
      r.slice(2).forEach(function (d, i) {
        (((d && d.itens) || []).length ? d.itens : (d && d.previa) || []).forEach(function (it) { mapa[dg(it.cnj)] = { sessao: A[i].date, item: it.item || '' }; });
        ((d && d.solicitacoes) || []).forEach(function (x) { sol.push(Object.assign({ sessao: A[i].date }, x)); });
      });
      M.duv = ((r[0] && r[0].tasks) || []).filter(function (t) { return t && !t.excluida && t.stage !== 'done' && mapa[dg(t.numero)] && !/^Pedido de (retirada|adiamento)\b/i.test(String(t.title || '')); })
        .map(function (t) { return Object.assign({ sessao: mapa[dg(t.numero)].sessao, item: mapa[dg(t.numero)].item }, t); });
      M.sol = sol;
      M.ped = ((r[1] && r[1].registros) || []).filter(function (x) { return x && (datas[x.data] || !x.data || /vincular/i.test(String(x.estado || ''))); })
        .map(function (x) { var m = mapa[dg(x.cnj)]; return Object.assign({ item: m ? m.item : '' }, x); });
      M.erroDuv = '';
    }, function (e) { M.erroDuv = 'Não foi possível ler as deliberações: ' + (e.message || e); }).then(pintarDuv);
  }
  var ETAPA = { todo: 'A fazer', doing: 'Em andamento', review: 'Em revisão', done: 'Concluída' };
  /* categorias da linha de contadores */
  var CATS = [['ret', 'Retirada', 'd'], ['adi', 'Adiamento', 'd'], ['inc', 'Inclusão', 'd'], ['duv', 'Dúvidas', 'd'], ['so', 'Sust. oral', 's'], ['vid', 'Videoconf.', 's'], ['pref', 'Preferência', 's']];
  var CURTO = { ret: 'Retirada', adi: 'Adiam.', inc: 'Inclusão', duv: 'Dúvidas', so: 'Sust. oral', vid: 'Videoconf.', pref: 'Prefer.' };
  function linhasDelib() {
    var L = [];
    (M.sol || []).forEach(function (x) {
      var t = String(x.tipo || ''), c = /retirada/i.test(t) ? 'ret' : /adiamento/i.test(t) ? 'adi' : /inclus/i.test(t) ? 'inc' : /videoconf/i.test(t) ? 'vid' : /presencial|sustenta/i.test(t) ? 'so' : /prefer/i.test(t) ? 'pref' : '';
      if (!c) return;
      L.push({ c: c, cnj: x.cnj, sessao: x.sessao, item: x.item, quem: x.solicitante || '', txt: x.justificativa || x.descricao || '', estado: x.estado || 'Pendente', pend: (x.estado || 'Pendente') === 'Pendente' });
    });
    (M.ped || []).forEach(function (x) {
      var c = x.tipo === 'Preferência' ? 'pref' : x.tipo === 'Presencial' ? 'so' : 'vid';
      L.push({ c: c, cnj: x.cnj, sessao: x.data, item: x.item, quem: [x.advogado, x.oab].filter(Boolean).join(' · '), txt: x.parte ? 'por ' + x.parte : '', estado: x.vinculo || x.estado || 'recebido', pend: /vincular/i.test(String(x.estado || x.vinculo || '')) });
    });
    (M.duv || []).forEach(function (t) { L.push({ c: 'duv', cnj: t.numero, sessao: t.sessao, item: t.item, quem: (t.creator || '') + (t.assignee ? ' → ' + t.assignee : ''), txt: t.title || '', estado: ETAPA[t.stage] || t.stage || '', pend: true }); });
    return L.sort(function (a, b) { return (b.pend - a.pend) || String(a.sessao || '').localeCompare(String(b.sessao || '')) || (Number(a.item) || 0) - (Number(b.item) || 0); });
  }
  function pintarDuv() {
    setTimeout(function () { document.dispatchEvent(new CustomEvent('hero:delib')); }, 0);
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { duvHost.innerHTML = ''; return; }
    if (M.erroDuv) { duvHost.innerHTML = '<p class="status err">' + esc(M.erroDuv) + '</p>'; return; }
    if (!M.duv) { duvHost.innerHTML = '<p class="muted mo-vz">Lendo as deliberações e solicitações das pautas ativas…</p>'; return; }
    var ref = refAtual(window.MutaRonda ? MutaRonda.ativas() : []);
    var L = linhasDelib().filter(function (x) { return !ref || !x.sessao || x.sessao === ref; }), n = {}; L.forEach(function (x) { n[x.c] = (n[x.c] || 0) + 1; });
    var chip = function (c) { return '<button type="button" class="md-c md-c-' + c[2] + (n[c[0]] ? '' : ' z') + '" data-md="' + c[0] + '" aria-pressed="' + (M.fDel === c[0]) + '" title="' + c[1] + '"><b>' + (n[c[0]] || 0) + '</b><span>' + CURTO[c[0]] + '</span></button>'; };
    var V = M.fDel ? L.filter(function (x) { return x.c === M.fDel; }) : L, ROT = {}; CATS.forEach(function (c) { ROT[c[0]] = c[1]; });
    /* uma faixa só: os sete números lado a lado, Deliberações (4) | Solicitações (3), como a faixa de números do Controle de pauta */
    duvHost.innerHTML = '<div class="md-linha" role="group" aria-label="Deliberações e solicitações">' +
      '<span class="md-g md-gd">Deliberações</span><span class="md-g md-gs">Solicitações</span>' +
      CATS.filter(function (c) { return c[2] === 'd'; }).map(chip).join('') + '<span class="md-sep" aria-hidden="true"></span>' + CATS.filter(function (c) { return c[2] === 's'; }).map(chip).join('') + '</div>' +
      (M.fDel ? '<p class="md-f">Só <b>' + esc(ROT[M.fDel]) + '</b> · <button type="button" class="lnk" data-md="">ver todas</button></p>' : '') +
      (V.length ? '<ol class="mdk-l">' + V.map(function (x) { return cartaoDelib(x, ROT); }).join('') + '</ol>' : '<p class="muted mo-vz">Nada ' + (M.fDel ? 'nesta categoria' : 'nas pautas ativas') + '.</p>') +
      /* 0.86.3 (pedido do gestor): do antigo Para deliberar, as dúvidas, os pedidos e os votos a liberar (ações de gestao.js) */
      (window.MutaGestao && MutaGestao.pautaDelibHtml ? '<div class="mon-gx">' + MutaGestao.pautaDelibHtml() + '</div>' : '');
  }
  document.addEventListener('hero:gestao', function () { if (M.vista === 'pautas' && visivel()) pintarDuv(); });
  /* 0.83.18 (pedido do gestor) · cada deliberação ou solicitação vira um cartão como o do painel do Desembargador (/cmt):
     número (abre o prontuário) e copiar, caso (assunto e classe da pauta do app), minuta › correção e a trilha
     Minutado › Corrigido (ou Sem correção) › Liberado, com o pedido como último passo (tracejado dourado), com o estado.
     Só mostra: deferir, indeferir e vincular seguem na lista completa (Lista completa e ações) e no Controle de pauta. */
  var MDK_IC = { m: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', c: '<path d="M5 12.5l4.5 4.5L19 7"/>', l: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    ret: '<path d="M6 6l12 12M18 6L6 18"/>', adi: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', inc: '<path d="M12 5v14M5 12h14"/>', duv: '<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/>',
    so: '<path d="M12 4a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3"/>', vid: '<rect x="3" y="7" width="12" height="10" rx="1.5"/><path d="M15 11l6-3v8l-6-3z"/>', pref: '<path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.3 7 19l1.2-5.6L4 9.6 9.6 9z"/>' };
  function mdkSvg(k, n) { return '<svg viewBox="0 0 24 24" width="' + (n || 12) + '" height="' + (n || 12) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (MDK_IC[k] || '') + '</svg>'; }
  function itemPauta(x) {
    var R = window.MutaRonda && MutaRonda.estado ? MutaRonda.estado() : null, I = R && R.itens && R.itens[x.sessao], d = dg(x.cnj);
    return ((I && I.lista) || []).find(function (i) { return dg(i.cnj) === d; }) || {};
  }
  var MDK_FAM = { ret: 'd', adi: 'd', inc: 'd', duv: 'd', so: 's', vid: 's', pref: 's' };
  /* o que cada tipo traz: pedido interno (quem pediu e a razão), dúvida (de quem para quem e a pergunta), pedido de advogado */
  function mdkCorpo(x) {
    var q = esc(x.quem || ''), t = esc(x.txt || '');
    if (!q && !t) return '';
    if (x.c === 'duv') return '<div class="mdk-x"><span class="mdk-k">Dúvida' + (q ? ' · ' + q : '') + '</span>' + (t ? '<p>' + t + '</p>' : '') + '</div>';
    if (MDK_FAM[x.c] === 's') return '<div class="mdk-x"><span class="mdk-k">Advogado</span><p>' + (q || '—') + (t ? ' <span class="muted">· ' + t + '</span>' : '') + '</p></div>';
    return '<div class="mdk-x"><span class="mdk-k">Pedido' + (q ? ' de ' + q : '') + '</span>' + (t ? '<p>' + t + '</p>' : '') + '</div>';
  }
  function cartaoDelib(x, ROT) {
    /* 0.83.21 (pedido do gestor): os três padrões compactos de gestao.js › MutaCartao — pedido de pauta (retirada, adiamento,
       inclusão: só muda o símbolo e a cor do título), solicitação (sustentação oral, videoconferência, preferência) e
       decisão (dúvida); clicar no número copia, o ícone ao lado abre o processo; sem a trilha das etapas */
    var C = window.MutaCartao, it = itemPauta(x), dd = function (v) { return v ? esc(String(v).slice(0, 10).split('-').reverse().slice(0, 2).join('/')) : ''; };
    var fam = MDK_FAM[x.c] || 'd', fim = !x.pend && /conclu|indefer|deferid|arquiv|cancel/i.test(String(x.estado || ''));
    var meta = [x.sessao ? 'pauta ' + dd(x.sessao) : '', x.item ? 'item ' + esc(x.item) : ''].filter(Boolean).join(' · ');
    var caso = [it.classe, it.assunto].filter(Boolean).join(' · ');
    var q = String(x.quem || ''), t = String(x.txt || ''), tit, quem = q, corpo = '', pad;
    if (fam === 's') { pad = 'sol'; tit = q || 'Advogado não informado'; quem = ''; corpo = t ? '<p class="hc-mm">' + esc(t) + (caso ? ' · ' + esc(caso) : '') + '</p>' : (caso ? '<p class="hc-mm">' + esc(caso) + '</p>' : ''); }
    else if (x.c === 'duv') { pad = 'dec'; tit = t.replace(/^Dúvida:\s*/i, '') || 'Dúvida sobre o processo'; corpo = caso ? '<p class="hc-mm">' + esc(caso) + '</p>' : ''; }
    else { pad = 'ped'; tit = t || ROT[x.c]; corpo = caso ? '<p class="hc-mm">' + esc(caso) + '</p>' : ''; }
    if (!C) return '<li>' + esc(tit) + ' · ' + esc(fmt(dg(x.cnj))) + '</li>';
    return '<li class="mdk-w">' + C.hc({ p: pad, k: x.c, t: tit, quem: quem, meta: meta, st: esc(x.estado || (x.pend ? 'pendente' : '')), stCls: x.pend ? 'pend' : '', cnj: fmt(dg(x.cnj)), corpo: corpo, fim: fim }) + '</li>';
  }
  duvHost.addEventListener('click', function (e) {
    var cp = e.target.closest && e.target.closest('[data-mdk-cp]');
    if (cp) { try { navigator.clipboard.writeText(cp.dataset.mdkCp); cp.classList.add('ok'); setTimeout(function () { cp.classList.remove('ok'); }, 900); } catch (er) {} return; }
  });
  duvHost.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.moAbrir) e.target.click(); });
  duvHost.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-md]'); if (!b) return; M.fDel = M.fDel === b.dataset.md ? '' : b.dataset.md; pintarDuv(); });
  function quemHtml() {
    if (!gestorReal()) return '';
    if (!M.equipe) return '<section class="card mo-card"><div class="mo-h"><h3>Quem vê o Monitoramento</h3></div><p class="muted">Carregando a equipe…</p></section>';
    var marcados = M.quem || [];
    return '<section class="card mo-card"><div class="mo-h"><h3>Quem vê o Monitoramento</h3><span class="muted">além de você; recebem também os avisos</span></div>' +
      '<div class="mo-quem">' + M.equipe.map(function (n) { return '<label><input type="checkbox" data-mo-quem="' + esc(n) + '"' + (marcados.indexOf(n) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>'; }).join('') + '</div>' +
      '<div class="mo-act"><button type="button" class="btn solid sm" data-mo="salvar-quem"' + (M.salvando ? ' disabled' : '') + '>' + (M.salvando ? 'Gravando…' : 'Gravar') + '</button>' + (M.msgQuem ? '<span class="status' + (/Não/.test(M.msgQuem) ? ' err' : ' ok') + '">' + esc(M.msgQuem) + '</span>' : '') + '</div></section>';
  }

  /* 0.83.12 · abas Chegadas | Pautas (#mon-vistas); #panel-mon[data-mon] mostra uma ou outra (hero-design.css) */
  function vistaAplicar() {
    var p = document.getElementById('panel-mon'); if (p) p.dataset.mon = M.vista;
    var r = document.getElementById('ronda-app'); if (r && window.MutaPerfil && MutaPerfil.monitor()) r.hidden = M.vista !== 'pautas';
    host.hidden = M.vista !== 'chegadas';
    listHost.hidden = !LISTAS[M.vista];
    if (tarHost) tarHost.hidden = M.vista !== 'tarefas' && M.vista !== 'chegadas';
    if (objHost) objHost.hidden = M.vista !== 'saidas' && M.vista !== 'ntri' && M.vista !== 'atual';
    if (acSub) { acSub.hidden = !ACV[M.vista]; pintarAcSub(); }
    if (fontesHost) fontesHost.hidden = M.vista === 'mono'; /* 0.88.34: a Monocráticas é das Deliberações */
    [duvHost, gerir, radar, delD].forEach(function (x) { if (x) x.hidden = M.vista !== 'pautas'; });
  }
  function refAtual(A) {
    /* 0.83.17: a pauta de referência sempre começa na imediatamente próxima (não se lembra a escolha entre aberturas) */
    var ok = A.some(function (x) { return x.date === M.ref; });
    return ok ? M.ref : (A[0] ? A[0].date : '');
  }
  /* 0.83.17 (pedido do gestor): no cabeçalho, no lugar do botão Monitoramento, dois botões — Chegadas e Pauta — e, no
     botão Pauta, o seletor da sessão (começa sempre na imediatamente próxima). As abas Chegadas | Pautas e o seletor que
     ficavam no alto do painel saíram; ali fica só o atalho da pauta no Controle de pauta do Ex Officio e o "Quem vê". */
  var ICO_CHEG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M5.5 6h13L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/></svg>';
  var ICO_PAUTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M8 3v4M16 3v4M4 10h16M8 14h5M8 17h8"/></svg>';
  var cab = document.createElement('span'); cab.id = 'tu-mon'; cab.className = 'tu-mon';
  function ddmm(d) { return String(d || '').split('-').reverse().slice(0, 2).join('/'); }
  function pintarCab() {
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { cab.innerHTML = ''; return; }
    var aberto = visivel(), L = listaTodas(), urg = L.filter(function (x) { return x.urg; }).length;
    var A = window.MutaRonda && MutaRonda.ativas ? MutaRonda.ativas() : [], ref = refAtual(A);
    var selC = aberto && M.vista === 'chegadas', selP = aberto && M.vista === 'pautas';
    var sel = A.length ? '<select data-tu-ref aria-label="Sessão da pauta" title="Sessão da pauta">' + A.map(function (x) {
      return '<option value="' + esc(x.date) + '"' + (x.date === ref ? ' selected' : '') + (x.naoPublicada ? ' title="Pauta ainda não publicada à equipe"' : '') + '>Pauta ' + esc(ddmm(x.date)) + (x.naoPublicada ? '*' : '') + '</option>'; }).join('') + '</select>' : '<span class="nav-text"><b>Pauta</b></span>';
    cab.innerHTML = '<button type="button" class="tu-mon-b" data-tu-mon="chegadas" aria-selected="' + selC + '" title="Chegadas nas tarefas" aria-label="Chegadas nas tarefas' + (L.length ? ': ' + L.length + (urg ? ', ' + urg + ' urgentes' : '') : '') + '">' +
        '<span class="nav-icon" aria-hidden="true">' + ICO_CHEG + '</span><span class="nav-text"><b>Chegadas' + (L.length ? ' <span class="conf-badge' + (urg ? ' tu-urg' : '') + '">' + (urg || L.length) + '</span>' : '') + '</b></span></button>' +
      '<span class="tu-mon-b tu-pauta" aria-selected="' + selP + '"><button type="button" data-tu-mon="pautas" title="Pauta: deliberações, solicitações e votos" aria-label="Abrir a pauta"><span class="nav-icon" aria-hidden="true">' + ICO_PAUTA + '</span></button>' + sel + '</span>';
  }
  cab.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-tu-mon]'); if (!b) return;
    abrirPainel(b.dataset.tuMon);
  });
  function trocarRef(e) {
    var sel = e.target.closest && e.target.closest('[data-tu-ref]'); if (!sel) return;
    M.ref = sel.value;
    if (window.MutaRonda && MutaRonda.ref) MutaRonda.ref(M.ref);
    abrirPainel('pautas'); pintarDuv(); pintarRadar(); pintarAbas();
  }
  cab.addEventListener('change', trocarRef);
  /* 0.84: Chegadas e Pauta são subabas do Gabinete (painel-gabinete.js); o seletor da sessão fica no alto da Pauta */
  tabs.addEventListener('change', trocarRef);
  function abrirPainel(v) {
    if (!visivel() && window.MutaAbas) MutaAbas.ir('mon');
    irVista(v);
  }
  (function () {
    var p = document.getElementById('panel-mon');
    if (p && window.MutationObserver) new MutationObserver(pintarCab).observe(p, { attributes: true, attributeFilter: ['hidden'] });
  })();
  function pintarAbas() {
    pintarCab();
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { tabs.innerHTML = ''; return; }
    var A = window.MutaRonda && MutaRonda.ativas ? MutaRonda.ativas() : [], ref = refAtual(A);
    var atalho = M.vista === 'pautas' && ref ? '<a class="mo-ref-a" href="https://www.gabinete-cmt.com/#controle:' + esc(ref) + '" target="_blank" rel="noopener" title="Abrir esta pauta no Controle de pauta do Ex Officio">Pauta de ' + esc(ddmm(ref)) + ' no Controle de pauta <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>' : '';
    /* 0.86.6 (pedido do gestor): o "Quem vê" virou ícone na linha das subabas (painel-gabinete.js › modos) */
    var quem = '';
    /* 0.86.3: o seletor da pauta foi para o botão Pautas da linha das subabas */
    var sel = false && M.vista === 'pautas' && A.length ? '<label class="mo-ref"><span>Pauta</span><select data-tu-ref aria-label="Sessão da pauta" title="Sessão da pauta">' + A.map(function (x) {
      return '<option value="' + esc(x.date) + '"' + (x.date === ref ? ' selected' : '') + (x.naoPublicada ? ' title="Pauta ainda não publicada à equipe"' : '') + '>' + esc(ddmm(x.date)) + (x.naoPublicada ? '*' : '') + '</option>'; }).join('') + '</select></label>' : '';
    tabs.innerHTML = sel || atalho || quem ? '<div class="mo-topo">' + sel + atalho + quem + '</div>' + (M.quemAberto ? quemHtml() : '') : '';
  }
  function pintar() {
    vistaAplicar(); pintarAbas();
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { host.innerHTML = ''; return; }
    var L = lista(), T = listaTodas();
    /* 0.86.13 (pedido do gestor): o relatório de chegadas no gerador padrão dos relatórios do Monitoramento (dia, semana ou mês) */
    var rel = chrome.runtime && chrome.runtime.getURL ? '<button type="button" class="btn line sm" data-mo="relatorio:" title="Chegadas do dia, da semana ou do mês, para imprimir ou salvar em PDF">Relatório</button>' : '';
    host.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Tarefas de chegada</p>' + /* 0.86.12 (pedido do gestor): sem o seletor Hoje · 3 dias · 7 dias; as chegadas são as do dia */ rel + '</div>' +
      '<p class="mo-res"><b>' + T.length + '</b> chegaram ' + indicador(T) + '</p>' + tarefasHtml() + '</section>' +
      '<section class="mo-sec"><p class="mo-eb">Triagem das chegadas · inteiro teor, categorização e ficha</p>' +
      (L.length ? '<ol class="mo-l">' + L.map(item).join('') + '</ol>' : '<p class="muted mo-vz">Nenhuma entrada no período. As chegadas aparecem quando a lista de tarefas do PJe é aberta.</p>') + '</section>';
    if (M.vista === 'ntri' && typeof pintarObjetos === 'function') pintarObjetos(); /* 0.88.39: a triagem inicial das chegadas também na Triagem */
  }

  function decidir(k, tipo, fundamento) {
    var S = ses(), cnj = fmt(k); if (!S || !S.api) return Promise.reject(new Error('sem sessão do Ex Officio'));
    var x = M.cheg.find(function (c) { return c.k === k; }) || {}, mot = (x.motivos || []).join(' ').toLowerCase();
    var tipoUrg = /liminar/.test(mot) ? 'Liminar em mandado de segurança' : /suspensivo/.test(mot) ? 'Efeito suspensivo' : /tutela|urg/.test(mot) ? 'Tutela de urgência' : 'Outra';
    return S.api('/api/pauta?ficha=' + encodeURIComponent(cnj)).then(function (j) {
      var t = (j && j.operacional && j.operacional.triagem) || {}, campos = {};
      if (!t['Urgência']) campos['triagem.Urgência'] = tipoUrg;
      if (tipo === 'afastada') {
        var quem = (S.estado().usuario || '').toUpperCase(), dia = new Date().toLocaleDateString('pt-BR');
        campos['triagem.Urgência - Apreciação'] = 'Afastada · sem urgência';
        campos['triagem.Urgência - Observação'] = (t['Urgência - Observação'] ? t['Urgência - Observação'] + '\n' : '') + 'Afastada por ' + quem + ' em ' + dia + ': ' + fundamento;
      } else if (!t['Urgência - Apreciação'] || /^Afastada/.test(t['Urgência - Apreciação'])) campos['triagem.Urgência - Apreciação'] = 'Pendente · não apreciada';
      return S.api('/api/pauta?ficha=1', { method: 'POST', body: JSON.stringify({ cnj: cnj, campos: campos }) });
    }).then(function () {
      M.dec[k] = { tipo: tipo, fundamento: fundamento || '', por: (S.estado().usuario || '').toUpperCase(), em: new Date().toISOString() };
      return chrome.storage.local.set({ 'hero-urg-decisoes': M.dec });
    });
  }

  /* 12/12/2026 (pedido do gestor) · subabas do Monitoramento com listas e relatório: Casos sensíveis, Metas do CNJ, Sobrestados e
     Monocráticas terminativas, lidos das mesmas rotas do Monitoramento do Ex Officio (/api/pauta?sens|metas|sobr|mono=1). Relatório:
     planilha CSV (abre no Excel) ou impressão/PDF, com as colunas da lista. Só lê. */
  var listHost = document.createElement('div'); listHost.id = 'mon-lista'; listHost.className = 'gx-app mon-lista'; listHost.hidden = true;
  (function () { if (host.parentNode) host.parentNode.insertBefore(listHost, host.nextSibling); })();
  var LST = {};
  function dmy(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v || ''); }
  function dias(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); if (!m) return ''; var d = Math.floor((Date.now() - Date.parse(m[0] + 'T12:00:00Z')) / 864e5); return d >= 0 ? d + ' d' : ''; }
  var LISTAS = {
    sens: { t: 'Casos sensíveis', q: 'sens=1', cols: [['Processo', function (x) { return x.cnj; }], ['Categoria', function (x) { return (x.acomp || {}).cat || x.catAuto || ''; }], ['Tarefa', function (x) { return x.tarefa || ''; }], ['Desde', function (x) { return dmy(x.desde) + (x.desde ? ' · ' + dias(x.desde) : ''); }], ['Cumprimento', function (x) { return (x.acomp || {}).cumprimento || ''; }], ['Próxima verificação', function (x) { return dmy((x.acomp || {}).proxVer || (x.acomp || {}).proxima || ''); }], ['Responsável', function (x) { return (x.acomp || {}).resp || ''; }]] },
    metas: { t: 'Metas do CNJ', q: 'metas=1', cols: [['Processo', function (x) { return x.cnj; }], ['Meta', function (x) { return (x.metas || []).map(function (n) { return 'Meta ' + n; }).join(', '); }], ['Fase', function (x) { return x.fase || ''; }], ['Tarefa', function (x) { return x.tarefa || ''; }], ['Desde', function (x) { return dmy(x.desde) + (x.desde ? ' · ' + dias(x.desde) : ''); }], ['Situação', function (x) { return (x.acomp || {}).ctrl || ''; }], ['Próxima providência', function (x) { return (x.acomp || {}).prox || ''; }], ['Prazo', function (x) { return dmy((x.acomp || {}).prazo || ''); }], ['Responsável', function (x) { return (x.acomp || {}).resp || ''; }]] },
    sobr: { t: 'Sobrestados e suspensos', q: 'sobr=1', cols: [['Processo', function (x) { return x.cnj; }], ['Motivo', function (x) { return (x.acomp || {}).motivo || x.motivoAuto || ''; }], ['Tema', function (x) { return (x.acomp || {}).tema || (x.temasAuto || []).join(', '); }], ['Situação do precedente', function (x) { return (x.acomp || {}).sitPrec || ''; }], ['Previsão de retirada', function (x) { return (x.acomp || {}).semPrev === 'Sim' ? 'sem previsão' : dmy((x.acomp || {}).previsao || ''); }], ['Desde', function (x) { return dmy(x.desde) + (x.desde ? ' · ' + dias(x.desde) : ''); }], ['Responsável', function (x) { return (x.acomp || {}).resp || ''; }]] },
    mono: { t: 'Monocráticas terminativas', q: 'mono=1', filtro: function (x) { return x.mono; }, cols: [['Processo', function (x) { return x.cnj; }], ['Etapa', function (x) { return x.publicado ? 'Publicada' : x.assinado ? 'Assinada' : x.dataLiberacao ? 'Enviada' : x.dataCorrecao ? 'Revisada' : x.dataMinuta ? 'Minutada' : 'A minutar'; }], ['Minuta', function (x) { return [x.servidor, dmy(x.dataMinuta)].filter(Boolean).join(' · '); }], ['Revisão', function (x) { return [x.corretor, dmy(x.dataCorrecao)].filter(Boolean).join(' · '); }], ['Assinada em', function (x) { return dmy(x.dataAssinatura); }], ['Publicada em', function (x) { return dmy(x.dataPublicacao); }], ['Prazo', function (x) { return dmy(x.prazo); }]] }
  };
  function lerLista(v, forca) {
    var L = LISTAS[v], S = ses(); if (!L) return;
    if (LST[v] && !forca) { pintarLista(v); return; }
    LST[v] = { lendo: true }; pintarLista(v);
    if (!S || !S.api) { LST[v] = { erro: 'Entre no Ex Officio para ver esta lista.' }; pintarLista(v); return; }
    S.api('/api/pauta?' + L.q).then(function (j) { var I = (j && j.itens) || []; if (L.filtro) I = I.filter(L.filtro); LST[v] = { itens: I, em: (j && j.atualizadoEm) || '' }; pintarLista(v); }, function (e) { LST[v] = { erro: (e && e.message) || String(e) }; pintarLista(v); });
  }
  function linhasLista(v) { var L = LISTAS[v], X = LST[v] || {}; return (X.itens || []).map(function (x) { return L.cols.map(function (c) { try { return String(c[1](x) || ''); } catch (e) { return ''; } }); }); }
  /* 0.88.34 (pedido do gestor): Sensíveis, Metas e Sobrestados são uma subaba só, Vigiados, com os três como filtros */
  var VIG = { sens: 'Sensíveis', metas: 'Metas do CNJ', sobr: 'Sobrestados' };
  try { var vg0 = localStorage.getItem('hero-mon-vig'); if (VIG[vg0]) M.vigUlt = vg0; } catch (e) {}
  function pintarLista(v) {
    pintarLista0(v);
    if (M.vista !== v || !VIG[v]) return;
    listHost.insertAdjacentHTML('afterbegin', '<div class="mo-vig" role="tablist" aria-label="Vigiados">' + Object.keys(VIG).map(function (k) { var X = LST[k] || {}, n = X.itens ? (LISTAS[k].filtro ? X.itens.filter(LISTAS[k].filtro) : X.itens).length : null;
      return '<button type="button" role="tab" data-mo-vig="' + k + '" aria-selected="' + (k === v) + '">' + VIG[k] + (n != null ? ' <i>' + n + '</i>' : '') + '</button>'; }).join('') + '</div>');
  }
  listHost.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo-vig]'); if (b) { e.stopPropagation(); irVista(b.dataset.moVig); } }, true);
  function pintarLista0(v) {
    if (M.vista !== v) return;
    var L = LISTAS[v], X = LST[v] || {};
    if (X.lendo) { listHost.innerHTML = '<p class="muted mo-vz">Lendo ' + esc(L.t.toLowerCase()) + '…</p>'; return; }
    if (X.erro) { listHost.innerHTML = '<p class="muted mo-vz">' + esc(X.erro) + '</p>'; return; }
    var R = linhasLista(v);
    listHost.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">' + esc(L.t) + ' · ' + R.length + '</p><span class="ml-ac"><button type="button" class="btn line sm" data-ml="csv" title="Baixar a lista em planilha (CSV, abre no Excel)">Planilha</button><button type="button" class="btn line sm" data-ml="pdf" title="Relatório para imprimir ou salvar em PDF">Relatório</button><button type="button" class="btn line sm" data-ml="ler" title="Ler de novo">Atualizar</button></span></div>' +
      (R.length ? '<div class="ml-tw"><table class="ml-t"><thead><tr>' + L.cols.map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' + R.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i ? '' : ' class="ml-cnj"') + '>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted mo-vz">Nenhum processo nesta lista.</p>') + '</section>';
  }
  function relatorio(v, modo) {
    var L = LISTAS[v], R = linhasLista(v), cab = L.cols.map(function (c) { return c[0]; });
    if (modo === 'csv') { var q = function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }; var txt = '﻿' + [cab].concat(R).map(function (r) { return r.map(q).join(';'); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = L.t.replace(/\s+/g, '-').toLowerCase() + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000); return; }
    var w = window.open('', '_blank'); if (!w) return;
    w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(L.t) + '</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#203b39}h1{font:600 16px Georgia,serif;margin:0 0 4px}p{margin:0 0 12px;color:#5b666a}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d8d3c6;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f3f1e8;font-size:11px}td:first-child{font-family:ui-monospace,monospace;white-space:nowrap}</style></head><body><h1>' + esc(L.t) + '</h1><p>Gabinete do Des. Fed. Carlos Muta · ' + R.length + ' processo(s) · ' + new Date().toLocaleString('pt-BR') + '</p><table><thead><tr>' + cab.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + R.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></body></html>');
    w.document.close(); setTimeout(function () { try { w.print(); } catch (e) {} }, 300);
  }
  listHost.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-ml]'); if (!b) return; var k = b.dataset.ml; if (k === 'ler') lerLista(M.vista, true); else relatorio(M.vista, k); });
  function irVista(v) {
    if (v === 'acervo') v = M.acUlt || 'chegadas'; /* 0.88.35: Acervo = Entradas | Saídas | Atualizações (DataJud e DJEN) */
    if (ACV[v]) { M.acUlt = v === 'tarefas' ? 'chegadas' : v; try { localStorage.setItem('hero-mon-ac', M.acUlt); } catch (er) {} }
    if (v === 'vig') v = M.vigUlt || 'sens'; /* 0.88.34: Vigiados abre o último filtro (Sensíveis, Metas ou Sobrestados) */
    if (VIG[v]) { M.vigUlt = v; try { localStorage.setItem('hero-mon-vig', v); } catch (er) {} }
    M.vista = VISTAS.indexOf(v) >= 0 ? v : 'chegadas'; try { localStorage.setItem('hero-mon-vista', M.vista); } catch (er) {}
    pintar();
    if (M.vista === 'pautas') { if (window.MutaRonda) MutaRonda.abrir(); if (window.MutaPauta) setTimeout(function () { MutaPauta.abrir(); }, 0); lerDuvidas(); }
    else if (LISTAS[M.vista]) { lerLista(M.vista); }
    else if (M.vista === 'tarefas') { pintarTarefas(); }
    else if (M.vista === 'saidas' || M.vista === 'ntri' || M.vista === 'atual') { lerObjetos(); if (M.vista === 'ntri') carregar(); }
    else { carregar(); pintarTarefas(); if (M.vista === 'chegadas') lerObjetos(); }
    if (M.vista !== 'mono') lerFontes();
  }
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mo-v],[data-mo-q]'); if (!b) return;
    if (b.dataset.moV) return irVista(b.dataset.moV);
    M.quemAberto = !M.quemAberto; if (M.quemAberto) lerQuem(); pintarAbas();
  });
  tabs.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo]'); if (b && b.dataset.mo === 'salvar-quem') clique(b, e); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mo-ir],[data-mo-abrir]'); if (!b) return;
    if (b.dataset.moIr) { abrirPainel(b.dataset.moIr); return; }
    var BR = window.MutaProntuarioBridge; if (window.MutaAbas) MutaAbas.ir('pront'); if (BR && BR.abrirProcesso) BR.abrirProcesso(fmt(b.dataset.moAbrir));
  });
  host.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset && /^tarefa:/.test(e.target.dataset.mo || '')) clique(e.target, e); });
  host.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo]'); if (b) clique(b, e); });
  function clique(b, e) {
    var a = b.dataset.mo, k = a.slice(a.indexOf(':') + 1);
    if (/^dias:/.test(a)) { M.dias = Number(k) || 1; pintar(); lerFichas(); }
    else if (a === 'relatorio:') { var ur = chrome.runtime.getURL('relatorio-monitoramento.html'); fetch(ur, { method: 'HEAD' }).then(function (r) { chrome.tabs.create({ url: r.ok ? ur + '?tipo=chegadas&per=dia' : chrome.runtime.getURL('relatorio.html') }); }, function () { chrome.tabs.create({ url: chrome.runtime.getURL('relatorio.html') }); }); }
    else if (/^tarefa:/.test(a)) { M.tarefa = M.tarefa === k ? '' : k; pintar(); }
    else if (/^ler:/.test(a)) {
      M.abrindo[k] = true; delete M.erro[k]; pintar();
      chrome.runtime.sendMessage({ tipo: 'hero-abrir-autos', numero: k, tarefa: b.dataset.tarefa || '' }).then(function (r) {
        delete M.abrindo[k]; if (!r || !r.ok) M.erro[k] = 'Não abriu: ' + ((r && r.erro) || 'sem resposta da extensão'); pintar();
      });
    }
    else if (/^conf:/.test(a)) { delete M.erro[k]; decidir(k, 'confirmada').then(pintar, function (er) { M.erro[k] = 'Não gravou: ' + er.message; pintar(); }); }
    else if (/^afa:/.test(a)) { M.afastar = k; pintar(); var t = host.querySelector('[data-mo-form] textarea'); if (t) t.focus(); }
    else if (a === 'cancelar') { M.afastar = ''; pintar(); }
    else if (a === 'salvar-quem') {
      var nomes = Array.prototype.map.call(tabs.querySelectorAll('[data-mo-quem]:checked'), function (i) { return i.dataset.moQuem; });
      M.salvando = true; M.msgQuem = ''; pintar();
      ses().api('/api/acesso?monitoramento=1', { method: 'PUT', body: JSON.stringify({ nomes: nomes }) }).then(function (j) { M.quem = j.nomes || nomes; M.msgQuem = 'Gravado.'; }, function (er) { M.msgQuem = 'Não gravou: ' + er.message; })
        .then(function () { M.salvando = false; pintar(); });
    }
  }
  host.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('[data-mo-form]'); if (!f) return;
    e.preventDefault();
    var k = f.dataset.moForm, fund = String(f.f.value || '').trim(); if (!fund) return;
    decidir(k, 'afastada', fund).then(function () { M.afastar = ''; pintar(); }, function (er) { M.erro[k] = 'Não gravou: ' + er.message; pintar(); });
  });
  chrome.storage.onChanged.addListener(function (ch, area) {
    if (area !== 'local' || !(ch['muta-chegadas'] || ch['hero-lidos'])) return;
    if (ch['muta-chegadas']) M.cheg = ch['muta-chegadas'].newValue || [];
    if (ch['hero-lidos']) M.lidos = ch['hero-lidos'].newValue || {};
    if (visivel()) { pintar(); if (ch['hero-lidos']) { M.fichas = {}; setTimeout(lerFichas, 4000); } }
    avisar();
  });
  document.addEventListener('hero:perfil', function () { pintar(); pintarDuv(); });
  document.addEventListener('hero:pautas', function (e) {
    pintarCab();
    if (window.MutaRonda && MutaRonda.ref) { var A = MutaRonda.ativas(), r = refAtual(A); if (r && MutaRonda.ref() !== r) { MutaRonda.ref(r); return; } }
    pintarRadar(); if (M.vista === 'pautas' && !tabs.contains(document.activeElement)) pintarAbas(); var n = e.detail && e.detail.n; if (n === M.nPautas) return; M.nPautas = n; pintarAbas(); if (M.vista === 'pautas' && M.duv === null) lerDuvidas(); });

  function lerQuem() {
    if (!gestorReal() || M.equipe || !ses() || !ses().api) return;
    ses().api('/api/acesso?monitoramento=1').then(function (j) { M.equipe = j.equipe || []; M.quem = j.nomes || []; }, function () { M.equipe = []; M.quem = []; }).then(pintarAbas);
  }
  document.addEventListener('toggle', function (e) { if (e.target && e.target.classList && e.target.classList.contains('mo-cheg')) M.fechado = !e.target.open; }, true);
  /* ---------- 0.88.34 (pedido do gestor) · Monitoramento focado no PJe: faixa das Fontes e a subaba Tarefas ----------
     Fontes: a leitura das tarefas do PJe (automática a cada 2 h, das 7h às 19h, em dias úteis, e sob pedido; monitor-fundo.js),
     o envio ao acervo fonte (com a trava dos 80%), DJEN (diária, 6h40), DataJud (de 6 em 6 h), a ronda das sessões e o
     Painel gerencial (carga completa, no Caput). Tarefas: o retrato da última leitura e a diferença para a anterior. Só lê. */
  var fontesHost = document.createElement('details'); fontesHost.id = 'mon-fontes'; fontesHost.className = 'mon-fontes';
  var tarHost = document.createElement('div'); tarHost.id = 'mon-tarefas'; tarHost.className = 'gx-app mon-tar'; tarHost.hidden = true;
  var acSub = document.createElement('div'); acSub.id = 'mon-acsub'; acSub.className = 'mo-vig mo-acsub'; acSub.setAttribute('role', 'tablist'); acSub.setAttribute('aria-label', 'Acervo'); acSub.hidden = true;
  var ACV = { chegadas: 1, tarefas: 1, saidas: 1, atual: 1 };
  try { var ac0 = localStorage.getItem('hero-mon-ac'); if (ACV[ac0]) M.acUlt = ac0; } catch (e) {}
  var objHost = document.createElement('div'); objHost.id = 'mon-obj'; objHost.className = 'gx-app mon-obj'; objHost.hidden = true;
  (function () { var w = host.parentNode; if (!w) return; w.insertBefore(fontesHost, host); w.insertBefore(acSub, host); w.insertBefore(tarHost, host.nextSibling); w.insertBefore(objHost, host);
    try { fontesHost.open = localStorage.getItem('hero-mon-fontes') === '1'; } catch (e) { fontesHost.open = false; } /* recolhida por padrão: o resumo fica na linha do título */
    fontesHost.addEventListener('toggle', function () { try { localStorage.setItem('hero-mon-fontes', fontesHost.open ? '1' : '0'); } catch (e) {} }); })();
  var FT = { api: null, apiT: 0, st: {}, lendo: false, prog: '', msg: '', aberta: {} };
  var CH_ST = ['hero-mon-ultima', 'hero-mon-retrato', 'hero-mon-dif', 'hero-mon-hist', 'hero-mon-envio', 'hero-mon-pulada', 'hero-ronda-ultima'];
  function hm(iso) { var d = new Date(iso); if (!iso || isNaN(d)) return '—'; var h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), hj = new Date().toDateString() === d.toDateString(); return hj ? h : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + h; }
  function haQuanto(iso) { var m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (!isFinite(m)) return ''; return m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : m < 1440 ? 'há ' + Math.floor(m / 60) + ' h' : 'há ' + Math.floor(m / 1440) + ' d'; }
  /* 0.91.0: a leitura automática (sonda de urgências) roda nestes horários dos dias úteis — os mesmos de monitor-fundo.js */
  var HORARIOS_SONDA = ['08:00', '12:00', '13:30', '15:00', '16:30', '18:00'];
  function proxPje() { var ag = new Date();
    for (var k = 0; k < 8; k++) { var d = new Date(ag.getFullYear(), ag.getMonth(), ag.getDate() + k), w = d.getDay(); if (w < 1 || w > 5) continue;
      for (var i = 0; i < HORARIOS_SONDA.length; i++) { var p = HORARIOS_SONDA[i].split(':'), a = new Date(d.getFullYear(), d.getMonth(), d.getDate(), +p[0], +p[1]); if (a > ag) return a; } }
    return new Date(ag.getTime() + 864e5); }
  function lerFontes(forca) {
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { fontesHost.innerHTML = ''; return; }
    var ks = CH_ST.slice();
    chrome.storage.local.get(ks).then(function (o) {
      FT.st = o || {}; var id = FT.st['hero-ronda-ultima'];
      return id ? chrome.storage.local.get('hero-ronda:' + id).then(function (x) { FT.st.ronda = x['hero-ronda:' + id] || null; }) : null;
    }).then(function () { pintarFontes(); if (M.vista === 'tarefas' || M.vista === 'chegadas') pintarTarefas(); if (M.vista === 'saidas') pintarObjetos(); }).catch(function () {});
    var S = ses(); if (!S || !S.api || (!forca && FT.api && Date.now() - FT.apiT < 120e3)) return;
    FT.apiT = Date.now();
    S.api('/api/pauta?fontes=1').then(function (j) { FT.api = j || {}; pintarFontes(); }, function () { FT.api = FT.api || { erro: true }; pintarFontes(); });
  }
  function linhaF(ic, nome, est, quando, bt, cls) {
    return '<div class="mf-r' + (cls ? ' ' + cls : '') + '"><span class="mf-ic" aria-hidden="true">' + ic + '</span><span class="mf-b"><b>' + nome + '</b><span class="mf-e">' + est + '</span></span><span class="mf-q">' + (quando || '') + '</span>' + (bt || '') + '</div>';
  }
  var IC = function (d) { return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var ICF = { pje: IC('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>'), ac: IC('<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>'),
    dj: IC('<path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 14h8M8 18h5"/>'), du: IC('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'), se: IC('<path d="M4 20h16M6 20V10M18 20V10M3 10l9-6 9 6"/>'), pg: IC('<path d="M4 4h16v16H4z"/><path d="M4 9h16M9 9v11"/>') };
  function pintarFontes() {
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { fontesHost.innerHTML = ''; return; }
    var st = FT.st || {}, u = st['hero-mon-ultima'], env = st['hero-mon-envio'], pul = st['hero-mon-pulada'], A = FT.api || {}, g = gestorReal();
    var pjeEst = FT.lendo ? 'lendo o PJe… ' + esc(FT.prog || '') : !u ? 'ainda não lido' : u.ok === false ? 'falhou: ' + esc(u.erro || '') : esc(u.total + ' processos em ' + u.tarefas + ' tarefas') + (u.base ? ' · primeira leitura (base)' : ' · <b class="mf-mais">+' + (u.entraram || 0) + '</b> <b class="mf-menos">−' + (u.sairam || 0) + '</b>') + (u.incompleto ? ' · <b class="mf-al">incompleta</b>' : '');
    var px = proxPje(u), quandoPje = (u ? 'lido ' + hm(u.em) + (u.origem === 'auto' ? ' (auto)' : '') + '<br>' : '') + (g ? 'próxima ' + hm(px.toISOString()) : 'leitura do gestor') + (pul && (!u || Date.parse(pul.em) > Date.parse(u.em)) ? '<br><span class="mf-al">pulada ' + hm(pul.em) + ': ' + esc(pul.motivo) + '</span>' : '');
    var btPje = g ? '<button type="button" class="btn line sm" data-mf="ler"' + (FT.lendo ? ' disabled' : '') + ' title="Ler agora as tarefas do PJe (precisa do PJe 2º grau aberto neste Chrome)">' + (FT.lendo ? 'Lendo…' : 'Ler agora') + '</button>' : '';
    var acEst = env ? (env.pulado ? esc(env.msg) : (env.ok ? '<span class="mf-ok">●</span> ' : '<span class="mf-al">●</span> ') + esc(env.msg || '')) : 'sem envio desde a leitura automática';
    var acQ = ((A.pje || {}).ultimo ? 'carga ' + hm(A.pje.ultimo.em) + '<br>' : '') + ((A.fonte || {}).em ? 'fonte gravada ' + hm(A.fonte.em) : '');
    var dj = A.djen || {}, djEst = A.erro ? 'sem acesso ao servidor' : !FT.api ? 'lendo…' : !A.djen ? 'sem dados' : dj.falhou ? 'sem o relatório da última coleta' : (dj.documentos_novos || 0) + ' documento(s) novo(s) · ' + (dj.atualizados || 0) + ' processo(s) atualizados';
    var du = A.datajud || {}, duEst = A.erro ? 'sem acesso ao servidor' : !FT.api ? 'lendo…' : 'complementa quem já está na fonte';
    var rd = st.ronda, rdEm = rd && (rd.lidoEm || rd.em || rd.quando);
    var h = '<summary><span class="mf-tt">Fontes</span><span class="mf-sm">' + (FT.lendo ? 'lendo o PJe…' : u && u.ok !== false ? 'PJe lido ' + esc(haQuanto(u.em)) + (u.base ? '' : ' · +' + (u.entraram || 0) + ' −' + (u.sairam || 0)) : 'PJe ainda não lido') + '</span><i class="mf-ch" aria-hidden="true">' + IC('<path d="m6 9 6 6 6-6"/>') + '</i></summary><div class="mf-l">' +
      linhaF(ICF.pje, 'PJe · tarefas', pjeEst, quandoPje, btPje, 'pje') +
      linhaF(ICF.ac, 'Acervo fonte', acEst, acQ, '') +
      linhaF(ICF.dj, 'DJEN', djEst, (dj.em ? 'junção ' + hm(dj.em) + '<br>' : '') + 'diária, ' + esc(dj.horario || '6h40'), '') +
      linhaF(ICF.du, 'DataJud', duEst, (du.em ? 'última ' + hm(du.em) + '<br>' : '') + (du.prox ? 'próxima ' + hm(du.prox) : 'de 6 em 6 h'), '') +
      linhaF(ICF.se, 'Sessões · ronda', rdEm ? 'última ronda ' + esc(haQuanto(rdEm)) : 'sem ronda registrada', 'sob pedido', '<button type="button" class="btn line sm" data-mo-ir="pautas" title="Abrir a ronda das sessões">Sessões</button>', '') +
      linhaF(ICF.pg, 'Painel gerencial', 'carga completa · a única que tira processos da fonte', 'manual, no Caput', '<a class="btn line sm" href="https://www.gabinete-cmt.com/#caput" target="_blank" rel="noopener" title="Abrir o Caput (pílula do acervo: Atualizar e importar)">Caput ↗</a>', '') +
      '</div>' + (FT.msg ? '<p class="mf-msg" role="status">' + esc(FT.msg) + '</p>' : '');
    var ab = fontesHost.open; fontesHost.innerHTML = h; fontesHost.open = ab;
  }
  function lerPjeAgora() {
    if (FT.lendo) return; FT.lendo = true; FT.prog = ''; FT.msg = ''; pintarFontes(); if (M.vista === 'tarefas') pintarTarefas();
    chrome.runtime.sendMessage({ tipo: 'hero-sonda-rodar' }).then(function (r) {
      FT.lendo = false; FT.msg = r && r.ok ? 'Leitura feita: ' + r.total + ' processos em ' + r.tarefas + ' tarefas' + (r.base ? ' (primeira leitura: vira a base da comparação).' : ' · ' + r.entraram + ' entrada(s), ' + r.sairam + ' saída(s).') + (r.envio && r.envio.msg ? ' ' + r.envio.msg : '') : 'Não li o PJe: ' + ((r && r.erro) || 'sem resposta');
      lerFontes(true);
    }, function (e) { FT.lendo = false; FT.msg = 'Não li o PJe: ' + (e.message || e); pintarFontes(); });
  }
  fontesHost.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mf]'); if (b && b.dataset.mf === 'ler') { e.preventDefault(); lerPjeAgora(); } });
  try { chrome.runtime.onMessage.addListener(function (msg) {
    if (!msg) return;
    if (msg.tipo === 'hero-mon-retrato') lerFontes();
    if (msg.tipo === 'hero-acervo-pje-prog' && FT.lendo) { FT.prog = 'tarefa ' + msg.feitas + ' de ' + msg.total + ' · ' + msg.processos + ' processos'; pintarFontes(); }
  }); } catch (e) {}
  /* Tarefas: o retrato da última leitura e a diferença para a anterior, por tarefa (entradas primeiro) */
  var ENTRADA = /^\s*(recebidos da unidade|recebidos com (ed|embargos)|triagem de gabinete|analisar tipo de decis)/i;
  function pintarTarefas() {
    if (M.vista !== 'tarefas' && M.vista !== 'chegadas') return;
    var st = FT.st || {}, R = st['hero-mon-retrato'], D = st['hero-mon-dif'], H = st['hero-mon-hist'] || [], g = gestorReal();
    var bt = g ? '<button type="button" class="btn line sm" data-mf="ler"' + (FT.lendo ? ' disabled' : '') + '>' + (FT.lendo ? 'Lendo…' : 'Ler agora') + '</button>' : '';
    if (!R) { tarHost.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Movimento nas tarefas do PJe</p>' + bt + '</div><p class="muted mo-vz">' + (g ? 'Ainda não há leitura. A leitura automática roda a cada 2 horas, das 7h às 19h, em dias úteis, com o PJe 2º grau aberto neste Chrome; ou use "Ler agora".' : 'A leitura das tarefas é feita no Chrome do gestor.') + '</p></section>'; return; }
    var P = (D && D.porT) || {}, nomes = Object.keys(R.tarefas || {}).concat(Object.keys(P).filter(function (t) { return !(R.tarefas || {})[t]; }));
    nomes.sort(function (a, b) { var ea = ENTRADA.test(a) ? 1 : 0, eb = ENTRADA.test(b) ? 1 : 0, da = P[a] ? P[a].entraram.length + P[a].sairam.length : 0, db = P[b] ? P[b].entraram.length + P[b].sairam.length : 0;
      return eb - ea || db - da || ((R.tarefas[b] || []).length - (R.tarefas[a] || []).length) || a.localeCompare(b); });
    var lista = function (L, rot) { return L.length ? '<p class="mt-ls"><small>' + rot + '</small>' + L.slice(0, 40).map(function (k) { return '<button type="button" class="lnk mono" data-mo-abrir="' + esc(k) + '" title="Abrir o prontuário">' + esc(fmt(k)) + '</button>'; }).join(' ') + (L.length > 40 ? ' <small>+' + (L.length - 40) + '</small>' : '') + '</p>' : ''; };
    var linhas = nomes.map(function (t) { var n = (R.tarefas[t] || []).length, p = P[t] || { entraram: [], sairam: [] }, ab = !!FT.aberta[t], mexeu = p.entraram.length || p.sairam.length;
      return '<li class="mt-i' + (ENTRADA.test(t) ? ' ent' : '') + (n ? '' : ' vz') + '"><button type="button" class="mt-b" data-mt="' + esc(t) + '" aria-expanded="' + ab + '"' + (mexeu ? '' : ' disabled') + '><span class="mt-t">' + esc(String(t).replace(/^\[[^\]]+\]\s*/, '')) + (/^\[/.test(t) ? ' <small>' + esc(/^\[([^\]]+)\]/.exec(t)[1]) + '</small>' : '') + '</span><b class="mt-n">' + n + '</b><span class="mt-d">' + (D && !D.base ? (p.entraram.length ? '<i class="mf-mais">+' + p.entraram.length + '</i>' : '') + (p.sairam.length ? '<i class="mf-menos">−' + p.sairam.length + '</i>' : '') : '') + '</span></button>' +
        (ab ? '<div class="mt-x">' + lista(p.entraram, 'entraram') + lista(p.sairam, 'saíram') + '</div>' : '') + '</li>'; }).join('');
    var spark = H.slice(-12).map(function (x) { return '<i title="' + esc(hm(x.em) + ' · ' + x.total + ' processos' + (x.base ? ' (base)' : ' · +' + x.entraram + ' −' + x.sairam) + (x.origem === 'auto' ? ' · automática' : ' · sob pedido')) + '" class="' + (x.incompleto ? 'inc' : '') + '" style="--h:' + Math.min(100, 12 + 8 * ((x.entraram || 0) + (x.sairam || 0))) + '%"></i>'; }).join('');
    tarHost.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Movimento nas tarefas do PJe · ' + R.total + ' processos em ' + Object.keys(R.tarefas || {}).length + ' tarefas</p>' + bt + '</div>' +
      '<p class="mo-res">Lido ' + esc(hm(R.em)) + (R.origem === 'auto' ? ' (automática)' : ' (sob pedido)') + (D && !D.base && D.de ? ' · desde ' + esc(hm(D.de)) + ': <b class="mf-mais">+' + D.entraram + '</b> <b class="mf-menos">−' + D.sairam + '</b>' : ' · primeira leitura: vira a base') + (R.incompleto ? ' · <b class="mf-al">leitura incompleta</b>' : '') + '</p>' +
      (spark ? '<div class="mt-sp" aria-label="Últimas leituras">' + spark + '</div>' : '') +
      '<ol class="mt-l">' + linhas + '</ol>' + ((R.avisos || []).length ? '<p class="muted mo-vz">' + esc(R.avisos.join(' ')) + '</p>' : '') + '</section>';
  }
  /* 0.88.35 (pedido do gestor) · Saídas do gabinete e Não triados (GET /api/pauta?fontes=1&objetos=1&dias=N; api/_fontes.js › objetos) */
  var OB = { j: null, t: 0, dias: 7, lendo: false, erro: '', tf: '', so: '' };
  try { var od = +localStorage.getItem('hero-mon-sdias'); if (od === 1 || od === 7 || od === 30) OB.dias = od; } catch (e) {}
  function lerObjetos(forca) {
    var S = ses(); pintarObjetos();
    if (!S || !S.api) { OB.erro = 'Entre no Ex Officio para ver esta subaba.'; pintarObjetos(); return; }
    if (!forca && OB.j && OB.j.dias === OB.dias && Date.now() - OB.t < 120e3) return;
    OB.lendo = true; pintarObjetos();
    S.api('/api/pauta?fontes=1&objetos=1&dias=' + OB.dias).then(function (j) { OB.j = j; OB.t = Date.now(); OB.erro = ''; OB.lendo = false; pintarObjetos(); }, function (e) { OB.lendo = false; OB.erro = (e && e.message) || String(e); pintarObjetos(); });
  }
  var SAI = { liberacao: ['Voto liberado', 'lib'], assinatura: ['Decisão assinada', 'ass'], acordao: ['Acórdão assinado', 'ass'], publicacao: ['Publicação', 'pub'], saiu: ['Saiu do gabinete', 'sai'] };
  function dmy2(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] : ''; }
  function diasDe(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); if (!m) return ''; var n = Math.floor((Date.now() - Date.parse(m[0] + 'T12:00:00Z')) / 864e5); return n >= 0 ? n + ' d' : ''; }
  function cnjBt(c) { return '<button type="button" class="lnk mono mo-cnj" data-mo-abrir="' + esc(dg(c)) + '" title="Abrir o prontuário">' + esc(fmt(dg(c))) + '</button>'; }
  function pintarObjetos() {
    if (M.vista !== 'saidas' && M.vista !== 'ntri' && M.vista !== 'atual') return;
    pintarAcSub();
    var j = OB.j, at = '<button type="button" class="btn line sm" data-ob="ler"' + (OB.lendo ? ' disabled' : '') + '>' + (OB.lendo ? 'Lendo…' : 'Atualizar') + '</button>';
    at += '<button type="button" class="btn line sm" data-ob="rel" title="Relatório para imprimir ou salvar em PDF (gerador do Monitoramento)">Relatório</button>'; /* 0.88.38 */
    if (!j) { objHost.innerHTML = '<p class="muted mo-vz">' + esc(OB.erro || 'Lendo…') + '</p>'; return; }
    if (M.vista === 'atual') {
      var A2 = j.atualizacoes || { djen: { n: 0, itens: [] }, datajud: { n: 0, itens: [] } }, fo = OB.fo === 'datajud' ? 'datajud' : 'djen', X2 = A2[fo] || { n: 0, itens: [] }, st = FT.api || {};
      var per2 = '<span class="mo-per" role="group" aria-label="Período">' + [[1, 'Hoje'], [7, '7 dias'], [30, '30 dias']].map(function (p) { return '<button type="button" data-ob-dias="' + p[0] + '" aria-pressed="' + (OB.dias === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</span>';
      var cab2 = '<div class="mo-num mo-num2"><button type="button" class="mo-n pub" data-ob-fo="djen" aria-pressed="' + (fo === 'djen') + '"><b>' + A2.djen.n + '</b><span>DJEN · publicações<br>' + esc((st.djen || {}).em ? 'junção ' + hm(st.djen.em) : 'diária, 6h40') + '</span></button><button type="button" class="mo-n ass" data-ob-fo="datajud" aria-pressed="' + (fo === 'datajud') + '"><b>' + A2.datajud.n + '</b><span>DataJud · movimentos<br>' + esc((st.datajud || {}).prox ? 'próxima ' + hm(st.datajud.prox) : 'de 6 em 6 h') + '</span></button></div>';
      var dia2 = '', h2 = '';
      X2.itens.slice(0, 300).forEach(function (x) { if (x.data !== dia2) { dia2 = x.data; h2 += '<li class="mo-dia">' + esc(dmy2(dia2)) + '</li>'; }
        h2 += '<li class="mo-sd ' + (fo === 'djen' ? 'pub' : 'ass') + '"><span class="mo-tg">' + esc(fo === 'djen' ? [x.com, x.doc].filter(Boolean).join(' · ') || 'publicação' : x.mov || 'movimento') + '</span>' + cnjBt(x.cnj) + (x.link ? '<a class="mo-lk" href="' + esc(x.link) + '" target="_blank" rel="noopener" title="Abrir o documento no PJe">doc ↗</a>' : '') + '<small>' + esc([x.classe, x.assunto, x.tarefa].filter(Boolean).join(' · ')) + '</small></li>'; });
      objHost.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Atualizações</p>' + per2 + at + '</div>' + cab2 +
        (X2.itens.length ? '<ol class="mo-sl">' + h2 + '</ol>' : '<p class="muted mo-vz">' + (fo === 'djen' ? 'Nenhuma publicação no DJEN' : 'Nenhum movimento no DataJud') + ' no período, para os processos do acervo.</p>') + '</section>';
      return;
    }
    if (M.vista === 'saidas') {
      var Sd = j.saidas || { cont: {}, itens: [] }, D = (FT.st || {})['hero-mon-dif'], pj = D && !D.base ? (D.saiuGab || []) : [];
      var per = '<span class="mo-per" role="group" aria-label="Período">' + [[1, 'Hoje'], [7, '7 dias'], [30, '30 dias']].map(function (p) { return '<button type="button" data-ob-dias="' + p[0] + '" aria-pressed="' + (OB.dias === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</span>';
      var tipos = ['liberacao', 'assinatura', 'acordao', 'publicacao', 'saiu'];
      var faixa = '<div class="mo-num">' + tipos.map(function (t) { var n = (Sd.cont || {})[t] || 0; return '<button type="button" class="mo-n ' + SAI[t][1] + '" data-ob-so="' + t + '" aria-pressed="' + (OB.so === t) + '"' + (n ? '' : ' disabled') + '><b>' + n + '</b><span>' + SAI[t][0].replace(/^(\S+)\s/, '$1<br>') + '</span></button>'; }).join('') + '</div>';
      var L = (Sd.itens || []).filter(function (x) { return !OB.so || x.tipo === OB.so; }), dia = '', h = '';
      L.slice(0, 300).forEach(function (x) { if (x.data !== dia) { dia = x.data; h += '<li class="mo-dia">' + esc(dmy2(dia)) + '</li>'; }
        h += '<li class="mo-sd ' + SAI[x.tipo][1] + '"><span class="mo-tg">' + esc(SAI[x.tipo][0]) + '</span>' + cnjBt(x.cnj) + '<small>' + esc([x.destino, x.classe, x.assunto].filter(Boolean).join(' · ')) + '</small></li>'; });
      objHost.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Saídas do gabinete</p>' + per + at + '</div>' + faixa +
        (pj.length ? '<p class="mo-res">Na leitura do PJe de ' + esc(hm(D.em)) + ', <b>' + pj.length + '</b> deixaram as tarefas do gabinete: ' + pj.slice(0, 20).map(cnjBt).join(' ') + (pj.length > 20 ? ' +' + (pj.length - 20) : '') + '</p>' : '') +
        (L.length ? '<ol class="mo-sl">' + h + '</ol>' + (L.length > 300 ? '<p class="muted mo-vz">+' + (L.length - 300) + ' no período</p>' : '') : '<p class="muted mo-vz">Nenhuma saída no período.</p>') + '</section>';
      return;
    }
    /* 0.88.39 (pedido do gestor): a Triagem integrada à do Ex Officio — o mesmo funil (padrao/triagem-funil.js) e, no alto, a triagem
       inicial das chegadas (inteiro teor · categoria · ficha, "Ler e preencher", confirmar ou afastar a urgência) */
    var TG = j.triagem || {}, fn = OB.fn || 'nao', CAT = [['nao', 'Não triados', '#5c6b67'], ['pend', 'Com pendência', '#8a2f22'], ['mono', 'Prontos · monocrática', '#3f6f94'], ['ses', 'Prontos · sessão', '#235a55']];
    var X = TG[fn] || { n: 0, itens: [] }, nT = {}; (X.itens || []).forEach(function (x) { nT[x.tarefa || '—'] = (nT[x.tarefa || '—'] || 0) + 1; });
    var T = Object.keys(nT).sort(function (a, b) { return nT[b] - nT[a]; }), I = (X.itens || []).filter(function (x) { return !OB.tf || (x.tarefa || '—') === OB.tf; });
    var cheg = listaTodas().filter(function (x) { var f = M.fichas[dg(x.k)] || {}; return !f.triado; });
    var exo = '<a class="btn line sm" href="https://www.gabinete-cmt.com/#triagem" target="_blank" rel="noopener" title="Abrir a Triagem do Ex Officio (o mesmo funil)">Triagem ↗</a>';
    objHost.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Triagem</p>' + exo + at + '</div>' +
      '<div class="mo-num mo-fun">' + CAT.map(function (c) { var t = TG[c[0]] || { n: 0, urg: 0 }; return '<button type="button" class="mo-n" style="--k:' + c[2] + '" data-ob-fn="' + c[0] + '" aria-pressed="' + (fn === c[0]) + '"><b>' + t.n + '</b><span>' + c[1] + (t.urg ? ' · <i>' + t.urg + ' urg.</i>' : '') + '</span></button>'; }).join('') + '</div>' +
      (cheg.length ? '<details class="mo-tri0" open><summary><span>Triagem inicial das chegadas</span><i>' + cheg.length + '</i><small>inteiro teor · categoria · ficha</small></summary><ol class="mo-l">' + cheg.map(item).join('') + '</ol></details>' : '') +
      '<p class="mo-eb mo-eb2">' + esc((CAT.find(function (c) { return c[0] === fn; }) || CAT[0])[1]) + ' · ' + X.n + '</p>' +
      '<div class="mo-tfs"><button type="button" data-ob-tf="" aria-pressed="' + !OB.tf + '">Todas <i>' + (X.itens || []).length + '</i></button>' + T.map(function (t) { return '<button type="button" data-ob-tf="' + esc(t) + '" aria-pressed="' + (OB.tf === t) + '">' + esc(String(t).replace(/^\[[^\]]+\]\s*/, '')) + ' <i>' + nT[t] + '</i></button>'; }).join('') + '</div>' +
      (I.length ? '<ol class="mo-sl">' + I.slice(0, 300).map(function (x) { var it = x.inteiroTeor, ok = it && !/sem texto/i.test(it);
        return '<li class="mo-nt mo-nt2' + (x.urg ? ' urg' : '') + '"><div class="mo-nt-h">' + cnjBt(x.cnj) + '<span class="mo-tg mo-cl">' + esc(x.cl || '') + '</span>' + (x.urg ? '<span class="mo-tg urg">' + esc(x.urgencia || 'urgência') + '</span>' : '') + '<span class="mo-d">' + esc(diasDe(x.desde)) + '</span></div>' +
          '<small>' + esc([x.assunto, x.dest !== 'sem destino' ? x.dest : '', (x.pend || []).length ? 'pendência: ' + x.pend.join(', ') : '', x.cand ? 'candidato: ' + x.cand : '', x.apto ? 'apto' : ''].filter(Boolean).join(' · ')) + '</small>' +
          '<small class="mo-tf"><i class="mo-itx ' + (ok ? 'ok' : 'pend') + '" title="Inteiro teor: ' + esc(it || 'não lido') + '">I</i> ' + esc(x.tarefa || 'sem tarefa') + (x.responsavel ? ' · ' + esc(x.responsavel) : '') + '</small></li>'; }).join('') + '</ol>' + (I.length > 300 ? '<p class="muted mo-vz">+' + (I.length - 300) + '</p>' : '') : '<p class="muted mo-vz">Nenhum processo nesta parte do funil.</p>') + '</section>';
  }
  acSub.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo-ac]'); if (b) irVista(b.dataset.moAc); });
  function pintarAcSub() {
    if (!acSub || !ACV[M.vista]) return;
    var nE = listaTodas().length, j = OB.j, nS = j && j.saidas ? Object.keys(j.saidas.cont || {}).reduce(function (a, k) { return a + j.saidas.cont[k]; }, 0) : null, nA = j && j.atualizacoes ? j.atualizacoes.djen.n + j.atualizacoes.datajud.n : null;
    var v = M.vista === 'tarefas' ? 'chegadas' : M.vista, B = [['chegadas', 'Entradas', nE], ['saidas', 'Saídas', nS], ['atual', 'Atualizações · DataJud e DJEN', nA]];
    var h = B.map(function (b) { return '<button type="button" role="tab" data-mo-ac="' + b[0] + '" aria-selected="' + (v === b[0]) + '">' + b[1] + (b[2] != null ? ' <i>' + b[2] + '</i>' : '') + '</button>'; }).join('');
    if (acSub.innerHTML !== h) acSub.innerHTML = h;
  }
  /* 0.88.39: as ações da triagem inicial das chegadas (Ler e preencher, confirmar, afastar) também aqui */
  objHost.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo]'); if (b && objHost.contains(b)) clique(b, e); });
  objHost.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('[data-mo-form]'); if (!f) return;
    e.preventDefault();
    var k = f.dataset.moForm, fund = String(f.f.value || '').trim(); if (!fund) return;
    decidir(k, 'afastada', fund).then(function () { M.afastar = ''; pintar(); }, function (er) { M.erro[k] = 'Não gravou: ' + er.message; pintar(); });
  });
  objHost.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ob],[data-ob-dias],[data-ob-so],[data-ob-tf],[data-ob-fo],[data-ob-fn]'); if (!b) return;
    if (b.dataset.ob === 'ler') return lerObjetos(true);
    if (b.dataset.ob === 'rel') { var tp = M.vista === 'atual' ? 'atualizacoes' : M.vista, pr = OB.dias === 1 ? 'dia' : OB.dias === 30 ? 'mes' : 'semana';
      chrome.tabs.create({ url: chrome.runtime.getURL('relatorio-monitoramento.html') + '?tipo=' + tp + (tp === 'ntri' ? '' : '&per=' + pr) }); return; }
    if (b.dataset.obDias) { OB.dias = +b.dataset.obDias; try { localStorage.setItem('hero-mon-sdias', String(OB.dias)); } catch (x) {} return lerObjetos(true); }
    if (b.dataset.obSo != null) { OB.so = OB.so === b.dataset.obSo ? '' : b.dataset.obSo; return pintarObjetos(); }
    if (b.dataset.obTf != null) { OB.tf = b.dataset.obTf; return pintarObjetos(); }
    if (b.dataset.obFn) { OB.fn = b.dataset.obFn; OB.tf = ''; return pintarObjetos(); }
    if (b.dataset.obFo) { OB.fo = b.dataset.obFo; return pintarObjetos(); }
  });
  tarHost.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mt],[data-mf]'); if (!b) return;
    if (b.dataset.mf === 'ler') { lerPjeAgora(); return; }
    var t = b.dataset.mt; FT.aberta[t] = !FT.aberta[t]; pintarTarefas();
  });
  window.MutaMonitor = { abrir: function () { carregar(); if (LISTAS[M.vista]) lerLista(M.vista); if (M.quemAberto) lerQuem(); if (M.vista !== 'mono') lerFontes(); if (M.vista === 'tarefas' || M.vista === 'chegadas') pintarTarefas(); if (M.vista === 'saidas' || M.vista === 'ntri' || M.vista === 'atual') lerObjetos(); },
    quem: function () { if (!gestorReal()) return; M.quemAberto = !M.quemAberto; if (M.quemAberto) lerQuem(); pintarAbas(); }, quemAberto: function () { return !!M.quemAberto; },
    pautas: function () { carregar(); if (M.vista === 'pautas') { if (window.MutaRonda) MutaRonda.abrir(); if (window.MutaPauta) setTimeout(function () { MutaPauta.abrir(); }, 0); lerDuvidas(); } },
    pintar: pintar, lista: function () { return listaTodas(); },
    /* 0.86.3: a pauta de referência e a troca, para o seletor no botão Pautas (painel-gabinete.js) */
    ref: function () { return refAtual(window.MutaRonda && MutaRonda.ativas ? MutaRonda.ativas() : []); },
    ativas: function () { return window.MutaRonda && MutaRonda.ativas ? MutaRonda.ativas() : []; },
    trocarRef: function (d) { M.ref = d; if (window.MutaRonda && MutaRonda.ref) MutaRonda.ref(M.ref); if (visivel()) abrirPainel('pautas'); else lerDuvidas(); pintarDuv(); pintarRadar(); pintarAbas(); }, compactoHtml: compactoHtml, vista: function () { return M.vista; }, ir: irVista, cabecalho: function () { pintarCab(); return cab; },
    /* 0.83.18: o balão das Notificações conta as deliberações e solicitações pendentes das pautas ativas daqui */
    delibPendentes: function () { if (!M.duv) { if (!M.pedidoDelib) { M.pedidoDelib = true; lerDuvidas(); } return null; } return linhasDelib().filter(function (x) { return x.pend; }).map(function (x) { return { c: x.c, rot: x.c === 'duv' ? 'Dúvida' : CURTO[x.c] }; }); } };
})();
