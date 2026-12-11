/* HERO · Monitoramento › Pautas (0.83; a ronda da sessão nasceu na 0.79 como protótipo).
   Lista as pautas ativas do aplicativo (as mesmas do 01 Controle do Ex Officio: sessão de hoje em diante com pauta ou prévia,
   /api/sessoes, e ao gestor também as futuras não publicadas): a pauta atual (a mais próxima) aberta no alto e as seguintes
   numa lista recolhível. Cada pauta se liga à sessão do PJe (id do Painel do magistrado, idsess_) por esta ordem:
   o id gravado na pauta do app (calendario.json › numeroPje, POST /api/sessoes?pje=1), o vínculo feito neste navegador
   (storage.local "hero-ronda-vinculos") ou a sessão aberta no Painel do magistrado com a mesma data ("hero-ronda-sessoes").
   "Rondar agora" pede ao service worker (ronda-fundo.js) a leitura e mostra, dos processos relatados pelo gabinete:
   sem voto · com voto pendente de liberação · com voto liberado, e o que mudou desde a ronda anterior.
   Só lê o PJe: nunca vota, pede vista nem libera. Sem horários automáticos e sem sino por ora (ver MONITORAMENTO-SESSAO.md). */
(function () {
  'use strict';
  var host = document.getElementById('ronda-app');
  if (!host || !window.chrome || !chrome.runtime || !chrome.storage) return;
  var URL_SESSAO = 'https://pje2g.trf3.jus.br/pje/Painel/painel_usuario/sessao.seam?idsess_=';
  var R = { cal: null, lendo: false, erroCal: '', sessoes: {}, vinc: {}, res: {}, rodando: {}, erro: {}, msg: {}, editar: '', abertas: {}, outro: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hora(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function hoje() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); }
  function dataBr(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function semana(iso) { var d = new Date(iso + 'T12:00:00Z'); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' }); }
  function emDias(iso) {
    var n = Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(hoje() + 'T12:00:00Z')) / 864e5);
    return n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias';
  }
  function ses() { return window.MutaSessao; }
  function on() { var S = ses(); return !!(S && S.api && S.estado && S.estado().estado === 'on'); }
  function permitido() { return !!(window.MutaPerfil && MutaPerfil.monitor()); }
  function digitos(v) { return String(v || '').replace(/\D/g, '').slice(0, 12); }

  /* ---------- pautas ativas do app ---------- */
  function ativas() {
    if (!R.cal) return [];
    var h = hoje();
    return R.cal.filter(function (s) { return s.date >= h && (s.processos || s.previa); });
  }
  function vinculo(s) {
    if (digitos(s.numeroPje)) return { id: digitos(s.numeroPje), origem: 'app' };
    if (R.vinc[s.date]) return { id: R.vinc[s.date], origem: 'local' };
    var vistos = Object.keys(R.sessoes).map(function (k) { return R.sessoes[k]; }).filter(function (x) { return x.data === s.date; })
      .sort(function (a, b) { return (b.visto || 0) - (a.visto || 0); });
    return vistos.length ? { id: String(vistos[0].id), origem: 'visto' } : null;
  }

  function lerCal() {
    if (!on()) { R.cal = null; pintar(); return Promise.resolve(); }
    R.lendo = true; R.erroCal = ''; pintar();
    return ses().api('/api/sessoes').then(function (j) {
      var m = {};
      (j.sessoes || []).forEach(function (s) { if (s.date) m[s.date] = Object.assign({}, s, { publicada: !!s.pauta }); });
      (j.futuras || []).forEach(function (s) { if (s.date && !m[s.date]) m[s.date] = Object.assign({ naoPublicada: true }, s); });
      R.cal = Object.keys(m).sort().map(function (k) { return m[k]; });
    }, function (e) { R.erroCal = 'Não foi possível ler as pautas do aplicativo: ' + (e && e.message || e); })
      .then(lerResultados).then(function () { R.lendo = false; pintar(); });
  }
  function lerLocal() {
    return chrome.storage.local.get(['hero-ronda-sessoes', 'hero-ronda-vinculos']).then(function (o) {
      R.sessoes = o['hero-ronda-sessoes'] || {}; R.vinc = o['hero-ronda-vinculos'] || {};
    }).catch(function () {});
  }
  function lerResultados() {
    var ids = ativas().map(vinculo).filter(Boolean).map(function (v) { return v.id; });
    if (R.outro) ids.push(R.outro);
    if (!ids.length) return Promise.resolve();
    return chrome.storage.local.get(ids.map(function (k) { return 'hero-ronda:' + k; })).then(function (o) {
      ids.forEach(function (k) { if (o['hero-ronda:' + k]) R.res[k] = o['hero-ronda:' + k]; });
    }).catch(function () {});
  }

  /* ---------- ligação da pauta com a sessão do PJe ---------- */
  function vincular(date, id) {
    id = digitos(id);
    if (id) R.vinc[date] = id; else delete R.vinc[date];
    R.editar = ''; R.msg[date] = '';
    var s = (R.cal || []).find(function (x) { return x.date === date; });
    return chrome.storage.local.set({ 'hero-ronda-vinculos': R.vinc }).catch(function () {}).then(function () {
      if (!on()) return;
      /* grava na pauta do app, para quem mais monitora; sem permissão fica só neste navegador */
      return ses().api('/api/sessoes?pje=1', { method: 'POST', body: JSON.stringify({ date: date, numeroPje: id }) }).then(function () {
        if (s) s.numeroPje = id;
        R.msg[date] = id ? 'Ligada à sessão ' + id + ' do PJe, para todos que monitoram.' : 'Ligação desfeita.';
      }, function (e) { R.msg[date] = 'Ligada só neste navegador (o aplicativo não gravou: ' + (e && e.message || e) + ').'; });
    }).then(lerResultados).then(pintar);
  }

  /* ---------- ronda ---------- */
  function rondar(id) {
    id = digitos(id); if (!id || R.rodando[id]) return Promise.resolve();
    R.rodando[id] = true; delete R.erro[id]; pintar();
    /* o service worker responde em até ~3 min; passado isso, a tela não fica presa em "Rondando…" */
    var limite = new Promise(function (r) { setTimeout(function () { r({ ok: false, erro: 'a ronda passou de 4 minutos sem resposta; confira se o PJe está aberto e logado e tente de novo' }); }, 240000); });
    return Promise.race([chrome.runtime.sendMessage({ tipo: 'hero-ronda', idSessao: id }), limite]).then(function (r) {
      if (r && r.ok) R.res[id] = r;
      else { R.erro[id] = (r && r.erro) || 'sem resposta da extensão'; if (r && r.anterior) R.res[id] = r.anterior; }
    }).catch(function (e) { R.erro[id] = e.message || String(e); })
      .then(function () { delete R.rodando[id]; return lerLocal(); }).then(pintar);
  }

  /* ---------- desenho ---------- */
  function pjeBtn(n) { return window.MutaPjeAbrir ? MutaPjeAbrir.botao(n) : ''; }
  function lista(t, itens, aberto) {
    if (!itens || !itens.length) return '<p class="muted rd-vazio">' + esc(t) + ': nenhum.</p>';
    return '<details class="rd-l"' + (aberto ? ' open' : '') + '><summary><b>' + esc(t) + '</b> <span class="rd-n">' + itens.length + '</span></summary><ol>' +
      itens.map(function (d) { return '<li><span class="rd-o">' + (d.ordem ? '#' + d.ordem : '') + '</span> <code>' + esc(d.numero) + '</code>' + pjeBtn(d.numero) + (d.voto ? ' <span class="muted">· ' + esc(d.voto) + '</span>' : '') + (d.adiado ? ' <span class="rd-tag">adiado</span>' : '') + (d.vista ? ' <span class="rd-tag">vista</span>' : '') + '</li>'; }).join('') + '</ol></details>';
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
  function placar(r) {
    return '<div class="rd-num">' +
      '<div><b>' + r.liberados.length + '</b><span>Liberados</span></div>' +
      '<div class="rd-pen"><b>' + r.pendentes.length + '</b><span>Pendentes de liberação</span></div>' +
      '<div class="rd-sem"><b>' + r.semVoto.length + '</b><span>Sem voto</span></div></div>';
  }
  function resultado(id) {
    var r = R.res[id], h = '';
    /* 0.83.6: durante a ronda, a última leitura segue na tela, com o aviso no alto */
    if (R.rodando[id]) h += '<p class="status" role="status">Rondando… o PJe abre o painel da sessão numa aba ao lado e fecha ao terminar (até 2 minutos).' + (r && r.ok ? ' Abaixo, a última ronda.' : '') + '</p>';
    if (R.erro[id]) h += '<p class="status err" role="status">Ronda não concluída: ' + esc(R.erro[id]) + '</p>';
    if (!r || !r.ok) return h || '<p class="muted rd-dica">Ainda sem ronda desta sessão.</p>';
    if (r.vazio) return h + '<p class="muted">Nenhum processo relatado pelo gabinete nesta sessão (' + r.total + ' na pauta do PJe).</p>';
    return h + placar(r) + '<p class="muted rd-meta">' + esc(r.gabinete || '') + ' · ' + r.total + ' processos na sessão do PJe · ronda de ' + esc(hora(r.lidoEm)) + '</p>' +
      mudancas(r.diferenca) +
      (r.anomalias && r.anomalias.length ? '<p class="status err">Conferir: ' + r.anomalias.map(esc).join('; ') + '</p>' : '') +
      lista('Sem voto', r.semVoto, true) + lista('Pendentes de liberação', r.pendentes, false) + lista('Liberados', r.liberados, false);
  }
  function resumoCurto(id) {
    var r = id && R.res[id];
    if (id && R.rodando[id] && !(R.res[id] && R.res[id].ok)) return '<span class="rd-sum">rondando…</span>';
    if (!r || !r.ok) return '<span class="rd-sum muted">' + (id ? 'sem ronda' : 'sem sessão do PJe') + '</span>';
    if (r.vazio) return '<span class="rd-sum muted">nenhum do gabinete</span>';
    return '<span class="rd-sum"><b>' + r.liberados.length + '</b> lib · <b class="rd-pen">' + r.pendentes.length + '</b> pend · <b class="rd-sem">' + r.semVoto.length + '</b> sem voto</span>';
  }
  var ORIGEM = { app: 'gravada na pauta', local: 'ligada neste navegador', visto: 'aberta no Painel do magistrado' };
  function ligacao(s, v) {
    var d = s.date;
    if (v && R.editar !== d) {
      return '<p class="rd-pje">Sessão no PJe <code>' + esc(v.id) + '</code> <span class="muted">· ' + ORIGEM[v.origem] + '</span>' +
        ' <a href="' + URL_SESSAO + esc(v.id) + '" target="_blank" rel="noopener">abrir no PJe</a>' +
        ' <button type="button" class="lnk" data-rd="editar:' + esc(d) + '">trocar</button></p>';
    }
    return '<form class="rd-vinc" data-rd-vinc="' + esc(d) + '"><label>Sessão no PJe<input name="id" inputmode="numeric" placeholder="id da sessão" value="' + esc(v ? v.id : '') + '" aria-label="Id da sessão no PJe"></label>' +
      '<button type="submit" class="btn line sm">Ligar</button>' + (v ? '<button type="button" class="lnk" data-rd="cancelar">cancelar</button>' : '') + '</form>' +
      (v ? '' : '<p class="muted rd-dica">Abra a sessão uma vez no Painel do magistrado na sessão e ela se liga sozinha pela data, ou digite o id (o número depois de "ID #" no cabeçalho do painel).</p>');
  }
  function corpoPauta(s) {
    var v = vinculo(s), d = s.date;
    return ligacao(s, v) + (R.msg[d] ? '<p class="status" role="status">' + esc(R.msg[d]) + '</p>' : '') +
      (v ? '<div class="rd-c"><button type="button" class="btn solid sm" data-rd="rondar:' + esc(v.id) + '"' + (R.rodando[v.id] ? ' disabled' : '') + '>Rondar agora</button>' +
        (R.res[v.id] && R.res[v.id].lidoEm ? '<span class="muted">última ronda ' + esc(hora(R.res[v.id].lidoEm)) + '</span>' : '') + '</div>' + resultado(v.id) : '');
  }
  function infoPauta(s) {
    var n = s.processos ? s.processos + ' processos na pauta' : s.previa ? s.previa + ' na prévia' : '';
    return esc(semana(s.date)) + (s.hora ? ' · ' + esc(s.hora) : '') + ' · ' + esc(emDias(s.date)) + (n ? ' · ' + esc(n) : '') +
      (s.naoPublicada ? ' · <span class="rd-tag">não publicada</span>' : '');
  }

  function pintar() {
    if (!permitido()) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = !!(window.MutaMonitor && MutaMonitor.vista && MutaMonitor.vista() !== 'pautas');
    var A = ativas(), h = '<section class="card rd" aria-label="Pautas ativas">';
    if (!on()) h += '<p class="muted">Entre no Ex Officio (botão Entrar da HERO) para ver as pautas do aplicativo.</p>';
    else if (R.lendo && !R.cal) h += '<p class="muted">Lendo as pautas do aplicativo…</p>';
    else if (R.erroCal) h += '<p class="status err">' + esc(R.erroCal) + '</p>';
    else if (!A.length) h += '<p class="muted">Nenhuma pauta ativa no aplicativo: nenhuma sessão de hoje em diante com pauta ou prévia.</p>';
    else {
      var cur = A[0];
      h += '<div class="rd-atual"><span class="rd-eb">Pauta atual</span><div class="rd-tit"><b>' + esc(dataBr(cur.date)) + '</b><span class="muted">' + infoPauta(cur) + '</span></div>' +
        corpoPauta(cur) + '</div>';
      if (A.length > 1) {
        h += '<div class="rd-seg"><span class="rd-eb">Pautas seguintes</span>' + A.slice(1).map(function (s) {
          var v = vinculo(s);
          return '<details class="rd-p" data-rd-p="' + esc(s.date) + '"' + (R.abertas[s.date] ? ' open' : '') + '><summary><b>' + esc(dataBr(s.date)) + '</b><span class="muted">' + esc(emDias(s.date)) +
            (s.processos ? ' · ' + s.processos + ' proc.' : s.previa ? ' · prévia ' + s.previa : '') + (s.naoPublicada ? ' · não publicada' : '') + '</span>' + resumoCurto(v && v.id) + '</summary>' + corpoPauta(s) + '</details>';
        }).join('') + '</div>';
      }
    }
    h += '<details class="rd-outra"' + (R.outro ? ' open' : '') + '><summary>Rondar outra sessão do PJe pelo id</summary>' +
      '<form class="rd-c" data-rd-outra><input name="id" inputmode="numeric" placeholder="id da sessão" aria-label="Id da sessão" value="' + esc(R.outro) + '">' +
      '<button type="submit" class="btn line sm"' + (R.outro && R.rodando[R.outro] ? ' disabled' : '') + '>Rondar agora</button></form>' + (R.outro ? resultado(R.outro) : '') + '</details>';
    host.innerHTML = h + '<p class="muted rd-rod">Só leitura do PJe: a ronda abre o painel da sessão numa aba de fundo, conta os votos do gabinete e fecha.</p></section>';
    document.dispatchEvent(new CustomEvent('hero:pautas', { detail: { n: A.length } }));
  }

  host.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rd]'); if (!b) return;
    var a = b.dataset.rd, k = a.slice(a.indexOf(':') + 1);
    if (/^rondar:/.test(a)) rondar(k);
    else if (/^editar:/.test(a)) { R.editar = k; pintar(); var i = host.querySelector('[data-rd-vinc="' + k + '"] input'); if (i) i.focus(); }
    else if (a === 'cancelar') { R.editar = ''; pintar(); }
  });
  host.addEventListener('submit', function (e) {
    var f = e.target; e.preventDefault();
    if (f.dataset.rdVinc) { vincular(f.dataset.rdVinc, f.id.value); return; }
    if (f.hasAttribute('data-rd-outra')) { R.outro = digitos(f.id.value); if (R.outro) rondar(R.outro); else pintar(); }
  });
  host.addEventListener('toggle', function (e) { var d = e.target; if (d.dataset && d.dataset.rdP) R.abertas[d.dataset.rdP] = d.open; }, true);
  chrome.storage.onChanged.addListener(function (ch, area) {
    if (area !== 'local' || !(ch['hero-ronda-sessoes'] || ch['hero-ronda-vinculos'])) return;
    lerLocal().then(lerResultados).then(function () { if (!Object.keys(R.rodando).length) pintar(); });
  });

  if (window.MutaSessao && MutaSessao.ouvir) MutaSessao.ouvir(function () { R.cal = null; if (permitido()) lerCal(); else pintar(); });
  document.addEventListener('hero:perfil', function () { pintar(); });

  window.MutaRonda = {
    abrir: function () { return lerLocal().then(lerCal); }, rondar: rondar, vincular: vincular, pintar: pintar,
    ativas: ativas, vinculo: vinculo, estado: function () { return R; }
  };
  lerLocal().then(pintar);
})();
