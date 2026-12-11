'use strict';
/* HERO · Repertório: com busca digitada, o universo "relacionados ao processo" só ordena, não zera os achados */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.resolve(__dirname, '../../..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

test('rank: sem contexto do processo, a busca devolve os achados; sem busca, nada de "relacionados"', () => {
  const ctx = { window: {}, document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null }, Muta: { SITE: '' } };
  vm.createContext(ctx); vm.runInContext(ler('extensao/fontes.js'), ctx);
  const F = ctx.window.MutaFontes, L = [{ e: 'aposentadoria especial' }, { e: 'medicamento' }], tx = x => x.e;
  assert.equal(F.rank(L, 'proc', tx, '').length, 0);
  assert.equal(F.rank(L, 'proc', tx, 'aposentadoria').length, 2);
  assert.equal(F.rank(L, 'todos', tx, '').length, 2);
});

test('rank recebe a busca no Ementário, nos Modelos e nos Parágrafos', () => {
  assert.match(ler('extensao/ementario.js'), /join\(' '\);\},q\);V\.rel=true;/);
  assert.match(ler('extensao/ementario.js'), /modo,gr\.tx,q\)/);
  assert.match(ler('extensao/modelos-hero.js'), /MutaFontes\.rank\(L,modo,tx,q\)/);
  assert.match(ler('extensao/paragrafos.js'), /join\(' '\);\},P\.q\);/);
});
