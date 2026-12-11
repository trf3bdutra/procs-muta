'use strict';
/* Regra de 11/12/2026: a urgência só integra as Notificações, e só a do processo que chega com ela ativa daí em diante */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.resolve(__dirname, '../../..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

test('base das urgências anteriores e filtro', async () => {
  const B = JSON.parse(ler('apoio/urgencias-base.json'));
  assert.ok(B.cnjs.length > 0 && B.cnjs.every(c => /^\d{20}$/.test(c)));
  const L = require(path.join(raiz, 'apoio/ex-officio/api/_lib')), antes = L.lerJson;
  L.lerJson = async () => ({ dados: { cnjs: ['50000011120244036000'] } });
  try {
    const U = require(path.join(raiz, 'apoio/ex-officio/api/_urgbase'));
    const avisa = await U.filtro();
    assert.equal(avisa('5000001-11.2024.4.03.6000'), false);
    assert.equal(avisa('5000002-11.2024.4.03.6000'), true);
  } finally { L.lerJson = antes; }
});

test('urgência anterior não alerta nem vira selo na lista do PJe', () => {
  const ctx = { window: {}, document: { addEventListener() {} }, chrome: undefined };
  vm.createContext(ctx); vm.runInContext(ler('extensao/etiquetas.js'), ctx);
  assert.match(ler('extensao/etiquetas.js'), /r\.urgPend = !r\.urgAnterior && /);
  assert.match(ler('apoio/ex-officio/api/_ficha.js'), /urgAnterior: urgAnt\.has\(k\)/);
});

test('sem aba Urgências, sem diligência e sem entrega de urgência; notificação só da urgência nova', () => {
  assert.match(ler('extensao/gestao.js'), /\[urg, false\]/);
  assert.match(ler('extensao/prontuario.js'), /if\(NOMES\[i\]==='urg'\)i=NOMES\.indexOf\('del'\)/);
  assert.match(ler('apoio/ex-officio/api/pendencias.js'), /const SEM_CARTAO_URG = true;/);
  assert.match(ler('apoio/ex-officio/api/pendencias.js'), /t\.origem === 'urgencia' && !t\.excluida\) \{ t\.excluida = true;/);
  assert.match(ler('apoio/ex-officio/api/_entregas.js'), /if \(false && pedido/);
  assert.match(ler('apoio/ex-officio/api/_cmt.js'), /urgAvisa\(i\.cnj\) \? c0 : Object\.assign\(\{\}, c0, \{ urgTipo: '' \}\)/);
});
