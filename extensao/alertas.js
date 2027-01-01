/* Muta 0.19 · prazos, alertas e etiquetas do gabinete no painel.
   - Sino na faixa do topo: alertas da última leitura da lista de tarefas do PJe (o serviço de fundo grava em storage.session).
   - Prazos: limites de dias para os avisos e liga/desliga de selos e notificações (storage.local 'muta-prazos').
   - Etiquetas do gabinete: catálogo compartilhado (padrao/etiquetas-gabinete.json, via /api/pauta?etiquetas=1); o gestor edita.
   Nada é gravado no PJe: as etiquetas são só copiadas. */
(function () {
  'use strict';
  var E = window.MutaEtiquetas, ses = window.MutaSessao;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var SVG = function (p, n) { return '<svg viewBox="0 0 24 24" width="' + (n || 14) + '" height="' + (n || 14) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var SINO = '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>';
  var A = { cmtAvisos:null,cmtUsuario:'',cmtEm:0,cmtErro:'',cmtSeq:0,cmtPendente:null,notFiltro:'tudo', ctl: 'pz', app: [], appEm: '', cheg: [], gestor0: false, itens: [], em: '', cfg: null, cat: null, gestor: false, catErro: '', ed: null, aba: 'al', res: {}, pedindo: {} };
  var temChrome = typeof chrome !== 'undefined' && chrome.storage;

  /* ---------- dados ---------- */
  function lerAlertas() {
    if (!temChrome || !chrome.storage.session) return Promise.resolve();
    return Promise.all([chrome.storage.session.get(['muta-alertas', 'muta-app']), chrome.storage.local.get(['muta-chegadas', 'muta-gestor'])]).then(function (v) {
      var o = v[0], a = o['muta-alertas'] || {}, ap = o['muta-app'] || {}; A.itens = a.itens || []; A.em = a.em || ''; A.app = ap.eventos || []; A.appEm = ap.em || ''; A.appLidas = {}; (ap.lidas || []).forEach(function (k) { A.appLidas[k] = 1; });
      var hoje = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
      A.gestor0 = !!v[1]['muta-gestor']; A.cheg = (v[1]['muta-chegadas'] || []).filter(function (x) { return new Date(Date.parse(x.em) - 4 * 3600e3).toISOString().slice(0, 10) === hoje; });
      sino(); if (aberto()) pintar(); atualizarFontesNot();
    }).catch(function () {});
  }
  function lerCfg() {
    var base = Object.assign({}, E ? E.CFG : {});
    if (!temChrome) { A.cfg = base; return Promise.resolve(A.cfg); }
    return chrome.storage.local.get('muta-prazos').then(function (o) { A.cfg = Object.assign(base, o['muta-prazos'] || {}); return A.cfg; }).catch(function () { A.cfg = base; return base; });
  }
  function gravarCfg(c) {
    A.cfg = c;
    var p = temChrome ? chrome.storage.local.set({ 'muta-prazos': c }) : Promise.resolve();
    return p.then(avisarAbas, function () {});
  }
  function avisarAbas() {
    if (!temChrome) return;
    try { chrome.runtime.sendMessage({ tipo: 'muta-resumos-limpar' }).catch(function () {}); } catch (e) {}
    try { chrome.tabs.query({ url: 'https://frontend-pje.app.trf3.jus.br/*' }).then(function (ts) { ts.forEach(function (t) { chrome.tabs.sendMessage(t.id, { tipo: 'muta-selos-atualizar' }).catch(function () {}); }); }).catch(function () {}); } catch (e) {}
  }
  function lerCatalogo(forcar) {
    if (A.cat && !forcar) return Promise.resolve(A.cat);
    if (!ses || ses.estado().estado !== 'on') return Promise.resolve(null);
    return ses.api('/api/pauta?etiquetas=1').then(function (j) { A.cat = j.catalogo || { etiquetas: [] }; A.gestor = !!j.gestor; A.catErro = ''; return A.cat; })
      .catch(function (e) { A.catErro = e.message || 'Não foi possível ler o catálogo.'; return null; });
  }
  /* resumo de um processo (os mesmos campos dos selos da lista), para o passo Etiquetas do Roteiro */
  function chave(cnj) { return String(cnj || '').replace(/\D/g, ''); }
  function resumoJa(cnj, depois) {
    var k = chave(cnj); if (!k) return null;
    if (A.res[k]) return A.res[k];
    if (A.pedindo[k] || !ses || ses.estado().estado !== 'on') return null;
    A.pedindo[k] = 1;
    Promise.all([ses.api('/api/pauta?fichas=' + encodeURIComponent(cnj)), lerCatalogo()]).then(function (r) {
      var x = (r[0].resumos || {})[k] || {}; A.res[k] = { r: x }; delete A.pedindo[k]; if (depois) depois();
    }).catch(function (e) { A.res[k] = { erro: e.message || 'falhou' }; delete A.pedindo[k]; if (depois) depois(); });
    return null;
  }
  function esquecer(cnj) { delete A.res[chave(cnj)]; }
  /* HTML do bloco "Etiquetas do gabinete" no passo Etiquetas do Roteiro */
  function htmlRoteiro(cnj, sugeridas, depois) {
    if (!E) return '';
    var x = resumoJa(cnj, depois);
    if (!x) return '<div class="etq-cat"><div class="etq-cat-h"><b>Regras do catálogo</b><small class="muted">conferindo as regras…</small></div></div>';
    if (x.erro) return '<div class="etq-cat"><div class="etq-cat-h"><b>Regras do catálogo</b><small class="muted">' + esc(x.erro) + '</small></div></div>';
    var cat = A.cat || { etiquetas: [] }, r = Object.assign({}, x.r);
    var vivo = window.MutaEtiquetar ? window.MutaEtiquetar.atuaisTexto(cnj) : ''; /* 0.90.0: etiquetas lidas agora no PJe valem como já postas */
    var dev = E.devidas(r, cat), jaPje = E.N((r.etqPje || '') + ' ' + vivo), sug = E.N(sugeridas || '');
    if (!dev.length) return '<div class="etq-cat"><div class="etq-cat-h"><b>Regras do catálogo</b><small class="muted">nenhuma se aplica a este processo</small></div></div>';
    var falta = [];
    var chips = dev.map(function (e) {
      var n = E.N(e.nome), noPje = jaPje.indexOf(n) >= 0, naSug = sug.indexOf(n) >= 0;
      if (!noPje) falta.push(e.nome);
      var cor = /^#[0-9a-f]{3,8}$/i.test(e.cor || '') ? e.cor : '#6b7280';
      return '<span class="etq-c' + (noPje ? ' ok' : '') + '" style="--c:' + cor + '" title="' + esc((e.descricao || '') + (noPje ? ' · já está no PJe' : ' · falta no PJe')) + '"><i></i>' + esc(e.nome) +
        (noPje ? '<em>no PJe</em>' : naSug ? '<em>sugerida</em>' : '<button type="button" class="lnk" data-add="' + esc(e.nome) + '" title="Incluir nas sugeridas">+ sugerir</button>') + '</span>';
    }).join('');
    return '<div class="etq-cat"><div class="etq-cat-h"><b>Regras do catálogo</b>' + (falta.length ? '<span class="etqpje-bt">' + (window.MutaEtiquetar && window.MutaEtiquetar.vaga(cnj) ? '<button type="button" class="btn sm" data-etqpje-cnj="' + esc(cnj) + '" data-etqpje-inc="' + esc(JSON.stringify(falta)) + '" title="Incluir no PJe as que faltam (confirma antes)">Etiquetar ' + falta.length + ' no PJe</button> ' : '') + '<button type="button" class="btn line sm" data-copia="' + esc(falta.join('; ')) + '" title="Copiar as que faltam no PJe">Copiar</button></span>' : '<small class="muted">todas já estão no PJe</small>') + '</div><div class="etq-cs">' + chips + '</div></div>';
  }

  /* ---------- sino ---------- */
  function vermelhos() { return A.itens.filter(function (i) { return (i.alertas || []).some(function (a) { return a.nivel === 'al'; }); }).length; }
  function sino() {
    var b = $('tu-sino'); if (!b) return;
    var nApp = appPend().length, n = vermelhos() + nApp, t = A.itens.length;
    if(novoHeroPerfil()){var ct=b.querySelector('.tu-profile-count');if(ct){ct.textContent='';ct.hidden=true;}b.classList.remove('al','ap');b.title='Perfil';b.setAttribute('aria-expanded',String(!!aberto()));posicionarPerfil();return;}
    var count=b.querySelector('b');if(count)count.textContent=n?String(n):'';
    b.setAttribute('aria-expanded',String(!!aberto()));posicionarPerfil();
    b.classList.toggle('al', !!vermelhos()); b.classList.toggle('ap', !vermelhos() && !!nApp);
    b.title = n ? n+' registros de notificação ou alerta' : 'Notificações e alertas do gabinete';
  }
  function appPend() { return A.app.filter(function (e) { return !e.resolved && (e.nivel === 'urgente' || e.nivel === 'importante'); }); }
  function novoHeroPerfil(){return document.body.classList.contains('hero-redesign-v53');}
  function aberto() { var p = $('tu-pop'); return p && !p.hidden; }
  /* Ancoragem ao botão real, independente das linhas e da largura do header. */
  function posicionarPerfil(){
    var p=$('tu-pop'),b=$('tu-sino');if(!p||p.hidden||!b)return;
    var r=b.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight,gap=6;
    var width=Math.min(380,Math.max(0,vw-gap*2)),left=Math.max(gap,Math.min(r.right-width,vw-width-gap)),top=Math.max(gap,r.bottom+gap);
    p.style.width=width+'px';p.style.left=left+'px';p.style.top=top+'px';p.style.right='auto';p.style.maxHeight=Math.max(0,vh-top-gap)+'px';
  }
  function abrir(s) {
    var p = $('tu-pop'); if (!p) return;
    p.hidden = !s; var b=$('tu-sino');if(b)b.setAttribute('aria-expanded', s ? 'true' : 'false');
    if(s&&novoHeroPerfil()){posicionarPerfil();pintar();lerCfg().then(pintar);return;}
    if (s) { posicionarPerfil(); try { chrome.runtime.sendMessage({ tipo: 'muta-app-ler' }).catch(function () {}); } catch (e) {} Promise.all([lerAlertas(), lerCfg(), lerCatalogo(), lerCmt()]).then(pintar); pintar(); }
  }
  function quando(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function fmtCnj(k) { var d = String(k).replace(/\D/g, ''); return d.length === 20 ? d.replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/, '$1-$2.$3.$4.$5.$6') : k; }

  function pintar() {
    var p = $('tu-pop'); if (!p) return;
    var q=ses&&ses.estado?ses.estado():{},on=q.estado==='on',gst=on&&q.gestor;
    var cm = A.cmt && !A.cmt.fora && !A.cmt.erro, nCm = cm ? (A.cmt.assinatura || []).length + (A.cmt.duvidas || []).length : 0;
    /* 0.49: o quadro do Desembargador (para assinar e dúvidas) saiu do sino para a aba Deliberações */
    var abas = [['al', 'PJe'], ['app', 'Gabinete'], ['ver', 'Versão']]; if(A.aba==='not')A.aba='app';   /* 0.73.5: as Chegadas (gestor) ficam dentro de PJe */
    A.gst = gst;   /* 0.48: Prazos e Etiquetas saíram do sino para a aba Controle (só o gestor) */
    if (A.aba === 'cm') A.aba = 'al';
    if (A.aba === 'ch') A.aba = 'al';
    if (A.aba === 'pz' || A.aba === 'et') A.aba = 'al';
    var site=(window.Muta&&window.Muta.SITE)||'https://www.gabinete-cmt.com';
    var h='<header class="tu-profile-panel-head"><div class="tu-profile-panel-id"><b>'+esc(on?q.usuario:'HERO18810')+'</b><small>'+(novoHeroPerfil()?'Perfil':'Notificações')+(gst?' · Gestão':'')+'</small></div><div class="tu-profile-panel-actions">'+(on&&window.MutaGabinete&&window.MutaGabinete.cnj()?'<button type="button" data-ap-refresh title="Atualizar prontuário" aria-label="Atualizar prontuário">'+SVG('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',14)+'</button>':'')+('<button type="button" data-ap-ajustes title="Configurações" aria-label="Configurações">'+SVG('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',14)+'</button>')+(on?'<a href="'+esc(site)+'/" target="_blank" rel="noopener noreferrer" title="Abrir Office">'+SVG('<path d="M14 4h6v6M20 4 10 14M19 14v5H5V5h5"/>',13)+'<span>Office</span></a><button type="button" data-ap-sair title="Sair da conta">'+SVG('<path d="M15 4h4v16h-4M10 17l-5-5 5-5M5 12h11"/>',13)+'<span>Sair</span></button>':'')+'<button type="button" class="ap-x" data-ap-x title="Fechar" aria-label="Fechar">×</button></div></header>';
    /* 0.84.3 · balão do perfil no padrão do Ex Officio: avatar, nome e papel; Office e Sair; os Ajustes à vista, com explicação */
    if(novoHeroPerfil()){
      var foco=document.activeElement&&p.contains(document.activeElement)?document.activeElement:null,fsel='',rol=p.scrollTop;
      if(foco&&foco.dataset&&foco.dataset.aj)fsel='[data-aj="'+foco.dataset.aj+'"]'+(foco.type==='radio'?'[value="'+foco.value+'"]':'');
      else if(foco&&foco.attributes){['data-aj-reset','data-aj-ctl','data-ap-x','data-ap-sair'].forEach(function(k){if(!fsel&&foco.hasAttribute(k))fsel='['+k+']';});}
      p.classList.add('hero-balao');
      p.innerHTML=pCabecalho(q,on,gst,site)+'<div class="hb-corpo">'+pAjustes()+'</div><footer class="hb-rodape">'+pVersao()+'</footer>';
      p.scrollTop=rol;posicionarPerfil();
      if(fsel){var nf=p.querySelector(fsel);if(nf)try{nf.focus({preventScroll:true});}catch(e){}}
      return;
    }
    if(podeCmt()){var mg=window.MutaGestao,n=mg&&mg.naoLidas?mg.naoLidas():null;h+='<div class="hero-profile-not-link"><button type="button" data-ap-not>Notificações'+(n==null?'': ' · '+n+' não lidas')+' ↗</button></div>';}
    h += '<div class="ap-t" role="tablist">' + abas.map(function (a) { return '<button type="button" role="tab" class="ap-tab-' + a[0] + '" data-ap="' + a[0] + '" aria-selected="' + (A.aba === a[0]) + '">' + a[1] + (a[0] === 'al' && (A.itens.length + (gst ? A.cheg.length : 0)) ? ' <i>' + (A.itens.length + (gst ? A.cheg.length : 0)) + '</i>' : a[0] === 'app' && appPend().length ? ' <i>' + appPend().length + '</i>' : a[0] === 'ch' && A.cheg.length ? ' <i>' + A.cheg.length + '</i>' : a[0] === 'cm' && nCm ? ' <i>' + nCm + '</i>' : '') + '</button>'; }).join('') +
      '</div>';
    h += '<div class="ap-c">' + (A.aba === 'cm' ? '<div id="ap-cmt">' + (window.MutaCmt ? window.MutaCmt.html(A.cmt) : '') + '</div>' : A.aba === 'not' ? pNotificacoesCmt() : A.aba === 'al' ? pAlertas() : A.aba === 'app' ? pApp() : A.aba === 'ch' ? pChegadas() : pVersao()) + '</div>' + pAjustes();
    p.innerHTML = h;posicionarPerfil();
    var bx = $('ap-cmt');
    if (bx && window.MutaCmt) { window.MutaCmt.css(document); window.MutaCmt.bind(bx, function (m) { return chrome.runtime.sendMessage(m); }, function (v) { if (v) A.cmt = v; pintar(); }); }
  }
  /* 0.48: aba Controle (só o gestor) — Prazos e Etiquetas, antes no sino */
  function ehGestor() { return !!(A.gestor0 || (ses && ses.estado().gestor)); }
  function pintarCtl() {
    var c = $('ctl-app'); if (!c) return;
    if (!ehGestor()) { c.innerHTML = '<p class="muted ap-v">O Controle é só do gestor.</p>'; return; }
    var t = function (k, r, d) { return '<button type="button" role="tab" data-ctl="' + k + '" aria-selected="' + (A.ctl === k) + '">' + r + '<small>' + d + '</small></button>'; };
    c.innerHTML = '<div class="ctl-h"><b>Controle</b><small class="muted">prazos dos avisos e catálogo de etiquetas do gabinete</small></div>' +
      '<div class="seg pmodos ctl-modos" role="tablist" aria-label="Parte do Controle">' + t('pz', 'Prazos', 'avisos e notificações') + t('et', 'Etiquetas', 'catálogo e tipos do PJe') + '</div>' +
      '<div class="ap-c ctl-c">' + (A.ctl === 'et' ? pEtiquetas() : pPrazos()) + '</div>';
  }
  function tudo() { pintar(); pintarCtl(); }
  function controle() { pintarCtl(); Promise.all([lerAlertas(), lerCfg(), lerCatalogo(), lerCmt()]).then(pintarCtl); }
  function lerCmt(forcar) {
    if (!temChrome) return Promise.resolve();
    return chrome.runtime.sendMessage({ tipo: 'muta-cmt', forcar: !!forcar }).then(function (v) { A.cmt = v || null; /* 0.49: sem aba do Desembargador no sino */ }, function () {});
  }
  /* CMT: consulta autenticada, separada dos avisos locais. Nunca reaproveita dados de outra conta. */
  function podeCmt(){var q=ses&&ses.estado?ses.estado():{};return q.estado==='on'&&!!(q.gestor||q.perfil==='desembargador');}
  function usuarioCmt(){var q=ses&&ses.estado?ses.estado():{};return podeCmt()?String(q.usuario||''):'';}
  function avisosCmt(){return usuarioCmt()&&A.cmtUsuario===usuarioCmt()&&Array.isArray(A.cmtAvisos)?A.cmtAvisos:[];}
  function limparCmt(){A.cmtSeq++;A.cmtUsuario='';A.cmtAvisos=null;A.cmtEm=0;A.cmtPendente=null;A.cmtErro='';A.notFiltro='tudo';}
  function lerAvisosCmt(forcar){
    var u=usuarioCmt();if(!u){limparCmt();return Promise.resolve();}
    if(A.cmtUsuario!==u){limparCmt();A.cmtUsuario=u;}
    if(A.cmtPendente)return A.cmtPendente;
    if(!forcar&&A.cmtEm&&Date.now()-A.cmtEm<60000)return Promise.resolve();
    var seq=++A.cmtSeq;
    A.cmtPendente=ses.api('/api/painel?cmt=1').then(function(j){
      if(seq!==A.cmtSeq||u!==usuarioCmt())return;
      A.cmtAvisos=Array.isArray(j.notificacoes)?j.notificacoes:[];A.cmtEm=Date.now();A.cmtErro='';
    }).catch(function(e){if(seq===A.cmtSeq&&u===usuarioCmt())A.cmtErro='Não foi possível atualizar as notificações.';}).finally(function(){if(seq===A.cmtSeq){A.cmtPendente=null;sino();if(aberto())pintar();}});
    return A.cmtPendente;
  }
  var CATS_NOT=[['tudo','Tudo'],['equipe','Equipe'],['sessao','Sessões'],['sustentacao','Sustentações'],['pedidos','Dúvidas e pedidos'],['assinatura','Assinatura'],['urgencia','Urgências']];
  function categoriaNot(n){var t=String(n.tipo||'').toLowerCase();if(t==='duvida'||t==='pedido')return 'pedidos';if(t==='comunicado'||t==='equipe')return 'equipe';if(/sessao|pauta/.test(t))return 'sessao';return t;}
  function pNotificacoesCmt(){
    var L=avisosCmt().slice().sort(function(a,b){return String(b.em||'').localeCompare(String(a.em||''));});
    var f=A.notFiltro, v=L.filter(function(n){return f==='tudo'||categoriaNot(n)===f;});
    var h='<section class="hero-cmt-not"><header><div><b>Notificações</b><small>'+L.length+' avisos do CMT</small></div><button type="button" class="lnk" data-not-refresh>Atualizar</button></header>';
    h+='<div class="hero-not-cats" role="group" aria-label="Categorias de notificações">'+CATS_NOT.map(function(c){return '<button type="button" data-not-cat="'+c[0]+'" aria-pressed="'+(f===c[0])+'">'+esc(c[1])+' <b>'+(c[0]==='tudo'?L.length:L.filter(function(n){return categoriaNot(n)===c[0];}).length)+'</b></button>';}).join('')+'</div>';
    if(A.cmtErro)h+='<p class="ap-v err">'+esc(A.cmtErro)+(A.cmtEm?' · exibindo última leitura.':'')+'</p>';
    if(A.cmtAvisos===null&&!A.cmtErro)return h+'<p class="ap-v muted">Lendo notificações do CMT…</p></section>';
    var dia='';v.forEach(function(n){
      var d=String(n.em||'').slice(0,10),cat=categoriaNot(n),nome=(CATS_NOT.find(function(c){return c[0]===cat;})||['','Aviso'])[1],cnj=String(n.numero||n.cnj||'');
      if(d!==dia||!dia){dia=d||'sem-data';var hoje=new Date(Date.now()-4*3600e3).toISOString().slice(0,10);h+='<h4 class="hero-not-dia">'+esc(d===hoje?'Hoje':/^\d{4}-\d{2}-\d{2}$/.test(d)?d.split('-').reverse().join('/'):'Sem data informada')+'</h4>';}
      h+='<article class="hero-not-item" data-category="'+esc(cat)+'"><div class="hero-not-meta"><span>'+esc(nome)+'</span><small>'+esc(quando(n.em))+'</small></div><b>'+esc(n.titulo||nome)+'</b>'+(n.de?'<small>'+esc(n.de)+'</small>':'')+(n.texto?'<p>'+esc(n.texto)+'</p>':'')+((n.advogado||n.parte)?'<p>'+esc([n.advogado,n.oab?'OAB '+n.oab:'',n.parte].filter(Boolean).join(' · '))+'</p>':'')+'<div class="hero-not-actions">'+(cnj?'<button type="button" class="ap-k" data-ap-abrir="'+esc(cnj)+'">'+esc(fmtCnj(cnj))+'</button><button type="button" class="lnk" data-ap-cnj="'+esc(cnj)+'">Copiar</button>':'')+(n.sessao?'<span>Sessão '+esc(String(n.sessao).slice(0,10).split('-').reverse().join('/'))+'</span>':'')+(n.item?'<span>Item '+esc(n.item)+'</span>':'')+(n.aVincular?'<span>A vincular</span>':'')+'</div></article>';
    });
    return h+(!v.length?'<p class="muted ap-v">Nenhuma notificação nesta categoria.</p>':'')+'</section>';
  }
  /* PJe = chegadas de hoje (só o gestor) + alertas da lista */
  function pAlertas() { return (A.gst ? (A.cheg.length ? '<section class="ap-sec ap-sec-ch"><h4 class="ap-sh">Chegadas de hoje <i>' + A.cheg.length + '</i></h4>' + pChegadas() + '</section>' : '<h4 class="ap-sh ap-sh0">Chegadas de hoje <small>nenhuma ainda</small></h4>') + '<h4 class="ap-sh">Alertas da lista</h4>' : '') + pAlertas0(); }
  /* 0.73.6: alertas da lista agrupados pelo que pedem — urgência, intercorrência e pendência por processo, no alto;
     tempo na tarefa resumido por tarefa (quantos, o mais antigo), com a lista recolhida. Filtro por tipo; número abre o prontuário. */
  var TIPOS_AL = [['urg', 'Urgência não apreciada'], ['ic', 'Intercorrências'], ['pend', 'Pendências'], ['tarefa', 'Tempo na tarefa']];
  function pAlertas0() {
    if (!A.itens.length) return '<p class="muted ap-v">Nenhum alerta. Os alertas surgem quando a lista de tarefas do PJe é aberta com o HERO18810 ligado.</p>';
    var G = {}; TIPOS_AL.forEach(function (t) { G[t[0]] = []; });
    A.itens.forEach(function (i) { (i.alertas || []).forEach(function (a) { var k = G[a.k] ? a.k : 'pend'; G[k].push({ i: i, a: a }); }); });
    var f = A.filtroAl && G[A.filtroAl] && G[A.filtroAl].length ? A.filtroAl : '';
    var chips = TIPOS_AL.filter(function (t) { return G[t[0]].length; }).map(function (t) {
      var al = G[t[0]].filter(function (x) { return x.a.nivel === 'al'; }).length;
      return '<button type="button" class="ap-fl' + (al ? ' al' : '') + '" data-ap-fl="' + t[0] + '" aria-pressed="' + (f === t[0]) + '">' + t[1] + ' <b>' + G[t[0]].length + '</b></button>';
    }).join('');
    var lin = function (x, txt) { var i = x.i; return '<li class="ap-r ' + (x.a.nivel === 'al' ? 'al' : 'av') + '"><span class="ap-rh"><button type="button" class="ap-k" data-ap-cnj="' + esc(fmtCnj(i.k)) + '" title="Copiar o número">' + esc(fmtCnj(i.k)) + '</button>' +
      '<button type="button" class="ap-abrir" data-ap-abrir="' + esc(i.k) + '" title="Abrir o prontuário">abrir</button><small>' + esc([i.etapa, i.servidor].filter(Boolean).join(' · ')) + '</small></span>' + (txt ? '<span class="ap-rt">' + esc(txt) + '</span>' : '') + '</li>'; };
    var porProc = function (k) { return G[k].slice().sort(function (a, b) { return (b.a.nivel === 'al') - (a.a.nivel === 'al'); }).map(function (x) { return lin(x, x.a.t); }).join(''); };
    var h = '<small class="muted ap-em">Leitura da lista em ' + esc(quando(A.em)) + ' · ' + A.itens.length + ' processo' + (A.itens.length === 1 ? '' : 's') + ' com alerta</small><div class="ap-fls">' + chips + '</div>';
    ['urg', 'ic', 'pend'].forEach(function (k) { if (G[k].length && (!f || f === k)) h += '<h5 class="ap-gh">' + TIPOS_AL.filter(function (t) { return t[0] === k; })[0][1] + '</h5><ul class="ap-rl">' + porProc(k) + '</ul>'; });
    if (G.tarefa.length && (!f || f === 'tarefa')) {
      var T = {}; G.tarefa.forEach(function (x) { var m = /^(\d+) dias na tarefa ?(.*)$/.exec(x.a.t) || [0, 0, '']; var t = m[2] || 'Tarefa sem nome'; (T[t] = T[t] || []).push({ x: x, d: +m[1] }); });
      h += '<h5 class="ap-gh">Tempo na tarefa</h5>' + Object.keys(T).sort(function (a, b) { return T[b].length - T[a].length; }).map(function (t) {
        var L = T[t].sort(function (a, b) { return b.d - a.d; }), al = L.filter(function (y) { return y.x.a.nivel === 'al'; }).length;
        return '<details class="ap-tg"' + (f === 'tarefa' ? ' open' : '') + '><summary><b>' + esc(t) + '</b><span>' + L.length + ' processo' + (L.length === 1 ? '' : 's') + ' · mais antigo ' + L[0].d + ' d' + (al ? ' · <i>' + al + ' acima do dobro do prazo</i>' : '') + '</span></summary><ul class="ap-rl">' +
          L.map(function (y) { return lin(y.x, y.d + ' dias'); }).join('') + '</ul></details>';
      }).join('');
    }
    return h;
  }
  function pApp() {
    if (!A.app.length) return '<p class="muted ap-v">Sem avisos do app do gabinete' + (A.appEm ? '' : ' (entre no painel para recebê-los)') + '.</p>';
    return '<small class="muted ap-em">App do gabinete · ' + esc(quando(A.appEm)) + '</small><ul class="ap-l">' + A.app.slice(0, 40).map(function (e) {
      var pje = e.origem === 'pje';
      return '<li class="org-' + (pje ? 'pje' : 'app') + (e.resolved || (A.appLidas && A.appLidas[e.id + '|' + e.time]) ? ' lido' : '') + '"><div class="ap-h"><i class="ap-org ' + (pje ? 'pje' : 'app') + '">' + (pje ? 'PJe' : 'App') + '</i><b class="ap-ti">' + esc(e.title || '') + '</b></div>' +
        '<div class="ap-ms">' + esc(e.message || '') + '</div><small class="muted">' + esc(quando(e.time)) + (e.user ? ' · ' + esc(e.user) : '') + (e.nivel && e.nivel !== 'info' ? ' · <span class="ap-nv ' + esc(e.nivel) + '">' + esc(e.nivel) + '</span>' : '') +
        (e.numero ? ' · <button type="button" class="ap-k" data-ap-cnj="' + esc(e.numero) + '">' + esc(e.numero) + '</button>' : '') + '</small></li>';
    }).join('') + '</ul><a class="lnk" target="_blank" rel="noopener" href="https://www.gabinete-cmt.com/">Abrir o app</a>';
  }
  function pChegadas() {
    var U = A.cheg.filter(function (x) { return x.urg; });
    var lk = temChrome && chrome.runtime.getURL ? chrome.runtime.getURL('relatorio.html') : '#';
    return '<small class="muted ap-em">Hoje: ' + A.cheg.length + ' chegada' + (A.cheg.length === 1 ? '' : 's') + (U.length ? ' · ' + U.length + ' com urgência' : '') + ' · vistas na lista do PJe</small>' +
      (A.cheg.length ? '<ul class="ap-l">' + A.cheg.slice().sort(function (a, b) { return b.urg - a.urg; }).map(function (x) {
        return '<li class="org-pje"><div class="ap-h"><i class="ap-org pje">PJe</i><button type="button" class="ap-k" data-ap-cnj="' + esc(fmtCnj(x.k)) + '">' + esc(fmtCnj(x.k)) + '</button><small>' + esc(quando(x.em)) + '</small></div>' +
          '<div class="ap-as">' + (x.urg ? '<span class="ap-a al">Urgente: ' + esc(x.motivos.join(', ')) + '</span>' : (x.motivos || []).length ? '<span class="ap-a av">' + esc(x.motivos.join(', ')) + '</span>' : '') + (x.tarefa ? '<span class="ap-a">' + esc(x.tarefa) + '</span>' : '') + '</div></li>';
      }).join('') + '</ul>' : '<p class="muted ap-v">Nenhuma chegada vista hoje.</p>') +
      '<a class="lnk" target="_blank" href="' + lk + '">Relatório completo do dia</a>';
  }
  function pPrazos() {
    var c = A.cfg || (E ? E.CFG : {});
    var num = function (k, r, d) { return '<label class="ap-f"><span>' + r + '</span><input type="number" min="1" max="999" data-pz="' + k + '" value="' + esc(c[k]) + '"><small>' + d + '</small></label>'; };
    var lig = function (k, r, d) { return '<label class="ap-f ap-s"><input type="checkbox" data-pz="' + k + '"' + (c[k] !== false ? ' checked' : '') + '><span>' + r + '</span><small>' + d + '</small></label>'; };
    return num('urgDias', 'Urgência não apreciada', 'dias até o alerta vermelho') +
      num('tarefaDias', 'Tempo na tarefa', 'dias até o aviso (vermelho no dobro)') +
      '<small class="muted ap-v">Tela do PJe, etiquetas personalizadas e avisos de cada pessoa ficam em Perfil › Ajustes.</small>' +
      (A.gestor0 || (ses && ses.estado().gestor) ? lig('chegadas', 'Chegadas com urgência ou liminar (só gestor)', 'processo novo na lista do PJe com pedido urgente avisa na hora; os demais só entram no relatório') +
        lig('relatorio', 'Relatório de chegadas no fim do dia', 'notificação com o total do dia, que abre o relatório') +
        '<label class="ap-f"><span>Hora do relatório</span><input type="time" data-pz="relHora" value="' + esc(c.relHora || '18:00') + '"><small>todo dia, neste navegador</small></label>' : '') +
      '<small class="muted ap-v">Vale só neste navegador.</small>';
  }
  function pEtiquetas() {
    if (!ses || ses.estado().estado !== 'on') return '<p class="muted ap-v">Entre no painel para ver o catálogo.</p>';
    if (A.catErro) return '<p class="ap-v err">' + esc(A.catErro) + '</p>';
    if (!A.cat) return '<p class="muted ap-v">Carregando…</p>';
    var cats = (A.cat.categorias && A.cat.categorias.length) ? A.cat.categorias : (E ? E.CATEGORIAS : []);
    if (A.edCat) return pTiposEd();
    var tipos = '<div class="ap-ti2"><b>Tipos de etiqueta do PJe</b><small class="muted">redesenho dos cartões da lista, para toda a equipe</small></div><div class="ap-tps">' + cats.map(function (c) {
      return '<span class="hx hx-' + esc(c.estilo || 'suave') + '" style="--hc:' + esc(c.cor) + '" title="' + esc(c.re) + '">' + (E && E.svg ? E.svg(c.icone, 10) : '') + esc(c.nome) + '</span>';
    }).join('') + '</div>' + (A.gestor ? '<button type="button" class="btn sm" data-ap-edcat>Editar tipos e cores</button>' : '') + '<hr class="ap-hr">';
    var L = A.ed || A.cat.etiquetas || [];
    if (!A.ed) {
      return tipos + '<small class="muted ap-em">' + L.length + ' etiqueta' + (L.length === 1 ? '' : 's') + (A.cat.atualizadoPor ? ' · por ' + esc(A.cat.atualizadoPor) : '') + (A.cat.atualizadoEm ? ' em ' + esc(quando(A.cat.atualizadoEm)) : '') + '</small>' +
        '<ul class="ap-e">' + L.map(function (e) {
          return '<li><span class="etq-c" style="--c:' + esc(e.cor || '#6b7280') + '"><i></i>' + esc(e.nome) + '</span><small>' + esc(e.descricao || '') + '</small><code>' + esc(regra(e)) + '</code></li>';
        }).join('') + '</ul>' + (A.gestor ? '<button type="button" class="btn sm" data-ap-ed>Editar o catálogo</button>' : '<small class="muted ap-v">Só o gestor altera o catálogo.</small>');
    }
    var sel = function (L2, v, at) { return '<select ' + at + '>' + L2.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
    return '<div class="ap-ed">' + L.map(function (e, i) {
      return '<fieldset data-e="' + i + '"><div class="ap-er"><input type="color" data-ef="cor" value="' + esc(/^#[0-9a-f]{6}$/i.test(e.cor || '') ? e.cor : '#6b7280') + '" title="Cor"><input type="text" data-ef="nome" value="' + esc(e.nome) + '" placeholder="Nome como no PJe"><button type="button" class="sn-x" data-e-x="' + i + '" title="Excluir a etiqueta" aria-label="Excluir">×</button></div>' +
        '<input type="text" data-ef="descricao" value="' + esc(e.descricao || '') + '" placeholder="Para que serve">' +
        (e.quando || []).map(function (q, j) {
          return '<div class="ap-q" data-q="' + j + '">' + sel(E.CAMPOS, q.campo, 'data-qf="campo"') + sel(E.OPS, q.op, 'data-qf="op"') + (q.op === 'tem' || q.op === 'vazio' ? '' : '<input type="text" data-qf="valor" value="' + esc(q.valor == null ? '' : q.valor) + '">') + '<button type="button" class="sn-x" data-q-x="' + i + ':' + j + '" title="Excluir a condição" aria-label="Excluir">×</button></div>';
        }).join('') + ((e.quando || []).length < 6 ? '<button type="button" class="lnk" data-q-add="' + i + '">+ condição (todas devem valer)</button>' : '') + '</fieldset>';
    }).join('') + '<div class="ap-eb"><button type="button" class="lnk" data-e-add>+ etiqueta</button><span><button type="button" class="lnk" data-ap-cancelar>cancelar</button><button type="button" class="btn solid sm" data-ap-gravar>Gravar catálogo</button></span></div><small class="ap-msg" id="ap-msg"></small></div>';
  }
  function pTiposEd() {
    var opt = function (v) { return [['solido', 'sólido'], ['suave', 'suave'], ['contorno', 'contorno']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join(''); };
    return '<div class="ap-ed"><small class="muted">Vale a primeira expressão que combinar com o nome da etiqueta (sem distinção de maiúsculas). O último tipo (".") pega o resto.</small>' + A.edCat.map(function (c, i) {
      return '<fieldset data-c="' + i + '"><div class="ap-er"><input type="color" data-cf="cor" value="' + esc(c.cor) + '" title="Cor"><input type="text" data-cf="icone" value="' + esc(c.icone || '') + '" maxlength="2" class="ap-ic" title="Ícone (até 2 caracteres)"><input type="text" data-cf="nome" value="' + esc(c.nome) + '" placeholder="Nome do tipo"><select data-cf="estilo">' + opt(c.estilo) + '</select><button type="button" class="sn-x" data-c-x="' + i + '" title="Excluir o tipo" aria-label="Excluir">×</button></div>' +
        '<input type="text" data-cf="re" value="' + esc(c.re) + '" placeholder="expressão: liminar|tutela|urgen"><span class="hx hx-' + esc(c.estilo) + '" style="--hc:' + esc(c.cor) + '">' + (E && E.svg ? E.svg(c.icone, 10) : '') + esc(c.nome || 'prévia') + '</span></fieldset>';
    }).join('') + '<div class="ap-eb"><button type="button" class="lnk" data-c-add>+ tipo</button><span><button type="button" class="lnk" data-ap-cancelar>cancelar</button><button type="button" class="btn solid sm" data-ap-gravarcat>Gravar tipos</button></span></div><small class="ap-msg" id="ap-msg"></small></div>';
  }
  function colherCat() {
    var p = $('ctl-app'); if (!p || !A.edCat) return;
    Array.prototype.forEach.call(p.querySelectorAll('fieldset[data-c]'), function (f) { var c = A.edCat[Number(f.dataset.c)]; if (!c) return; Array.prototype.forEach.call(f.querySelectorAll('[data-cf]'), function (i) { c[i.dataset.cf] = i.value; }); });
  }
  function regra(e) {
    var C = {}, O = {}; (E ? E.CAMPOS : []).forEach(function (c) { C[c[0]] = c[1]; }); (E ? E.OPS : []).forEach(function (o) { O[o[0]] = o[1]; });
    return (e.quando || []).map(function (q) { return (C[q.campo] || q.campo) + ' ' + (O[q.op] || q.op) + (q.op === 'tem' || q.op === 'vazio' ? '' : ' "' + q.valor + '"'); }).join(' e ') || 'sem condição (não é sugerida)';
  }
  /* lê o formulário do editor para A.ed */
  function colher() {
    var p = $('ctl-app'); if (!p || !A.ed) return;
    Array.prototype.forEach.call(p.querySelectorAll('fieldset[data-e]'), function (f) {
      var e = A.ed[Number(f.dataset.e)]; if (!e) return;
      Array.prototype.forEach.call(f.querySelectorAll('[data-ef]'), function (i) { e[i.dataset.ef] = i.value; });
      Array.prototype.forEach.call(f.querySelectorAll('.ap-q'), function (d) { var q = e.quando[Number(d.dataset.q)]; if (!q) return; Array.prototype.forEach.call(d.querySelectorAll('[data-qf]'), function (i) { q[i.dataset.qf] = i.dataset.qf === 'valor' && q.op === 'maior' ? Number(i.value) || 0 : i.value; }); });
    });
  }

  /* ---------- eventos ---------- */
  function montar() {
    var t0=$('topo-u');if(!t0||$('tu-pop'))return;
    var p=document.createElement('div');p.id='tu-pop';p.className='tu-pop tu-profile-pop';p.hidden=true;p.setAttribute('role','dialog');p.setAttribute('aria-label',novoHeroPerfil()?'Perfil':'Perfil e notificações');document.body.appendChild(p);
    window.addEventListener('resize',posicionarPerfil);
    window.addEventListener('scroll',function(e){if(aberto()&&(!(e.target instanceof Node)||!p.contains(e.target)))posicionarPerfil();},true);
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(posicionarPerfil).observe(t0);
    t0.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#tu-sino');if(!b)return;e.stopPropagation();abrir(!aberto());});
    document.addEventListener('click',function(e){var b=$('tu-sino');if(aberto()&&!p.contains(e.target)&&!(b&&b.contains(e.target)))abrir(false);});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&aberto()){abrir(false);var b=$('tu-sino');if(b)b.focus();}});
    var ctl = $('ctl-app');
    p.addEventListener('click', clique); p.addEventListener('change', mudou);
    if (ctl) { ctl.addEventListener('click', clique); ctl.addEventListener('change', mudou); }
    if (temChrome && chrome.storage.onChanged) chrome.storage.onChanged.addListener(function (ch, area) { if ((area === 'session' && (ch['muta-alertas'] || ch['muta-app'])) || (area === 'local' && ch['muta-chegadas'])) lerAlertas(); });
    lerAlertas(); lerCfg(); iniciarVersao();if(podeCmt())A.aba='app';
    if (ses && ses.ouvir) ses.ouvir(function () { abrir(false); limparCmt(); A.aba=podeCmt()?'app':'al'; A.cat = null; A.res = {}; sino(); var c0 = $('ctl-app'); if (c0 && c0.offsetParent) controle(); });
  }
  /* cliques do sino e da aba Controle (o mesmo conjunto de botões) */
  function clique(e) {
      e.stopPropagation(); /* o conteúdo é redesenhado no clique: o documento não deve tomá-lo por clique de fora */
      var x = e.target.closest('button'); if (!x) return;
      if(x.hasAttribute('data-ap-not')){abrir(false);if(window.MutaAbas)window.MutaAbas.ir('del');return;}
      if(x.dataset.notCat){A.notFiltro=x.dataset.notCat;pintar();return;}
      if(x.hasAttribute('data-not-refresh')){lerAvisosCmt(true);return;}
      if (x.dataset.ap) { colher(); A.aba = x.dataset.ap; pintar(); return; }
      if (x.dataset.ctl) { colher(); colherCat(); A.ctl = x.dataset.ctl; pintarCtl(); return; }
      if (x.hasAttribute('data-ap-x')) { abrir(false); return; }
      if(x.hasAttribute('data-ap-refresh')){var gb=window.MutaGabinete;if(gb&&gb.cnj&&gb.cnj()){abrir(false);Promise.resolve().then(function(){return gb.gravarPendente();}).catch(function(){}).then(function(){return gb.recarregar();});}return;}
      if(x.hasAttribute('data-ap-ajustes')){var dj=$('ap-aj');A.ajAberto=!(dj&&dj.open);A.ajFoco=A.ajAberto;pintar();return;}
      if(x.hasAttribute('data-aj-ctl')){abrir(false);if(window.MutaAbas)window.MutaAbas.ir('ctl');return;}
      if(x.hasAttribute('data-aj-reset')){if(!A.ajReset){A.ajReset=true;pintar();return;}A.ajReset=false;ajRestaurar();return;}
      if(x.dataset.apVc){if(window.MutaPerfil&&MutaPerfil.verComo)MutaPerfil.verComo(x.dataset.apVc==='desenvolvedor'?'':x.dataset.apVc);pintar();try{document.dispatchEvent(new CustomEvent('hero:vercomo'));}catch(e){}return;}
      if(x.hasAttribute('data-ap-sair')){abrir(false);var u=ses&&ses.estado?ses.estado():null;if(u&&u.estado==='on'){var gb=window.MutaGabinete;Promise.resolve().then(function(){return gb&&gb.gravarPendente?gb.gravarPendente():null;}).catch(function(){}).then(function(){return ses.sair();});}return;}
      if (x.dataset.apFl) { A.filtroAl = A.filtroAl === x.dataset.apFl ? '' : x.dataset.apFl; pintar(); return; }
      if (x.dataset.apAbrir) { var BR = window.MutaProntuarioBridge; abrir(false); if (window.MutaAbas) window.MutaAbas.ir('pront'); if (BR && BR.abrirProcesso) BR.abrirProcesso(x.dataset.apAbrir); return; }
      if (x.dataset.apCnj) { try { navigator.clipboard.writeText(x.dataset.apCnj).then(function () { var o = x.textContent; x.textContent = 'Copiado'; setTimeout(function () { x.textContent = o; }, 1000); }); } catch (er) {} return; }
      if (x.hasAttribute('data-ap-ed')) { A.ed = JSON.parse(JSON.stringify(A.cat.etiquetas || [])); tudo(); return; }
      if (x.hasAttribute('data-ap-cancelar')) { A.ed = null; A.edCat = null; tudo(); return; }
      if (x.hasAttribute('data-ap-edcat')) { var base = (A.cat.categorias && A.cat.categorias.length) ? A.cat.categorias : (E ? E.CATEGORIAS : []); A.edCat = JSON.parse(JSON.stringify(base)); tudo(); return; }
      if (x.hasAttribute('data-c-add')) { colherCat(); A.edCat.splice(Math.max(0, A.edCat.length - 1), 0, { id: '', nome: '', re: '', cor: '#546e7a', estilo: 'suave', icone: '' }); tudo(); return; }
      if (x.dataset.cX != null) { colherCat(); A.edCat.splice(Number(x.dataset.cX), 1); tudo(); return; }
      if (x.hasAttribute('data-ap-gravarcat')) {
        colherCat(); var m2 = $('ap-msg');
        var bad = A.edCat.filter(function (c) { try { new RegExp(c.re, 'i'); return !c.nome || !c.re; } catch (e) { return true; } });
        if (bad.length) { if (m2) { m2.textContent = 'Confira nome e expressão de: ' + bad.map(function (c) { return c.nome || '(sem nome)'; }).join(', '); m2.className = 'ap-msg err'; } return; }
        x.disabled = true; if (m2) { m2.textContent = 'Gravando…'; m2.className = 'ap-msg'; }
        ses.api('/api/pauta?etiquetas=1', { method: 'POST', body: JSON.stringify({ etiquetas: A.cat.etiquetas || [], categorias: A.edCat }) }).then(function (j) {
          A.cat = j.catalogo || A.cat; A.edCat = null; tudo(); avisarAbas();
        }).catch(function (er) { x.disabled = false; if (m2) { m2.textContent = 'Não gravou: ' + (er.message || 'erro'); m2.className = 'ap-msg err'; } });
        return;
      }
      if (x.hasAttribute('data-e-add')) { colher(); A.ed.push({ nome: '', cor: '#6b7280', descricao: '', quando: [{ campo: 'urgPend', op: 'tem', valor: '' }] }); tudo(); return; }
      if (x.dataset.eX != null) { colher(); A.ed.splice(Number(x.dataset.eX), 1); tudo(); return; }
      if (x.dataset.qAdd != null) { colher(); var e1 = A.ed[Number(x.dataset.qAdd)]; (e1.quando = e1.quando || []).push({ campo: 'urgPend', op: 'tem', valor: '' }); tudo(); return; }
      if (x.dataset.qX) { colher(); var ij = x.dataset.qX.split(':'); A.ed[Number(ij[0])].quando.splice(Number(ij[1]), 1); tudo(); return; }
      if (x.hasAttribute('data-ap-gravar')) {
        colher();
        var L = A.ed.map(function (e) { return { nome: String(e.nome || '').trim(), cor: e.cor, descricao: String(e.descricao || '').trim(), quando: (e.quando || []).map(function (q) { var o = { campo: q.campo, op: q.op }; if (q.op !== 'tem' && q.op !== 'vazio') o.valor = q.valor; return o; }) }; });
        var m = $('ap-msg');
        if (L.some(function (e) { return !e.nome; })) { if (m) { m.textContent = 'Toda etiqueta precisa de nome.'; m.className = 'ap-msg err'; } return; }
        x.disabled = true; if (m) { m.textContent = 'Gravando…'; m.className = 'ap-msg'; }
        ses.api('/api/pauta?etiquetas=1', { method: 'POST', body: JSON.stringify({ etiquetas: L }) }).then(function (j) {
          A.cat = j.catalogo || Object.assign({}, A.cat, { etiquetas: L }); A.ed = null; A.res = {}; tudo(); avisarAbas();
          if (typeof window.MutaRender === 'function') window.MutaRender();
        }).catch(function (er) { x.disabled = false; if (m) { m.textContent = 'Não gravou: ' + (er.message || 'erro'); m.className = 'ap-msg err'; } });
        return;
      }
    }
  function mudou(e) {
      var i = e.target;
      if (i.dataset.aj) { ajMudar(i.dataset.aj, i.type === 'checkbox' ? !!i.checked : i.value); return; }
      if (i.dataset.pz) { var c = Object.assign({}, A.cfg || {}); c[i.dataset.pz] = i.type === 'checkbox' ? i.checked : i.type === 'time' ? (i.value || '18:00') : Math.max(1, Number(i.value) || 1); gravarCfg(c); if (i.dataset.pz === 'dev') tudo(); return; }
      if (i.dataset.qf === 'op') { colher(); tudo(); }
      if (i.dataset.cf === 'cor' || i.dataset.cf === 'estilo' || i.dataset.cf === 'icone') { colherCat(); tudo(); }
    }

  /* ---------- atualização sem chrome://extensions ----------
     - os arquivos da pasta mudaram (atualizar-muta.cmd, ou ZIP extraído por cima): o manifest em disco traz versão
       diferente da carregada → a extensão se recarrega sozinha;
     - o site publica versão mais nova (/extensao/versao.json) → aviso na faixa do topo com o caminho. */
  var VER = { local: '', site: '', tipo: '' };
  /* 0.83.19: pacote.json (scripts/extensao/pacote.py) diz se é o pacote padrão ou o do desenvolvedor; os dois saem juntos, com a mesma versão */
  function dev() { return VER.tipo === 'desenvolvedor'; }
  function cmpV(a, b) { a = String(a).split('.').map(Number); b = String(b).split('.').map(Number); for (var i = 0; i < 3; i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; }
  function olharDisco() {
    if (!temChrome || !chrome.runtime || !chrome.runtime.getURL) return;
    fetch(chrome.runtime.getURL('manifest.json') + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (m) {
      if (m && m.version && m.version !== VER.local) { try { chrome.runtime.reload(); } catch (e) {} }
    }).catch(function () {});
  }
  function olharSite() {
    var site = window.Muta && window.Muta.SITE; if (!site) return;
    fetch(site + '/extensao/versao.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      VER.site = j && j.versao || ''; aviso();
    }).catch(function () {});
  }
  function aviso() {
    var t0 = $('topo-u'), b = $('tu-nova'); if (!t0) return;
    var nova = VER.site && VER.local && cmpV(VER.site, VER.local) > 0;
    if (!nova) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'tu-nova'; b.className = 'tu-nova'; t0.insertBefore(b, $('tu-st') || null);
      b.addEventListener('click', function (e) { e.stopPropagation(); A.aba = 'ver'; abrir(true); }); }
    b.textContent = '↑ ' + VER.site; b.title = 'Versão nova do HERO18810 (' + VER.site + '; esta é ' + VER.local + '). Dê dois cliques em atualizar-muta.cmd, na pasta da extensão' + (dev() ? ' (pacote do desenvolvedor: o download abre no navegador, com o login de gestor)' : '') + ': o painel se recarrega sozinho.';
  }
  /* ---------- 0.77.58 · Perfil › Ajustes: todas as escolhas de cada pessoa num lugar só ----------
     Painel (acompanhar o PJe, trocar de aba, tema), Na tela do PJe (chave geral e o que ela liga), Leitura e preenchimento,
     Minuta (Conformidade) e Avisos. Tudo vale só para a pessoa, neste navegador: muta-prazos (chrome.storage.local) para o
     que o PJe e o service worker leem; localStorage do painel para o resto. Cada mudança vale na hora (evento hero:ajuste).
     Prazos, chegadas, relatório e o catálogo de etiquetas continuam em Controle, só do gestor. */
  var AJ_LS = { seguir: 'muta-pje:seguir', abaAuto: 'muta-pje:aba-auto', autoPreencher: 'hero18810:autoPreencher' };
  var AJ_PZ = ['telaPje', 'selos', 'etqPers', 'etqEstilo', 'dev', 'cmtPje', 'avisosApp'];
  function lsLer(k, pad) { try { var v = localStorage.getItem(k); return v == null ? pad : v !== '0'; } catch (e) { return pad; } }
  function confLer() { try { var g = JSON.parse(localStorage.getItem('muta-pje:conformidade') || '{}'); return { ativa: !!g.ativa, fmt: g.fmt !== false }; } catch (e) { return { ativa: false, fmt: true }; } }
  function temaAtual() { try { return (window.MutaTema && window.MutaTema.atual()) || localStorage.getItem('muta-pje:tema') || 'claro'; } catch (e) { return 'claro'; } }
  /* grava só as chaves mudadas, sobre o que está guardado (nunca apaga as outras escolhas de muta-prazos) */
  function pzGravar(o) {
    A.cfg = Object.assign({}, A.cfg || {}, o);
    if (!temChrome) return Promise.resolve();
    return chrome.storage.local.get('muta-prazos').then(function (v) { return chrome.storage.local.set({ 'muta-prazos': Object.assign({}, v['muta-prazos'] || {}, o) }); }).then(avisarAbas, function () {});
  }
  function pzSemChaves(ks) {
    if (A.cfg) ks.forEach(function (k) { delete A.cfg[k]; });
    if (!temChrome) return Promise.resolve();
    return chrome.storage.local.get('muta-prazos').then(function (v) { var c = Object.assign({}, v['muta-prazos'] || {}); ks.forEach(function (k) { delete c[k]; }); return chrome.storage.local.set({ 'muta-prazos': c }); }).then(avisarAbas, function () {});
  }
  function ajAvisar(k, v) { try { document.dispatchEvent(new CustomEvent('hero:ajuste', { detail: { k: k, v: v } })); } catch (e) {} }
  /* a mesma caixa do topo do painel, para o pje.js aplicar como sempre */
  function caixaTopo(id, v) { var c = $(id); if (!c) return; if (c.checked !== v) { c.checked = v; c.dispatchEvent(new Event('change', { bubbles: true })); } }
  function lsGravar(k, v) { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) {} }
  function ajMudar(k, v) {
    if (k === 'seguir') { lsGravar(AJ_LS.seguir, v); caixaTopo('pje-seguir', v); }
    else if (k === 'abaAuto') { lsGravar(AJ_LS.abaAuto, v); caixaTopo('pje-aba', v); }
    else if (k === 'tema') { try { localStorage.setItem('muta-pje:tema', v); } catch (e) {} if (window.MutaTema) window.MutaTema.aplicar(v); }
    else if (k === 'autoPreencher') { lsGravar(AJ_LS.autoPreencher, v); ajAvisar(k, v); }
    else if (k === 'confAtiva' || k === 'confFmt') { var c = confLer(); if (k === 'confAtiva') c.ativa = v; else c.fmt = v; try { localStorage.setItem('muta-pje:conformidade', JSON.stringify(c)); } catch (e) {} ajAvisar(k, v); }
    else if (k === 'etqPers') pzGravar(v ? { etqPers: true, etqEstilo: true } : { etqPers: false });
    else if (k === 'selos') pzGravar(v ? { selos: true, etqEstilo: true } : { selos: false });
    else if (AJ_PZ.indexOf(k) >= 0) { var o = {}; o[k] = v; pzGravar(o); }
    pintar();
  }
  function ajRestaurar() {
    Object.keys(AJ_LS).forEach(function (k) { try { localStorage.removeItem(AJ_LS[k]); } catch (e) {} });
    try { localStorage.removeItem('muta-pje:conformidade'); localStorage.removeItem('muta-pje:tema'); } catch (e) {}
    caixaTopo('pje-seguir', true); caixaTopo('pje-aba', true); if (window.MutaTema) window.MutaTema.aplicar('claro');
    ajAvisar('autoPreencher', true); ajAvisar('confAtiva', false); ajAvisar('confFmt', true);
    pzSemChaves(AJ_PZ).then(pintar); pintar();
  }
  /* 0.84.3 · cabeçalho do balão do perfil, como a área do usuário do Ex Officio (avatar quadrado com duas letras) */
  function ini2(v){var w=String(v||'').trim().split(/\s+/).filter(Boolean);return w.length>1?(w[0][0]+w[w.length-1][0]).toUpperCase():w.length?w[0].slice(0,2).toUpperCase():'—';}
  function papel(q,gst){var n=window.MutaPerfil&&MutaPerfil.nivel?MutaPerfil.nivel():'';var nome={desenvolvedor:'Desenvolvedor',desembargador:'Desembargador',assessor:'Assessoria',servidor:'Equipe'}[n]||'';return [nome,gst?'gestão':''].filter(Boolean).join(' · ')||'Perfil';}
  function pCabecalho(q,on,gst,site){
    var h='<header class="hb-cab hb-cab-perfil">'+(on?'<i class="hb-av" aria-hidden="true">'+esc(ini2(q.usuario))+'</i>':'')+'<div class="hb-id"><b>'+esc(on?q.usuario:'HERO18810')+'</b><small>'+esc(on?papel(q,gst):'Sem conta conectada')+'</small></div><span class="hb-sp"></span>'+
      /* 12/12/2026 (pedido do gestor): Ex Officio e Sair na linha do cabeçalho do balão do perfil (saíram da barra do HERO) */
      /* 1/1/2027: quem está só com o Compendium e a HERO (soCompendio) abre o Compendium; o Desembargador, o painel dele (/cmt/) */
      (on?(function(){var sc=window.MutaPerfil&&MutaPerfil.soCompendio&&MutaPerfil.soCompendio(),des=sc&&window.MutaPerfil.nivel()==='desembargador',href=esc(site)+(sc?(des?'/cmt/':'/compendio/'):'/'),nm=sc?(des?'Painel':'Compendium'):'Ex Officio';return '<a class="hb-b hb-ic" href="'+href+'" target="_blank" rel="noopener noreferrer" title="Abrir o '+nm+' numa aba nova" aria-label="Abrir o '+nm+'">'+SVG('<path d="M14 4h6v6M20 4 10 14M19 14v5H5V5h5"/>',12)+'<span>'+nm+'</span></a>';})()+'<button type="button" class="hb-b hb-ic" data-ap-sair title="Grava o que estiver pendente e sai da conta" aria-label="Sair">'+SVG('<path d="M15 4h4v16h-4M10 17l-5-5 5-5M5 12h11"/>',12)+'<span>Sair</span></button>':'')+
      '<button type="button" class="hb-x" data-ap-x title="Fechar (Esc)" aria-label="Fechar">×</button></header>';
    /* 0.88.1 (pedido do gestor): o estado do PJe (antes no balão da bolinha ao lado do título) fica aqui; as opções, nos Ajustes */
    var pb = document.getElementById('pje-bar'), pst = document.getElementById('pje-status');
    if (pb && pst) h += '<p class="hb-pje" data-estado="' + esc(pb.dataset.estado || '') + '"><i class="hb-pje-dot" aria-hidden="true"></i><span>' + esc(pst.textContent) + '</span></p>';
    /* 0.89.3 (pedido do gestor): o "ver como" do desenvolvedor no balão do perfil, valendo para todo o painel (antes só no menu do Gabinete) */
    var MP = window.MutaPerfil;
    if (on && MP && MP.real && MP.real() === 'desenvolvedor' && MP.verComo) {
      var nv = (MP.nivel && MP.nivel()) || 'desenvolvedor', VC = [['desenvolvedor', 'Desenvolvedor'], ['desembargador', 'Desembargador'], ['assessor', 'Assessor'], ['servidor', 'Servidor']];
      h += '<div class="hb-vc" role="group" aria-label="Ver o painel como"><span class="hb-vc-l">Ver como</span>' + VC.map(function (v) { return '<button type="button" data-ap-vc="' + v[0] + '" aria-pressed="' + (v[0] === nv) + '"' + (v[0] === nv ? ' class="on"' : '') + '>' + v[1] + '</button>'; }).join('') + '</div>';
    }
    return h;
  }
  function pAjustes() {
    var c = A.cfg || {}, tela = c.telaPje === true, q = ses && ses.estado ? ses.estado() : {}, gst = q.estado === 'on' && q.gestor;
    var seguir = lsLer(AJ_LS.seguir, true), dev = c.dev === true;
    /* uma opção: interruptor, título e o que ela faz; a dependente fica recuada e diz o que falta para usá-la */
    var op = function (k, on, rot, d, o) {
      o = o || {}; var id = 'aj-d-' + k;
      return '<div class="aj-op' + (o.dep ? ' aj-dep' : '') + (o.off ? ' aj-off' : '') + '"><label class="aj-l"><input type="checkbox" role="switch" data-aj="' + k + '" aria-describedby="' + id + '"' + (on ? ' checked' : '') + (o.off ? ' disabled' : '') + '><span class="aj-sw" aria-hidden="true"></span><span class="aj-t">' + rot + '</span></label>' +
        '<p class="aj-d" id="' + id + '">' + d + (o.req ? ' <em class="aj-req">' + o.req + '</em>' : '') + '</p></div>';
    };
    var sec = function (t, corpo, nota) { return '<section class="aj-sec"><h4 class="aj-h">' + t + '</h4>' + corpo + (nota ? '<p class="aj-nota">' + nota + '</p>' : '') + '</section>'; };
    var etq = c.etqPers === true || (c.etqPers !== false && c.dev === true && c.etqEstilo !== false);
    var tm = temaAtual(), PRE = 'Ligue “Mostrar o HERO dentro do PJe” para usar.';
    return '<div class="ap-aj aj" id="ap-aj"><div class="aj-cab"><b>Ajustes</b><small>Valem só para você, neste navegador, e mudam na hora.</small></div>' +
      sec('Painel ao lado do PJe',
        op('seguir', seguir, 'Seguir o processo aberto no PJe', 'Ao abrir outro processo no PJe, o painel passa para ele. Desligado, o painel fica no processo atual e o ponto ao lado do nome fica laranja.') +
        op('abaAuto', lsLer(AJ_LS.abaAuto, true), 'Abrir a parte certa do painel', 'Nos autos digitais, abre o Prontuário › Autos; na tarefa com o editor, abre a Produção.', { dep: true, req: seguir ? '' : 'Sem efeito enquanto “Seguir o processo aberto no PJe” estiver desligado.' }) +
        /* 0.86.9 (pedido do gestor): o tema fica só no ícone do cabeçalho (sem duplicar aqui) */
        '') +
      sec('Dentro da tela do PJe',
        op('telaPje', tela, 'Mostrar o HERO dentro do PJe', 'Desligado, o HERO só lê o PJe e mostra tudo aqui no painel. Ligado, acrescenta sinais aos cartões da lista de tarefas, e a tela do PJe pode ficar mais lenta.') +
        op('selos', c.selos !== false, 'Sinais nos cartões', 'Ícones de urgência, avisos, intercorrências, pendências e notas em cada processo da lista. O clique abre os detalhes.', { dep: true, off: !tela, req: tela ? '' : PRE }) +
        op('etqPers', etq, 'Etiquetas com as cores do gabinete', 'As etiquetas do PJe ganham a cor, o estilo e o ícone do catálogo do gabinete. Só muda a aparência.', { dep: true, off: !tela, req: tela ? '' : PRE }) +
        op('dev', dev, 'Recursos em teste', 'Etapa, designação e trilha da minuta nos cartões, e tarefas agrupadas por etapa no painel do usuário.', { dep: true, off: !tela, req: tela ? '' : PRE }) +
        (A.cmt && !A.cmt.fora ? op('cmtPje', c.cmtPje !== false, 'Quadro do Desembargador', 'Decisões para assinar e dúvidas no alto da coluna “Para assinatura”.', { dep: true, off: !tela || !dev, req: !tela ? PRE : !dev ? 'Ligue “Recursos em teste” para usar.' : '' }) : ''),
        tela ? 'Se algo ficar na tela depois de mudar, recarregue a aba do PJe.' : '') +
      sec('Leitura dos autos',
        op('autoPreencher', lsLer(AJ_LS.autoPreencher, true), 'Preencher a ficha com a leitura dos autos', 'Depois de ler as peças, completa só os campos vazios. Nunca troca o que já está gravado, e dá para desfazer.')) +
      /* 0.78: a conformidade não tem mais interruptor nem caixa de formatação (relê sozinha; formatação sempre conferida) */
      sec('Avisos',
        op('avisosApp', c.avisosApp !== false, 'Avisos do gabinete no Chrome', 'Os avisos urgentes e importantes do app aparecem como notificação do Chrome, mesmo com o painel fechado.')) +
      '<div class="aj-pe">' + (gst ? '<button type="button" class="hb-b" data-aj-ctl title="Prazos dos alertas e catálogo de etiquetas">Controle do gabinete</button>' : '') +
      '<button type="button" class="hb-b' + (A.ajReset ? ' hb-perigo' : '') + '" data-aj-reset>' + (A.ajReset ? 'Confirmar: voltar tudo ao padrão' : 'Restaurar o padrão') + '</button></div></div>';
  }
  function pVersao() {
    return '<p class="ap-v">Instalada: <b>' + esc(VER.local) + '</b>' + (VER.tipo ? ' · pacote <b>' + (dev() ? 'do desenvolvedor' : 'padrão') + '</b>' : '') + (VER.site ? ' · no site: <b>' + esc(VER.site) + '</b>' : '') + '</p>' +
      (VER.site && cmpV(VER.site, VER.local) > 0 ? '<ol class="ap-ol"><li>Na pasta onde a extensão foi extraída, dê dois cliques em <b>atualizar-muta.cmd</b>' + (dev() ? ': o download do pacote do desenvolvedor abre no navegador (entre como gestor, se pedir) e o arquivo instala sozinho. Ou baixe no Caput, botão HERO18810, e extraia sobre a pasta' : '') + '.</li><li>Deixe este painel aberto: ele se recarrega sozinho em alguns segundos.</li><li>Recarregue a aba do PJe.</li></ol><small class="muted">Sem o arquivo (versões até 0.19.0): baixe o ZIP uma última vez e extraia sobre a mesma pasta.</small>' : '<small class="muted">Está em dia.</small>');
  }
  function iniciarVersao() {
    try { VER.local = chrome.runtime.getManifest().version; } catch (e) { return; }
    try { fetch(chrome.runtime.getURL('pacote.json'), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { VER.tipo = (j && j.tipo) || ''; aviso(); }).catch(function () {}); } catch (e) {}
    setInterval(olharDisco, 8000);
    olharSite(); setInterval(olharSite, 30 * 60e3);
  }

  function atualizarFontesNot(){var host=$('hero-not-local');if(!host||!novoHeroPerfil())return;var q=ses&&ses.estado?ses.estado():{};if(q.estado!=='on'){host.replaceChildren();return;}A.gst=!!q.gestor;var ab=Array.from(host.querySelectorAll('details[data-not-local]')).filter(function(d){return d.open;}).map(function(d){return d.dataset.notLocal;});if(!host.dataset.initialized){ab=['pje'];host.dataset.initialized='1';}host.innerHTML='<div class="hero-not-local-head"><b>Alertas do PJe</b><button type="button" class="lnk" data-local-refresh>Atualizar</button></div>'+[['pje','PJe',pAlertas()]]/* 0.83: os avisos do Gabinete são a própria lista de Notificações, acima */.map(function(x){return '<details class="hero-not-local-group" data-not-local="'+x[0]+'"'+(ab.includes(x[0])?' open':'')+'><summary>'+x[1]+'</summary><div>'+x[2]+'</div></details>';}).join('');}
  function montarFontesNot(host){if(!host||!novoHeroPerfil())return;if(!host.dataset.bound){host.dataset.bound='1';host.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-local-refresh')){e.stopPropagation();lerFontesNot();return;}if(b.dataset.apFl||b.dataset.apAbrir||b.dataset.apCnj){clique(e);if(b.dataset.apFl)atualizarFontesNot();}});}atualizarFontesNot();}
  function lerFontesNot(){try{chrome.runtime.sendMessage({tipo:'muta-app-ler'}).catch(function(){});}catch(e){}return lerAlertas();}
  window.MutaAlertas = { montarFontesNot:montarFontesNot,lerFontesNot:lerFontesNot, controle: controle, resumoJa: resumoJa, esquecer: esquecer, htmlRoteiro: htmlRoteiro, catalogo: lerCatalogo, montar: montar, sincronizarPerfil: sino, _A: A };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
