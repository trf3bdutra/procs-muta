'use strict';
/* ?ficha=<CNJ>: o botão Ficha da HERO (gabinete.js › hpFichaDialogo) abre o Ex Officio com o diálogo padrão da ficha do processo */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = f => fs.readFileSync(path.resolve(__dirname, '../../..', f), 'utf8');
test('site abre a ficha pelo endereço e a HERO aponta para ele', () => {
  const h = R('apoio/ex-officio/index.html'), g = R('extensao/gabinete.js');
  assert.match(h, /P\.dados=null;vista\(rotaHash\(\)\);fichaPorEndereco\(\);/);
  assert.match(h, /function fichaPorEndereco\(\)\{[\s\S]*?searchParams\.delete\('ficha'\)[\s\S]*?CMTFicha\.abrir\(q,/);
  assert.match(g, /'\/compendio\/\?ficha=':'\/\?ficha='\)\+encodeURIComponent\(c\)/); /* 1/1/2027: servidores (soCompendio) abrem a ficha no Compendium */
  assert.ok(!fs.existsSync(path.resolve(__dirname, '../../../extensao/padrao-ficha-dialogo.js')));
});
