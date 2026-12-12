/* 12/12/2026 (pedido do gestor) · cores das etapas e dos pronunciamentos, registradas no vocabulário único e usadas
   na HERO (destaque do prontuário pelo pronunciamento), na ficha do processo e nas regras gerais do Caput */
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const R = p => fs.readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');

test('vocabulário único: cores das etapas e dos pronunciamentos, com os sinônimos dos valores antigos', () => {
  const V = require(path.resolve(__dirname, '../../../padrao/vocabulario.js'));
  assert.equal(V.cor('minuta').cor, '#6c66d8');
  assert.equal(V.cor('revisao').cor, '#6687d8');
  assert.equal(V.cor('Decisão monocrática (art. 932)').cor, '#3360b4');
  assert.equal(V.cor('Decisão de urgência').cor, '#3391b4', 'a de urgência é interlocutória');
  assert.equal(V.cor('Despacho').cor, '#33b4a3');
  assert.equal(V.cor('Acórdão').cor, '#33b46d');
  ['Decisão interlocutória', 'Despacho', 'Acórdão'].forEach(k => assert.ok(V.cor(k).texto && V.cor(k).noturno && V.cor(k).claro, k));
  for (const f of ['extensao/vocabulario.js', 'apoio/ex-officio/api/_vocabulario.js']) assert.equal(R(f), R('padrao/vocabulario.js'), f + ' igual ao padrão');
});

test('HERO, ficha e regras gerais usam as cores registradas', () => {
  const g = R('extensao/gabinete.js'), css = R('extensao/hero-design.css');
  assert.match(g, /function hpPrClasse\(\)/); assert.match(g, /'<div class="hp'\+hpPrClasse\(\)\+'">'/);
  for (const k of ['term', 'inter', 'desp', 'ac']) assert.match(css, new RegExp('#gab \\.hp\\.hp-pr-' + k + '\\{--hp-acc:'));
  assert.match(css, /#gab\{--k-min:#6c66d8!important/);
  const fx = R('padrao/ficha-dialogo.js');
  assert.match(fx, /function fxPron\(\)/); assert.match(fx, /window\.VOC, c = V0 && V0\.cor \? V0\.cor\(k\)/);
  assert.match(R('caput/assets/js/regras-gerais.js'), /function cores\(\)/);
});
