/* HERO 0.86.4 · ponte entre as páginas do gabinete-cmt.com e a HERO (content script; só no pacote do gestor).
   A página pede por window.postMessage e recebe a resposta pelo mesmo caminho, sem precisar do id da extensão.
   Só atende pedidos da própria página (mesma janela e origem gabinete-cmt.com) e só os tipos da lista PODE.
   Pedido:   window.postMessage({ heroPonte: 'pedido', id, tipo: 'hero-acervo-pje', dados }, location.origin)
   Resposta: { heroPonte: 'resposta', id, resultado } · andamento: { heroPonte: 'andamento', ... }
   A presença da HERO fica em <html data-hero-ponte="versão">. */
(function () {
  'use strict';
  if (window.__heroPonte) return;
  window.__heroPonte = true;
  var PODE = { 'hero-acervo-pje': 1 };
  var ORIGENS = /^https:\/\/(www\.)?gabinete-cmt\.com$/;
  try { document.documentElement.setAttribute('data-hero-ponte', chrome.runtime.getManifest().version); } catch (e) {}
  window.addEventListener('message', function (ev) {
    var m = ev.data;
    if (ev.source !== window || !ORIGENS.test(ev.origin) || !m || m.heroPonte !== 'pedido' || !PODE[m.tipo]) return;
    var pedido = Object.assign({}, m.dados || {}, { tipo: m.tipo });
    chrome.runtime.sendMessage(pedido).then(function (r) {
      window.postMessage({ heroPonte: 'resposta', id: m.id, resultado: r || { ok: false, erro: 'a HERO não respondeu' } }, ev.origin);
    }, function (e) {
      window.postMessage({ heroPonte: 'resposta', id: m.id, resultado: { ok: false, erro: (e && e.message) || 'a HERO não respondeu (recarregue a extensão)' } }, ev.origin);
    });
  });
  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg && msg.tipo === 'hero-acervo-pje-prog') window.postMessage({ heroPonte: 'andamento', tipo: msg.tipo, tarefa: msg.tarefa, feitas: msg.feitas, total: msg.total, processos: msg.processos }, location.origin);
  });
})();
