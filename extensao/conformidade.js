/* Muta · conformidade (0.42: aba própria da Minuta — Comparar | Gerador | Conformidade; até a 0.41, rodapé fixo)
   0.78: conformidade enxuta. Avalia só o texto da minuta, em cinco blocos (estrutura do ato, dispositivo e resultado,
   dados do caso, pendências, estilo do Relator) e uma nota única (100 − 15 por ponto grave − 5 por ponto a revisar).
   Sem interruptor: relê o editor ao abrir a aba e quando o texto muda. Sem avisos do prontuário nem frase longa.
   "Trocar" substitui no editor do PJe só o trecho apontado, quando a troca é certa; "Ir ao trecho" só o seleciona.
   Nada se salva nem se assina: salvar continua com a pessoa. O motor está em conformidade-motor.js (enxuto). */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var MO = window.MutaConformidadeMotor, ED = window.MutaEditor, FT = window.MutaFontes, br = window.MutaProntuarioBridge, esc = window.MutaComparador.esc;
var caixa = $('conf-app'), PREF = 'muta-pje:conformidade';
var K = { ativa: true, fmt: true, grupo: '', r: null, dados: null, erroDados: '', em: 0, hash: 0 };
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
 Array.from(new Set([u.usuario].concat(u.gestor||u.perfil==='desembargador'?[prod.CORRETOR,prod.SERVIDOR]:[]).filter(Boolean))).forEach(function(v){var o=el('option',v);o.value=v;select.append(o);});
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
  if (document.body.classList.contains('hero-redesign-v53')) comandoRevisao(caixa, r.itens);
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
window.MutaConformidade = { comandoRevisao:comandoRevisao,
  /* 0.51: o mesmo contexto (prontuário, autos, questões) para a Conformidade da versão no Cortex */
  contexto: function () { try { return contexto(); } catch (e) { return {}; } },
  abrir: function () { if (!K.dados && !K.erroDados) carregarDados(); render(); var E = ED.estado(); if (!E.texto && !E.lendo) ED.ler().then(analisar, function () { render(); }); },
  ativa: function () { return true; }
};
carregarDados();
/* 0.78: sem interruptor; a releitura só corre com o painel visível (editor.js) */
ED.automatico(true);
})();
