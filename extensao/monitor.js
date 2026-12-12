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
  var M = { cheg: [], lidos: {}, dec: {}, dias: 1, abrindo: {}, erro: {}, afastar: '', equipe: null, quem: null, salvando: false, msgQuem: '', vista: 'chegadas', quemAberto: false, nPautas: null, fechado: false, fichas: {}, lendoFichas: false, tarefa: '', duv: null, erroDuv: '' };
  try { var v0 = localStorage.getItem('hero-mon-vista'); if (v0 === 'pautas' || v0 === 'chegadas') M.vista = v0; } catch (e) {}

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(k) { return window.Muta && Muta.formatarCnj ? Muta.formatarCnj(k) : k; }
  function hora(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function ses() { return window.MutaSessao; }
  function gestorReal() { return window.MutaPerfil && MutaPerfil.real() === 'desenvolvedor'; }
  function visivel() { var p = document.getElementById('panel-mon'); return !!(p && !p.hidden); }
  function dg(v) { return String(v || '').replace(/\D/g, ''); }
  /* ---------- estrutura da aba: abas no alto; Pautas = deliberações (Solicitações, Sustentações, dúvidas) e votos (ronda) ---------- */
  var tabs = document.createElement('div'); tabs.id = 'mon-vistas';
  var duvHost = document.createElement('div'); duvHost.id = 'mon-duv'; duvHost.className = 'gx-app';
  var hDel = document.createElement('p'); hDel.className = 'mo-eb mo-eb-pa'; hDel.textContent = 'Deliberações sobre a pauta';
  var hVo = document.createElement('p'); hVo.className = 'mo-eb mo-eb-pa'; hVo.textContent = 'Votos e acórdãos · estado de cada processo';
  (function montar() {
    var w = host.parentNode, ra = document.getElementById('ronda-app'), pa = document.getElementById('pauta-app');
    if (!w) return;
    w.insertBefore(tabs, host);
    if (pa) { w.insertBefore(hDel, pa); w.insertBefore(duvHost, pa.nextSibling); }
    if (ra) { w.appendChild(hVo); w.appendChild(ra); }
  })();

  function carregar() {
    return chrome.storage.local.get(['muta-chegadas', 'hero-lidos', 'hero-urg-decisoes']).then(function (o) {
      M.cheg = o['muta-chegadas'] || []; M.lidos = o['hero-lidos'] || {}; M.dec = o['hero-urg-decisoes'] || {};
    }).catch(function () {}).then(function () { pintar(); lerFichas(); avisar(); });
  }
  function avisar() { document.dispatchEvent(new CustomEvent('hero:chegadas')); }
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
    var estadoUrg = dec ? '<p class="mo-dec ' + (dec.tipo === 'afastada' ? 'mo-dec-af' : 'mo-dec-ok') + '">' + (dec.tipo === 'afastada' ? 'Urgência afastada · ' + esc(dec.fundamento) : 'Urgência confirmada') + ' <span>' + esc(dec.por) + ', ' + esc(hora(dec.em)) + '</span></p>' : '';
    var acoesUrg = x.urg && !dec ? '<button type="button" class="btn line sm" data-mo="conf:' + esc(x.k) + '">Confirmar urgência</button><button type="button" class="btn line sm" data-mo="afa:' + esc(x.k) + '">Afastar urgência</button>' : '';
    var form = M.afastar === x.k ? '<form class="mo-afa" data-mo-form="' + esc(x.k) + '"><label>Por que não é urgente<textarea name="f" rows="2" required maxlength="600" placeholder="Fundamento do afastamento"></textarea></label><div class="mo-act"><button type="submit" class="btn solid sm">Registrar afastamento</button><button type="button" class="btn line sm" data-mo="cancelar">Cancelar</button></div></form>' : '';
    var ler = lido ? '<span class="mo-ok">✓ Lido e gravado · ' + esc(hora(lido.em)) + '</span>'
      : M.abrindo[x.k] ? '<span class="muted">Abrindo os autos…</span>'
      : '<button type="button" class="btn solid sm" data-mo="ler:' + esc(x.k) + '" data-tarefa="' + esc(x.tarefa || '') + '">Ler e preencher</button>';
    return '<li class="mo-it' + (x.urg ? ' mo-it-urg' : '') + '"><div class="mo-l1"><code>' + esc(fmt(x.k)) + '</code>' + (window.MutaPjeAbrir ? MutaPjeAbrir.botao(x.k, x.tarefa) : '') + '<span class="muted">' + esc(hora(x.em)) + '</span></div>' +
      (x.tarefa ? '<div class="mo-tar muted">' + esc(x.tarefa) + '</div>' : '') + (chips ? '<div class="mo-chips">' + chips + '</div>' : '') + etapas(x) + estadoUrg +
      '<div class="mo-act">' + ler + acoesUrg + '</div>' + form + (err ? '<p class="status err">' + esc(err) + '</p>' : '') + '</li>';
  }

  /* 0.83.12 · o caminho da triagem de cada chegada: inteiro teor → categorização → ficha */
  function etapas(x) {
    var f = M.fichas[dg(x.k)], lido = M.lidos[x.k];
    if (!f && !lido) return M.lendoFichas ? '<p class="muted mo-et-vz">Lendo a ficha…</p>' : '';
    f = f || {};
    var it = f.inteiroTeor || (lido ? 'Lido e gravado' : ''), cat = [f.classe, f.assunto, f.tipoCaso].filter(Boolean).join(' · ');
    var fic = !f.registrado ? 'Sem ficha' : f.triado ? 'Triado' + (f.destino ? ' · ' + f.destino : '') : f.destino ? 'A triar · destino ' + f.destino : 'A triar';
    var p = function (rot, val, ok) { return '<li class="' + (ok ? 'ok' : 'pend') + '" title="' + esc(rot + ': ' + val) + '"><span>' + rot + '</span><b>' + esc(val) + '</b></li>'; };
    return '<ol class="mo-et">' + p('Inteiro teor', it || 'não lido', !!it && !/sem texto/i.test(it)) + p('Categoria', cat || 'não categorizado', !!(f.classe && f.assunto)) + p('Ficha', fic, !!f.triado) + '</ol>';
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
    var A = MutaRonda.ativas(); if (!A.length) { M.duv = []; pintarDuv(); return; }
    Promise.all([S.api('/api/pendencias')].concat(A.map(function (s) { return S.api('/api/pauta?data=' + s.date).catch(function () { return {}; }); }))).then(function (r) {
      var mapa = {};
      r.slice(1).forEach(function (d, i) { (((d && d.itens) || []).length ? d.itens : (d && d.previa) || []).forEach(function (it) { mapa[dg(it.cnj)] = { sessao: A[i].date, item: it.item || '' }; }); });
      M.duv = ((r[0] && r[0].tasks) || []).filter(function (t) { return t && !t.excluida && t.stage !== 'done' && mapa[dg(t.numero)] && !/^Pedido de (retirada|adiamento)\b/i.test(String(t.title || '')); })
        .map(function (t) { return Object.assign({ sessao: mapa[dg(t.numero)].sessao, item: mapa[dg(t.numero)].item }, t); })
        .sort(function (a, b) { return String(a.sessao).localeCompare(String(b.sessao)) || String(b.atualizadoEm || b.criadoEm || '').localeCompare(String(a.atualizadoEm || a.criadoEm || '')); });
      M.erroDuv = '';
    }, function (e) { M.erroDuv = 'Não foi possível ler as dúvidas: ' + (e.message || e); }).then(pintarDuv);
  }
  var ETAPA = { todo: 'A fazer', doing: 'Em andamento', review: 'Em revisão', done: 'Concluída' };
  function pintarDuv() {
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { duvHost.innerHTML = ''; return; }
    var D = M.duv;
    duvHost.innerHTML = '<details class="hn-sec mo-duv" open><summary><b>Dúvidas e diligências sobre processos da pauta</b><span class="hn-n">' + (D ? D.length : '…') + '</span></summary>' +
      (M.erroDuv ? '<p class="status err">' + esc(M.erroDuv) + '</p>' : !D ? '<p class="muted mo-vz">Lendo…</p>' : !D.length ? '<p class="muted mo-vz">Nenhuma em aberto.</p>' :
        '<ol class="mo-lc">' + D.map(function (t) {
          return '<li><b>' + esc(t.title || 'Diligência') + '</b><span class="muted">' + [fmt(dg(t.numero)), 'sessão ' + esc(String(t.sessao).split('-').reverse().join('/')) + (t.item ? ' · item ' + esc(t.item) : ''), esc((t.creator || '') + (t.assignee ? ' → ' + t.assignee : '')), esc(ETAPA[t.stage] || t.stage || '')].filter(Boolean).join(' · ') + '</span>' +
            '<button type="button" class="lnk" data-mo-abrir="' + esc(dg(t.numero)) + '">abrir prontuário</button></li>';
        }).join('') + '</ol>') + '</details>';
  }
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
  }
  function pintarAbas() {
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { tabs.innerHTML = ''; return; }
    var L = listaTodas(), urg = L.filter(function (x) { return x.urg; }).length;
    var seg = function (v, rot, n, extra) { return '<button type="button" role="tab" data-mo-v="' + v + '" aria-selected="' + (M.vista === v) + '">' + rot + (n == null ? '' : ' <span class="mo-n">' + n + '</span>') + (extra || '') + '</button>'; };
    tabs.innerHTML = '<div class="mo-vistas" role="tablist" aria-label="O que monitorar">' + seg('chegadas', 'Chegadas', L.length, urg ? ' <span class="mo-n mo-n-urg">' + urg + ' urg.</span>' : '') + seg('pautas', 'Pautas', M.nPautas) + '</div>' +
      (gestorReal() ? '<button type="button" class="lnk mo-quem-b" data-mo-q aria-expanded="' + M.quemAberto + '">Quem vê</button>' : '') + (M.quemAberto ? quemHtml() : '');
  }
  function pintar() {
    vistaAplicar(); pintarAbas();
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { host.innerHTML = ''; return; }
    var L = lista(), T = listaTodas();
    host.innerHTML = '<section class="mo-sec"><div class="mo-h"><p class="mo-eb">Tarefas de chegada</p><span class="seg mo-seg" role="group" aria-label="Período"><button type="button" data-mo="dias:1" aria-pressed="' + (M.dias === 1) + '">Hoje</button><button type="button" data-mo="dias:3" aria-pressed="' + (M.dias === 3) + '">3 dias</button><button type="button" data-mo="dias:7" aria-pressed="' + (M.dias === 7) + '">7 dias</button></span></div>' +
      '<p class="mo-res"><b>' + T.length + '</b> chegaram ' + indicador(T) + '</p>' + tarefasHtml() + '</section>' +
      '<section class="mo-sec"><p class="mo-eb">Triagem das chegadas · inteiro teor, categorização e ficha</p>' +
      (L.length ? '<ol class="mo-l">' + L.map(item).join('') + '</ol>' : '<p class="muted mo-vz">Nenhuma entrada no período. As chegadas aparecem quando a lista de tarefas do PJe é aberta.</p>') + '</section>';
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

  function irVista(v) {
    M.vista = v === 'pautas' ? 'pautas' : 'chegadas'; try { localStorage.setItem('hero-mon-vista', M.vista); } catch (er) {}
    pintar();
    if (M.vista === 'pautas') { if (window.MutaRonda) MutaRonda.abrir(); if (window.MutaPauta) setTimeout(function () { MutaPauta.abrir(); }, 0); lerDuvidas(); }
    else { carregar(); }
  }
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mo-v],[data-mo-q]'); if (!b) return;
    if (b.dataset.moV) return irVista(b.dataset.moV);
    M.quemAberto = !M.quemAberto; if (M.quemAberto) lerQuem(); pintarAbas();
  });
  tabs.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo]'); if (b && b.dataset.mo === 'salvar-quem') clique(b, e); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mo-ir],[data-mo-abrir]'); if (!b) return;
    if (b.dataset.moIr) { var t = document.getElementById('tab-mon'); if (t) { t.hidden = false; t.click(); } irVista(b.dataset.moIr); return; }
    var BR = window.MutaProntuarioBridge; if (window.MutaAbas) MutaAbas.ir('pront'); if (BR && BR.abrirProcesso) BR.abrirProcesso(fmt(b.dataset.moAbrir));
  });
  host.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset && /^tarefa:/.test(e.target.dataset.mo || '')) clique(e.target, e); });
  host.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mo]'); if (b) clique(b, e); });
  function clique(b, e) {
    var a = b.dataset.mo, k = a.slice(a.indexOf(':') + 1);
    if (/^dias:/.test(a)) { M.dias = Number(k) || 1; pintar(); lerFichas(); }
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
  document.addEventListener('hero:pautas', function (e) { var n = e.detail && e.detail.n; if (n === M.nPautas) return; M.nPautas = n; pintarAbas(); if (M.vista === 'pautas' && M.duv === null) lerDuvidas(); });

  function lerQuem() {
    if (!gestorReal() || M.equipe || !ses() || !ses().api) return;
    ses().api('/api/acesso?monitoramento=1').then(function (j) { M.equipe = j.equipe || []; M.quem = j.nomes || []; }, function () { M.equipe = []; M.quem = []; }).then(pintarAbas);
  }
  document.addEventListener('toggle', function (e) { if (e.target && e.target.classList && e.target.classList.contains('mo-cheg')) M.fechado = !e.target.open; }, true);
  window.MutaMonitor = { abrir: function () { carregar(); if (M.quemAberto) lerQuem(); },
    pautas: function () { carregar(); if (M.vista === 'pautas') { if (window.MutaRonda) MutaRonda.abrir(); if (window.MutaPauta) setTimeout(function () { MutaPauta.abrir(); }, 0); lerDuvidas(); } },
    pintar: pintar, lista: function () { return listaTodas(); }, compactoHtml: compactoHtml, vista: function () { return M.vista; }, ir: irVista };
})();
