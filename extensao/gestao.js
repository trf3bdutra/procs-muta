/* HERO18810 0.48 · abas do Desembargador e do gestor.
   - Diligências: o quadro de diligências do Ex Officio (apoio/equipe-pendencias.json), pela mesma API /api/pendencias:
     lista (comigo · que criei · todas), mudança de etapa e diligência nova. Visível ao Desembargador (perfil
     desembargador) e ao gestor.
   - Deliberações: o que pede decisão — dúvidas dirigidas a quem está conectado (responder), pedidos de retirada e de
     adiamento de pauta (deferir ou indeferir, como no painel /cmt) e pedidos de sustentação oral e de preferência
     recebidos. Fonte: /api/painel?cmt=1. Visível ao Desembargador e ao gestor.
   - Visibilidade das abas Diligências, Deliberações e Controle (este só do gestor; o conteúdo é de alertas.js).
   - 0.83 · Notificações = a mesma lista do sino do app (/api/notificacoes), para todos que entram, com o "lido" do servidor
     (o mesmo do app: chave <id>|<time>, POST /api/notificacoes?lida=1); dúvidas, pedidos de retirada/adiamento e
     assinaturas pedem decisão e ficam no bloco "Para decidir", no alto, só do Desembargador e do gestor.
     Diligências para todos que entram, como no app (o ícone ↗ abre o mesmo quadro no Ex Officio).
   Nada é gravado no PJe. */
(function () {
  'use strict';
  var ses = window.MutaSessao;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var dg = function (s) { return String(s || '').replace(/\D/g, ''); };
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase(); };
  function data(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function diaMes(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[3] + '/' + m[2] : ''; }
  function hoje() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); }
  function site() { return (window.Muta && window.Muta.SITE) || 'https://www.gabinete-cmt.com'; }
  function quem() { var e = ses ? ses.estado() : {}; return { on: e.estado === 'on', usuario: e.usuario || '', gestor: !!e.gestor, des: e.perfil === 'desembargador' }; }
  function pode(q) { return q.on && (q.gestor || q.des); }
  function copiaBtn(n) { return n ? '<button type="button" class="gx-k" data-gx-copia="' + esc(n) + '" title="Copiar o número">' + esc(n) + '</button>' : ''; }

  /* Reaproveita os botões reais e seus contadores, sem clonagem ou duplicação.
     0.83.14 (pedido do gestor): a Comunicação vai para a pílula do cabeçalho (com o modo noturno e o perfil), como ícone
     com o número; no lugar de Diligências fica o Monitoramento (quem o vê) ou o Controle de pauta (quem não vê); as
     Diligências descem para o rodapé, no lugar do Monitoramento; quem vê o Monitoramento não tem o botão Pauta
     (chega ao Controle de pauta pelo Monitoramento › Pautas). */
  /* 0.87 (pedido do gestor): dois modos, Processo e Gabinete, numa chave no cabeçalho; o modo decide os botões do rodapé —
     Processo: Prontuário · Produção · Repertório; Gabinete: Calendário · Chegadas e liberações · Monitoramento. A chave fica no rodapé, antes dos botões. O modo segue a aba
     aberta (prontuario.js › abrirAba chama MutaGestao.modo). As Diligências vão para o cabeçalho, em ícone, junto do sino. */
  var MODO='proc';try{if(localStorage.getItem('hero-modo')==='gab')MODO='gab';}catch(e){}
  function temGab(q){var mon=!!(window.MutaPerfil&&MutaPerfil.monitor&&MutaPerfil.monitor());return !!(q&&q.on&&(pode(q)||mon)&&!window.MUTA_WEB);}
  function modo(m){
    if(m!=='gab'&&m!=='proc')return MODO;
    if(m==='gab'&&!temGab(quem()))m='proc';
    MODO=m;try{localStorage.setItem('hero-modo',m);}catch(e){}
    document.body.classList.toggle('hero-modo-gab',m==='gab');
    /* os botões do outro modo saem do rodapé (estilo na linha: o rodapé tem regras de exibição fortes) */
    /* 0.88.25 (pedido do gestor): sem modo Gabinete no rodapé — Prontuário · Produção · Repertório · Gabinete, e as subabas do Gabinete
       (Calendário, Chegadas, Deliberações e as do Monitoramento) numa faixa como a do Repertório (painel-gabinete.js › modos) */
    /* 12/12/2026 (pedido do gestor): no rodapé, no lugar de Gabinete, três botões — Calendário (#tab-gab), Deliberações (#tab-cl) e
       Monitoramento (#tab-mon: Chegadas, Sensíveis, Metas, Sobrestados, Monocráticas, Votos e acórdãos) */
    ['tab-pront','tab-autos','tab-min','tab-acervo','tab-gab','tab-cl','tab-mon'].forEach(function(id){var b=$(id);if(b)b.style.removeProperty('display');});
    var sw=$('hero-modo');if(sw)sw.querySelectorAll('[data-hero-modo]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.heroModo===m));});
    return m;
  }
  function trocarModo(m){
    if(m===MODO)return;
    if(m==='gab'){var u='cal';try{u=localStorage.getItem('hero-modo-gab-ult')||'cal';}catch(e){}
      if(u==='cl'&&$('tab-cl')&&!$('tab-cl').hidden)$('tab-cl').click();else if(u==='mon'&&$('tab-mon')&&!$('tab-mon').hidden)$('tab-mon').click();else if($('tab-gab')&&!$('tab-gab').hidden)$('tab-gab').click();else if($('tab-cl')&&!$('tab-cl').hidden)$('tab-cl').click();else if($('tab-mon'))$('tab-mon').click();}
    else{var p=$('tab-pront');if(p)p.click();}
  }
  function gestaoNaFaixa(q){
    var slot=$('tu-gestao'),faixa=$('pv-nav-main'),topo=$('topo-u'),aside=document.querySelector('.layout>aside>.nav');
    if(!slot||!topo||!aside)return;
    if(!faixa){faixa=document.createElement('div');faixa.id='pv-nav-main';faixa.className='pv-nav-row';}
    faixa.setAttribute('role','tablist');faixa.setAttribute('aria-label','Ferramentas processuais');
    if(faixa.parentNode!==aside)aside.appendChild(faixa);
    var mon=!!(window.MutaPerfil&&MutaPerfil.monitor&&MutaPerfil.monitor()),gab=temGab(q);
    /* 0.89.0 (pedido do gestor): rodapé em dois grupos — Processo (Prontuário, Autos, Correção, Repertório) e Gabinete (Calendário,
       Deliberações, Diligências); o Monitoramento vira ícone no cabeçalho. Só move os botões que já existem: nada perde a função. */
    var grupoNav=function(k,rot){var g=faixa.querySelector(':scope>.hc-g.'+k);if(!g){g=document.createElement('div');g.className='hc-g '+k;g.dataset.l=rot;g.setAttribute('role','group');g.setAttribute('aria-label',rot);}faixa.appendChild(g);return g;};
    var gP=grupoNav('hc-p','Processo'),gG=grupoNav('hc-gab','Gabinete');
    /* 1/1/2027 (pedido do gestor): na HERO do Desembargador, o Acervo (rótulo Monitor) fica no grupo do processo, logo depois de Processo em tela */
    var des=document.documentElement.hasAttribute('data-hero-des');
    (des?['tab-pront','tab-acd','tab-autos','tab-min','tab-acervo']:['tab-pront','tab-autos','tab-min','tab-acervo']).forEach(function(id){var b=$(id);if(b&&(b.parentNode!==gP||gP.lastElementChild!==b))gP.appendChild(b);});
    (des?['tab-gab','tab-cl','tab-dil','tab-urgd']:['tab-gab','tab-cl','tab-dil','tab-urgd','tab-acd']).forEach(function(id){var b=$(id);if(b&&(b.parentNode!==gG||gG.lastElementChild!==b))gG.appendChild(b);});
    var divisor=faixa.querySelector('.pv-nav-divider');if(divisor)divisor.remove();
    if(slot.parentNode!==topo)topo.appendChild(slot);
    /* a chave Processo | Gabinete (no rodapé), no lugar dos botões Gabinete e Monitoramento do cabeçalho */
    var sw=$('hero-modo');
    if(!sw){sw=document.createElement('div');sw.id='hero-modo';sw.className='hero-modo';sw.setAttribute('role','group');sw.setAttribute('aria-label','Versão do HERO');
      sw.innerHTML='<button type="button" data-hero-modo="proc" aria-pressed="true" title="Processo: Prontuário, Produção e Repertório">Processo</button><button type="button" data-hero-modo="gab" aria-pressed="false" title="Gabinete: Calendário, Chegadas e liberações e Monitoramento">Gabinete</button>';
      sw.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-hero-modo]');if(b)trocarModo(b.dataset.heroModo);});}
    /* 0.87 (pedido do gestor): a chave fica no rodapé, no começo da linha dos botões */
    if(sw.parentNode!==faixa||faixa.firstChild!==sw)faixa.insertBefore(sw,faixa.firstChild);
    sw.hidden=true; /* 0.88.25: a chave Processo | Gabinete saiu */
    ['tab-pauta','tab-urg'].forEach(function(id){var b=$(id);if(b&&b.parentNode!==slot)slot.appendChild(b);});
    var pa=$('tab-pauta'),lb=pa&&pa.querySelector('.nav-text b');if(pa)pa.hidden=!q.on||mon||!!(window.MutaPerfil&&MutaPerfil.soCompendio&&MutaPerfil.soCompendio());if(lb)lb.textContent='Controle de pauta';
    if(mon){var cb=window.MutaMonitor&&MutaMonitor.cabecalho&&MutaMonitor.cabecalho();if(cb&&cb.parentNode)cb.parentNode.removeChild(cb);}
    /* botões do modo Gabinete, no rodapé */
    var pdP=window.MutaPainelGab&&MutaPainelGab.pode?!!MutaPainelGab.pode(q):!!(q.gestor||q.des);
    var rot=function(b,t,sm){var x=b&&b.querySelector('.nav-text b');if(x&&x.firstChild&&x.firstChild.nodeType===3)x.firstChild.nodeValue=t+' ';else if(x&&!x.firstChild)x.textContent=t;var y=b&&b.querySelector('.nav-text small');if(y&&sm!=null)y.textContent=sm;};
    var gb=$('tab-gab');if(gb){gb.title='Calendário do gabinete: marcos, próximas sessões e produção';gb.setAttribute('aria-label','Calendário');rot(gb,'Calendário');gb.hidden=!(gab&&pdP);}
    var cl=$('tab-cl');if(cl){cl.title='Deliberações: dúvidas, pedidos e votos da pauta e decisões a assinar';cl.setAttribute('aria-label','Deliberações');rot(cl,'Deliberações');cl.hidden=!(gab&&pdP);}
    var tm=$('tab-mon');if(tm){tm.classList.remove('tu-oculto');tm.hidden=!(q.on&&mon)||!!window.MUTA_WEB;tm.title='Monitoramento: chegadas, sensíveis, metas, sobrestados, monocráticas, votos e acórdãos';rot(tm,'Monitoramento');tm.setAttribute('aria-label','Monitoramento');}
    var dil=$('tab-dil');if(dil){dil.title='Diligências: o quadro da equipe';dil.setAttribute('aria-label','Diligências');dil.classList.remove('tu-dil');rot(dil,'Diligências','Quadro da equipe');}
    var mn=$('tab-min');if(mn)rot(mn,'Correção','Revisão e Conformidade');
    var com=$('tab-del'),ut=document.querySelector('#tu-main .hero-header-utilities');
    if(com){com.title='Notificações';com.setAttribute('aria-label','Notificações');com.classList.add('tu-com');if(ut&&q.on){if(com.parentNode!==ut)ut.insertBefore(com,ut.firstChild&&ut.firstChild.classList&&ut.firstChild.classList.contains('hero-cmt-shortcut')?ut.firstChild.nextSibling:ut.firstChild);}else if(com.parentNode!==slot)slot.appendChild(com);}
    /* 0.89.0: Diligências no grupo Gabinete do rodapé (abre o quadro completo); o Monitoramento, em ícone no cabeçalho, depois do sino */
    if(tm&&ut&&q.on){tm.classList.add('tu-mon');var ref=com&&com.parentNode===ut?com.nextSibling:ut.firstChild;if(tm.parentNode!==ut||tm.previousSibling!==(com&&com.parentNode===ut?com:null))ut.insertBefore(tm,ref);}
    else if(tm&&tm.parentNode!==gG){tm.classList.remove('tu-mon');gG.appendChild(tm);}
    slot.hidden=!q.on;
    document.body.classList.remove('hero-gestao-rodape');
    modo(gab?MODO:'proc');
  }

  document.addEventListener('hero:perfil',function(){gestaoNaFaixa(quem());});
  /* ---------- visibilidade das abas ---------- */
  /* 0.89.4 (pedido do gestor de 12/12/2026): Deliberações, Diligências e Notificações pausadas por ora — os painéis, os balões e
     os números ficam limpos, com o aviso "Pausado"; nada é apagado (os dados seguem no servidor e o Calendário segue lendo o painel).
     Para retomar, mude pausa() para false (e PAUSA_NOT = false em fundo.js, que pausa os avisos do Chrome e o número do ícone). */
  /* hero-pausa = '0' no localStorage retoma neste navegador (uso de teste e de conferência) */
  function pausa() { try { return localStorage.getItem('hero-pausa') !== '0'; } catch (e) { return true; } }
  function pausado(nome, extra) {
    return '<div class="hero-pausa" role="status"><span class="hero-pausa-i" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6v12M15 6v12"/></svg></span><b>' + esc(nome) + ' · pausado</b><small>Pausado por ora, a pedido do gestor. Nada foi apagado.' + (extra ? ' ' + esc(extra) : '') + '</small></div>';
  }
  function mostrar() {
    var q = quem(), dil = $('tab-dil'), del = $('tab-del'), urg = $('tab-urg'), ctl = $('tab-ctl'), pa = $('tab-pauta');
    var ver = { dil: q.on, del: q.on, ctl: q.on && q.gestor, pauta: q.on }; /* 0.83: Diligências e Notificações para todos que entram, como no app */
    /* 0.58: Controle vira ícone na faixa do topo (gabinete.js › faixaUsuario); a aba fica escondida na barra */
    [[dil, ver.dil], [del, ver.del], [urg, false], /* 0.80.1: urgência só nas Notificações */ [ctl, ver.ctl, true], [pa, ver.pauta]].forEach(function (p) {
      if (!p[0]) return;
      p[0].hidden = !p[1] || !!p[2];
      if (!p[1] && p[0].getAttribute('aria-selected') === 'true' && window.MutaAbas) window.MutaAbas.ir('pront');
    });
    gestaoNaFaixa(q);
    var gb = $('tab-gab'), pg = $('panel-gab'); if (gb && gb.hidden && pg && !pg.hidden && window.MutaAbas) window.MutaAbas.ir('pront'); /* 0.84: sem acesso ao Gabinete, volta ao prontuário */
    if (q.on) { if (!D.lista && !D.lendo) lerDil(); if (!X.app && !X.lendoApp) lerDel(); }
  }

  /* Uma faixa única de navegação: ações fora do tablist, na mesma linha visual. */
  function atualizaBtn(acao,lendo){
    return '<button type="button" class="gx-nav-action" data-gx="'+acao+'" title="Atualizar" aria-label="Atualizar"'+(lendo?' disabled aria-busy="true"':'')+'><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 11.7-3L20 9M4 15l2.8 3A7 7 0 0 0 18.5 15"/></svg></button>';
  }
  function faixaGestao(rotulo,abas,acao,lendo,extra){
    return '<div class="gx-nav"><div class="seg pmodos gx-modos" role="tablist" aria-label="'+esc(rotulo)+'">'+abas+'</div><div class="gx-nav-actions">'+(acao?atualizaBtn(acao,lendo):'')+(extra||'')+'</div></div>';
  }

  /* ---------- Diligências ---------- */
  var ETAPAS = [['todo', 'A fazer'], ['doing', 'Em andamento'], ['review', 'Em revisão'], ['done', 'Concluída']];
  var NOME_ET = {}, STAGE_OK = {}; ETAPAS.forEach(function (e) { NOME_ET[e[0]] = e[1]; STAGE_OK[e[0]] = 1; });
  var URG = ['Urgente', 'Alta', 'Média', 'Baixa'];
  var D = { quadro:'todas', filtrosAbertos:false, busca:'', responsavel:'', prioridade:'', f: 'comigo', nova: false, lista: null, equipe: [], erro: '', msg: '', lendo: false, abertos: {}, ed: {}, exc: {}, resp: {}, fase: { todo: true, doing: true, review: true, done: false } };
  function lerDil() {
    if (!ses || !quem().on) return Promise.resolve();
    D.lendo = true; pintarDil();
    return ses.api('/api/pendencias').then(function (j) {
      D.lista = (j.tasks || []); D.equipe = j.equipe || []; D.erro = ''; D.lendo = false; badges(); pintarDil();
    }).catch(function (e) { D.erro = e.message || 'Não foi possível ler as diligências.'; D.lendo = false; pintarDil(); });
  }
  function filtro(t, f, u) {
    if (f === 'comigo') return norm(t.assignee) === norm(u);
    if (f === 'criei') return norm(t.creator) === norm(u);
    return true;
  }
  function ordem(a, b) {
    var ua = URG.indexOf(a.urgency), ub = URG.indexOf(b.urgency);
    return ((a.stage === 'done') - (b.stage === 'done')) || ((ua < 0 ? 2 : ua) - (ub < 0 ? 2 : ub)) ||
      String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) || String(b.atualizadoEm || b.criadoEm || '').localeCompare(String(a.atualizadoEm || a.criadoEm || ''));
  }
  function abertasComigo() { var u = quem().usuario; return (D.lista || []).filter(function (t) { return t.stage !== 'done' && filtro(t, 'comigo', u); }); }
  /* 0.84.1 (pedido do gestor) · cartão igual ao do quadro do Ex Officio (#p-pen .tk): filete da prioridade à esquerda, título,
     origem em letra de máquina, prioridade · responsável, prazo, processo e "mover para"; clicar no cartão abre o diálogo
     "Editar diligência" (dlgDil), como no Ex Officio. "responder" fica só na diligência dirigida a você. */
  var ORIG_DIL = { intercor: 'Intercorrência da pauta', retido: 'Processo retido', urgencia: 'Urgência da monocrática', conformidade: 'Revisão de conformidade' };
  function itemDil(t) {
    var u = quem().usuario, minha = norm(t.assignee) === norm(u);
    var venc = t.stage !== 'done' && t.dueDate && t.dueDate < hoje();
    return '<article class="dq-tk ' + esc(t.urgency || 'Média') + (t.stage === 'done' ? ' done' : '') + (minha ? ' eu' : '') + '" data-dq="' + esc(t.id) + '" tabindex="0" title="Abrir a diligência">' +
      '<b>' + esc(t.title || 'Diligência') + '</b>' +
      (t.origem && ORIG_DIL[t.origem] ? '<small class="dq-or">' + ORIG_DIL[t.origem] + '</small>' : '') +
      '<small>' + esc([t.urgency || 'Média', t.assignee || 'sem responsável'].join(' · ')) + '</small>' +
      (t.dueDate ? '<small class="' + (venc ? 'dq-dl' : '') + '">prazo ' + esc(data(t.dueDate)) + (venc ? ' · vencida' : '') + '</small>' : '') +
      (t.numero ? '<small class="dq-n">' + esc(t.numero) + (window.MutaPjeAbrir ? MutaPjeAbrir.botao(t.numero) : '') + '</small>' : '') +
      '<label class="dq-mv"><span class="sr">Mover para</span><select data-gx-etapa="' + esc(t.id) + '" aria-label="Mover para">' + ETAPAS.map(function (e) { return '<option value="' + e[0] + '"' + (e[0] === (t.stage || 'todo') ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select></label>' +
      (minha && t.stage !== 'done' ? '<p class="dq-ac"><button type="button" class="lnk" data-gx-dr="' + esc(t.id) + '">responder</button></p>' : '') +
      (D.resp[t.id] ? '<form class="gx-f dq-resp" data-gx-form="dresp" data-id="' + esc(t.id) + '"><textarea name="texto" rows="3" maxlength="2000" placeholder="Resposta a ' + esc(t.creator || 'quem criou') + ' (conclui a diligência)" required></textarea><label class="gx-conc"><input type="checkbox" name="manter"> manter aberta</label><span class="gx-fb"><button type="button" class="lnk" data-gx-dr="' + esc(t.id) + '">cancelar</button><button type="submit" class="btn solid sm">Responder</button></span></form>' : '') +
      '</article>';
  }
  /* diálogo Nova / Editar diligência, como o #dlg-pen do Ex Officio: Título, Descrição, Responsável, Prioridade, Prazo, Etapa, Processo e Sessão */
  var DLG = null;
  function lerSessoes() {
    if (D.sessoes || D.lendoSes || !ses) return Promise.resolve();
    D.lendoSes = true;
    return ses.api('/api/sessoes').then(function (j) { D.sessoes = ((j && j.sessoes) || []).map(function (s) { return s.date; }).filter(Boolean).sort(); }, function () { D.sessoes = []; }).then(function () { D.lendoSes = false; });
  }
  function dlgDil(t) {
    if (!DLG) {
      DLG = document.createElement('dialog'); DLG.id = 'dq-dlg'; DLG.className = 'dq-dlg'; document.body.appendChild(DLG);
      DLG.addEventListener('keydown', function (e) { e.stopPropagation(); });
      DLG.addEventListener('click', function (e) {
        if (e.target === DLG) { DLG.close(); return; }
        var b = e.target.closest && e.target.closest('[data-dq-b]'); if (!b) return;
        if (b.dataset.dqB === 'cancelar') DLG.close();
        if (b.dataset.dqB === 'excluir') { var id = DLG.dataset.id; if (b.dataset.conf) { b.disabled = true; excluir(id, null, function (e2) { b.disabled = false; dlgErro(e2); }); } else { b.dataset.conf = '1'; b.textContent = 'Confirmar exclusão'; } }
      });
      DLG.addEventListener('submit', function (e) { e.preventDefault(); salvarDlg(); });
    }
    var nova = !t, u = quem().usuario;
    t = t || { numero: window.MutaGabinete && window.MutaGabinete.cnj ? window.MutaGabinete.cnj() || '' : '', urgency: 'Média', stage: 'todo', assignee: (D.equipe.filter(function (n) { return norm(n) === norm(u); })[0] || '') };
    var eq = D.equipe.slice(); if (eq.map(norm).indexOf('cm') < 0) eq.push('CM'); if (t.assignee && eq.map(norm).indexOf(norm(t.assignee)) < 0) eq.push(t.assignee);
    var sesL = (D.sessoes || []).slice(); if (t.sessao && sesL.indexOf(t.sessao) < 0) sesL.push(t.sessao); sesL.sort();
    var opt = function (v, r, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(r) + '</option>'; };
    var orig = t.origem === 'retido' ? 'Cartão do processo retido (adiado ou retirado de pauta). Concluir marca o retido como resolvido no prontuário.' : t.origem === 'intercor' ? 'Cartão da intercorrência da pauta. O que você escrever na descrição vai para o campo Intercorrência; concluir marca a intercorrência como resolvida, sem apagar o texto.' : t.origem === 'urgencia' ? 'Cartão da urgência da monocrática. Concluir pede a apreciação e grava na ficha do processo.' : '';
    var podeExc = !nova && !t.origem && norm(t.creator) === norm(u);
    DLG.dataset.id = nova ? '' : t.id;
    DLG.innerHTML = '<form method="dialog"><h2>' + (nova ? 'Nova diligência' : 'Editar diligência') + '</h2>' + (orig ? '<p class="dq-orx">' + esc(orig) + '</p>' : '') +
      '<label>Título<input name="title" required maxlength="200" value="' + esc(t.title || '') + '"></label>' +
      '<label>Descrição<textarea name="description" rows="3" maxlength="2000">' + esc(t.description || '') + '</textarea></label>' +
      '<div class="dq-r2"><label>Responsável<select name="assignee">' + opt('', 'Sem responsável', !t.assignee) + eq.map(function (n) { return opt(n, n, norm(n) === norm(t.assignee)); }).join('') + '</select></label>' +
      '<label>Prioridade<select name="urgency">' + URG.map(function (n) { return opt(n, n, n === (t.urgency || 'Média')); }).join('') + '</select></label></div>' +
      '<div class="dq-r2"><label>Prazo<input type="date" name="dueDate" value="' + esc(t.dueDate || '') + '"></label>' +
      '<label>Etapa<select name="stage">' + ETAPAS.map(function (e) { return opt(e[0], e[1], e[0] === (t.stage || 'todo')); }).join('') + '</select></label></div>' +
      '<div class="dq-r2"><label>Processo<input name="numero" placeholder="nº CNJ (opcional)" value="' + esc(t.numero || '') + '"></label>' +
      '<label>Sessão<select name="sessao">' + opt('', 'Sem sessão', !t.sessao) + sesL.map(function (d) { return opt(d, data(d), d === t.sessao); }).join('') + '</select></label></div>' +
      '<p class="dq-er" hidden></p>' +
      '<div class="dq-r3' + (podeExc ? '' : ' sem-exc') + '">' + (podeExc ? '<button type="button" class="dq-b" data-dq-b="excluir">Excluir</button>' : '') + '<button type="button" class="dq-b" data-dq-b="cancelar">Cancelar</button><button type="submit" class="dq-b pri">Salvar</button></div></form>';
    if (!DLG.open) DLG.showModal();
    var ti = DLG.querySelector('[name=title]'); if (ti) ti.focus();
    if (!D.sessoes) lerSessoes().then(function () { if (DLG.open && DLG.dataset.id === (nova ? '' : t.id)) { var s = DLG.querySelector('[name=sessao]'), v = s && s.value; if (s) { var L2 = (D.sessoes || []).slice(); if (v && L2.indexOf(v) < 0) L2.push(v); s.innerHTML = opt('', 'Sem sessão', !v) + L2.sort().map(function (d) { return opt(d, data(d), d === v); }).join(''); } } });
  }
  function dlgErro(e) { var p = DLG && DLG.querySelector('.dq-er'); if (p) { p.textContent = (e && e.message) || String(e || 'erro'); p.hidden = false; } }
  function salvarDlg() {
    var f = DLG.querySelector('form'), E = f.elements, b = {}, id = DLG.dataset.id;
    ['title', 'description', 'assignee', 'urgency', 'dueDate', 'numero', 'sessao', 'stage'].forEach(function (k) { b[k] = String((E[k] || {}).value || '').trim(); });
    if (!b.title) return;
    var t0 = id ? (D.lista || []).filter(function (x) { return x.id === id; })[0] : null;
    if (id && !t0) return dlgErro('A diligência não está mais no quadro.');
    if (t0) { b.id = id; b._rev = t0._rev; }
    var bt = f.querySelector('[type=submit]'); if (bt) bt.disabled = true;
    ses.api('/api/pendencias', { method: id ? 'PUT' : 'POST', body: JSON.stringify(b) }).then(function () {
      DLG.close(); D.msg = (id ? 'Diligência salva: ' : 'Diligência criada: ') + b.title; return lerDil();
    }).catch(function (e) { if (bt) bt.disabled = false; dlgErro(e); if (e.status === 409) lerDil(); });
  }
  /* formulário da diligência: nova (t vazio) ou edição de uma existente */
  function formDil(t) {
    var nova = !t; t = t || { numero: window.MutaGabinete && window.MutaGabinete.cnj ? window.MutaGabinete.cnj() : '', urgency: 'Média' };
    var eq = D.equipe.slice(); if (eq.indexOf('CM') < 0) eq.push('CM'); if (t.assignee && eq.map(norm).indexOf(norm(t.assignee)) < 0) eq.push(t.assignee);
    return '<form class="gx-f" data-gx-form="' + (nova ? 'nova' : 'editar') + '"' + (nova ? '' : ' data-id="' + esc(t.id) + '"') + '><input name="title" maxlength="200" placeholder="Título da diligência" value="' + esc(t.title || '') + '" required>' +
      '<div class="gx-fr"><label>Para <select name="assignee"><option value="">(sem destinatário)</option>' + eq.map(function (n) { return '<option' + (norm(n) === norm(t.assignee) ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
      '<label>Prioridade <select name="urgency">' + URG.map(function (u) { return '<option' + (u === (t.urgency || 'Média') ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label>' +
      '<label>Prazo <input type="date" name="dueDate" value="' + esc(t.dueDate || '') + '"></label></div>' +
      '<label class="gx-fl">Processo <input name="numero" value="' + esc(t.numero || '') + '" placeholder="número CNJ (opcional)"></label>' +
      '<textarea name="description" rows="3" maxlength="2000" placeholder="O que fazer">' + esc(t.description || '') + '</textarea>' +
      '<span class="gx-fb"><button type="button" class="lnk" data-gx="' + (nova ? 'cancelar-nova' : 'cancelar-ed') + '"' + (nova ? '' : ' data-id="' + esc(t.id) + '"') + '>cancelar</button><button type="submit" class="btn solid sm">' + (nova ? 'Criar diligência' : 'Gravar') + '</button></span></form>';
  }
  function metricasCmt(M,extra){return '<div class="hero-cmt-gestion-metrics '+(extra||'')+'">'+M.map(function(x){return '<div data-stage="'+x[0]+'"><b>'+esc(x[2])+'</b><small>'+esc(x[1])+'</small>'+(x[3]?'<small>'+esc(x[3])+'</small>':'')+'</div>';}).join('')+'</div>';}
  function painelGestao(titulo,subtitulo,acoes,metricas,filtros){
    return '<section class="hero-cmt-gestion hero-gestao-strip" aria-label="'+esc(titulo)+' · indicadores"><div class="hero-gestao-inline">'+(metricas||'')+(acoes?'<div class="hero-gestao-tools">'+acoes+'</div>':'')+'</div>'+(filtros?'<details class="hero-gestao-filter"'+(D.filtrosAbertos?' open':'')+'><summary title="Busca e filtros">Filtros</summary>'+filtros+'</details>':'')+'</section>';
  }
  function kanban(grupos,modo,acao,render){
    var tabs=[['todas','Todas',grupos.reduce(function(n,g){return n+g[2].length;},0)]].concat(grupos.map(function(g){return [g[0],g[1],g[2].length];}));
    return '<div class="hero-kanban hero-board-refined" data-board="'+esc(acao)+'" data-mode="'+esc(modo)+'"><nav class="hero-kanban-nav" aria-label="Filtrar por etapa">'+tabs.map(function(g){return '<button type="button" data-gx-board="'+acao+':'+g[0]+'" data-tone="'+g[0]+'" aria-pressed="'+(modo===g[0])+'">'+esc(g[1])+' <b>'+g[2]+'</b></button>';}).join('')+'</nav><div class="hero-kanban-board">'+grupos.filter(function(g){return modo==='todas'||g[0]===modo;}).map(function(g){return '<section class="hero-kanban-col" data-tone="'+g[0]+'" data-empty="'+(!g[2].length)+'"><header><b>'+esc(g[1])+'</b><span>'+g[2].length+'</span></header><div class="hero-kanban-cards">'+(g[2].length?g[2].map(render).join(''):'<p class="muted gx-v hero-board-empty">Sem registros</p>')+'</div></section>';}).join('')+'</div></div>';
  }
  /* 0.84.1 (pedido do gestor) · o quadro com o desenho do #p-pen do Ex Officio: papel pontilhado com filete verde no alto,
     "Diligências" e os números em letra de máquina (em aberto · suas · prioritárias · sem responsável), "+ Nova diligência",
     a faixa de filtros numa linha (buscar · responsáveis · prioridades · só as minhas) e as colunas A fazer · Em andamento ·
     Em revisão · Concluída (empilhadas no painel estreito; a Concluída começa recolhida). */
  /* 0.88.16 (pedido do gestor) · o painel completo das Diligências no desenho das Notificações, o mais igual possível: a mesma
     faixa do alto (números e ações), os recortes com o número de cada um (Em aberto · Minhas · A fazer · Em andamento · Em revisão
     · Concluídas), a lista por dia (Hoje, Ontem, data) e cada diligência como um aviso: ícone num quadro, etiqueta (etapa e
     prioridade), título, quem → responsável · processo · prazo · data, a descrição e, à direita, mover para e responder.
     Clicar no aviso abre "Editar diligência", como antes. O quadro em colunas ficou em pintarDilQuadro (sem uso). */
  var DREC=[['tudo','Em aberto'],['eu','Minhas'],['todo','A fazer'],['doing','Em andamento'],['review','Em revisão'],['done','Concluídas']];
  function pintarDil() {
    var c = $('dil-app'); if (!c) return;
    var q = quem();
    if (!q.on) { c.innerHTML = '<p class="muted gx-v">Entre no painel para ver as diligências.</p>'; return; }
    if (pausa()) { c.innerHTML = pausado('Diligências'); return; }
    var L = D.lista || [], eu = norm(q.usuario), st = function (t) { return STAGE_OK[t.stage] ? t.stage : 'todo'; };
    var meu = function (t) { return norm(t.assignee) === eu || norm(t.creator) === eu; };
    var abertas = L.filter(function (t) { return st(t) !== 'done'; }), minhas = abertas.filter(function (t) { return norm(t.assignee) === eu; });
    if (!DREC.some(function (r) { return r[0] === D.rec; })) D.rec = 'tudo';
    var no = function (r, t) { return r === 'tudo' ? st(t) !== 'done' : r === 'eu' ? st(t) !== 'done' && meu(t) : st(t) === r; };
    var em = function (t) { return String(t.atualizadoEm || t.criadoEm || t.dueDate || ''); };
    var V = L.filter(function (t) { return no(D.rec, t); }).sort(function (a, b) { return em(b).localeCompare(em(a)); });
    var m = '<div class="hd-s"><span><b>' + abertas.length + '</b> em aberto</span><span><b>' + minhas.length + '</b> suas</span><span><b>' + abertas.filter(function (t) { return /^(Alta|Urgente)$/.test(t.urgency); }).length + '</b> prioritárias</span></div>';
    var nova = '<button type="button" class="gx-nav-action" data-gx="nova" title="Nova diligência" aria-label="Nova diligência"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>';
    var rec = '<nav class="hn2-rec" role="tablist" aria-label="Recorte das diligências">' + DREC.map(function (r) { return '<button type="button" role="tab" data-gx-drec="' + r[0] + '" aria-selected="' + (D.rec === r[0]) + '">' + esc(r[1]) + '<i>' + L.filter(function (t) { return no(r[0], t); }).length + '</i></button>'; }).join('') + '</nav>';
    var dia = null, corpo = V.map(function (t) { var d = diaNot(em(t)), h = ''; if (d !== dia) { dia = d; h = '<p class="hn2-dia">' + esc(d) + '</p>'; } return h + avisoDil(t, eu); }).join('');
    c.innerHTML = painelGestao('Diligências', '', atualizaBtn('ler-dil', D.lendo) + nova, m, '') + rec +
      (D.msg ? '<p class="gx-msg' + (/^Não|erro/i.test(D.msg) ? ' err' : '') + '">' + esc(D.msg) + '</p>' : '') +
      (D.erro ? '<p class="gx-v err">' + esc(D.erro) + '</p>' : !D.lista ? '<p class="muted gx-v">Lendo…</p>' : '<div class="hn2-lst">' + (corpo || '<p class="hn2-vz">Nada neste recorte.</p>') + '</div>');
  }
  /* 0.88.24 (pedido do gestor): cada diligência no cartão das Deliberações (MutaCartao.hc), como os avisos das Notificações */
  function avisoDil(t, eu) {
    /* 0.88.24: no cartão das Deliberações (MutaCartao.hc), como as Notificações */
    var stg = STAGE_OK[t.stage] ? t.stage : 'todo', minha = norm(t.assignee) === eu, venc = stg !== 'done' && t.dueDate && t.dueDate < hoje();
    var em = t.atualizadoEm || t.criadoEm || '', hr = horaNot(em);
    var meta = [t.dueDate ? '<span class="' + (venc ? 'venc' : '') + '">prazo ' + esc(data(t.dueDate)) + (venc ? ' · vencida' : '') + '</span>' : '', em ? '<span>' + esc(data(em)) + (hr ? ' · ' + esc(hr) : '') + '</span>' : ''].filter(Boolean).join('<i class="hc-d">·</i>');
    var acao = '<label class="dq-mv"><span class="sr">Mover para</span><select data-gx-etapa="' + esc(t.id) + '" aria-label="Mover para">' + ETAPAS.map(function (e) { return '<option value="' + e[0] + '"' + (e[0] === stg ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select></label>' +
      (minha && stg !== 'done' ? '<button type="button" class="btn line sm" data-gx-dr="' + esc(t.id) + '">Responder</button>' : '');
    var resp = D.resp[t.id] ? '<form class="gx-f dq-resp" data-gx-form="dresp" data-id="' + esc(t.id) + '"><textarea name="texto" rows="3" maxlength="2000" placeholder="Resposta a ' + esc(t.creator || 'quem criou') + ' (conclui a diligência)" required></textarea><label class="gx-conc"><input type="checkbox" name="manter"> manter aberta</label><span class="gx-fb"><button type="button" class="lnk" data-gx-dr="' + esc(t.id) + '">cancelar</button><button type="submit" class="btn solid sm">Responder</button></span></form>' : '';
    var urg = /^(Alta|Urgente)$/.test(t.urgency || '');
    return hc({ p: 'dil', k: urg ? 'urg' : 'dil', tag: (NOME_ET[stg] || 'A fazer') + ' · ' + String(t.urgency || 'Média').toLowerCase(), st: venc ? 'vencida' : stg === 'done' ? 'concluída' : '', stCls: venc ? 'urg' : '', t: t.title || 'Diligência',
      quem: (t.creator || 'alguém') + ' → ' + (t.assignee || 'sem responsável'), cnj: t.numero || '', meta: meta,
      corpo: (t.origem && ORIG_DIL[t.origem] ? '<span class="dq-or">' + ORIG_DIL[t.origem] + '</span>' : '') + (t.description ? '<p class="hc-x">' + esc(t.description) + '</p>' : '') + resp,
      dir: acao, cls: 'dq-av' + (stg === 'done' ? ' lida' : ' novo') + (minha ? ' eu' : ''), attr: ' data-dq="' + esc(t.id) + '" tabindex="0" title="Abrir a diligência"' });
  }


  function pintarDilQuadro() {
    var c = $('dil-app'); if (!c) return;
    var q = quem();
    if (!q.on) { c.innerHTML = '<p class="muted gx-v">Entre no painel para ver as diligências.</p>'; return; }
    if (D.so === undefined) { try { D.so = localStorage.getItem('hero-dil-so') !== '0'; } catch (e) { D.so = true; } }
    var L = D.lista || [], eu = norm(q.usuario);
    var abertas = L.filter(function (t) { return t.stage !== 'done'; }), minhas = abertas.filter(function (t) { return norm(t.assignee) === eu; });
    var V = L.filter(function (t) { return (!D.so || norm(t.assignee) === eu || norm(t.creator) === eu) && (!D.responsavel || norm(t.assignee) === norm(D.responsavel)) && (!D.prioridade || t.urgency === D.prioridade) && (!D.busca || norm([t.title, t.description, t.numero, t.assignee, t.creator].join(' ')).includes(norm(D.busca))); }).sort(ordem);
    var eq = Array.from(new Set(D.equipe.concat(L.map(function (t) { return t.assignee; }).filter(Boolean)))).sort();
    /* 0.84.2 (pedido do gestor): sem o atalho para o quadro do Ex Officio; "+ Nova diligência" vira ícone, na faixa dos números */
    var atu = '<button type="button" class="dq-ic" data-gx="ler-dil" title="Atualizar" aria-label="Atualizar"' + (D.lendo ? ' disabled aria-busy="true"' : '') + '><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 11.7-3L20 9M4 15l2.8 3A7 7 0 0 0 18.5 15"/></svg></button>';
    var num = function (r, n) { return '<span><b>' + n + '</b>' + r + '</span>'; };
    var nova = '<button type="button" class="dq-ic pri" data-gx="nova" title="Nova diligência" aria-label="Nova diligência"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>';
    var cab = '<header class="dq-h"><h2>Diligências</h2></header>' +
      '<div class="dq-sr"><div class="dq-s">' + num('em aberto', abertas.length) + num('suas', minhas.length) + num('prioritárias', abertas.filter(function (t) { return /^(Alta|Urgente)$/.test(t.urgency); }).length) + num('sem responsável', abertas.filter(function (t) { return !t.assignee; }).length) + '</div><div class="dq-acs">' + nova + atu + '</div></div>';
    var filtros = '<div class="dq-f"><input type="search" data-gx-filter="busca" placeholder="Buscar…" aria-label="Buscar diligência" value="' + esc(D.busca) + '">' +
      '<select data-gx-filter="responsavel" aria-label="Responsável"><option value="">Todos os responsáveis</option>' + eq.map(function (n) { return '<option value="' + esc(n) + '"' + (n === D.responsavel ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<select data-gx-filter="prioridade" aria-label="Prioridade"><option value="">Todas as prioridades</option>' + URG.map(function (n) { return '<option value="' + esc(n) + '"' + (n === D.prioridade ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<label class="dq-ck"><input type="checkbox" data-gx-so' + (D.so ? ' checked' : '') + '> Só as minhas</label></div>';
    D.min = D.min || { done: true };
    var colunas = ETAPAS.map(function (e) {
      var G = V.filter(function (t) { return (STAGE_OK[t.stage] ? t.stage : 'todo') === e[0]; }), min = !!D.min[e[0]];
      return '<section class="dq-lane" data-st="' + e[0] + '"><h3><button type="button" data-gx-lane="' + e[0] + '" aria-expanded="' + !min + '"><span>' + esc(e[1]) + '</span><span>' + G.length + '</span></button></h3>' +
        (min ? '' : G.length ? G.map(itemDil).join('') : '<p class="dq-vz">Sem registros</p>') + '</section>';
    }).join('');
    c.innerHTML = '<section class="dq" aria-label="Diligências">' + cab + filtros +
      (D.msg ? '<p class="gx-msg dq-msg' + (/^Não|erro/i.test(D.msg) ? ' err' : '') + '">' + esc(D.msg) + '</p>' : '') +
      (D.erro ? '<p class="gx-v err dq-vz">' + esc(D.erro) + '</p>' : !D.lista ? '<p class="dq-vz">Lendo o quadro…</p>' : '<div class="dq-board">' + colunas + '</div>') + '</section>';
  }
  function etapa(id, st, sel) {
    var t = (D.lista || []).filter(function (x) { return x.id === id; })[0]; if (!t) return;
    sel.disabled = true; D.msg = 'Gravando…';
    ses.api('/api/pendencias', { method: 'PUT', body: JSON.stringify({ id: id, _rev: t._rev, stage: st }) }).then(function (j) {
      if (j && j.task) Object.assign(t, j.task); else t.stage = st;
      D.msg = 'Etapa: ' + NOME_ET[st] + ' · ' + (t.title || ''); badges(); pintarDil();
    }).catch(function (e) { D.msg = 'Não gravou: ' + (e.message || 'erro'); if (e.status === 409) lerDil(); else pintarDil(); });
  }
  function criar(f) {
    var b = campos(f);
    if (!b.title) return;
    var bt = f.querySelector('[type=submit]'); if (bt) bt.disabled = true;
    ses.api('/api/pendencias', { method: 'POST', body: JSON.stringify(b) }).then(function () {
      D.nova = false; D.msg = 'Diligência criada: ' + b.title; D.f = norm(b.assignee) === norm(quem().usuario) ? 'comigo' : 'criei'; return lerDil();
    }).catch(function (e) { if (bt) bt.disabled = false; D.msg = 'Não criou: ' + (e.message || 'erro'); pintarDil(); });
  }

  function campos(f) { var b = {}; ['title', 'assignee', 'urgency', 'dueDate', 'numero', 'description'].forEach(function (k) { b[k] = String((f.elements[k] || {}).value || '').trim(); }); return b; }
  function editar(f) {
    var id = f.getAttribute('data-id'), t = (D.lista || []).filter(function (x) { return x.id === id; })[0]; if (!t) return;
    var b = campos(f); if (!b.title) return; b.id = id; b._rev = t._rev;
    var bt = f.querySelector('[type=submit]'); if (bt) bt.disabled = true;
    ses.api('/api/pendencias', { method: 'PUT', body: JSON.stringify(b) }).then(function (j) {
      if (j && j.task) Object.assign(t, j.task); else Object.assign(t, b);
      delete D.ed[id]; D.msg = 'Diligência gravada: ' + (t.title || ''); badges(); pintarDil();
    }).catch(function (e) { if (bt) bt.disabled = false; D.msg = 'Não gravou: ' + (e.message || 'erro'); if (e.status === 409) { delete D.ed[id]; lerDil(); } else pintarDil(); });
  }
  function excluir(id, bt, aoErro) {
    if (bt) bt.disabled = true;
    ses.api('/api/pendencias?id=' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
      delete D.exc[id]; D.lista = (D.lista || []).filter(function (x) { return x.id !== id; }); D.msg = 'Diligência excluída.'; if (DLG && DLG.open) DLG.close(); badges(); pintarDil();
    }).catch(function (e) { if (bt) bt.disabled = false; if (aoErro) return aoErro(e); D.msg = 'Não excluiu: ' + (e.message || 'erro'); pintarDil(); });
  }
  /* resposta a uma diligência dirigida a quem está conectado: grava a resposta e conclui (como a dúvida no painel /cmt) */
  function responderDil(f) {
    var id = f.getAttribute('data-id'), tx = String(f.elements.texto.value || '').trim(); if (!tx) return;
    var bt = f.querySelector('[type=submit]'); if (bt) bt.disabled = true;
    ses.api('/api/painel?cmt=1', { method: 'POST', body: JSON.stringify({ acao: 'responder', id: id, texto: tx, manter: !!(f.elements.manter && f.elements.manter.checked), origem: 'extensao' }) }).then(function () {
      delete D.resp[id]; D.msg = 'Resposta enviada.'; lerDel(); return lerDil();
    }).catch(function (e) { if (bt) bt.disabled = false; D.msg = 'Não enviou: ' + (e.message || 'erro'); pintarDil(); });
  }

  /* ---------- Deliberações ---------- */
  var X = { quadro:'todas', aba: 'cronologia', categoriasFechadas:{}, dev: {}, dados: null, erro: '', msg: '', lendo: false, resp: {}, conf: {}, nota: {}, app: null, appLidas: null, lendoApp: false, erroApp: '' };
  /* 0.83 · a lista do sino do app */
  function lerApp() {
    var q = quem(); if (!ses || !q.on) return Promise.resolve();
    var usuario = q.usuario; X.lendoApp = true;
    return ses.api('/api/notificacoes').then(function (j) { if (usuario !== quem().usuario) return; X.app = j.events || []; X.appLidas = j.lidas || []; X.erroApp = ''; X.lendoApp = false; sincronizarLeitura(); badges(); pintarGestao(); })
      .catch(function (e) { if (usuario !== quem().usuario) return; X.erroApp = e.message || 'Não foi possível ler as notificações.'; X.lendoApp = false; pintarGestao(); });
  }
  function lerDel() {
    var pa = lerApp();
    if (!ses || !pode(quem())) return pa;
    var usuario=quem().usuario;
    X.lendo = true; pintarGestao();
    return ses.api('/api/painel?cmt=1').then(function (j) { if(usuario!==quem().usuario||!pode(quem()))return; X.dados = j || {}; X.erro = ''; X.lendo = false; sincronizarLeitura(); badges(); pintarGestao(); })
      .catch(function (e) { if(usuario!==quem().usuario)return; X.erro = e.message || 'Não foi possível ler as notificações.'; X.lendo = false; pintarGestao(); });
  }
  function listas() {
    var j = X.dados || {};
    var as = ((j.assinar || {}).assinatura || []).filter(function(a){return a&&a.urg&&a.urg.tipo&&!/^Apreciada/i.test(String(a.urg.situacao||''));}).sort(function (a, b) { return String(a.desde || '').localeCompare(String(b.desde || '')); });
    var assinaturaCNJ=new Set(as.map(function(a){return String(a.cnj||'').replace(/\D/g,'');}));var pend=(j.urgencias||[]).filter(function(u){return u&&u.cnj&&!assinaturaCNJ.has(String(u.cnj).replace(/\D/g,''));});return { as: as, urg: pend, du: j.duvidas || [], pe: j.pedidos || [], so: (j.notificacoes || []).filter(function (n) { return n.tipo === 'sustentacao'; }) };
  }
  /* decisão submetida à assinatura (antes no sino › Desembargador): urgência em destaque e no topo */
  /* 0.83.21 (pedido do gestor) · cartões compactos em três padrões, iguais aqui e no Monitoramento › Pauta (monitor.js):
     pedido de pauta (retirada, adiamento, inclusão: mesmo cartão, só muda o símbolo e a cor do título), solicitação
     (sustentação oral, videoconferência, preferência) e decisão (dúvida, para assinar, para revisão/liberação, com as ações).
     Clicar no número copia; o ícone ao lado abre o processo na HERO. window.MutaCartao serve também ao monitor.js. */
  var HC_IC={ret:'<path d="M6 6l12 12M18 6L6 18"/>',adi:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',inc:'<path d="M12 5v14M5 12h14"/>',
    duv:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5h.01"/>',ass:'<path d="M4 17c3-6 5-9 7-9s0 8 2 8 2-4 4-4 2 3 4 3M4 21h16"/>',
    lib:'<path d="M4 12l16-8-6 16-2.5-6.5z"/>',so:'<circle cx="12" cy="5" r="2.4"/><path d="M7.6 12.5v-.8a4.4 4.4 0 0 1 8.8 0v.8"/><path d="M4.5 12.5h15l-1.2 2.8H5.7z"/><path d="M8 15.3V20.5h8v-5.2M6 20.5h12"/>',
    vid:'<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M10 16.5 9 20.5h6l-1-4M7 20.5h10"/><rect x="5" y="6" width="3.6" height="3.6" rx=".6"/><circle cx="14.5" cy="8.3" r="1.9"/><path d="M11.2 14a3.3 3.3 0 0 1 6.6 0"/>',pref:'<circle cx="7.5" cy="5" r="2.4"/><path d="M3.5 20.5v-6.8a4 4 0 0 1 4-4h.5"/><path d="M11 8.5h8.5v12H11z"/><path d="m15.25 10.6.6 1.25 1.35.2-1 .95.25 1.35-1.2-.65-1.2.65.25-1.35-1-.95 1.35-.2z"/><path d="M13 17h4.5M13 19h3M6.5 14.5l3 2.2 2.4-1.7"/>',
    not:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',urg:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17h.01"/>',
    ses:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',dil:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12l3 3 5-6"/>',
    cheg:'<path d="M7 7l10 10M17 9v8H9"/>',aus:'<path d="M4 11l8-7 8 7v9H4z"/>'};
  var HC_TAG={ret:'Retirada',adi:'Adiamento',inc:'Inclusão',so:'Sustentação oral',vid:'Videoconferência',pref:'Preferência',duv:'Dúvida',ass:'Para assinatura',lib:'Para liberação'};
  function hcSvg(k,n){return '<svg viewBox="0 0 24 24" width="'+(n||14)+'" height="'+(n||14)+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(HC_IC[k]||HC_IC.not)+'</svg>';}
  var HC_AB='<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
  /* 0.83.22 · um só cartão para todos os tipos, no padrão das notificações (ícone em caixa, etiqueta do tipo em caixa alta,
     título, linha de quem · número · data em mono); o tipo muda só a cor do ícone e da etiqueta.
     o = {p: família (ped|sol|dec|not), k: tipo, tag, t: título, quem, cnj, meta, st, stCls, corpo, dir: coluna à direita} */
  function hc(o){
    var cnj=o.cnj?String(o.cnj):'';
    var n=[o.quem?'<span class="hc-q">'+esc(o.quem)+'</span>':'',cnj?'<span class="hc-nn"><button type="button" class="hc-cnj" data-hc-cp="'+esc(cnj)+'" title="Copiar o número">'+esc(cnj)+'</button><button type="button" class="hc-ab" data-hc-ab="'+esc(cnj)+'" title="Abrir o processo" aria-label="Abrir o processo">'+HC_AB+'</button></span>':'',o.meta||''].filter(Boolean);
    return '<article class="hc hc-'+o.p+' hc-'+o.k+(o.fim?' fim':'')+(o.cls?' '+o.cls:'')+'"'+(o.attr||'')+'>'+
      '<span class="hc-ic">'+hcSvg(o.k,15)+'</span><div class="hc-b">'+
      '<div class="hc-h"><span class="hc-tg">'+esc(o.tag||HC_TAG[o.k]||'Aviso')+'</span>'+(o.st?'<span class="hc-st'+(o.stCls?' '+o.stCls:'')+'">'+o.st+'</span>':'')+'</div>'+
      (o.t?'<b class="hc-t">'+esc(o.t)+'</b>':'')+
      (n.length?'<div class="hc-n">'+n.join('<i class="hc-d">·</i>')+'</div>':'')+
      (o.corpo||'')+'</div>'+(o.dir?'<div class="hc-r">'+o.dir+'</div>':'')+'</article>';
  }
  window.MutaCartao={hc:hc,svg:hcSvg,esc:esc};
  document.addEventListener('click',function(e){
    var c=e.target.closest&&e.target.closest('[data-hc-cp]');
    if(c){e.preventDefault();var n=c.dataset.hcCp;try{navigator.clipboard.writeText(n);}catch(er){}c.classList.add('ok');c.setAttribute('data-copiado','copiado');setTimeout(function(){c.classList.remove('ok');c.removeAttribute('data-copiado');},1000);return;}
    var b=e.target.closest&&e.target.closest('[data-hc-ab]');
    if(b){e.preventDefault();var BR=window.MutaProntuarioBridge;if(window.MutaAbas)window.MutaAbas.ir('pront');if(BR&&BR.abrirProcesso)BR.abrirProcesso(b.dataset.hcAb);}
  });
  function itemAs(a) {
    var u = a.urg, ab = X.dev[a.cnj], meta = [];
    if (a.aguarda != null) meta.push(a.aguarda ? 'aguarda ' + a.aguarda + ' d' : 'liberada hoje');
    if (a.prazo) meta.push('<span class="' + (a.prazo < hoje() ? 'venc' : '') + '">prazo ' + esc(data(a.prazo)) + '</span>');
    if (a.meta) meta.push('Meta');
    var caso = [a.classe, a.assunto].filter(Boolean).join(' · ');
    var st = u ? 'Urgência' + (u.tipo ? ' · ' + esc(u.tipo) : '') + (u.espera != null ? ' · ' + u.espera + ' d' : '') : 'a assinar';
    var corpo = (a.titulo && a.topico && a.topico !== a.titulo ? '<p class="hc-x">' + esc(a.topico) + '</p>' : '') +
      (caso || a.partes ? '<p class="hc-mm">' + esc([caso, a.partes].filter(Boolean).join(' · ')) + '</p>' : '') +
      (a.notaAtencao || a.atencao ? '<p class="hc-at"><b>Atenção do revisor:</b> ' + esc(a.notaAtencao || a.atencao) + '</p>' : '') + (a.obs ? '<p class="hc-mm">' + esc(a.obs) + '</p>' : '') +
      trilha(a.dataMinuta, a.dataCorrecao, a.desde, 'a') +
      (ab ? formDev(a.cnj, [a.servidor, a.corretor], '')
        : '<div class="gx-ac hc-ac"><span class="gx-bt"><button type="button" class="btn sm ok" data-gx-ass="' + esc(a.cnj) + '" title="Registra no app do gabinete que a decisão foi assinada (a assinatura em si é no PJe)">Marcar assinada</button><button type="button" class="btn sm" data-gx-dev="' + esc(a.cnj) + '">Devolver com apontamento</button></span></div>');
    /* 0.88: o pronunciamento com o rótulo dos quatro tipos (a monocrática do art. 932 aparece como terminativa) */
    var ta = a.tipoAto && window.VOC && VOC.norm ? VOC.norm('pronunc', a.tipoAto) : a.tipoAto; if (ta === 'Decisão monocrática (art. 932)') ta = 'Decisão monocrática terminativa (art. 932)';
    return hc({ p: 'dec', k: 'ass', t: [ta || 'Decisão', a.titulo || a.topico].filter(Boolean).join(' · '), quem: [a.servidor, a.corretor].filter(Boolean).join(' → '), meta: meta.join(' · '), st: st, stCls: u ? 'urg' : '', cnj: a.cnj, corpo: corpo, cls: u ? 'gx-urg' : '', attr: ' data-cnj="' + esc(a.cnj) + '"' });
  }
  function itemUrg(a){var etapa=a.assinado?'Assinada · urgência ainda aberta':a.dataLiberacao?'Liberada · conferir situação':'';return '<article class="gx-it gx-urg hero-board-urg"><div class="gx-h"><b class="gx-t">'+esc(a.tipo||'Urgência')+'</b>'+(a.nivel?'<span class="gx-c gx-urgc u-'+esc(norm(a.nivel))+'">'+esc(a.nivel)+'</span>':'')+(a.espera!=null?'<span class="gx-c">'+esc(a.espera)+' d de espera</span>':'')+'</div><div class="hero-board-process">'+copiaBtn(a.cnj)+'<button type="button" class="gx-nav-action" data-gx-open="'+esc(a.cnj)+'" title="Abrir prontuário" aria-label="Abrir prontuário">↗</button></div>'+(a.servidor||a.corretor?'<div class="hero-board-meta"><div><small>Minuta</small><b>'+esc(a.servidor||'—')+'</b></div><div><small>Correção</small><b>'+esc(a.corretor||'—')+'</b></div></div>':'')+'<p class="gx-m">'+[a.pedidoEm?'Pedido em '+data(a.pedidoEm):'',a.situacao,etapa].filter(Boolean).map(esc).join(' · ')+'</p>'+(a.obs?'<p class="gx-tx">'+esc(a.obs)+'</p>':'')+'</article>';}
  function itemDu(d) {
    var ab = X.resp[d.id];
    var meta = [esc(diaMes(d.em)), d.prazo ? '<span class="' + (d.prazo < hoje() ? 'venc' : '') + '">até ' + esc(data(d.prazo)) + '</span>' : ''].filter(Boolean).join(' · ');
    var corpo = (d.texto ? '<p class="hc-x">' + esc(d.texto) + '</p>' : '') + (d.resposta ? '<p class="hc-mm">Resposta anterior: ' + esc(d.resposta) + '</p>' : '') +
      (ab ? '<form class="gx-f" data-gx-form="responder" data-id="' + esc(d.id) + '"><textarea name="texto" rows="3" maxlength="2000" placeholder="Resposta a ' + esc(d.de || 'quem perguntou') + '" required></textarea>' +
        '<label class="gx-conc"><input type="checkbox" name="manter"> manter a dúvida aberta</label><span class="gx-fb"><button type="button" class="lnk" data-gx-resp="' + esc(d.id) + '">cancelar</button><button type="submit" class="btn solid sm">Responder</button></span></form>'
        : '<div class="gx-ac hc-ac"><button type="button" class="btn sm" data-gx-resp="' + esc(d.id) + '">Responder</button></div>');
    return hc({ p: 'dec', k: 'duv', t: String(d.titulo || '').replace(/^Dúvida\s*·\s*/i, '') || 'Dúvida sobre o processo', quem: d.de, meta: meta, st: d.prioridade && d.prioridade !== 'Média' ? esc(d.prioridade) : 'a responder', stCls: d.prioridade && /alta|urg/i.test(d.prioridade) ? 'urg' : 'pend', cnj: d.numero, corpo: corpo, attr: ' data-id="' + esc(d.id) + '"' });
  }
  function itemPe(p) {
    var cf = X.conf[p.id], ret = p.tipo === 'retirada';
    var meta = [p.sessao ? 'sessão ' + esc(data(p.sessao)) : '', esc(diaMes(p.em))].filter(Boolean).join(' · ');
    var corpo = (p.razao && p.texto ? '<p class="hc-x">' + esc(p.texto) + '</p>' : '') +
      (p.resposta ? '<p class="hc-mm">Resposta anterior: ' + esc(p.resposta) + '</p>' : '') +
      '<textarea class="gx-nota" data-gx-nota="' + esc(p.id) + '" rows="1" maxlength="600" placeholder="Observação (opcional), vai na resposta">' + esc(X.nota[p.id] || '') + '</textarea>' +
      (cf ? '<div class="gx-ac gx-cf hc-ac"><span>' + (cf === 'defere' ? 'Deferir' : 'Indeferir') + ' o pedido de ' + (ret ? 'retirada' : 'adiamento') + (p.numero ? ' de ' + esc(p.numero) : '') + '?' + (cf === 'defere' ? ' A pauta registra o item como ' + (ret ? 'Retirado' : 'Adiado') + '.' : '') + '</span>' +
        '<span><button type="button" class="lnk" data-gx-pe="cancelar" data-id="' + esc(p.id) + '">cancelar</button><button type="button" class="btn solid sm" data-gx-pe="confirmar" data-id="' + esc(p.id) + '">Confirmar</button></span></div>'
        : '<div class="gx-ac hc-ac"><button type="button" class="btn sm ok" data-gx-pe="defere" data-id="' + esc(p.id) + '">Deferir</button><button type="button" class="btn sm" data-gx-pe="indefere" data-id="' + esc(p.id) + '">Indeferir</button></div>');
    return hc({ p: 'ped', k: ret ? 'ret' : 'adi', t: p.razao || p.texto || (ret ? 'Pedido de retirada de pauta' : 'Pedido de adiamento'), quem: p.de, meta: meta, st: 'pendente', stCls: 'pend', cnj: p.numero, corpo: corpo, attr: ' data-id="' + esc(p.id) + '"' });
  }
  function indicadorSo(t){t=String(t||'');var v=/prefer/i.test(t)?['pref','Preferência']:/presenc/i.test(t)?['pres','Presencial']:/v[ií]deo|virtual/i.test(t)?['video','Videoconferência']:['neutro','Modalidade não informada'];return '<span class="gx-c hero-so-tipo" data-modal="'+v[0]+'" title="'+esc(t||'Modalidade não informada')+'">'+v[1]+'</span>';}
  function indicadorSessaoSo(d){return '<span class="gx-c hero-so-sessao" title="Sessão de julgamento">'+esc(d||'Sessão a definir')+'</span>';}
  function itemSo(s) {
    return '<article class="gx-it" data-id="' + esc(s.id) + '"><div class="gx-h hero-so-head">' + indicadorSo([s.modalidade,s.titulo,s.tipo].filter(Boolean).join(' · ')) + indicadorSessaoSo(s.sessao?data(s.sessao):'') +
      (s.aVincular ? '<span class="gx-c venc" title="Ainda sem item correspondente na pauta">a vincular</span>' : s.item ? '<span class="gx-c">item ' + esc(s.item) + '</span>' : '') + '</div>' +
      '<p class="gx-m">' + [copiaBtn(s.numero), s.em ? 'recebido em ' + esc(diaMes(s.em)) : ''].filter(Boolean).join(' · ') + '</p>' +
      ((s.advogado || s.parte) ? '<p class="gx-tx">' + [s.advogado ? esc(s.advogado) + (s.oab ? ' (OAB ' + esc(s.oab) + ')' : '') : '', s.parte ? 'por ' + esc(s.parte) : ''].filter(Boolean).join(', ') + '</p>' : '') + '</article>';
  }
  function grupoDel(t,L,fn,empty,tone){return '<section class="hero-gx-group" data-tone="'+esc(tone||'neutro')+'"><header><b>'+esc(t)+'</b><small>'+L.length+'</small></header>'+(L.length?L.map(fn).join(''):'<p class="muted gx-v">'+esc(empty)+'</p>')+'</section>';}
  /* 0.83: as notificações são as do app; dúvidas, pedidos e assinaturas ficam em paraDecidir */
  var TIPO_APP={comunicado:'comunicado','aviso-geral':'aviso',pauta:'pauta',processos:'pauta',prazo:'pauta',pendencia:'diligencia',ausencia:'ausencia','pedido-sessao':'sustentacao',chegada:'chegada',chegadas:'chegada'};
  function notificacoes(){
    return (X.app||[]).map(function(e){return {id:e.id,acao:e.action||'',pedidoId:e.pedidoId||'',tipo:TIPO_APP[e.action]||'aviso',em:e.time,titulo:e.title||'',texto:e.message||'',de:e.user||'',numero:e.numero||'',sessao:e.sessao||'',link:e.link||'',linkTxt:e.linkTxt||'',nivel:e.nivel||''};});
  }
  /* 0.83.9 · Para deliberar: (1) dúvidas e solicitações; (2) decisões terminativas para assinar e votos para liberar;
     (3) decisões interlocutórias e despachos. O pronunciamento (Mono - Tipo de ato) separa (2) de (3): interlocutória,
     despacho e decisão de urgência vão para (3); as demais (art. 932, admissibilidade, retratação, homologação) e o sem
     pronunciamento, para (2). Votos para liberar: itens corrigidos e ainda não liberados da próxima pauta (/api/painel › pauta). */
  function grupoAto(t){return /interlocut|despacho|urg[eê]ncia/i.test(String(t||''))?'inter':'term';}
  function paraDecidir(L){
    var j=X.dados||{},as=((j.assinar||{}).assinatura)||[],pa=j.pauta||{};
    var vo=(pa.itens||[]).filter(function(it){return it&&it.etapa==='corrigido';}).map(function(it){return Object.assign({sessao:pa.date},it);});
    var term=as.filter(function(a){return grupoAto(a.tipoAto)==='term';}),inter=as.filter(function(a){return grupoAto(a.tipoAto)==='inter';});
    return {du:L.du,pe:L.pe,term:term,vo:vo,inter:inter,n:L.du.length+L.pe.length+as.length+vo.length};
  }
  /* 0.83.20 (pedido do gestor) · trilha das etapas (Minutado › Corrigido › Liberado › último passo) só nos cartões que têm
     devolutiva: a decisão a assinar (último passo: Assinatura) e o voto a liberar (último passo: Liberação) */
  var TR_IC={m:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',c:'<path d="M5 12.5l4.5 4.5L19 7"/>',l:'<path d="M4 12l16-8-6 16-2.5-6.5z"/>',a:'<path d="M4 17c3-6 5-9 7-9s0 8 2 8 2-4 4-4 2 3 4 3M4 21h16"/>'};
  function trIc(k){return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(TR_IC[k]||'')+'</svg>';}
  function trilha(dm,dc,dl,ult){
    var lib=!!dl,cor=!!dc||lib,min=!!dm||cor,dd=function(v){return v?esc(String(v).slice(0,10).split('-').reverse().slice(0,2).join('/')):'—';};
    var p=function(cls,ic,rot,dt){return '<li class="'+cls+'"><i>'+trIc(ic)+'</i><b>'+rot+'</b><small>'+dt+'</small></li>';};
    return '<ol class="mdk-stp hero-trilha" aria-label="Etapas">'+p(min?'s1':'sn','m','Minutado',dd(dm))+p(cor?'s2':min?'sk':'sn','c',cor?'Corrigido':'Sem correção',dd(dc))+
      (ult==='a'?p('s3','l','Liberado',dd(dl))+p('sp','a','Assinatura','a assinar'):p('sp','l','Liberação','a liberar'))+'</ol>';
  }
  function formDev(cnj,pessoas,ses){
    return '<form class="gx-f" data-gx-form="devolver" data-cnj="'+esc(cnj)+'"'+(ses?' data-ses="'+esc(ses)+'"':'')+'><textarea name="texto" rows="3" maxlength="2000" placeholder="O que ajustar" required></textarea>'+
      '<label class="gx-et">Para <select name="para">'+pessoas.filter(Boolean).map(function(n){return '<option>'+esc(n)+'</option>';}).join('')+'</select></label>'+
      '<span class="gx-fb"><button type="button" class="lnk" data-gx-dev="'+esc(cnj)+'">cancelar</button><button type="submit" class="btn solid sm">Enviar devolutiva</button></span></form>';
  }
  function itemVoto(it){
    var av=(it.pendencias||[]).concat(it.avisos||[]).filter(Boolean).slice(0,3);
    var meta=[it.item?'item '+esc(it.item):'',it.sessao?'sessão '+esc(data(it.sessao)):'',it.meta?'Meta':''].filter(Boolean).join(' · ');
    var corpo=(av.length?'<p class="hc-at">'+av.map(function(x){return esc(typeof x==='string'?x:(x.texto||x.titulo||''));}).join(' · ')+'</p>':'')+
      trilha(it.dataMinuta,it.dataCorrecao,'','l')+
      (X.dev[it.cnj]?formDev(it.cnj,[it.servidor,it.corretor],it.sessao):
      '<div class="gx-ac hc-ac"><span class="gx-bt"><button type="button" class="btn sm ok" data-gx-lib="'+esc(it.cnj)+'" data-ses="'+esc(it.sessao||'')+'" title="Registra no app do gabinete que o voto foi liberado (a liberação em si é no PJe)">Marcar liberado</button><button type="button" class="btn sm" data-gx-dev="'+esc(it.cnj)+'">Devolver com apontamento</button></span></div>');
    return hc({p:'dec',k:'lib',t:['Voto',it.classe,it.assunto].filter(Boolean).join(' · '),quem:[it.servidor,it.corretor].filter(Boolean).join(' → '),meta:meta,st:'a liberar',stCls:'pend',cnj:it.cnj,corpo:corpo,attr:' data-cnj="'+esc(it.cnj)+'"'});
  }
  function secDelib(k,t,n,html){
    var aberto=X.categoriasFechadas[k]!=null?!X.categoriasFechadas[k]:n>0;
    return '<details class="hn-sub" data-not-group="'+k+'"'+(aberto?' open':'')+'><summary><b>'+esc(t)+'</b><span class="hn-n">'+n+'</span></summary>'+(n?html:'<p class="muted hn-vz">Nada pendente.</p>')+'</details>';
  }
  function chaveLida(n){return String(n.id||[n.tipo,n.numero,n.titulo].join('|'))+'|'+String(n.em||'');}
  function leituraLocal(u){try{var v=JSON.parse(localStorage.getItem('hero-not-lidas:'+norm(u))||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch(e){return {};}}
  function leituraNot(){var m=Object.assign(Object.create(null),leituraLocal(quem().usuario));((X.dados||{}).notificacoesLidas||[]).concat(X.appLidas||[]).forEach(function(k){m[k]=true;});return m;}
  var syncLeitura=false;
  function sincronizarLeitura(){
    var u=quem().usuario,rem=X.appLidas;if(!Array.isArray(rem)||syncLeitura)return;
    var conhecidos=new Set(rem),local=leituraLocal(u),chaves=Object.keys(local).filter(function(k){return local[k]===true&&!conhecidos.has(k)&&k.length<=512;}).slice(0,200);
    if(!chaves.length)return;syncLeitura=true;
    ses.api('/api/notificacoes?lida=1',{method:'POST',body:JSON.stringify({chaves:chaves})}).then(function(j){
      if(u!==quem().usuario)return;
      X.appLidas=Array.from(new Set((X.appLidas||[]).concat(j.lidas||chaves)));
      var m=leituraLocal(u);chaves.forEach(function(k){delete m[k];});try{localStorage.setItem('hero-not-lidas:'+norm(u),JSON.stringify(m));}catch(e){}
      badges();pintarDel();
    }).catch(function(){if(u===quem().usuario){X.msg='Leitura salva neste dispositivo; sincronização pendente.';pintarDel();}}).finally(function(){syncLeitura=false;});
  }
  /* 0.77.58: abrir Notificações conta como visto — o número da aba e o do ícone se limpam; os itens seguem destacados como não lidos até "Marcar lida" ou "Marcar todas como lidas" */
  function vistasLocal(u){try{var v=JSON.parse(localStorage.getItem('hero-not-vistas:'+norm(u))||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch(e){return {};}}
  function naoVistas(){if(!X.app)return 0;var lidas=leituraNot(),v=vistasLocal(quem().usuario);return notificacoes().filter(function(n){var k=chaveLida(n);return !lidas[k]&&!v[k];}).length;}
  function avisarFundo(){try{chrome.runtime.sendMessage({tipo:'muta-app-visto'}).catch(function(){});}catch(e){}}
  function marcarVistas(){var c=$('del-app');if(!X.app||!c||!c.offsetParent||document.visibilityState==='hidden')return;var u=quem().usuario,m={};notificacoes().forEach(function(n){m[chaveLida(n)]=true;});try{localStorage.setItem('hero-not-vistas:'+norm(u),JSON.stringify(m));}catch(e){}avisarFundo();}
  function marcarTodas(){var u=quem().usuario,m=leituraLocal(u),lidas=leituraNot(),n=0;notificacoes().forEach(function(x){var k=chaveLida(x);if(!lidas[k]){m[k]=true;n++;}});try{localStorage.setItem('hero-not-lidas:'+norm(u),JSON.stringify(m));X.msg=n?(n===1?'1 notificação marcada como lida.':n+' notificações marcadas como lidas.'):'';}catch(e){X.msg='Não foi possível registrar a leitura neste dispositivo.';}avisarFundo();badges();pintarDel();sincronizarLeitura();}
  function marcarNot(k){var u=quem().usuario,m=leituraLocal(u);m[k]=true;try{localStorage.setItem('hero-not-lidas:'+norm(u),JSON.stringify(m));}catch(e){X.msg='Não foi possível registrar a leitura neste dispositivo.';}badges();pintarDel();sincronizarLeitura();}
  function itemNot(n,lidas){
    var pend=n.tipo==='duvida'||n.tipo==='pedido',k=chaveLida(n);
    var base=pend?(n.tipo==='duvida'?itemDu(n.registro):itemPe(n.registro)):'';
    var titulo={diligencia:'Diligência',ausencia:'Ausência',chegada:'Chegada do PJe',comunicado:'Comunicado',aviso:'Aviso',sustentacao:'Sustentação / preferência',assinatura:'Assinatura',urgencia:'Urgência',sessao:'Sessão',pauta:'Pauta'}[n.tipo]||'Aviso';
    var cnj=n.numero||n.cnj||(n.registro||{}).numero||'';
    var acao='<div class="hero-not-actions">'+(cnj?'<button type="button" class="lnk" data-gx-open="'+esc(cnj)+'" title="Abrir prontuário" aria-label="Abrir prontuário">↗</button>':'')+(lidas[k]?'<small>Lida</small>':'<button type="button" class="lnk" data-gx-read="'+esc(k)+'">Marcar lida</button>')+'</div>';
    if(!pend)return notLinha(n,lidas,k,cnj);
    return '<div class="hero-not-entry'+(lidas[k]?' is-read':'')+'">'+(pend?base:'<article class="gx-it hero-not-item"><div class="hero-not-meta"><span>'+esc(titulo)+'</span><small>'+esc(diaMes(n.em))+'</small></div><b>'+esc(n.titulo||titulo)+'</b><p class="gx-m">'+[n.de?esc(n.de):'',copiaBtn(cnj),n.sessao?'Sessão '+esc(data(n.sessao)):'',n.item?'Item '+esc(n.item):'',n.aVincular?'A vincular':''].filter(Boolean).join(' · ')+'</p>'+(n.texto?'<details class="hero-not-detail"><summary>Detalhes</summary><p class="gx-tx">'+esc(n.texto)+'</p></details>':'')+(n.link?'<p class="gx-m"><a href="'+esc(/^https?:/.test(n.link)?n.link:site()+n.link)+'" target="_blank" rel="noopener">'+esc(n.linkTxt||'Abrir link')+' ↗</a></p>':'')+((n.advogado||n.parte)?'<p class="gx-m">'+esc([n.advogado,n.oab?'OAB '+n.oab:'',n.parte].filter(Boolean).join(' · '))+'</p>':'')+'</article>')+acao+'</div>';
  }
  /* 0.83.4 · linha de notificação no padrão do sino do Ex Officio (.nt): ícone, título, texto, hora à direita e a ação
     (Abrir item / Abrir sessão / Abrir); não lida destacada, com ✓ para marcar lida */
  var NIC_HERO={'pedido-sessao':'▤','aviso-geral':'📣',processos:'✎',pendencia:'☑',ausencia:'⌂',pauta:'▤',prazo:'◷',chegada:'↘',chegadas:'↘'};
  function tempoNot(t){var d=new Date(t);if(isNaN(d))return '';var m=Math.round((Date.now()-d)/6e4);return m<1?'agora':m<60?'há '+m+' min':m<1440?'há '+Math.round(m/60)+' h':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
  function notLinha(n,lidas,k,cnj){
    /* 0.83.22: a notificação usa o mesmo cartão (MutaCartao.hc), família "not"; não lida destacada, com ✓ para marcar lida */
    var lida=!!lidas[k];
    var kk={assinatura:'ass',liberacao:'lib',urgencia:'urg',sessao:'ses',pauta:'ses',diligencia:'dil',sustentacao:'so',preferencia:'pref',chegada:'cheg',ausencia:'aus'}[n.tipo]||({chegada:'cheg',chegadas:'cheg',ausencia:'aus',pauta:'ses','pedido-sessao':'ses',pendencia:'dil',processos:'ass'}[n.acao])||'not';
    var tag={assinatura:'Para assinatura',liberacao:'Para liberação',urgencia:'Urgência',sessao:'Sessão',pauta:'Pauta',diligencia:'Diligência',sustentacao:'Sustentação',preferencia:'Preferência',chegada:'Chegada do PJe',ausencia:'Ausência',comunicado:'Comunicado',aviso:'Aviso'}[n.tipo]||'Aviso';
    var acao=n.sessao?(cnj?'<button type="button" class="btn line sm" data-gx-open="'+esc(cnj)+'">Abrir item</button>':'<a class="btn line sm" target="_blank" rel="noopener" href="'+esc(site()+'/#controle:'+String(n.sessao).slice(0,10))+'">Abrir sessão</a>'):cnj?'<button type="button" class="btn line sm" data-gx-open="'+esc(cnj)+'">Abrir</button>':'';
    var corpo=(n.texto?'<p class="hc-x hc-mm">'+esc(n.texto)+'</p>':'')+(n.link?'<a class="hn-lk" href="'+esc(/^https?:/.test(n.link)?n.link:site()+n.link)+'" target="_blank" rel="noopener">'+esc(n.linkTxt||'Abrir link')+' ↗</a>':'');
    var dir=acao+(cnj&&window.MutaPjeAbrir?MutaPjeAbrir.botao(cnj):'')+(lida?'':'<button type="button" class="lnk hn-ok" data-gx-read="'+esc(k)+'" title="Marcar lida" aria-label="Marcar lida">✓ lida</button>');
    return hc({p:'not',k:kk,tag:tag,t:n.titulo||tag,quem:n.de,cnj:cnj,meta:esc(tempoNot(n.em)),corpo:corpo,dir:dir,cls:'hn'+(lida?' lida':' novo')+(n.nivel&&n.nivel!=='info'?' hn-'+esc(n.nivel):'')});
  }
  function categoriaNot(n){
    if(n.tipo==='duvida')return 'duvida';
    if(n.tipo==='pedido')return 'pedido';
    if(n.tipo==='sustentacao'||n.tipo==='preferencia')return 'sustentacao';
    if(n.tipo==='assinatura'||n.tipo==='liberacao')return 'assinatura';
    if(n.tipo==='urgencia')return 'urgencia';
    if(n.tipo==='sessao'||n.tipo==='pauta')return 'pauta';
    if(n.tipo==='comunicado'||n.tipo==='equipe')return 'comunicado';
    if(n.tipo==='diligencia'||n.tipo==='ausencia'||n.tipo==='chegada')return n.tipo;
    return 'aviso';
  }
  var NOT_CATS=[['duvida','Dúvidas'],['pedido','Solicitações'],['sustentacao','Sustentações e preferências'],['assinatura','Assinaturas e liberações'],['urgencia','Urgências'],['pauta','Pauta e sessões'],['diligencia','Diligências'],['chegada','Chegadas do PJe'],['comunicado','Comunicados'],['ausencia','Ausências'],['aviso','Avisos do gabinete']];
  function agruparNot(N,lidas){
    return NOT_CATS.map(function(g){
      var V=N.filter(function(n){return categoriaNot(n)===g[0];});
      if(!V.length)return '';
      var nl=V.filter(function(n){return !lidas[chaveLida(n)];}).length;
      return '<details class="hero-not-group hero-gx-group" data-not-group="'+g[0]+'"'+(!X.categoriasFechadas[g[0]]?' open':'')+'><summary><b>'+esc(g[1])+'</b><small>'+V.length+(nl?' · '+nl+' não lidas':'')+'</small></summary>'+V.map(function(n){return itemNot(n,lidas);}).join('')+'</details>';
    }).join('');
  }
  var REV={u:'',lista:null,erro:'',seq:0};
  function pintarRevisoes(c){if(!c)return;var q=quem(),old=c.querySelector('#hero-not-revisoes');if(old)old.remove();if(pausa())return;if(!q.on||REV.u!==q.usuario)return;var d=document.createElement('section');d.id='hero-not-revisoes';d.className='hero-not-local-group';var h=document.createElement('div');h.className='hero-not-local-head';h.textContent='Revisões operacionais comigo'+(REV.lista?' · '+REV.lista.length:'');d.append(h);
    if(REV.erro||REV.lista===null||!REV.lista.length){var p=document.createElement('p');p.className='muted gx-v';p.textContent=REV.erro||(!REV.lista?'Consultando…':'Nenhuma revisão em aberto.');d.append(p);}
    (REV.lista||[]).forEach(function(t){var a=document.createElement('article');a.className='gx-it';var b=document.createElement('b');b.textContent=t.title;var s=document.createElement('small');s.className='muted';s.textContent=(NOME_ET[t.stage]||t.stage)+' · '+(t.creator||'Equipe');var btn=document.createElement('button');btn.className='btn line sm';btn.type='button';btn.textContent='Abrir processo';btn.dataset.gxOpen=t.numero;a.append(b,s,btn);d.append(a);});c.append(d);
  }
  function lerRevisoes(){var q=quem(),u=q.usuario,seq=++REV.seq;if(!q.on){REV.u='';REV.lista=null;REV.erro='';pintarRevisoes($('del-app'));return Promise.resolve();}if(REV.u!==u){REV.u=u;REV.lista=null;REV.erro='';}return ses.api('/api/pendencias?revisao=1').then(function(r){if(seq!==REV.seq||quem().usuario!==u)return;REV.lista=r.tasks||[];REV.erro='';pintarRevisoes($('del-app'));},function(e){if(seq!==REV.seq||quem().usuario!==u)return;REV.erro=e.message||'Falha ao consultar revisões.';pintarRevisoes($('del-app'));});}
  function pintarChegadas(c){var slot=(c||document).querySelector('#hn-cheg-slot');if(slot)slot.innerHTML=window.MutaMonitor&&MutaMonitor.compactoHtml?MutaMonitor.compactoHtml():'';}
  document.addEventListener('hero:chegadas',function(){var c=$('del-app');if(c&&c.offsetParent)pintarChegadas(c);});
  /* 0.84 (pedido do gestor) · Notificações no padrão do painel do Desembargador (/cmt › cmtNotif): recortes Tudo · Equipe ·
     Sessões · Sustentações · Dúvidas e pedidos · Assinatura · Urgências, com o número de cada um; os avisos por dia (Hoje,
     Ontem, data), cada um com o ícone do recorte num quadro, a etiqueta (dúvida, para assinatura, urgência…), o título, a linha
     de quem · processo · data, o texto e a ação à direita (Abrir ficha, Decidir, Abrir). A lista é a do sino do app, com o
     "lido" do servidor; ao Desembargador e ao gestor somam-se, como no /cmt, as dúvidas, os pedidos, as assinaturas e as
     urgências do painel (/api/painel?cmt=1 › notificacoes), que não têm "lido": saem quando decididos (Para deliberar). */
  var NREC=[['tudo','Tudo'],['eq','Equipe'],['se','Sessões'],['so','Sustentações'],['du','Dúvidas e pedidos'],['as','Assinatura'],['ur','Urgências']];
  var NICO={eq:'<path d="M4 5h16v12H8l-4 3z"/>',se:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',so:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    du:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.7-2.5 2-2.5 3.5M12 17h.01"/>',as:'<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',ur:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17h.01"/>'};
  var NRT={duvida:'dúvida',pedido:'possível retirada ou adiamento',assinatura:'para assinatura',urgencia:'urgência'};
  function nSvg(g,n){return '<svg viewBox="0 0 24 24" width="'+(n||15)+'" height="'+(n||15)+'" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(NICO[g]||NICO.eq)+'</svg>';}
  function recorteNot(n){
    if(n.tipo==='duvida'||n.tipo==='pedido')return 'du';if(n.tipo==='assinatura')return 'as';if(n.tipo==='urgencia')return 'ur';
    var t=(n.titulo||'')+' '+(n.texto||'');
    if(n.tipo==='sustentacao'||/sustenta|prefer/i.test(t))return 'so';
    if(n.tipo==='chegada'&&/urg|liminar|tutela/i.test(t))return 'ur';
    if(n.tipo==='comunicado')return 'eq';
    if(n.tipo==='pauta'||/pauta|sess|minuta|libera|entrega|prazo|marco/i.test(t))return 'se';
    return 'eq';
  }
  /* as do painel do relator que pedem decisão (como no /cmt); sem "lido" */
  function pendentesCmt(){
    if(!pode(quem())||!X.dados)return [];
    return ((X.dados||{}).notificacoes||[]).filter(function(n){return /^(duvida|pedido|assinatura|urgencia)$/.test(n.tipo);})
      .map(function(n){return {id:n.id,tipo:n.tipo,em:n.em||'',titulo:n.titulo||'',texto:n.texto||'',de:n.de||'',numero:n.numero||'',sessao:n.sessao||'',pend:true};});
  }
  function diaNot(d){d=String(d||'').slice(0,10);if(!d)return 'Sem data';var hj=hoje();if(d===hj)return 'Hoje';var on=new Date(Date.parse(hj+'T12:00:00Z')-864e5).toISOString().slice(0,10);return d===on?'Ontem':data(d);}
  function horaNot(t){var d=new Date(t);if(isNaN(d)||!/T\d/.test(String(t||'')))return '';try{return d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}catch(e){return '';}}
  /* 0.88.24 (pedido do gestor): cada aviso no cartão das Deliberações (MutaCartao.hc) — quadro do ícone, etiqueta do tipo, "nova" à
     direita, título em Georgia, quem · processo (copiar e abrir) · data, o texto e as ações à direita. O desenho antigo ficou em itemCmtAntigo. */
  function itemCmt(n,lidas){
    var g=recorteNot(n),k=chaveLida(n),lida=!!n.pend||!!lidas[k],cnj=n.numero?String(n.numero):'';
    var so=soModal((n.titulo||'')+' '+(n.texto||''))[0];
    var hk={du:n.tipo==='pedido'?'adi':'duv',as:'ass',ur:'urg',so:so==='pf'?'pref':so==='vc'?'vid':'so',se:'ses',eq:'not'}[g]||'not';
    var tag=NRT[n.tipo]||({eq:n.tipo==='comunicado'?'Comunicado':'Equipe',se:'Sessão',so:'Sustentação',du:'Dúvida',as:'Para assinatura',ur:'Urgência'})[g]||'Aviso';
    var acao=n.pend&&(n.tipo==='duvida'||n.tipo==='pedido')?'<button type="button" class="btn line sm" data-gx-decidir="d-du">Decidir</button>'
      :cnj&&(g==='as'||g==='ur')?'<button type="button" class="btn line sm" data-gx-ficha="'+esc(cnj)+'" title="Abrir a ficha do processo no Ex Officio">Abrir ficha</button>'
      :cnj?'<button type="button" class="btn line sm" data-gx-open="'+esc(cnj)+'" title="Abrir o prontuário">Abrir</button>'
      :n.sessao?'<a class="btn line sm" target="_blank" rel="noopener" href="'+esc(site()+'/#controle:'+String(n.sessao).slice(0,10))+'">Abrir sessão</a>':'';
    var hr=horaNot(n.em),corpo=(n.texto?'<p class="hc-x">'+esc(n.texto)+'</p>':'')+(n.link?'<a class="hn-lk" href="'+esc(/^https?:/.test(n.link)?n.link:site()+n.link)+'" target="_blank" rel="noopener">'+esc(n.linkTxt||'Abrir link')+' ↗</a>':'');
    return hc({p:'not',k:hk,tag:tag,st:n.pend?'decidir':lida?'':'nova',stCls:n.pend||!lida?'pend':'',t:n.titulo||'Aviso',quem:n.de||'',cnj:cnj,meta:'<span>'+esc(data(n.em))+(hr?' · '+esc(hr):'')+'</span>',corpo:corpo,
      dir:acao+(lida?'':'<button type="button" class="lnk hn-ok" data-gx-read="'+esc(k)+'" title="Marcar lida" aria-label="Marcar lida">✓ lida</button>'),cls:'hn3 g-'+g+(lida?' lida':' novo')+(n.nivel&&n.nivel!=='info'?' hn2-'+esc(n.nivel):'')});
  }
  function itemCmtAntigo(n,lidas){
    var g=recorteNot(n),k=chaveLida(n),lida=!!n.pend||!!lidas[k],cnj=n.numero||'';
    var acao=n.pend&&(n.tipo==='duvida'||n.tipo==='pedido')?'<button type="button" class="hn2-ac" data-gx-decidir="d-du">Decidir</button>'
      :cnj&&(g==='as'||g==='ur')?'<button type="button" class="hn2-ac" data-gx-ficha="'+esc(cnj)+'" title="Abrir a ficha do processo no Ex Officio">Abrir ficha</button>'
      :cnj?'<button type="button" class="hn2-ac" data-gx-open="'+esc(cnj)+'" title="Abrir o prontuário">Abrir</button>'
      :n.sessao?'<a class="hn2-ac" target="_blank" rel="noopener" href="'+esc(site()+'/#controle:'+String(n.sessao).slice(0,10))+'">Abrir sessão</a>':'';
    var hr=horaNot(n.em),meta=[n.de?esc(n.de):'',cnj?copiaBtn(cnj):'',esc(data(n.em))+(hr?' · '+esc(hr):'')].filter(Boolean).join(' · ');
    return '<div class="hn2 g-'+g+(n.tipo==='comunicado'?' co':'')+(n.pend?' pend':lida?' lida':' novo')+(n.nivel&&n.nivel!=='info'?' hn2-'+esc(n.nivel):'')+'"><span class="hn2-i">'+nSvg(g)+'</span>'+
      '<div class="hn2-b">'+(NRT[n.tipo]?'<span class="hn2-rt">'+NRT[n.tipo]+'</span>':'')+'<b>'+esc(n.titulo||'Aviso')+'</b><small>'+meta+(cnj&&window.MutaPjeAbrir?MutaPjeAbrir.botao(cnj):'')+'</small>'+
      (n.texto?'<p>'+esc(n.texto)+'</p>':'')+(n.link?'<a class="hn-lk" href="'+esc(/^https?:/.test(n.link)?n.link:site()+n.link)+'" target="_blank" rel="noopener">'+esc(n.linkTxt||'Abrir link')+' ↗</a>':'')+'</div>'+
      '<div class="hn2-a">'+acao+(lida?'':'<button type="button" class="lnk hn-ok" data-gx-read="'+esc(k)+'" title="Marcar lida" aria-label="Marcar lida">✓ lida</button>')+'</div></div>';
  }
  /* Sustentações: pedidos agrupados por sessão, em ordem de item (os a vincular por último), como cmtSoGrupos */
  function soModal(t){return /prefer/i.test(t)?['pf','preferência']:/v[ií]deo|virtual/i.test(t)?['vc','vídeo']:['pr','presencial'];}
  function soGrupos(L){
    var G={},ord=[];
    L.forEach(function(n){var m=/sess(?:ão|ao) de (\d{2}\/\d{2}\/\d{4})/i.exec(n.titulo||''),k=n.sessao?data(n.sessao):m?m[1]:'';if(!G[k]){G[k]=[];ord.push(k);}G[k].push(n);});
    ord.sort(function(a,b){var f=function(s){return s?s.split('/').reverse().join('-'):'9';};return f(a)<f(b)?-1:1;});
    return ord.map(function(k){
      var R=G[k].map(function(n){var it=/item (\d{1,4})/i.exec(n.texto||''),cnj=n.numero||((/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/.exec(n.texto||'')||[])[0]||''),adv=String(n.texto||'').split(' · ').filter(function(p){return p&&p!==cnj&&!/^item \d/i.test(p);}).join(' · ');return {item:it?it[1]:'',cnj:cnj,adv:adv,md:soModal(n.titulo||'')};})
        .sort(function(a,b){return (a.item?+a.item:1e9)-(b.item?+b.item:1e9);});
      var c=function(t){return R.filter(function(r){return r.md[0]===t;}).length;},nv=R.filter(function(r){return !r.item;}).length;
      return '<div class="hn2 g-so so"><span class="hn2-i">'+nSvg('so')+'</span><div class="hn2-b"><b>'+(k?'Sessão de '+esc(k):'Sem sessão indicada')+'</b>'+
        '<p class="hn2-sok"><span>'+R.length+(R.length===1?' pedido':' pedidos')+'</span>'+(c('pr')?'<span class="pr">'+c('pr')+(c('pr')===1?' presencial':' presenciais')+'</span>':'')+(c('vc')?'<span class="vc">'+c('vc')+' por vídeo</span>':'')+(c('pf')?'<span class="pf">'+c('pf')+(c('pf')===1?' preferência':' preferências')+'</span>':'')+(nv?'<span class="nv" title="Pedido de processo que ainda não tem item nesta pauta">'+nv+' a vincular</span>':'')+'</p>'+
        '<ul class="hn2-so">'+R.map(function(r){return '<li class="'+r.md[0]+(r.item?'':' nv')+'"><span class="hn2-soi'+(r.item?'':' nv')+'" title="'+(r.item?'Item '+esc(r.item):'Ainda sem item nesta pauta')+'">'+(r.item?esc(r.item):'?')+'</span><span class="hn2-soc">'+(r.cnj?copiaBtn(r.cnj):'')+'<em>'+esc(r.adv||'advogado não informado')+'</em></span><span class="hn2-som '+r.md[0]+'">'+r.md[1]+'</span></li>';}).join('')+'</ul></div></div>';
    }).join('');
  }
  function pintarDel() {
    var c=$('del-app');if(!c)return;var q=quem();
    var hero=document.body.classList.contains('hero-redesign-v53');if(!q.on){c.innerHTML='<p class="muted gx-v">Entre na sua conta para consultar notificações.</p>';return;}
    if(pausa()){c.innerHTML=pausado('Notificações');badges();return;}
    var L=pode(q)?listas():{du:[],pe:[]},N=notificacoes(),lidas=leituraNot(),PD=pode(q)&&X.dados?paraDecidir(L):null;
    var pend=PD?PD.n:0;
    if(!NREC.some(function(r){return r[0]===X.rec;}))X.rec='tudo';
    /* 0.84.1 (pedido do gestor): Para deliberar e Recém-chegados saíram das Notificações; têm lugar próprio no Gabinete
       (Para deliberar, no alto da face Gabinete: paraDeliberarHtml) e nas Chegadas (Monitoramento). */
    var nNl=N.filter(function(n){return !lidas[chaveLida(n)];}).length,nHj=N.filter(function(n){return String(n.em||'').slice(0,10)===hoje();}).length;
    var m=X.app?'<div class="hd-s"><span><b>'+nNl+'</b> não lidas</span><span><b>'+nHj+'</b> hoje</span></div>':'';
    /* a lista do sino e, ao Desembargador e ao gestor, o que pede decisão; do mais recente ao mais antigo */
    var T=N.concat(pendentesCmt()).sort(function(a,b){return String(b.em||'').localeCompare(String(a.em||''));});
    T.forEach(function(n){n.rec=recorteNot(n);});
    var V=X.rec==='tudo'?T:T.filter(function(n){return n.rec===X.rec;});
    var rec='<nav class="hn2-rec" role="tablist" aria-label="Recorte dos avisos">'+NREC.map(function(r){var k=r[0]==='tudo'?T.length:T.filter(function(n){return n.rec===r[0];}).length;return '<button type="button" role="tab" data-gx-rec="'+r[0]+'" aria-selected="'+(X.rec===r[0])+'">'+esc(r[1])+'<i>'+k+'</i></button>';}).join('')+'</nav>';
    var dia=null,corpo=X.rec==='so'&&V.length&&V.every(function(n){return n.tipo==='sustentacao';})?soGrupos(V):V.map(function(n){var d=diaNot(n.em),h='';if(d!==dia){dia=d;h='<p class="hn2-dia">'+esc(d)+'</p>';}return h+itemCmt(n,lidas);}).join('');
    var fontes=c.querySelector('#hero-not-local');if(fontes)fontes.remove();
    var todas=X.app&&N.some(function(n){return !lidas[chaveLida(n)];})?'<p class="hn-todas"><button type="button" class="lnk gx-ler-todas" data-gx="ler-todas" title="Marcar todas as notificações como lidas">Marcar todas como lidas</button></p>':'';
    c.innerHTML=painelGestao('Notificações','',atualizaBtn('ler-del',X.lendo),m,'')+rec+todas+(X.msg?'<p class="gx-msg">'+esc(X.msg)+'</p>':'')+(X.erro&&pode(q)?'<p class="gx-v err">'+esc(X.erro)+'</p>':'')+
      (X.erroApp?'<p class="gx-v err">'+esc(X.erroApp)+'</p>':!X.app?'<p class="muted gx-v">Lendo…</p>':'<div class="hn2-lst">'+(corpo||'<p class="hn2-vz">Nada neste recorte.</p>')+'</div>');
    if(hero&&X.rec==='tudo'){if(!fontes){fontes=document.createElement('section');fontes.id='hero-not-local';}c.append(fontes);if(window.MutaAlertas&&window.MutaAlertas.montarFontesNot)window.MutaAlertas.montarFontesNot(fontes);pintarRevisoes(c);}
    marcarVistas();badges();
  }
  /* 0.84.1 · Para deliberar (Desembargador e gestor): dúvidas e solicitações; terminativas para assinar e votos para liberar;
     interlocutórias e despachos — os mesmos cartões e ações, agora no alto da face Gabinete (painel-gabinete.js) */
  function paraDeliberarHtml(){
    var q=quem();if(!pode(q)||!X.dados)return '';
    var PD=paraDecidir(listas());
    return '<details class="hn-sec hn-delib" data-not-group="decidir"'+(X.categoriasFechadas.decidir?'':' open')+'><summary><b>Para deliberar</b><span class="hn-n">'+PD.n+'</span></summary>'+
      secDelib('d-du','Dúvidas e solicitações',PD.du.length+PD.pe.length,PD.du.map(itemDu).join('')+PD.pe.map(itemPe).join(''))+
      secDelib('d-term','Decisões terminativas para assinar e votos para liberar',PD.term.length+PD.vo.length,PD.term.map(itemAs).join('')+PD.vo.map(itemVoto).join(''))+
      secDelib('d-inter','Decisões interlocutórias e despachos',PD.inter.length,PD.inter.map(itemAs).join(''))+'</details>';
  }
  /* 0.86.3 (pedido do gestor): o Para deliberar saiu do Gabinete e se divide entre Decisões (decisões a assinar, as com urgência
     primeiro, e as interlocutórias e despachos) e Pautas (dúvidas, solicitações e votos a liberar) */
  function decisoesHtml(){
    var q=quem();if(!pode(q))return '';if(pausa())return pausado('Deliberações');if(!X.dados)return '<p class="muted gx-v">Lendo…</p>';
    var PD=paraDecidir(listas()),ord=function(L){return L.slice().sort(function(a,b){return (b.urg?1:0)-(a.urg?1:0);});};
    var T=ord(PD.term),I=ord(PD.inter),nu=T.concat(I).filter(function(a){return a.urg;}).length;
    if(!T.length&&!I.length)return '<p class="gbn-vz">Nenhuma decisão aguardando assinatura.</p>';
    return (nu?'<p class="gx-urgk">'+nu+(nu===1?' decisão com urgência':' decisões com urgência')+' no alto</p>':'')+
      secDelib('d-term','Decisões terminativas para assinar',T.length,T.map(itemAs).join(''))+
      secDelib('d-inter','Decisões interlocutórias e despachos',I.length,I.map(itemAs).join(''));
  }
  function pautaDelibHtml(){
    var q=quem();if(!pode(q)||!X.dados)return '';if(pausa())return '';
    var PD=paraDecidir(listas());if(!PD.du.length&&!PD.pe.length&&!PD.vo.length)return '';
    return secDelib('d-du','Dúvidas e solicitações',PD.du.length+PD.pe.length,PD.du.map(itemDu).join('')+PD.pe.map(itemPe).join(''))+
      secDelib('d-vo','Votos para liberar',PD.vo.length,PD.vo.map(itemVoto).join(''));
  }
  function irDeliberar(gk){
    if(window.MutaPainelGab&&MutaPainelGab.ir){MutaPainelGab.ir('del');return;}
    X.categoriasFechadas.decidir=false;if(gk)X.categoriasFechadas[gk]=false;
    if(window.MutaAbas)MutaAbas.ir('gab');if(window.MutaPainelGab&&MutaPainelGab.pintar)MutaPainelGab.pintar();
    setTimeout(function(){var el=document.querySelector('#gbn-app [data-not-group="'+(gk||'decidir')+'"]');if(el&&el.scrollIntoView)el.scrollIntoView({block:'start'});},60);
  }
  function urgEtapa(a){
    return a.assinado?'conferir':a.dataLiberacao?'assinar':a.dataCorrecao?'liberar':a.dataMinuta?'corrigir':a.servidor?'minuta':'designar';
  }
  function pintarUrg(){
    var c=$('urg-app');if(!c)return;var q=quem();
    if(!pode(q)){c.textContent='Acesso restrito ao Desembargador e ao gestor.';return;}
    var L=listas(),grupos=[['designar','A designar'],['minuta','Em minuta'],['corrigir','Em correção'],['liberar','A liberar'],['assinar','A assinar'],['conferir','A conferir']];
    var G=grupos.map(function(g){return [g[0],g[1],L.urg.filter(function(a){return urgEtapa(a)===g[0];}).map(function(a){return {registro:a,assinatura:false};}).concat(g[0]==='assinar'?L.as.map(function(a){return {registro:a,assinatura:true};}):[])];});
    var total=L.urg.length+L.as.length;
    var metUrg=metricasCmt([['total','Em aberto',total],['late','Sem responsável',G[0][2].length],['priority','Em produção',G[1][2].length+G[2][2].length],['lib','A liberar / assinar',G[3][2].length+G[4][2].length]]);
    var corpo=kanban(G,X.quadro,'urg',function(a){return a.assinatura?itemAs(a.registro):itemUrg(a.registro);});
    c.innerHTML=painelGestao('Urgências','',atualizaBtn('ler-del',X.lendo),X.dados?metUrg:'','')+(X.msg?'<p class="gx-msg">'+esc(X.msg)+'</p>':'')+(X.erro?'<p class="gx-v err">'+esc(X.erro)+'</p>':!X.dados?'<p class="muted gx-v">Lendo…</p>':corpo);
  }
  /* 0.84: o Gabinete (calendário, marcos, equipe e ausências, como no /cmt) é desenhado por painel-gabinete.js com os mesmos dados (X.dados) */
  function pintarGab(){if(window.MutaPainelGab&&MutaPainelGab.pintar)MutaPainelGab.pintar();try{document.dispatchEvent(new CustomEvent('hero:gestao'));}catch(e){}}
  function pintarGestao(){pintarDel();pintarUrg();pintarGab();if(window.MutaPauta&&window.MutaPauta.atualizarGestao)window.MutaPauta.atualizarGestao();}
  /* Mesmos registros e ações das Notificações, com escopo da sessão selecionada. */
  function pautaPendencias(sessao,itens,internas){
    if(!pode(quem())||!X.dados||!sessao)return {duvidas:[],pedidos:[],erro:pode(quem())?X.erro:''};
    var L=listas(),cnjs=new Set((itens||[]).map(function(i){return dg(i.cnj);}).filter(Boolean));
    var ids=new Set((internas||[]).filter(function(i){return i.origem==='Deliberações'||i.origem==='Notificações';}).map(function(i){return String(i.id);}));
    return {duvidas:L.du.filter(function(d){return cnjs.has(dg(d.numero));}),pedidos:L.pe.filter(function(p){return p.sessao?p.sessao===sessao:ids.has(String(p.id));}),erro:X.erro};
  }
  function pautaCard(tipo,r){return tipo==='duvida'?itemDu(r):itemPe(r);}
  function pautaContexto(bt,p){
    var host=bt&&bt.closest('#pauta-app');
    if(!host||!window.MutaPauta||!window.MutaPauta.contextoGestao)return null;
    return window.MutaPauta.contextoGestao(p);
  }
  function post(corpo) { return ses.api('/api/painel?cmt=1', { method: 'POST', body: JSON.stringify(Object.assign({ origem: 'extensao' }, corpo)) }); }
  /* observação gravada na pauta junto com a situação, como no painel /cmt (cmtNotaSit) */
  function notaSit(p,ctx) {
    var j = X.dados || {}, it = (((j.pauta || {}).itens) || []).filter(function (x) { return dg(x.cnj) === dg(p.numero); })[0] || {};
    var nota = (p.tipo === 'retirada' ? 'Retirado de pauta' : 'Adiado') + ' em ' + data(j.hoje || hoje()) + ' por decisão do relator' + (p.de ? ', a pedido de ' + p.de : '') + '.';
    var o = String(ctx&&ctx.item?ctx.item.obs||'':it.obs || '').trim();
    return !o ? nota : o.indexOf(nota) >= 0 ? o : o + ' · ' + nota;
  }
  function decidir(id, bt) {
    var p = listas().pe.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var defere = X.conf[id] === 'defere', ret = p.tipo === 'retirada';
    var ctx=pautaContexto(bt,p),ses0=p.sessao||(ctx&&ctx.sessao)||((X.dados||{}).pauta||{}).date||'';
    var nota = String(X.nota[id] || '').trim();
    var texto = (ret ? 'Retirada ' + (defere ? 'deferida.' : 'indeferida.') : 'Adiamento ' + (defere ? 'deferido.' : 'indeferido.')) + (nota ? ' ' + nota : '');
    if (defere && !ses0) { X.msg = 'Não deferiu: o pedido não indica a sessão.'; pintarGestao(); return; }
    if (bt) bt.disabled = true;
    (defere ? post({ acao: 'situacao', sessao: ses0, cnj: p.numero, valor: ret ? 'Retirado' : 'Adiado', obs: notaSit(p,ctx) }) : Promise.resolve())
      .then(function () { return post({ acao: 'responder', id: id, texto: texto }); })
      .then(function () { delete X.conf[id]; delete X.nota[id]; X.msg = defere ? 'Pedido deferido e registrado na pauta. Cópia ao gestor.' : 'Pedido indeferido.'; if(window.MutaPauta&&window.MutaPauta.relerGestao)window.MutaPauta.relerGestao(); return lerDel(); })
      .catch(function (e) { if (bt) bt.disabled = false; X.msg = 'Não concluiu: ' + (e.message || 'erro'); pintarGestao(); });
  }
  function liberarVoto(cnj, sessao, bt) {
    if (bt) bt.disabled = true;
    post({ acao: 'liberar', cnj: cnj, sessao: sessao }).then(function () { X.msg = 'Liberação registrada no app · ' + cnj + '.'; return lerDel(); })
      .catch(function (e) { if (bt) bt.disabled = false; X.msg = 'Não registrou: ' + (e.message || 'erro'); pintarGestao(); });
  }
  function assinar(cnj, bt) {
    if (bt) bt.disabled = true;
    post({ acao: 'assinar', cnj: cnj }).then(function () { X.msg = 'Assinatura registrada no app · ' + cnj + '.'; return lerDel(); })
      .catch(function (e) { if (bt) bt.disabled = false; X.msg = 'Não registrou: ' + (e.message || 'erro'); pintarGestao(); });
  }
  function devolver(f) {
    var cnj = f.getAttribute('data-cnj'), t = String(f.elements.texto.value || '').trim(); if (!t) return;
    var bt = f.querySelector('[type=submit]'); if (bt) bt.disabled = true;
    post({ acao: 'devolver', cnj: cnj, texto: t, para: f.elements.para ? f.elements.para.value : '', sessao: f.getAttribute('data-ses') || '' }).then(function () {
      delete X.dev[cnj]; X.msg = 'Devolutiva enviada (vira diligência para ' + (f.elements.para ? f.elements.para.value : 'a equipe') + ').'; lerDil(); return lerDel();
    }).catch(function (e) { if (bt) bt.disabled = false; X.msg = 'Não enviou: ' + (e.message || 'erro'); pintarGestao(); });
  }
  function responder(f) {
    var id = f.getAttribute('data-id'), t = String(f.elements.texto.value || '').trim(); if (!t) return;
    var bt = f.querySelector('[type=submit]'); if (bt) bt.disabled = true;
    post({ acao: 'responder', id: id, texto: t, manter: !!(f.elements.manter && f.elements.manter.checked) }).then(function () {
      delete X.resp[id]; X.msg = 'Resposta enviada.'; return lerDel();
    }).catch(function (e) { if (bt) bt.disabled = false; X.msg = 'Não enviou: ' + (e.message || 'erro'); pintarGestao(); });
  }

  /* ---------- contadores nas abas ---------- */
  function badges() {
    if(popAberto())popPintar();if(dilAberto())dilPintar();
    var b1 = $('dil-badge'), b2 = $('del-badge'), b3=$('urg-badge');
    if (pausa()) { [b1, b2, b3].forEach(function (b) { if (b) { b.hidden = true; b.textContent = ''; b.title = 'Pausado'; } }); return; }
    /* 0.88.1: o número das diligências atribuídas ou atualizadas para você desde a última vez que abriu o balão */
    if (b1) { var n1 = D.lista ? dilNovas().length : 0, nt = D.lista ? abertasComigo().length : 0; b1.hidden = !n1; b1.textContent = n1 ? String(n1) : ''; b1.title = n1 ? n1 + (n1 === 1 ? ' diligência atribuída ou atualizada' : ' diligências atribuídas ou atualizadas') + ' · ' + nt + ' com você' : ''; var tbd = $('tab-dil'); if (tbd) tbd.title = nt ? 'Diligências · ' + nt + ' com você' + (n1 ? ', ' + n1 + ' nova(s) ou atualizada(s)' : '') : 'Diligências'; }
    if (b2) { var L=listas(),lidas=leituraNot(),n2=naoVistas(); b2.hidden=!n2;b2.textContent=n2?String(n2):'';b2.title=n2+(n2===1?' notificação nova':' notificações novas'); }
    if(b3){var u=X.dados?listas():{as:[],urg:[]},n3=u.as.length+u.urg.length;b3.hidden=!n3;b3.textContent=n3?String(n3):'';b3.title=n3+' urgências em aberto';}
  }

  /* ---------- eventos ---------- */
  function copiar(x) { var t = x.getAttribute('data-gx-copia'); try { navigator.clipboard.writeText(t).then(function () { var o = x.textContent; x.textContent = 'Copiado'; setTimeout(function () { x.textContent = o; }, 1000); }); } catch (e) {} }
  function ligar() {
    var cd = $('dil-app'), cu=$('urg-app'), cg=$('gbn-app'), cx = $('del-app'), cm = $('panel-mon'); /* 0.86.3: as ações das Pautas (dúvidas, pedidos, votos) */ /* 0.84.1: o Para deliberar mora no Gabinete (#gbn-app) */
    if (cd) {
      /* 0.84.1: clicar no cartão (fora do "mover para", dos botões e dos links) abre "Editar diligência", como no Ex Officio */
      cd.addEventListener('click', function (e) {
        if (e.target.closest('button,a,select,label,form,input,textarea')) return;
        var k = e.target.closest('[data-dq]'); if (!k) return;
        var t0 = (D.lista || []).filter(function (x) { return x.id === k.dataset.dq; })[0]; if (t0) { D.msg = ''; dlgDil(t0); }
      });
      cd.addEventListener('keydown', function (e) { var k = e.target.closest && e.target.closest('[data-dq]'); if (k && e.key === 'Enter' && e.target === k) k.click(); });
      cd.addEventListener('click', function (e) {
        var x = e.target.closest('button'); if (!x) return;
        if (x.hasAttribute('data-gx-copia')) return copiar(x);
        if(x.dataset.gxBoard){D.quadro=x.dataset.gxBoard.split(':')[1];return pintarDil();}
        if (x.dataset.gxDrec) { D.rec = x.dataset.gxDrec; D.msg = ''; return pintarDil(); }
        if (x.dataset.gxF) { D.f = x.dataset.gxF; D.msg = ''; return pintarDil(); }
        if (x.dataset.gxMais) { D.abertos[x.dataset.gxMais] = !D.abertos[x.dataset.gxMais]; return pintarDil(); }
        if (x.dataset.gx === 'nova') { D.msg = ''; return dlgDil(null); }
        if (x.dataset.gx === 'cancelar-nova') { D.nova = false; return pintarDil(); }
        if (x.dataset.gx === 'cancelar-ed') { delete D.ed[x.dataset.id]; return pintarDil(); }
        if (x.dataset.gxEd) { D.ed[x.dataset.gxEd] = true; D.msg = ''; return pintarDil(); }
        if (x.dataset.gxExc) { D.exc[x.dataset.gxExc] = !D.exc[x.dataset.gxExc]; return pintarDil(); }
        if (x.dataset.gxExcok) return excluir(x.dataset.gxExcok, x);
        if (x.dataset.gxDr) { D.resp[x.dataset.gxDr] = !D.resp[x.dataset.gxDr]; pintarDil(); var ta = cd.querySelector('[data-gx-form="dresp"][data-id="' + x.dataset.gxDr + '"] textarea'); if (ta) ta.focus(); return; }
        if (x.dataset.gx === 'ler-dil') { D.msg = ''; return lerDil(); }
        if (x.dataset.gxLane) { D.min = D.min || {}; D.min[x.dataset.gxLane] = !D.min[x.dataset.gxLane]; return pintarDil(); }
      });
      cd.addEventListener('change', function (e) {
        var i = e.target;
        if(i.dataset.gxFilter){D[i.dataset.gxFilter]=i.value;return pintarDil();}
        if (i.hasAttribute('data-gx-so')) { D.so = i.checked; try { localStorage.setItem('hero-dil-so', i.checked ? '1' : '0'); } catch (er) {} return pintarDil(); }
        if (i.dataset.gxEtapa) return etapa(i.dataset.gxEtapa, i.value, i);
      });
      /* seção aberta ou fechada: a escolha sobrevive ao redesenho */
      cd.addEventListener('toggle', function (e) { var d = e.target; if(d&&d.classList&&d.classList.contains('hero-gestao-filter'))D.filtrosAbertos=d.open;else if (d && d.classList && d.classList.contains('gx-fase')) D.fase[d.getAttribute('data-fase')] = d.open; }, true);
      cd.addEventListener('submit', function (e) {
        var f = e.target.closest('[data-gx-form]'); if (!f) return; e.preventDefault();
        var k = f.getAttribute('data-gx-form'); if (k === 'nova') criar(f); else if (k === 'editar') editar(f); else if (k === 'dresp') responderDil(f);
      });
    }
    [cx,cu,cg,cm,$('pauta-app')].filter(Boolean).forEach(function(cx){
      cx.addEventListener('click', function (e) {
        var x = e.target.closest('button'); if (!x) return;
        if (x.hasAttribute('data-gx-copia')) return copiar(x);
        if(x.dataset.gxBoard){X.quadro=x.dataset.gxBoard.split(':')[1];return pintarUrg();}
        if(x.dataset.gxRead)return marcarNot(x.dataset.gxRead);
        /* 0.84: recortes, "Abrir ficha" (o diálogo da ficha no Ex Officio) e "Decidir" (abre o grupo no Para deliberar) */
        if(x.dataset.gxRec){X.rec=x.dataset.gxRec;X.msg='';return pintarDel();}
        if(x.dataset.gxFicha){var uf=site()+'/?ficha='+encodeURIComponent(x.dataset.gxFicha);try{if(window.chrome&&chrome.tabs&&chrome.tabs.create){chrome.tabs.create({url:uf});return;}}catch(er){}window.open(uf,'_blank','noopener');return;}
        if(x.dataset.gxDecidir)return irDeliberar(x.dataset.gxDecidir);
        if(x.dataset.gx==='ler-todas')return marcarTodas();
        if(x.dataset.gxOpen){var BR=window.MutaProntuarioBridge;if(window.MutaAbas)window.MutaAbas.ir('pront');if(BR&&BR.abrirProcesso)BR.abrirProcesso(x.dataset.gxOpen);return;}
        if (x.dataset.gxA) { X.aba = x.dataset.gxA; X.msg = ''; return pintarGestao(); }
        if (x.dataset.gx === 'ler-del') { X.msg = '';if(cx.id==='del-app')lerRevisoes(); if(window.MutaAlertas&&window.MutaAlertas.lerFontesNot)window.MutaAlertas.lerFontesNot();return lerDel(); }
        if (x.dataset.gxResp) { X.resp[x.dataset.gxResp] = !X.resp[x.dataset.gxResp]; pintarGestao(); var ta = cx.querySelector('[data-gx-form="responder"][data-id="' + x.dataset.gxResp + '"] textarea'); if (ta) ta.focus(); return; }
        if (x.dataset.gxAss) return assinar(x.dataset.gxAss, x);
        if (x.dataset.gxLib) return liberarVoto(x.dataset.gxLib, x.dataset.ses || '', x);
        if (x.dataset.gxDev) { X.dev[x.dataset.gxDev] = !X.dev[x.dataset.gxDev]; pintarGestao(); var td = cx.querySelector('[data-gx-form="devolver"] textarea'); if (td) td.focus(); return; }
        var pe = x.dataset.gxPe, id = x.dataset.id;
        if (pe === 'defere' || pe === 'indefere') { X.conf[id] = pe; return pintarGestao(); }
        if (pe === 'cancelar') { delete X.conf[id]; return pintarGestao(); }
        if (pe === 'confirmar') return decidir(id, x);
      });
      cx.addEventListener('toggle',function(e){var d=e.target;if(d&&d.dataset&&d.dataset.notGroup&&d.isConnected)X.categoriasFechadas[d.dataset.notGroup]=!d.open;},true);
      cx.addEventListener('input', function (e) { var i = e.target; if (i.dataset.gxNota) X.nota[i.dataset.gxNota] = i.value; });
      cx.addEventListener('submit', function (e) {
        var f = e.target.closest('[data-gx-form]'); if (!f||!pode(quem())) return; e.preventDefault();
        if (f.getAttribute('data-gx-form') === 'devolver') devolver(f); else responder(f);
      });
    });
    /* teclas digitadas nas abas não chegam a atalhos do painel */
    [cd, cx, cu, cg].forEach(function (el) { if (el) el.addEventListener('keydown', function (e) { e.stopPropagation(); }); });
  }
  /* 0.83.17 (pedido do gestor) · Notificações em balão (a aba volta a se chamar Notificações; antes Comunicação): o botão do cabeçalho abre um balão ancorado nele, como o do perfil,
     sem trocar o conteúdo do painel. O balão só avisa — chegadas, deliberações e solicitações, assinaturas e votos para
     liberar, diligências com você e notificações novas — e cada linha leva à aba devida (Monitoramento › Chegadas ou
     Pauta, Diligências, prontuário do processo, Controle de pauta do site); nada se responde nele. A Comunicação completa,
     onde se delibera, abre por "Ver todas as notificações" (MutaAbas.comunicacao). */
  var POP=null;
  function popAberto(){return !!(POP&&!POP.hidden);}
  function popPosicao(){
    var b=$('tab-del');if(!popAberto()||!b)return;
    var r=b.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight,gap=6;
    var w=Math.min(340,Math.max(0,vw-gap*2)),left=Math.max(gap,Math.min(r.right-w,vw-w-gap)),top=Math.max(gap,r.bottom+gap);
    POP.style.width=w+'px';POP.style.left=left+'px';POP.style.top=top+'px';POP.style.maxHeight=Math.max(0,vh-top-gap)+'px';
  }
  /* 0.84.3 · linhas do balão no desenho do painel de Notificações do Ex Officio: ícone em quadro, título, texto e o número */
  var TC_ICO={chegadas:'<path d="M4 13h4l2 3h4l2-3h4"/><path d="M4 13 6.5 5h11L20 13v6H4z"/><path d="M12 3v7m-3-3 3 3 3-3"/>',delib:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',assinar:'<path d="M4 17c3-6 5-9 7-9s0 8 2 8 2-4 4-4 2 3 4 3M4 21h16"/>',dil:'<rect x="4" y="4" width="16" height="16"/><path d="m8 12 3 3 5-6"/>'};
  function tcIco(ico){return TC_ICO[ico]?'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+TC_ICO[ico]+'</svg>':ico;}
  function popLinha(ir,ico,t,n,sub,cls){
    return '<button type="button" class="tc-l'+(cls?' '+cls:'')+'" data-tc="'+esc(ir)+'"><span class="tc-i" aria-hidden="true">'+tcIco(ico)+'</span><span class="tc-x"><b>'+esc(t)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'+(n!=null?'<span class="tc-n">'+n+'</span>':'')+'<span class="tc-s" aria-hidden="true">›</span></button>';
  }
  function popPintar(){
    if(!POP)return;var q=quem();
    if(!q.on){POP.innerHTML='<p class="tc-vz">Entre na sua conta para ver as notificações.</p>';return;}
    if(pausa()){POP.innerHTML='<header class="tc-cab hb-cab"><b id="tu-com-pop-t">Notificações</b></header>'+pausado('Notificações');return;}
    var mon=!!(window.MutaPerfil&&MutaPerfil.monitor&&MutaPerfil.monitor()),h='';
    if(mon&&window.MutaMonitor&&MutaMonitor.lista){var C=MutaMonitor.lista()||[],u=C.filter(function(x){return x.urg;}).length;
      if(C.length)h+=popLinha('mon:chegadas','chegadas','Recém-chegados ao gabinete',C.length,u?u+(u===1?' com urgência':' com urgência'):'Triar nas Chegadas',u?'tc-urg':'');}
    var MD=mon&&window.MutaMonitor&&MutaMonitor.delibPendentes?MutaMonitor.delibPendentes():null;
    if(MD&&MD.length){var cn={};MD.forEach(function(x){cn[x.rot]=(cn[x.rot]||0)+1;});h+=popLinha('mon:pautas','delib','Deliberações e solicitações',MD.length,Object.keys(cn).map(function(k){var r=k.toLowerCase();if(cn[k]>1)r=r.replace(/^(\S+?)(ão)?(\s|$)/,function(m0,w,ao,sp){return (ao?w+'ões':/\.$/.test(w)?w:/[aeiouáéíóú]$/.test(w)?w+'s':/s$/.test(w)?w:w+'es')+sp;});return cn[k]+' '+r;}).join(' · '));}
    if(pode(q)&&X.dados){var L=listas(),PD=paraDecidir(L),dp=MD?0:PD.du.length+PD.pe.length;
      if(dp)h+=popLinha(mon?'mon:pautas':'gab:d-du','delib','Deliberações e solicitações',dp,[PD.du.length?PD.du.length+(PD.du.length===1?' dúvida':' dúvidas'):'',PD.pe.length?PD.pe.length+(PD.pe.length===1?' pedido':' pedidos')+' de retirada ou adiamento':''].filter(Boolean).join(' · '));
      if(PD.term.length+PD.vo.length)h+=popLinha('gab:d-term','assinar','Para assinar e votos para liberar',PD.term.length+PD.vo.length,[PD.term.length?PD.term.length+' para assinar':'',PD.vo.length?PD.vo.length+(PD.vo.length===1?' voto para liberar':' votos para liberar'):''].filter(Boolean).join(' · '));
      if(PD.inter.length)h+=popLinha('gab:d-inter','assinar','Interlocutórias e despachos',PD.inter.length,'');
    }
    if(D.lista){var dc=abertasComigo().length;if(dc)h+=popLinha('dil','dil','Diligências com você',dc,'');}
    if(h)h='<p class="tc-h">Para você</p>'+h;
    var lidas=leituraNot(),N=notificacoes().filter(function(n){return !lidas[chaveLida(n)];});
    if(N.length){h+='<p class="tc-h">Notificações novas <span class="tc-n">'+N.length+'</span></p>'+N.slice(0,4).map(function(n){
      var cnj=n.numero?String(n.numero):'',ir=cnj?'pront:'+cnj:n.sessao?'site:'+String(n.sessao).slice(0,10):'com:';
      return popLinha(ir,nSvg(recorteNot(n),13),n.titulo||'Aviso',null,[n.de,n.texto].filter(Boolean).join(' · ').slice(0,90),n.nivel&&n.nivel!=='info'?'tc-'+n.nivel:'');}).join('')+(N.length>4?'<p class="tc-vz">e mais '+(N.length-4)+'.</p>':'');}
    var lendo=(pode(q)&&!X.dados)||!X.app;
    if(!h)h='<p class="tc-vz">'+(lendo?'Lendo…':'Nada novo.')+'</p>';
    POP.innerHTML='<header class="tc-cab hb-cab"><b id="tu-com-pop-t">Notificações</b>'+(N.length?'<span class="hb-n" title="Notificações novas">'+N.length+'</span>':'')+'<span class="hb-sp"></span><button type="button" class="hb-x" data-tc-x title="Fechar (Esc)" aria-label="Fechar">×</button></header><div class="tc-b">'+h+'</div><button type="button" class="tc-tudo" data-tc="com:">Ver todas as notificações <span aria-hidden="true">→</span></button>';
    popPosicao();popVisto();
  }
  /* abrir o balão conta como visto (limpa o número do botão), como abrir a aba fazia; as notificações seguem não lidas */
  function popVisto(){if(!popAberto()||!X.app||POP.dataset.visto)return;POP.dataset.visto='1';var u=quem().usuario,m={};notificacoes().forEach(function(n){m[chaveLida(n)]=true;});try{localStorage.setItem('hero-not-vistas:'+norm(u),JSON.stringify(m));}catch(e){}avisarFundo();setTimeout(badges,0);}
  function comPop(s){
    if(!POP){POP=document.createElement('div');POP.id='tu-com-pop';POP.className='tu-com-pop hero-balao';POP.hidden=true;POP.setAttribute('role','dialog');POP.setAttribute('aria-label','Notificações');document.body.appendChild(POP);
      POP.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-tc-x]')){comPop(false);var tb=$('tab-del');if(tb)tb.focus();return;}var b=e.target.closest&&e.target.closest('[data-tc]');if(b)popIr(b.dataset.tc);});
      document.addEventListener('click',function(e){var b=$('tab-del');if(popAberto()&&!POP.contains(e.target)&&!(b&&b.contains(e.target)))comPop(false);});
      document.addEventListener('keydown',function(e){if(e.key==='Escape'&&popAberto()){comPop(false);var b=$('tab-del');if(b)b.focus();}});
      window.addEventListener('resize',popPosicao);}
    if(s==null)s=!popAberto();
    POP.hidden=!s;var b=$('tab-del');if(b){b.setAttribute('aria-expanded',String(!!s));b.setAttribute('aria-haspopup','dialog');}
    if(s){popPintar();POP.tabIndex=-1;try{POP.focus({preventScroll:true});}catch(e){}lerDel();lerApp();lerDil();if(window.MutaMonitor&&MutaMonitor.abrir)MutaMonitor.abrir();POP.dataset.visto='';popVisto();}
    return true;
  }
  document.addEventListener('hero:delib',function(){if(popAberto())popPintar();});
  /* 0.88.1 (pedido do gestor) · Diligências no cabeçalho, por extenso, com o número das atribuídas ou atualizadas para você desde a
     última vez que abriu; o clique abre um balão (como o das Notificações, maior) com as suas diligências e "Ver o painel completo". */
  var DPOP=null;
  function dilVistoK(){return 'hero-dil-visto:'+norm(quem().usuario);}
  function dilVisto(){try{return localStorage.getItem(dilVistoK())||'';}catch(e){return '';}}
  function dilNovas(){var v=dilVisto();return abertasComigo().filter(function(t){var m=String(t.atualizadoEm||t.criadoEm||'');return !v||m>v;});}
  function dilAberto(){return !!(DPOP&&!DPOP.hidden);}
  function dilPos(){var b=$('tab-dil');if(!dilAberto()||!b)return;var r=b.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight,gap=6;
    var w=Math.min(440,Math.max(0,vw-gap*2)),left=Math.max(gap,Math.min(r.right-w,vw-w-gap)),top=Math.max(gap,r.bottom+gap);
    var nav=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hero-review-nav-height'))||62;DPOP.style.width=w+'px';DPOP.style.left=left+'px';DPOP.style.top=top+'px';DPOP.style.maxHeight=Math.max(160,vh-top-gap-nav)+'px';}
  function dilLinha(t,nova){var venc=t.dueDate&&t.dueDate<hoje();
    return '<button type="button" class="tc-l dl-l '+esc(t.urgency||'Média')+(nova?' dl-nova':'')+'" data-dlp="'+esc(t.id)+'"><span class="tc-i" aria-hidden="true">'+tcIco('dil')+'</span><span class="tc-x"><b>'+esc(t.title||'Diligência')+'</b><small>'+
      esc([t.numero||'',t.creator?'de '+t.creator:'',t.dueDate?'prazo '+data(t.dueDate)+(venc?' · vencida':''):'',(ETAPAS.filter(function(e){return e[0]===(t.stage||'todo');})[0]||['',''])[1]].filter(Boolean).join(' · '))+'</small></span>'+(nova?'<span class="tc-n" title="Atribuída ou atualizada desde a última vez">nova</span>':'')+'<span class="tc-s" aria-hidden="true">›</span></button>';}
  function dilPintar(){if(!DPOP)return;var q=quem();if(pausa()&&q.on){DPOP.innerHTML='<header class="tc-cab hb-cab"><b>Diligências</b></header>'+pausado('Diligências');return;}
    if(!q.on){DPOP.innerHTML='<p class="tc-vz">Entre na sua conta para ver as diligências.</p>';return;}
    var L=D.lista?abertasComigo().slice().sort(ordem):null,nv={};dilNovas().forEach(function(t){nv[t.id]=1;});
    var N=L?L.filter(function(t){return nv[t.id];}):[],R=L?L.filter(function(t){return !nv[t.id];}):[];
    var h=!L?'<p class="tc-vz">'+(D.erro?esc(D.erro):'Lendo…')+'</p>':!L.length?'<p class="tc-vz">Nenhuma diligência com você.</p>':
      (N.length?'<p class="tc-h">Atribuídas ou atualizadas <span class="tc-n">'+N.length+'</span></p>'+N.map(function(t){return dilLinha(t,true);}).join(''):'')+
      (R.length?'<p class="tc-h">Com você <span class="tc-n">'+R.length+'</span></p>'+R.slice(0,12).map(function(t){return dilLinha(t,false);}).join('')+(R.length>12?'<p class="tc-vz">e mais '+(R.length-12)+'.</p>':''):'');
    DPOP.innerHTML='<header class="tc-cab hb-cab"><b>Diligências</b>'+(L&&L.length?'<span class="hb-n">'+L.length+'</span>':'')+'<span class="hb-sp"></span><button type="button" class="hb-x" data-dlp-x title="Fechar (Esc)" aria-label="Fechar">×</button></header><div class="tc-b">'+h+'</div>'+
      '<button type="button" class="tc-tudo" data-dlp-tudo>Ver o painel completo de diligências ›</button>';
    dilPos();}
  function dilPop(s){
    if(!DPOP){DPOP=document.createElement('div');DPOP.id='tu-dil-pop';DPOP.className='tu-com-pop tu-dil-pop hero-balao';DPOP.hidden=true;DPOP.setAttribute('role','dialog');DPOP.setAttribute('aria-label','Diligências');document.body.appendChild(DPOP);
      DPOP.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-dlp-x],[data-dlp-tudo],[data-dlp]');if(!x)return;var tb=$('tab-dil');
        if(x.hasAttribute('data-dlp-x')){dilPop(false);if(tb)tb.focus();return;}
        dilPop(false);if(window.MutaAbas&&MutaAbas.diligencias)MutaAbas.diligencias();
        if(x.dataset.dlp){var t=(D.lista||[]).filter(function(y){return y.id===x.dataset.dlp;})[0];if(t&&typeof dlgDil==='function')setTimeout(function(){dlgDil(t);},60);}});
      document.addEventListener('click',function(e){var b=$('tab-dil');if(dilAberto()&&!DPOP.contains(e.target)&&!(b&&b.contains(e.target)))dilPop(false);},true);
      document.addEventListener('keydown',function(e){if(e.key==='Escape'&&dilAberto()){dilPop(false);var b=$('tab-dil');if(b)b.focus();}});
      window.addEventListener('resize',dilPos);}
    if(s==null)s=!dilAberto();
    if(s&&popAberto())comPop(false);
    DPOP.hidden=!s;var b=$('tab-dil');if(b){b.setAttribute('aria-expanded',String(!!s));b.setAttribute('aria-haspopup','dialog');}
    if(s){dilPintar();lerDil().then(function(){dilPintar();try{localStorage.setItem(dilVistoK(),new Date().toISOString());}catch(e){}badges();});}
    return true;}
  function popIr(a){
    comPop(false);var k=a.slice(a.indexOf(':')+1),t=a.split(':')[0];
    if(t==='mon'){if(window.MutaAbas)MutaAbas.ir('mon');if(window.MutaMonitor&&MutaMonitor.ir)MutaMonitor.ir(k);return;}
    if(t==='dil'){if(window.MutaAbas)(MutaAbas.diligencias||MutaAbas.ir)('dil');return;}
    if(t==='gab')return irDeliberar(k);
    if(t==='pront'){var BR=window.MutaProntuarioBridge;if(window.MutaAbas)MutaAbas.ir('pront');if(BR&&BR.abrirProcesso)BR.abrirProcesso(k);return;}
    if(t==='site'&&window.MutaPerfil&&MutaPerfil.soCompendio&&MutaPerfil.soCompendio())return;
    if(t==='site'){var u=site()+'/#controle:'+k;try{if(window.chrome&&chrome.tabs&&chrome.tabs.create){chrome.tabs.create({url:u});return;}}catch(e){}window.open(u,'_blank','noopener');return;}
    /* com: a Comunicação completa; com:<grupo> abre com aquele grupo do Para deliberar expandido */
    if(k){X.categoriasFechadas.decidir=false;X.categoriasFechadas[k]=false;}
    if(window.MutaAbas&&MutaAbas.comunicacao)MutaAbas.comunicacao();
    if(k)setTimeout(function(){var el=document.querySelector('#del-app [data-not-group="'+k+'"]');if(el&&el.scrollIntoView)el.scrollIntoView({block:'start'});},60);
  }
  function abrir(n) {
    if (n === 'dil') { pintarDil(); lerDil(); }
    if (n === 'gab') { pintarGestao(); if (!X.lendo) lerDel(); }
    if (n === 'del'||n==='urg') { pintarGestao(); lerDel();if(n==='del'){if(window.MutaAlertas&&window.MutaAlertas.lerFontesNot)window.MutaAlertas.lerFontesNot();lerRevisoes();} }
  }
  function iniciar() {
    ligar(); mostrar();
    document.addEventListener('hero:perfil', function () { mostrar(); });
    if (ses && ses.ouvir) ses.ouvir(function () { D.lista = null; X.dados = null;REV.seq++;REV.u='';REV.lista=null;REV.erro=''; mostrar(); badges(); pintarDil(); pintarGestao(); });
    document.addEventListener('muta:revisao-operacional',function(){lerRevisoes();if(quem().on)lerDil();});
    /* a cada 3 minutos, enquanto o painel está aberto, os contadores se renovam */
    setInterval(function () { if (quem().on && document.visibilityState === 'visible') { lerDil(); lerDel(); } }, 3 * 60e3);
  }
  /* 0.84.3 · o ↻ do cabeçalho (gabinete.js) relê notificações, deliberações e diligências */
  function atualizar(){if(!quem().on)return;lerDil();lerDel();}
  window.MutaGestao = { pausado:function(){return pausa();}, dilPop:dilPop, modo:modo, trocarModo:trocarModo, atualizar:atualizar, comPop:comPop, paraDeliberarHtml:paraDeliberarHtml, decisoesHtml:decisoesHtml, pautaDelibHtml:pautaDelibHtml, naoLidas:function(){var m=leituraNot();return X.app?notificacoes().filter(function(n){return !m[chaveLida(n)];}).length:null;}, abrir: abrir, mostrar: mostrar, pautaPendencias:pautaPendencias,pautaCard:pautaCard, _D: D, _X: X };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
