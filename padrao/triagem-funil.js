/* Funil da triagem (0.88.39, pedido do gestor: o Monitoramento › Triagem da HERO com os mesmos números da Triagem do Ex Officio).
   As regras são as do Cognitio (cognitio/index.html › proc, DEST, CAND, pendDe, destinoAtual, funilTriagem), trazidas para
   um módulo que roda no servidor (api/_fontes.js) e no navegador. Os quatro totais do funil:
     Não triados     sem destino, sem pendência, sem etiqueta de apto e sem indício de monocrática
     Com pendência   etiqueta de pendência (parecer do MPF, contrarrazões, preparo, liminar, precedente, não pautar), ainda sem destino
     Prontos · mono  destino monocrática, ou candidato à monocrática / apto com indício de monocrática, sem pendência
     Prontos · sessão destino colegiado ou seleção prévia sem pendência, ou apto sem indício de monocrática
   Ao mudar uma regra no Cognitio, mude aqui também (há teste que confere as expressões nos dois). */
(function (raiz) {
  'use strict';
  var nz = function (s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var nzT = function (t) { return nz(t).replace(/[\s–—-]+/g, ' ').trim(); };
  var CLS = [[/^APELA[CÇ][AÃ]O \/ REMESSA/, 'ApRemNec'], [/^APELA[CÇ][AÃ]O C[IÍ]VEL/, 'ApCiv'], [/^AGRAVO DE INSTRUMENTO/, 'AI'], [/^REMESSA NECESS/, 'RemNec'], [/^EMBARGOS DE DECLARA/, 'ED'], [/^AGRAVO INTERNO/, 'AgInt'], [/^MANDADO DE SEGURAN/, 'MS'], [/^PEDIDO DE EFEITO SUSPENSIVO/, 'PESAp'], [/^PETI[CÇ][AÃ]O/, 'Pet'], [/^TUTELA CAUTELAR/, 'TutCautAnt'], [/^RESTAURA/, 'RestAut'], [/^CONFLITO DE COMPET/, 'CC'], [/^A[CÇ][AÃ]O RESCIS/, 'AR']];
  var abrev = function (c) { var u = String(c || '').toUpperCase().trim(); if (!u) return '—'; for (var i = 0; i < CLS.length; i++) if (CLS[i][0].test(u)) return CLS[i][1]; return u.split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 6); };
  var etqDe = function (r) { return String(r.Etiquetas || r.etiquetas || r['Etiquetas Originais'] || '').split(/[;,|]/).map(function (s) { return s.trim(); }).filter(Boolean); };
  var ehAptoE = function (e) { return /\bapto(s)?\b|apto para julgamento/i.test(e) && !/inapt/i.test(e); };
  var ANO = function () { return new Date(Date.now() - 4 * 3600e3).getUTCFullYear(); };
  var CAND = [
    ['ai', 'Agravo de instrumento com risco de perda de objeto', function (o) { return o.cl === 'AI' && o.dist && +o.dist.slice(0, 4) < ANO(); }],
    ['rem', 'Remessa necessária sem apelação', function (o) { return o.cl === 'RemNec' || o.etq.some(function (e) { return /apenas remessa/i.test(e); }); }],
    ['ed', 'Embargos de declaração recebidos', function (o) { return /Recebidos com Embargos/i.test(o.tarefa) || o.cl === 'ED'; }],
    ['etm', 'Já etiquetados como monocrática', function (o) { return o.etq.some(function (e) { return /monocr/i.test(e); }); }],
    ['prec', 'Precedente qualificado indicado na etiqueta', function (o) { return o.etq.some(function (e) { return /\btema\b|s[uú]mula|repetitiv|\birdr\b/i.test(e) && !/1433/.test(e); }); }],
    ['comp', 'Competência e prevenção', function (o) { return o.etq.some(function (e) { return /decl[ií]n|incompet|preven[cç][aã]o (pendente|a verificar)/i.test(e); }); }],
    ['ped', 'Pedidos de competência do relator', function (o) { return /^(PESAp|Pet|TutCautAnt|RestAut)$/.test(o.cl); }]
  ];
  var RET = function (o) { return /retirados e adiados/i.test(o.tarefa) || o.etq.some(function (e) { return /retirad|retirar de pauta|\badiad/i.test(e); }); };
  function pendDe(o) { var t = o.etq.map(nz), has = function (rx) { return t.some(function (x) { return rx.test(x); }); }, L = [];
    if (has(/ag\. parecer|aguardando parecer|intimar mpf/)) L.push('parecer do MPF'); if (has(/ag\. contrarraz|ag\. contraminuta/)) L.push('contrarrazões');
    if (has(/preparo/) && !has(/custas ok/)) L.push('preparo'); if (has(/liminar pendente/)) L.push('liminar'); if (has(/aguardar novos precedentes|tema 1433/)) L.push('precedente'); if (has(/nao pautar/)) L.push('não pautar'); return L; }
  function destinoAtual(r) { var d = nz(r.Destino || ''), a = String(r['Mono - Tipo de ato'] || ''), s = String(r['Nova sessão de destino'] || r['Sessão Destino'] || '');
    if (r['Seleção Prévia'] === 'SELECIONADO PREVIAMENTE' && (!d || d === 'sessao')) return { k: 'pauta', t: s ? 'seleção prévia ' + s : 'banco reserva', s: s };
    if (d === 'sessao') return { k: 'sessao', t: 'colegiado · a selecionar' };
    if (d === 'monocratica') { if (/despacho|urg[eê]ncia|interlocut/i.test(a)) return { k: 'outro', t: a }; var cf = r['Seleção Prévia'] === 'SELECIONADO PREVIAMENTE'; return { k: 'mono', t: (a || 'monocrática · tipo a confirmar') + (cf ? ' · ⚠ também na seleção prévia' : ''), conflito: cf }; }
    if (d === 'outro destino' || d === 'despacho' || d === 'interlocutoria') return { k: 'outro', t: r['Destino - Outro'] || r.Destino };
    return { k: '', t: 'sem destino' }; }
  var iso = function (v) { var m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v || '')); if (m) return m[1]; m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(v || '')); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  /* f = registro da fonte; r = a ficha achatada (origem, triagem, producao e pauta num objeto só) */
  function proc(f, r) {
    r = r || {};
    var etq = etqDe(f), classe = f.classe_judicial || f.Classe || '', tarefa = String(f.tarefa_atual || '').trim();
    var o = { cnj: f.processo || f.Processo, classe: classe, cl: abrev(classe), assunto: String(f.assunto_judicial || f.Assunto || f.Assunto_Principal || '').trim(), tarefa: tarefa, desde: iso(f.data_entrada_tarefa), etq: etq, dist: iso(f['data_distribuição'] || f['Data_Distribuição']) };
    o.apto = etq.some(ehAptoE) || /Aptos para julgamento/i.test(tarefa);
    o.monoE = etq.some(function (e) { return /monocr/i.test(e); }) || r.Destino === 'Monocrática';
    o.pend = pendDe(o); o.cand = '';
    if (!RET(o)) { for (var i = 0; i < CAND.length; i++) if (CAND[i][2](o)) { o.cand = CAND[i][0]; o.candT = CAND[i][1]; break; } }
    o.dest = destinoAtual(r);
    return o;
  }
  function funil(U) {
    var pend = [], mono = [], ses = [], nao = [];
    U.forEach(function (o) { if (o.dest.k === 'esc' || o.dest.k === 'outro') return;
      if (o.pend.length && (!o.dest.k || o.dest.k === 'sessao' || o.dest.k === 'pauta')) pend.push(o);
      else if (o.dest.k === 'mono' || (!o.dest.k && !o.pend.length && (o.cand || (o.apto && o.monoE)))) mono.push(o);
      else if ((o.dest.k === 'pauta' || o.dest.k === 'sessao') && !o.pend.length || (!o.dest.k && !o.pend.length && o.apto)) ses.push(o);
      else nao.push(o); });
    return { pend: pend, mono: mono, ses: ses, nao: nao };
  }
  /* escopo: tarefas de "triar" (apoio/regras/escopo-triagem.json › triar), comparadas como no Cognitio */
  function escopo(esc) { var T = {}; ((esc && esc.triar) || []).forEach(function (x) { T[nzT(x.tarefa || x[0])] = 1; }); return function (t) { return !!T[nzT(t)]; }; }
  var API = { nz: nz, nzT: nzT, abrev: abrev, etqDe: etqDe, ehAptoE: ehAptoE, CAND: CAND, pendDe: pendDe, destinoAtual: destinoAtual, proc: proc, funil: funil, escopo: escopo };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.CMTTriagemFunil = API;
})(typeof self !== 'undefined' ? self : this);
