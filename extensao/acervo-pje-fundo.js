/* HERO 0.86.4 · Acervo fonte pelo PJe (service worker; carregado por importScripts no fundo.js; só no pacote do gestor).
   Pedido do gestor (12/12/2026): o botão "Buscar no PJe" do Atualizar acervo fonte (Caput) dispensa baixar o CSV do
   Painel gerencial. A HERO lê, pela sessão do PJe aberta neste Chrome, as listas de todas as tarefas do gabinete e devolve
   as linhas com as mesmas colunas do Painel gerencial (padrao/acervo-fonte.js › COLS.pje); a página monta a carga
   principal e a envia como antes. Só lê (as mesmas consultas do painel de tarefas); não abre processo nem grava no PJe.
   Pedido: { tipo: 'hero-acervo-pje', tarefas: [nomes já conhecidos, opcional] } → { ok, linhas, tarefas, lidoEm, avisos, incompleto }
   (incompleto: alguma tarefa não foi lida inteira ou a lista de tarefas não veio; a página não envia sozinha). */
(function () {
  'use strict';
  /* 0.88 · pacote único (pedido do gestor): as ferramentas do gestor vão no pacote de todos, mas só respondem a quem entrou
     como gestor (muta-gestor, gravado pelo fundo.js a partir do login do Ex Officio); os dados seguem protegidos no servidor */
  function soGestor() { return chrome.storage.local.get(['muta-gestor']).then(function (o) { return !!o['muta-gestor']; }); }
  function lerPje(dicas) {
    return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe (2º grau) numa aba deste Chrome e entre com o seu login');
      return chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [dicas || []], func: function (dicas) {
        var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/', avisos = [], incompleto = false;
        var post = function (url, corpo) {
          return fetch(base + url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
            .then(function (r) { if (r.status === 401 || r.status === 403) throw new Error('o PJe pediu login de novo; entre e tente outra vez'); if (!r.ok) throw new Error('o PJe recusou a consulta (' + r.status + ')'); return r.text(); })
            .then(function (t) { if (!t) throw new Error('resposta vazia'); return JSON.parse(t); });
        };
        /* 1. as tarefas do painel do usuário (com a quantidade pendente); sem essa lista, as tarefas já conhecidas na fonte */
        var tarefas = function () {
          /* 0.86.5: o PJe só devolve a lista com o corpo completo do filtro (com o corpo curto, resposta vazia) */
          return post('tarefas', { numeroProcesso: '', classe: null, tags: [], page: 0, maxResults: 100, competencia: '' }).then(function (L) {
            var n = (Array.isArray(L) ? L : (L && (L.entities || L.tarefas)) || []).map(function (t) { return { nome: String(t.nome || t.nomeTarefa || t.name || '').trim(), qtd: +(t.quantidadePendente || t.quantidade || t.count || 0) }; }).filter(function (t) { return t.nome; });
            if (!n.length) throw new Error('lista de tarefas vazia');
            return n;
          }).catch(function (e) {
            incompleto = true;
            avisos.push('A lista de tarefas do painel não veio (' + (e.message || e) + '); usei as ' + dicas.length + ' tarefas que já estão na fonte. Tarefa nova no PJe fica de fora desta leitura.');
            return dicas.map(function (n) { return { nome: n, qtd: -1 }; });
          });
        };
        /* 0.86.5: 'page' é a posição do primeiro processo (0, 100, 200…), não o número da página (conferido no PJe em 12/12/2026) */
        var pagina = function (t, ini) { return post('recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { numeroProcesso: '', competencia: '', etiquetas: [], page: ini, maxResults: 100 }); };
        var lerTarefa = function (t) {
          var L = [], n = 0;
          return (function passo(ini) { return pagina(t, ini).then(function (j) { var E = (j && j.entities) || []; L = L.concat(E); n++; return E.length === 100 && L.length < ((j && j.count) || 0) && n < 200 ? passo(ini + 100) : { L: L, count: (j && j.count) || L.length }; }); })(0);
        };
        var data = function (v) {
          if (v == null || v === '') return '';
          if (typeof v === 'number') { var d = new Date(v); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
          var s = String(v), m = s.match(/^(\d{4})-(\d{2})-(\d{2})/) || null;
          if (m) return m[0];
          m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : s;
        };
        var nome = function (v) { return v && typeof v === 'object' ? (v.nome || v.descricao || v.nomeTag || v.tag || '') : (v == null ? '' : String(v)); };
        var sn = function (v) { return v === true || /^(true|sim|s|1)$/i.test(String(v == null ? '' : v)) ? 'Sim' : 'Não'; };
        var linha = function (e, t) {
          var tags = e.tagsProcessoList || e.etiquetas || e.tags || [];
          return {
            'Número do Processo': e.numeroProcesso || '', 'Classe': nome(e.classeJudicial), 'Assunto': nome(e.assuntoPrincipal), 'Tarefa': t,
            'Etiquetas': (Array.isArray(tags) ? tags : [tags]).map(nome).filter(Boolean).join(', '), 'Prioridade': sn(e.prioridade),
            'Data de Chegada': data(e.dataChegada), 'Polo Ativo': nome(e.poloAtivo), 'Polo Passivo': nome(e.poloPassivo),
            'Órgão Julgador': nome(e.orgaoJulgador), 'Colegiado': nome(e.orgaoJulgadorColegiado), 'Sigiloso': sn(e.sigiloso),
            'Liminar Pendente': e.liminarPendente == null ? '' : sn(e.liminarPendente), 'Cargo Judicial': nome(e.cargoJudicial),
            'Peso Prioridade': e.pesoPrioridade == null ? '' : String(e.pesoPrioridade), 'Data Último Movimento': data(e.dataUltimoMovimento || e.ultimoMovimento)
          };
        };
        return tarefas().then(function (T) {
          var linhas = [], porT = {}, vistos = {}, i = 0;
          T = T.filter(function (t) { return t.qtd !== 0; });
          function proxima() {
            if (i >= T.length) return Promise.resolve();
            var t = T[i++];
            try { chrome.runtime.sendMessage({ tipo: 'hero-acervo-pje-prog', tarefa: t.nome, feitas: i, total: T.length, processos: linhas.length }).catch(function () {}); } catch (x) {}
            return lerTarefa(t.nome).then(function (r) {
              porT[t.nome] = r.L.length;
              if (r.L.length < r.count) { incompleto = true; } if (r.L.length < r.count) avisos.push(t.nome + ': li ' + r.L.length + ' de ' + r.count + ' processos.');
              r.L.forEach(function (e) { var k = String(e.numeroProcesso || '').replace(/\D/g, ''); if (k.length !== 20 || vistos[k]) return; vistos[k] = 1; linhas.push(linha(e, t.nome)); });
            }, function (e) { incompleto = true; avisos.push(t.nome + ': ' + (e.message || e)); }).then(proxima);
          }
          return proxima().then(function () { return { ok: true, linhas: linhas, tarefas: porT, avisos: avisos, incompleto: incompleto }; });
        });
      } });
    }).then(function (res) {
      var r = res && res[0] && res[0].result;
      if (!r || !r.ok) return { ok: false, erro: (r && r.erro) || 'o PJe não respondeu' };
      r.lidoEm = new Date().toISOString();
      return r;
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; });
  }
  /* 0.86.5: o andamento sai do script na aba do PJe para o service worker; daqui segue à aba que pediu (a ponte do site) */
  var quemPediu = null;
  chrome.runtime.onMessage.addListener(function (msg, rem, responder) {
    if (msg && msg.tipo === 'hero-acervo-pje-prog') { if (quemPediu != null && !(rem && rem.tab && rem.tab.id === quemPediu)) chrome.tabs.sendMessage(quemPediu, msg).catch(function () {}); return; }
    if (!msg || msg.tipo !== 'hero-acervo-pje') return;
    quemPediu = rem && rem.tab ? rem.tab.id : null;
    soGestor().then(function (ok) { if (!ok) { quemPediu = null; responder({ ok: false, erro: 'Buscar no PJe é ferramenta do gestor: entre na HERO com o login de gestor.' }); return; }
      lerPje(msg.tarefas).then(function (r) { quemPediu = null; responder(r); }); });
    return true;
  });
  self.HeroAcervoPje = { lerPje: lerPje };
})();
