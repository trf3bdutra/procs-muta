/* HERO 0.88.34 (agenda fixa desde 0.91.0, ver sondar) · Monitoramento › leitura das tarefas do PJe, automática e sob pedido (service worker; importScripts no fim do fundo.js).
   Pedido do gestor (12/12/2026): o Monitoramento rastreia o que vem do PJe; a leitura das tarefas que o Caput usa para o acervo
   fonte ("Buscar no PJe", acervo-pje-fundo.js › HeroAcervoPje.lerPje) passa a rodar sozinha a cada 2 horas, das 7h às 19h, em
   dias úteis, e quando alguém pede no Monitoramento. Só lê no PJe (as mesmas consultas do painel de tarefas). Só para o gestor
   (a leitura é ferramenta dele) e só com uma aba do PJe 2º grau aberta e logada — sem ela, a rodada fica registrada como pulada.
   Cada leitura vira um retrato (storage.local 'hero-mon-retrato': tarefa → números) e é comparada com a anterior:
     - Tarefas: quantos em cada tarefa, quem entrou e quem saiu desde a leitura anterior ('hero-mon-dif', histórico 'hero-mon-hist');
     - Entradas: os números novos nas tarefas de entrada vão às chegadas (fundo.js › chegadas), como os vistos na lista;
     - Acervo fonte: a leitura completa e com mudança vai ao servidor (/api/pauta?fontes=1&carga=1), que grava a carga
       "lista de tarefa" com a trava dos 80% (ninguém sai da fonte); o resultado fica em 'hero-mon-envio'.
   Mensagens: 'hero-mon-ler' (sob pedido; responde o resumo) e o aviso 'hero-mon-retrato' ao painel quando muda. */
(function () {
  'use strict';
  var ALARME = 'hero-mon-pje', H_INI = 7, H_FIM = 19, LENDO = false;
  var ENTRADA = /^\s*(recebidos da unidade|recebidos com (ed|embargos)|triagem de gabinete|analisar tipo de decis)/i;
  var dg = function (s) { return String(s || '').replace(/\D/g, ''); };
  function horaUtil(d) { d = d || new Date(); var dw = d.getDay(), h = d.getHours(); return dw >= 1 && dw <= 5 && h >= H_INI && h < H_FIM; }
  function soGestor() { return chrome.storage.local.get(['muta-gestor']).then(function (o) { return !!o['muta-gestor']; }); }
  function avisarPainel() { try { chrome.runtime.sendMessage({ tipo: 'hero-mon-retrato' }).catch(function () {}); } catch (e) {} }
  /* diferença entre dois retratos: por tarefa, quem entrou e quem saiu (número que mudou de tarefa conta nas duas) */
  function diferenca(ant, novo) {
    var A = (ant && ant.tarefas) || {}, N = novo.tarefas || {}, porT = {}, ent = 0, sai = 0;
    Object.keys(A).concat(Object.keys(N)).forEach(function (t) {
      if (porT[t]) return;
      var a = {}, n = {}; (A[t] || []).forEach(function (k) { a[k] = 1; }); (N[t] || []).forEach(function (k) { n[k] = 1; });
      var e = Object.keys(n).filter(function (k) { return !a[k]; }), s = Object.keys(a).filter(function (k) { return !n[k]; });
      porT[t] = { n: Object.keys(n).length, antes: Object.keys(a).length, entraram: e, sairam: s };
      ent += e.length; sai += s.length;
    });
    /* 0.88.35: saíram do gabinete = estavam numa tarefa e não estão em nenhuma agora; chegaram = não estavam em nenhuma antes */
    var tudoA = {}, tudoN = {}; Object.keys(A).forEach(function (t) { (A[t] || []).forEach(function (k) { tudoA[k] = 1; }); }); Object.keys(N).forEach(function (t) { (N[t] || []).forEach(function (k) { tudoN[k] = 1; }); });
    var saiuGab = ant ? Object.keys(tudoA).filter(function (k) { return !tudoN[k]; }) : [], chegouGab = ant ? Object.keys(tudoN).filter(function (k) { return !tudoA[k]; }) : [];
    return { em: novo.em, de: ant ? ant.em : '', porT: porT, entraram: ent, sairam: sai, base: !ant, saiuGab: saiuGab, chegouGab: chegouGab };
  }
  function enviar(r, origem) {
    var corpo = JSON.stringify({ linhas: r.linhas, tarefas: r.tarefas, lidoEm: r.lidoEm, origem: origem, incompleto: !!r.incompleto });
    return fetch(SITE + '/api/pauta?fontes=1&carga=1', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: corpo })
      .then(function (x) { return x.json().catch(function () { return {}; }).then(function (j) { return { em: new Date().toISOString(), ok: x.ok && !!j.ok, status: x.status, msg: x.ok ? 'Acervo fonte atualizado: ' + ((j.ultimo || {}).processos || r.linhas.length) + ' processos (carga ' + String((j.ultimo || {}).carga || '').split('/').pop() + ').' : (j.erro || ('o servidor recusou (' + x.status + ')')) }; }); })
      .catch(function (e) { return { em: new Date().toISOString(), ok: false, msg: 'Não enviei ao acervo: ' + (e.message || e) }; });
  }
  /* uma rodada: lê, compara, avisa as chegadas e envia ao acervo */
  function rondar(origem) {
    if (LENDO) return Promise.resolve({ ok: false, erro: 'Já estou lendo o PJe.' });
    LENDO = true;
    return soGestor().then(function (g) {
      if (!g) return { ok: false, erro: 'A leitura das tarefas do PJe é do gestor: entre na HERO com o login de gestor.' };
      if (!self.HeroAcervoPje || !self.HeroAcervoPje.lerPje) return { ok: false, erro: 'Leitor do PJe indisponível nesta versão.' };
      return chrome.storage.local.get(['hero-mon-retrato', 'hero-mon-hist']).then(function (o) {
        var ant = o['hero-mon-retrato'] || null, dicas = ant ? Object.keys(ant.tarefas || {}) : [];
        return self.HeroAcervoPje.lerPje(dicas).then(function (r) {
          if (!r || !r.ok) {
            var falha = { em: new Date().toISOString(), origem: origem, ok: false, erro: (r && r.erro) || 'o PJe não respondeu' };
            return chrome.storage.local.set({ 'hero-mon-ultima': falha }).then(function () { avisarPainel(); return falha; });
          }
          var T = {}; (r.linhas || []).forEach(function (l) { var k = dg(l['Número do Processo']), t = l.Tarefa || ''; if (k.length !== 20 || !t) return; (T[t] = T[t] || []).push(k); });
          var novo = { em: r.lidoEm || new Date().toISOString(), origem: origem, incompleto: !!r.incompleto, avisos: r.avisos || [], total: (r.linhas || []).length, tarefas: T };
          var dif = diferenca(ant, novo);
          var hist = (o['hero-mon-hist'] || []).concat([{ em: novo.em, origem: origem, total: novo.total, incompleto: novo.incompleto, entraram: dif.entraram, sairam: dif.sairam, base: dif.base }]).slice(-60);
          var mudou = dif.base || dif.entraram || dif.sairam;
          /* entradas: números novos nas tarefas de entrada (na primeira leitura, a lista vira a base, sem avisos) */
          var cheg = Promise.resolve();
          if (!dif.base && typeof chegadas === 'function') {
            var linhaDe = {}; (r.linhas || []).forEach(function (l) { linhaDe[dg(l['Número do Processo'])] = l; });
            cheg = Object.keys(dif.porT).filter(function (t) { return ENTRADA.test(t) && dif.porT[t].entraram.length; }).reduce(function (p, t) {
              return p.then(function () {
                var ks = dif.porT[t].entraram, tx = {}, dt = {};
                ks.forEach(function (k) { var l = linhaDe[k] || {}; tx[k] = [l['Liminar Pendente'] === 'Sim' ? 'liminar pendente' : '', l.Classe, l.Assunto, l.Etiquetas].filter(Boolean).join(' · '); dt[k] = l['Data de Chegada'] || ''; });
                return chegadas(ks, tx, t, {}, dt);
              });
            }, Promise.resolve());
          }
          var env = !mudou ? Promise.resolve({ em: new Date().toISOString(), ok: true, pulado: true, msg: 'Sem mudança nas tarefas desde a leitura anterior: nada a enviar ao acervo.' })
            : r.incompleto ? Promise.resolve({ em: new Date().toISOString(), ok: false, msg: 'Leitura incompleta: não enviei ao acervo. ' + (r.avisos || []).join(' ') })
            : enviar(r, origem);
          return cheg.then(function () { return env; }).then(function (envio) {
            var ult = { em: novo.em, origem: origem, ok: true, total: novo.total, tarefas: Object.keys(T).length, entraram: dif.entraram, sairam: dif.sairam, base: dif.base, incompleto: novo.incompleto, avisos: (novo.avisos || []).slice(0, 5) };
            return chrome.storage.local.set({ 'hero-mon-retrato': novo, 'hero-mon-dif': dif, 'hero-mon-hist': hist, 'hero-mon-envio': envio, 'hero-mon-ultima': ult })
              .then(function () { avisarPainel(); return Object.assign({ envio: envio }, ult); });
          });
        });
      });
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; }).then(function (x) { LENDO = false; return x; });
  }
  /* 0.91.0 · sonda de urgências (pedido do gestor de 15/12/2026): a leitura automática roda em horários fixos dos dias úteis
     (HORARIOS, horário do computador — Cuiabá), não mais a cada 2 h. Se o Chrome estava fechado num horário, roda uma vez ao abrir
     (dentro do expediente). Sem aba do PJe ou sem login, a rodada não acontece: o ícone ganha um "!" vermelho e uma notificação fixa
     oferece "Abrir PJe" e "Rodar agora" (que roda na hora, em paralelo à agenda, sem duplicar uma leitura em curso). Toda rodada
     automática, com ou sem sucesso, avisa o site (POST /api/pauta?fontes=1&batida=1): sem batida depois de um horário, o gestor é
     avisado nas Notificações do Ex Officio (api/_fontes.js › sondaAtrasada). Os mesmos horários estão em api/_fontes.js e em
     monitor.js (há teste). */
  var HORARIOS = ['08:00', '12:00', '13:30', '15:00', '16:30', '18:00'], NOTIF = 'hero-sonda-pje';
  function emMin(h) { var p = h.split(':'); return +p[0] * 60 + +p[1]; }
  function diaUtil(d) { var w = d.getDay(); return w >= 1 && w <= 5; }
  /* próximo horário depois de "agora" (Date) */
  function proximoHorario(agora) {
    agora = agora || new Date();
    for (var k = 0; k < 8; k++) {
      var d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + k);
      if (!diaUtil(d)) continue;
      for (var i = 0; i < HORARIOS.length; i++) { var m = emMin(HORARIOS[i]), a = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60); if (a > agora) return a; }
    }
    return null;
  }
  /* último horário já passado hoje (dia útil), ou null */
  function ultimoHorario(agora) {
    agora = agora || new Date(); if (!diaUtil(agora)) return null;
    var r = null; HORARIOS.forEach(function (h) { var m = emMin(h), a = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), Math.floor(m / 60), m % 60); if (a <= agora) r = a; });
    return r;
  }
  function batida(x) {
    if (typeof SITE === 'undefined') return Promise.resolve();
    return fetch(SITE + '/api/pauta?fontes=1&batida=1', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }).catch(function () {});
  }
  function marcaSonda(off) {
    try { if (typeof BADGE !== 'undefined') { BADGE.sonda = !!off; if (typeof badge === 'function') badge(); } } catch (e) {}
    return chrome.storage.local.set({ 'hero-sonda-off': off ? new Date().toISOString() : '' }).catch(function () {});
  }
  function avisarSemPje(motivo) {
    marcaSonda(true);
    try {
      chrome.notifications.create(NOTIF, { type: 'basic', iconUrl: 'icones/pje-128.png', title: 'HERO · sonda de urgências não rodou',
        message: 'O PJe 2º grau não está aberto ou logado neste Chrome (' + motivo + '). Entre no PJe e clique em Rodar agora.',
        buttons: [{ title: 'Abrir PJe' }, { title: 'Rodar agora' }], priority: 2, requireInteraction: true });
    } catch (e) {}
  }
  function semLogin(erro) { return /abra o PJe|pediu login|login|401|403|sso|não respondeu|Failed to fetch|Cannot access/i.test(String(erro || '')); }
  /* uma rodada pela agenda, pela recuperação ou pelo "Rodar agora" */
  function sondar(origem) {
    return soGestor().then(function (g) {
      if (!g) return { ok: false, erro: 'só o gestor' };
      return chrome.tabs.query({ url: 'https://pje2g.trf3.jus.br/*' }).then(function (abas) {
        if (!abas || !abas.length) {
          var pul = { em: new Date().toISOString(), motivo: 'sem aba do PJe 2º grau aberta' };
          avisarSemPje('nenhuma aba do PJe aberta');
          return chrome.storage.local.set({ 'hero-mon-pulada': pul }).then(function () { avisarPainel(); batida({ em: pul.em, ok: false, origem: origem, motivo: pul.motivo }); return { ok: false, erro: pul.motivo }; });
        }
        if (LENDO) return { ok: false, erro: 'Já estou lendo o PJe.', emCurso: true }; /* agendada e manual não se sobrepõem */
        return rondar(origem === 'manual' ? 'pedido' : 'auto').then(function (r) {
          /* o leitor devolve ok com a leitura incompleta quando o PJe recusa (401/403 da sessão vencida): sem processos, ou incompleta
             por falta de login, não é leitura feita — conta como falha, mantém o aviso e manda a batida de falha */
          var av = (r && r.avisos) || [], avLogin = av.some(function (x) { return semLogin(x); });
          var leu = !!(r && r.ok !== false && !r.erro) && (r.total || 0) > 0 && !(r.incompleto && avLogin);
          var motivo = leu ? '' : (r && r.erro) || (avLogin ? 'o PJe pediu login de novo' : (r && !(r.total > 0)) ? 'a leitura não trouxe processos' : 'falhou');
          if (leu) { marcaSonda(false); try { chrome.notifications.clear(NOTIF); } catch (e) {} }
          else if (semLogin(motivo) || avLogin || !(r && r.total > 0)) avisarSemPje('sem login ou sem resposta');
          batida({ em: new Date().toISOString(), ok: leu, origem: origem, motivo: String(motivo).slice(0, 200), total: r && r.total, entraram: r && r.entraram });
          return r;
        });
      });
    }).catch(function (e) { return { ok: false, erro: e.message || String(e) }; });
  }
  function agendar() { var a = proximoHorario(); if (a) chrome.alarms.create(ALARME, { when: a.getTime() }); }
  function recuperar() {
    /* Chrome aberto depois de um horário sem rodada (no expediente): roda uma vez */
    var u = ultimoHorario(); if (!u) return;
    var agora = new Date(), m = agora.getHours() * 60 + agora.getMinutes(); if (m > emMin(HORARIOS[HORARIOS.length - 1]) + 60) return;
    chrome.storage.local.get(['hero-mon-ultima']).then(function (o) {
      var x = o['hero-mon-ultima']; if (x && x.ok !== false && Date.parse(x.em) >= u.getTime()) return;
      sondar('recuperacao');
    }).catch(function () {});
  }
  chrome.alarms.onAlarm.addListener(function (a) { if (a.name !== ALARME) return; agendar(); sondar('agendada'); });
  chrome.runtime.onInstalled.addListener(function () { chrome.alarms.clear(ALARME).then(agendar, agendar); });
  chrome.runtime.onStartup.addListener(function () { agendar(); recuperar(); });
  /* alarme antigo (periódico, da 0.88.34) ou ausente: troca pela agenda fixa */
  chrome.alarms.get(ALARME).then(function (a) { if (!a || a.periodInMinutes) { chrome.alarms.clear(ALARME).then(agendar, agendar); } }).catch(function () {});
  chrome.storage.local.get(['hero-sonda-off']).then(function (o) { if (o['hero-sonda-off']) { try { BADGE.sonda = true; badge(); } catch (e) {} } }).catch(function () {});
  chrome.notifications.onButtonClicked.addListener(function (id, i) {
    if (id !== NOTIF) return;
    if (i === 0) chrome.tabs.create({ url: 'https://pje2g.trf3.jus.br/pje/ng2/dev.seam' });
    if (i === 1) sondar('manual');
  });
  chrome.runtime.onMessage.addListener(function (msg, rem, responder) {
    if (!msg || msg.tipo !== 'hero-sonda-rodar') return;
    sondar('manual').then(responder);
    return true;
  });
  chrome.runtime.onMessage.addListener(function (msg, rem, responder) {
    if (!msg || msg.tipo !== 'hero-mon-ler') return;
    rondar('pedido').then(responder);
    return true;
  });
  self.HeroMonPje = { rondar: rondar, sondar: sondar, diferenca: diferenca, horaUtil: horaUtil, proximoHorario: proximoHorario, ultimoHorario: ultimoHorario, HORARIOS: HORARIOS, H_INI: H_INI, H_FIM: H_FIM, ENTRADA: ENTRADA };
})();
