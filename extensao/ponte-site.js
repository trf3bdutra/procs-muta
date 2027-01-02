/* HERO 0.86.4 · ponte entre as páginas do gabinete-cmt.com e a HERO (content script; só no pacote do gestor).
   A página pede por window.postMessage e recebe a resposta pelo mesmo caminho, sem precisar do id da extensão.
   Só atende pedidos da própria página (mesma janela e origem gabinete-cmt.com) e só os tipos da lista PODE.
   Pedido:   window.postMessage({ heroPonte: 'pedido', id, tipo: 'hero-acervo-pje', dados }, location.origin)
   Resposta: { heroPonte: 'resposta', id, resultado } · andamento: { heroPonte: 'andamento', ... }
   A presença da HERO fica em <html data-hero-ponte="versão">; os tipos aceitos, em data-hero-ponte-tipos.
   0.90.4 (15/12/2026, pedido do gestor): hero-etq-minutador { numero, tarefa?, nome, quem? } — a matriz do Controle de decisões
   põe no PJe a etiqueta com o nome do minutador. Só inclui uma etiqueta que já existe no cadastro do PJe: nunca remove nem cria
   (vira um hero-etq-aplicar com remover vazio e criar falso; sem a etiqueta no PJe a resposta diz nao-existe).
   0.90.8 (1/1/2027): hero-correcao-texto {} — a Correção do painel do Desembargador (/cmt) pede o texto do editor que a HERO
   guardou ao tocar em "Encaminhar para correção" (correcao-fundo.js); o aviso hero-correcao-nova chega à página já aberta. */
(function () {
  'use strict';
  if (window.__heroPonte) return;
  window.__heroPonte = true;
  var PODE = { 'hero-acervo-pje': 1, 'hero-etq-minutador': 1, 'hero-correcao-texto': 1 };
  var txt = function (v, n) { return String(v == null ? '' : v).trim().slice(0, n); };
  /* etiqueta do minutador: um nome só, só incluir, nunca criar */
  var MONTA = { 'hero-etq-minutador': function (d) { d = d || {}; var nome = txt(d.nome, 60);
    return { tipo: 'hero-etq-aplicar', numero: txt(d.numero, 30), tarefa: txt(d.tarefa, 120), incluir: nome ? [nome] : [], remover: [], criar: false, quem: txt(d.quem, 80) }; } };
  var ORIGENS = /^https:\/\/(www\.)?gabinete-cmt\.com$/;
  try { document.documentElement.setAttribute('data-hero-ponte', chrome.runtime.getManifest().version); document.documentElement.setAttribute('data-hero-ponte-tipos', Object.keys(PODE).join(' ')); } catch (e) {}
  window.addEventListener('message', function (ev) {
    var m = ev.data;
    if (ev.source !== window || !ORIGENS.test(ev.origin) || !m || m.heroPonte !== 'pedido' || !PODE[m.tipo]) return;
    var pedido = MONTA[m.tipo] ? MONTA[m.tipo](m.dados) : Object.assign({}, m.dados || {}, { tipo: m.tipo });
    chrome.runtime.sendMessage(pedido).then(function (r) {
      window.postMessage({ heroPonte: 'resposta', id: m.id, resultado: r || { ok: false, erro: 'a HERO não respondeu' } }, ev.origin);
    }, function (e) {
      window.postMessage({ heroPonte: 'resposta', id: m.id, resultado: { ok: false, erro: (e && e.message) || 'a HERO não respondeu (recarregue a extensão)' } }, ev.origin);
    });
  });
  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg && msg.tipo === 'hero-correcao-nova') window.postMessage({ heroPonte: 'aviso', tipo: 'hero-correcao-nova' }, location.origin);
    if (msg && msg.tipo === 'hero-acervo-pje-prog') window.postMessage({ heroPonte: 'andamento', tipo: msg.tipo, tarefa: msg.tarefa, feitas: msg.feitas, total: msg.total, processos: msg.processos }, location.origin);
  });
})();
