/* Muta · conformidade (0.42: aba própria da Minuta — Comparar | Gerador | Conformidade; até a 0.41, rodapé fixo)
   0.78: conformidade enxuta. Avalia só o texto da minuta, em cinco blocos (estrutura do ato, dispositivo e resultado,
   dados do caso, pendências, estilo do Relator) e uma nota única (100 − 15 por ponto grave − 5 por ponto a revisar).
   Sem interruptor: relê o editor ao abrir a aba e quando o texto muda. Sem avisos do prontuário nem frase longa.
   "Trocar" substitui no editor do PJe só o trecho apontado, quando a troca é certa; "Ir ao trecho" só o seleciona.
   Nada se salva nem se assina: salvar continua com a pessoa. O motor está em conformidade-motor.js (enxuto).
   0.83.13 (pedido do gestor): o painel expansível da Conformidade vale nas duas subabas da Produção (Revisão e Gerador).
   A faixa do pé é dividida: o botão da Conformidade expande o painel dela, e dois botões de ícone — Indicar dúvida e
   Encaminhar revisão — expandem cada um o seu painel (#cf-acao-pop), fora da Conformidade; abrir um fecha o outro.
   A dúvida segue o padrão do Ex Officio: diligência em /api/pendencias ("Dúvida · <CNJ>" para quem a pessoa escolher).
   As solicitações (retirada, adiamento, sustentação…) ficam nas sinalizações do prontuário. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var MO = window.MutaConformidadeMotor, ED = window.MutaEditor, FT = window.MutaFontes, br = window.MutaProntuarioBridge, esc = window.MutaComparador.esc;
var caixa = $('conf-app'), PREF = 'muta-pje:conformidade';
var K = { acao: '', msgAcao: '', ativa: true, fmt: true, grupo: '', r: null, dados: null, erroDados: '', em: 0, hash: 0 };
function aberta() { var p = $('panel-min'), w = $('min-conf'); return p && !p.hidden && !(w && w.hidden); }
/* rodapé: aberto ou recolhido (lembrado neste navegador) */
var ROD = 'muta-pje:conf-rodape';
function rodape(abrir) {
  var w = $('min-conf'), t = $('mc-t'); if (!w) return;
  if (abrir != null) { try { localStorage.setItem(ROD, abrir ? '1' : '0'); } catch (e) {} }
  var on = false; try { on = localStorage.getItem(ROD) === '1'; } catch (e) {}
  w.dataset.aberto = on ? '1' : '0'; if(t)t.setAttribute('aria-expanded', String(on)); if(w.tagName==='DETAILS')w.open=on;
}
var SEVR = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
var PECA = { acordao: 'acórdão (relatório, voto, ementa e acórdão)', decisao: 'decisão monocrática', despacho: 'despacho', texto: 'texto sem estrutura de peça reconhecida' };

function contexto() {
  var s = window.MutaSincronia ? window.MutaSincronia.situacao() : {}, c = (s.cartoes || [])[0];
  var f = null; try { f = br.getFull(); } catch (e) {}
  /* 0.40: a cronologia lida na aba Autos (IDʼs × peças) e as questões do prontuário (enfrentamento no voto) */
  var au = null, q = '';
  try { au = window.MutaAutos && window.MutaAutos.doProcesso ? window.MutaAutos.doProcesso() : null; } catch (e) {}
  try { q = window.MutaGabinete && window.MutaGabinete.V ? String(window.MutaGabinete.V('triagem', 'Alegações') || '') : ''; } catch (e) {}
  return { diretrizes: (K.dados || {}).diretrizes || [], manual: (K.dados || {}).manual || [], prontuario: f, cartao: c ? c.cartao : null,
    classe: (f && f.caso ? f.caso.classe : '') || (window.MutaPje ? window.MutaPje.classe() : ''), formatacao: K.fmt,
    autos: au ? au.lista.map(function (d) { return { id: d.id, tipo: d.tipo, desc: d.desc, data: d.data, k: d.k }; }) : null, autosTodos: !!(au && au.todos),
    questoes: q.split(/\n+/).map(function (x) { return x.replace(/^✓\s*/, '').trim(); }).filter(Boolean) };
}
function analisar() {
  var E = ED.estado();
  if (!E.texto) { K.r = null; badge(); render(); return; }
  var ctx=contexto(),ficha=FT&&FT.conformidadeFicha&&FT.conformidadeFicha(),g=window.MutaGabinete,cnj=g&&g.cnj&&g.cnj(),dg=function(x){return String(x||'').replace(/\D/g,'');};
  var ligado=!!(cnj&&E.numero&&!E.colado&&!E.erro&&dg(cnj).length===20&&dg(cnj)===dg(E.numero));
  if(!ligado||!ficha){ctx.prontuario=null;ctx.cartao=null;ctx.autos=null;ctx.autosTodos=false;ctx.questoes=[];if(!ligado)ctx.classe='';}
  if(ligado&&ficha)ctx.fluxo=ficha;
  K.r = MO.enxuto(E.paragrafos || [], ctx); K.em = Date.now();
  badge(); render();
}
function badge() {
  var m = $('mc-resumo'), w = $('min-conf');
  /* no título da aba: só a nota (as contagens ficam na própria aba e no número ao lado) */
  if (m) m.innerHTML = K.r ? '<b>' + K.r.nota + '</b>/100' : (ED.estado().texto ? 'analisando…' : 'leia o editor');
  if (w) w.dataset.sev = K.r ? (K.r.resumo.alta ? 'alta' : K.r.resumo.media ? 'media' : 'ok') : '';
  var b2 = $('mm-conf-n'); if (b2) { var n2 = K.r ? K.r.resumo.alta + K.r.resumo.media : 0; b2.textContent = K.r ? String(n2) : ''; b2.hidden = !K.r; b2.dataset.sev = K.r && K.r.resumo.alta ? 'alta' : n2 ? 'media' : 'ok'; }
  var b = $('conf-badge'); if (!b) return;
  var n = K.r ? K.r.resumo.alta + K.r.resumo.media : 0;
  b.textContent = K.r ? String(n) : ''; b.hidden = !K.r; b.dataset.sev = K.r && K.r.resumo.alta ? 'alta' : n ? 'media' : 'ok';
  b.title = K.r ? K.r.resumo.alta + ' grave(s), ' + K.r.resumo.media + ' a revisar' : '';
}
function trecho(t) {
  if (!t) return '';
  return '<blockquote class="cf-tr">' + esc(t.antes) + (t.alvo ? '<mark>' + esc(t.alvo) + '</mark>' : '') + esc(t.depois) + '</blockquote>';
}
var SECN = { cabecalho: 'cabeçalho', relatorio: 'relatório', voto: 'voto', ementa: 'ementa', acordao: 'acórdão' };
var SEVT = { alta: 'grave', media: 'a revisar', baixa: 'sugestão' };
function onde(x) { return x.sec ? (SECN[x.sec] || x.sec) + (x.par != null ? ' · § ' + (x.par + 1) : '') : ''; }
function itemHtml(x, i) {
  var bt = x.pos ? (x.troca != null ? '<button type="button" class="btn solid sm" data-troca="' + i + '" title="Substitui só este trecho no editor do PJe; Ctrl+Z no editor desfaz">Trocar' + (x.troca ? ' por “' + esc(x.troca.length > 40 ? x.troca.slice(0, 40) + '…' : x.troca) + '”' : ' (suprimir)') + '</button>' : '') +
    '<button type="button" class="btn line sm" data-ir="' + i + '" title="Seleciona o trecho no editor do PJe, sem alterar">Ir ao trecho</button>' : '';
  return '<li class="cf-it" data-sev="' + x.sev + '"><div class="cf-it-h"><span class="cf-sev">' + SEVT[x.sev] + '</span>' + (onde(x) ? '<span class="cf-pos">' + esc(onde(x)) + '</span>' : '') + '</div>' +
    '<p>' + esc(x.msg) + '</p>' + (x.trecho && x.trecho.alvo ? trecho(x.trecho) : '') + (x.sug && x.troca == null ? '<p class="cf-sug">Sugestão: <b>' + esc(x.sug) + '</b></p>' : '') +
    (bt ? '<div class="bar cf-acoes">' + bt + '</div>' : '') + '</li>';
}
/* um bloco: ✓ quando está limpo; senão, os pontos (Estilo recolhido, com "Trocar todos") */
function blocoHtml(b, r) {
  var n = b.itens.length, pesam = b.itens.filter(function (x) { return x.sev !== 'baixa'; }).length;
  var extra = b.k === 'estrutura' && r.elementos && r.elementos.length ? '<small>' + r.elementos.filter(function (e) { return e.ok; }).length + ' de ' + r.elementos.length + ' elementos</small>' : '';
  var trocas = b.itens.filter(function (x) { return x.troca != null && x.pos; }).length;
  var cab = '<summary><span class="cf-bk-st" data-ok="' + (n ? (pesam ? '0' : 'sug') : '1') + '">' + (n ? (pesam || n) : '✓') + '</span><b>' + esc(b.t) + '</b>' + extra + '</summary>';
  if (!n) return '<details class="cf-bk" data-k="' + b.k + '">' + cab + '<p class="muted">Nada a apontar.</p></details>';
  return '<details class="cf-bk" data-k="' + b.k + '"' + (b.k !== 'estilo' && pesam ? ' open' : '') + '>' + cab +
    (b.k === 'estilo' && trocas > 1 ? '<div class="bar"><button type="button" class="btn line sm" data-trocar-todos="1">Trocar todos (' + trocas + ')</button></div>' : '') +
    '<ul class="cf-lista">' + b.itens.map(function (x) { return itemHtml(x, r.itens.indexOf(x)); }).join('') + '</ul></details>';
}
/* o modelo: o texto do precedente mais recente do Relator para a tese (a minuta-matriz genérica gerava falsos erros) */
function modeloHtml() {
  return '<p class="cf-modelo">Modelo: o julgado mais recente do Relator para a mesma tese. <button type="button" class="btn line sm" data-k="modelo">Comparar com precedentes</button></p>';
}
/* Encaminhamento explícito: o texto da minuta permanece no editor. */
function comandoRevisao(host,opcoes){
 var FT=window.MutaFontes,G=window.MutaGabinete,ss=window.MutaSessao,ctx=FT&&FT.conformidadeFicha&&FT.conformidadeFicha(),u=ss&&ss.estado();if(!ctx||!G||!u||u.estado!=='on'||window.MUTA_WEB&&window.MUTA_WEB.leitura)return;
 var root=document.createElement('details');root.className='hero-revisao-command';var title=document.createElement('summary');title.textContent='Encaminhar revisão';root.append(title);var body=document.createElement('div');body.className='hero-revisao-body';root.append(body);host.append(root);
 function el(t,v){var n=document.createElement(t);if(v!=null)n.textContent=v;return n;}
 var op=G.op&&G.op()||{},prod=op.producao||{},select=el('select');select.setAttribute('aria-label','Responsável pela revisão');
 /* 0.84.3: quem minutou encaminha a quem foi designado para a correção (primeira opção) */
 var minut=prod.SERVIDOR&&String(prod.SERVIDOR).toLowerCase()===String(u.usuario).toLowerCase();
 Array.from(new Set((minut&&prod.CORRETOR?[prod.CORRETOR]:[]).concat([u.usuario]).concat(u.gestor||u.perfil==='desembargador'?[prod.CORRETOR,prod.SERVIDOR]:[]).filter(Boolean))).forEach(function(v){var o=el('option',v);o.value=v;select.append(o);});
 var lbl=el('label','Responsável');lbl.append(select);body.append(lbl);
 var L=(opcoes||[]).filter(function(x){return x.sev==='alta'||x.sev==='media';}).slice(0,40),checks=[];
 L.forEach(function(x){var lab=el('label'),cb=el('input');cb.type='checkbox';cb.checked=true;checks.push({cb:cb,regra:x.regra});lab.append(cb,el('span',x.msg));body.append(lab);});
 body.append(el('small','A diligência também registra a quantidade de pendências e intercorrências abertas da ficha. Não envia o texto do editor, não marca urgência e não altera liberação.'));
 var b=el('button','Criar diligência'),msg=el('small');b.type='button';b.className='btn line sm';msg.setAttribute('role','status');body.append(b,msg);
 b.onclick=function(){var now=FT.conformidadeFicha(),usr=ss.estado();if(!now||now.cnj!==ctx.cnj||usr.usuario!==u.usuario||!root.isConnected||JSON.stringify(now)!==JSON.stringify(ctx)){msg.textContent='Ficha ou sessão alterada. Atualize a conferência.';return;}var codigos=checks.filter(function(x){return x.cb.checked;}).map(function(x){return x.regra;});
  if(!window.confirm('Encaminhar revisão do processo '+ctx.cnj+' para '+select.value+'?'))return;
  b.disabled=true;msg.textContent='Gravando…';Promise.resolve(G.gravarPendente()).then(function(){var a=FT.conformidadeFicha();if(!a||a.cnj!==ctx.cnj||ss.estado().usuario!==u.usuario||JSON.stringify(a)!==JSON.stringify(ctx))throw Error('Contexto alterado após gravação. Confira novamente.');return G.api('/api/pendencias?revisao=1',{method:'POST',body:JSON.stringify({cnj:ctx.cnj,assignee:select.value,apontamentos:codigos})});}).then(function(r){if(!r||!r.ok||!r.task)throw Error('Servidor não confirmou a diligência.');if(ss.estado().usuario!==u.usuario)return;msg.textContent=r.existente?'Já existe revisão em aberto com '+(r.task.assignee||'responsável a conferir')+'.':'Diligência criada e atribuída a '+r.task.assignee+'.';document.dispatchEvent(new CustomEvent('muta:revisao-operacional'));},function(e){msg.textContent=e.message;}).finally(function(){b.disabled=false;});
 };
}
/* ---------- 0.83.13 · faixa dividida: Conformidade | Indicar dúvida · Encaminhar revisão (cada um com o seu painel) ---------- */
var ICO = {
  rev: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h12"/><path d="M12 6l6 6-6 6"/><path d="M20 5v14"/></svg>',
  duv: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5h.01"/></svg>',
  dev: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>'
};
var ACAO_ROT = { duv: 'Indicar dúvida', rev: 'Encaminhar revisão', dev: 'Devolutiva da revisão' };
/* 0.83.23 (pedido do gestor): Indicar dúvida e Encaminhar revisão saíram desta faixa; são botões redondos nas Etapas do
   prontuário, entre Minuta e Correção (gabinete.js › hpAcoes), com a devolutiva da revisão e o "ao corretor".
   O painel de cada ação continua aqui (acaoCard), servido por MutaConformidade.acaoEm. */
var FAIXA_ACOES = false;
function faixaAcoes() {
  if (!FAIXA_ACOES) return;
  var w = $('min-conf'), sm = w && w.querySelector(':scope>summary'); if (!sm || sm.querySelector('.cf-acoes')) return;
  var g = document.createElement('span'); g.className = 'cf-acoes'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Indicar dúvida ou encaminhar revisão');
  g.innerHTML = ['duv', 'rev'].map(function (k) { return '<button type="button" class="cf-ac" data-cf-acao="' + k + '" title="' + ACAO_ROT[k] + '" aria-label="' + ACAO_ROT[k] + '" aria-pressed="false">' + ICO[k] + '</button>'; }).join('');
  var ch = sm.querySelector('.hero-conf-chevron'); if (ch) sm.insertBefore(g, ch); else sm.append(g);
  g.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cf-acao]'); e.preventDefault(); e.stopPropagation(); if (!b) return;
    K.acao = K.acao === b.dataset.cfAcao ? '' : b.dataset.cfAcao; K.msgAcao = '';
    g.querySelectorAll('[data-cf-acao]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.cfAcao === K.acao)); });
    if (K.acao) rodape(false);
    pintarAcao();
    var i = pop().querySelector('textarea,select,input'); if (i) i.focus();
  });
  /* abrir a Conformidade fecha o painel da ação */
  w.addEventListener('toggle', function () { if (w.open && K.acao) { K.acao = ''; faixaSync(); pintarAcao(); } });
}
function pop() {
  var p = $('cf-acao-pop'), w = $('min-conf');
  if (!p && w) { p = document.createElement('section'); p.id = 'cf-acao-pop'; p.className = 'cf-acao-pop'; p.hidden = true; w.parentNode.insertBefore(p, w); }
  return p;
}
function pintarAcao() {
  var p = pop(); if (!p) return;
  p.innerHTML = ''; p.hidden = !K.acao;
  if (K.acao) acaoCard(K.r ? K.r.itens : [], p);
  else if (K.msgAcao) { p.hidden = false; p.innerHTML = '<p class="status cf-acao-ok" role="status">' + esc(K.msgAcao) + ' <button type="button" class="lnk" data-cf-fechar>fechar</button></p>'; }
}
function ctxProc() {
  var Gb = window.MutaGabinete, op = Gb && Gb.op && Gb.op() || {}, cf = FT && FT.conformidadeFicha && FT.conformidadeFicha();
  var gc = Gb && (typeof Gb.cnj === 'function' ? Gb.cnj() : Gb.cnj);
  return { cnj: (cf && cf.cnj) || gc || '', prod: op.producao || {}, sessao: String((op.pauta || {})['Sessão original'] || '').slice(0, 10) };
}
function acaoCard(itens, host, kk, fim, info) {
  var acao = kk || K.acao; if (!acao || !host) return;
  fim = fim || function (msg) { K.acao = ''; K.msgAcao = msg; faixaSync(); pintarAcao(); };
  var ss = window.MutaSessao, u = ss && ss.estado && ss.estado(), c = ctxProc();
  var card = document.createElement('section'); card.className = 'cf-acao-card card';
  var fechar = '<button type="button" class="lnk cf-acao-x" data-cf-fechar>fechar</button>';
  if (!u || u.estado !== 'on' || (window.MUTA_WEB && window.MUTA_WEB.leitura)) { card.innerHTML = '<p class="muted">Entre no Ex Officio para encaminhar.</p>' + fechar; host.append(card); return; }
  if (!c.cnj) { card.innerHTML = '<p class="muted">Abra um processo para ' + ({ rev: 'encaminhar a revisão', dev: 'devolver a minuta', duv: 'indicar a dúvida' }[acao]) + '.</p>' + fechar; host.append(card); return; }
  if (acao === 'rev') {
    card.innerHTML = '<div class="cf-acao-h"><b>' + ICO.rev + ' Encaminhar revisão</b>' + fechar + '</div>';
    host.append(card); comandoRevisao(card, itens);
    var d = card.querySelector('.hero-revisao-command'); if (d) d.open = true; else card.insertAdjacentHTML('beforeend', '<p class="muted">Sem o que encaminhar: confira a ficha do processo.</p>');
    return;
  }
  if (acao === 'dev') {
    /* devolutiva da revisão: quem corrige devolve a minuta a quem minutou, com o que ajustar (vira diligência) */
    var pm = [[c.prod.SERVIDOR, 'minuta'], [c.prod.CORRETOR, 'correção']].filter(function (x) { return x[0] && x[0] !== u.usuario; });
    card.innerHTML = '<div class="cf-acao-h"><b>' + ICO.dev + ' Devolutiva da revisão</b>' + fechar + '</div>' +
      '<form class="cf-acao-f cf-dq-f">' +
      '<label class="cf-dq-l">Para<select name="para">' + pm.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[0] + ' (' + x[1] + ')') + '</option>'; }).join('') + '<option value="">equipe (sem responsável)</option></select></label>' +
      '<textarea name="tx" rows="3" maxlength="1800" required placeholder="O que ajustar na minuta"></textarea>' +
      '<div class="cf-dq-b"><small role="status"></small><button type="button" class="btn line sm" data-cf-fechar>Cancelar</button><button type="submit" class="btn solid sm">✓ Enviar devolutiva</button></div></form>';
    host.append(card);
    card.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, tx = String(f.tx.value || '').trim(), msg = f.querySelector('[role=status]'), bt = f.querySelector('[type=submit]');
      if (!tx) return;
      bt.disabled = true; msg.textContent = 'Gravando…';
      ss.api('/api/pendencias', { method: 'POST', body: JSON.stringify({ title: ('Devolutiva da revisão · ' + c.cnj).slice(0, 200), razao: 'Devolutiva da revisão', description: tx, assignee: f.para.value, urgency: 'Média', numero: c.cnj, sessao: c.sessao || '', stage: 'todo' }) })
        .then(function () { fim('Devolutiva enviada' + (f.para.value ? ' para ' + f.para.value : '') + '; está nas Diligências.'); },
          function (er) { bt.disabled = false; msg.textContent = 'Não gravou: ' + (er.message || er); });
    });
    return;
  }
  /* 0.84.4 (pedido do gestor) · o "?" das Etapas registra, como o diálogo do item da pauta no Ex Officio: dúvida para a equipe,
     pedido de retirada de pauta, pedido de adiamento (estes só com o processo em pauta) e solicitação de inclusão em mesa.
     Dúvida e pedidos vão ao quadro (/api/pendencias; os pedidos com "Pedido de retirada/adiamento" no título, que o relator
     aprecia); a inclusão em mesa vai às solicitações do processo (origem.Solicitações manuais), que o Monitoramento lê. */
  var I = info || {}, Gb = window.MutaGabinete, emPauta = !!(I.sessao && I.item);
  var nomes = [[c.prod.SERVIDOR, 'minuta'], [c.prod.CORRETOR, 'correção'], ['CM', 'Desembargador']].filter(function (x) { return x[0] && x[0] !== u.usuario; });
  var dd = function (v) { v = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v; };
  card.className += ' cf-dq';
  /* 0.84.5: sem repetir o número, o assunto e as pessoas (já estão no cartão do processo, logo acima) */
  card.innerHTML = '<div class="cf-acao-h"><b>' + ICO.duv + ' Dúvida ou pedido</b>' + (emPauta ? '<small class="cf-dq-m">item ' + esc(I.item) + ' · sessão de ' + dd(I.sessao) + '</small>' : '') + fechar + '</div>' +
    '<form class="cf-acao-f cf-dq-f"><label class="cf-dq-l">Registrar<select name="tipo"><option value="duvida">Dúvida para a equipe</option>' +
      (emPauta ? '<option value="retirada">Pedido de retirada de pauta</option><option value="adiamento">Pedido de adiamento</option>' : '') +
      '<option value="mesa">Solicitação de inclusão em mesa</option></select></label>' +
    '<label class="cf-dq-l" data-dq="para">Para<select name="para">' + nomes.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[0] === 'CM' ? 'Desembargador' : x[0] + ' (' + x[1] + ')') + '</option>'; }).join('') + '<option value="">equipe (sem responsável)</option></select></label>' +
    '<label class="cf-dq-l" data-dq="razao" hidden>Razão (curta)<input name="razao" maxlength="90" placeholder="ex.: aguardar parecer do MPF"></label>' +
    '<label class="cf-dq-l" data-dq="ses" hidden>Sessão pretendida<input name="ses" type="date"></label>' +
    '<textarea name="tx" rows="3" maxlength="1800" placeholder="Descreva de forma objetiva"></textarea>' +
    '<div class="cf-dq-b"><small role="status"></small><button type="button" class="btn line sm" data-cf-fechar>Cancelar</button><button type="submit" class="btn solid sm">✓ Registrar</button></div></form>';
  host.append(card);
  var f = card.querySelector('form'), sl = f.tipo;
  function ajusta() { var t = sl.value; card.querySelector('[data-dq=para]').hidden = t !== 'duvida'; card.querySelector('[data-dq=razao]').hidden = !(t === 'retirada' || t === 'adiamento'); card.querySelector('[data-dq=ses]').hidden = t !== 'mesa' && t !== 'adiamento';
    f.tx.placeholder = t === 'duvida' ? 'Descreva a dúvida de forma objetiva' : t === 'mesa' ? 'Por que levar em mesa (ex.: urgência, liminar)' : 'Texto do pedido ao Desembargador'; }
  sl.onchange = ajusta; ajusta();
  f.addEventListener('submit', function (e) {
    e.preventDefault(); var t = sl.value, tx = String(f.tx.value || '').trim(), rz = String(f.razao.value || '').trim(), msg = f.querySelector('[role=status]'), bt = f.querySelector('[type=submit]');
    if (!tx) { msg.textContent = 'Escreva o texto.'; return; }
    if ((t === 'retirada' || t === 'adiamento') && !rz) { msg.textContent = 'Escreva a razão do pedido.'; return; }
    bt.disabled = true; msg.textContent = 'Gravando…';
    var feito;
    if (t === 'mesa') {
      if (!Gb || !Gb.marcar || !Gb.V) { bt.disabled = false; msg.textContent = 'Ficha do processo indisponível.'; return; }
      var L = []; try { L = JSON.parse(String(Gb.V('origem', 'Solicitações manuais') || '[]')); } catch (er) {} if (!Array.isArray(L)) L = [];
      L.push({ id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), tipo: 'Inclusão em mesa', solicitante: u.usuario || '', descricao: tx, justificativa: tx, data: new Date().toISOString().slice(0, 10), sessaoPretendida: f.ses.value || '', autor: u.usuario || '', estado: 'Pendente', criadoEm: new Date().toISOString() });
      Gb.marcar('origem.Solicitações manuais', JSON.stringify(L));
      feito = Promise.resolve(Gb.gravar ? Gb.gravar() : null).then(function () { return 'Solicitação de inclusão em mesa registrada; está no Monitoramento › Pauta.'; });
    } else {
      var ped = t !== 'duvida', tit = (t === 'duvida' ? 'Dúvida · ' : t === 'retirada' ? 'Pedido de retirada · ' : 'Pedido de adiamento · ') + c.cnj + (I.item ? ' · item ' + I.item : '') + (rz ? ' · ' + rz : '');
      feito = ss.api('/api/pendencias', { method: 'POST', body: JSON.stringify({ title: tit.slice(0, 200), razao: rz, description: tx, assignee: ped ? '' : f.para.value, urgency: ped ? 'Alta' : 'Média', numero: c.cnj, sessao: ped ? (I.sessao || '') : '', stage: 'todo' }) })
        .then(function () { return ped ? 'Pedido registrado; o Desembargador aprecia em Para deliberar.' : 'Dúvida registrada' + (f.para.value ? ' para ' + (f.para.value === 'CM' ? 'o Desembargador' : f.para.value) : '') + '; está nas Diligências.'; });
    }
    feito.then(function (m) { fim(m); }, function (er) { bt.disabled = false; msg.textContent = 'Não gravou: ' + (er.message || er); });
  });
}
function faixaSync() { var w = $('min-conf'); if (w) w.querySelectorAll('[data-cf-acao]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.cfAcao === K.acao)); }); }
function render() {
  if (!caixa || !aberta()) return;
  var E = ED.estado(), r = K.r, y = $('panel-conf').scrollTop;
  var topo = '<div class="cf-top card"><div class="bar"><button type="button" class="btn solid sm" data-k="agora"' + (E.lendo ? ' disabled' : '') + '>' + (E.lendo ? 'Lendo…' : 'Analisar') + '</button>' +
    (r ? '<button type="button" class="btn line sm" data-k="copiar">Copiar relatório</button><button type="button" class="btn line sm" data-k="cheia" title="Abre a conformidade numa janela do tamanho da tela; acompanha as novas análises">Tela cheia</button>' : '') + '</div>' +
    (K.erroDados ? '<p class="status err">' + esc(K.erroDados) + ' A análise segue sem as regras de redação do Compendium.</p>' : '') +
    (E.erro ? '<p class="status err">' + esc(E.erro) + '</p>' : '') +
    (K.msg ? '<p class="status" role="status">' + esc(K.msg) + '</p>' : '') +
    (E.texto ? '<p class="muted cf-fonte">Texto: ' + esc(E.fonte) + (K.em ? ' · analisado às ' + new Date(K.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '') + '</p>' : '') + '</div>';
  if (!r) { caixa.innerHTML = topo + '<div class="empty"><h3>Nada analisado</h3>Abra a minuta no editor do PJe: a análise começa sozinha.</div>'; return; }
  var resumo = '<div class="cf-res card"><div class="cf-nota" data-n="' + (r.nota >= 85 ? 'ok' : r.nota >= 60 ? 'med' : 'mau') + '"><b>' + r.nota + '</b><small>de 100</small></div>' +
    '<div><p><b>' + esc(PECA[r.peca] || r.peca) + '</b>' + (r.resultado ? ' · resultado: ' + esc(MO.RES_TXT[r.resultado]) : '') + '</p>' +
    '<p class="cf-cont"><span data-sev="alta">' + r.resumo.alta + ' grave' + (r.resumo.alta === 1 ? '' : 's') + '</span><span data-sev="media">' + r.resumo.media + ' a revisar</span>' + (r.resumo.baixa ? '<span data-sev="baixa">' + r.resumo.baixa + ' sugest' + (r.resumo.baixa === 1 ? 'ão' : 'ões') + '</span>' : '') + '</p>' +
    '</div></div>' + modeloHtml();
  var corpoCf = resumo + r.blocos.map(function (b) { return blocoHtml(b, r); }).join('');
  /* na janela de tela cheia os botões não agem: vai só o texto */
  var semBotoes = corpoCf.replace(/<button\b[^>]*>[\s\S]*?<\/button>/g, '');
  if (window.MutaJanela) window.MutaJanela.atualizar('conformidade', 'Conformidade da minuta', semBotoes);
  K.cheia = semBotoes;
  caixa.innerHTML = topo + corpoCf;
  $('panel-conf').scrollTop = y;
}
function relatorioTexto() {
  var r = K.r; if (!r) return '';
  var E = ED.estado(), f = contexto().prontuario;
  return ['Conformidade · ' + ((f && f.caso && f.caso.numero) || E.numero || 'minuta') + ' · ' + new Date().toLocaleString('pt-BR'), 'Peça: ' + (PECA[r.peca] || r.peca) + ' · nota ' + r.nota + ' · ' + r.resumo.alta + ' grave(s), ' + r.resumo.media + ' a revisar, ' + r.resumo.baixa + ' sugestão(ões)', '']
    .concat([].concat.apply([], r.blocos.map(function (b) { return [b.t + (b.itens.length ? '' : ': ok')].concat(b.itens.map(function (x, i) { return '  ' + (i + 1) + '. [' + SEVT[x.sev] + ']' + (onde(x) ? ' ' + onde(x) : '') + '\n     ' + x.msg + (x.trecho && x.trecho.alvo ? '\n     Trecho: …' + x.trecho.alvo + '…' : '') + (x.troca != null ? '\n     Trocar por: ' + (x.troca || '(suprimir)') : x.sug ? '\n     Sugestão: ' + x.sug : ''); })); }))).join('\n');
}
function carregarDados() {
  FT.base().then(function (d) { K.dados = d; K.erroDados = ''; if (ED.estado().texto) analisar(); }, function (e) { K.erroDados = 'Regras de redação indisponíveis (' + e.message + ').'; render(); });
}
function expandirHero(){var w=$('min-conf');if(!w)return false;rodape(!w.open);return true;}
(function(){var w=$('min-conf'),nav=document.querySelector('.layout>aside');if(!w)return;
function sync(){w.dataset.aberto=w.open?'1':'0';try{localStorage.setItem(ROD,w.open?'1':'0');}catch(e){}}
w.addEventListener('toggle',sync);
function measure(){if(nav){var r=nav.getBoundingClientRect();document.documentElement.style.setProperty('--hero-review-nav-height',Math.max(0,r.height)+'px');}}
if(nav&&typeof ResizeObserver!=='undefined')new ResizeObserver(measure).observe(nav);measure();window.addEventListener('resize',measure);
})();
document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#cf-acao-pop [data-cf-fechar]')) { K.acao = ''; K.msgAcao = ''; faixaSync(); pintarAcao(); } });
caixa.addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k === 'agora') { ED.ler().then(analisar, function () { render(); }); return; }
  if (b.dataset.k === 'copiar') { (navigator.clipboard ? navigator.clipboard.writeText(relatorioTexto()) : Promise.reject()).then(function () { b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar o relatório'; }, 1400); }, function () {}); return; }
  if (b.dataset.k === 'modelo') { if (window.MutaComparar && window.MutaComparar.abrirPrecedentes) window.MutaComparar.abrirPrecedentes(); return; }
  if (b.dataset.troca != null || b.dataset.ir != null) { var x = K.r && K.r.itens[+(b.dataset.troca != null ? b.dataset.troca : b.dataset.ir)]; if (x) editar([x], b.dataset.troca != null); return; }
  if (b.dataset.trocarTodos) { editar(K.r.itens.filter(function (x) { return x.bloco === 'estilo' && x.troca != null && x.pos; }), true); return; }
  if (b.dataset.k === 'cheia') { if(expandirHero())return; if (window.MutaJanela && K.cheia) window.MutaJanela.abrir('conformidade', 'Conformidade da minuta', K.cheia); return; }
});
/* 0.78 · Trocar / Ir ao trecho: o content script acha o parágrafo no editor do PJe e troca (ou seleciona) só o trecho.
   Várias trocas no mesmo parágrafo vão do fim para o começo, para as posições continuarem valendo. */
function editar(lista, trocar) {
  if (!lista.length) return;
  if (!window.MutaPje || !window.MutaPje.trocar) { K.msg = 'Fora da extensão: abra o PJe para trocar no editor.'; render(); return; }
  var L = lista.map(function (x) { return { ptxt: x.pos.ptxt, ocorr: x.pos.ocorr || 0, ini: x.pos.ini, fim: x.pos.fim, alvo: x.pos.alvo, novo: trocar ? x.troca : null }; })
    .sort(function (a, b) { return a.ptxt === b.ptxt && a.ocorr === b.ocorr ? b.ini - a.ini : 0; });
  K.msg = trocar ? 'Trocando no editor…' : ''; render();
  window.MutaPje.trocar(L).then(function (r) {
    K.msg = trocar ? (r.feitas + ' troca' + (r.feitas === 1 ? '' : 's') + ' no editor' + (r.falhas ? '; ' + r.falhas + ' trecho(s) não encontrado(s) (o texto mudou? clique em Analisar)' : '') + '. Ctrl+Z no editor desfaz. Salve no PJe quando terminar.') : (r.feitas ? 'Trecho selecionado no editor.' : 'Trecho não encontrado no editor (o texto mudou? clique em Analisar).');
    if (trocar) return ED.ler().then(analisar, function () { render(); });
    render();
  }, function (e) { K.msg = e.message; render(); });
}
ED.ouvir(function () { analisar(); });
document.addEventListener('muta:prontuario', function () { if (ED.estado().texto) analisar(); });
document.addEventListener('muta:fund-vinculos',function(){if(ED.estado().texto)analisar();});
document.addEventListener('muta:ficha-conformidade',function(){if(ED.estado().texto)analisar();});
document.addEventListener('muta:autos', function () { if (ED.estado().texto) analisar(); }); /* 0.40: autos lidos → IDʼs conferidos */
(function () { var t = $('mc-t'); if (t) t.addEventListener('click', function () { var w = $('min-conf'); rodape(!(w && w.dataset.aberto === '1')); render(); }); rodape(); })();
faixaAcoes();
window.MutaConformidade = { comandoRevisao:comandoRevisao, ico: ICO, rot: ACAO_ROT,
  /* painel de uma ação (duv, rev, dev) num lugar de fora, como as Etapas do prontuário; fim(msg) ao gravar */
  acaoEm: function (k, host, fim, info) { acaoCard(K.r ? K.r.itens : [], host, k, fim, info); },
  abrir: function () { if (!K.dados && !K.erroDados) carregarDados(); render(); var E = ED.estado(); if (!E.texto && !E.lendo) ED.ler().then(analisar, function () { render(); }); },
  ativa: function () { return true; }
};
carregarDados();
/* 0.78: sem interruptor; a releitura só corre com o painel visível (editor.js) */
ED.automatico(true);
})();
