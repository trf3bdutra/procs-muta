'use strict';
/* HERO · versão do Desembargador (0.90.7): rodapé enxuto, ficha compacta só leitura, Urgências e Acervo. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', '..', '..');
const ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');

test('painel.html carrega o módulo e tem as abas Urgências e Acervo', () => {
  const h = ler('extensao/painel.html');
  assert.match(h, /id="tab-urgd"/); assert.match(h, /id="tab-acd"/);
  assert.match(h, /id="urgd-app"/); assert.match(h, /id="acd-app"/);
  assert.ok(h.indexOf('src="desembargador.js"') > h.indexOf('src="painel-gabinete.js"'));
});

test('o rodapé do Desembargador tira só Autos, Repertório, Calendário e Monitoramento', () => {
  const c = ler('extensao/hero-design.css');
  const r = /html\[data-hero-des\] #tab-autos,[^{]*\{display:none!important\}/.exec(c);
  assert.ok(r, 'regra de ocultação');
  for (const id of ['tab-autos', 'tab-acervo', 'tab-gab', 'tab-mon']) assert.match(r[0], new RegExp('#' + id + '\\b'));
  for (const id of ['tab-min', 'tab-cl', 'tab-dil', 'tab-pront']) assert.doesNotMatch(r[0], new RegExp('#' + id + '\\b'));
  assert.match(c, /html:not\(\[data-hero-des\]\) #tab-urgd/);
});

test('ficha compacta: só o que está preenchido, sem edição', () => {
  const g = ler('extensao/gabinete.js');
  assert.match(g, /function hpFichaDes\(\)/);
  assert.match(g, /MutaDes\.ativo\(\)\)\{G\.hpAutos=false;return/);
  const f = g.slice(g.indexOf('function hpFichaDes()'), g.indexOf('function hpFichaDes()') + 1200);
  assert.doesNotMatch(f, /<input|<select|<textarea|data-hp-ed/);
  const fn = new Function('S', 'esc', 'V', 'G', g.slice(g.indexOf('var HP_DES_FORA'), g.indexOf('function hpRender(')) + 'return {hpFichaDes:hpFichaDes,hpDesValor:hpDesValor};');
  const S = (v) => String(v == null ? '' : v).trim(), esc = (v) => String(v == null ? '' : v).replace(/</g, '&lt;');
  const dados = { triagem: { A: 'x', B: '', C: '2026-12-05', T: '[{"Tipo":"Apelação","ID":"123"}]' } };
  const G = { F: { abas: [{ aba: 'Triagem', grupos: [{ grupo: 'G1', campos: [{ rotulo: 'A', chave: 'A', secao: 'triagem' }, { rotulo: 'B', chave: 'B', secao: 'triagem' }, { rotulo: 'C', chave: 'C', secao: 'triagem', tipo: 'data' }, { rotulo: 'T', chave: 'T', secao: 'triagem', tipo: 'tabela' }] }, { grupo: 'Registro no acervo', campos: [{ rotulo: 'A', chave: 'A', secao: 'triagem' }] }] }] } };
  const o = fn(S, esc, (s, k) => (dados[s] || {})[k], G).hpFichaDes();
  assert.match(o, /<dt>A<\/dt><dd>x<\/dd>/);
  assert.doesNotMatch(o, /<dt>B<\/dt>/);
  assert.match(o, /05\/12\/2026/);
  assert.match(o, /<i>Tipo<\/i> Apelação/);
  assert.doesNotMatch(o, /Registro no acervo/);
});

test('Urgências e Acervo: fases, terminativas e perfil do mês', () => {
  const d = ler('extensao/desembargador.js');
  assert.match(d, /\/api\/painel\?cmt=1/);
  assert.match(d, /\/api\/pauta\?fontes=1&objetos=1/);
  for (const f of ['Chegou', 'Em minuta', 'Revisão', 'Para assinar']) assert.ok(d.includes("'" + f + "'"), f);
  assert.match(d, /Decisões <em>terminativas\.<\/em>/);
  assert.match(d, /Perfil de entrada/);
  assert.match(d, /MutaPerfil\.nivel\(\) === 'desembargador'/);
});

test('API: urgências com classe e assunto; saídas com o ato', () => {
  assert.match(ler('apoio/ex-officio/api/_cmt.js'), /urgencias\.forEach\(x => \{ const a =/);
  const f = ler('apoio/ex-officio/api/_fontes.js');
  assert.match(f, /ato: S\(p\['Mono - Tipo de ato'\]\)/);
  assert.match(f, /ent\.slice\(0, 1500\)/);
});

test('CSS do Gabinete copiado sem quebrar seletores com :is()', () => {
  const c = ler('extensao/hero-design.css');
  assert.doesNotMatch(c, /#urgd-app :is\(\.[\w-]+,#acd-app/);
  assert.match(c, /:is\(#panel-urgd,#panel-acd\)\{--gb-p:/);
});
