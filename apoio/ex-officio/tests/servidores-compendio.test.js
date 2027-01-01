'use strict';
/* 1/1/2027 (pedido do gestor): servidores só com o Compendium e a HERO; o Desembargador entra pelo nome "Dr. Carlos Muta", com senha própria, e vai ao painel dele */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../../..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
function lib(env) { const k = require.resolve('../api/_lib.js'); delete require.cache[k]; const old = {}; for (const [a, v] of Object.entries(env)) { old[a] = process.env[a]; if (v == null) delete process.env[a]; else process.env[a] = v; }
  const L = require('../api/_lib.js'); return { L, volta() { for (const [a, v] of Object.entries(old)) { if (v == null) delete process.env[a]; else process.env[a] = v; } } }; }
test('login do Desembargador: no topo da tela de entrada, senha exclusiva, sessão do perfil CM', () => {
  const { L, volta } = lib({ CMT_USERS_JSON: JSON.stringify({ Bruno: 'b1', CM: 'c1', Giovana: 'g1' }), CMT_SENHA_DESEMBARGADOR: 'senha-do-des', CMT_CONTA_DESEMBARGADOR: null });
  try {
    assert.deepEqual(L.entrada(), ['Dr. Carlos Muta', 'Bruno', 'Giovana'], 'o Desembargador primeiro, sem repetir a conta CM');
    assert.deepEqual(L.equipe(), ['Bruno', 'CM', 'Giovana'], 'a lista da equipe (designações, avisos) não muda');
    assert.equal(L.conferir('Dr. Carlos Muta', 'senha-do-des'), 'CM');
    assert.equal(L.conferir('dr. carlos muta', 'senha-do-des'), 'CM');
    assert.equal(L.conferir('Dr. Carlos Muta', 'c1'), null, 'só a senha exclusiva');
    assert.equal(L.conferir('Dr. Carlos Muta', ''), null);
    assert.equal(L.conferir('Giovana', 'g1'), 'Giovana');
  } finally { volta(); }
  const sem = lib({ CMT_USERS_JSON: JSON.stringify({ Bruno: 'b1', CM: 'c1' }), CMT_SENHA_DESEMBARGADOR: null });
  try { assert.deepEqual(sem.L.entrada(), ['Bruno', 'CM'], 'sem a senha configurada, a opção não aparece'); assert.equal(sem.L.conferir('Dr. Carlos Muta', ''), null); } finally { sem.volta(); }
});
test('servidores só com o Compendium e a HERO, sem apagar nada', () => {
  const a = JSON.parse(ler('apoio/acessos.json')); assert.equal(a.soCompendio.ativo, true);
  assert.match(ler('apoio/ex-officio/api/_lib.js'), /soCompendio: [^\n]*!gestor\(usuario\)/);
  const lg = ler('apoio/ex-officio/api/login.js'); assert.equal((lg.match(/soCompendio: !!a?c?\.soCompendio/g) || []).length, 2, 'GET e POST do login');
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /function soCompIr\(j\)\{[\s\S]*?'\/cmt\/':'\/compendio\/'/);
  assert.equal((h.match(/if\(soCompIr\(j\)\)return;/g) || []).length, 2, 'depois do login e na volta com sessão');
  assert.match(h, /var L=j\.entrada\|\|j\.equipe\|\|\[\],DES=j\.desembargador/);
  const hd = ler('apoio/amicus/header.py'); assert.ok(hd.includes('W.CMTFichaCompendio=abrir') && hd.includes('/caput/assets/js/cmt-ficha.js') && hd.includes("if(j.soCompendio)semOffice()"));
  const p = ler('extensao/perfil.js'), gst = ler('extensao/gestao.js'), css = ler('extensao/hero-design.css');
  assert.ok(p.includes('soCompendio: soCompendio') && p.includes('h.dataset.heroSocomp'));
  assert.ok(gst.includes('MutaPerfil.soCompendio()') && css.includes('html[data-hero-socomp] #tab-pauta'));
});
