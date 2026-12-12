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
  var R = { ref: '', diverg: {}, itens: {}, atual: {}, msgEst: {}, parcial: {}, prog: {}, tar: {}, rodTar: {}, erroTar: {}, cal: null, lendo: false, erroCal: '', sessoes: {}, vinc: {}, res: {}, rodando: {}, erro: {}, msg: {}, editar: '', abertas: {}, outro: '' };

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
      .then(lerResultados).then(lerItens).then(function () { R.lendo = false; pintar(); });
  }
  function lerLocal() {
    return chrome.storage.local.get(['hero-ronda-sessoes', 'hero-ronda-vinculos']).then(function (o) {
      R.sessoes = o['hero-ronda-sessoes'] || {}; R.vinc = o['hero-ronda-vinculos'] || {};
    }).catch(function () {});
  }
  function lerResultados() {
    var ids = ativas().map(vinculo).filter(Boolean).map(function (v) { return v.id; }), datas = ativas().map(function (s) { return s.date; });
    if (R.outro) ids.push(R.outro);
    if (!ids.length && !datas.length) return Promise.resolve();
    return chrome.storage.local.get(ids.map(function (k) { return 'hero-ronda:' + k; }).concat(datas.map(function (d) { return 'hero-ronda-tarefa:' + d; }))).then(function (o) {
      ids.forEach(function (k) { if (o['hero-ronda:' + k]) R.res[k] = o['hero-ronda:' + k]; });
      datas.forEach(function (d) { if (o['hero-ronda-tarefa:' + d]) R.tar[d] = o['hero-ronda-tarefa:' + d]; });
    }).catch(function () {});
  }
  /* 0.83.7 · 2ª frente: as caixas de liberação na tarefa "[Sessão] Aguardando a sessão", para os processos da pauta do app */
  function rondarTarefa(date) {
    if (R.rodTar[date] || !on()) return Promise.resolve();
    R.rodTar[date] = true; delete R.erroTar[date]; delete R.parcial[date]; pintar();
    var limite = new Promise(function (r) { setTimeout(function () { r({ ok: false, erro: 'a leitura da tarefa passou de 8 minutos; tente de novo' }); }, 480000); });
    return ses().api('/api/pauta?data=' + encodeURIComponent(date)).then(function (j) {
      var L = ((j && j.itens) || []).length ? j.itens : ((j && j.previa) || []);
      R.itens[date] = { lista: L, previa: !((j && j.itens) || []).length };
      return Promise.race([chrome.runtime.sendMessage({ tipo: 'hero-ronda-tarefa', data: date, cnjs: L.map(function (i) { return i.cnj; }) }), limite]);
    }).then(function (r) { if (r && r.ok) R.tar[date] = r; else R.erroTar[date] = (r && r.erro) || 'sem resposta da extensão'; },
      function (e) { R.erroTar[date] = e.message || String(e); })
      .then(function () { delete R.rodTar[date]; delete R.parcial[date]; pintar(); return integrar(date); });
  }
  /* 0.83.12 · ronda integrada às etapas do Controle de pauta: o processo que a ronda achou liberado no PJe
     (tarefa com relatório, voto e ementa liberados, ou voto liberado no Painel do magistrado) e que no app ainda
     não tem a liberação ganha a data de hoje no item da pauta (POST /api/painel › liberar, o mesmo do "Marcar liberado"),
     o que espelha a etapa Liberação na ficha. Só registra: o que no app está liberado e no PJe não aparece como tal
     fica listado como divergência, sem desfazer nada. */
  function liberadosPje(date) {
    var n = {}, add = function (x) { var k = digitos20(typeof x === 'string' ? x : x && x.numero); if (k) n[k] = 1; };
    var t = R.tar[date]; if (t && t.ok && !t.parcial) (t.liberados || []).forEach(add);
    var s = (R.cal || []).find(function (x) { return x.date === date; }), v = s && vinculo(s), r = v && R.res[v.id];
    if (r && r.ok !== false && !(R.erro[v.id])) (r.liberados || []).forEach(add);
    return n;
  }
  function semLiberarPje(date) {
    var n = {}, add = function (x) { var k = digitos20(typeof x === 'string' ? x : x && x.numero); if (k) n[k] = 1; };
    var t = R.tar[date]; if (t && t.ok && !t.parcial) (t.semLiberar || []).concat(t.parciais || []).forEach(add);
    return n;
  }
  function digitos20(v) { var d = String(v || '').replace(/\D/g, ''); return d.length === 20 ? d : ''; }
  function integrar(date) {
    if (!on() || !permitido()) return Promise.resolve();
    var lib = liberadosPje(date), sem = semLiberarPje(date);
    if (!Object.keys(lib).length && !Object.keys(sem).length) return Promise.resolve();
    return ses().api('/api/pauta?data=' + encodeURIComponent(date)).then(function (j) {
      var itens = (j && j.itens) || [], novos = itens.filter(function (i) { return lib[digitos20(i.cnj)] && !i.dataLiberacao; });
      R.diverg[date] = itens.filter(function (i) { return i.dataLiberacao && sem[digitos20(i.cnj)] && !lib[digitos20(i.cnj)]; }).map(function (i) { return i.cnj; });
      var ok = 0, falhas = 0;
      return novos.reduce(function (p, i) {
        return p.then(function () { return ses().api('/api/painel?cmt=1', { method: 'POST', body: JSON.stringify({ origem: 'extensao', acao: 'liberar', cnj: i.cnj, sessao: date }) }).then(function () { ok++; }, function () { falhas++; }); });
      }, Promise.resolve()).then(function () {
        if (ok) delete R.itens[date];
        if (ok || falhas) R.msg[date] = (ok ? ok + (ok > 1 ? ' liberações registradas' : ' liberação registrada') + ' no Controle de pauta a partir do PJe.' : '') + (falhas ? ' ' + falhas + ' não gravou; tente de novo.' : '');
        pintar(); if (ok) return lerItens().then(pintar);
      });
    }).catch(function () {});
  }
  function classificar(L) {
    var o = { tres: [], parcial: [], nada: [], semCaixas: [], erros: [] };
    (L || []).forEach(function (x) { if (x.erro) { o.erros.push(x.numero); return; } if (x.semCaixas) { o.semCaixas.push(x.numero); return; } var n = (x.rel ? 1 : 0) + (x.voto ? 1 : 0) + (x.ementa ? 1 : 0); (n === 3 ? o.tres : n ? o.parcial : o.nada).push(x); });
    return o;
  }
  var pintando = null;
  function pintarLogo() { if (!pintando) pintando = setTimeout(function () { pintando = null; pintar(); }, 250); }
  if (chrome.runtime.onMessage) chrome.runtime.onMessage.addListener(function (m) {
    if (!m || !m.tipo) return;
    if (m.tipo === 'hero-ronda-tarefa-ini' && R.rodTar[m.data]) { R.parcial[m.data] = { total: m.total || 0, fora: m.fora || [], itens: [] }; pintarLogo(); }
    else if (m.tipo === 'hero-ronda-tarefa-item' && R.parcial[m.data] && m.item) { R.parcial[m.data].itens.push(m.item); pintarLogo(); }
    else if (m.tipo === 'hero-ronda-prog' && m.idSessao && R.rodando[m.idSessao]) { R.prog[m.idSessao] = m; pintarLogo(); }
  });
  function fmtN(n) { var d = String(n || '').replace(/\D/g, ''); return d.length === 20 ? d.slice(0, 7) + '-' + d.slice(7, 9) + '.' + d.slice(9, 13) + '.' + d[13] + '.' + d.slice(14, 16) + '.' + d.slice(16) : String(n || ''); }
  function listaTar(t, L, aberto, rot) {
    if (!L || !L.length) return '';
    return '<details class="rd-l"' + (aberto ? ' open' : '') + '><summary><b>' + esc(t) + '</b> <span class="rd-n">' + L.length + '</span></summary><ol>' +
      L.map(function (o) { var n = typeof o === 'string' ? fmtN(o) : o.numero; return '<li><code>' + esc(n) + '</code>' + pjeBtn(n) + (rot && typeof o !== 'string' ? ' <span class="muted">· ' + esc(rot(o)) + '</span>' : '') + '</li>'; }).join('') + '</ol></details>';
  }
  function tarefaHtml(d) {
    var t = R.tar[d], h = '<div class="rd-tar"><span class="rd-eb">Na tarefa · Aguardando a sessão</span>';
    var pr = R.rodTar[d] && R.parcial[d];
    if (R.rodTar[d] && !pr) h += '<p class="status" role="status">Buscando os processos da pauta na tarefa…' + (t && t.ok ? ' Abaixo, a última leitura.' : '') + '</p>';
    /* 0.83.8: durante a leitura, cada processo entra na hora no placar e nas listas */
    if (pr) {
      var pc = pr.total ? Math.round(pr.itens.length * 100 / pr.total) : 100, cl = classificar(pr.itens);
      h += '<p class="status" role="status">Lendo na tarefa: <b>' + pr.itens.length + '</b> de ' + pr.total + '…</p><progress class="rd-prog" max="' + Math.max(1, pr.total) + '" value="' + pr.itens.length + '" aria-label="Andamento da leitura">' + pc + '%</progress>';
      t = { ok: true, parcial: true, total: pr.total, lidoEm: '', fora: pr.fora || [], liberados: cl.tres, parciais: cl.parcial, semLiberar: cl.nada, semCaixas: cl.semCaixas, erros: cl.erros };
    }
    if (R.erroTar[d]) h += '<p class="status err" role="status">Leitura da tarefa não concluída: ' + esc(R.erroTar[d]) + '</p>';
    if (!t || !t.ok) return h + (R.rodTar[d] ? '' : '<p class="muted rd-dica">Ainda sem leitura da tarefa. "Rondar agora" lê o painel e a tarefa.</p>') + '</div>';
    var falta = function (o) { return ['relatório', 'voto', 'ementa'].filter(function (x, i) { return !o[['rel', 'voto', 'ementa'][i]]; }).join(', ') + ' sem liberar'; };
    return h + '<div class="rd-num">' +
      '<div><b>' + t.liberados.length + '</b><span>Relatório, voto e ementa liberados</span></div>' +
      '<div class="rd-pen"><b>' + t.parciais.length + '</b><span>Liberação parcial</span></div>' +
      '<div class="rd-sem"><b>' + t.semLiberar.length + '</b><span>Nada liberado</span></div></div>' +
      '<p class="muted rd-meta">' + (t.parcial ? 'parcial · ' + (t.liberados.length + t.parciais.length + t.semLiberar.length) + ' lidos' : t.total + ' processos na pauta do app · leitura de ' + esc(hora(t.lidoEm))) + (t.fora.length ? ' · ' + t.fora.length + ' fora da tarefa' : '') + '</p>' +
      listaTar('Nada liberado', t.semLiberar, true) + listaTar('Liberação parcial', t.parciais, false, falta) + listaTar('Liberados', t.liberados, false) +
      listaTar('Fora da tarefa Aguardando a sessão', t.fora, false) + listaTar('Sem as caixas de liberação na página', t.semCaixas, false) + listaTar('Não lidos (erro)', t.erros, false) + '</div>';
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
      .then(function () { delete R.rodando[id]; delete R.prog[id]; return lerLocal(); }).then(function () {
        pintar(); var s = (R.cal || []).find(function (x) { var v = vinculo(x); return v && v.id === id; }); if (s) return integrar(s.date);
      });
  }

  /* 0.83.13 · gerador de relatórios (Situação dos votos · Minutas · Acórdãos), numa aba da extensão. Só do gestor:
     o botão aparece só para ele e só se o pacote trouxer o gerador (o pacote público não traz; pacote.py --gestor traz). */
  var REL_ARQ = null;
  if (chrome.runtime.getURL) fetch(chrome.runtime.getURL('relatorio-monitoramento.html'), { method: 'HEAD' }).then(function (r) { REL_ARQ = r.ok; }, function () { REL_ARQ = false; }).then(function () { pintar(); });
  function relatoriosOk() { var S = ses(), e = S && S.estado && S.estado(); return REL_ARQ === true && !!(e && e.gestor); }
  function abrirRelatorio(tipo, data) {
    var u = chrome.runtime.getURL('relatorio-monitoramento.html') + '?tipo=' + tipo + (data ? '&data=' + encodeURIComponent(data) : '');
    if (chrome.tabs && chrome.tabs.create) chrome.tabs.create({ url: u }); else window.open(u, '_blank');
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
    var pg = R.rodando[id] && R.prog[id];
    if (R.rodando[id]) h += '<p class="status" role="status">' + (pg ? 'Lido no painel: <b>' + pg.total + '</b> processos do gabinete · <b>' + pg.comVoto + '</b> com voto · <b>' + pg.semVoto.length + '</b> sem voto. Conferindo a liberação no Resumo de pauta…' : 'Rondando… o PJe abre o painel da sessão numa aba ao lado e fecha ao terminar (até 2 minutos).') + (r && r.ok ? ' Abaixo, a última ronda.' : '') + '</p>';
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
  /* 0.83.12 · estado de cada voto: o que o app registra (minuta, correção, liberação) × o que a ronda viu no PJe
     (Painel do magistrado e caixas de liberação na tarefa), processo a processo. A liberação achada no PJe já é
     registrada sozinha (integrar(), acima); "Atualizar no app" grava a minuta que o PJe já mostra e o app não tem
     (POST /api/pauta?data=, dataMinuta, só pauta publicada); liberado no app e sem voto no PJe fica "a conferir". */
  function lerItens() {
    return Promise.all(ativas().filter(function (s) { return !R.itens[s.date]; }).map(function (s) {
      return ses().api('/api/pauta?data=' + encodeURIComponent(s.date)).then(function (j) {
        R.itens[s.date] = { lista: ((j && j.itens) || []).length ? j.itens : ((j && j.previa) || []), previa: !((j && j.itens) || []).length };
      }, function () {});
    }));
  }
  function estadoPje(d, v) {
    var m = {}, pr = function (L, st) { (L || []).forEach(function (o) { var k = String(typeof o === 'string' ? o : o.numero || '').replace(/\D/g, ''); if (k && (!m[k] || st === 'liberado')) m[k] = st; }); };
    var r = v && R.res[v.id], t = R.tar[d];
    if (r && r.ok && !r.vazio) { pr(r.semVoto, 'sem voto'); pr(r.pendentes, 'com voto'); pr(r.liberados, 'liberado'); }
    /* na tarefa, "nada liberado" não diz se há voto: só as caixas parciais (há voto) e as três marcadas (liberado) contam */
    if (t && t.ok) { pr(t.parciais, 'com voto'); pr(t.liberados, 'liberado'); }
    return m;
  }
  function estadoLinhas(s) {
    var d = s.date, I = R.itens[d], P = estadoPje(d, vinculo(s));
    if (!I || !Object.keys(P).length) return null;
    return I.lista.map(function (it) {
      var k = String(it.cnj || '').replace(/\D/g, ''), pj = P[k] || '';
      var app = it.resultado ? 'julgado' : it.dataLiberacao ? 'liberado' : it.dataCorrecao ? 'corrigido' : it.dataMinuta ? 'minutado' : 'pendente';
      var campos = null, conferir = '';
      /* a liberação achada no PJe é registrada sozinha por integrar(); aqui só a minuta que o PJe já mostra */
      if ((pj === 'com voto' || pj === 'liberado') && !it.dataMinuta && !it.resultado) campos = { dataMinuta: hoje() };
      else if (pj === 'sem voto' && it.dataLiberacao && !it.resultado) conferir = 'liberado no app e sem voto no PJe';
      return { cnj: it.cnj, item: it.item || '', app: app, pje: pj, campos: campos, conferir: conferir };
    });
  }
  function estadoHtml(s) {
    var d = s.date, E = estadoLinhas(s);
    if (!E) return '';
    var atu = E.filter(function (e) { return e.campos; }), conf = E.filter(function (e) { return e.conferir; }), ok = E.filter(function (e) { return e.pje && !e.campos && !e.conferir; });
    var linha = function (e) {
      return '<tr class="' + (e.campos ? 'atu' : e.conferir ? 'conf' : '') + '"><td>' + esc(e.item ? '#' + e.item : '') + '</td><td><code>' + esc(fmtN(e.cnj)) + '</code>' + pjeBtn(e.cnj) + '</td><td>' + esc(e.app) + '</td><td>' + esc(e.pje || '—') + '</td><td>' +
        (e.campos ? 'atualizar: minuta' : e.conferir ? esc(e.conferir) : '') + '</td></tr>';
    };
    var pub = !(R.itens[d] || {}).previa;
    return '<details class="rd-est"' + (atu.length || conf.length ? ' open' : '') + '><summary><b>Estado de cada voto</b> <span class="rd-n">' + E.length + '</span>' +
      (atu.length ? ' <span class="rd-tag rd-tag-at">' + atu.length + ' a atualizar no app</span>' : '') + (conf.length ? ' <span class="rd-tag rd-tag-cf">' + conf.length + ' a conferir</span>' : '') +
      (!atu.length && !conf.length ? ' <span class="muted">app e PJe de acordo</span>' : '') + '</summary>' +
      (atu.length && pub ? '<div class="rd-c"><button type="button" class="btn solid sm" data-rd="atualizar:' + esc(d) + '"' + (R.atual[d] ? ' disabled' : '') + '>' + (R.atual[d] ? 'Atualizando…' : 'Atualizar ' + atu.length + ' no app') + '</button><span class="muted">grava a liberação ou a minuta que o PJe já mostra</span></div>' : '') +
      (atu.length && !pub ? '<p class="muted">Pauta em prévia: o app só grava o estado depois de publicada.</p>' : '') +
      (R.msgEst[d] ? '<p class="status" role="status">' + esc(R.msgEst[d]) + '</p>' : '') +
      '<table class="rd-tab"><thead><tr><th>Item</th><th>Processo</th><th>App</th><th>PJe</th><th></th></tr></thead><tbody>' + atu.concat(conf, ok).map(linha).join('') + '</tbody></table>' +
      (E.length > atu.length + conf.length + ok.length ? '<p class="muted rd-meta">' + (E.length - atu.length - conf.length - ok.length) + ' processos da pauta não apareceram na ronda.</p>' : '') + '</details>';
  }
  /* 0.83.14 · pauta de referência (seletor da aba Pautas do Monitoramento); sem escolha, a mais próxima */
  function refDe(A) { return A.find(function (x) { return x.date === R.ref; }) || A[0]; }
  /* 0.83.13 · radar da pauta atual para a faixa do pé do Monitoramento › Pautas (monitor.js › pintarRadar) */
  function radar() {
    var A = ativas(); if (!A.length) return null;
    var s = refDe(A), v = vinculo(s), E = estadoLinhas(s), I = R.itens[s.date];
    var o = { date: s.date, total: I ? I.lista.length : (s.processos || s.previa || 0), ronda: !!E, sem: 0, com: 0, lib: 0, atu: 0, conf: 0, rodando: !!(R.rodTar[s.date] || (v && R.rodando[v.id])) };
    (E || []).forEach(function (e) { if (e.pje === 'sem voto') o.sem++; else if (e.pje === 'com voto') o.com++; else if (e.pje === 'liberado') o.lib++; if (e.campos) o.atu++; if (e.conferir) o.conf++; });
    return o;
  }
  function atualizarApp(d) {
    var s = (R.cal || []).find(function (x) { return x.date === d; }); if (!s || R.atual[d]) return;
    var A = (estadoLinhas(s) || []).filter(function (e) { return e.campos; }); if (!A.length) return;
    R.atual[d] = true; R.msgEst[d] = ''; pintar();
    var ok = 0, falhas = [];
    A.reduce(function (p, e) {
      return p.then(function () { return ses().api('/api/pauta?data=' + encodeURIComponent(d), { method: 'POST', body: JSON.stringify({ cnj: e.cnj, campos: e.campos }) }).then(function () { ok++; }, function (er) { falhas.push(fmtN(e.cnj) + ' (' + (er.message || er) + ')'); }); });
    }, Promise.resolve()).then(function () {
      delete R.itens[d]; R.msgEst[d] = ok + ' atualizado' + (ok === 1 ? '' : 's') + ' no app.' + (falhas.length ? ' Não gravou: ' + falhas.join('; ') : '');
      return lerItens();
    }).then(function () { delete R.atual[d]; pintar(); });
  }
  function corpoPauta(s) {
    var v = vinculo(s), d = s.date, ocupado = (v && R.rodando[v.id]) || R.rodTar[d];
    /* 0.83.7: "Rondar agora" lê as duas frentes — o Painel do magistrado (voto e liberação pelo resumo) e a tarefa (caixas de liberação) */
    return ligacao(s, v) + (R.msg[d] ? '<p class="status" role="status">' + esc(R.msg[d]) + '</p>' : '') +
      '<div class="rd-c"><button type="button" class="btn solid sm" data-rd="rondar2:' + esc(d) + '"' + (ocupado ? ' disabled' : '') + '>Rondar agora</button>' +
        (relatoriosOk() ? '<button type="button" class="btn line sm" data-rd="relatorio:' + esc(d) + '" title="Situação dos votos, Minutas e Acórdãos, para imprimir ou salvar em PDF">Relatórios</button>' : '') +
        (v && R.res[v.id] && R.res[v.id].lidoEm ? '<span class="muted">última ronda ' + esc(hora(R.res[v.id].lidoEm)) + '</span>' : '') + '</div>' +
      estadoHtml(s) + (v ? '<span class="rd-eb rd-eb2">No Painel do magistrado</span>' + resultado(v.id) : '') + tarefaHtml(d) +
      (R.diverg[d] && R.diverg[d].length ? listaTar('Liberados no app, sem liberar no PJe', R.diverg[d], true) : '');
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
      var cur = refDe(A), outras = A.filter(function (x) { return x !== cur; });
      h += '<div class="rd-atual"><span class="rd-eb">' + (cur === A[0] ? 'Pauta atual' : 'Pauta de referência') + '</span><div class="rd-tit"><b>' + esc(dataBr(cur.date)) + '</b><span class="muted">' + infoPauta(cur) + '</span></div>' +
        corpoPauta(cur) + '</div>';
      if (outras.length) {
        h += '<div class="rd-seg"><span class="rd-eb">Outras pautas ativas</span>' + outras.map(function (s) {
          var v = vinculo(s);
          return '<details class="rd-p" data-rd-p="' + esc(s.date) + '"' + (R.abertas[s.date] ? ' open' : '') + '><summary><b>' + esc(dataBr(s.date)) + '</b><span class="muted">' + esc(emDias(s.date)) +
            (s.processos ? ' · ' + s.processos + ' proc.' : s.previa ? ' · prévia ' + s.previa : '') + (s.naoPublicada ? ' · não publicada' : '') + '</span>' + resumoCurto(v && v.id) + '</summary>' + corpoPauta(s) + '</details>';
        }).join('') + '</div>';
      }
    }
    h += '<details class="rd-outra"' + (R.outro ? ' open' : '') + '><summary>Rondar outra sessão do PJe pelo id</summary>' +
      '<form class="rd-c" data-rd-outra><input name="id" inputmode="numeric" placeholder="id da sessão" aria-label="Id da sessão" value="' + esc(R.outro) + '">' +
      '<button type="submit" class="btn line sm"' + (R.outro && R.rodando[R.outro] ? ' disabled' : '') + '>Rondar agora</button></form>' + (R.outro ? resultado(R.outro) : '') + '</details>';
    if (relatoriosOk()) h += '<p class="rd-c"><button type="button" class="lnk" data-rd="relatorio-acordaos:">Relatório de acórdãos das pautas realizadas</button></p>';
    host.innerHTML = h + '<p class="muted rd-rod">Só leitura do PJe: a ronda abre o painel da sessão numa aba de fundo e conta os votos do gabinete; depois abre, um a um, os processos da pauta na tarefa Aguardando a sessão e lê as caixas de liberação. Nada é marcado nem salvo.</p></section>';
    document.dispatchEvent(new CustomEvent('hero:pautas', { detail: { n: A.length } }));
  }

  host.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rd]'); if (!b) return;
    var a = b.dataset.rd, k = a.slice(a.indexOf(':') + 1);
    if (/^rondar:/.test(a)) rondar(k);
    else if (/^atualizar:/.test(a)) atualizarApp(k);
    else if (/^rondar2:/.test(a)) { var s2 = (R.cal || []).find(function (x) { return x.date === k; }), v2 = s2 && vinculo(s2); if (v2) rondar(v2.id); rondarTarefa(k); }
    else if (/^relatorio/.test(a)) abrirRelatorio(/^relatorio-acordaos/.test(a) ? 'acordaos' : 'votos', k);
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
    ativas: ativas, radar: radar, ref: function (d) { if (d != null) { R.ref = d; pintar(); } return R.ref; }, vinculo: vinculo, estado: function () { return R; }
  };
  lerLocal().then(pintar);
})();
