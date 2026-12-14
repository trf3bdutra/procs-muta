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
  assert.match(h, /#v-pauta\.mono\.pm-on \.pt-corpo/);
  assert.ok(!/Força-tarefa/.test(h.slice(h.indexOf('function pmPintar'), h.indexOf('function pmLista'))));
});
