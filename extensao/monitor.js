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
   - Quem vê: só o gestor designa (GET/PUT /api/acesso?monitoramento=1); os designados também recebem os avisos das entradas. */
(function () {
  'use strict';
  var host = document.getElementById('mon-app');
  if (!host || !window.chrome || !chrome.storage) return;
  var M = { cheg: [], lidos: {}, dec: {}, dias: 1, abrindo: {}, erro: {}, afastar: '', equipe: null, quem: null, salvando: false, msgQuem: '', vista: 'pautas', quemAberto: false, nPautas: null, fechado: false };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(k) { return window.Muta && Muta.formatarCnj ? Muta.formatarCnj(k) : k; }
  function hora(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function ses() { return window.MutaSessao; }
  function gestorReal() { return window.MutaPerfil && MutaPerfil.real() === 'desenvolvedor'; }
  function visivel() { var p = document.getElementById('panel-del'); return !!(p && !p.hidden); }

  function carregar() {
    return chrome.storage.local.get(['muta-chegadas', 'hero-lidos', 'hero-urg-decisoes']).then(function (o) {
      M.cheg = o['muta-chegadas'] || []; M.lidos = o['hero-lidos'] || {}; M.dec = o['hero-urg-decisoes'] || {};
    }).catch(function () {}).then(pintar);
  }
  function lista() {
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
      (x.tarefa ? '<div class="mo-tar muted">' + esc(x.tarefa) + '</div>' : '') + (chips ? '<div class="mo-chips">' + chips + '</div>' : '') + estadoUrg +
      '<div class="mo-act">' + ler + acoesUrg + '</div>' + form + (err ? '<p class="status err">' + esc(err) + '</p>' : '') + '</li>';
  }

  function quemHtml() {
    if (!gestorReal()) return '';
    if (!M.equipe) return '<section class="card mo-card"><div class="mo-h"><h3>Quem vê o Monitoramento</h3></div><p class="muted">Carregando a equipe…</p></section>';
    var marcados = M.quem || [];
    return '<section class="card mo-card"><div class="mo-h"><h3>Quem vê o Monitoramento</h3><span class="muted">além de você; recebem também os avisos</span></div>' +
      '<div class="mo-quem">' + M.equipe.map(function (n) { return '<label><input type="checkbox" data-mo-quem="' + esc(n) + '"' + (marcados.indexOf(n) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>'; }).join('') + '</div>' +
      '<div class="mo-act"><button type="button" class="btn solid sm" data-mo="salvar-quem"' + (M.salvando ? ' disabled' : '') + '>' + (M.salvando ? 'Gravando…' : 'Gravar') + '</button>' + (M.msgQuem ? '<span class="status' + (/Não/.test(M.msgQuem) ? ' err' : ' ok') + '">' + esc(M.msgQuem) + '</span>' : '') + '</div></section>';
  }

  /* 0.83.6 · as Chegadas saíram do Monitoramento e ficam na aba Comunicação (antes Notificações), logo abaixo do "Para decidir";
     o Monitoramento mostra só as pautas (ronda, solicitações e sustentações). O nó #mon-app é levado ao lugar dele por gestao.js › pintarDel. */
  function vistaAplicar() {
    var p = document.getElementById('panel-mon'); if (p) p.dataset.mon = 'pautas';
    var r = document.getElementById('ronda-app'); if (r && window.MutaPerfil && MutaPerfil.monitor()) r.hidden = false;
  }
  function pintar() {
    vistaAplicar();
    if (!(window.MutaPerfil && MutaPerfil.monitor())) { host.innerHTML = ''; return; }
    var L = lista(), urg = L.filter(function (x) { return x.urg; });
    /* 0.83.9 · Recém-chegados ao gabinete, no padrão dos painéis da Comunicação: total e o indicador de urgências, liminares e tutelas */
    var ind = { lim: 0, tut: 0, urg: 0 };
    urg.forEach(function (x) { var m = (x.motivos || []).join(' ').toLowerCase(); if (/liminar/.test(m)) ind.lim++; else if (/tutela/.test(m)) ind.tut++; else ind.urg++; });
    var partes = [ind.urg ? ind.urg + (ind.urg > 1 ? ' urgências' : ' urgência') : '', ind.lim ? ind.lim + (ind.lim > 1 ? ' liminares' : ' liminar') : '', ind.tut ? ind.tut + (ind.tut > 1 ? ' tutelas' : ' tutela') : ''].filter(Boolean);
    host.innerHTML = '<details class="hn-sec mo-cheg"' + (M.fechado ? '' : ' open') + '><summary><b>Recém-chegados ao gabinete</b><span class="hn-n">' + L.length + '</span>' +
      '<span class="hn-n hn-ind' + (urg.length ? ' hn-n-urg' : '') + '" title="Urgências, liminares e tutelas entre os recém-chegados">' + (partes.length ? partes.join(' · ') : 'sem urgências, liminares ou tutelas') + '</span>' +
      (gestorReal() ? '<button type="button" class="lnk mo-quem-b" data-mo="quem" aria-expanded="' + M.quemAberto + '">Quem vê</button>' : '') + '</summary>' +
      (M.quemAberto ? quemHtml() : '') +
      '<div class="mo-h"><span class="seg mo-seg" role="group" aria-label="Período"><button type="button" data-mo="dias:1" aria-pressed="' + (M.dias === 1) + '">Hoje</button><button type="button" data-mo="dias:3" aria-pressed="' + (M.dias === 3) + '">3 dias</button><button type="button" data-mo="dias:7" aria-pressed="' + (M.dias === 7) + '">7 dias</button></span></div>' +
      (L.length ? '<ol class="mo-l">' + L.map(item).join('') + '</ol>' : '<p class="muted mo-vz">Nenhuma entrada no período. As chegadas aparecem quando a lista de tarefas do PJe é aberta.</p>') + '</details>';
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

  host.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mo]'); if (!b) return;
    var a = b.dataset.mo, k = a.slice(a.indexOf(':') + 1);
    if (/^dias:/.test(a)) { M.dias = Number(k) || 1; pintar(); }
    else if (a === 'quem') { e.preventDefault(); M.quemAberto = !M.quemAberto; if (M.quemAberto) lerQuem(); pintar(); }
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
      var nomes = Array.prototype.map.call(host.querySelectorAll('[data-mo-quem]:checked'), function (i) { return i.dataset.moQuem; });
      M.salvando = true; M.msgQuem = ''; pintar();
      ses().api('/api/acesso?monitoramento=1', { method: 'PUT', body: JSON.stringify({ nomes: nomes }) }).then(function (j) { M.quem = j.nomes || nomes; M.msgQuem = 'Gravado.'; }, function (er) { M.msgQuem = 'Não gravou: ' + er.message; })
        .then(function () { M.salvando = false; pintar(); });
    }
  });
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
    if (visivel()) pintar();
  });
  document.addEventListener('hero:perfil', pintar);

  function lerQuem() {
    if (!gestorReal() || M.equipe || !ses() || !ses().api) return;
    ses().api('/api/acesso?monitoramento=1').then(function (j) { M.equipe = j.equipe || []; M.quem = j.nomes || []; }, function () { M.equipe = []; M.quem = []; }).then(pintar);
  }
  host.addEventListener('toggle', function (e) { if (e.target && e.target.classList && e.target.classList.contains('mo-cheg')) M.fechado = !e.target.open; }, true);
  window.MutaMonitor = { abrir: function () { carregar(); if (M.quemAberto) lerQuem(); }, pautas: function () { vistaAplicar(); if (window.MutaRonda) MutaRonda.abrir(); if (window.MutaPauta) setTimeout(function () { MutaPauta.abrir(); }, 0); }, pintar: pintar, lista: function () { return lista(); }, vista: function () { return 'pautas'; } };
})();
