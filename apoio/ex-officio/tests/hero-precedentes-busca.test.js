'use strict';
/* 0.82.13 · precedentes relacionados na HERO: busca mais fina (percentual, lei e súmula como palavras; detalhamento do caso; temas citados; desempate por classe, curado e data) */
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
global.Muta = { SITE: 'x' }; global.window = { Muta: global.Muta }; global.document = { dispatchEvent() {} };
require(path.resolve(__dirname, '../../../extensao/precedentes.js'));
const P = global.window.MutaPrecedentes;
function corpus(L) { const C = L.map(r => Object.assign({ cur: 1, c: 'ApCiv', d: '2026-11-01', r: '', as: '' }, r, { q: P._txt([r.as || '', r.tx]), t: P.temas(r.tx) }));
  const IX = Object.create(null); C.forEach((x, i) => { const vi = {}; x.q.split(' ').forEach(t => { if (t.length < 5 || vi[t]) return; vi[t] = 1; (IX[t] || (IX[t] = [])).push(i); }); }); C.ix = IX; return C; }
test('percentual e lei contam como palavras; o detalhamento do caso afina; o próprio processo fica de fora', () => {
  const C = corpus([
    { n: '1111111-11.2024.4.03.6000', tx: 'Cumprimento individual de sentença coletiva. Reajuste de 28,86% (Lei 8.622/1993). Ilegitimidade ativa.' },
    { n: '2222222-22.2024.4.03.6000', tx: 'Reajuste de 3,17%. Servidor público. Lei 10.698/2003.' },
    { n: '3333333-33.2024.4.03.6000', tx: 'Execução fiscal. Prescrição intercorrente. Súmula 314/STJ.' },
    { n: '5011285-48.2025.4.03.6000', tx: 'Reajuste de 28,86%. Lei 8.622/1993. Ilegitimidade ativa.' }]);
  const L = P.relacionados({ cnj: '5011285-48.2025.4.03.6000', assunto: 'Reajuste 28,86%', subassuntos: 'Índice de 28,86% Lei 8.622/1993', especificidades: 'cumprimento individual · ilegitimidade ativa', questoes: '', classe: 'ApCiv' }, C);
  assert.equal(L[0].r.n, '1111111-11.2024.4.03.6000');
  assert.ok(!L.some(x => x.r.n === '5011285-48.2025.4.03.6000'));
  assert.ok(!L.some(x => x.r.n === '3333333-33.2024.4.03.6000'));
  assert.ok(L[0].mot.some(m => /em comum/.test(m)));
});
test('súmula citada nos autos também liga o julgado', () => {
  const C = corpus([{ n: '3333333-33.2024.4.03.6000', tx: 'Execução fiscal. Prescrição intercorrente. Súmula 314/STJ.' }, { n: '4444444-44.2024.4.03.6000', tx: 'Honorários recursais.' }]);
  const L = P.relacionados({ cnj: '1', assunto: 'Execução fiscal', subassuntos: '', questoes: '', temasCitados: 'Súmula 314/STJ' }, C);
  assert.equal(L[0].r.n, '3333333-33.2024.4.03.6000'); assert.ok(L[0].mot.some(m => /Súmula 314/.test(m)));
});
