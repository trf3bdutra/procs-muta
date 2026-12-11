'use strict';
/* Cortex desativado em 11/12/2026 (pedido do gestor): minutas, versões, comparação, marca do PJe, troca de trechos, matriz
   construível e gestão de lotes por sessão saíram do sistema, com acervo/minutas. Este teste fixa o que fica e o que responde 410:
   - toda leitura ou gravação do Cortex devolve 410 com o motivo (extensão ou página antiga em cache);
   - a triagem do Caput e do Cognitio continua lendo e gravando as coleções (acervo/lotes);
   - a gravação segue exclusiva do gestor, e sem credencial nada passa (garantias que index-visibilidade conferia);
   - matriz de pauta já gravada em acervo/matrizes continua valendo na leitura;
   - o robô alimentar.py não sobrescreve mais 'Lote - Minuta' (virava "sem minuta no lote" sem a pasta). */
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '../../..');
const apiDir = path.join(ROOT, 'apoio/ex-officio/api');
const libPath = require.resolve(path.join(apiDir, '_lib.js'));
const cmtPath = require.resolve(path.join(apiDir, '_cmt.js'));
const pautaPath = require.resolve(path.join(apiDir, 'pauta.js'));
const apiPath = require.resolve(path.join(apiDir, '_lote.js'));

const P = '5003166-35.2024.4.03.6000', Q = '5000001-01.2026.4.03.6000';
const MX = 'acervo/matrizes/pauta-2026-11-30.json';

function ambiente() {
  const data = {
    'acervo/sessoes/calendario.json': { sessoes: [{ date: '2026-11-30', nome: 'Sessão 30/11', processos: 2, publicada: true }] },
    'acervo/sessoes/2026-11-30.json': { itens: [{ cnj: P, item: 72, classe: 'ApelRemNec', assunto: 'IRPJ', partes: 'A x União', ctl: {} },
      { cnj: Q, item: 80, classe: 'ApCiv', assunto: 'Outro', partes: 'B x União', ctl: {} }] },
    'acervo/lotes/tri-ap.json': { schema: 'gabcmt.lote', id: 'tri-ap', titulo: 'Triagem AP', tipo: 'triagem', sessoes: [], grupos: [], colunas: [],
      itens: [{ sessao: '', item: 1, processo: P, grupo: null, equipe: { minuta: '', correcao: '', situacao: 'A minutar' } }] },
    /* matriz gravada quando o Cortex existia: a leitura continua aplicando */
    [MX]: { grupos: [{ id: 'G1', rotulo: 'Crédito presumido provado', cor: '#2f6db5', resultado: 'Concessão mantida' }],
      colunas: [{ id: 'PRE', rotulo: 'Prescrição' }], itens: { [Q]: { grupo: 'G1', variacoes: ['PRE'], observacao: 'Ver a prescrição.' } },
      atualizado_em: '2026-11-28', por: 'Bruno' }
  };
  let shaN = 0; const shas = {}, gravados = [];
  const mock = {
    quem: req => req.headers && req.headers.usuario || null,
    gestor: u => u === 'Bruno',
    acessos: async u => ({ perfil: u === 'CM' ? 'desembargador' : 'equipe' }),
    quemConsulta: async () => null,
    gh: async () => Object.keys(data).filter(k => k.startsWith('acervo/lotes/')).map(k => ({ name: k.slice('acervo/lotes/'.length) })),
    lerJson: async p => {
      if (!Object.prototype.hasOwnProperty.call(data, p)) throw Object.assign(new Error('Não encontrado'), { status: 404 });
      return { dados: JSON.parse(JSON.stringify(data[p])), sha: shas[p] || 's0' };
    },
    gravarJson: async (p, body) => { data[p] = JSON.parse(JSON.stringify(body)); shas[p] = 's' + (++shaN); gravados.push(p); return {}; },
    commitArquivos: async (arqs) => { for (const f of arqs) { data[f.path] = JSON.parse(f.txt); shas[f.path] = 's' + (++shaN); gravados.push(f.path); } }
  };
  return { data, mock, gravados };
}
async function comHandler(amb, fn, { chave = false } = {}) {
  const paths = [libPath, cmtPath, pautaPath, apiPath], saved = paths.map(p => require.cache[p]);
  require.cache[libPath] = { id: libPath, filename: libPath, exports: amb.mock, loaded: true };
  require.cache[cmtPath] = { id: cmtPath, filename: cmtPath, exports: { porChave: () => chave }, loaded: true };
  require.cache[pautaPath] = { id: pautaPath, filename: pautaPath, exports: { gravarItem: async () => ({ status: 200, body: { ok: true } }) }, loaded: true };
  delete require.cache[apiPath];
  const handler = require(apiPath);
  const run = async (method, query = {}, body = {}, usuario = 'Bruno') => {
    const out = { code: 200, body: null, setHeader() {}, status(n) { this.code = n; return this; }, json(x) { this.body = x; return this; } };
    await handler({ method, query: Object.assign({ lote: '1' }, query), body, headers: usuario ? { usuario } : {} }, out);
    return out;
  };
  try { await fn(run); }
  finally { paths.forEach((p, i) => { if (saved[i]) require.cache[p] = saved[i]; else delete require.cache[p]; }); }
}

test('leituras do Cortex respondem 410 com o motivo', async () => {
  const amb = ambiente();
  await comHandler(amb, async run => {
    for (const q of [{ processo: P, minutas: '1' }, { id: 'tri-ap', minuta: P.slice(0, 10) }, { id: 'tri-ap', minuta: P.slice(0, 10), versoes: '1' },
      { id: 'tri-ap', minuta: P.slice(0, 10), versao: 'v2' }, { previa: '1', sessoes: '2026-11-30' }, { id: 'tri-ap', correspondencias: '1' }, { matriz: 'monocratica' }]) {
      const r = await run('GET', q);
      assert.equal(r.code, 410, JSON.stringify(q));
      assert.match(r.body.erro, /Cortex foi desativado/);
    }
  });
});

test('gravações do Cortex respondem 410, antes da trava do gestor (a equipe com extensão antiga entende o motivo)', async () => {
  const amb = ambiente();
  await comHandler(amb, async run => {
    for (const acao of ['minuta-pje', 'minuta-versao', 'minuta-vigente', 'minuta-criar', 'substituir', 'matriz', 'criar-selecao',
      'criar', 'sessoes', 'editar', 'visivel', 'lote-visivel', 'visibilidade-lote']) {
      for (const usuario of ['Bruno', 'Vanilda']) {
        const r = await run('POST', {}, { acao, id: 'tri-ap', processo: P }, usuario);
        assert.equal(r.code, 410, acao + ' · ' + usuario);
      }
    }
    assert.equal(amb.gravados.length, 0, 'nada se grava');
  });
});

test('a triagem continua lendo as coleções e a indexação por processo', async () => {
  const amb = ambiente();
  await comHandler(amb, async run => {
    const lista = await run('GET');
    assert.equal(lista.code, 200, JSON.stringify(lista.body));
    assert.ok(lista.body.lotes.some(l => l.id === 'tri-ap'));
    const um = await run('GET', { id: 'tri-ap' });
    assert.equal(um.code, 200, JSON.stringify(um.body));
    assert.equal(um.body.lote.id, 'tri-ap');
    const idx = await run('GET', { processo: P });
    assert.equal(idx.code, 200, JSON.stringify(idx.body));
    assert.deepEqual(idx.body.registros.map(r => r.id), ['tri-ap']);
  });
});

test('matriz de pauta já gravada continua valendo na leitura da sessão', async () => {
  const amb = ambiente();
  await comHandler(amb, async run => {
    const g = await run('GET', { id: 'pauta-2026-11-30' });
    assert.equal(g.code, 200, JSON.stringify(g.body));
    const it = g.body.lote.itens.find(i => i.processo === Q), outro = g.body.lote.itens.find(i => i.processo === P);
    assert.deepEqual(g.body.lote.grupos.map(x => x.id), ['G1']);
    assert.equal(it.grupo, 'G1'); assert.deepEqual(it.variacoes, ['PRE']); assert.equal(it.observacao, 'Ver a prescrição.');
    assert.ok(!outro.grupo);
  });
});

test('criar-lista segue com o gestor e não grava ponteiro para acervo/minutas', async () => {
  const amb = ambiente();
  await comHandler(amb, async run => {
    const r = await run('POST', {}, { acao: 'criar-lista', id: 'conferir', titulo: 'Conferir', itens: [{ processo: P }] });
    assert.equal(r.code, 200, JSON.stringify(r.body));
    const lote = amb.data['acervo/lotes/conferir.json'];
    assert.ok(lote, 'grava a coleção');
    assert.ok(!('minutas' in lote), 'sem o campo minutas apontando para a pasta removida');
    assert.deepEqual(lote.sessoes, []);
  });
});

test('gravação continua exclusiva do gestor; sem credencial nada passa (garantias de index-visibilidade)', async () => {
  const amb = ambiente();
  await comHandler(amb, async run => {
    const eq = await run('POST', {}, { acao: 'triagem-coluna', id: 'tri-ap', colunas: [] }, 'Vanilda');
    assert.equal(eq.code, 403, 'equipe não grava as coleções');
    const anon = await run('GET', {}, {}, null);
    assert.equal(anon.code, 401, 'sem login, sem chave e sem consulta: 401');
  });
  const amb2 = ambiente();
  await comHandler(amb2, async run => {
    const rel = await run('POST', {}, { acao: 'triagem-coluna', id: 'tri-ap', colunas: [] }, null);
    assert.equal(rel.code, 403, 'a chave do relator lê, não grava');
    assert.equal(amb2.gravados.length, 0);
  }, { chave: true });
});

test('o robô alimentar.py não sobrescreve mais o registro da minuta na ficha', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts/lotes/alimentar.py'), 'utf8');
  assert.ok(!/pr\['Lote - Minuta'\]\s*=/.test(src), "o último valor de 'Lote - Minuta' fica como registro histórico");
  assert.ok(!/acervo\/minutas/.test(src.replace(/#.*$/gm, '')), 'nenhuma leitura de acervo/minutas fora dos comentários');
});

test('páginas e rotas do Cortex saíram da publicação; endereços antigos vão ao Ex Officio', () => {
  for (const f of ['apoio/ex-officio/lotes/index.html', 'apoio/ex-officio/lotes/previa.html', 'apoio/ex-officio/lotes/pje.html', 'extensao/lote.js', 'apoio/ex-officio/api/_collectio_correspondencias.js'])
    assert.ok(!fs.existsSync(path.join(ROOT, f)), f + ' removido');
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/vercel-caput.yml'), 'utf8');
  assert.ok(!/cp apoio\/ex-officio\/lotes\//.test(wf), 'o build não copia páginas do Cortex');
  const cfg = JSON.parse(/printf '(\{"framework".*?\})\\n' > site\/vercel\.json/.exec(wf)[1]);
  assert.ok(!cfg.redirects.some(r => r.destination.startsWith('/amicus/cortex')), 'nenhum redirecionamento leva ao Cortex');
  for (const src of ['/amicus/cortex', '/amicus/cortex/', '/lotes', '/cmt/lotes'])
    assert.equal((cfg.redirects.find(r => r.source === src) || {}).destination, '/exofficio/', src);
  const header = fs.readFileSync(path.join(ROOT, 'apoio/amicus/header.py'), 'utf8');
  assert.ok(!/amicus\/cortex/.test(header), 'nem rota nem atalho do Cortex no cabeçalho');
});

/* movido de collectio-versoes.test.js: o motor da conformidade continua na extensão e no Gerador */
test('o motor da conformidade analisa uma minuta em seções (relatório, voto, ementa, acórdão)', () => {
  const M = require(path.join(ROOT, 'extensao/conformidade-motor.js'));
  const NOVA = { relatorio: ['Trata-se de remessa necessária e de apelações à sentença (ID 343454417).', 'É o relatório.'],
    voto: ['Senhores Desembargadores, nego provimento às apelações e à remessa necessária.', 'É como voto.'],
    ementa: ['DIREITO TRIBUTÁRIO.', '1. Apelações e remessa necessária desprovidas.'], acordao: ['Vistos e relatados estes autos...'] };
  const ps = ['RELATÓRIO', ...NOVA.relatorio, 'VOTO', 'O Desembargador Federal Carlos Muta (Relator):', ...NOVA.voto, 'EMENTA', ...NOVA.ementa, 'ACÓRDÃO', ...NOVA.acordao];
  const r = M.analisar(ps, { formatacao: false, cartao: { pecas: [{ id: '343454417' }] } });
  assert.equal(r.peca, 'acordao');
  assert.ok(Array.isArray(r.itens) && typeof r.nota === 'number');
  assert.ok(!r.itens.some(x => x.regra === 'ID-prontuario'), 'o ID citado consta das peças informadas');
});
