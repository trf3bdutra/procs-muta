/* HERO 0.83.13 · gerador de relatórios do Monitoramento: Situação dos votos · Minutas · Acórdãos · Chegadas ao gabinete (0.86.13, dia, semana ou mês).
   Como o gerador de relatórios da Triagem (Cognitio): à esquerda as opções (relatório, pauta, capítulos, conferência no PJe),
   à direita a prévia do papel A4; "Imprimir ou salvar PDF" usa a impressão do Chrome.
   Endereço: relatorio-monitoramento.html?tipo=votos|minutas|acordaos&data=AAAA-MM-DD (aberto pelo Monitoramento › Pautas).
   Dados: /api/sessoes e /api/pauta?data= do Ex Officio; leituras do PJe guardadas pela ronda em chrome.storage.local
   ("hero-ronda-tarefa:<data>", "hero-ronda:<id>", "hero-acordaos:<data>"), refeitas aqui pelos botões, sempre só em leitura. */
(function () {
  'use strict';
  var SITE = 'https://www.gabinete-cmt.com', $ = function (id) { return document.getElementById(id); };
  var D = self.HeroRelDados, ARTE = self.HERO_ARTE || {};
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var Q = new URLSearchParams(location.search);
  var S = { per: Q.get('per') || 'dia', ref: Q.get('ref') || '', cheg: null, tipo: Q.get('tipo') || 'votos', data: Q.get('data') || '', sessoes: [], itens: null, lidoApp: '', tarefa: null, painel: null, acordaos: null, idPje: '', caps: {}, ocupado: '', erro: '' };

  var CAPS = {
    votos: [['revisor', 'Não liberados por revisor'], ['naoLib', 'Voto lançado, não liberado'], ['retirados', 'Retirados de pauta'], ['mesa', 'Em mesa e vindos de sessão anterior']],
    minutas: [['servidor', 'Por servidor (minuta)'], ['revisor', 'Por revisor (correção)'], ['semMinuta', 'Sem minuta'], ['semCorrecao', 'Minutados sem correção'], ['semLiberacao', 'Corrigidos sem liberação']],
    combinado: [['equipe', 'Pendências por servidor e por revisor'], ['naoLib', 'Não liberados, com a etapa da minuta'], ['retirados', 'Retirados de pauta'], ['mesa', 'Em mesa e vindos de sessão anterior']],
    chegadas: [['porDia', 'Chegadas por dia'], ['urgentes', 'Com urgência ou prioridade'], ['porTarefa', 'Por tarefa de chegada'], ['demais', 'Demais chegadas']],
    /* 0.88.38 (pedido do gestor): os objetos novos do Monitoramento (api/_fontes.js › objetos) */
    saidas: [['porDia', 'Saídas por dia'], ['liberacao', 'Votos liberados'], ['assinatura', 'Decisões e acórdãos assinados'], ['publicacao', 'Publicações'], ['saiu', 'Saíram do gabinete']],
    atualizacoes: [['djen', 'DJEN · publicações'], ['datajud', 'DataJud · movimentos']],
    ntri: [['porTarefa', 'Por tarefa'], ['urgentes', 'Com urgência'], ['lista', 'Lista completa']],
    acordaos: [['resultado', 'Julgados por resultado'], ['assinar', 'Assinar inteiro teor'], ['movimentos', 'Lançar movimentações'], ['aguardando', 'Ainda em "Aguardando a sessão"'], ['concluidos', 'Fora das tarefas de sessão'], ['retirados', 'Retirados e adiados']]
  };

  var PER = { chegadas: 1, saidas: 1, atualizacoes: 1 }, SEMPAUTA = { chegadas: 1, saidas: 1, atualizacoes: 1, ntri: 1 }, OBJ = { saidas: 1, atualizacoes: 1, ntri: 1 };
  /* 0.88.38 · saídas, atualizações e não triados: GET /api/pauta?fontes=1&objetos=1 com o período (de/ate) */
  function lerObj() {
    var P = D.periodo(S.per, S.ref || hoje()), k = S.tipo === 'ntri' ? 'ntri' : P.de + '|' + P.ate;
    if (S.obj && S.objK === k) return Promise.resolve();
    S.obj = null; status('Lendo o Monitoramento…');
    return api('/api/pauta?fontes=1&objetos=1' + (S.tipo === 'ntri' ? '&dias=1' : '&de=' + P.de + '&ate=' + P.ate)).then(function (j) { S.obj = j; S.objK = k; status(''); }, function (e) { S.obj = { erro: e.message || String(e) }; S.objK = k; status(e.message || String(e), true); });
  }
  function hoje() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); }
  function dataBr(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function hora(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function api(c) { return fetch(SITE + c, { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }).then(function (r) { if (r.status === 401) throw new Error('entre no Ex Officio pela HERO para ler as pautas'); if (!r.ok) throw new Error('o aplicativo respondeu ' + r.status); return r.json(); }); }
  function status(t, err) { var p = $('rm-status'); p.textContent = t || ''; p.className = 'rm-status' + (err ? ' err' : ''); }

  /* ---------- carga ---------- */
  function lerSessoes() {
    return api('/api/sessoes').then(function (j) {
      var m = {};
      (j.sessoes || []).concat(j.futuras || []).forEach(function (s) { if (s.date && !m[s.date]) m[s.date] = s; });
      S.sessoes = Object.keys(m).sort().reverse().map(function (k) { return m[k]; });
      if (!S.data) {
        var h = hoje(), prox = S.sessoes.slice().reverse().find(function (s) { return s.date >= h; }), ult = S.sessoes.find(function (s) { return s.date < h; });
        S.data = (S.tipo === 'acordaos' ? (ult || prox) : (prox || ult) || {}).date || '';
      }
    });
  }
  function idPje() {
    var s = S.sessoes.find(function (x) { return x.date === S.data; }) || {};
    var n = String(s.numeroPje || '').replace(/\D/g, '');
    if (n) return Promise.resolve(n);
    return chrome.storage.local.get(['hero-ronda-vinculos', 'hero-ronda-sessoes']).then(function (o) {
      var v = (o['hero-ronda-vinculos'] || {})[S.data]; if (v) return String(v);
      var vs = o['hero-ronda-sessoes'] || {}, L = Object.keys(vs).map(function (k) { return vs[k]; }).filter(function (x) { return x.data === S.data; }).sort(function (a, b) { return (b.visto || 0) - (a.visto || 0); });
      return L.length ? String(L[0].id) : '';
    });
  }
  function lerPauta() {
    S.itens = null; S.tarefa = S.painel = S.acordaos = null; desenhar();
    if (!S.data) return Promise.resolve();
    return Promise.all([api('/api/pauta?data=' + encodeURIComponent(S.data)), idPje()]).then(function (v) {
      var j = v[0] || {}; S.itens = (j.itens && j.itens.length ? j.itens : j.previa) || []; S.lidoApp = new Date().toISOString(); S.idPje = v[1] || '';
      var ch = ['hero-ronda-tarefa:' + S.data, 'hero-acordaos:' + S.data].concat(S.idPje ? ['hero-ronda:' + S.idPje] : []);
      return chrome.storage.local.get(ch).then(function (o) {
        S.tarefa = o['hero-ronda-tarefa:' + S.data] || null; S.acordaos = o['hero-acordaos:' + S.data] || null; S.painel = S.idPje ? o['hero-ronda:' + S.idPje] || null : null;
      });
    }).then(function () { status(''); desenhar(); }, function (e) { status(e.message || String(e), true); desenhar(); });
  }

  /* 0.86.13 · chegadas: registro do site (90 dias) e o da extensão neste Chrome; o período só filtra */
  function lerChegadas() {
    if (S.cheg) return Promise.resolve();
    return Promise.all([
      api('/api/pauta?chegadas=1').then(function (j) { return j.registros || []; }, function () { return []; }),
      chrome.storage.local.get('muta-chegadas').then(function (o) { return o['muta-chegadas'] || []; }, function () { return []; })
    ]).then(function (v) { S.cheg = v[0].concat(v[1]); });
  }
  function mudarTipo(t) { S.tipo = t; if (OBJ[t]) { if (!S.ref) S.ref = hoje(); lerObj().then(desenhar); desenhar(); return; } if (t !== 'chegadas' && S.itens == null && S.sessoes.length) { lerPauta(); return; } if (t === 'chegadas') { if (!S.ref) S.ref = hoje(); status('Lendo as chegadas…'); lerChegadas().then(function () { status(''); desenhar(); }); } desenhar(); }

  /* ---------- conferência no PJe (só leitura; feita pelo service worker, como a ronda) ---------- */
  function cnjs() {
    var L = (S.itens || []).map(function (i) { return i.cnj; });
    if (S.painel && S.painel.ok) [].concat(S.painel.liberados || [], S.painel.pendentes || [], S.painel.semVoto || []).forEach(function (d) { L.push(d.numero); });
    var vistos = {}; return L.filter(function (n) { var k = D.dig(n); if (!k || vistos[k]) return false; vistos[k] = 1; return true; });
  }
  function pedir(rotulo, msg, depois) {
    if (S.ocupado) return;
    S.ocupado = rotulo; status(rotulo + '… (pode levar alguns minutos)'); pintarOpcoes();
    var limite = new Promise(function (r) { setTimeout(function () { r({ ok: false, erro: 'passou de 8 minutos sem resposta; tente de novo' }); }, 480000); });
    Promise.race([chrome.runtime.sendMessage(msg), limite]).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erro) || 'sem resposta da extensão');
      depois(r); status(rotulo + ': concluído.');
    }).catch(function (e) { status(rotulo + ' não concluída: ' + (e.message || e), true); })
      .then(function () { S.ocupado = ''; desenhar(); });
  }
  function conferirTarefa() { pedir('Conferindo na tarefa', { tipo: 'hero-ronda-tarefa', data: S.data, cnjs: cnjs() }, function (r) { S.tarefa = r; }); }
  function lerPainel() {
    if (!S.idPje) { status('Esta pauta ainda não está ligada à sessão do PJe: ligue-a no Monitoramento › Pautas.', true); return; }
    pedir('Lendo o Painel do magistrado', { tipo: 'hero-ronda', idSessao: S.idPje }, function (r) { S.painel = r; });
  }
  function localizar() { pedir('Localizando os acórdãos nas tarefas', { tipo: 'hero-acordaos', data: S.data, cnjs: cnjs() }, function (r) { S.acordaos = r; }); }

  /* ---------- opções ---------- */
  function pintarOpcoes() {
    var ch = !!SEMPAUTA[S.tipo];
    $('rm-f-pauta').hidden = ch; $('rm-pje').hidden = ch; $('rm-per').hidden = !PER[S.tipo];
    if (PER[S.tipo]) { Array.prototype.forEach.call(document.querySelectorAll('[data-per]'), function (b) { b.classList.toggle('on', b.dataset.per === S.per); }); $('rm-ref').value = S.ref || hoje(); }
    var sel = $('rm-pauta'), h = hoje();
    sel.innerHTML = S.sessoes.length ? S.sessoes.map(function (s) {
      return '<option value="' + esc(s.date) + '"' + (s.date === S.data ? ' selected' : '') + '>' + esc(dataBr(s.date)) + (s.date === h ? ' · hoje' : s.date > h ? ' · próxima' : ' · realizada') + (s.processos ? ' · ' + s.processos + ' proc.' : '') + '</option>';
    }).join('') : '<option>' + (S.data ? esc(dataBr(S.data)) : 'Sem pautas no aplicativo') + '</option>';
    Array.prototype.forEach.call(document.querySelectorAll('input[name=tipo]'), function (r) { r.checked = r.value === S.tipo; });
    $('rm-caps').innerHTML = CAPS[S.tipo].map(function (c) { return '<label><input type="checkbox" data-cap="' + c[0] + '"' + (cap(c[0]) ? ' checked' : '') + '>' + esc(c[1]) + '</label>'; }).join('');
    var F = [], ok = function (x) { return x && x.ok; };
    if (S.tipo !== 'acordaos') {
      F.push('<span>Tarefa: ' + (ok(S.tarefa) ? '<b class="ok">conferida</b> ' + esc(hora(S.tarefa.lidoEm)) : '<b class="no">não conferida</b>') + '</span>');
      F.push('<span>Painel: ' + (ok(S.painel) ? '<b class="ok">lido</b> ' + esc(hora(S.painel.lidoEm)) : S.idPje ? '<b class="no">não lido</b>' : '<b class="no">sessão do PJe não ligada</b>') + '</span>');
    } else F.push('<span>Tarefas de sessão: ' + (ok(S.acordaos) ? '<b class="ok">lidas</b> ' + esc(hora(S.acordaos.lidoEm)) : '<b class="no">não lidas</b>') + '</span>');
    F.push('<span>Pauta do app: ' + (S.itens ? '<b>' + S.itens.length + '</b> processos' : 'lendo…') + '</span>');
    $('rm-fontes').innerHTML = F.join('');
    var dis = S.ocupado ? ' disabled' : '';
    $('rm-bts').innerHTML = S.tipo === 'acordaos'
      ? '<button type="button" class="rm-btn" data-rm="localizar"' + dis + '>Localizar nas tarefas de sessão</button>'
      : '<button type="button" class="rm-btn" data-rm="painel"' + dis + '>Ler o Painel do magistrado</button><button type="button" class="rm-btn" data-rm="tarefa"' + dis + '>Conferir a liberação na tarefa, um a um</button>';
  }

  /* ---------- documento ---------- */
  var CK_OFF = '<svg class="ck" viewBox="0 0 12 12"><rect x=".6" y=".6" width="10.8" height="10.8" rx="1.8"/></svg>';
  var CK_ON = '<svg class="ck on" viewBox="0 0 12 12"><rect x=".6" y=".6" width="10.8" height="10.8" rx="1.8"/><path d="M3.1 6.2l2 2 3.9-4.3"/></svg>';
  function tabela(L, ck, extra) {
    if (!L.length) return '<p class="vz">Nenhum processo.</p>';
    var hd = (ck ? '<th class="c"></th>' : '') + '<th>Item</th><th>Processo</th><th>Classe</th><th>Assunto</th><th>Servidor</th><th>Revisor</th>' + (extra ? '<th>' + esc(extra[0]) + '</th>' : '');
    return '<table><thead><tr>' + hd + '</tr></thead><tbody>' + L.map(function (l) {
      return '<tr>' + (ck ? '<td class="c">' + (ck === 'on' ? CK_ON : CK_OFF) + '</td>' : '') + '<td class="it">' + esc(l.item) + '</td><td>' + esc(l.cnj) + (l.foraDoApp ? '<span class="tg">fora do app</span>' : '') + '</td><td>' + esc(l.classe) + '</td><td class="as">' + esc(l.assunto) + '</td><td>' + esc(l.servidor) + '</td><td>' + esc(l.revisor) + '</td>' + (extra ? '<td>' + esc(extra[1](l)) + '</td>' : '') + '</tr>';
    }).join('') + '</tbody></table>';
  }
  function sec(n, t, q, corpo) { return '<section class="sec"><h2><span class="n">' + String(n).padStart(2, '0') + '</span>' + esc(t) + (q != null ? '<span class="q">' + esc(q) + '</span>' : '') + '</h2>' + corpo + '</section>'; }
  function cards(C) { return C.length ? '<div class="cards">' + C.map(function (c) { return '<div><b>' + c[1] + '</b><span>' + esc(c[0]) + '</span></div>'; }).join('') + '</div>' : '<p class="vz">Nenhum.</p>'; }
  function grupos(G, feito, pend) {
    var mx = Math.max.apply(null, G.map(function (g) { return g.total; }).concat([1]));
    return '<table><thead><tr><th>Nome</th><th class="r">Total</th><th class="r">' + esc(feito) + '</th><th class="r">' + esc(pend) + '</th><th>Andamento</th></tr></thead><tbody>' + G.map(function (g) {
      return '<tr><td>' + esc(g.nome) + '</td><td class="r">' + g.total + '</td><td class="r">' + g.feitos + '</td><td class="r"><b>' + g.pendentes + '</b></td><td><span class="bk" style="width:' + (22 + 40 * g.total / mx).toFixed(1) + 'mm"><i style="width:' + (g.total ? 100 * g.feitos / g.total : 0).toFixed(1) + '%"></i></span></td></tr>';
    }).join('') + '</tbody></table>';
  }
  function barras(C, total) {
    return '<table><thead><tr><th>Resultado</th><th class="r">Qtde</th><th>%</th></tr></thead><tbody>' + C.map(function (c) {
      return '<tr><td>' + esc(c[0]) + '</td><td class="r"><b>' + c[1] + '</b></td><td><span class="bk" style="width:60mm"><i style="width:' + (total ? 100 * c[1] / total : 0).toFixed(1) + '%"></i></span></td></tr>';
    }).join('') + '</tbody></table>';
  }
  function caixa(rot, tit, ok, corpo, sub) { var b = (ARTE.band || '').replace('<svg ', '<svg aria-hidden="true" '); return '<div class="hd' + (sub ? ' sub' : '') + '">' + b + '<small>' + esc(rot) + '</small><b>' + esc(tit) + '</b>' + (ok ? '<span class="ok">' + esc(ok) + '</span>' : '') + '</div>' + corpo; }
  /* 0.83.13 · topo compacto (relatório Votos e minutas): título numa linha e uma faixa de números por assunto */
  function heroCompacto(titulo, faixas) {
    var s = S.sessoes.find(function (x) { return x.date === S.data; }) || {};
    return '<header class="hero compacto"><div class="g">' + (ARTE.cover || '') + '</div><div class="top"><div><div class="kick">Pauta de julgamento · Turma Regional de MS</div><h1>' + titulo + '</h1>' +
      '<div class="sub">Sessão de ' + esc(dataBr(S.data)) + (s.hora ? ', ' + esc(s.hora) : '') + (S.idPje ? ' · ID ' + esc(S.idPje) : '') + ' · Gab. do Des. Fed. Carlos Muta · gerado em ' + esc(hora(new Date().toISOString())) + '</div></div>' +
      '<div class="logo">' + (ARTE.logo || '') + '</div></div>' + faixas.map(function (f) {
        return '<div class="faixa"><span class="rot">' + esc(f[0]) + '</span>' + f[1].map(function (k) { return '<span class="k"><b' + (k[2] ? ' class="' + k[2] + '"' : '') + '>' + esc(k[0]) + '</b>' + esc(k[1]) + '</span>'; }).join('') +
          (f[2] != null ? '<span class="mini"><i style="width:' + f[2] + '%"></i></span><span class="pc">' + f[2] + '%</span>' : '') + '</div>';
      }).join('') + '</header>';
  }
  function hero(titulo, kpis, barra, meta) {
    var s = S.sessoes.find(function (x) { return x.date === S.data; }) || {};
    return '<header class="hero"><div class="g">' + (ARTE.cover || '') + '</div><div class="top"><div><div class="kick">' + (meta ? esc(meta.kick) : 'Pauta de julgamento · Turma Regional de MS') + '</div><h1>' + titulo + '</h1><div class="rule"></div>' +
      '<div class="sub">' + (meta ? meta.sub : 'Sessão de ' + esc(dataBr(S.data)) + (s.hora ? ', ' + esc(s.hora) : '') + (S.idPje ? ' · ID ' + esc(S.idPje) : '') + '<br>Gabinete do Des. Fed. Carlos Muta · gerado em ' + esc(hora(new Date().toISOString()))) + '</div></div>' +
      '<div class="logo">' + (ARTE.logo || '') + '</div></div><div class="kpis">' + kpis.map(function (k) { return '<div><b' + (k[3] ? ' class="' + k[3] + '"' : '') + '>' + esc(k[0]) + '</b><small>' + esc(k[1]) + '</small><i>' + esc(k[2] || '') + '</i></div>'; }).join('') + '</div>' + (barra || '') + '</header>';
  }
  function barraDupla(a, b, ra, rb) {
    var t = a + b, w = t ? 100 * a / t : 0;
    return '<div class="bar"><span style="width:' + w.toFixed(2) + '%;background:#8fe0b9"></span><span style="width:' + (100 - w).toFixed(2) + '%;background:#f4b183"></span></div><div class="barl"><span><b>' + Math.round(w) + '%</b> ' + esc(ra) + '</span><span><b>' + b + '</b> ' + esc(rb) + '</span></div>';
  }
  var DESLIGADOS = { acordaosconcluidos: 1 }; /* lista longa: começa fora do relatório */
  function cap(k) { var v = S.caps[S.tipo + k]; return v === undefined ? !DESLIGADOS[S.tipo + k] : v; }
  /* 0.83.15: a nota metodológica fica só no painel do gerador (#rm-nota), fora do relatório impresso */
  var NOTA = '';
  function nota(t) { NOTA = t + ' Não é relatório oficial do PJe.'; return ''; }
  function fonteTxt(F) {
    return 'Liberação: ' + (F.tarefa ? 'caixa "Liberar voto" conferida processo a processo nas tarefas "[Sessão] Aguardando a sessão" e "[Sessão - ED] Aguardando a sessão" em ' + hora(F.tarefa) : 'tarefa não conferida') + (F.painel ? '; Painel do magistrado lido em ' + hora(F.painel) : '') +
      ' (' + F.n.tarefa + ' pela tarefa, ' + F.n.painel + ' pelo painel, ' + F.n.app + ' pela pauta do app). Servidor e revisor: pauta do Ex Officio.';
  }

  function docVotos() {
    var R = D.situacaoVotos({ itens: S.itens, tarefa: S.tarefa, painel: S.painel, lidoApp: S.lidoApp }), n = 0, h = '';
    var k = [[R.emPauta, 'Ainda em pauta', 'sem adiados e retirados'], [R.liberados, 'Liberados', R.pct + '% da pauta', 'lib'], [R.naoLiberados.length, 'Não liberados', R.semVoto.length ? R.semVoto.length + ' sem voto no painel' : 'com voto lançado', 'nl'],
      ['−' + R.retirados.length, 'Saíram da pauta', 'retirados ou adiados'], [R.mesa.length, 'Em mesa', (R.anterior.length ? '+' + R.anterior.length + ' de sessão anterior · ' : '') + 'inclusos']];
    h += hero('<b>Situação</b> dos votos', k, barraDupla(R.liberados, R.naoLiberados.length, 'liberado', 'faltam liberar'));
    if (cap('revisor')) h += sec(++n, 'Não liberados por revisor', R.naoLiberados.length + ' processos', cards(R.porRevisor));
    if (cap('naoLib')) h += sec(++n, 'Voto lançado, não liberado', R.naoLiberados.length + ' processos', tabela(R.naoLiberados, 'off', R.parciais.length ? ['Liberação', function (l) { return l.parcial ? 'parcial' : ''; }] : null));
    if (cap('retirados')) h += sec(++n, 'Retirados de pauta', R.retirados.length + ' processos', tabela(R.retirados));
    if (cap('mesa') && (R.mesa.length || R.anterior.length)) {
      var on = function (L) { return L.filter(function (l) { return l.liberado; }).length === L.length ? 'feitos e liberados' : L.filter(function (l) { return l.liberado; }).length + ' de ' + L.length + ' liberados'; };
      h += '<section class="sec box">' + caixa(String(++n).padStart(2, '0') + ' · Em mesa', R.mesa.length + ' apresentados em mesa', on(R.mesa), tabelaMarcada(R.mesa)) +
        (R.anterior.length ? caixa('Também na aba Mesa', R.anterior.length + ' vindos de sessão anterior', on(R.anterior), tabelaMarcada(R.anterior), true) : '') + '</section>';
    }
    return h + nota(fonteTxt(R.fontes) + ' Em pauta = processos do gabinete na sessão menos os retirados (o Resumo de pauta conta o retirado também como "Proclamado").' +
      (R.foraTarefa.length ? ' Fora das tarefas de sessão: ' + R.foraTarefa.map(function (l) { return l.item; }).join(', ') + '.' : ''));
  }
  function tabelaMarcada(L) {
    if (!L.length) return '<p class="vz">Nenhum processo.</p>';
    return '<table><thead><tr><th class="c"></th><th>Item</th><th>Processo</th><th>Classe</th><th>Assunto</th><th>Servidor</th><th>Revisor</th></tr></thead><tbody>' + L.map(function (l) {
      return '<tr><td class="c">' + (l.liberado ? CK_ON : CK_OFF) + '</td><td class="it">' + esc(l.item) + '</td><td>' + esc(l.cnj) + (l.foraDoApp ? '<span class="tg">fora do app</span>' : '') + '</td><td>' + esc(l.classe) + '</td><td class="as">' + esc(l.assunto) + '</td><td>' + esc(l.servidor) + '</td><td>' + esc(l.revisor) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  function docMinutas() {
    var R = D.minutas({ itens: S.itens, tarefa: S.tarefa, painel: S.painel, lidoApp: S.lidoApp }), n = 0, h = '';
    var k = [[R.total, 'Em pauta', 'sem retirados'], [R.minutados, 'Minutados', R.semMinuta.length + ' sem minuta'], [R.corrigidos, 'Corrigidos', R.semCorrecao.length + ' sem correção'],
      [R.liberados, 'Liberados', R.semLiberacao.length + ' corrigidos sem liberar', 'lib'], [R.total - R.liberados, 'Não liberados', 'em qualquer etapa', 'nl']];
    h += hero('<b>Minutas</b> da pauta', k, barraDupla(R.liberados, R.total - R.liberados, 'liberado', 'faltam liberar'));
    if (cap('servidor')) h += sec(++n, 'Por servidor', 'minuta', grupos(R.porServidor, 'Minutados', 'Sem minuta'));
    if (cap('revisor')) h += sec(++n, 'Por revisor', 'correção', grupos(R.porRevisor, 'Corrigidos', 'Sem correção'));
    var dt = function (c) { return function (l) { return l[c] ? dataBr(l[c]) : ''; }; };
    if (cap('semMinuta')) h += sec(++n, 'Sem minuta', R.semMinuta.length + ' processos', tabela(R.semMinuta, 'off'));
    if (cap('semCorrecao')) h += sec(++n, 'Minutados sem correção', R.semCorrecao.length + ' processos', tabela(R.semCorrecao, 'off', ['Minutado em', dt('dataMinuta')]));
    if (cap('semLiberacao')) h += sec(++n, 'Corrigidos sem liberação', R.semLiberacao.length + ' processos', tabela(R.semLiberacao, 'off', ['Corrigido em', dt('dataCorrecao')]));
    return h + nota('Minuta e correção: datas registradas no Controle de pauta do Ex Officio (o processo liberado conta como minutado e corrigido). ' + fonteTxt(R.fontes));
  }
  function docCombinado() {
    var o = { itens: S.itens, tarefa: S.tarefa, painel: S.painel, lidoApp: S.lidoApp }, V = D.situacaoVotos(o), M = D.minutas(o), n = 0, h = '';
    h += heroCompacto('<b>Votos</b> e minutas', [
      ['Votos', [[V.emPauta, 'em pauta'], [V.liberados, 'liberados', 'lib'], [V.naoLiberados.length, 'não liberados', 'nl'], ['−' + V.retirados.length, 'saíram'], [V.mesa.length + (V.anterior.length ? '+' + V.anterior.length : ''), 'em mesa']], V.pct],
      ['Minutas', [[M.minutados, 'minutados'], [M.corrigidos, 'corrigidos'], [M.semMinuta.length, 'sem minuta', M.semMinuta.length ? 'nl' : ''], [M.semCorrecao.length, 'sem correção', M.semCorrecao.length ? 'nl' : ''], [M.semLiberacao.length, 'corrigidos sem liberar']], M.total ? Math.round(100 * M.corrigidos / M.total) : 0]
    ]);
    if (cap('equipe')) {
      var mini = function (G, feito, pend) {
        return '<table class="eq"><thead><tr><th>' + esc(feito[0]) + '</th><th class="r">Total</th><th class="r">' + esc(feito[1]) + '</th><th class="r">' + esc(pend) + '</th><th>Andamento</th></tr></thead><tbody>' + G.map(function (g) {
          return '<tr><td>' + esc(g.nome) + '</td><td class="r">' + g.total + '</td><td class="r">' + g.feitos + '</td><td class="r"><b>' + (g.pendentes || '–') + '</b></td><td><span class="bk"><i style="width:' + (g.total ? 100 * g.feitos / g.total : 0).toFixed(1) + '%"></i></span></td></tr>';
        }).join('') + '</tbody></table>';
      };
      h += sec(++n, 'Pendências por servidor e por revisor', V.naoLiberados.length + ' não liberados',
        '<div class="duo"><div>' + mini(M.porServidor, ['Servidor', 'Minutados'], 'Sem minuta') + '</div><div>' + mini(M.porRevisor, ['Revisor', 'Corrigidos'], 'Sem correção') + '</div></div>');
    }
    var etapa = function (l) { return l.dataCorrecao ? 'corrigido ' + dataBr(l.dataCorrecao).slice(0, 5) : l.dataMinuta ? 'minutado ' + dataBr(l.dataMinuta).slice(0, 5) : 'sem minuta'; };
    if (cap('naoLib')) h += sec(++n, 'Voto lançado, não liberado', V.naoLiberados.length + ' processos', tabela(V.naoLiberados, 'off', ['Etapa da minuta', etapa]));
    if (cap('retirados')) h += sec(++n, 'Retirados de pauta', V.retirados.length + ' processos', tabela(V.retirados));
    if (cap('mesa') && (V.mesa.length || V.anterior.length)) {
      var on = function (L) { var k = L.filter(function (l) { return l.liberado; }).length; return k === L.length ? 'feitos e liberados' : k + ' de ' + L.length + ' liberados'; };
      h += '<section class="sec box">' + caixa(String(++n).padStart(2, '0') + ' · Em mesa', V.mesa.length + ' apresentados em mesa', on(V.mesa), tabelaMarcada(V.mesa)) +
        (V.anterior.length ? caixa('Também na aba Mesa', V.anterior.length + ' vindos de sessão anterior', on(V.anterior), tabelaMarcada(V.anterior), true) : '') + '</section>';
    }
    return h + nota('Minuta e correção: datas do Controle de pauta do Ex Officio (o liberado conta como minutado e corrigido). ' + fonteTxt(V.fontes) +
      ' Em pauta = processos do gabinete na sessão menos os retirados (o Resumo de pauta conta o retirado também como "Proclamado").');
  }
  function docAcordaos() {
    var R = D.acordaos({ itens: S.itens, acordaos: S.acordaos, lidoApp: S.lidoApp }), n = 0, h = '';
    var jul = R.total - R.retirados.length;
    var k = [[jul, 'Julgados', 'sem retirados e adiados'], [R.concluidos.length, 'Fora das tarefas', 'de sessão · concluídos', 'lib'], [R.assinar.length, 'Assinar inteiro teor', 'acórdão por assinar', 'nl'],
      [R.movimentos.length, 'Lançar movimentações', 'movimentos do julgamento'], [R.aguardando.length, 'Aguardando a sessão', 'ainda na tarefa da pauta']];
    h += hero('<b>Acórdãos</b> da sessão', k, R.lido ? barraDupla(R.concluidos.length, jul - R.concluidos.length, 'fora das tarefas de sessão', 'ainda no gabinete') : '');
    if (!R.lido) h += '<p class="vz">As tarefas de sessão ainda não foram lidas: use "Localizar nas tarefas de sessão".</p>';
    if (cap('resultado')) h += sec(++n, 'Julgados por resultado', jul + ' processos', barras(R.porResultado, jul));
    var res = ['Resultado', function (l) { return l.resultado || ''; }];
    if (cap('assinar')) h += sec(++n, 'Assinar inteiro teor', R.assinar.length + ' processos', tabela(R.assinar, 'off', res));
    if (cap('movimentos')) h += sec(++n, 'Lançar movimentações', R.movimentos.length + ' processos', tabela(R.movimentos, 'off', res));
    if (cap('aguardando')) h += sec(++n, 'Ainda em "Aguardando a sessão"', R.aguardando.length + ' processos', tabela(R.aguardando, 'off', res));
    if (cap('concluidos')) h += sec(++n, 'Fora das tarefas de sessão', R.concluidos.length + ' processos', tabela(R.concluidos, 'on', res));
    if (cap('retirados')) h += sec(++n, 'Retirados e adiados', R.retirados.length + ' processos', tabela(R.retirados));
    if (R.outra.length) h += sec(++n, 'Em outra tarefa de sessão', R.outra.length + ' processos', tabela(R.outra, null, ['Tarefa', function (l) { return l.tarefaPje; }]));
    return h + nota('Etapa: tarefa do PJe em que cada processo da pauta do app está, pela lista das tarefas de sessão' + (R.lidoEm ? ' lida em ' + hora(R.lidoEm) : '') +
      '. "Fora das tarefas de sessão" = saiu delas (acórdão assinado ou movimentado). Resultado: Controle de pauta do Ex Officio.');
  }

  function rotPer() {
    var P = D.periodo(S.per, S.ref);
    if (S.per === 'dia') return dataBr(P.de);
    if (S.per === 'mes') { var m = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']; return m[+P.de.slice(5, 7) - 1] + ' de ' + P.de.slice(0, 4); }
    return dataBr(P.de) + ' a ' + dataBr(P.ate);
  }
  function docChegadas() {
    var R = D.chegadas({ registros: S.cheg || [], per: S.per, ref: S.ref }), n = 0, h = '', uteis = R.porDia.filter(function (d) { var w = new Date(d[0] + 'T12:00:00Z').getUTCDay(); return w && w < 6; }).length || 1;
    var k = [[R.total, 'Chegaram', S.per === 'dia' ? 'no dia' : 'no período'], [R.urgentes.length, 'Com urgência', 'ou prioridade', R.urgentes.length ? 'nl' : ''], [R.porTarefa.length, 'Tarefas', 'de chegada'],
      [S.per === 'dia' ? (R.porDia[0] ? R.porDia[0][1] : 0) : (R.total / uteis).toFixed(1).replace('.', ','), S.per === 'dia' ? 'No dia' : 'Por dia útil', 'média'], [R.demais.length, 'Demais', 'sem urgência']];
    h += hero('<b>Chegadas</b> ao gabinete', k, '', { kick: 'Chegadas ao gabinete · Turma Regional de MS', sub: 'Período: ' + esc(rotPer()) + '<br>Gabinete do Des. Fed. Carlos Muta · gerado em ' + esc(hora(new Date().toISOString())) });
    var mx = Math.max.apply(null, R.porDia.map(function (d) { return d[1]; }).concat([1]));
    if (cap('porDia') && S.per !== 'dia') h += sec(++n, 'Chegadas por dia', R.total + ' processos', '<div class="dias">' + R.porDia.map(function (d) {
      var w = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d[0] + 'T12:00:00Z').getUTCDay()];
      return '<div title="' + esc(dataBr(d[0])) + ': ' + d[1] + (d[2] ? ', ' + d[2] + ' com urgência' : '') + '"><b>' + (d[1] || '') + '</b><i style="height:' + (100 * d[1] / mx).toFixed(1) + '%"><u style="height:' + (d[1] ? 100 * d[2] / d[1] : 0).toFixed(1) + '%"></u></i><span>' + (S.per === 'mes' ? d[0].slice(8) : w + ' ' + d[0].slice(8, 10)) + '</span></div>';
    }).join('') + '</div>');
    var tab = function (L) {
      if (!L.length) return '<p class="vz">Nenhum processo.</p>';
      return '<table class="ch"><thead><tr><th>' + (S.per === 'dia' ? 'Hora' : 'Chegada') + '</th><th>Processo</th><th>Urgência / prioridade</th><th>Tarefa</th><th>Cartão no PJe</th></tr></thead><tbody>' + L.map(function (x) {
        return '<tr><td class="it">' + esc(S.per === 'dia' ? hora(x.em).slice(-5) : dataBr(x.dia).slice(0, 5)) + '</td><td>' + esc(x.cnj) + '</td><td>' + esc((x.motivos || []).join(', ')) + '</td><td>' + esc(x.tarefa) + '</td><td class="t">' + esc(String(x.texto || '').slice(0, 160)) + '</td></tr>';
      }).join('') + '</tbody></table>';
    };
    if (cap('urgentes')) h += sec(++n, 'Com urgência ou prioridade', R.urgentes.length + ' processos', tab(R.urgentes));
    if (cap('porTarefa')) h += sec(++n, 'Por tarefa de chegada', R.porTarefa.length + ' tarefas', barras(R.porTarefa, R.total).replace('<th>Resultado</th>', '<th>Tarefa</th>'));
    if (cap('demais')) h += sec(++n, 'Demais chegadas', R.demais.length + ' processos', tab(R.demais));
    return h + nota('Chegadas registradas pela HERO18810 na lista de tarefas do PJe (registro do site, guardado por 90 dias, e o deste Chrome). Só entra o que apareceu na lista com a extensão ligada. Urgência: pelo texto do cartão (liminar, tutela, efeito suspensivo, saúde, prioridade) e pelo que a ficha já tiver; confira no processo.');
  }

  /* ---------- 0.88.38 · Saídas do gabinete, Atualizações (DataJud e DJEN) e Não triados ---------- */
  var SAI = { liberacao: 'Voto liberado', assinatura: 'Decisão assinada', acordao: 'Acórdão assinado', publicacao: 'Publicação', saiu: 'Saiu do gabinete' };
  function tabObj(L, cols) {
    if (!L.length) return '<p class="vz">Nenhum processo.</p>';
    return '<table class="ch ob"><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' + L.map(function (x) {
      return '<tr>' + cols.map(function (c, i) { return '<td' + (i ? '' : ' class="it"') + '>' + esc(c[1](x) || '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  function meta(kick) { return { kick: kick + ' · Turma Regional de MS', sub: 'Período: ' + esc(rotPer()) + '<br>Gabinete do Des. Fed. Carlos Muta · gerado em ' + esc(hora(new Date().toISOString())) }; }
  function docSaidas() {
    var Sd = S.obj.saidas || { cont: {}, itens: [] }, C = Sd.cont || {}, I = Sd.itens || [], n = 0, h = '', tot = Object.keys(C).reduce(function (a, k) { return a + C[k]; }, 0);
    var k = [[tot, 'Saídas', S.per === 'dia' ? 'no dia' : 'no período'], [C.liberacao || 0, 'Votos liberados', 'para a sessão', 'lib'], [(C.assinatura || 0) + (C.acordao || 0), 'Assinados', 'decisões e acórdãos'], [C.publicacao || 0, 'Publicações', 'monocráticas e acórdãos'], [C.saiu || 0, 'Saíram', 'do gabinete', 'nl']];
    h += hero('<b>Saídas</b> do gabinete', k, '', meta('Saídas do gabinete'));
    if (cap('porDia') && S.per !== 'dia') { var P = D.periodo(S.per, S.ref), dias = [], t = Date.parse(P.de + 'T12:00:00Z'), fim = Date.parse(P.ate + 'T12:00:00Z');
      for (; t <= fim; t += 864e5) { var d = new Date(t).toISOString().slice(0, 10); dias.push([d, I.filter(function (x) { return x.data === d; }).length, I.filter(function (x) { return x.data === d && x.tipo === 'liberacao'; }).length]); }
      var mx = Math.max.apply(null, dias.map(function (d) { return d[1]; }).concat([1]));
      h += sec(++n, 'Saídas por dia', tot + ' processos', '<div class="dias">' + dias.map(function (d) { var w = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d[0] + 'T12:00:00Z').getUTCDay()];
        return '<div title="' + esc(dataBr(d[0])) + ': ' + d[1] + (d[2] ? ', ' + d[2] + ' votos liberados' : '') + '"><b>' + (d[1] || '') + '</b><i style="height:' + (100 * d[1] / mx).toFixed(1) + '%"></i><span>' + (S.per === 'mes' ? d[0].slice(8) : w + ' ' + d[0].slice(8, 10)) + '</span></div>'; }).join('') + '</div>'); }
    var cols = [['Data', function (x) { return dataBr(x.data).slice(0, 5); }], ['Processo', function (x) { return x.cnj; }], ['Destino', function (x) { return x.destino; }], ['Classe', function (x) { return x.classe; }], ['Assunto', function (x) { return x.assunto; }]];
    [['liberacao', 'Votos liberados', ['liberacao']], ['assinatura', 'Decisões e acórdãos assinados', ['assinatura', 'acordao']], ['publicacao', 'Publicações', ['publicacao']], ['saiu', 'Saíram do gabinete', ['saiu']]].forEach(function (g) {
      if (!cap(g[0])) return; var L = I.filter(function (x) { return g[2].indexOf(x.tipo) >= 0; });
      h += sec(++n, g[1], L.length + ' processos' + (L.length < g[2].reduce(function (a, t) { return a + (C[t] || 0); }, 0) ? ' (lista parcial)' : ''), tabObj(L, g[0] === 'assinatura' ? cols.concat([['Ato', function (x) { return SAI[x.tipo]; }]]) : cols)); });
    return h + nota('Saídas pela ficha do processo (Controle de pauta e Monocráticas do Ex Officio): liberação do voto (Data da Liberação), assinatura (Data da Assinatura; acórdão: Acórdão - Assinado), publicação (Mono - Data da publicação; Acórdão - Data da publicação) e quem saiu do gabinete (arquivo da fonte, data de saída). Listas cortadas em 600 processos.');
  }
  function docAtualizacoes() {
    var A = S.obj.atualizacoes || { djen: { n: 0, itens: [] }, datajud: { n: 0, itens: [] } }, n = 0, h = '';
    var k = [[A.djen.n + A.datajud.n, 'Atualizações', S.per === 'dia' ? 'no dia' : 'no período'], [A.djen.n, 'DJEN', 'publicações'], [A.datajud.n, 'DataJud', 'movimentos']];
    h += hero('<b>Atualizações</b> · DataJud e DJEN', k, '', meta('Atualizações do acervo'));
    var base = [['Data', function (x) { return dataBr(x.data).slice(0, 5); }], ['Processo', function (x) { return x.cnj; }]];
    if (cap('djen')) h += sec(++n, 'DJEN · publicações', A.djen.n + ' processos', tabObj(A.djen.itens || [], base.concat([['Comunicação', function (x) { return [x.com, x.doc].filter(Boolean).join(' · '); }], ['Classe', function (x) { return x.classe; }], ['Tarefa', function (x) { return x.tarefa; }]])));
    if (cap('datajud')) h += sec(++n, 'DataJud · movimentos', A.datajud.n + ' processos', tabObj(A.datajud.itens || [], base.concat([['Movimento', function (x) { return x.mov; }], ['Classe', function (x) { return x.classe; }], ['Tarefa', function (x) { return x.tarefa; }]])));
    return h + nota('Por processo da fonte do acervo: DJEN pela última disponibilização (junção diária às 6h40) e DataJud pelo último movimento (de 6 em 6 horas). Mostra a última atualização de cada processo; um processo com mais de uma publicação no período aparece uma vez.');
  }
  function docNtri() {
    var N = S.obj.naoTriados || { n: 0, urg: 0, porTarefa: {}, itens: [] }, n = 0, h = '', T = Object.keys(N.porTarefa || {}).map(function (t) { return [t, N.porTarefa[t]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var dd = function (x) { var m = /^(\d{4}-\d{2}-\d{2})/.exec(x.desde || ''); return m ? Math.max(0, Math.floor((Date.now() - Date.parse(m[1] + 'T12:00:00Z')) / 864e5)) : null; }, ds = N.itens.map(dd).filter(function (v) { return v != null; });
    var k = [[N.n, 'Não triados', 'no escopo da triagem'], [N.urg, 'Com urgência', 'ativa', N.urg ? 'nl' : ''], [T.length, 'Tarefas', 'com processos a triar'], [ds.length ? Math.round(ds.reduce(function (a, b) { return a + b; }, 0) / ds.length) : 0, 'Dias', 'na tarefa, em média']];
    h += hero('<b>Não triados</b>', k, '', { kick: 'Triagem do gabinete · Turma Regional de MS', sub: 'Situação em ' + esc(dataBr(S.obj.hoje || hoje())) + '<br>Gabinete do Des. Fed. Carlos Muta · gerado em ' + esc(hora(new Date().toISOString())) });
    var cols = [['Na tarefa', function (x) { var v = dd(x); return v == null ? '' : v + ' d'; }], ['Processo', function (x) { return x.cnj; }], ['Urgência', function (x) { return x.urgencia; }], ['Tarefa', function (x) { return x.tarefa; }], ['Classe', function (x) { return x.classe; }], ['Assunto', function (x) { return x.assunto; }], ['Responsável', function (x) { return x.responsavel; }]];
    if (cap('porTarefa')) h += sec(++n, 'Por tarefa', T.length + ' tarefas', barras(T, N.n).replace('<th>Resultado</th>', '<th>Tarefa</th>'));
    if (cap('urgentes')) h += sec(++n, 'Com urgência', N.urg + ' processos', tabObj(N.itens.filter(function (x) { return x.urg; }), cols));
    if (cap('lista')) h += sec(++n, 'Lista completa', N.n + ' processos' + (N.itens.length < N.n ? ' (os ' + N.itens.length + ' primeiros)' : ''), tabObj(N.itens, cols));
    return h + nota('Não triados: processos nas tarefas do escopo da triagem (Regras gerais › Escopo, apoio/regras/escopo-triagem.json) sem "Triado" na ficha; urgência ativa primeiro, depois os mais antigos na tarefa.');
  }

  var COR = { votos: '#0b4552', minutas: '#162f6b', combinado: '#173f3d', acordaos: '#174e7f', chegadas: '#4a3a12', saidas: '#4b2a52', atualizacoes: '#3f4a1c', ntri: '#5b2d1f' }; /* a faixa do alto das páginas, na cor do relatório */
  function desenhar() {
    pintarOpcoes();
    var band = 'data:image/svg+xml,' + encodeURIComponent(ARTE.band || '<svg xmlns="http://www.w3.org/2000/svg"/>');
    var tit = { votos: 'SITUAÇÃO DOS VOTOS', minutas: 'MINUTAS', combinado: 'VOTOS E MINUTAS', acordaos: 'ACÓRDÃOS', chegadas: 'CHEGADAS AO GABINETE', saidas: 'SAÍDAS DO GABINETE', atualizacoes: 'ATUALIZAÇÕES · DATAJUD E DJEN', ntri: 'NÃO TRIADOS' }[S.tipo], ch = !!SEMPAUTA[S.tipo];
    $('rm-page').textContent = '@page{size:A4;margin:19mm 14mm 13mm;@top-center{content:"' + (S.tipo === 'ntri' ? tit + ' · ' + dataBr(hoje()) : ch ? tit + ' · ' + rotPer().toUpperCase() : 'PAUTA DE ' + dataBr(S.data) + ' · ' + tit) + ' · GAB. A";background-color:' + COR[S.tipo] + ';background-image:url("' + band + '");background-size:100% 100%;color:#fff;font:600 6.8pt "Fira Sans","Segoe UI",Calibri,Arial,sans-serif;letter-spacing:.14em;height:9mm;vertical-align:middle}' +
      '@bottom-left{content:"Gab. A – Turma Regional de MS · HERO18810";font:7pt "Fira Sans","Segoe UI",Calibri,Arial,sans-serif;color:#8a9498}@bottom-right{content:counter(page) " / " counter(pages);font:600 7pt "Fira Sans","Segoe UI",Calibri,Arial,sans-serif;color:#5b666a}}' +
      '@page:first{margin-top:12mm;@top-center{content:none;background:none}}';
    document.title = S.tipo === 'ntri' ? 'Não triados – ' + dataBr(hoje()) : ch ? { chegadas: 'Chegadas ao gabinete', saidas: 'Saídas do gabinete', atualizacoes: 'Atualizações · DataJud e DJEN' }[S.tipo] + ' – ' + rotPer() : 'Pauta de ' + dataBr(S.data) + ' – ' + { votos: 'Situação dos votos', minutas: 'Minutas', combinado: 'Votos e minutas', acordaos: 'Acórdãos' }[S.tipo];
    var p = $('rm-papel');
    if (OBJ[S.tipo]) {
      if (!S.obj) { p.innerHTML = '<div class="doc"><p class="vz">Lendo o Monitoramento…</p></div>'; return; }
      if (S.obj.erro) { p.innerHTML = '<div class="doc"><p class="vz">' + esc(S.obj.erro) + '</p></div>'; return; }
      NOTA = ''; p.innerHTML = '<div class="doc" data-f="' + S.tipo + '">' + (S.tipo === 'saidas' ? docSaidas() : S.tipo === 'atualizacoes' ? docAtualizacoes() : docNtri()) + '</div>';
      var no = $('rm-nota'); if (no) { no.hidden = !NOTA; no.querySelector('div').innerHTML = NOTA; }
      try { history.replaceState(null, '', '?tipo=' + S.tipo + (PER[S.tipo] ? '&per=' + S.per + '&ref=' + (S.ref || hoje()) : '')); } catch (e) {}
      return;
    }
    if (ch) {
      if (!S.cheg) { p.innerHTML = '<div class="doc"><p class="vz">Lendo as chegadas…</p></div>'; return; }
      NOTA = ''; p.innerHTML = '<div class="doc" data-f="chegadas">' + docChegadas() + '</div>';
      var nc = $('rm-nota'); if (nc) { nc.hidden = !NOTA; nc.querySelector('div').innerHTML = NOTA; }
      try { history.replaceState(null, '', '?tipo=chegadas&per=' + S.per + '&ref=' + (S.ref || hoje())); } catch (e) {}
      return;
    }
    if (!S.itens) { p.innerHTML = '<div class="doc"><p class="vz">Lendo a pauta do aplicativo…</p></div>'; return; }
    if (!S.itens.length) { p.innerHTML = '<div class="doc"><p class="vz">A pauta de ' + esc(dataBr(S.data)) + ' não tem processos no aplicativo.</p></div>'; return; }
    NOTA = '';
    p.innerHTML = '<div class="doc' + (S.tipo === 'combinado' ? ' cmp' : '') + '" data-f="' + S.tipo + '">' + (S.tipo === 'minutas' ? docMinutas() : S.tipo === 'acordaos' ? docAcordaos() : S.tipo === 'combinado' ? docCombinado() : docVotos()) + '</div>';
    var n = $('rm-nota'); if (n) { n.hidden = !NOTA; n.querySelector('div').innerHTML = NOTA; }
    try { history.replaceState(null, '', '?tipo=' + S.tipo + '&data=' + S.data); } catch (e) {}
  }

  /* ---------- eventos ---------- */
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'tipo') mudarTipo(t.value);
    else if (t.id === 'rm-ref') { S.ref = t.value || hoje(); if (OBJ[S.tipo]) lerObj().then(desenhar); desenhar(); }
    else if (t.id === 'rm-pauta') { S.data = t.value; lerPauta(); }
    else if (t.dataset && t.dataset.cap) { S.caps[S.tipo + t.dataset.cap] = t.checked; desenhar(); }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rm]');
    if (b) { var a = b.dataset.rm; if (a === 'tarefa') conferirTarefa(); else if (a === 'painel') lerPainel(); else if (a === 'localizar') localizar(); return; }
    var pb = e.target.closest && e.target.closest('[data-per]'); if (pb) { S.per = pb.dataset.per; if (OBJ[S.tipo]) lerObj().then(desenhar); desenhar(); return; }
    var nv = e.target.closest && e.target.closest('[data-nav]');
    if (nv) { var P = D.periodo(S.per, S.ref || hoje()), dd = +nv.dataset.nav, base = new Date((dd > 0 ? P.ate : P.de) + 'T12:00:00Z'); base = new Date(base.getTime() + dd * 864e5); S.ref = base.toISOString().slice(0, 10); if (OBJ[S.tipo]) lerObj().then(desenhar); desenhar(); return; }
    if (e.target.id === 'rm-imprimir') window.print();
  });

  if (!D) { status('Módulo de dados não carregou.', true); return; }
  if (CAPS[S.tipo] === undefined) S.tipo = 'votos';
  status('Lendo as pautas do aplicativo…');
  /* só do gestor (o mesmo critério do botão no Monitoramento) */
  /* 0.88.38: o gestor vê todos; quem vê o Monitoramento, os do acervo (chegadas, saídas, atualizações, não triados) */
  api('/api/login').then(function (j) { if (!j || (!j.gestor && !j.monitoramento)) throw new Error('Relatórios do Monitoramento: do gestor e de quem vê o Monitoramento.');
      if (!j.gestor) { S.soAcervo = true; if (!SEMPAUTA[S.tipo]) S.tipo = 'chegadas'; Array.prototype.forEach.call(document.querySelectorAll('input[name=tipo]'), function (r) { if (!SEMPAUTA[r.value]) r.closest('label').hidden = true; }); } })
    .then(function () { return S.soAcervo ? null : lerSessoes(); }).then(function () { if (SEMPAUTA[S.tipo]) { mudarTipo(S.tipo); return; } return lerPauta(); }, function (e) { status(e.message || String(e), true); $('rm-papel').innerHTML = '<div class="doc"><p class="vz">' + esc(e.message || e) + '</p></div>'; });
})();
