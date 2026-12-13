/* HERO 0.90.0 · etiquetar no PJe (service worker; carregado por importScripts no fundo.js).
   Pedido do gestor (12/12/2026): a extensão passa a pôr e tirar etiquetas do PJe, em vez de só copiar o nome para colar.
   Tudo pela sessão do PJe aberta neste Chrome (pje2g.trf3.jus.br), com as rotas do próprio painel do usuário:
     POST painelUsuario/recuperarProcessosTarefaPendenteComCriterios/<tarefa>/false  acha o processo (idProcesso e as etiquetas atuais)
     POST painelUsuario/tarefas                                                       as tarefas do perfil, quando a dica de tarefa não basta
     GET  painelUsuario/processoTags/todas                                            o cadastro de etiquetas do gabinete
     POST painelUsuario/processoTags/inserir  { idProcesso: "<texto>", tag: "<nome cru>" }   vincula pelo nome
     POST painelUsuario/processoTags/remover  { idProcesso: <número>, idTag: <número> }     desvincula pelo id
   Rotas conferidas no código do painel novo do PJe do TRF-3 em 12/12/2026; formatos dos corpos pelo contrato público medido
   em outro tribunal (PJe 2.9). [conferir no PJe real] o formato de tagsProcessoList e a resposta do inserir.
   Regras:
   1. Escrita nunca se repete sozinha: uma falha depois do envio pode ter gravado. Quem decide o resultado é a releitura.
   2. Só etiquetas que já existem no cadastro do gabinete. Nome fora do cadastro cria etiqueta nova no PJe: só o gestor, e
      só com { criar: true } (a tela pede confirmação à parte).
   3. Etiqueta posta pela automação do PJe (sem usuário) não se remove por aqui: o filtro do PJe a poria de volta.
   4. Cada escrita fica no registro local (hero-etq-registro, as 300 últimas): quem, quando, processo, etiqueta e resultado.
   Pedidos (chrome.runtime.sendMessage):
     { tipo: 'hero-etq-ler', numero, tarefa? }                      → { ok, numero, idProcesso, tarefa, etiquetas: [{ idTag, nome, auto }] }
     { tipo: 'hero-etq-cadastro', renovar? }                        → { ok, etiquetas: [{ id, nome }] }
     { tipo: 'hero-etq-aplicar', numero, tarefa?, incluir: [nomes], remover: [nomes], criar?, quem? }
                                                                    → { ok, numero, etiquetas (relidas), resultado: [{ acao, nome, estado, obs }] }
     { tipo: 'hero-etq-lote', itens: [{ numero, tarefa?, incluir, remover }] } (só gestor) → { ok, itens: [resposta do aplicar] }
       com progresso em { tipo: 'hero-etq-prog', feitos, total, numero } */
(function () {
  'use strict';
  var PJE = 'https://pje2g.trf3.jus.br/*';
  var TAREFAS = ['[Sessão] Preparar relatório e voto', '[Sessão] Aguardando a sessão', '[Sessão] Lançar movimentações', 'Triagem de Gabinete', 'Analisar tipo de decisão a proferir', 'Minutar ato judicial', 'Assinar ato judicial', 'Revisar minuta', 'Conferir minuta'];
  var CAD_MS = 10 * 60 * 1000;
  function fmt(k) { return k.slice(0, 7) + '-' + k.slice(7, 9) + '.' + k.slice(9, 13) + '.' + k.slice(13, 14) + '.' + k.slice(14, 16) + '.' + k.slice(16); }
  function chaveDe(n) { var k = String(n || '').replace(/\D/g, ''); return k.length === 20 ? k : ''; }
  function soGestor() { return chrome.storage.local.get(['muta-gestor']).then(function (o) { return !!o['muta-gestor']; }); }
  function abaPje() {
    return chrome.tabs.query({ url: PJE }).then(function (abas) {
      if (!abas || !abas.length) throw new Error('abra o PJe (2º grau) numa aba deste Chrome e entre com o seu login');
      return abas[0];
    });
  }

  /* Tudo o que vai ao PJe roda dentro da aba do PJe, com a sessão dela. Um só ponto de rede, com lista fechada de rotas. */
  function noPje(op) {
    var base = '/pje/seam/resource/rest/pje-legacy/painelUsuario/';
    var PERMITIDAS = [/^tarefas$/, /^recuperarProcessosTarefaPendenteComCriterios\/[^/]+\/false$/, /^processoTags\/todas$/, /^processoTags\/inserir$/, /^processoTags\/remover$/];
    function req(metodo, rota, corpo) {
      if (!PERMITIDAS.some(function (re) { return re.test(rota); })) return Promise.reject(new Error('rota fora da lista: ' + rota.split('/')[0]));
      var ctl = new AbortController(), relogio = setTimeout(function () { ctl.abort(); }, 25000);
      return fetch(base + rota, {
        method: metodo, credentials: 'include', redirect: 'manual', signal: ctl.signal,
        headers: corpo !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json, text/plain, */*' } : { Accept: 'application/json, text/plain, */*' },
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined
      }).then(function (r) {
        if (r.type === 'opaqueredirect' || r.status === 0 || (r.status >= 300 && r.status < 400) || r.status === 401 || r.status === 403) throw new Error('o PJe pediu login de novo; entre no PJe e tente outra vez');
        return r.text().then(function (t) { return { s: r.status, t: t }; });
      }, function (e) { throw new Error(e && e.name === 'AbortError' ? 'o PJe não respondeu em 25 s' : 'não consegui falar com o PJe (rede)'); })
        .finally(function () { clearTimeout(relogio); });
    }
    function json(metodo, rota, corpo) {
      return req(metodo, rota, corpo).then(function (x) {
        if (x.s !== 200) throw new Error('o PJe recusou a consulta (' + x.s + ')');
        if (!String(x.t || '').trim()) throw new Error('o PJe respondeu vazio (a sessão pode ter caído; recarregue o PJe)');
        return JSON.parse(x.t);
      });
    }
    var nomeT = function (t) { if (!t) return ''; if (typeof t === 'string') return t; return String(t.nomeTagCompleto || t.nomeTag || t.nome || t.tag || t.descricao || ''); };
    var idT = function (t) { var v = t && typeof t === 'object' ? (t.idTag != null ? t.idTag : t.id) : null; v = Number(v); return Number.isSafeInteger(v) && v > 0 ? v : null; };
    function tagsDe(e) {
      var L = e && (e.tagsProcessoList || e.etiquetas || e.tags) || [];
      return (Array.isArray(L) ? L : [L]).map(function (t) { return { idTag: idT(t), nome: nomeT(t), auto: !!(t && typeof t === 'object' && 'idUsuario' in t && t.idUsuario == null) }; }).filter(function (t) { return t.nome.trim(); });
    }
    function naTarefa(num, t) {
      return json('POST', 'recuperarProcessosTarefaPendenteComCriterios/' + encodeURIComponent(t) + '/false', { numeroProcesso: num, competencia: '', etiquetas: [], page: 0, maxResults: 5 })
        .then(function (j) { var e = j && (j.entities || []).find(function (x) { return x.numeroProcesso === num; }); return e ? { e: e, tarefa: t } : null; });
    }
    /* acha o processo: primeiro a tarefa já conhecida e as do gabinete; depois todas as tarefas do perfil */
    function achar(num, dicas) {
      var vistas = {}, fila = dicas.filter(function (x) { if (!x || vistas[x]) return false; vistas[x] = 1; return true; }), i = 0;
      function proxima() {
        if (i >= fila.length) return Promise.resolve(null);
        var t = fila[i++];
        return naTarefa(num, t).then(function (r) { return r || proxima(); }, function (e) { if (/login|respondeu vazio/.test(e.message)) throw e; return proxima(); });
      }
      return proxima().then(function (r) {
        if (r) return r;
        return json('POST', 'tarefas', { numeroProcesso: '', classe: null, tags: [], page: 0, maxResults: 100, competencia: '' }).then(function (L) {
          (Array.isArray(L) ? L : (L && (L.entities || L.tarefas)) || []).forEach(function (t) { var n = String(t.nome || t.nomeTarefa || t.name || ''); if (n && !vistas[n] && +(t.quantidadePendente || t.quantidade || 1) !== 0) { vistas[n] = 1; fila.push(n); } });
          return proxima();
        });
      });
    }
    function cadastro() {
      return json('GET', 'processoTags/todas').then(function (L) {
        if (!Array.isArray(L)) throw new Error('o PJe devolveu o cadastro de etiquetas num formato inesperado');
        var vistos = {};
        return L.map(function (t) { return { id: idT(t), nome: nomeT(t) }; }).filter(function (t) { if (!t.id || !t.nome.trim() || vistos[t.id]) return false; vistos[t.id] = 1; return true; });
      });
    }
    var mesma = function (a, b) { return String(a).trim().toUpperCase() === String(b).trim().toUpperCase(); };
    var pausa = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };

    if (op.acao === 'cadastro') return cadastro().then(function (L) { return { ok: true, etiquetas: L }; });
    return achar(op.num, op.dicas || []).then(function (r) {
      if (!r) return { ok: false, erro: 'processo não achado nas tarefas do seu perfil no PJe' };
      var id = r.e.idProcesso, atuais = tagsDe(r.e);
      if (op.acao === 'ler') return { ok: true, idProcesso: id, tarefa: r.tarefa, etiquetas: atuais };
      /* aplicar: confere tudo antes, escreve uma a uma, relê no fim */
      return (op.incluir.length || op.remover.some(function (n) { return !atuais.some(function (t) { return mesma(t.nome, n) && t.idTag; }); }) ? cadastro() : Promise.resolve([])).then(function (cad) {
        var res = [], escrever = [];
        op.incluir.forEach(function (n) {
          if (atuais.some(function (t) { return mesma(t.nome, n); })) { res.push({ acao: 'incluir', nome: n, estado: 'ja-tinha' }); return; }
          var c = cad.filter(function (t) { return mesma(t.nome, n); })[0];
          if (!c && !op.criar) { res.push({ acao: 'incluir', nome: n, estado: 'nao-existe', obs: 'não há etiqueta com esse nome no PJe do gabinete' }); return; }
          escrever.push({ acao: 'incluir', nome: c ? c.nome : String(n).trim(), nova: !c });
        });
        op.remover.forEach(function (n) {
          var t = atuais.filter(function (x) { return mesma(x.nome, n); })[0];
          if (!t) { res.push({ acao: 'remover', nome: n, estado: 'nao-tinha' }); return; }
          if (t.auto) { res.push({ acao: 'remover', nome: t.nome, estado: 'automatica', obs: 'posta pela automação do PJe; o filtro a põe de volta' }); return; }
          var idTag = t.idTag || (cad.filter(function (x) { return mesma(x.nome, t.nome); })[0] || {}).id;
          if (!idTag) { res.push({ acao: 'remover', nome: t.nome, estado: 'falhou', obs: 'o PJe não informou o código da etiqueta' }); return; }
          escrever.push({ acao: 'remover', nome: t.nome, idTag: idTag });
        });
        var i = 0;
        function proxima() {
          if (i >= escrever.length) return Promise.resolve();
          var w = escrever[i++];
          var p = w.acao === 'incluir'
            ? req('POST', 'processoTags/inserir', { idProcesso: String(id), tag: w.nome })
            : req('POST', 'processoTags/remover', { idProcesso: Number(id), idTag: w.idTag });
          return p.then(function (x) { w.status = x.s; }, function (e) { w.status = 0; w.erro = e.message; if (/login/.test(e.message)) i = escrever.length; })
            .then(function () { return pausa(150); }).then(proxima);
        }
        return proxima().then(function () { return escrever.length ? naTarefa(op.num, r.tarefa).catch(function () { return null; }) : { e: r.e }; }).then(function (r2) {
          var depois = r2 ? tagsDe(r2.e) : null;
          escrever.forEach(function (w) {
            var tem = depois ? depois.some(function (t) { return mesma(t.nome, w.nome); }) : null;
            var est = tem == null ? 'sem-conferencia' : w.acao === 'incluir' ? (tem ? 'incluida' : 'falhou') : (tem ? 'falhou' : 'removida');
            res.push({ acao: w.acao, nome: w.nome, estado: est, nova: !!w.nova, obs: w.erro || (est === 'falhou' && w.status ? 'o PJe respondeu ' + w.status : est === 'sem-conferencia' ? 'gravação enviada, mas não consegui reler o processo: confira no PJe' : '') });
          });
          return { ok: true, idProcesso: id, tarefa: r.tarefa, etiquetas: depois || atuais, resultado: res };
        });
      });
    });
  }

  function executar(op) {
    return abaPje().then(function (aba) {
      return chrome.scripting.executeScript({ target: { tabId: aba.id }, args: [op], func: noPje });
    }).then(function (res) {
      var r = res && res[0] && res[0].result;
      if (!r) return { ok: false, erro: 'o PJe não respondeu' };
      return r;
    }).catch(function (e) { return { ok: false, erro: (e && e.message) || String(e) }; });
  }
  function dicas(msg) { return [msg.tarefa].concat(TAREFAS).filter(Boolean); }

  function ler(msg) {
    var k = chaveDe(msg.numero); if (!k) return Promise.resolve({ ok: false, erro: 'número do processo inválido' });
    return executar({ acao: 'ler', num: fmt(k), dicas: dicas(msg) }).then(function (r) { r.numero = fmt(k); return r; });
  }
  function cadastro(renovar) {
    return chrome.storage.session.get(['hero-etq-cadastro']).then(function (o) {
      var c = o['hero-etq-cadastro'];
      if (!renovar && c && Date.now() - c.em < CAD_MS) return { ok: true, etiquetas: c.etiquetas, em: c.em };
      return executar({ acao: 'cadastro' }).then(function (r) {
        if (r.ok) chrome.storage.session.set({ 'hero-etq-cadastro': { em: Date.now(), etiquetas: r.etiquetas } }).catch(function () {});
        return r;
      });
    });
  }
  function registrar(numero, r, quem) {
    var L = (r.resultado || []).filter(function (x) { return /incluida|removida|falhou|sem-conferencia/.test(x.estado); });
    if (!L.length) return Promise.resolve();
    return chrome.storage.local.get(['hero-etq-registro']).then(function (o) {
      var reg = Array.isArray(o['hero-etq-registro']) ? o['hero-etq-registro'] : [];
      quem = String(quem || '').slice(0, 80);
      L.forEach(function (x) { reg.unshift({ em: new Date().toISOString(), quem: quem, numero: numero, acao: x.acao, nome: x.nome, estado: x.estado, nova: !!x.nova }); });
      return chrome.storage.local.set({ 'hero-etq-registro': reg.slice(0, 300) });
    }).catch(function () {});
  }
  function lista(v) { return (Array.isArray(v) ? v : String(v || '').split(/\s*[;,|]\s*/)).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).slice(0, 30); }
  function aplicar(msg) {
    var k = chaveDe(msg.numero); if (!k) return Promise.resolve({ ok: false, erro: 'número do processo inválido' });
    var inc = lista(msg.incluir), rem = lista(msg.remover);
    if (!inc.length && !rem.length) return Promise.resolve({ ok: false, erro: 'nenhuma etiqueta para incluir ou remover' });
    return (msg.criar ? soGestor() : Promise.resolve(false)).then(function (podeCriar) {
      if (msg.criar && !podeCriar) return { ok: false, erro: 'só o gestor cria etiqueta nova no PJe' };
      return executar({ acao: 'aplicar', num: fmt(k), dicas: dicas(msg), incluir: inc, remover: rem, criar: !!podeCriar }).then(function (r) {
        r.numero = fmt(k);
        if (r.ok) { registrar(r.numero, r, msg.quem); if ((r.resultado || []).some(function (x) { return x.nova && x.estado === 'incluida'; })) chrome.storage.session.remove('hero-etq-cadastro').catch(function () {}); }
        return r;
      });
    });
  }
  function lote(msg) {
    return soGestor().then(function (g) {
      if (!g) return { ok: false, erro: 'etiquetar em lote é do gestor' };
      var itens = (Array.isArray(msg.itens) ? msg.itens : []).slice(0, 300), out = [], i = 0;
      function proxima() {
        if (i >= itens.length) return Promise.resolve();
        var it = itens[i++];
        try { chrome.runtime.sendMessage({ tipo: 'hero-etq-prog', feitos: i - 1, total: itens.length, numero: it.numero }).catch(function () {}); } catch (e) {}
        return aplicar({ numero: it.numero, tarefa: it.tarefa, incluir: it.incluir, remover: it.remover, quem: msg.quem }).then(function (r) {
          out.push(r);
          if (!r.ok && /login|abra o PJe/.test(r.erro || '')) i = itens.length; /* sessão caída: para o lote */
        }).then(proxima);
      }
      return proxima().then(function () { return { ok: true, itens: out }; });
    });
  }

  chrome.runtime.onMessage.addListener(function (msg, _s, responder) {
    if (!msg || typeof msg.tipo !== 'string' || msg.tipo.indexOf('hero-etq-') !== 0 || msg.tipo === 'hero-etq-prog') return;
    var p = msg.tipo === 'hero-etq-ler' ? ler(msg) : msg.tipo === 'hero-etq-cadastro' ? cadastro(!!msg.renovar) : msg.tipo === 'hero-etq-aplicar' ? aplicar(msg) : msg.tipo === 'hero-etq-lote' ? lote(msg) : null;
    if (!p) return;
    p.then(responder, function (e) { responder({ ok: false, erro: (e && e.message) || String(e) }); });
    return true;
  });
  self.HeroEtiquetar = { ler: ler, cadastro: cadastro, aplicar: aplicar, lote: lote, _noPje: noPje };
})();
