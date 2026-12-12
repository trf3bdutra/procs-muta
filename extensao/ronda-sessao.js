/* HERO · ronda da sessão (leitor) — roda dentro do Painel do magistrado na sessão (colegiado-frontend.trf3.jus.br).
   Só lê. Não aciona votar, pedir vista, liberar nem qualquer controle que grave no PJe: o único clique é no item
   "Votos Pendentes de Liberação" do Resumo de pauta, que apenas filtra a lista na tela.
   - Ao abrir o painel, guarda a sessão vista (id e título) em chrome.storage.local "hero-ronda-sessoes", para a
     HERO oferecer a sessão na lista da ronda.
   - Quando o service worker pede ("hero-ronda-ler"), espera a pauta carregar, separa os processos relatados pelo
     órgão do usuário em sem voto · com voto pendente de liberação · com voto liberado e devolve o resultado. */
(function () {
  'use strict';
  if (window.__heroRonda) return; window.__heroRonda = true;
  if (!/colegiado-frontend\.trf3\.jus\.br$/.test(location.hostname)) return;

  var Q = new URLSearchParams(location.search);
  var H = new URLSearchParams(String(location.hash || '').replace(/^#\/?[^?]*\??/, ''));
  var ID_SESSAO = Q.get('idSessao') || H.get('idSessao') || Q.get('idsess_') || '', ORGAO = Q.get('idOrgaoJulgador') || H.get('idOrgaoJulgador') || '';
  var RE_CNJ = /\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;
  var LEGENDA = 'Votos Pendentes de Liberação';

  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function raizes() { return [document].concat(Array.prototype.filter.call(document.querySelectorAll('*'), function (e) { return e.shadowRoot; }).map(function (e) { return e.shadowRoot; })); }
  function todos(sel) { var r = []; raizes().forEach(function (x) { r = r.concat(Array.prototype.slice.call(x.querySelectorAll(sel))); }); return r; }
  function itens() { return todos('div.processoPauta'); }
  function visivel(e) { return !!(e && e.offsetParent !== null && getComputedStyle(e).display !== 'none'); }
  function titulo() {
    var t = (document.body && document.body.innerText || '').slice(0, 800);
    var m = t.match(/SESS[ÃA]O[^\n|]*?\d{4}[^\n|]*?(?=\s+-\s+ESTABELECENDO|\s{2,}|\n|\||$)/i);
    return m ? m[0].replace(/\s+/g, ' ').trim() : '';
  }
  function dataSessao(t) {
    var M = { janeiro: 1, fevereiro: 2, 'março': 3, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
    var m = String(t || '').toLowerCase().match(/(\d{1,2}) de ([a-zç]+) de (\d{4})/);
    if (!m || !M[m[2]]) return '';
    return m[3] + '-' + String(M[m[2]]).padStart(2, '0') + '-' + m[1].padStart(2, '0');
  }

  /* registra a sessão vista, para a lista da ronda */
  function registrarSessao() {
    var t = titulo(); if (!ID_SESSAO || !t) return false;
    try {
      chrome.storage.local.get('hero-ronda-sessoes').then(function (o) {
        var s = o['hero-ronda-sessoes'] || {};
        s[ID_SESSAO] = { id: ID_SESSAO, titulo: t, data: dataSessao(t), orgao: ORGAO, visto: Date.now() };
        var ids = Object.keys(s).sort(function (a, b) { return (s[b].visto || 0) - (s[a].visto || 0); }).slice(0, 12), n = {};
        ids.forEach(function (k) { n[k] = s[k]; });
        return chrome.storage.local.set({ 'hero-ronda-sessoes': n });
      }).catch(function () {});
    } catch (e) {}
    return true;
  }
  (function tentar(n) { if (!registrarSessao() && n < 40) setTimeout(function () { tentar(n + 1); }, 1500); })(0);

  /* espera a pauta: itens presentes e a contagem estável por 3 leituras seguidas */
  function pautaPronta(limite) {
    var fim = Date.now() + limite, ant = -1, iguais = 0;
    return (function passo() {
      var n = itens().length;
      if (n > 0 && n === ant) iguais++; else iguais = 0;
      ant = n;
      if (iguais >= 3) return Promise.resolve(n);
      if (Date.now() > fim) return Promise.reject(new Error(n ? 'a pauta não terminou de carregar' : 'a pauta não carregou (PJe deslogado ou sessão sem processos?)'));
      return esperar(1000).then(passo);
    })();
  }

  function dadosItem(el) {
    /* os rótulos "Relator", "Voto", "Assunto" são desenhados por CSS: o texto vem em linhas, na ordem
       número · classe · #ordem · relator · voto · assunto · partes */
    var tx = el.innerText || el.textContent || '';
    var L = tx.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var num = (tx.match(RE_CNJ) || [''])[0];
    var io = L.findIndex(function (x) { return /^#\d+$/.test(x); });
    var ord = io >= 0 ? L[io].slice(1) : '';
    var rel = io >= 0 ? (L[io + 1] || '') : '';
    var voto = io >= 0 ? (L[io + 2] || '') : '';
    return {
      numero: num, ordem: ord ? +ord : null, relator: rel.trim(), voto: voto.trim(),
      classe: io > 0 && !RE_CNJ.test(L[io - 1]) ? L[io - 1] : '', assunto: io >= 0 ? (L[io + 3] || '') : '',
      idProcesso: el.dataset.idProcessoTrf || '', idPauta: el.dataset.idSessaoPautaProcessoTrf || '',
      julgou: el.classList.contains('julgou'),
      adiado: el.dataset.adiado === 'true', vista: el.dataset.vista === 'true', destaque: el.dataset.destaque === 'true',
      situacao: el.dataset.situacaoJulgamento || '',
      /* 0.83.13: tipo de inclusão na sessão — PA pauta, ME apresentado em mesa, AD vindo de sessão anterior (lido na de 15/12/2026) */
      inclusao: el.dataset.tipoInclusao || ''
    };
  }

  function botaoResumo() {
    return todos('button, a, input[type=button]').find(function (b) { return norm(b.textContent || b.value) === 'resumo de pauta'; });
  }
  function linkPendentes(gab) {
    var alvo = norm(gab);
    return todos('a.resumo-item').find(function (a) { return norm(a.dataset.descricao) === norm(LEGENDA) && norm(a.dataset.categoria) === alvo; });
  }
  function numeroDoLink(a) { var m = String(a.textContent || '').match(/(\d+)\s*$/); return m ? +m[1] : null; }

  function ler() {
    var t0 = Date.now();
    return pautaPronta(120000).then(function () {
      var lista = itens();
      var meus = lista.filter(function (e) { return e.dataset.idOrgaoJulgadorRelator === ORGAO; });
      if (!meus.length) return { ok: true, vazio: true, sessao: { id: ID_SESSAO, titulo: titulo(), data: dataSessao(titulo()) }, orgao: ORGAO, total: lista.length, lidoEm: new Date().toISOString() };
      var base = meus.map(dadosItem);
      var gab = (base.find(function (d) { return d.relator; }) || {}).relator || '';
      /* 0.83.8: a contagem de votos já vai ao painel antes do filtro de liberação */
      try { chrome.runtime.sendMessage({ tipo: 'hero-ronda-prog', idSessao: ID_SESSAO, gabinete: gab, total: base.length, comVoto: base.filter(function (d) { return d.julgou; }).length, semVoto: base.filter(function (d) { return !d.julgou; }).map(function (d) { return d.numero; }) }).catch(function () {}); } catch (e) {}
      var link = linkPendentes(gab);
      var abrir = link ? Promise.resolve() : (function () { var b = botaoResumo(); if (!b) return Promise.reject(new Error('botão "Resumo de pauta" não encontrado')); b.click(); return esperar(2500); })();
      return abrir.then(function () {
        link = linkPendentes(gab);
        if (!link) throw new Error('item "' + LEGENDA + '" de ' + (gab || 'seu gabinete') + ' não encontrado no Resumo de pauta');
        var esperado = numeroDoLink(link);
        link.click();
        /* espera o filtro: visíveis do órgão = número do resumo, ou estável */
        var fim = Date.now() + 15000, ant = -1, iguais = 0;
        return (function passo() {
          var vis = meus.filter(visivel).length, outros = itens().filter(function (e) { return visivel(e) && e.dataset.idOrgaoJulgadorRelator !== ORGAO; }).length;
          if (outros === 0 && (vis === esperado || (vis === ant && ++iguais >= 3))) return Promise.resolve(esperado);
          if (vis !== ant) iguais = 0; ant = vis;
          if (Date.now() > fim) return Promise.reject(new Error('o filtro de liberação não se aplicou'));
          return esperar(700).then(passo);
        })();
      }).then(function (esperado) {
        var pend = {}, anomalias = [];
        meus.forEach(function (e, i) { if (visivel(e)) pend[i] = true; });
        var semVoto = [], pendentes = [], liberados = [];
        base.forEach(function (d, i) {
          if (pend[i]) { pendentes.push(d); if (!d.julgou) anomalias.push(d.numero + ': pendente de liberação sem marca de voto'); }
          else if (d.julgou) liberados.push(d);
          else semVoto.push(d);
        });
        if (esperado !== null && esperado !== pendentes.length) anomalias.push('o resumo indica ' + esperado + ' pendentes e a lista filtrada mostrou ' + pendentes.length);
        var porOrdem = function (a, b) { return (a.ordem || 9e9) - (b.ordem || 9e9); };
        return {
          ok: true, sessao: { id: ID_SESSAO, titulo: titulo(), data: dataSessao(titulo()) }, orgao: ORGAO, gabinete: gab,
          total: base.length, semVoto: semVoto.sort(porOrdem), pendentes: pendentes.sort(porOrdem), liberados: liberados.sort(porOrdem),
          /* 0.83.13: para o relatório — retirado/adiado nesta sessão (adiado ou situação NJ; o Resumo de pauta conta o retirado também
             como "Proclamado"), apresentados em mesa (ME) e vindos de sessão anterior (AD) */
          retirados: base.filter(function (d) { return d.adiado || d.situacao === 'NJ'; }).sort(porOrdem),
          mesa: base.filter(function (d) { return d.inclusao === 'ME'; }).sort(porOrdem),
          anterior: base.filter(function (d) { return d.inclusao === 'AD'; }).sort(porOrdem),
          anomalias: anomalias, pautaTotal: lista.length, duracaoMs: Date.now() - t0, lidoEm: new Date().toISOString()
        };
      });
    });
  }

  /* 0.83.4 · processo em tela: ao clicar (ou abrir pelo teclado) um processo da pauta no Painel do magistrado, a HERO abre o
     prontuário dele, como faz nos autos do PJe (mensagem "muta-processo" ao service worker, ctx "sessao"). Só lê o clique; não aciona nada. */
  var emTela = '';
  function informarProcesso(el) {
    var d = dadosItem(el); if (!d.numero || d.numero === emTela) return; emTela = d.numero;
    var L = String(el.innerText || el.textContent || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var i = L.findIndex(function (x) { return RE_CNJ.test(x); }), cl = i >= 0 ? (L[i + 1] || '') : '';
    try { chrome.runtime.sendMessage({ tipo: 'muta-processo', numero: d.numero, classe: '', forca: 3, via: 'sessao', ctx: 'sessao', ed: false, tarefa: '', lib: '', classeJudicial: /^#\d+$/.test(cl) ? '' : cl.slice(0, 200), assuntoCNJ: '', host: location.hostname }); } catch (e) {}
  }
  function aoEscolher(e) {
    var p = (e.composedPath ? e.composedPath() : [e.target]).find(function (n) { return n && n.classList && n.classList.contains('processoPauta'); });
    if (p) informarProcesso(p);
  }
  document.addEventListener('click', aoEscolher, true);
  document.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') aoEscolher(e); }, true);

  var emCurso = null;
  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-ronda-ler') return;
    if (msg.idSessao && ID_SESSAO && String(msg.idSessao) !== String(ID_SESSAO)) return;
    if (!emCurso) emCurso = ler().catch(function (e) { return { ok: false, erro: e.message || String(e) }; }).then(function (r) { emCurso = null; return r; });
    emCurso.then(responder);
    return true;
  });
})();
