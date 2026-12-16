'use strict';
/* Painel único das monocráticas (14/12/2026): fila, ficha e Triagem de Gabinete numa lista, abas e etapa */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const P = require(path.resolve(__dirname, '../api/_painelmono'));
const dg = s => s.replace(/\D/g, '');

test('junta fila, ficha e Triagem de Gabinete sem repetir o processo', () => {
  const fila = [{ processo: '5000001-11.2026.4.03.0000', certeza: '1 · Alta', bloco: 'Agravos (A2)', classe: 'Agravo de instrumento', proposta: 'Desprovimento [VALIDAR: vara]' }];
  const registros = [
    { processo: '5000001-11.2026.4.03.0000', producao: { Destino: 'Monocrática', MINUTADO: '2026-12-15', SERVIDOR: 'José' } },
    { processo: '5000002-11.2026.4.03.6000', producao: { Destino: 'Monocrática' } },
    { processo: '5000004-11.2026.4.03.6000', producao: { Destino: 'Sessão' } } ];
  const tg = { '5000003-11.2026.4.03.0000': { destino_proposto: 'Pauta', terceira_leitura: { destino_3a: 'Monocrática', hipotese_932_3a: 'IV b' }, certeza: 'Média' },
    '5000004-11.2026.4.03.6000': { destino_proposto: 'Monocrática' } };
  const base = {}; base[dg('5000001-11.2026.4.03.0000')] = { tarefa: 'Minutar ato judicial', classe: 'Agravo de Instrumento' };
  base[dg('5000002-11.2026.4.03.6000')] = { tarefa: 'Minutar ato judicial', classe: 'Apelação Cível' };
  base[dg('5000003-11.2026.4.03.0000')] = { tarefa: 'Triagem de Gabinete', classe: 'Agravo de Instrumento' };
  const r = P.montar({ fila, registros, base, tg }), s = {}; r.itens.forEach(x => { s[x.cnj.slice(0, 7)] = x; });
  assert.equal(r.itens.length, 3, 'o 5000004 tem destino Sessão na ficha e não entra');
  assert.deepEqual(s['5000001'].origens, ['Fila', 'Ficha']);
  assert.equal(s['5000001'].aba, 'agravo'); assert.equal(s['5000001'].etapa, 'Minutada'); assert.equal(s['5000001'].certeza, 'Alta');
  assert.ok(!/VALIDAR/.test(s['5000001'].proposta));
  assert.equal(s['5000002'].aba, 'apelacao'); assert.equal(s['5000002'].etapa, 'A minutar');
  assert.equal(s['5000003'].aba, 'triagem'); assert.equal(s['5000003'].art932, 'IV b');
});

test('etapa pela ficha', () => {
  assert.equal(P.etapa({}), 'A minutar');
  assert.equal(P.etapa({ MINUTADO: 'x', 'Data da Revisão': 'y' }), 'Revisada');
  assert.equal(P.etapa({ MINUTADO: 'x', 'Data da Liberação': 'y' }), 'Para assinatura');
  assert.equal(P.etapa({ 'Data da Assinatura': 'z' }), 'Assinada');
});

test('página: o painel substitui a lista; Registradas mostra a de antes', () => {
  const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  assert.match(h, /<section id="pmono" class="pmono" hidden/);
  assert.match(h, /function pmPintar\(MO\)/);
  assert.match(h, /function pmMatriz\(A\)/);
  assert.match(h, /S\.painel=d\.painel\|\|null/);
  assert.match(h, /#v-pauta\.mono\.pm-on \.pt-hd/);
  assert.match(h, /function pmCartao\(x\)/);
  const head = h.slice(0, h.indexOf('<body>')).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]+>/g, '').trim();
  assert.equal(head, 'Ex Officio · Gabinete CMT', 'nenhum CSS solto no head (aparecia como texto no carregamento)');
  assert.ok(!/Força-tarefa/.test(h.slice(h.indexOf('function pmPintar'), h.indexOf('function pmLista'))));
});

test('hipótese do padrão do Relator', () => {
  assert.equal(P.hipotese('III', 'não conhecer: deserção'), 1);
  assert.equal(P.hipotese('', 'Julgar prejudicado o agravo pela sentença'), 2);
  assert.equal(P.hipotese('IV b', 'negar provimento à apelação'), 3);
  assert.equal(P.hipotese('V a', 'dar provimento ao agravo'), 4);
  assert.equal(P.hipotese('', 'homologar a desistência'), 5);
});

test('casos preferenciais dos conselhos entram sempre e vêm marcados', () => {
  const registros = [{ processo: '5000009-11.2026.4.03.6000', producao: { Destino: 'Sessão' } }];
  const preferenciais = [{ processo: '5000009-11.2026.4.03.6000', assunto: 'ANUIDADE - CREA', apto: 'APTO', observacao: 'ENVIAR AO SALAH', data: '2026-11-11' },
    { processo: '5000010-11.2026.4.03.0000', assunto: 'AI - ARQUIVAMENTO EF', apto: 'DESERÇÃO' }];
  const r = P.montar({ registros, base: {}, preferenciais }), s = {}; r.itens.forEach(x => { s[x.cnj.slice(0, 7)] = x; });
  assert.equal(r.itens.length, 2);
  assert.equal(s['5000009'].preferencial.obs, 'ENVIAR AO SALAH');
  assert.equal(s['5000010'].aba, 'agravo'); assert.equal(s['5000010'].hip, 1);
  const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  assert.match(h, /data-pm-pref/); assert.match(h, /tr\.pm-pref/);
  assert.match(h, /function msitBarra\(/);
});

test('percurso guiado da via monocrática: contagem por tarefa e selo T', () => {
  const base = { a: { cnj: 'a', tarefa: 'Triagem de Gabinete' }, b: { cnj: 'b', tarefa: 'Minutar ato judicial', etiquetas: '1ª Seção, PAD' }, c: { cnj: 'c', tarefa: 'Assinar ato judicial' }, d: { cnj: 'd', tarefa: '[Sessão] Aptos para julgamento' } };
  const p = P.percurso(base, ['Triagem de Gabinete', 'Minutar ato judicial']);
  assert.equal(p.total, 3);
  assert.deepEqual(p.est.map(e => [e.id, e.n, e.t]), [['rec_unid', 0, false], ['triagem', 1, true], ['analisar', 0, false], ['minutar', 1, true], ['revisar', 0, false], ['assinar', 1, false]]);
  const l = P.percursoLista(base); assert.equal(l.length, 3); assert.deepEqual(l.find(x => x.cnj === 'b').etq, ['1ª Seção', 'PAD']);
  const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  assert.match(h, /function pmPercurso\(\)/); assert.match(h, /\/caput\/assets\/js\/regras-gerais\.js/);
});

/* Matriz do Controle de decisões (15/12/2026, pedido do gestor): tabela da Triagem com checagens, minutador, Minutado e a etiqueta pela HERO */
test('matriz: linhas por processo agrupadas pela tarefa, checagens da ficha, Registrar minuta, Minutado e ficha expansível', () => {
  const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  const ini = h.indexOf('var PMR={},PMX='), fim = h.indexOf('/* pedido à HERO pela ponte do site');
  assert.ok(ini > 0 && fim > ini, 'bloco da matriz');
  assert.doesNotMatch(h, /Bloco × certeza|Responsável × etapa/, 'os cruzamentos antigos saíram');
  const vm = require('vm'), esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nq = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const ctx = { document: { documentElement: { getAttribute: n => ({ 'data-hero-ponte': '0.90.4', 'data-hero-ponte-tipos': 'hero-acervo-pje hero-etq-minutador' }[n] || null) } },
    U: { eu: 'Bruno', gestor: false }, S: { eq: ['Bruno', 'José'] }, PMS: { modo: 'matriz', aba: 'agravo' }, esc, nq, dg, br: d => d.split('-').reverse().join('/'), siglaClasse: () => 'AI',
    PM_HIP: [null, { t: 'Não conhecer', b: 'III' }, { t: 'Prejudicado', b: 'III' }, { t: 'Negar provimento', b: 'IV' }], pmDet: () => '', pmPje: x => (x.naMinutar ? 'min' : 'outra'),
    pmFiltra: L => L, api: () => new Promise(() => {}), pmPintar: () => {}, toast: () => {}, Date, Math, String, Object, Promise, isNaN };
  vm.createContext(ctx); vm.runInContext(h.slice(ini, fim), ctx);
  ctx.PMR['50000011120264030000'] = { secao: '2ª Seção', tempest: 'Tempestivo', preparo: 'Não recolhido', repres: 'Regular', cabim: 'Cabível', dialet: '', mpfSit: 'Não se aplica',
    detalhamento: 'Anuidade de conselho', sintese: 'Agravo contra decisão…', movimento: 'Conclusos para decisão', movimentoEm: '2026-12-01', ultDecisao: 'Decisão · disponibilizado em 03/12/2026', admObs: [['Preparo', 'GRU não juntada']], triado: '2026-12-10' };
  const A = [{ cnj: '5000001-11.2026.4.03.0000', classe: 'Agravo de Instrumento', assunto: 'Anuidade', tarefa: 'Minutar ato judicial', desde: '2026-12-01', naMinutar: true, etapa: 'A minutar', hip: 3, aba: 'agravo' },
    { cnj: '5000002-22.2026.4.03.0000', classe: 'Agravo de Instrumento', assunto: 'Multa', tarefa: 'Minutar ato judicial', desde: '2026-11-01', naMinutar: true, etapa: 'Minutada', servidor: 'José', dataMinuta: '2026-12-14', hip: 1, aba: 'agravo' }];
  ctx.PMX.ab['50000011120264030000'] = true;
  const m = ctx.pmMatriz(A);
  for (const x of ['Assunto · Seção', 'Tarefa atual no PJe · desde', 'Destino', 'Temp.', 'Prep.', 'Repr.', 'Cab.', 'Dial.', 'MPF', 'Minutador', 'Minuta', 'HERO ativa'])
    assert.ok(m.includes(x), x);
  assert.match(m, /<b>Minutar ato judicial<\/b><small>2 processos · 1 a minutar · 1 com prontuário<\/small>/);
  assert.match(m, /data-pm-reg="5000001-11\.2026\.4\.03\.0000"/, 'Registrar minuta para quem minuta');
  assert.match(m, /data-pmx-etq="5000002-22\.2026\.4\.03\.0000"/, 'ícone Minutado com a etiqueta');
  assert.match(m, /etiqueta &quot;José&quot; no PJe/, 'a etiqueta é o nome do minutador');
  assert.match(m, /colspan="15"/, 'o grupo ocupa as 15 colunas');
  assert.match(m, /data-pmx-lin="50000011120264030000"/, 'clicar na linha expande a ficha');
  assert.doesNotMatch(m, /class="pm-it pmx-r/, 'a linha da matriz não abre o prontuário');
  assert.match(m, /pmx-s ok"[^>]*title="Tempestividade: Tempestivo"/);
  assert.match(m, /pmx-s cr"[^>]*title="Preparo: Não recolhido"/);
  assert.match(m, /pmx-s na"[^>]*title="MPF: Não se aplica"/);
  assert.match(m, /<h4>Detalhamento do caso<\/h4>/); assert.match(m, /<h4>Último movimento<\/h4><p>Conclusos para decisão · 01\/12\/2026/); assert.match(m, /<dt>Preparo<\/dt><dd>GRU não juntada/);
  assert.ok(m.indexOf('5000002-22') < m.indexOf('5000001-11'), 'há mais tempo na tarefa vem antes');
});

test('ponte do site: a etiqueta do minutador só inclui uma etiqueta existente (nunca remove nem cria)', () => {
  const p = fs.readFileSync(path.resolve(__dirname, '../../../extensao/ponte-site.js'), 'utf8');
  assert.match(p, /'hero-etq-minutador': function \(d\)/);
  assert.match(p, /tipo: 'hero-etq-aplicar'[^}]*incluir: nome \? \[nome\] : \[\], remover: \[\], criar: false/);
  assert.match(p, /data-hero-ponte-tipos/);
  const R = require(path.resolve(__dirname, '../api/_ficha'));
  assert.equal(typeof R.resumos === 'function' || typeof R === 'function', true);
  const f = fs.readFileSync(path.resolve(__dirname, '../api/_ficha.js'), 'utf8');
  for (const x of ['cabim:', 'dialet:', 'sinteseFat:', 'tarefaMov:', 'ultDecisao:', 'admObs:']) assert.ok(f.includes(x), x);
});

test('padrão único (15/12/2026): certeza e etapa da ficha, e a trava da Linha do gabinete igual no servidor, no painel e na página', () => {
  const fs = require('node:fs'), path = require('node:path');
  const P = require('../api/_painelmono.js'), F = require('../api/_ficha.js');
  const registros = [{ processo: '5000001-11.2026.4.03.6000', producao: { Destino: 'Monocrática', 'Mono - Fundamento': 'Súmula 568/STJ' },
    triagem: { 'Hipóteses Monocrática': 'Linha do gabinete ou da Turma Regional (artigo 932 do CPC)' },
    controles: { 'Monocrática - Certeza': 'Média', 'Monocrática - Etapa': 'Triada', 'Monocrática - Ponto incerto': 'prova da mora' } }];
  const x = P.montar({ registros, base: {} }).itens[0];
  assert.equal(x.certeza, 'Média'); assert.equal(x.etapaFicha, 'Triada'); assert.equal(x.pontoIncerto, 'prova da mora');
  assert.equal(x.linhaFalta, 'o inciso do art. 932');
  for (const [h, f, falta] of [['Linha do gabinete', '', 'o inciso do art. 932 e o número do paradigma'], ['Linha do gabinete', 'art. 932, IV; AI 5004733-88.2026.4.03.0000', ''],
    ['Linha do gabinete', 'IV, b · Tema 1.150/STJ', ''], ['IV b · contrário a repetitivo do STF ou STJ', '', '']]) {
    assert.equal(F.linhaFalta(h, f), falta); assert.equal(P.linhaFalta(h, f), falta);
  }
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), src = fs.readFileSync(path.join(__dirname, '../api/_ficha.js'), 'utf8');
  const [, inc, par] = /const LINHA_INC=(.*?), LINHA_PAR=(.*?);\n/.exec(src);
  assert.ok(html.includes('var PM_LINHA_INC=' + inc + ',PM_LINHA_PAR=' + par + ';'), 'a página usa a mesma regra do servidor');
  const r = { producao: { Destino: 'Monocrática' }, triagem: { 'Hipóteses Monocrática': 'Linha do gabinete ou da Turma Regional (artigo 932 do CPC)' } };
  assert.throws(() => F.mudancaCoerente(r, { controles: { 'Monocrática - Etapa': 'Apta para minutar' } }), /Linha do gabinete: falta/);
  assert.equal(F.mudancaCoerente(r, { producao: { 'Mono - Fundamento': 'IV · AI 5004733-88.2026.4.03.0000' }, controles: { 'Monocrática - Etapa': 'Apta para minutar' } }).controles['Monocrática - Etapa'], 'Apta para minutar');
  assert.equal(F.mudancaCoerente(r, { controles: { 'Monocrática - Etapa': 'Triada' } }).controles['Monocrática - Etapa'], 'Triada');
});

test('a regra da Linha do gabinete é a mesma no Cognitio e na HERO (15/12/2026)', () => {
  const fs = require('node:fs'), path = require('node:path'), raiz = path.join(__dirname, '../../..');
  const src = fs.readFileSync(path.join(raiz, 'apoio/ex-officio/api/_ficha.js'), 'utf8');
  const [, inc, par] = /const LINHA_INC=(.*?), LINHA_PAR=(.*?);\n/.exec(src);
  assert.ok(fs.readFileSync(path.join(raiz, 'cognitio/index.html'), 'utf8').includes('const COG_LINHA_INC=' + inc + ',COG_LINHA_PAR=' + par + ';'));
  assert.ok(fs.readFileSync(path.join(raiz, 'extensao/gabinete.js'), 'utf8').includes('var HP_LINHA_INC=' + inc + ',HP_LINHA_PAR=' + par + ';'));
  const F = require('../api/_ficha.js'), r = { triagem: { 'Hipóteses Monocrática': 'Linha do gabinete ou da Turma Regional (artigo 932 do CPC)', 'Art. 932 - Nota de enquadramento': 'IV · AI 5004733-88.2026.4.03.0000' } };
  assert.equal(F.mudancaCoerente(r, { controles: { 'Monocrática - Etapa': 'Apta para minutar' } }).controles['Monocrática - Etapa'], 'Apta para minutar', 'o paradigma na nota de enquadramento basta');
});

test('a trava da Linha vale também quando já está Apta e se muda a hipótese ou o fundamento', () => {
  const F = require('../api/_ficha.js'), L = 'Linha do gabinete ou da Turma Regional (artigo 932 do CPC)';
  const apta = { triagem: { 'Hipóteses Monocrática': 'IV b · contrário a repetitivo do STF ou STJ' }, controles: { 'Monocrática - Etapa': 'Apta para minutar' } };
  assert.throws(() => F.mudancaCoerente(apta, { triagem: { 'Hipóteses Monocrática': L } }), /Linha do gabinete: falta/);
  const aptaL = { triagem: { 'Hipóteses Monocrática': L }, producao: { 'Mono - Fundamento': 'IV · AI 5004733-88.2026.4.03.0000' }, controles: { 'Monocrática - Etapa': 'Apta para minutar' } };
  assert.throws(() => F.mudancaCoerente(aptaL, { producao: { 'Mono - Fundamento': '' } }), /Linha do gabinete: falta/);
  assert.ok(F.mudancaCoerente({ ...aptaL, controles: { 'Monocrática - Etapa': 'Minutada' } }, { producao: { 'Mono - Fundamento': '' } }));
});
