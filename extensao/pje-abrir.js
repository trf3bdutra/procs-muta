/* HERO 0.83.6 · ícone "abrir no PJe": em qualquer lista do painel (Comunicação, Chegadas, Diligências, ronda das pautas),
   o botão [data-pje-abrir] abre os autos do processo no PJe numa aba nova, sem ler nem gravar nada
   (service worker: ronda-fundo.js › abrirAutos com ler:false — acha o processo nas tarefas do gabinete e gera a chave de acesso). */
(function () {
  'use strict';
  var ICO = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function botao(numero, tarefa) {
    var d = String(numero || '').replace(/\D/g, ''); if (d.length !== 20) return '';
    return '<button type="button" class="pje-abrir" data-pje-abrir="' + esc(d) + '"' + (tarefa ? ' data-pje-tarefa="' + esc(tarefa) + '"' : '') + ' title="Abrir no PJe" aria-label="Abrir no PJe">' + ICO + '</button>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-pje-abrir]') : null; if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.disabled) return; b.disabled = true; var t = b.title; b.title = 'Abrindo no PJe…'; b.classList.add('on');
    try {
      chrome.runtime.sendMessage({ tipo: 'hero-abrir-autos', numero: b.dataset.pjeAbrir, tarefa: b.dataset.pjeTarefa || '', ler: false }).then(function (r) {
        b.disabled = false; b.classList.remove('on'); b.title = r && r.ok ? t : 'Não abriu: ' + ((r && r.erro) || 'sem resposta');
        if (!(r && r.ok)) { b.classList.add('err'); setTimeout(function () { b.classList.remove('err'); b.title = t; }, 6000); }
      }, function () { b.disabled = false; b.classList.remove('on'); b.title = t; });
    } catch (er) { b.disabled = false; b.classList.remove('on'); }
  }, true);
  window.MutaPjeAbrir = { botao: botao };
})();
