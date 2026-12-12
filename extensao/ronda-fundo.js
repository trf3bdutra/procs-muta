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

  /* 0.83.7 · ronda, 2ª frente: a tarefa "[Sessão] Aguardando a sessão". Para cada processo da pauta do app (os CNJ vêm do painel),
     abre a página da tarefa (movimentar.seam, como quem clica no processo) e lê as caixas "Liberar relatório", "Liberar voto" e
     "Liberar ementa". Só lê: não marca, não salva, não movimenta. Roda dentro de uma aba do PJe já logada. */
  /* 0.83.13: os embargos de declaração pautados ficam em "[Sessão - ED] Aguardando a sessão"; a leitura cobre as duas tarefas */
  var TAREFA_SESSAO = '[Sessão] Aguardando a sessão', TAREFAS_SESSAO = [TAREFA_SESSAO, '[Sessão - ED] Aguardando a sessão'];
  function rondarTarefa(data, cnjs) {
    var alvo = (cnjs || []).map(function (n) { return String(n || '').replace(/\D/g, ''); }).filter(function (n) { return n.length === 20; });
    if (!alvo.length) return Promise.resolve({ ok: false, erro: 'a pauta do aplicativo não tem processos' });
    return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe numa aba e entre com o seu login');
      return chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [TAREFAS_SESSAO, alvo, data], func: function (tarefas, alvo, data) {
        /* 0.83.8: cada processo lido vai na hora ao painel (hero-ronda-tarefa-item), para a tela mostrar o andamento */
        var avisar = function (m) { try { chrome.runtime.sendMessage(m).catch(function () {}); } catch (e) {} };
        var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/', quer = {}; alvo.forEach(function (n) { quer[n] = 1; });
        var dg = function (s) { return String(s || '').replace(/\D/g, ''); };
        var tarefa = tarefas[0];
        function pagina(t, p) {
          return fetch(base + 'recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numeroProcesso: '', competencia: '', etiquetas: [], page: p, maxResults: 100 }) })
            .then(function (r) { if (!r.ok) throw new Error('o PJe recusou a lista da tarefa (' + r.status + ')'); return r.json(); });
        }
        function daTarefa(t) {
          var L = [];
          return (function passo(p) { return pagina(t, p).then(function (j) { L = L.concat((j.entities || []).map(function (e) { e.__tarefa = t; return e; })); return (j.entities || []).length === 100 && L.length < (j.count || 0) && p < 20 ? passo(p + 1) : L; }); })(0);
        }
        function todas() { return tarefas.reduce(function (p, t) { return p.then(function (L) { return daTarefa(t).then(function (M) { return L.concat(M); }); }); }, Promise.resolve([])); }
        function caixas(e) {
          return fetch('/pje/Processo/movimentar.seam?idProcesso=' + e.idProcesso + '&newTaskId=' + e.idTaskInstance, { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (h) {
            var d = new DOMParser().parseFromString(h, 'text/html'), o = { numero: e.numeroProcesso, tarefa: e.__tarefa || '' };
            Array.prototype.forEach.call(d.querySelectorAll('input[type=checkbox]'), function (c) {
              var nm = String(c.name || c.id || ''); if (/checkLiberarRelatorio$/.test(nm)) o.rel = c.checked; else if (/checkLiberarVoto$/.test(nm)) o.voto = c.checked; else if (/checkLiberarEmenta$/.test(nm)) o.ementa = c.checked;
            });
            if (o.rel === undefined && o.voto === undefined && o.ementa === undefined) o.semCaixas = true;
            return o;
          }, function () { return { numero: e.numeroProcesso, erro: true }; });
        }
        return todas().then(function (L) {
          var vistos = {}, meus = L.filter(function (e) { var k = dg(e.numeroProcesso); if (!quer[k] || vistos[k]) return false; vistos[k] = 1; return true; }), achados = {}, R = [], i = 0;
          meus.forEach(function (e) { achados[dg(e.numeroProcesso)] = 1; });
          avisar({ tipo: 'hero-ronda-tarefa-ini', data: data, total: meus.length, fora: alvo.filter(function (n) { return !achados[n]; }), naTarefa: L.length });
          function trab() { if (i >= meus.length) return Promise.resolve(); var e = meus[i++]; return caixas(e).then(function (o) { R.push(o); avisar({ tipo: 'hero-ronda-tarefa-item', data: data, item: o, feitos: R.length, total: meus.length }); return trab(); }); }
          return Promise.all([trab(), trab(), trab(), trab()]).then(function () {
            return { ok: true, tarefa: tarefas.join(' · '), naTarefa: L.length, lidos: R, fora: alvo.filter(function (n) { return !achados[n]; }) };
          });
        });
      } });
    }).then(function (res) {
      var r = res && res[0] && res[0].result;
      if (!r || !r.ok) return { ok: false, erro: (r && r.erro) || 'o PJe não respondeu' };
      var tres = [], parcial = [], nada = [];
      r.lidos.forEach(function (o) { if (o.erro || o.semCaixas) return; var n = (o.rel ? 1 : 0) + (o.voto ? 1 : 0) + (o.ementa ? 1 : 0); (n === 3 ? tres : n ? parcial : nada).push(o); });
      var out = { ok: true, data: data, tarefa: r.tarefa, lidoEm: new Date().toISOString(), total: alvo.length, liberados: tres, parciais: parcial, semLiberar: nada,
        semCaixas: r.lidos.filter(function (o) { return o.semCaixas; }).map(function (o) { return o.numero; }), erros: r.lidos.filter(function (o) { return o.erro; }).map(function (o) { return o.numero; }), fora: r.fora };
      var g = {}; g['hero-ronda-tarefa:' + data] = out;
      return chrome.storage.local.set(g).then(function () { return out; });
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; });
  }
  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-ronda-tarefa') return;
    rondarTarefa(msg.data, msg.cnjs).then(responder);
    return true;
  });

  /* 0.83.13 · relatório de acórdãos: depois da sessão, onde está cada processo julgado da pauta do app. Lê só as listas das
     tarefas de sessão (a mesma consulta do painel de tarefas, por GET/POST de leitura); não abre processo nem grava nada.
     Fora de todas elas = saiu das tarefas de sessão (acórdão assinado ou movimentado) [VALIDAR no gabinete]. */
  var TAREFAS_POS = ['[Sessão] Aguardando a sessão', '[Sessão - ED] Aguardando a sessão', '[Sessão] Processos retirados e adiados',
    '[Sessão] Lançar movimentações', '[Sessão - ED] Lançar movimentações', '[Sessão] Assinar Inteiro Teor', '[Sessão - ED] Assinar Inteiro Teor'];
  function localizarAcordaos(data, cnjs) {
    var alvo = (cnjs || []).map(function (n) { return String(n || '').replace(/\D/g, ''); }).filter(function (n) { return n.length === 20; });
    if (!alvo.length) return Promise.resolve({ ok: false, erro: 'a pauta do aplicativo não tem processos' });
    return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe numa aba e entre com o seu login');
      return chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [TAREFAS_POS, alvo], func: function (tarefas, alvo) {
        var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/', quer = {}, onde = {}, contagem = {};
        alvo.forEach(function (n) { quer[n] = 1; });
        var dg = function (s) { return String(s || '').replace(/\D/g, ''); };
        function pagina(t, p) {
          return fetch(base + 'recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numeroProcesso: '', competencia: '', etiquetas: [], page: p, maxResults: 100 }) })
            .then(function (r) { if (!r.ok) throw new Error('o PJe recusou a lista da tarefa ' + t + ' (' + r.status + ')'); return r.json(); });
        }
        function lerTarefa(t) {
          var n = 0;
          return (function passo(p) { return pagina(t, p).then(function (j) { var E = j.entities || []; n += E.length;
            E.forEach(function (e) { var k = dg(e.numeroProcesso); if (quer[k] && !onde[k]) onde[k] = { tarefa: t, chegada: e.dataChegada || '' }; });
            return E.length === 100 && n < (j.count || 0) && p < 20 ? passo(p + 1) : (contagem[t] = j.count || n); }); })(0);
        }
        return tarefas.reduce(function (p, t) { return p.then(function () { return lerTarefa(t); }); }, Promise.resolve()).then(function () {
          return { ok: true, onde: onde, contagem: contagem };
        });
      } });
    }).then(function (res) {
      var r = res && res[0] && res[0].result;
      if (!r || !r.ok) return { ok: false, erro: (r && r.erro) || 'o PJe não respondeu' };
      var out = { ok: true, data: data, lidoEm: new Date().toISOString(), total: alvo.length, tarefas: TAREFAS_POS, onde: r.onde, contagem: r.contagem,
        fora: alvo.filter(function (n) { return !r.onde[n]; }) };
      var g = {}; g['hero-acordaos:' + data] = out;
      return chrome.storage.local.set(g).then(function () { return out; });
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; });
  }
  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-acordaos') return;
    localizarAcordaos(msg.data, msg.cnjs).then(responder);
    return true;
  });

  self.HeroRonda = { rondar: rondar, diferenca: diferenca, abrirAutos: abrirAutos, rondarTarefa: rondarTarefa, localizarAcordaos: localizarAcordaos, TAREFAS_SESSAO: TAREFAS_SESSAO, TAREFAS_POS: TAREFAS_POS };
})();
