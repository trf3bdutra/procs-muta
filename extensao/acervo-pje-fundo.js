/* HERO 0.86.4 · Acervo fonte pelo PJe (service worker; carregado por importScripts no fundo.js; só no pacote do gestor).
   Pedido do gestor (12/12/2026): o botão "Buscar no PJe" do Atualizar acervo fonte (Caput) dispensa baixar o CSV do
   Painel gerencial. A HERO lê, pela sessão do PJe aberta neste Chrome, as listas de todas as tarefas do gabinete e devolve
   as linhas com as mesmas colunas do Painel gerencial (padrao/acervo-fonte.js › COLS.pje); a página monta a carga
   principal e a envia como antes. Só lê (as mesmas consultas do painel de tarefas); não abre processo nem grava no PJe.
   Pedido: { tipo: 'hero-acervo-pje', tarefas: [nomes já conhecidos, opcional] } → { ok, linhas, tarefas, lidoEm, avisos, incompleto }
   (incompleto: alguma tarefa não foi lida inteira ou a lista de tarefas não veio; a página não envia sozinha). */
(function () {
  'use strict';
  function lerPje(dicas) {
    return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe (2º grau) numa aba deste Chrome e entre com o seu login');
      return chrome.scripting.executeScript({ target: { tabId: abas[0].id }, args: [dicas || []], func: function (dicas) {
        var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/', avisos = [], incompleto = false;
        var post = function (url, corpo) {
          return fetch(base + url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
            .then(function (r) { if (r.status === 401 || r.status === 403) throw new Error('o PJe pediu login de novo; entre e tente outra vez'); if (!r.ok) throw new Error('o PJe recusou a consulta (' + r.status + ')'); return r.json(); });
        };
        /* 1. as tarefas do painel do usuário (com a quantidade pendente); sem essa lista, as tarefas já conhecidas na fonte */
        var tarefas = function () {
          return post('tarefas', { numeroProcesso: '', competencia: '', etiquetas: [] }).then(function (L) {
            var n = (Array.isArray(L) ? L : (L && (L.entities || L.tarefas)) || []).map(function (t) { return { nome: t.nome || t.nomeTarefa || t.name || '', qtd: +(t.quantidadePendente || t.quantidade || t.count || 0) }; }).filter(function (t) { return t.nome; });
            if (!n.length) throw new Error('lista de tarefas vazia');
            return n;
          }).catch(function (e) {
            incompleto = true;
            avisos.push('A lista de tarefas do painel não veio (' + (e.message || e) + '); usei as ' + dicas.length + ' tarefas que já estão na fonte. Tarefa nova no PJe fica de fora desta leitura.');
            return dicas.map(function (n) { return { nome: n, qtd: -1 }; });
          });
        };
        var pagina = function (t, p) { return post('recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { numeroProcesso: '', competencia: '', etiquetas: [], page: p, maxResults: 100 }); };
        var lerTarefa = function (t) {
          var L = [];
          return (function passo(p) { return pagina(t, p).then(function (j) { var E = (j && j.entities) || []; L = L.concat(E); return E.length === 100 && L.length < ((j && j.count) || 0) && p < 100 ? passo(p + 1) : { L: L, count: (j && j.count) || L.length }; }); })(0);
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
  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || msg.tipo !== 'hero-acervo-pje') return;
    lerPje(msg.tarefas).then(responder);
    return true;
  });
  self.HeroAcervoPje = { lerPje: lerPje };
})();
