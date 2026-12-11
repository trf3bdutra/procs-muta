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

  function pedirLeitura(tabId, id) {
    var fim = Date.now() + LIMITE_MS;
    return (function passo() {
      return chrome.tabs.sendMessage(tabId, { tipo: 'hero-ronda-ler', idSessao: id }).catch(function () { return undefined; }).then(function (r) {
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

  self.HeroRonda = { rondar: rondar, diferenca: diferenca };
})();
