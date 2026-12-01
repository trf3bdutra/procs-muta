'use strict';
/* Cortex: controle das minutas da sessão e texto do precedente do Relator usado como modelo (Modelo × minuta). */
const { test } = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const ROOT = path.resolve(__dirname, '../../..');
const apiDir = path.join(ROOT, 'apoio/ex-officio/api');
const libPath = require.resolve(path.join(apiDir, '_lib.js'));
const cmtPath = require.resolve(path.join(apiDir, '_cmt.js'));
const apiPath = require.resolve(path.join(apiDir, '_lote.js'));

const P = '5003166-35.2024.4.03.6000', X = P.slice(0, 10), Q = '5000001-01.2026.4.03.6000', Y = Q.slice(0, 10);
const MIN = 'acervo/minutas/acorrigir/' + X + '.json', VER = v => 'acervo/minutas/acorrigir/versoes/' + X + '/' + v + '.json';

function ambiente() {
  const data = {
    'acervo/sessoes/calendario.json': { sessoes: [{ date: '2026-11-30', nome: 'Sessão 30/11', processos: 2, publicada: true }] },
    'acervo/sessoes/2026-11-30.json': { itens: [
      { cnj: P, item: 72, classe: 'ApelRemNec', assunto: 'IRPJ', partes: 'SITREL x União', dataMinuta: '2026-11-10', dataCorrecao: '2026-11-20', ctl: {} },
      { cnj: Q, item: 80, classe: 'ApCiv', assunto: 'Outro', partes: 'Maria x União', ctl: {} }] },
    'acervo/lotes/acorrigir.json': { schema: 'gabcmt.lote', id: 'acorrigir', titulo: 'A corrigir', tipo: 'avulso', sessoes: ['2026-11-30'], grupos: [], colunas: [],
      itens: [{ sessao: '2026-11-30', item: 72, processo: P, minuta: true }, { sessao: '2026-11-30', item: 80, processo: Q, minuta: false }] },
    [MIN]: { schema: 'gabcmt.minuta', versao: '1', lote: 'acorrigir', processo: P, sessao: '2026-11-30', item: '72', origem: 'Copiada do editor do PJe em 21/11/2026',
      atualizado_em: '2026-11-21', secoes: { relatorio: ['Trata-se de apelação.', 'É o relatório.'], voto: ['Senhores Desembargadores, nego provimento.', 'É como voto.'], ementa: ['DIREITO TRIBUTÁRIO.'], acordao: [] } }
  };
  let shaN = 0; const shas = {};
  const commits = [];
  const mock = {
    quem: req => req.headers && req.headers.usuario || null,
    gestor: u => u === 'Bruno',
    acessos: async u => ({ perfil: u === 'CM' ? 'desembargador' : 'equipe' }),
    gh: async () => [],
    lerJson: async p => {
      if (!Object.prototype.hasOwnProperty.call(data, p)) throw Object.assign(new Error('Não encontrado'), { status: 404 });
      return { dados: JSON.parse(JSON.stringify(data[p])), sha: shas[p] || 's0' };
    },
    gravarJson: async (p, body) => { data[p] = JSON.parse(JSON.stringify(body)); shas[p] = 's' + (++shaN); return {}; },
    commitArquivos: async (arqs, msg) => {
      for (const f of arqs) if (f.sha && f.sha !== (shas[f.path] || 's0')) throw Object.assign(new Error('mudou'), { status: 409 });
      for (const f of arqs) { data[f.path] = JSON.parse(f.txt); shas[f.path] = 's' + (++shaN); }
      commits.push({ msg, paths: arqs.map(f => f.path) });
    }
  };
  return { data, mock, commits };
}
async function comHandler(amb, fn) {
  const saved = [libPath, cmtPath, apiPath].map(p => require.cache[p]);
  require.cache[libPath] = { id: libPath, filename: libPath, exports: amb.mock, loaded: true };
  require.cache[cmtPath] = { id: cmtPath, filename: cmtPath, exports: { porChave: () => false }, loaded: true };
  delete require.cache[apiPath];
  const handler = require(apiPath);
  const run = async (method, query = {}, body = {}, usuario = 'Bruno') => {
    const out = { code: 200, body: null, setHeader() {}, status(n) { this.code = n; return this; }, json(x) { this.body = x; return this; } };
    await handler({ method, query: Object.assign({ lote: '1' }, query), body, headers: usuario ? { usuario } : {} }, out);
    return out;
  };
  try { await fn(run); }
  finally { [libPath, cmtPath, apiPath].forEach((p, i) => { if (saved[i]) require.cache[p] = saved[i]; else delete require.cache[p]; }); }
}

test('controle e paradigma: equipe lê, relator não, entradas inválidas recusadas', async () => {
  const amb = ambiente();
  amb.data['acervo/controle/minutas/2026-11-30.json'] = { schema: 'gabcmt.controle-minutas', sessao: '2026-11-30', itens: [{ item: '72', processo: P, literal: { voto: 91, ementa: 80 }, paradigmas: [{ processo: '5006015-77.2024' }] }] };
  amb.data['acervo/controle/paradigmas/5006015-77.2024.json'] = { processo: '5006015-77.2024', secoes: { voto: ['Senhores Desembargadores, o texto do Relator.'] } };
  await comHandler(amb, async run => {
    let r = await run('GET', { controle: '2026-11-30' });
    assert.equal(r.code, 200); assert.equal(r.body.itens[0].literal.voto, 91);
    r = await run('GET', { controle: '2026-12-01' });
    assert.equal(r.code, 200); assert.deepEqual(r.body.itens, []);
    r = await run('GET', { controle: '../x' }); assert.equal(r.code, 400);
    r = await run('GET', { paradigma: '5006015-77.2024' });
    assert.equal(r.code, 200); assert.match(r.body.secoes.voto[0], /texto do Relator/);
    r = await run('GET', { paradigma: '5006015-77.2024/../../x' }); assert.equal(r.code, 400);
    r = await run('GET', { paradigma: '5000000-00.2020' }); assert.equal(r.code, 404);
    r = await run('GET', { controle: '2026-11-30' }, {}, 'CM'); assert.equal(r.code, 403);
    r = await run('GET', { paradigma: '5006015-77.2024' }, {}, 'CM'); assert.equal(r.code, 403);
  });
});

test('Cortex: aba Controle e Modelo × minuta estão na página', () => {
  const h = fs.readFileSync(path.join(ROOT, 'apoio/ex-officio/lotes/previa.html'), 'utf8');
  assert.match(h, /function controleHtml\(/);
  assert.match(h, /data-aba="controle"/);
  assert.match(h, /id="cmp-mod"/);
  assert.match(h, /async function compararModelo\(/);
  assert.match(h, /controle='\+d/);
});
