'use strict';
/* 0.82 · painel lateral da Pauta e das Monocráticas como a HERO: abas Acompanhamento · Caso · Triagem · Produção, Notas sobre o caso no
   rodapé do cartão (detalhamento, síntese fática, síntese processual e anotações) e a mesma busca de precedentes (na aba Caso) */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
test('abas e rodapé das notas', () => {
  assert.match(h, /var PRT_ABAS=\[\['Caso',[^\]]*\],\['Triagem',\/Regularidade\/\],\['Julgamento',\/Julgamento\/\]\];/);
  assert.match(h, /function pm2Rod\(it\)\{/);
  assert.match(h, /bl\('detalhamento','Detalhamento do caso'[\s\S]*bl\('sintese','Síntese fática'[\s\S]*bl\('sinteseProc','Síntese processual'[\s\S]*notasBloco\(it\)/);
  assert.match(h, /pill\('corretor','Correção'\)\+'<\/div>'\+pm2Rod\(it\)/);
  assert.doesNotMatch(h, /sinalizacoes\(it,c,PL,auto\)\+\n\s*notasBloco\(it\)\+/);
  assert.doesNotMatch(h, /f\('Síntese fática',tl\('sintese'/);
});
test('busca de precedentes, sem indicador no cabeçalho', () => {
  /* precedentes só na aba Caso, sem indicador no cabeçalho; tipo de julgamento abreviado na etiqueta dupla */
  assert.doesNotMatch(h, /data-pm-prec/);
  assert.match(h, /function pm2TjAbrev\(t\)/);
  assert.match(h, /function precMarcas\(t\)/);
  assert.match(h, /mot\.push\('em comum: '\+tw\.join\(', '\)\)/);
  assert.ok(require('../api/_ficha.js').doCartao({}, { sinteseProc: 'Sentença de improcedência' }).triagem['Síntese Processual'] === 'Sentença de improcedência');
});
test('Triagem e Produção mantêm a linha nos campos curtos', () => {
  assert.match(h, /\.prt-p:is\(\[data-prt-p="2"\],\[data-prt-p="3"\]\) \.f:has\(>\.v\):not\(:has\(textarea,\.lvw,\.sgx>button:nth-child\(3\)/);
  assert.match(h, /grid-template-columns:112px minmax\(0,1fr\);align-items:start/);
});
test('Triagem e Produção: mais de 4 opções viram menu', () => {
  assert.match(h, /lim=pn&&\/\^\[23\]\$\/\.test\(pn\.getAttribute\('data-prt-p'\)\|\|''\)\?4:8;\n  if\(!O\.length\|\|O\.length>lim\)return;/);
});
