'use strict';
/* Planilha Google › aba Triagem (0.80): linhas do acervo a triar e gravação das células editáveis na ficha */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const API = path.resolve(__dirname, '../api');
const L = require(path.join(API, '_lib')), FICHA = require(path.join(API, '_ficha'));
const P = require(path.join(API, '_planilha'));

test('Triagem: a triar entra, urgência ativa primeiro, triado antigo sai', async () => {
  const antes = L.lerGrande, hoje = new Date().toISOString().slice(0, 10);
  L.lerGrande = async rel => ({ txt: JSON.stringify(rel === 'acervo/fonte.json' ? { registros: [
    { processo: '5000001-11.2026.4.03.6000', classe_judicial: 'ApCiv', Assunto: 'Saúde', tarefa_atual: 'Triagem de Gabinete', data_entrada_tarefa: '01/12/2026', polo_ativo: 'A', polo_passivo: 'União' },
    { processo: '5000002-22.2026.4.03.6000', classe_judicial: 'AI', Assunto: 'Medicamento', tarefa_atual: 'Triagem de Gabinete', data_entrada_tarefa: '05/12/2026' },
    { processo: '5000003-33.2026.4.03.6000', classe_judicial: 'ApCiv', tarefa_atual: 'Triagem de Gabinete' },
    { processo: '5000004-44.2026.4.03.6000', tarefa_atual: '[SU] Sobrestado' }] } : { registros: [
    { processo: '5000002-22.2026.4.03.6000', triagem: { 'Urgência': 'Tutela de urgência', 'Urgência - Apreciação': 'Pendente · não apreciada' } },
    { processo: '5000003-33.2026.4.03.6000', triagem: { 'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-01-01' } }] }) });
  try {
    const t = await P.lerTriagem();
    assert.equal(t.cab[0], 'Processo');
    assert.deepEqual(t.linhas.map(l => l[0]), ['5000002-22.2026.4.03.6000', '5000001-11.2026.4.03.6000']);
    assert.equal(t.linhas[0][8], 'Tutela de urgência · Pendente · não apreciada');
    assert.equal(t.linhas[1][6], 'A triar');
  } finally { L.lerGrande = antes; }
});

test('Triagem: Situação, Destino, Responsável e Observações vão para a ficha; valor fora da lista é recusado', async () => {
  const antes = FICHA.gravar; let visto = null;
  FICHA.gravar = async (cnj, mud) => { visto = { cnj, mud }; return { out: ['x'] }; };
  try {
    const r = await P.gravarTri('5000001-11.2026.4.03.6000', { 'Situação': 'Triado', 'Destino': 'Monocrática', 'Responsável': 'GIOVANA', 'Classe': 'mudou' });
    assert.equal(r.ok, true);
    assert.deepEqual(visto.mud, { triagem: { 'Status da triagem': 'Triado' }, producao: { Destino: 'Monocrática' }, origem: { 'Responsável': 'GIOVANA' } });
    const e = await P.gravarTri('5000001-11.2026.4.03.6000', { 'Destino': 'Qualquer' });
    assert.match(e.erro, /Destino: use Sessão, Monocrática, Outro destino/);
  } finally { FICHA.gravar = antes; }
});
