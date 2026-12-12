/* HERO 0.83.15 · abrir os autos de um processo pelo PJe (service worker; carregado por importScripts no fundo.js).
   Separado do ronda-fundo.js: o ícone "abrir no PJe" das listas (Comunicação, Diligências) é de todos; a ronda das pautas
   e o resto do Monitoramento são de quem vê o Monitoramento (0.87.1: pacote único; o login decide). Pedido: { tipo: 'hero-abrir-autos', numero, tarefa, ler }. */
(function () {
  'use strict';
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
  /* 0.88.31 (pedido do gestor; o clique na lista da 0.88.27 não funcionou no PJe real) · abrir a tarefa do processo já filtrada pelo número:
     acha pela API do painel (recuperarProcessosTarefaPendenteComCriterios, a mesma do abrirAutos) em que tarefa o processo está e abre a lista
     dessa tarefa com o número na pesquisa (o filtro vai no fim do endereço, em base64, como o PJe faz). Só navega. [conferir o endereço no PJe real] */
  var TAREFAS = ['[Sessão] Preparar relatório e voto', '[Sessão] Aguardando a sessão', '[Sessão] Lançar movimentações', 'Triagem de Gabinete', 'Analisar tipo de decisão a proferir', 'Minutar ato judicial', 'Assinar ato judicial', 'Revisar minuta', 'Conferir minuta'];
  function acharTarefa(numero, tarefa) {
    var chave = String(numero || '').replace(/\D/g, '');
    if (chave.length !== 20) return Promise.resolve({ ok: false, erro: 'número do processo inválido' });
    return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe numa aba e entre com o seu login');
      return chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [fmt(chave), [tarefa].concat(TAREFAS)], func: function (num, L) {
        var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/', corpo = JSON.stringify({ numeroProcesso: num, competencia: '', etiquetas: [], page: 0, maxResults: 5 });
        L = L.filter(function (x, i) { return x && L.indexOf(x) === i; }); var i = 0;
        function proxima() { if (i >= L.length) return Promise.resolve(null); var t = L[i++];
          return fetch(base + 'recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: corpo })
            .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { var e = j && (j.entities || []).find(function (x) { return x.numeroProcesso === num; }); return e ? t : proxima(); }, proxima); }
        return proxima();
      } }).then(function (res) { return { aba: abas[0], tarefa: res && res[0] && res[0].result }; });
    }).then(function (r) {
      if (!r.tarefa) throw new Error('processo não achado nas tarefas do gabinete');
      var num = fmt(chave), filtro = btoa(JSON.stringify({ numeroProcesso: num, competencia: '', etiquetas: [] }));
      var url = 'https://pje2g.trf3.jus.br/pje/ng2/dev.seam#/painel-usuario-interno/lista-processos-tarefa/' + encodeURIComponent(r.tarefa) + '/' + encodeURIComponent(filtro);
      return chrome.tabs.create({ url: url, active: true, index: r.aba.index + 1 }).then(function () { return { ok: true, tarefa: r.tarefa }; });
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; });
  }
  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-ir-tarefa') return;
    acharTarefa(msg.numero, msg.tarefa).then(responder);
    return true;
  });
  self.HeroAutos = { abrirAutos: abrirAutos };
})();
