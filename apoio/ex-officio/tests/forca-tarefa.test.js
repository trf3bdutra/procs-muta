'use strict';
/* Força-tarefa de monocráticas (14/12/2026): situação de cada processo pela ficha e pela tarefa no PJe */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const F = require(path.resolve(__dirname, '../api/_forca'));
const TAR = ['Minutar ato judicial', 'Triagem de Gabinete'];
const doc = { titulo: 'FT', equipe: ['Bruno', 'José'], tarefas: TAR, itens: [
  { cnj: '5000001-11.2026.4.03.0000', frente: 'mono', bloco: 'B', resp: 'José' },
  { cnj: '5000002-11.2026.4.03.0000', frente: 'mono', bloco: 'B', resp: 'José' },
  { cnj: '5000003-11.2026.4.03.0000', frente: 'sessao', bloco: 'B', resp: 'Bruno' },
  { cnj: '5000004-11.2026.4.03.0000', frente: 'triagem', bloco: 'B', resp: 'Bruno' },
  { cnj: '5000005-11.2026.4.03.0000', frente: 'mono', bloco: 'B', resp: 'José' },
  { cnj: '5000006-11.2026.4.03.0000', frente: 'mono', bloco: 'B', resp: 'José' } ] };
const dg = s => s.replace(/\D/g, '');
const base = {}; doc.itens.forEach(x => { base[dg(x.cnj)] = { tarefa: 'Minutar ato judicial' }; });
base[dg('5000003-11.2026.4.03.0000')].tarefa = '[Sessão] Preparar relatório e voto';
base[dg('5000005-11.2026.4.03.0000')].tarefa = 'Assinar ato judicial';
base[dg('5000006-11.2026.4.03.0000')].tarefa = 'Triagem de Gabinete';
const regs = [
  { processo: '5000002-11.2026.4.03.0000', producao: { MINUTADO: '2026-12-15', SERVIDOR: 'Dalete', Destino: 'Monocrática' } },
  { processo: '5000004-11.2026.4.03.0000', triagem: { 'Status da triagem': 'Triado' }, producao: {} } ];

test('situação pela ficha e pela tarefa', () => {
  const r = F.montar(doc, regs, base), s = {}; r.itens.forEach(x => { s[x.cnj.slice(0, 7)] = x; });
  assert.equal(s['5000001'].situacao, 'A fazer'); assert.equal(s['5000001'].feito, false);
  assert.equal(s['5000002'].situacao, 'Minutada'); assert.equal(s['5000002'].resp, 'Dalete'); assert.equal(s['5000002'].respInicial, 'José');
  assert.equal(s['5000003'].situacao, 'Movido');
  assert.equal(s['5000004'].situacao, 'Triado');
  assert.equal(s['5000005'].situacao, 'Fora da tarefa'); assert.equal(s['5000005'].feito, true);
  assert.equal(s['5000006'].situacao, 'Levar a Minutar'); assert.equal(s['5000006'].feito, false);
});

test('arquivo da distribuição: sem [VALIDAR] e com frentes conhecidas', () => {
  const d = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../', F.ARQ), 'utf8'));
  assert.ok(d.itens.length > 0);
  assert.ok(!/\[VALIDAR/.test(JSON.stringify(d)));
  d.itens.forEach(x => { assert.ok(['mono', 'outro', 'previo', 'tutela', 'sessao', 'triagem'].includes(x.frente)); assert.ok(['agravo', 'apelacao', 'triagem', 'sessao'].includes(x.aba)); });
});

test('página: faixa da força-tarefa no Controle de decisões', () => {
  const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  assert.match(h, /<section id="ft" class="ft" hidden/);
  assert.match(h, /function ftPintar\(MO\)/);
  assert.match(h, /S\.ft=d\.ft\|\|null/);
  assert.match(h, /#v-pauta:not\(\.mono\) #ft\{display:none!important\}/);
  /* a página inteira vira a força-tarefa: a lista antiga só na aba Registradas */
  assert.match(h, /#v-pauta\.mono\.ft-on \.pt-corpo/);
  assert.match(h, /data-ft-fr=\\?"reg/);
});
