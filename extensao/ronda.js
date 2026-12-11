/* HERO · ronda da sessão (painel lateral, aba Pauta).
   Cartão "Ronda da sessão · PJe": escolhe a sessão (as vistas no Painel do magistrado ficam na lista; o id pode ser
   digitado), "Rondar agora" pede ao service worker (ronda-fundo.js) a leitura e mostra, dos processos relatados pelo
   gabinete: sem voto · com voto pendente de liberação · com voto liberado, e o que mudou desde a ronda anterior.
   Protótipo: sem horários automáticos, sem gravar no app e sem sino (ver extensao/MONITORAMENTO-SESSAO.md). */
(function () {
  'use strict';
  var host = document.getElementById('ronda-app');
  if (!host || !window.chrome || !chrome.runtime || !chrome.storage) return;
  var R = { sessoes: {}, id: '', res: null, rodando: false, erro: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hora(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function dataBr(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function rotuloSessao(s) { return (dataBr(s.data) || s.titulo || 'Sessão') + ' · id ' + s.id; }

  function carregar() {
    return chrome.storage.local.get(['hero-ronda-sessoes', 'hero-ronda-ultima']).then(function (o) {
      R.sessoes = o['hero-ronda-sessoes'] || {};
      if (!R.id) R.id = o['hero-ronda-ultima'] || (Object.keys(R.sessoes)[0] || '');
      if (!R.id) return null;
      return chrome.storage.local.get('hero-ronda:' + R.id).then(function (x) { R.res = x['hero-ronda:' + R.id] || null; });
    }).catch(function () {}).then(pintar);
  }

  function lista(t, itens, aberto) {
    if (!itens || !itens.length) return '<p class="muted rd-vazio">' + esc(t) + ': nenhum.</p>';
    return '<details class="rd-l"' + (aberto ? ' open' : '') + '><summary><b>' + esc(t) + '</b> <span class="rd-n">' + itens.length + '</span></summary><ol>' +
      itens.map(function (d) { return '<li><span class="rd-o">' + (d.ordem ? '#' + d.ordem : '') + '</span> <code>' + esc(d.numero) + '</code>' + (d.voto ? ' <span class="muted">· ' + esc(d.voto) + '</span>' : '') + (d.adiado ? ' <span class="rd-tag">adiado</span>' : '') + (d.vista ? ' <span class="rd-tag">vista</span>' : '') + (d.destaque ? ' <span class="rd-tag">destaque</span>' : '') + '</li>'; }).join('') + '</ol></details>';
  }
  function mudancas(df) {
    if (!df) return '<p class="muted rd-dif">Primeira ronda desta sessão: a próxima mostra o que mudou.</p>';
    var p = [];
    if (df.novosComVoto.length) p.push('+' + df.novosComVoto.length + ' com voto');
    if (df.novosLiberados.length) p.push('+' + df.novosLiberados.length + ' liberado' + (df.novosLiberados.length > 1 ? 's' : ''));
    if (df.liberacaoDesfeita.length) p.push(df.liberacaoDesfeita.length + ' liberação desfeita');
    if (df.saiuDaPauta.length) p.push(df.saiuDaPauta.length + ' fora da pauta');
    var det = [['Ganharam voto', df.novosComVoto], ['Liberados', df.novosLiberados], ['Liberação desfeita', df.liberacaoDesfeita], ['Saíram da pauta', df.saiuDaPauta]]
      .filter(function (x) { return x[1].length; }).map(function (x) { return '<li><b>' + x[0] + ':</b> ' + x[1].map(esc).join(', ') + '</li>'; }).join('');
    return '<div class="rd-dif"><b>Desde ' + esc(hora(df.desde)) + ':</b> ' + (p.length ? esc(p.join(' · ')) : 'nada mudou') + (det ? '<ul>' + det + '</ul>' : '') + '</div>';
  }

  /* protótipo: só o gestor vê o cartão (MutaSessao, mesmo login do Ex Officio) */
  function permitido() { return !!(window.MutaPerfil && MutaPerfil.monitor()); }

  function pintar() {
    if (!permitido()) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    var ids = Object.keys(R.sessoes).sort(function (a, b) { return String(R.sessoes[b].data || '').localeCompare(String(R.sessoes[a].data || '')); });
    var opcoes = ids.map(function (k) { return '<option value="' + esc(k) + '"' + (k === R.id ? ' selected' : '') + '>' + esc(rotuloSessao(R.sessoes[k])) + '</option>'; }).join('');
    var r = R.res, corpo = '';
    if (R.rodando) corpo = '<p class="status" role="status">Rondando… o PJe abre o painel da sessão numa aba ao lado e fecha ao terminar (até 2 minutos).</p>';
    else if (R.erro) corpo = '<p class="status err" role="status">Ronda não concluída: ' + esc(R.erro) + '</p>';
    if (!R.rodando && r && r.ok) {
      if (r.vazio) corpo += '<p class="muted">Nenhum processo relatado pelo gabinete nesta sessão (' + r.total + ' na pauta).</p>';
      else corpo += '<div class="rd-num">' +
        '<div><b>' + r.liberados.length + '</b><span>Liberados</span></div>' +
        '<div class="rd-pen"><b>' + r.pendentes.length + '</b><span>Pendentes de liberação</span></div>' +
        '<div class="rd-sem"><b>' + r.semVoto.length + '</b><span>Sem voto</span></div></div>' +
        '<p class="muted rd-meta">' + esc(r.gabinete || '') + ' · ' + r.total + ' processos · ronda de ' + esc(hora(r.lidoEm)) + '</p>' +
        mudancas(r.diferenca) +
        (r.anomalias && r.anomalias.length ? '<p class="status err">Conferir: ' + r.anomalias.map(esc).join('; ') + '</p>' : '') +
        lista('Sem voto', r.semVoto, true) + lista('Pendentes de liberação', r.pendentes, false) + lista('Liberados', r.liberados, false);
    }
    host.innerHTML = '<section class="card rd" aria-label="Ronda da sessão">' +
      '<div class="rd-h"><h3>Ronda da sessão · PJe</h3><span class="muted">só leitura</span></div>' +
      '<div class="rd-c">' +
      (ids.length ? '<select data-rd="sel" aria-label="Sessão">' + opcoes + '</select>' : '') +
      '<input data-rd="id" inputmode="numeric" placeholder="id da sessão" aria-label="Id da sessão" value="' + esc(ids.indexOf(R.id) >= 0 ? '' : R.id) + '">' +
      '<button type="button" class="btn solid" data-rd="rondar"' + (R.rodando ? ' disabled' : '') + '>Rondar agora</button></div>' +
      (ids.length ? '' : '<p class="muted rd-dica">Abra a sessão uma vez no Painel do magistrado na sessão: ela passa a aparecer aqui. Ou digite o id (o número depois de "ID #" no cabeçalho do painel).</p>') +
      corpo + '</section>';
  }

  function rondar() {
    var campo = host.querySelector('[data-rd=id]'), digitado = campo && campo.value.replace(/\D/g, '');
    if (digitado) R.id = digitado;
    if (!R.id) { R.erro = 'escolha a sessão ou digite o id'; pintar(); return; }
    R.rodando = true; R.erro = ''; pintar();
    chrome.runtime.sendMessage({ tipo: 'hero-ronda', idSessao: R.id }).then(function (r) {
      R.rodando = false;
      if (r && r.ok) { R.res = r; R.erro = ''; } else { R.erro = (r && r.erro) || 'sem resposta da extensão'; R.res = r && r.anterior || R.res; }
    }).catch(function (e) { R.rodando = false; R.erro = e.message || String(e); }).then(carregarSessoes);
  }
  function carregarSessoes() { return chrome.storage.local.get('hero-ronda-sessoes').then(function (o) { R.sessoes = o['hero-ronda-sessoes'] || {}; }).catch(function () {}).then(pintar); }

  host.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-rd=rondar]'); if (b) rondar(); });
  host.addEventListener('change', function (e) {
    var s = e.target.closest && e.target.closest('[data-rd=sel]'); if (!s) return;
    R.id = s.value; R.erro = ''; R.res = null;
    chrome.storage.local.get('hero-ronda:' + R.id).then(function (x) { R.res = x['hero-ronda:' + R.id] || null; }).catch(function () {}).then(pintar);
  });
  chrome.storage.onChanged.addListener(function (ch, area) { if (area === 'local' && ch['hero-ronda-sessoes'] && !R.rodando) { R.sessoes = ch['hero-ronda-sessoes'].newValue || {}; pintar(); } });

  if (window.MutaSessao && MutaSessao.ouvir) MutaSessao.ouvir(function () { pintar(); });
  document.addEventListener('hero:perfil', function () { pintar(); });

  window.MutaRonda = { rondar: rondar, pintar: pintar, estado: function () { return R; } };
  carregar();
})();
