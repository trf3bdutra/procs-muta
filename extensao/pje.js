/* Muta · painel acompanha o processo aberto no PJe
   Lê de chrome.storage.session ("aba:<id>", gravado pelo fundo.js) o processo da aba ativa e, com
   "Acompanhar o PJe" ligado, abre o prontuário desse processo; com "Trocar de aba" ligado, a aba segue a tela do PJe
   (autos digitais → Prontuário, com a lista de documentos; tarefa com o editor → Minuta). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var br = window.MutaProntuarioBridge;
  var temChrome = !!(window.chrome && chrome.storage && chrome.storage.session && chrome.tabs);
  var PREF = 'muta-pje:seguir';
  var abaAtiva = null, ultimoPje = '', ultimaClasse = '', ultimaTarefa = '', ultimoCtxTela = '', ultimaLib = '', ultimaAutuacao={};

  var seguir = $('pje-seguir'), trocar = $('pje-aba'), PREF_ABA = 'muta-pje:aba-auto', ultimoCtx = '';
  try { seguir.checked = localStorage.getItem(PREF) !== '0'; } catch (e) {}
  try { if (trocar) trocar.checked = localStorage.getItem(PREF_ABA) !== '0'; } catch (e) {}

  /* a aba do painel acompanha a tela do PJe: autos digitais → Prontuário (e lê o painel esquerdo dos autos);
     tarefa com o editor da minuta → Minuta (e lê o editor; a Conformidade analisa a mesma leitura).
     Só troca quando o processo ou a tela mudam: depois disso a pessoa navega à vontade. */
  function porContexto(reg) {
    if (!reg || !reg.numero || !seguir.checked || !(trocar && trocar.checked) || !window.MutaAbas) return;
    var ctx = reg.ctx === 'autos' ? 'autos' : reg.ed ? 'editor' : '', k = reg.numero + '|' + ctx;
    if (!ctx || k === ultimoCtx) return;
    ultimoCtx = k;
    if (ctx === 'autos') { window.MutaAbas.ir('pront'); if (window.MutaGabinete && window.MutaGabinete.ir) window.MutaGabinete.ir('Autos'); if (window.MutaAutos) setTimeout(function () { window.MutaAutos.ler(); }, 300); }
    else { window.MutaAbas.ir('min'); if (window.MutaEditor) setTimeout(function () { window.MutaEditor.ler().catch(function () {}); }, 300); }
  }

  function mostrar(numero, texto, estado) {
    $('pje-status').textContent = texto;
    $('pje-bar').dataset.estado = estado || '';
    var indicador=document.querySelector('.hero-pje-indicator');if(indicador){indicador.title=texto;indicador.setAttribute('aria-label',texto+' · opções do PJe');}
  }
  var hostAtual='';
  function primeiroGrau(host){return /^(pje1g|pje1g-jus)\.trf3\.jus\.br$/i.test(String(host||''));}
  function aplicar(reg) {
    hostAtual=reg&&reg.host||'';
    if(primeiroGrau(hostAtual)){
      ultimoPje=reg.numero||'';ultimaAutuacao={};ultimaClasse='';ultimaTarefa='';ultimaLib='';ultimoCtxTela='referencia';ultimoCtx='';
      mostrar(ultimoPje,'PJe 1º grau: '+(ultimoPje||'sem processo identificado')+' · prontuário de 2º grau preservado','pausa');
      document.dispatchEvent(new CustomEvent('muta:referencia',{detail:{numero:ultimoPje,host:hostAtual}}));return;
    }
    document.dispatchEvent(new CustomEvent('muta:referencia',{detail:{numero:'',host:hostAtual}}));
    var numero = reg && reg.numero || '', classe = reg && reg.classe || '';
    var antigaAut=JSON.stringify(ultimaAutuacao);ultimaAutuacao={numero:numero,classe:reg&&reg.classeJudicial||'',assunto:reg&&reg.assuntoCNJ||''};
    ultimoPje = numero; ultimaClasse = classe; ultimaTarefa = reg && reg.tarefa || ''; ultimaLib = reg && reg.lib || ''; ultimoCtxTela = reg ? (reg.ctx === 'autos' ? 'autos' : reg.ed ? 'editor' : reg.ctx || '') : '';
    try { document.dispatchEvent(new CustomEvent('muta:pje', { detail: { numero: numero, classe: classe, tarefa: ultimaTarefa, ctx: ultimoCtxTela } })); } catch (e) {}
    if(antigaAut!==JSON.stringify(ultimaAutuacao))document.dispatchEvent(new CustomEvent('muta:autuacao',{detail:ultimaAutuacao}));
    if (!numero) { mostrar('', temChrome ? 'Nenhum processo aberto na aba ativa do PJe.' : 'Fora da extensão: sem leitura do PJe.', 'off'); return; }
    var atual = br.chaveAtual(), k = Muta.chaveProcesso(numero);
    var tela = reg.ctx === 'autos' ? ' · autos digitais' : reg.ed ? ' · editor da minuta' : reg.via === 'seleção na lista' ? ' · escolhido na lista' : '';
    if (seguir.checked) {
      br.abrirProcesso(numero, classe);
      mostrar(numero, 'PJe: ' + (classe ? classe + ' ' : '') + numero + tela, 'on');
      porContexto(reg);
    } else {
      mostrar(numero, 'PJe: ' + numero + (k === atual ? '' : ' · o painel não está seguindo o PJe (está noutro processo)'), k === atual ? 'on' : 'pausa');
    }
  }
  /* sem registro da aba (página recarregada, extensão atualizada): pede aos quadros que informem de novo */
  var pedidoEm = {};
  function reinformar(id) {
    if (id == null || Date.now() - (pedidoEm[id] || 0) < 5000) return;
    pedidoEm[id] = Date.now();
    try { chrome.tabs.sendMessage(id, { tipo: 'muta-reinformar' }).catch(function () {}); } catch (e) {}
  }
  function lerAba(id) {
    abaAtiva = id;
    if (id == null) { aplicar(null); return; }
    chrome.storage.session.get('aba:' + id).then(function (o) {
      if (abaAtiva !== id) return;
      var reg = o['aba:' + id];
      if (!reg || !reg.numero) reinformar(id);
      aplicar(reg);
    }).catch(function () { aplicar(null); });
  }
  function abaDaJanela() {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) { lerAba(t && t[0] ? t[0].id : null); }).catch(function () { lerAba(null); });
  }

  if (trocar) trocar.addEventListener('change', function () { try { localStorage.setItem(PREF_ABA, trocar.checked ? '1' : '0'); } catch (e) {} ultimoCtx = ''; });
  seguir.addEventListener('change', function () {
    try { localStorage.setItem(PREF, seguir.checked ? '1' : '0'); } catch (e) {}
    if (temChrome) abaDaJanela(); else aplicar(null);
  });

  window.MutaPje = {
    /* número do processo aberto na aba ativa do PJe (vazio se nenhum) */
    processo: function () { return ultimoPje; },
    classe: function () { return ultimaClasse; },
    autuacao: function(){return Object.assign({},ultimaAutuacao);},
    /* nome da tarefa aberta ("[Sessão] Aguardando a sessão") e a tela (autos, editor, tarefa, lista) */
    tarefa: function () { return ultimaTarefa; },
    /* 0.67: { ok, tot } das caixas de liberação do editor em "Aguardando a sessão", ou null */
    liberacao: function () { var m = /^(\d+)\/(\d+)$/.exec(ultimaLib); return m ? { ok: +m[1], tot: +m[2] } : null; },
    tela: function () { return ultimoCtxTela; },
    primeiroGrau: function(){return primeiroGrau(hostAtual);},
    lerReferencia: function(ref){
      if(!temChrome||!primeiroGrau(hostAtual))return Promise.reject(new Error('Abra os autos digitais do processo de referência no PJe de 1º grau.'));
      var alvo=Muta.chaveProcesso(ref);
      if(Muta.chaveProcesso(ultimoPje)!==alvo)return Promise.reject(new Error('O CNJ aberto não corresponde ao processo de referência.'));
      return chrome.tabs.query({active:true,lastFocusedWindow:true}).then(function(t){
        if(!t||!t[0])throw new Error('Nenhuma aba ativa.');
        var host='';try{host=new URL(t[0].url).hostname;}catch(e){}
        if(!primeiroGrau(host))throw new Error('A aba ativa não é do PJe de primeiro grau.');
        return chrome.tabs.sendMessage(t[0].id,{tipo:'muta-autos-referencia',referencia:ref});
      }).then(function(r){
        if(!r||r.erro)throw new Error(r&&r.erro||'Não foi possível ler a cronologia do primeiro grau.');
        if(!primeiroGrau(r.host)||Muta.chaveProcesso(r.numero)!==alvo||!Array.isArray(r.itens))throw new Error('Referência não confirmada.');
        return r;
      });
    },
    /* conteúdo de um documento dos autos (o download do próprio PJe): {fmt:'html', texto} ou {fmt:'pdf', b64} */
    lerDocumento: function (idp, id) {
      if (!temChrome) return Promise.reject(new Error('Fora da extensão: sem acesso ao PJe.'));
      return chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) {
        var x = t && t[0] ? t[0].id : abaAtiva;
        if (x == null) throw new Error('Nenhuma aba ativa.');
        return chrome.tabs.sendMessage(x, { tipo: 'muta-doc', idp: idp, id: id });
      }).then(function (r) {
        if (!r) throw new Error('A aba ativa não é a dos autos digitais do PJe.');
        if (r.erro) throw new Error(r.erro);
        return r;
      }, function (e) { throw new Error(/Receiving end|port closed|No tab/i.test(String(e && e.message)) ? 'A aba ativa não é a dos autos digitais (recarregue a página do PJe com F5 se a extensão foi atualizada).' : (e && e.message) || String(e)); });
    },
    /* abre um endereço numa aba nova (o PDF do documento, no próprio PJe) */
    abrir: function (url) { try { if (temChrome && chrome.tabs.create) return chrome.tabs.create({ url: url }); } catch (e) {} window.open(url, '_blank', 'noopener'); },
    /* texto do editor da minuta na aba do PJe (todas as molduras respondem; vale a primeira que achar um editor) */
    /* 0.83.9: minuta do acórdão (relatório, voto, ementa) lida dos Autos digitais › Documentos da aba ativa */
    lerMinutasAutos: function () {
      if (!temChrome) return Promise.reject(new Error('Fora da extensão: sem acesso ao PJe.'));
      return chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) {
        var id = t && t[0] ? t[0].id : abaAtiva; if (id == null) throw new Error('Nenhuma aba ativa.');
        return chrome.tabs.sendMessage(id, { tipo: 'muta-minutas-autos' });
      }).then(function (r) {
        if (!r) throw new Error('Abra os Autos digitais do processo na aba do PJe.');
        if (r.erro) throw new Error(r.erro); return r;
      }, function (e) { throw new Error(/Receiving end|port closed|No tab/i.test(String(e && e.message)) ? 'Abra os Autos digitais do processo na aba do PJe (e recarregue a página se a extensão foi atualizada).' : (e && e.message) || String(e)); });
    },
    lerEditor: function () {
      if (!temChrome) return Promise.reject(new Error('Fora da extensão: sem acesso ao PJe.'));
      return chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) {
        var id = t && t[0] ? t[0].id : abaAtiva;
        if (id == null) throw new Error('Nenhuma aba ativa.');
        return chrome.tabs.sendMessage(id, { tipo: 'muta-editor' });
      }).then(function (r) {
        if (!r || !r.texto) throw new Error('Nenhum editor de texto aberto na aba do PJe.');
        return r;
      }, function (e) {
        throw new Error(/Receiving end|port closed|No tab/i.test(String(e && e.message)) ? 'Nenhum editor de texto aberto na aba do PJe (abra a minuta na tarefa e, se a extensão foi atualizada, recarregue a página do PJe).' : (e && e.message) || String(e));
      });
    },
    /* insere HTML no editor do PJe, na posição do cursor (ou no fim); copia também, para colar à mão se o editor recusar */
    inserir: function (html, texto) {
      try { if (navigator.clipboard && window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texto || ''], { type: 'text/plain' }) })]).catch(function () {}); } catch (e) {}
      if (!temChrome) return Promise.reject(new Error('Fora da extensão: copiado para colar no editor.'));
      return chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) {
        var id = t && t[0] ? t[0].id : abaAtiva; if (id == null) throw new Error('Nenhuma aba ativa.');
        return chrome.tabs.sendMessage(id, { tipo: 'muta-inserir', html: html, texto: texto || '' });
      }).then(function (r) { if (!r) throw new Error('Nenhum editor aberto na aba do PJe (o texto foi copiado).'); if (r.erro) throw new Error(r.erro); return r; },
        function (e) { throw new Error(/Receiving end|port closed|No tab/i.test(String(e && e.message)) ? 'Nenhum editor aberto na aba do PJe (o texto foi copiado; recarregue o PJe com F5 se a extensão foi atualizada).' : (e && e.message) || String(e)); });
    },
    /* 0.78 · conformidade: troca (novo != null) ou seleciona trechos no editor do PJe; não salva */
    trocar: function (lista) {
      if (!temChrome) return Promise.reject(new Error('Fora da extensão: sem acesso ao editor do PJe.'));
      return chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) {
        var id = t && t[0] ? t[0].id : abaAtiva; if (id == null) throw new Error('Nenhuma aba ativa.');
        return chrome.tabs.sendMessage(id, { tipo: 'muta-trocar', lista: lista || [] });
      }).then(function (r) { if (!r) throw new Error('Nenhum editor aberto na aba do PJe.'); if (r.erro) throw new Error(r.erro); return r; },
        function (e) { throw new Error(/Receiving end|port closed|No tab/i.test(String(e && e.message)) ? 'Nenhum editor aberto na aba do PJe (recarregue o PJe com F5 se a extensão foi atualizada).' : (e && e.message) || String(e)); });
    },
    /* cronologia dos autos digitais (painel esquerdo da página dos autos): documentos com ID, tipo, descrição e data */
    lerAutos: function (tudo) {
      if(primeiroGrau(hostAtual))return Promise.reject(new Error('Use Origem → Peças vinculadas do primeiro grau para registrar documentos do processo de referência.'));
      if (!temChrome) return Promise.reject(new Error('Fora da extensão: sem acesso ao PJe.'));
      return chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(function (t) {
        var id = t && t[0] ? t[0].id : abaAtiva;
        if (id == null) throw new Error('Nenhuma aba ativa.');
        return chrome.tabs.sendMessage(id, { tipo: 'muta-autos', tudo: !!tudo });
      }).then(function (r) {
        if (!r || !r.itens) throw new Error('A aba ativa não é a dos autos digitais do PJe.');
        return r;
      }, function (e) {
        throw new Error(/Receiving end|port closed|No tab/i.test(String(e && e.message)) ? 'A aba ativa não é a dos autos digitais (ou a página foi aberta antes de instalar a extensão: recarregue com F5).' : (e && e.message) || String(e));
      });
    },
    /* escolha manual na lista de prontuários: desliga o acompanhamento para não ser desfeita */
    manual: function (chave) {
      if (seguir.checked && ultimoPje && Muta.chaveProcesso(ultimoPje) !== chave) {
        seguir.checked = false;
        try { localStorage.setItem(PREF, '0'); } catch (e) {}
        mostrar(ultimoPje, 'PJe: ' + ultimoPje + ' · o painel deixou de seguir o PJe (prontuário escolhido à mão)', 'pausa');
      }
    }
  };

  var v = $('versao'); if (v && Muta.versao) v.textContent = 'versão ' + Muta.versao;
  var z = $('lnk-zip'); if (z) z.href = Muta.SITE + '/extensao/muta-pje.zip';

  if (!temChrome) { aplicar(null); return; }
  chrome.tabs.onActivated.addListener(function (info) { lerAba(info.tabId); });
  chrome.windows && chrome.windows.onFocusChanged && chrome.windows.onFocusChanged.addListener(function (w) { if (w !== chrome.windows.WINDOW_ID_NONE) abaDaJanela(); });
  chrome.storage.onChanged.addListener(function (mud, area) {
    if (area !== 'session' || abaAtiva == null) return;
    var k = 'aba:' + abaAtiva;
    if (k in mud) aplicar(mud[k].newValue);
  });
  abaDaJanela();
})();
