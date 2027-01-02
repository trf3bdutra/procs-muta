/* HERO 0.90.8 · Correção no painel do Desembargador (service worker; importado pelo fundo.js).
   1/1/2027 (pedido do gestor): na HERO do Desembargador a aba Correção sai; com texto no editor do PJe aparece
   "Encaminhar para correção", que abre a Correção do painel dele no aplicativo (/cmt/#cmt-correcao) com aquele texto em tela.
   O texto passa só pelo navegador: fica em chrome.storage.session (some ao fechar o Chrome) e a página o pede pela ponte do site
   (ponte-site.js, tipo hero-correcao-texto). Não vai ao endereço nem ao servidor.
     { tipo: 'hero-correcao-guardar', texto, paragrafos, numero, fonte, cnj, quem }  → guarda e abre (ou traz à frente) o /cmt
     { tipo: 'hero-correcao-texto' }  (só de página do gabinete-cmt.com)            → { ok, item } */
(function () {
  'use strict';
  var CHAVE = 'hero-correcao', VALE = 12 * 3600e3;
  var SITE_RX = /^https:\/\/(www\.)?gabinete-cmt\.com\//;
  var URL_COR = 'https://gabinete-cmt.com/cmt/#cmt-correcao';
  var area = function () { return chrome.storage.session || chrome.storage.local; };
  var txt = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  function guardar(m) {
    var ps = Array.isArray(m.paragrafos) ? m.paragrafos.slice(0, 3000).map(function (p) { return { t: txt(p && p.t != null ? p.t : p, 20000) }; }) : [];
    var item = { texto: txt(m.texto, 600000), paragrafos: ps, numero: txt(m.numero, 40), cnj: txt(m.cnj, 40), fonte: txt(m.fonte, 300), quem: txt(m.quem, 80), em: Date.now() };
    if (!item.texto.trim()) return Promise.resolve({ ok: false, erro: 'o editor está vazio' });
    var o = {}; o[CHAVE] = item;
    return area().set(o).then(function () { return abrir(); }).then(function (r) { return { ok: true, aba: r }; });
  }
  function abrir() {
    return chrome.tabs.query({ url: ['https://gabinete-cmt.com/cmt*', 'https://www.gabinete-cmt.com/cmt*'] }).then(function (L) {
      var t = (L || [])[0];
      if (!t) return chrome.tabs.create({ url: URL_COR }).then(function () { return 'nova'; });
      /* já aberto: avisa a página (a ponte repassa) e traz a aba à frente */
      try { chrome.tabs.sendMessage(t.id, { tipo: 'hero-correcao-nova' }); } catch (e) {}
      return chrome.tabs.update(t.id, { active: true, url: /#cmt-correcao$/.test(t.url || '') ? undefined : URL_COR }).then(function () {
        try { chrome.windows.update(t.windowId, { focused: true }); } catch (e) {}
        return 'existente';
      });
    }, function () { return chrome.tabs.create({ url: URL_COR }).then(function () { return 'nova'; }); });
  }
  function texto() {
    return area().get(CHAVE).then(function (o) {
      var it = o && o[CHAVE];
      if (!it || Date.now() - (it.em || 0) > VALE) return { ok: true, item: null };
      return { ok: true, item: it };
    });
  }
  chrome.runtime.onMessage.addListener(function (msg, sender, responder) {
    if (!msg) return;
    if (msg.tipo === 'hero-correcao-guardar') {
      if (sender && sender.tab) return; /* só o próprio painel da extensão guarda */
      guardar(msg).then(responder, function (e) { responder({ ok: false, erro: (e && e.message) || 'não guardou' }); });
      return true;
    }
    if (msg.tipo === 'hero-correcao-texto') {
      if (!sender || !sender.url || !SITE_RX.test(sender.url)) { responder({ ok: false, erro: 'origem não autorizada' }); return; }
      texto().then(responder, function (e) { responder({ ok: false, erro: (e && e.message) || 'não leu' }); });
      return true;
    }
  });
  self.HeroCorrecao = { guardar: guardar, texto: texto, URL_COR: URL_COR };
})();
