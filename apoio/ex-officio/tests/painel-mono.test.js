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
