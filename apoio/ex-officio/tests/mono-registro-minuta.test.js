'use strict';
/* 0.81 · Monocráticas = registro do efetivamente feito: registrar a minuta vincula ao processo triado para monocrática
   ou move o processo para monocrática (destino anterior guardado); quem registra é o minutante, salvo designação do gestor */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const API = path.resolve(__dirname, '../api');
const FICHA = require(path.join(API, '_ficha')), M = require(path.join(API, '_mono'));

function simula(reg) {
  const antes = FICHA.gravar;
  FICHA.gravar = async (cnj, mud, msg, extra, u) => {
    const r = JSON.parse(JSON.stringify(reg)), a = JSON.parse(JSON.stringify(reg)), patch = mud(r), out = [];
    Object.keys(patch).forEach(sec => { r[sec] = r[sec] || {}; Object.keys(patch[sec]).forEach(k => { if (r[sec][k] !== patch[sec][k]) { r[sec][k] = patch[sec][k]; out.push(sec + '.' + k); } }); });
    if (extra) extra(r, out, a);
    return { r, out };
  };
  return () => { FICHA.gravar = antes; };
}

test('triado para monocrática: a minuta se vincula, sem mexer no destino', async () => {
  const volta = simula({ processo: '5000001-11.2024.4.03.6000', producao: { Destino: 'Monocrática' }, controles: { 'Monocrática - Origem da indicação': 'Triagem (Ab Initio)' }, triagem: {} });
  try {
    const r = await M.gravarMono('5000001-11.2024.4.03.6000', { registroMinuta: true, tipoAto: 'Decisão terminativa' }, 'GIOVANA', false);
    assert.equal(r.vinculo, 'triado');
    assert.equal(r.item.mono, true);
    assert.equal(r.item.servidor, 'GIOVANA');
    assert.match(r.item.dataMinuta, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(r.item.origemIndicacao, 'Triagem (Ab Initio)');
  } finally { volta(); }
});

test('sem triagem para monocrática: o processo passa a monocrática e guarda o destino anterior', async () => {
  const volta = simula({ processo: '5000002-11.2024.4.03.6000', producao: { Destino: 'Sessão' }, controles: {}, triagem: {} });
  try {
    const r = await M.gravarMono('5000002-11.2024.4.03.6000', { registroMinuta: true, dataMinuta: '2026-12-10' }, 'RENATO', false);
    assert.equal(r.vinculo, 'movido'); assert.equal(r.destinoAntes, 'Sessão');
    assert.equal(r.item.mono, true); assert.equal(r.item.dataMinuta, '2026-12-10');
    assert.equal(r.item.origemIndicacao, 'Registro de minuta'); assert.equal(r.item.destinoAnterior, 'Sessão');
  } finally { volta(); }
});

test('minutante já designado não é trocado por quem registra (só o gestor designa)', async () => {
  const volta = simula({ processo: '5000003-11.2024.4.03.6000', producao: { Destino: 'Monocrática', SERVIDOR: 'SALAH' }, controles: {}, triagem: {} });
  try {
    const r = await M.gravarMono('5000003-11.2024.4.03.6000', { registroMinuta: true }, 'VANILDA', false);
    assert.equal(r.item.servidor, 'SALAH');
  } finally { volta(); }
});

test('página: Monocráticas só com minuta registrada; fila de urgências virou a seção 01 do Monitoramento', () => {
  const h = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  assert.match(h, /T\.filter\(function\(i\)\{return i\.mono&&!!i\.dataMinuta;\}\)/);
  assert.match(h, /<b>Registrar minuta<\/b>/);
  assert.match(h, /registroMinuta:true/);
  assert.match(h, /CTRLT=\['urgencias','metas','sobr','sens'\]/);
  assert.match(h, /id="ctl-urgencias"/);
  assert.match(h, /function carregarUrgT\(/);
  assert.match(h, /if\(v==='urg'\)v='urgencias';/);
});
