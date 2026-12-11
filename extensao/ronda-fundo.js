/* HERO · ronda da sessão (service worker; carregado por importScripts no fundo.js).
   Pedido do painel: { tipo: 'hero-ronda', idSessao }.
   Abre o Painel do magistrado na sessão numa aba de fundo, pede a leitura ao ronda-sessao.js (no quadro do
   colegiado-frontend), fecha a aba e devolve o resultado, com a comparação com a ronda anterior da mesma sessão.
   Guarda: chrome.storage.local "hero-ronda:<id>" (última leitura) e "hero-ronda-ultima" (id da última sessão rondada).
   Só lê: nada é gravado no PJe nem enviado ao app nesta versão. */
(function () {
  'use strict';
  var URL_SESSAO = 'https://pje2g.trf3.jus.br/pje/Painel/painel_usuario/sessao.seam?idsess_=';
  var LIMITE_MS = 180000;
  var emCurso = {};

  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function nums(l) { return (l || []).map(function (d) { return d.numero; }); }
  function diferenca(ant, atual) {
    if (!ant || !ant.ok || ant.vazio) return null;
    var A = { sem: nums(ant.semVoto), pen: nums(ant.pendentes), lib: nums(ant.liberados) };
    var temVotoAntes = A.pen.concat(A.lib);
    var novosLiberados = nums(atual.liberados).filter(function (n) { return A.lib.indexOf(n) < 0; });
    var novosComVoto = nums(atual.pendentes).concat(nums(atual.liberados)).filter(function (n) { return temVotoAntes.indexOf(n) < 0 && A.sem.indexOf(n) >= 0; });
    var liberacaoDesfeita = nums(atual.pendentes).filter(function (n) { return A.lib.indexOf(n) >= 0; });
    var saiu = A.sem.concat(temVotoAntes).filter(function (n) { return nums(atual.semVoto).concat(nums(atual.pendentes), nums(atual.liberados)).indexOf(n) < 0; });
    return { desde: ant.lidoEm, novosLiberados: novosLiberados, novosComVoto: novosComVoto, liberacaoDesfeita: liberacaoDesfeita, saiuDaPauta: saiu };
  }

  /* 0.83.4: o pedido vai só ao quadro do Painel do magistrado (colegiado-frontend). Mandado à aba inteira, um quadro do PJe
     que segura a resposta deixava a ronda em "Rondando…" sem fim. Cada tentativa tem prazo próprio. */
  function quadroSessao(tabId) {
    return chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: function () { return location.hostname + ' ' + location.search; } })
      .then(function (R) { var C = (R || []).filter(function (x) { return /^colegiado-frontend\.trf3\.jus\.br /.test(String(x.result || '')); });
        var q = C.find(function (x) { return /idSess/i.test(String(x.result)); }) || C[0]; return q ? q.frameId : null; }, function () { return null; });
  }
  function comPrazo(p, ms) { return Promise.race([p, esperar(ms).then(function () { return undefined; })]); }
  function pedirLeitura(tabId, id) {
    var fim = Date.now() + LIMITE_MS;
    return (function passo() {
      return quadroSessao(tabId).then(function (fr) {
        if (fr === null) return undefined;
        return comPrazo(chrome.tabs.sendMessage(tabId, { tipo: 'hero-ronda-ler', idSessao: id }, { frameId: fr }).catch(function () { return undefined; }), 150000);
      }).then(function (r) {
        if (r && (r.ok || r.erro)) return r;
        if (Date.now() > fim) return { ok: false, erro: 'o painel da sessão não respondeu a tempo (PJe deslogado?)' };
        return esperar(2500).then(passo);
      });
    })();
  }

  function rondar(id) {
    id = String(id || '').replace(/\D/g, '');
    if (!id) return Promise.resolve({ ok: false, erro: 'informe o id da sessão' });
    if (emCurso[id]) return emCurso[id];
    var tabId = null;
    emCurso[id] = chrome.tabs.create({ url: URL_SESSAO + id, active: false }).then(function (t) {
      tabId = t.id;
      return pedirLeitura(tabId, id);
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; }).then(function (r) {
      if (tabId !== null) chrome.tabs.remove(tabId).catch(function () {});
      var chave = 'hero-ronda:' + id;
      return chrome.storage.local.get(chave).then(function (o) {
        if (r.ok) {
          r.diferenca = diferenca(o[chave], r);
          var g = {}; g[chave] = r; g['hero-ronda-ultima'] = id;
          return chrome.storage.local.set(g).then(function () { return r; });
        }
        r.anterior = o[chave] || null;
        return r;
      });
    }).then(function (r) { delete emCurso[id]; return r; }, function (e) { delete emCurso[id]; return { ok: false, erro: String(e) }; });
    return emCurso[id];
  }

  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-ronda') return;
    rondar(msg.idSessao).then(responder);
    return true;
  });

  /* 0.80 · Monitoramento › "Ler e preencher": acha o processo pela tarefa (painel de tarefas do PJe), gera a chave de acesso
     dos autos e abre a página dos autos numa aba nova; o painel lê ao chegar (autos.js › lerAoAbrir). Tudo pela sessão do PJe. */
  function abrirAutos(numero, tarefa, ler) {
    var chave = String(numero || '').replace(/\D/g, '');
    if (chave.length !== 20) return Promise.resolve({ ok: false, erro: 'número do processo inválido' });
    return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe numa aba e entre com o seu login');
      return chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [fmt(chave), tarefa || ''], func: function (num, tar) {
        var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/';
        var corpo = JSON.stringify({ numeroProcesso: num, competencia: '', etiquetas: [], page: 0, maxResults: 5 });
        var tarefas = [tar, '[Sessão] Preparar relatório e voto', '[Sessão] Aguardando a sessão', 'Triagem de Gabinete', 'Analisar tipo de decisão a proferir', 'Minutar ato judicial'].filter(function (x, i, L) { return x && L.indexOf(x) === i; });
        var i = 0;
        function proxima() {
          if (i >= tarefas.length) return Promise.resolve(null);
          var t = tarefas[i++];
          return fetch(base + 'recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: corpo })
            .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { var e = j && (j.entities || []).find(function (x) { return x.numeroProcesso === num; }); return e ? e.idProcesso : proxima(); }, proxima);
        }
        return proxima().then(function (id) {
          if (!id) return { erro: 'processo não encontrado nas tarefas do gabinete' };
          return fetch(base + 'gerarChaveAcessoProcesso/' + id, { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (ca) { return { id: id, ca: ca }; });
        });
      } });
    }).then(function (res) {
      var r = res && res[0] && res[0].result;
      if (!r || r.erro) throw new Error((r && r.erro) || 'o PJe não respondeu');
      /* 0.83.6: ler === false só abre os autos (ícone "abrir no PJe"), sem a leitura automática do Ler e preencher */
      return (ler === false ? Promise.resolve() : chrome.storage.session.set({ 'hero-ler-ao-abrir': { chave: chave, em: Date.now() } })).then(function () {
        return chrome.tabs.create({ url: 'https://pje2g.trf3.jus.br/pje/Processo/ConsultaProcesso/Detalhe/listAutosDigitais.seam?idProcesso=' + r.id + '&ca=' + encodeURIComponent(String(r.ca).trim()), active: true });
      }).then(function () { return { ok: true }; });
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; });
  }
  function fmt(k) { return k.slice(0, 7) + '-' + k.slice(7, 9) + '.' + k.slice(9, 13) + '.' + k.slice(13, 14) + '.' + k.slice(14, 16) + '.' + k.slice(16); }
  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-abrir-autos') return;
    abrirAutos(msg.numero, msg.tarefa, msg.ler).then(responder);
    return true;
  });

  self.HeroRonda = { rondar: rondar, diferenca: diferenca, abrirAutos: abrirAutos };
})();
