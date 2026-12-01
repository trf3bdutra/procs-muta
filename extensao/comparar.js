/* Muta · aba Minuta (0.11: Lote, Comparar e Conformidade numa aba só)
   No topo, o tipo de pronunciamento (sugerido pela tarefa do PJe e pelo destino do prontuário) e o texto do editor do PJe,
   minimizável, com os botões do Cortex (localizar o processo nos lotes e mandar o texto do editor para lá).
   Embaixo, "Comparar com": a minuta-matriz do tipo de julgamento (padrão: confere a estrutura, bloco a bloco), a minuta do
   Cortex (por seção), os modelos, os precedentes, o texto colado, a triagem, o 28,86% e os parágrafos-padrão.
   A conformidade fica na sua própria aba da Minuta (conformidade.js; até a 0.41, no rodapé). A minuta-matriz é a do processo, sem lista para escolher (0.42). Texto original:
   compara o texto do editor da minuta no PJe (ou um texto colado) com:
   - a minuta do processo registrada nos lotes do Amicus Curiae · Cortex;
   - os modelos do banco do gabinete (sugeridos pela semelhança com o editor);
   - as minutas-matriz por recurso e resultado;
   - a matriz modular do 28,86% (minuta-base de cada grupo) e os acórdãos-modelo na íntegra;
   - os parágrafos-padrão do gabinete (quais aparecem no editor e com que diferenças);
   - os precedentes do Ementário (vinculados ao prontuário ou abertos no Ementário);
   - qualquer texto colado.
   Riscado: está na fonte e falta no editor. Verde: está só no editor. Amarelo: o editor preenche uma vaga do modelo. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var CX = window.MutaComparador, FT = window.MutaFontes, ED = window.MutaEditor, br = window.MutaProntuarioBridge, esc = CX.esc;
var caixa = $('cmp-app');
var FONTES = [['matriz', 'Minuta-matriz'], ['lote', 'Cortex'], ['modelo', 'Modelos'], ['ement', 'Precedentes'], ['colar', 'Texto colado'], ['tri', 'Triagem'], ['m2886', '28,86%'], ['par', 'Parágrafos-padrão']];
/* tipo de pronunciamento: os mesmos rótulos do banco de modelos e das minutas-matriz */
var PRONS = [['Voto', 'Acórdão (voto)'], ['Decisão monocrática terminativa', 'Decisão monocrática'], ['Decisão interlocutória', 'Decisão interlocutória'], ['Despacho', 'Despacho']];
var PARTES = [['tudo', 'Tudo'], ['relatorio', 'Relatório'], ['voto', 'Voto'], ['ementa', 'Ementa'], ['acordao', 'Acórdão']];
var C = { fontePx:11.5, refAberto:true, compareEdMin:true, compareRefMin:true, pron: '', pronAuto: '', pronChave: '', edAberto: !!(typeof document!=='undefined'&&document.body&&document.body.classList.contains('hero-redesign-v53')), estrutura: true, fonte: 'modelo', sel: {}, parteEd: 'tudo', parteFonte: 'inteira', ws: true, sd: true, q: '', ref: '', lotes: null, loteErro: '', loteChave: '', ement: {}, tri: null, triErro: '', triChave: '', dados: null, dadosErro: '', ranking: null, rankTxt: '' };
try { var g = JSON.parse(localStorage.getItem('muta-pje:comparar') || '{}'); ['parteEd', 'ws', 'sd', 'edAberto', 'fontePx'].forEach(function (k) { if (g[k] != null) C[k] = g[k]; }); } catch (e) {}
function guarda() { try { localStorage.setItem('muta-pje:comparar', JSON.stringify({ parteEd: C.parteEd, ws: C.ws, sd: C.sd, edAberto: C.edAberto, fontePx: C.fontePx })); } catch (e) {} }
function tamanhoFonte(v){v=Number(v);return Number.isFinite(v)?Math.max(10,Math.min(16,Math.round(v*2)/2)):11.5;}
C.fontePx=tamanhoFonte(C.fontePx);
function aplicarFonte(){if(!caixa)return;C.fontePx=tamanhoFonte(C.fontePx);caixa.style.setProperty('--hero-review-font',C.fontePx+'px');var n=caixa.querySelector('.hero-review-font-value');if(n)n.textContent=String(C.fontePx).replace('.',',');var a=caixa.querySelector('[data-c="fonte-menor"]'),b=caixa.querySelector('[data-c="fonte-maior"]');if(a)a.disabled=C.fontePx<=10;if(b)b.disabled=C.fontePx>=16;}
function controleFonte(){var el=document.createElement('div');el.className='hero-review-font';el.setAttribute('role','group');el.setAttribute('aria-label','Tamanho do texto das folhas');el.innerHTML='<button type="button" data-c="fonte-menor" title="Diminuir texto" aria-label="Diminuir texto">A−</button><button type="button" data-c="fonte-padrao" title="Restaurar tamanho padrão" aria-label="Restaurar tamanho padrão"><span class="hero-review-font-value" aria-live="polite"></span><small>px</small></button><button type="button" data-c="fonte-maior" title="Aumentar texto" aria-label="Aumentar texto">A+</button>';return el;}
function aberta() { var p = $('panel-min'); return p && !p.hidden; }
function chave() { var k = br.chaveAtual(); return k && k !== 'avulso' ? k : ''; }

/* ---------- tipo de pronunciamento: tarefa do PJe, destino do prontuário ou escolha ---------- */
function pronSugerido() {
  var t = window.MutaPje && window.MutaPje.tarefa ? N(window.MutaPje.tarefa()) : '', GB = window.MutaGabinete, dest = GB && GB.destino ? GB.destino() : '';
  var tipoAto = GB && GB.V ? N(GB.V('producao', 'Mono - Tipo de ato')) : '';
  if (/despacho/.test(t) || /^despacho/.test(tipoAto)) return 'Despacho';
  if (/interlocut|liminar|tutela|urgencia/.test(t) || /urgencia/.test(tipoAto)) return 'Decisão interlocutória';
  if (/monocrat|decisao terminativa|minutar decisao/.test(t) || dest === 'monocratica') return 'Decisão monocrática terminativa';
  if (/sessao|relatorio|voto|acordao|ementa/.test(t) || dest === 'sessao') return 'Voto';
  return 'Voto';
}
function N(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
/* troca de processo: volta ao pronunciamento sugerido e à minuta-matriz */
/* a aba 28,86% só aparece nos processos do 28,86%: assunto, lote, etiquetas, tema da triagem ou o próprio texto do editor */
function eh2886() {
  var GB = window.MutaGabinete, v = function (sec, ch) { try { return GB && GB.V ? String(GB.V(sec, ch) || '') : ''; } catch (e) { return ''; } };
  var f = function (k) { try { return GB && GB.F ? String(GB.F(k) || '') : ''; } catch (e) { return ''; } };
  var t = [f('Assunto'), f('Etiquetas Originais'), f('Processo de referência'), v('triagem', 'Registro - Lote'), v('triagem', 'Tema'), v('triagem', 'Etiquetas'), v('producao', 'Lote'), v('producao', 'Lote - Tipo de caso')].join(' ');
  return /28[,.]86|2886|0005019-15\.1997/.test(t);
}
/* 0.45 (pedido do gestor): Comparar só com modelos, precedentes, texto colado e 28,86%; a minuta-matriz foi para a Conformidade; Cortex, triagem e parágrafos-padrão saíram da lista (o código fica) */
var FORA_CMP = { matriz: 1, lote: 1, tri: 1, par: 1 };
function fontes() { var ok = eh2886(); if (FORA_CMP[C.fonte] || C.fonte === 'm2886') C.fonte = 'modelo'; return FONTES.filter(function (f) { return !FORA_CMP[f[0]] && f[0] !== 'm2886'; }); }
function processo() {
  var k = chave();
  if (k !== C.pronChave) { C.pronChave = k; C.pron = ''; C.fonte = 'modelo'; C.sel = {}; C.q = ''; C.ref=''; C.parteFonte='inteira'; C.fusao=false; ULT=null; }
  C.pronAuto = pronSugerido();
  return C.pron || C.pronAuto;
}
function pronHtml() {
  var p = processo();
  return '<div class="mn-pron"><span class="mn-l">Pronunciamento</span><span class="seg">' + PRONS.map(function (x) { return '<button type="button" data-pron="' + esc(x[0]) + '" aria-selected="' + (p === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</span>' +
    (C.pron && C.pron !== C.pronAuto ? '<button type="button" class="lnk" data-pron="">voltar ao sugerido</button>' : '<small class="muted">sugerido ' + (window.MutaPje && window.MutaPje.tarefa && window.MutaPje.tarefa() ? 'pela tarefa' : 'pelo destino do prontuário') + '</small>') + '</div>';
}
/* tipo de julgamento do processo (ficha), para escolher a minuta-matriz */
function tipoJulgamento() {
  var GB = window.MutaGabinete, v = GB && GB.V ? N(GB.V('triagem', 'Tipo de Julgamento')) : '', cl = N((window.MutaPje && window.MutaPje.classe && window.MutaPje.classe()) || '');
  if (/embargos/.test(v)) return 'ed';
  if (/agravo interno/.test(v)) return 'agint';
  if (/agravo de instrumento/.test(v) || /^ai$/.test(cl)) return 'ai';
  if (/remessa/.test(v) || /remnec/.test(cl)) return 'rem';
  return 'ap';
}
function classeMatriz(m) { var c = N(m.classe); return /^ed/.test(c) ? 'ed' : /^ai/.test(c) ? 'ai' : /remnec/.test(c) ? 'rem' : /agint/.test(c) ? 'agint' : 'ap'; }

/* ---------- editor ---------- */
function paragrafosEditor() {
  var E = ED.estado(), P = CX.partes(E.paragrafos || []);
  /* "Tudo": a minuta sem o cabeçalho do documento (tribunal, número, partes), quando o editor tem as partes da peça */
  if (C.parteEd === 'tudo' || !P.achou) {var L=(P.achou ? ['relatorio', 'voto', 'ementa', 'acordao'] : ['cabecalho']).reduce(function (a, k) { return a.concat(P[k].map(function (p) { return p.t; })); }, []);while(L.length&&window.MutaConformidadeMotor.cabecalhoPje(L[0]))L.shift();return L;}
  return (P[C.parteEd] || []).map(function (p) { return p.t; });
}
function editorHtml() {
  var E = ED.estado(), n = E.texto ? E.texto.split(/\s+/).length : 0, P = CX.partes(E.paragrafos || []);
  /* 0.38: sem o seletor "Pronunciamento" — o tipo vem do tipo de ato do Prontuário › Processo (ou da tarefa do PJe) */
  processo();
  return editorCaixa(E, n, P);
}
function editorCaixa(E, n, P) {
  var aviso = E.numero && chave() && E.numero.replace(/\D/g, '') !== chave() ? '<p class="status err">O editor lido está nos autos ' + esc(E.numero) + ', não no processo aberto no painel.</p>' : '';
  var hora = E.em ? new Date(E.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  var ps = (E.paragrafos || []).map(function (p) { return p.t; }).filter(Boolean);
  var aberto=C.edAberto;
  return '<section class="mn-ed card" data-aberto="' + (aberto ? '1' : '0') + '">' +
    '<div class="mn-ed-h"><button type="button" class="mn-tg" data-c="edtg" aria-expanded="' + aberto + '"><b>Texto em revisão</b><span class="muted">' + (E.lendo ? 'lendo…' : E.texto ? esc(E.fonte || 'editor') + (hora ? ' · ' + hora : '') : 'ainda não lido') + '</span></button>' +
    /* 0.47: numa linha só — título, parte (só com texto lido) e o botão; o erro em uma linha, com o resto na dica */
    '<span class="sp"></span>' + (document.body.classList.contains('hero-redesign-v53')?'<select class="hero-v53-pron" data-c="pron" aria-label="Pronunciamento"><option value="">Automático · '+esc(C.pronAuto||'pronunciamento')+'</option>'+PRONS.map(function(p){return '<option value="'+esc(p[0])+'"'+(C.pron===p[0]?' selected':'')+'>'+esc(p[1])+'</option>';}).join('')+'</select>':'') + (E.texto ? '<select class="mn-pt" data-c="parteEd" title="Parte do texto do editor a comparar" aria-label="Parte">' + PARTES.map(function (p) { var q = p[0] === 'tudo' ? 1 : (P[p[0]] || []).length; return '<option value="' + p[0] + '"' + (C.parteEd === p[0] ? ' selected' : '') + (q ? '' : ' disabled') + '>' + p[1] + '</option>'; }).join('') + '</select>' : '') +
    '<button type="button" class="btn ' + (E.texto ? 'line' : 'solid') + ' sm" data-c="ler"' + (E.lendo ? ' disabled' : '') + '>' + (E.texto && !E.colado ? 'Ler de novo' : 'Ler o editor') + '</button></div>' +
    (E.erro ? '<p class="status err mn-err" title="' + esc(E.erro) + '">' + esc(/Nenhum editor/i.test(E.erro) ? 'Nenhum editor aberto no PJe: abra a minuta na tarefa.' : E.erro) + '</p>' : '') + aviso +
    (C.edAberto ? '<div class="mn-tx tx-j">' + (ps.length ? (E.paragrafos || []).filter(function (p) { return p.t; }).map(function (p) {
      /* negrito e itálico do editor: o trecho marcado quando o leitor trouxe; senão, o parágrafo todo quando quase todo marcado */
      var h = p.h ? String(p.h).replace(/<(?!\/?(b|i|u)>|br>)[^>]*>/g, '') : esc(p.t);
      if (!p.h && p.neg > 0.8) h = '<b>' + h + '</b>'; if (!p.h && p.ita > 0.8) h = '<i>' + h + '</i>';
      var titulo=/^(relat[óo]rio|voto|e\s*m\s*e\s*n\s*t\s*a|ac[óo]rd[ãa]o)\.?$/i.test(String(p.t||'').trim());
      return '<p' + (titulo?' class="hero-editorial-heading"':p.cita ? ' class="cita"' : p.recuo > 20 ? ' class="rec"' : /center/.test(p.alinha || '') ? ' class="cen"' : '') + '>' + h + '</p>'; }).join('') : '<p class="muted">Abra a tarefa da minuta no PJe e clique em Ler o editor.</p>') + '</div>' +
      '<details class="cp-colar"' + (E.colado ? ' open' : '') + '><summary>Colar o texto em vez de ler</summary><textarea data-c="colarEd" placeholder="Cole aqui a minuta do editor do PJe">' + (E.colado ? esc(E.texto) : '') + '</textarea></details>' : '') +
    '</section>';
}

/* ---------- fontes ---------- */
function dados() {
  if (C.dados || C.dadosErro) return Promise.resolve(C.dados);
  return FT.base().then(function (d) { C.dados = d; return d; }, function (e) { C.dadosErro = 'Não foi possível baixar os modelos do gabinete: ' + e.message; return null; });
}
function lotes() {
  var k = chave();
  if (!k) return Promise.resolve([]);
  if (C.lotes && C.loteChave === k) return Promise.resolve(C.lotes);
  if (!window.MutaLote || !window.MutaLote.minutasDoProcesso) return Promise.resolve([]);
  if (window.MutaSessao.estado().estado !== 'on') { C.loteErro = 'Entre no Ex Officio (Prontuário › Ficha do gabinete) para ler os lotes.'; return Promise.resolve([]); }
  C.loteErro = '';
  return window.MutaLote.minutasDoProcesso(k).then(function (L) { C.lotes = L; C.loteChave = k; return L; }, function (e) { C.loteErro = e.message; C.lotes = []; C.loteChave = k; return []; });
}
/* fonte Triagem: proposta, modelo e precedentes citados no registro da triagem (ficha do processo) */
function triagem() {
  var k = chave();
  if (!k) return Promise.resolve([]);
  if (C.tri && C.triChave === k) return Promise.resolve(C.tri);
  if (!window.MutaTriagem) { C.triErro = 'Aba Triagem indisponível.'; C.tri = []; return Promise.resolve([]); }
  if (window.MutaSessao.estado().estado !== 'on') { C.triErro = 'Entre no Ex Officio para ler a triagem.'; C.tri = []; C.triChave = k; return Promise.resolve([]); }
  C.triErro = ''; C.tri = null;
  return window.MutaTriagem.garantir().then(function () {
    var D = window.MutaTriagem.dados(), L = [];
    if (D.proposta) L.push({ id: 'p', rotulo: 'Proposta da triagem', sub: 'ato a proferir e proposta pelos precedentes', secoes: [{ t: 'Proposta', ps: FT.porLinhas(D.proposta.replace(/\s*‖\s*/g, '\n').replace(/\s*\[VALIDAR: [^\]]+\]/g, '')) }] });
    if (D.modelo || D.grupo) L.push({ id: 'g', rotulo: 'Grupo e modelo da matriz', sub: 'resultado e modelo do grupo da triagem', secoes: [{ t: 'Grupo', ps: FT.porLinhas([D.grupo, D.modelo].filter(Boolean).join('\n')) }] });
    var E = window.MutaEmentario;
    if (!D.precedentes.length || !E || !E.porNumero) { C.tri = L; C.triChave = k; return L; }
    return Promise.all(D.precedentes.map(function (n) { return E.porNumero(n).catch(function () { return []; }); })).then(function (R) {
      R.forEach(function (lst, i) {
        if (!lst.length) L.push({ id: 'x:' + D.precedentes[i], rotulo: 'Precedente ' + D.precedentes[i], sub: 'citado na triagem; não está no Ementário', secoes: [] });
        lst.slice(0, 3).forEach(function (j) { L.push({ id: 'e:' + j.id, ement: j.id, rotulo: j.rotulo, sub: 'precedente citado na triagem · Ementário' }); });
      });
      C.tri = L; C.triChave = k; return L;
    });
  }).catch(function (e) { C.triErro = 'Não li a triagem: ' + e.message; C.tri = []; C.triChave = k; return []; });
}
/* semelhança de cada candidato com o editor (para sugerir e ordenar) */
function textoItem(it) { return (it.secoes || []).map(function (s) { return (s.ps || []).join(' '); }).join(' '); }
function ranquear(lista) {
  var k = window.MutaGabinete && window.MutaGabinete.casoPrec ? window.MutaGabinete.casoPrec() : null;
  var tx = k ? [k.assunto,k.subassuntos,k.questoes,k.sintese,k.especificidades].filter(Boolean).join(' ') : '';
  if (!tx) return lista.map(function (x) { return { x: x, s: 0 }; });
  var W = CX.palavras(tx);
  return lista.map(function (x) { if (!x._w) x._w = CX.palavras([x.nome,x.assunto,x.classe,x.tags,textoItem(x) || x.texto || ''].filter(Boolean).join(' ')); return { x: x, s: CX.semelhanca(x._w, W) }; }).sort(function (a, b) { return b.s - a.s; });
}
function filtra(lista, campos) {
  var q = String(C.q || '').trim(); if (!q) return lista;
  var t = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/);
  return lista.filter(function (x) { var h = campos.map(function (c) { return x[c] || ''; }).join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return t.every(function (w) { return h.indexOf(w) >= 0; }); });
}
function itemAtual() {
  var d = C.dados, s = C.sel[C.fonte];
  if (C.fonte === 'lote') return (C.lotes || []).filter(function (x) { return x.id === s; })[0] || (C.lotes || [])[0] || null;
  if (C.fonte === 'colar') return C.ref.trim() ? { rotulo: 'Texto colado', secoes: [{ t: 'Texto colado', ps: FT.porLinhas(C.ref) }] } : null;
  if (C.fonte === 'ement') { var e = C.ement[s]; return e && !e.erro ? e : null; }
  if (C.fonte === 'tri') { var L = (C.tri || []), x = L.filter(function (y) { return y.id === s; })[0] || L[0]; if (x && x.ement) { var j = C.ement[x.ement]; return j && !j.erro && j.secoes && j.secoes.length ? j : null; } return x || null; }
  if (!d) return null;
  if (C.fonte === 'modelo') return d.modelos.filter(function (x) { return x.id === s; })[0] || null;
  if (C.fonte === 'matriz') return matrizDoProcesso();
  if (C.fonte === 'm2886') {
    if (/^g:/.test(s || '')) { var g = d.m2886.grupos.filter(function (x) { return 'g:' + x.id === s; })[0]; return g ? { rotulo: 'Matriz 28,86% · grupo ' + g.id + ' · ' + g.nome, secoes: g.secoes } : null; }
    if (/^k:/.test(s || '')) { var k = d.kit2886.filter(function (x) { return 'k:' + x.codigo === s; })[0]; return k ? { rotulo: 'Acórdão-modelo ' + k.codigo + ' · ' + k.ref, secoes: FT.secoesDeTexto(k.texto) } : null; }
  }
  return null;
}
function itens(lista, rot, sub, val, atual) {
  return '<div class="cx-lista">' + lista.map(function (z) {
    var x = z.x || z, v = val(x);
    return '<button type="button" class="cx-it' + (v === atual ? ' sel' : '') + '" data-s="' + esc(v) + '"><b>' + esc(rot(x)) + '</b><small>' + esc(sub(x)) + (z.s ? ' · ' + Math.round(100 * z.s) + '% de similaridade textual com o caso' : '') + '</small></button>';
  }).join('') + '</div>';
}
function seletor() {
  var d = C.dados, s = C.sel[C.fonte], h = '';
  var busca = '<div class="hero-rep-query cx-query-row"><input type="search" class="cx-q" data-c="q" aria-label="Filtrar referências disponíveis" placeholder="Filtrar nome, assunto, classe…" value="' + esc(C.q) + '"><button type="button" data-c="buscar-ref" class="btn line sm" title="Buscar" aria-label="Buscar">⌕</button><button type="button" data-c="limpar-ref" class="btn line sm" title="Limpar busca" aria-label="Limpar busca">×</button></div>';
  if (C.fonte === 'lote') {
    if (!chave()) return '<p class="muted">Abra os autos no PJe (ou um prontuário com número) para ver a minuta do lote.</p>';
    if (C.lotes == null) return '<p class="muted">Procurando o processo nos lotes…</p>';
    if (C.loteErro) return '<p class="status err">' + esc(C.loteErro) + '</p>';
    if (!C.lotes.length) return '<p class="muted">' + esc(Muta.formatarCnj(chave())) + ' não está em nenhum lote visível à equipe.</p>';
    return itens(C.lotes, function (x) { return x.rotulo; }, function (x) { return x.erro || (x.atualizado ? 'minuta de ' + x.atualizado.slice(0, 10).split('-').reverse().join('/') : 'minuta do lote'); }, function (x) { return x.id; }, s || C.lotes[0].id);
  }
  if (C.fonte === 'tri') {
    if (!chave()) return '<p class="muted">Abra os autos no PJe para comparar com a triagem do processo.</p>';
    if (C.tri == null) return '<p class="muted">Lendo a triagem do processo…</p>';
    if (C.triErro) return '<p class="status err">' + esc(C.triErro) + '</p>';
    if (!C.tri.length) return '<div class="empty">Sem proposta, modelo ou precedente registrados na triagem deste processo.</div>';
    var s0 = s || C.tri[0].id;
    return ''+
      itens(C.tri, function (x) { return x.rotulo; }, function (x) { return x.sub || ''; }, function (x) { return x.id; }, s0) +
      (s0 && /^e:/.test(s0) && C.ement[s0.slice(2)] && C.ement[s0.slice(2)].erro ? '<p class="status err">' + esc(C.ement[s0.slice(2)].erro) + '</p>' : '');
  }
  if (C.fonte === 'colar') return '<textarea class="cx-ref" data-c="ref" placeholder="Cole aqui o texto de referência (outra minuta, voto-paradigma, decisão de origem…)">' + esc(C.ref) + '</textarea>';
  if (C.fonte === 'ement') {
    var vs = br.getLinks ? br.getLinks() : [];
    h = sugPrec(s);
    var ids = vs.map(function (v) { return { x: { id: v.id, n: v.n, cl: v.cl, d: v.d } }; });
    Object.keys(C.ement).forEach(function (id) { if (!vs.some(function (v) { return v.id === id; }) && C.ement[id].rotulo) ids.unshift({ x: { id: id, n: C.ement[id].rotulo, cl: 'aberto pelo Ementário', d: '' } }); });
    var encontrados=ids.filter(function(z){return filtra([z.x],['n','cl','d','id']).length;});return busca + h + (encontrados.length ? itens(encontrados, function (x) { return [x.cl, x.n].filter(Boolean).join(' '); }, function (x) { return x.d || ''; }, function (x) { return x.id; }, s) : '<div class="empty">Nenhum precedente vinculado. Abra o Ementário, pesquise e use Comparar com o editor.</div>') +
      (s && C.ement[s] && C.ement[s].erro ? '<p class="status err">' + esc(C.ement[s].erro) + '</p>' : '');
  }
  if (C.dadosErro) return '<p class="status err">' + esc(C.dadosErro) + '</p>';
  if (!d) return '<p class="muted">Baixando os modelos do gabinete…</p>';
  if (C.fonte === 'modelo') {
    var L = ranquear(filtra(d.modelos, ['nome', 'assunto', 'classe', 'tags', 'pron'])).slice(0, C.q ? 40 : 12);
    return busca + '<p class="muted cx-n">' + (C.q ? 'com “' + esc(C.q) + '”' : 'mais relacionados ao caso') + ' · ' + d.modelos.length + ' no banco</p>' +
      itens(L, function (x) { return x.nome; }, function (x) { return [x.pron, x.classe, x.assunto].filter(Boolean).join(' · '); }, function (x) { return x.id; }, s);
  }
  if (C.fonte === 'matriz') {
    /* 0.42: sem lista para escolher; vale a minuta-matriz do pronunciamento e do tipo de julgamento do processo */
    var mx = matrizDoProcesso(), res = resEditor();
    return '<p class="muted cx-n">' + (mx ? 'Minuta-matriz do processo: <b>' + esc(mx.nome) + '</b>' + ([mx.classe, mx.resultado].filter(Boolean).length ? ' · ' + esc([mx.classe, mx.resultado].filter(Boolean).join(' · ')) : '') :
      'Sem minuta-matriz para este pronunciamento e tipo de julgamento: o editor é conferido pela estrutura do gabinete.') +
      ' <small>(pelo pronunciamento e pelo tipo de julgamento do Prontuário' + (res ? '; resultado do editor: ' + esc(window.MutaConformidadeMotor.RES_TXT[res]) : '') + ')</small></p>';
  }
  if (C.fonte === 'm2886') {
    var G = d.m2886.grupos.map(function (g) { return { id: 'g:' + g.id, nome: 'Grupo ' + g.id + ' · ' + g.nome, sub: 'minuta-base da matriz modular · ' + g.resJulg, secoes: g.secoes }; });
    var K = d.kit2886.map(function (k) { return { id: 'k:' + k.codigo, nome: 'Acórdão-modelo ' + k.codigo, sub: k.ref, texto: k.texto }; });
    return ''+
      '<p class="kicker">Grupos da matriz</p>' + itens(ranquear(G), function (x) { return x.nome; }, function (x) { return x.sub; }, function (x) { return x.id; }, s) +
      '<p class="kicker">Acórdãos-modelo</p>' + itens(ranquear(K), function (x) { return x.nome; }, function (x) { return x.sub; }, function (x) { return x.id; }, s);
  }
  return '';
}
function resEditor() { return window.MutaConformidadeMotor ? window.MutaConformidadeMotor.resultadoDe(paragrafosEditor().filter(function (t) { return /^Ante o exposto,/.test(t); }).join(' ')) : ''; }
/* minutas-matriz: do pronunciamento escolhido e do tipo de julgamento do processo primeiro; depois o resultado do editor e a semelhança */
function matrizesOrdenadas() {
  var d = C.dados; if (!d) return [];
  var p = processo(), tj = tipoJulgamento(), res = resEditor();
  return ranquear(filtra(d.matrizes, ['nome', 'classe', 'resultado'])).map(function (z) {
    z.k = (z.x.pron === p ? 4 : 0) + (classeMatriz(z.x) === tj ? 2 : 0) + (res && casa(z.x, res) ? 1 : 0); return z;
  }).sort(function (a, b) { return (b.k - a.k) || (b.s - a.s); });
}
/* a minuta-matriz do processo: a mais bem posta, desde que seja do mesmo pronunciamento e do mesmo tipo de julgamento */
function matrizDoProcesso() { var M = matrizesOrdenadas(), z = M[0]; return z && z.k >= 6 ? z.x : null; }
function casa(m, res) {
  var t = String(m.resultado || m.nome || '').toLowerCase();
  var map = { provido: /provimento$|\bprovimento\b(?!.*parcial)/, parcial: /parcial/, desprovido: /desprovimento/, naoconhecido: /n[ãa]o\s*conhec|naoconhec/, prejudicado: /prejudic/, rejeitados: /rejei/, acolhidos: /acolhim/ };
  return map[res] && map[res].test(t) ? 1 : 0;
}

/* ---------- comparação ---------- */
function blocosFonte(it) {
  if (!it) return [];
  var secs = it.secoes || [];
  if (C.parteFonte !== 'inteira') secs = secs.filter(function (s) { return s.t === C.parteFonte; });
  return FT.blocos(secs.filter(function(s){return !/^(cabeçalho(?: institucional| processual)?|cabecalho|autuação|autuacao)$/i.test(s.t||'');}).map(function(s){var ps=(s.ps||[]).slice();if(/^(texto|inteira|documento)$/i.test(s.t||'')){while(ps.length&&window.MutaConformidadeMotor.cabecalhoPje(ps[0]))ps.shift();}return Object.assign({},s,{ps:ps});}));
}
function partesFonte(it) { return (it && it.secoes || []).map(function (s) { return s.t; }).filter(function (t, i, a) { return a.indexOf(t) === i; }); }
function resultadoHtml() {
  var E = ED.estado();
  if (!E.texto) return '';
  if (C.fonte === 'par') return paragrafosPadrao();
  if (C.fonte === 'matriz' && !matrizDoProcesso()) return estruturaPadrao();
  var it = itemAtual();
  if (!it) return '<p class="none">Escolha a fonte da comparação.</p>';
  if (it.erro) return '<p class="status err">' + esc(it.erro) + '</p>';
  var est = C.fonte === 'matriz' ? estruturaHtml(it) : '';
  var r = CX.comparar(blocosFonte(it), paragrafosEditor(), { ws: C.ws, sd: C.sd });
  if (r.erro) return '<p class="status err">' + esc(r.erro) + '</p>';
  var pf = partesFonte(it);
  var cab = '<div class="cx-res-h"><b>' + esc(it.rotulo || it.nome || '') + '</b>' +
    (pf.length > 1 ? '<label class="cx-sel">Parte da fonte <select data-c="parteFonte"><option value="inteira">Inteira</option>' + pf.map(function (t) { return '<option' + (C.parteFonte === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
  var st = (r.npar ? r.npar + ' parágrafo' + (r.npar > 1 ? 's' : '') + ' com diferença' : 'Sem diferenças') + ' · ' + r.pct + '% igual' + (r.vagas ? ' · ' + r.vagas + ' vaga(s) do modelo preenchida(s)' : '') +
    (r.faltam.length ? ' · ' + r.faltam.length + ' parágrafo(s) da fonte ausentes no editor' : '') + (r.sobram.length ? ' · ' + r.sobram.length + ' só no editor' : '');
  var vis = '<div class="cx-vis"><span class="seg"><button type="button" data-c="v:recortes" aria-selected="' + (C.vista !== 'folha' && C.vista !== 'lado') + '">Recortes</button><button type="button" data-c="v:folha" aria-selected="' + (C.vista === 'folha') + '">Folha</button><button type="button" data-c="v:lado" aria-selected="' + (C.vista === 'lado') + '">Lado a lado</button></span>' +
    '<button type="button" class="btn line sm" data-c="janela" title="Abre a fonte e o editor lado a lado, numa janela grande">Lado a lado em janela</button></div>';
  ULT = { it: it, rotulo: it.rotulo || it.nome || '' };
  var corpo = C.vista === 'folha' ? folhaHtml(alinhar(it)) : C.vista==='lado'?'<div class="cx-out hero-cortex-side" lang="pt-BR">'+ladoALadoHtml(alinhar(it),ULT.rotulo,true)+'</div>':'<div class="cx-out">' + r.html + '</div>';
  if (est) return cab + est + vis + '<p class="status" role="status">' + st + '</p>' + corpo;
  return cab + vis + '<p class="status" role="status">' + st + '</p>' + corpo;
}
/* ---------- 0.29 · alinhamento parágrafo a parágrafo, folha no visual do editor e janela lado a lado ---------- */
var ULT = null;
function alinhar(it) {
  var A = [], tit = {};
  blocosFonte(it).forEach(function (b) { if (b.h) tit[A.length] = (tit[A.length] || []).concat(b.h); else if (b.p && String(b.p).trim()) A.push(String(b.p).trim()); });
  var B = paragrafosEditor().map(function (x) { return String(x).trim(); }).filter(Boolean);
  var ops = CX.lcs(A, B, function (x, y) { return CX.nrm(x, C.ws) === CX.nrm(y, C.ws); }), rows = [], dl = [], ad = [], pa = 0;
  function flush() {
    if (!dl.length && !ad.length) return;
    var P = CX.pareia(dl, ad, 0.3);
    P.forEach(function (q) { rows.push(q.i != null && q.j != null ? { t: CX.ehVaga(dl[q.i]) ? 'vaga' : 'mod', a: dl[q.i], b: ad[q.j] } : q.i != null ? { t: CX.ehVaga(dl[q.i]) ? 'vaga' : 'del', a: dl[q.i] } : { t: 'ins', b: ad[q.j] }); });
    dl = []; ad = [];
  }
  ops.forEach(function (o) {
    if (o[0] === '=') { flush(); (tit[pa] || []).forEach(function (h) { rows.push({ t: 'tit', a: h }); }); pa++; rows.push({ t: 'eq', a: o[1], b: o[1] }); }
    else if (o[0] === '-') { (tit[pa] || []).forEach(function (h) { flush(); rows.push({ t: 'tit', a: h }); }); pa++; dl.push(o[1]); }
    else ad.push(o[1]);
  });
  flush();
  return rows;
}
function soLado(h, lado) { return lado === 'a' ? h.replace(/<ins>[\s\S]*?<\/ins>/g, '') : h.replace(/<del>[\s\S]*?<\/del>/g, ''); }
function ladoALadoHtml(rows, titulo, compacto) {
  if(compacto&&C.sd){var compact=[],eq=0;function flushEq(){if(eq)compact.push({t:'iguais',n:eq});eq=0;}rows.forEach(function(x){if(x.t==='eq')eq++;else{flushEq();compact.push(x);}});flushEq();rows=compact;}
  return '<div class="lal-h"><b>' + esc(titulo || 'Fonte') + '</b><b>Editor do PJe</b></div><div class="lal">' + rows.map(function (x) {
    if(x.t==='iguais')return '<div class="lal-eq">'+x.n+' parágrafo'+(x.n===1?' igual':'s iguais')+'</div>';
    if (x.t === 'tit') return '<div class="lal-t">' + esc(x.a) + '</div>';
    if (x.t === 'eq') return '<div class="lal-r eq"><p>' + esc(x.a) + '</p><p>' + esc(x.b) + '</p></div>';
    if (x.t === 'mod') { var d = CX.difPal(x.a, x.b, C.ws).h; return '<div class="lal-r mod"><p>' + soLado(d, 'a') + '</p><p>' + soLado(d, 'b') + '</p></div>'; }
    if (x.t === 'vaga') return '<div class="lal-r vaga"><p class="cx-ph">' + esc(x.a) + '</p><p>' + (x.b ? '<mark class="cx-vg">' + esc(x.b) + '</mark>' : '<span class="muted">vaga não preenchida</span>') + '</p></div>';
    if (x.t === 'del') return '<div class="lal-r del"><p><del>' + esc(x.a) + '</del></p><p class="vz">falta no editor</p></div>';
    return '<div class="lal-r ins"><p class="vz">não está na fonte</p><p><ins>' + esc(x.b) + '</ins></p></div>';
  }).join('') + '</div>';
}
/* folha: o texto do editor inteiro, com a formatação lida do PJe (negrito, itálico, recuo, alinhamento); à margem, o que mudou */
function folhaHtml(rows) {
  var E = ED.estado(), fila = (E.paragrafos || []).slice(), pega = function (t) { for (var i = 0; i < fila.length; i++) if (String(fila[i].t || '').trim() === t) return fila.splice(i, 1)[0]; return null; };
  var fmt = function (p, txt) {
    var st = (p && p.alinha ? 'text-align:' + p.alinha + ';' : '') + (p && (p.cita || p.recuo > 40) ? 'margin-left:4cm;font-size:.92em;' : '');
    var h = p && p.html ? p.html : esc(txt); if (p && !p.html && p.neg) h = '<b>' + h + '</b>'; if (p && !p.html && p.ita) h = '<i>' + h + '</i>';
    return { st: st, h: h };
  };
  var tituloPeca = /^(relat[óo]rio|voto|e\s*m\s*e\s*n\s*t\s*a|ac[óo]rd[ãa]o)\.?$/i;
  var corpo = (rows || (E.paragrafos || []).map(function (p) { return { t: 'eq', b: String(p.t || '').trim() }; }).filter(function (x) { return x.b; })).map(function (x) {
    if (x.t === 'tit') return '';
    if (x.t === 'del') return '<div class="fl-m del" title="Está na fonte e falta no editor"><del>' + esc(x.a) + '</del></div>';
    var p = pega(String(x.b).trim()), f = fmt(p, x.b);
    if (tituloPeca.test(String(x.b).trim())) return '<p class="fl-tit">' + esc(x.b) + '</p>';
    if (x.t === 'eq') return '<p style="' + f.st + '">' + f.h + '</p>';
    if (x.t === 'ins') return '<p class="fl-m ins" style="' + f.st + '" title="Só no editor (não está na fonte)">' + f.h + '</p>';
    if (x.t === 'vaga') return '<p class="fl-m vg" style="' + f.st + '" title="Preenche vaga do modelo">' + f.h + '</p>';
    return '<p class="fl-m mod" style="' + f.st + '" title="Diferente da fonte: riscado é o texto da fonte; verde, o do editor">' + CX.difPal(x.a, x.b, C.ws).h + '</p>';
  }).join('');
  return '<div class="folha">' + corpo + '</div>';
}
/* estrutura do gabinete (sem matriz escolhida): o que a peça deve ter, conferido no texto do editor, e os avisos de estrutura do motor */
var EST_ACORDAO = [['Relatório', /^relat[óo]rio\.?$/i], ['"É o relatório."', /^É o relatório\.$/], ['Voto', /^voto\.?$/i], ['"Senhores Desembargadores,"', /^Senhores Desembargadores,/], ['"Ante o exposto," no dispositivo', /^Ante o exposto,/],
  ['"É como voto."', /^É como voto\.$/], ['Ementa', /^e\s*m\s*e\s*n\s*t\s*a\.?$/i], ['Cabeçalho da ementa em caixa alta (DIREITO …)', /^DIREITO [A-ZÁÉÍÓÚÂÊÔÃÕÇ ,]+\./], ['I. Caso em exame', /^I\.\s*Caso em exame$/i], ['II. Questão em discussão', /^II\.\s*Quest[ãa]o em discuss[ãa]o$/i],
  ['III. Razões de decidir', /^III\.\s*Raz[õo]es de decidir$/i], ['IV. Dispositivo', /^IV\.\s*Dispositivo( e tese)?$/i], ['"Dispositivos relevantes citados:"', /^Dispositivos relevantes citados:/], ['"Jurisprudência relevante citada:"', /^Jurisprud[êe]ncia relevante citada:/],
  ['Acórdão: "Vistos e relatados estes autos…"', /^Vistos e relatados estes autos/]];
var EST_MONO = [['"Vistos."', /^Vistos\.$/], ['"Trata-se de …"', /^Trata-se de /], ['"DECIDO."', /^DECIDO\.$/], ['"Ante o exposto," no dispositivo', /^Ante o exposto,/], ['"Publique-se. Intime-se."', /Publique-se\.\s*Intime-se\./]];
function estruturaPadrao() {
  var E = ED.estado(), ps = (E.paragrafos || []).map(function (p) { return String(p.t || '').trim(); }).filter(Boolean);
  var temAc = ps.some(function (t) { return /^(relat[óo]rio|voto|e\s*m\s*e\s*n\s*t\s*a)\.?$/i.test(t); }), temMono = ps.some(function (t) { return /^(DECIDO|Vistos)\.$/.test(t); });
  var mono = temAc ? false : temMono ? true : /monocr|interlocut/i.test(processo());
  var L = mono ? EST_MONO : EST_ACORDAO, ok = 0;
  var lis = L.map(function (x) { var tem = ps.some(function (t) { return x[1].test(t); }); if (tem) ok++; return '<li class="' + (tem ? 'ok' : 'no') + '"><i>' + (tem ? 'ok' : 'falta') + '</i><span>' + esc(x[0]) + '</span></li>'; }).join('');
  var avisos = [];
  try { var R = window.MutaConformidadeMotor.analisar(E.paragrafos || [], {}); avisos = (R.itens || []).filter(function (x) { return /Estrutura|Ementa|Resultado/.test(x.grupo); }).slice(0, 30); } catch (e) {}
  ULT = { it: null, rotulo: 'Estrutura do gabinete' };
  return '<div class="cx-res-h"><b>Estrutura do gabinete · ' + (mono ? 'decisão monocrática' : 'acórdão') + '</b></div><p class="status">' + ok + '/' + L.length + ' elementos obrigatórios presentes · ' + avisos.length + ' aviso(s) de estrutura, ementa e resultado</p>' +
    '<div class="mn-est"><ul class="mn-ck">' + lis + '</ul></div>' +
    (avisos.length ? '<ul class="mn-av">' + avisos.map(function (x) { return '<li data-sev="' + x.sev + '"><b>' + esc(x.grupo) + '</b> ' + esc(x.msg) + (x.sug ? ' <small>Sugestão: ' + esc(x.sug) + '</small>' : '') + '</li>'; }).join('') + '</ul>' : '') +
    '<div class="cx-vis"><span class="seg"><button type="button" data-c="v:recortes" aria-selected="' + (C.vista !== 'folha') + '">Lista</button><button type="button" data-c="v:folha" aria-selected="' + (C.vista === 'folha') + '">Folha</button></span><button type="button" class="btn line sm" data-c="janela-folha" title="Abre a folha do editor numa janela grande">Folha em janela</button></div>' +
    (C.vista === 'folha' ? folhaHtml(null) : '');
}
/* 0.45 · na Conformidade: a estrutura conferida contra a minuta-matriz do processo (ou, sem ela, contra a estrutura do gabinete) */
function estruturaConformidade(aoBaixar) {
  var E = ED.estado(); if (!E.texto) return '';
  if (!C.dados && !C.dadosErro) { dados().then(function () { if (aoBaixar) aoBaixar(); }); return '<section class="card cf-mx"><p class="muted">Baixando a minuta-matriz do processo…</p></section>'; }
  processo();
  var parte = C.parteEd; C.parteEd = 'tudo';
  try {
    var ps = (E.paragrafos || []).map(function (p) { return String(p.t || '').trim(); }).filter(Boolean);
    var temAc = ps.some(function (t) { return /^(relat[óo]rio|voto|e\s*m\s*e\s*n\s*t\s*a)\.?$/i.test(t); }), temMono = ps.some(function (t) { return /^(DECIDO|Vistos)\.$/.test(t); });
    var mono = temAc ? false : temMono ? true : /monocr|interlocut/i.test(processo()), L = mono ? EST_MONO : EST_ACORDAO, ok = 0;
    var lis = L.map(function (x) { var tem = ps.some(function (t) { return x[1].test(t); }); if (tem) ok++; return '<li class="' + (tem ? 'ok' : 'no') + '"><i>' + (tem ? 'ok' : 'falta') + '</i><span>' + esc(x[0]) + '</span></li>'; }).join('');
    var mx = C.dados ? matrizDoProcesso() : null;
    return '<details class="card cf-mx"' + (ok < L.length ? ' open' : '') + '><summary><b>Estrutura × minuta-matriz</b><small>' + ok + '/' + L.length + ' elementos obrigatórios' + (mx ? ' · ' + esc(mx.nome) : ' · sem minuta-matriz: estrutura do gabinete') + '</small></summary>' +
      '<p class="muted cx-n">' + (mx ? 'Minuta-matriz do processo: <b>' + esc(mx.nome) + '</b> (pelo pronunciamento e pelo tipo de julgamento do Prontuário).' : 'Sem minuta-matriz para este pronunciamento e tipo de julgamento.') + '</p>' +
      '<div class="mn-est"><ul class="mn-ck">' + lis + '</ul></div>' + (mx ? estruturaHtml(mx) : '') + '</details>';
  } finally { C.parteEd = parte; }
}
/* estrutura: cada bloco da matriz (por seção) e se o editor tem um parágrafo correspondente */
function estruturaHtml(it) {
  var PE = paragrafosEditor(); if (!PE.length) return '';
  var W = PE.map(function (t) { return CX.palavras(t); }), tot = 0, ok = 0;
  var secs = (it.secoes || []).map(function (s) {
    var linhas = (s.ps || []).filter(function (p) { return String(p || '').trim(); }).map(function (p) {
      var vaga = /^\s*(\{\{[^}]*\}\}\s*)+$/.test(p) || /^\s*\[[^\]]*\]\s*$/.test(p);
      if (vaga) return '<li class="vg"><i>vaga</i><span>' + esc(p.replace(/[{}]/g, '').slice(0, 140)) + '</span></li>';
      var w = CX.palavras(p), b = 0; W.forEach(function (x) { var v = CX.semelhanca(w, x); if (v > b) b = v; });
      tot++; var cls = b >= 0.45 ? 'ok' : b >= 0.25 ? 'pa' : 'no'; if (cls === 'ok') ok++;
      return '<li class="' + cls + '"><i>' + (cls === 'ok' ? '✓' : cls === 'pa' ? '≈' : '✗') + '</i><span>' + esc(p.replace(/\{\{([^}]*)\}\}/g, '[$1]').slice(0, 160)) + '</span></li>';
    }).join('');
    return linhas ? '<div class="mn-es"><p class="kicker">' + esc(s.t) + '</p><ul>' + linhas + '</ul></div>' : '';
  }).join('');
  return '<p class="status" title="✓ presente · ≈ parecido · ✗ ausente; as vagas são o texto do caso">Estrutura: ' + ok + '/' + tot + ' blocos</p><div class="mn-est">' + secs + '</div>';
}
/* parágrafos-padrão presentes no editor: para cada parágrafo do editor, o padrão mais parecido (a partir de 45%) */
function paragrafosPadrao() {
  var d = C.dados;
  if (C.dadosErro) return '<p class="status err">' + esc(C.dadosErro) + '</p>';
  if (!d) return '<p class="muted">Baixando os parágrafos-padrão…</p>';
  var PE = paragrafosEditor(), out = [], usados = {};
  d.paragrafos.forEach(function (p) { if (!p._w) p._w = CX.palavras(p.texto); });
  PE.forEach(function (t, i) {
    if (t.split(/\s+/).length < 6) return;
    var W = CX.palavras(t), best = null, bs = 0;
    d.paragrafos.forEach(function (p) { var s = CX.semelhanca(p._w, W); if (s > bs) { bs = s; best = p; } });
    if (best && bs >= 0.45) { out.push({ i: i, t: t, p: best, s: bs }); usados[best.id] = 1; }
  });
  if (!out.length) return '<p class="none">Nenhum parágrafo do editor corresponde a parágrafo-padrão do gabinete (a partir de 45% de palavras em comum).</p>';
  return '<p class="status" title="Riscado: texto do padrão que o editor não traz; verde: o que o editor acrescenta ou troca">' + out.length + ' parágrafo(s) seguem o padrão</p>' +
    out.map(function (o) {
      var dif = CX.difPal(o.p.texto, o.t, C.ws);
      return '<div class="cx-pp"><p class="kicker">' + esc(o.p.cat) + ' · ' + esc(o.p.titulo) + ' · ' + Math.round(100 * o.s) + '%</p><p>' + dif.h + '</p></div>';
    }).join('');
}

/* ---------- desenho ---------- */
function sincronizarFusao(){
  var work=caixa.querySelector('.hero-review-workspace'),go=caixa.querySelector('[data-c="comparar"]'),out=caixa.querySelector('.hero-review-fused-content');
  if(!work||!go||!out)return;
  var ok=!!(ED.estado().texto&&itemAtual()),on=!!(C.fusao&&ok);
  if(!ok)C.fusao=false;
  var texts=work.querySelector('.hero-review-documents'),compare=work.querySelector('.hero-review-comparison'),divider=work.querySelector('.hero-review-divider'),ref=work.querySelector('.hero-v53-ref');
  work.classList.remove('is-fused');work.classList.toggle('is-comparing',on);
  if(on){compare.insertBefore(divider,out);}else{texts.insertBefore(divider,ref);}
  texts.hidden=on;compare.hidden=!on;out.hidden=!on;
  if(ref){ref.classList.toggle('is-minimized',!C.refAberto);var t=ref.querySelector('[data-c="reftg"]');if(t)t.setAttribute('aria-expanded',String(C.refAberto));}
  var title=work.querySelector('.hero-comparison-kicker');if(title)title.textContent=on?'Folha comparativa':'Comparação de textos';
  work.querySelectorAll('[data-review-view]').forEach(function(b){var c=b.dataset.reviewView==='compare';b.disabled=c&&!ok;b.setAttribute('aria-selected',String(c===on));});
  go.textContent=on?'Voltar aos textos':'Comparar textos';go.setAttribute('aria-pressed',String(on));go.disabled=!ok;
}
function atualizarResultado(){
  var out=caixa.querySelector('.cx-res');if(!out)return;
  var oldSheet=out.querySelector('.folha,.cx-out'),sy=oldSheet?oldSheet.scrollTop:0;out.innerHTML=resultadoHtml();var newSheet=out.querySelector('.folha,.cx-out');if(newSheet)newSheet.scrollTop=sy;var bar=caixa.querySelector('.hero-v53-review-actions'),side=out.querySelector('[data-c="janela"]');if(bar){var old=bar.querySelector('[data-c="janela"]');if(old)old.remove();if(side)bar.append(side);}
  sincronizarFusao();
}
function render() {
  if (!caixa || !aberta()) return;
  var y = $('panel-min').scrollTop, scrolls=Array.from(caixa.querySelectorAll('.mn-tx,.hero-v53-ref-text')).map(function(e){return e.scrollTop;}), oldSheet=caixa.querySelector('.hero-review-fused-content .folha,.hero-review-fused-content .cx-out'),sheetScroll=oldSheet?oldSheet.scrollTop:0, foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.c : null;
  caixa.innerHTML = editorHtml() +
    '<div class="seg cx-fontes" role="tablist" aria-label="Comparar com">' + fontes().map(function (f) { return '<button type="button" role="tab" data-f="' + f[0] + '" aria-selected="' + (C.fonte === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
    '<div class="cx-pick">' + seletor() + '</div>' +
    /* 0.47: opções e legenda numa linha só, e só com o texto do editor lido */
    (ED.estado().texto ? '<div class="cx-op1"><label title="Ignorar diferenças de espaços, aspas e travessões"><input type="checkbox" data-c="ws"' + (C.ws ? ' checked' : '') + '> sem espaços/aspas</label><label><input type="checkbox" data-c="sd"' + (C.sd ? ' checked' : '') + '> só diferenças</label>' +
      '<span class="cx-lg1" title="riscado: está na fonte e falta no editor · verde: só no editor · amarelo: preenche vaga do modelo"><del>fonte</del><ins>editor</ins><mark class="cx-vg">vaga</mark></span></div>' : '') +
    '<div class="cx-res">' + resultadoHtml() + '</div>';
  if(document.body.classList.contains('hero-redesign-v53')){
    var fontesEl=caixa.querySelector('.cx-fontes'),pick=caixa.querySelector('.cx-pick'),op=caixa.querySelector('.cx-op1'),res=caixa.querySelector('.cx-res'),ed=caixa.querySelector('.mn-ed');
    if(ed&&fontesEl&&pick&&res){
      var it=itemAtual(),ref=document.createElement('section');ref.className='card hero-v53-ref';
      var head=document.createElement('header');head.className='hero-review-ref-head';var h=document.createElement('h4');h.className='hero-v53-page-title';var tg=document.createElement('button');tg.type='button';tg.className='hero-review-ref-toggle';tg.dataset.c='reftg';tg.textContent='Texto de referência';tg.setAttribute('aria-expanded',String(C.refAberto));h.append(tg);var meta=document.createElement('small');meta.className='muted';meta.textContent=it?String(it.rotulo||it.titulo||it.title||it.nome||'Referência selecionada'):'Nenhuma referência selecionada';head.append(h,meta);ref.append(head);
      if(C.fonte==='colar'){var ta=pick.querySelector('textarea');if(ta)ref.append(ta);}
      else{var tx=document.createElement('div');tx.className='hero-v53-ref-text tx-j';tx.setAttribute('lang','pt-BR');var bs=it?blocosFonte(it):[];bs.forEach(function(b){var p=document.createElement(b.h?'h4':'p');p.textContent=String(b.h||b.p||'');tx.append(p);});if(!bs.length)tx.textContent='Selecione um modelo ou precedente.';ref.append(tx);}
      var busca=document.createElement('details');busca.className='hero-v53-ref-search';busca.open=!!C.buscaRefAberta;var sm=document.createElement('summary');sm.textContent='Buscar referência';var searchPanel=document.createElement('div');searchPanel.className='hero-rep-search hero-ref-search-panel';var sh=document.createElement('div');sh.className='hero-rep-search-head';var sk=document.createElement('span');sk.className='hero-rep-search-kicker';sk.textContent='Pesquisa e visualização';var label=document.createElement('small');label.textContent=(fontes().find(function(f){return f[0]===C.fonte;})||[])[1]||'Referências';sh.append(sk,label);searchPanel.append(sh,fontesEl,pick);busca.append(sm,searchPanel);busca.addEventListener('toggle',function(){if(busca.isConnected)C.buscaRefAberta=busca.open;});ref.append(busca);
      var bar=document.createElement('div');bar.className='hero-v53-review-actions';var go=document.createElement('button');go.type='button';go.className='btn solid sm';go.dataset.c='comparar';go.textContent='Comparar textos';go.disabled=!ED.estado().texto||!it;bar.append(go);
      var side=res.querySelector('[data-c="janela"]');if(side)bar.append(side);bar.append(controleFonte());if(op)bar.append(op);
      var eh=ed.querySelector('.mn-ed-h'),part=eh&&eh.querySelector('.mn-pt'),read=eh&&eh.querySelector('[data-c="ler"]');
      if(read){read.title=read.textContent;read.setAttribute('aria-label',read.textContent);read.textContent='Ler';}
      if(part){var sub=document.createElement('div');sub.className='hero-review-part';var lab=document.createElement('span');lab.textContent='Parte em revisão';sub.append(lab,part);eh.after(sub);}
      var work=document.createElement('section');work.className='hero-review-workspace hero-review-editorial hero-cortex-editorial';var grid=document.createElement('div');grid.className='hero-review-documents';ed.classList.add('hero-review-document','hero-cortex-panel');ref.classList.add('hero-review-document','hero-cortex-panel');var edText=ed.querySelector('.mn-tx');if(edText)edText.setAttribute('lang','pt-BR');ed.before(work);
      var divider=document.createElement('div');divider.className='hero-review-divider';var comparisonTitle=document.createElement('span');comparisonTitle.className='hero-comparison-kicker';comparisonTitle.textContent='Comparação de textos';
      var mark=document.createElement('span');mark.className='hero-review-cross';mark.setAttribute('aria-label','Comparação entre os textos');mark.textContent='×';
      divider.append(comparisonTitle,mark,bar);
      var middle=document.createElement('section');middle.className='hero-review-comparison hero-cortex-panel';middle.setAttribute('aria-label','Comparação de textos');
      var result=document.createElement('div');result.className='hero-review-fused-content';result.setAttribute('aria-label','Folha comparativa');result.append(res);
      grid.id='hero-review-texts';grid.setAttribute('role','tabpanel');grid.setAttribute('aria-labelledby','hero-review-tab-texts');middle.id='hero-review-compare';middle.setAttribute('role','tabpanel');middle.setAttribute('aria-labelledby','hero-review-tab-compare');
      var tabs=document.createElement('div');tabs.className='seg pmodos hero-review-view-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Visualização do Corretor');
      [['texts','Textos'],['compare','Comparação']].forEach(function(x){var b=document.createElement('button');b.type='button';b.dataset.reviewView=x[0];b.id='hero-review-tab-'+x[0];b.setAttribute('role','tab');b.setAttribute('aria-controls',x[0]==='texts'?grid.id:middle.id);b.textContent=x[1];tabs.append(b);});
      middle.append(result);grid.append(ed,divider,ref);work.append(tabs,grid,middle);sincronizarFusao();
    }
  }
  aplicarFonte();$('panel-min').scrollTop = y;Array.from(caixa.querySelectorAll('.mn-tx,.hero-v53-ref-text')).forEach(function(e,i){if(scrolls[i]!=null)e.scrollTop=scrolls[i];});var newSheet=caixa.querySelector('.hero-review-fused-content .folha,.hero-review-fused-content .cx-out');if(newSheet)newSheet.scrollTop=sheetScroll;
  if (foco === 'q') { var q = caixa.querySelector('[data-c=q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
}
function preparar() {
  if (C.fonte === 'tri') triagem().then(render);
  else if (C.fonte === 'lote') lotes().then(render);
  else if (C.fonte === 'modelo' || C.fonte === 'matriz' || C.fonte === 'm2886' || C.fonte === 'par') dados().then(render);
  else if (C.fonte === 'ement' && C.sel.ement && !C.ement[C.sel.ement]) carregarJulgado(C.sel.ement);
  render();
}
/* 0.53 · atalho: julgados do Ementário compatíveis com o caso (assunto, tipo de caso, questões, síntese) e com o texto do editor */
function Sg(v) { return v == null ? '' : String(v).trim(); }
var SUG = { k: '', L: null, busy: false, erro: '' };
function sugPrec(atual) {
  var GB = window.MutaGabinete, P = window.MutaPrecedentes, E = window.MutaEmentario;
  var k = GB && GB.casoPrec ? GB.casoPrec() : null;
  if (!k || !P || !P.buscar || !E || !E.porNumero) return '';
  var caso = k, chv = JSON.stringify(k);
  if (SUG.k !== chv && !SUG.busy) {
    SUG.k = chv; SUG.busy = true; SUG.L = null; SUG.erro = '';
    P.buscar(caso).then(function (L) {
      return Promise.all(L.map(function (o) { return E.porNumero(o.r.n).then(function (j) { var x = (j || []).filter(function (y) { return !o.r.d || y.rotulo.indexOf(o.r.d.split('-').reverse().join('/')) >= 0; })[0] || (j || [])[0];
        return x ? { x: { id: x.id, n: x.rotulo, cl: '', d: [o.r.r ? Sg(o.r.r).replace(/\.$/, '') : '', o.mot.join(' · ') || 'palavras do caso'].filter(Boolean).join(' · ') } } : null; }).catch(function () { return null; }); }));
    }).then(function (R) { SUG.L = R.filter(Boolean); }, function (e) { SUG.erro = e.message; SUG.L = []; }).then(function () { SUG.busy = false; if (C.fonte === 'ement') render(); });
  }
  var cab = '<p class="muted cx-n">Sugeridos pelo caso' + '</p>';
  if (SUG.busy || SUG.L == null) return cab + '<p class="muted">Procurando no Ementário…</p>';
  if (SUG.erro) return cab + '<p class="status err">' + esc(SUG.erro) + '</p>';
  if (!SUG.L.length) return cab + '<p class="muted">Nenhum julgado compatível. Preencha assunto detalhado e questões no prontuário.</p>';
  var encontrados=SUG.L.filter(function(z){return filtra([z.x||z],['n','d','cl','id']).length;});return cab + (encontrados.length?itens(encontrados, function (x) { return x.n; }, function (x) { return x.d; }, function (x) { return x.id; }, atual):'<p class="muted">Nenhuma sugestão corresponde ao filtro.</p>') + '<p class="muted cx-n">Vinculados ao prontuário</p>';
}
function carregarJulgado(id) {
  C.ement[id] = { rotulo: '', secoes: [] }; render();
  if (!window.MutaEmentario || !window.MutaEmentario.julgado) { C.ement[id] = { erro: 'Ementário indisponível.' }; render(); return; }
  window.MutaEmentario.julgado(id).then(function (j) {
    if (!j) { C.ement[id] = { erro: 'Julgado não encontrado na base do Ementário.' }; render(); return; }
    C.ement[id] = { rotulo: j.rotulo, secoes: [{ t: 'Ementa', ps: FT.porLinhas(j.ementa) }].concat(j.inteiro ? FT.secoesDeTexto(j.inteiro).map(function (s) { s.t = s.t === 'Texto' ? 'Inteiro teor' : s.t; return s; }) : []) };
    render();
  }, function (e) { C.ement[id] = { erro: 'Não foi possível abrir o julgado: ' + e.message }; render(); });
}
var tq = 0;
caixa.addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  if(/^fonte-(menor|maior|padrao)$/.test(b.dataset.c||'')){C.fontePx=tamanhoFonte(b.dataset.c==='fonte-padrao'?11.5:C.fontePx+(b.dataset.c==='fonte-maior'?0.5:-0.5));aplicarFonte();guarda();return;}
  if(b.dataset.reviewView||b.dataset.c==='comparar'){var on=b.dataset.reviewView?b.dataset.reviewView==='compare':!C.fusao;if(on&&!(ED.estado().texto&&itemAtual()))return;var p=$('panel-min');if(p){if(C.fusao)C.compareScroll=p.scrollTop;else C.textsScroll=p.scrollTop;}C.fusao=on;if(on){C.vista=C.vista||'folha';atualizarResultado();}else sincronizarFusao();if(p)p.scrollTop=(on?C.compareScroll:C.textsScroll)||0;return;}
  if(b.dataset.c==='buscar-ref'||b.dataset.c==='limpar-ref'){clearTimeout(tq);var q=caixa.querySelector('[data-c="q"]');C.q=b.dataset.c==='limpar-ref'?'':q?q.value:C.q;render();return;}
  if (b.dataset.c === 'ler') { ED.ler().catch(function () {}); return; }
  if (b.dataset.c === 'v:recortes' || b.dataset.c === 'v:folha' || b.dataset.c === 'v:lado') { C.vista = b.dataset.c.slice(2); render(); return; }
  if (b.dataset.c === 'janela') { if (ULT && ULT.it && window.MutaJanela) window.MutaJanela.abrir('comparar', 'Comparação · ' + ULT.rotulo, ladoALadoHtml(alinhar(ULT.it), ULT.rotulo)); return; }
  if (b.dataset.c === 'janela-folha') { if (window.MutaJanela) window.MutaJanela.abrir('comparar', 'Folha do editor', folhaHtml(null)); return; }
  if (b.dataset.pron != null) { C.pron = b.dataset.pron; C.sel.matriz = ''; render(); return; }
  if (b.dataset.c === 'edtg') { C.edAberto=!C.edAberto;guarda();render();return; }
  if (b.dataset.c === 'reftg') { C.refAberto=!C.refAberto;sincronizarFusao();return; }
  if (b.dataset.c === 'col-loc') { var d = $('panel-lote'); if (d) { d.open = true; if (window.MutaLote) window.MutaLote.abrir(); d.scrollIntoView({ block: 'start' }); } return; }
  if (b.dataset.c === 'col-env') { if (window.MutaLote && window.MutaLote.transferir) window.MutaLote.transferir(); return; }
  if (b.dataset.f) { C.fusao=false; C.refAberto=true; C.fonte = b.dataset.f; C.q = ''; C.parteFonte = 'inteira'; guarda(); preparar(); return; }
  if (b.dataset.s != null) {
    C.fusao=false; C.refAberto=true; C.sel[C.fonte] = b.dataset.s; C.parteFonte = 'inteira';
    if (C.fonte === 'ement' && !C.ement[b.dataset.s]) { carregarJulgado(b.dataset.s); return; }
    if (C.fonte === 'tri' && /^e:/.test(b.dataset.s) && !C.ement[b.dataset.s.slice(2)]) { carregarJulgado(b.dataset.s.slice(2)); return; }
    render(); return;
  }
});
caixa.addEventListener('change', function (e) {
  var t = e.target, k = t.dataset && t.dataset.c; if (!k) return;
  if(k==='pron'){C.fusao=false;C.pron=t.value;C.sel.matriz='';preparar();return;}
  if (k === 'parteEd') C.parteEd = t.value; else if (k === 'parteFonte') C.parteFonte = t.value; else if (k === 'ws') C.ws = t.checked; else if (k === 'sd') C.sd = t.checked; else return;
  guarda(); render();
});
caixa.addEventListener('input', function (e) {
  var t = e.target, k = t.dataset && t.dataset.c; if (!k) return;
  clearTimeout(tq);
  tq = setTimeout(function () {
    if (k === 'q') { C.q = t.value; render(); }
    else if (k === 'ref') { C.ref = t.value; atualizarResultado(); }
    else if (k === 'colarEd') ED.colar(t.value);
  }, 350);
});
ED.ouvir(function () { if (aberta()) render(); });
document.addEventListener('muta:prontuario', function () { C.lotes = null; C.loteChave = ''; C.tri = null; C.triChave = ''; if (aberta()) preparar(); });
window.MutaComparar = {
  estruturaConformidade: estruturaConformidade,
  /* 0.50: a minuta-matriz do processo (para o tipo de voto no cartão), só se os modelos já foram lidos */
  matriz: function () { try { return C.dados ? matrizDoProcesso() : null; } catch (e) { return null; } },
  /* 0.78: atalho da Conformidade — abre a comparação com os precedentes do Relator (o modelo é o julgado mais recente dele) */
  abrirPrecedentes: function () { processo(); C.fusao = false; C.fonte = 'ement'; guarda(); render(); var x = $('cmp-app'); if (x && x.scrollIntoView) x.scrollIntoView({ block: 'start' }); },
  triagem: function () { processo(); C.fusao=false; C.fonte = 'tri'; C.tri = null; C.triChave = ''; guarda(); if (window.MutaAbas) window.MutaAbas.ir('min'); else window.MutaComparar.abrir(); },
  abrir: function () { processo(); if (C.fonte === 'matriz' || C.fonte === 'modelo' || C.fonte === 'm2886' || C.fonte === 'par') dados().then(render); preparar(); var E = ED.estado(); if (!E.texto && !E.lendo) ED.ler().catch(function () {}); },
  /* o Ementário manda um julgado para comparar */
  precedente: function (id) {
    processo(); C.fusao=false; C.fonte = 'ement'; C.sel.ement = id; guarda();
    if (C.ement[id] && C.ement[id].erro) delete C.ement[id];
    if (window.MutaAbas) window.MutaAbas.ir('min'); else window.MutaComparar.abrir();
  },
  pronunciamento: function () { return processo(); }
};
})();
