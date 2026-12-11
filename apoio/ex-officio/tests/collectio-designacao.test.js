'use strict';
/* Designação (minutante e corretor) nas coleções vem da pauta. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../api/_lib');
const API = require('../api/_lote');

const futura = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
const passada = '2026-01-10';
function sessoesFalsas(mapa) {
  const orig = L.lerJson;
  L.lerJson = async rel => {
    if (rel === 'acervo/sessoes/calendario.json') return { dados: { sessoes: Object.keys(mapa).map(d => ({ date: d, processos: mapa[d].length, publicada: true })) } };
    const m = /sessoes\/(\d{4}-\d{2}-\d{2})\.json$/.exec(rel);
    if (m && mapa[m[1]]) return { dados: { itens: mapa[m[1]] } };
    const e = new Error('404'); e.status = 404; throw e;
  };
  return () => { L.lerJson = orig; };
}

test('lote de pauta: a designação da pauta substitui a cópia do lote e guarda a anterior', async () => {
  const volta = sessoesFalsas({ [futura]: [{ cnj: '5001206-92.2025.4.03.6005', item: '40', servidor: 'José', corretor: 'Vanilda',
    ctl: { historicoDesignacoes: [{ em: '2026-11-20T21:00:00Z', por: 'Bruno', alteracoes: [{ papel: 'minuta', de: 'Victor', para: 'José' }] }] } }] });
  try {
    const lote = { id: 't', sessoes: [futura], itens: [{ sessao: futura, item: 40, processo: '5001206-92.2025.4.03.6005', equipe: { minuta: 'Victor', correcao: 'Vanilda', situacao: 'A minutar' } }] };
    await API.anotar(lote);
    const e = lote.itens[0].equipe;
    assert.equal(e.minuta, 'José');
    assert.equal(e.correcao, 'Vanilda');
    assert.deepEqual(e.fonte, { sessao: futura, item: '40' });
    assert.deepEqual(e.copia_lote, { minuta: 'Victor', correcao: 'Vanilda' });
    assert.equal(e.historico.length, 1);
  } finally { volta(); }
});

test('lote de triagem: usa a pauta futura em que o processo está, nunca a já realizada', async () => {
  const volta = sessoesFalsas({
    [futura]: [{ cnj: '5000082-10.2026.4.03.0001', item: '3', servidor: 'Dalete', corretor: '—' }],
    [passada]: [{ cnj: '5000147-05.2026.4.03.0001', item: '9', servidor: 'Rodrigo', corretor: 'Bruno' }]
  });
  try {
    const lote = { id: 'adp-ai', sessoes: [], itens: [
      { sessao: '', item: 1, processo: '5000082-10.2026.4.03.0001', equipe: { minuta: '', correcao: '', situacao: 'A minutar' } },
      { sessao: '', item: 2, processo: '5000147-05.2026.4.03.0001', equipe: { minuta: '', correcao: '', situacao: 'A minutar' } }] };
    await API.anotar(lote);
    assert.equal(lote.itens[0].equipe.minuta, 'Dalete');
    assert.equal(lote.itens[0].equipe.correcao, '', 'travessão vira vazio');
    assert.equal(lote.itens[0].equipe.situacao, 'A minutar', 'situação não vem de pauta alheia ao lote');
    assert.equal(lote.itens[1].equipe.minuta, '', 'pauta passada não designa');
    assert.equal(lote.itens[1].equipe.fonte, undefined);
  } finally { volta(); }
});
