'use strict';
/* HERO 0.88.34 · Monitoramento focado no PJe (pedido do gestor, 12/12/2026): leitura automática e sob pedido das tarefas,
   retrato e diferença, faixa das Fontes e envio ao acervo fonte com a trava dos 80% (só o gestor). */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../..'), ler = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const api = (f) => path.join(root, 'apoio/ex-officio/api', f);

function comLib(lib, fn) {
  const fPath = api('_fontes.js'), libPath = api('_lib.js'), salvo = [require.cache[fPath], require.cache[libPath]];
  require.cache[libPath] = { id: libPath, filename: libPath, exports: lib, loaded: true };
  delete require.cache[fPath];
  try { return fn(require(fPath)); } finally { [fPath, libPath].forEach((p, i) => { if (salvo[i]) require.cache[p] = salvo[i]; else delete require.cache[p]; }); }
}
function res() { const r = { code: 0, body: null, h: {} }; r.setHeader = (k, v) => { r.h[k] = v; }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; }
const linha = (n, t) => ({ 'Número do Processo': '50000' + String(n).padStart(2, '0') + '-11.2024.4.03.0000', Tarefa: t, Classe: 'ApCiv' });

test('envio ao acervo: só o gestor; trava a leitura incompleta e a de menos de 80% da fonte; grava a carga "lista de tarefa"', async () => {
  const commits = [];
  const lib = { gestor: (u) => u === 'Bruno', lerJson: async () => { const e = new Error('404'); e.status = 404; throw e; },
    lerGrande: async () => ({ txt: JSON.stringify({ registros: new Array(10).fill({}) }) }), commitArquivos: async (a, m) => { commits.push({ a, m }); return {}; }, gh: async () => [] };
  await comLib(lib, async (H) => {
    let r = res(); await H({ method: 'POST', query: { fontes: '1', carga: '1' }, body: { linhas: [linha(1, 'A')] } }, r, 'Fulano');
    assert.equal(r.code, 403);
    r = res(); await H({ method: 'POST', query: { fontes: '1', carga: '1' }, body: { incompleto: true, linhas: [linha(1, 'A')] } }, r, 'Bruno');
    assert.equal(r.code, 409); assert.equal(r.body.trava, 'incompleta');
    r = res(); await H({ method: 'POST', query: { fontes: '1', carga: '1' }, body: { linhas: [1, 2, 3, 4, 5, 6, 7].map((n) => linha(n, 'A')) } }, r, 'Bruno');
    assert.equal(r.code, 409); assert.equal(r.body.trava, '80');
    assert.equal(commits.length, 0);
    r = res(); await H({ method: 'POST', query: { fontes: '1', carga: '1' }, body: { origem: 'auto', lidoEm: '2026-12-12T12:00:00Z', linhas: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => linha(n, n < 5 ? 'A' : 'B')) } }, r, 'Bruno');
    assert.equal(r.code, 200); assert.equal(commits.length, 1);
    const carga = JSON.parse(commits[0].a.find((x) => /^acervo\/entrada\/.+-hero\.json$/.test(x.path)).txt);
    assert.equal(carga.schema, 'gabA.acervo.carga'); assert.equal(carga.versao, 2);
    assert.equal(carga.arquivos[0].tipo, 'pje'); assert.equal(carga.arquivos[0].papel, 'tarefa', 'só atualiza: ninguém sai da fonte');
    assert.equal(carga.arquivos[0].linhas.length, 8);
    const reg = JSON.parse(commits[0].a.find((x) => x.path === 'apoio/fontes-pje.json').txt);
    assert.equal(reg.ultimo.origem, 'auto'); assert.equal(reg.ultimo.tarefas, 2);
  });
});

test('DataJud: próxima rodada nos horários do acervo-fonte.yml', () => {
  comLib({}, (H) => {
    assert.equal(H.proxDatajud(Date.parse('2026-12-12T07:00:00Z')), '2026-12-12T12:13:00.000Z');
    assert.equal(H.proxDatajud(Date.parse('2026-12-12T23:00:00Z')), '2026-12-13T00:13:00.000Z');
  });
  assert.match(ler('.github/workflows/acervo-fonte.yml'), /cron: '13 0,6,12,18 \* \* \*'/);
});

test('leitura automática: alarme de 2 h, dias úteis das 7h às 19h, só o gestor; retrato e diferença por tarefa', () => {
  const src = ler('extensao/monitor-fundo.js');
  assert.ok(ler('extensao/fundo.js').includes("importScripts('monitor-fundo.js')"));
  const ctx = { self: {}, chrome: { alarms: { onAlarm: { addListener() {} }, create() {}, get: () => Promise.resolve({}) }, runtime: { onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener() {} } } }, Promise, Date, Object };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const M = ctx.self.HeroMonPje;
  assert.equal(M.PERIODO, 120); assert.equal(M.H_INI, 7); assert.equal(M.H_FIM, 19);
  assert.equal(M.horaUtil(new Date(2026, 11, 14, 8, 0)), true, 'segunda 8h');
  assert.equal(M.horaUtil(new Date(2026, 11, 14, 19, 5)), false, 'depois das 19h');
  assert.equal(M.horaUtil(new Date(2026, 11, 12, 10, 0)), false, 'sábado');
  const d = M.diferenca({ em: 'a', tarefas: { A: ['1', '2'], B: ['3'] } }, { em: 'b', tarefas: { A: ['2', '4'], C: ['3'] } });
  assert.deepEqual([d.porT.A.entraram, d.porT.A.sairam, d.porT.B.sairam, d.porT.C.entraram], [['4'], ['1'], ['3'], ['3']]);
  assert.equal(d.entraram, 2); assert.equal(d.sairam, 2); assert.equal(d.base, false);
  assert.equal(M.diferenca(null, { em: 'b', tarefas: { A: ['1'] } }).base, true, 'a primeira leitura vira a base');
  assert.ok(src.includes("'/api/pauta?fontes=1&carga=1'") && src.includes('soGestor()'));
  assert.ok(src.includes('ENTRADA.test(t)') && src.includes('chegadas(ks, tx, t, {}, dt)'), 'entradas só nas tarefas de entrada, pelas chegadas');
  assert.ok(!/movimentar\.seam|assinar|gravarNoPje/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'só lê no PJe');
});

test('painel: Monitoramento = Entradas · Tarefas · Sessões · Vigiados; Monocráticas nas Deliberações; faixa das Fontes', () => {
  const g = ler('extensao/painel-gabinete.js'), m = ler('extensao/monitor.js');
  assert.ok(g.includes("['acervo', 'Acervo'") && g.includes("['ntri', 'Triagem'") && g.includes("['pautas', 'Minutas e votos'") && g.includes("['vig', 'Vigiados'") && g.includes("return vista() === 'mono' ? 'cl' : 'mon'"));
  assert.ok(m.includes("fontesHost.id = 'mon-fontes'") && m.includes("tipo: 'hero-mon-ler'") && m.includes("'/api/pauta?fontes=1'"));
  assert.ok(ler('apoio/ex-officio/api/pauta.js').includes("if (req.query.fontes) return require('./_fontes')(req, res, u);"));
});

test('objetos: saídas no período (liberação, assinatura, acórdão, publicação, saiu) e não triados pelo escopo da triagem', async () => {
  const op = { registros: [
    { processo: '11', producao: { 'Data da Liberação': '2026-12-12', Destino: 'Sessão' }, triagem: { 'Status da triagem': 'Triado' } },
    { processo: '22', producao: { 'Data da Assinatura': '2026-12-10', 'Mono - Data da publicação': '2026-12-11', Destino: 'Monocrática' }, triagem: {} },
    { processo: '33', producao: { 'Data da Liberação': '2026-10-01' }, triagem: { 'Urgência': 'Liminar', 'Urgência - Apreciação': 'Pendente · não apreciada' } } ] };
  const fonte = { registros: [{ processo: '11', tarefa_atual: 'Triagem de Gabinete', 'DJEN · Última disponibilização': '2026-12-11', 'DJEN · Último documento': 'Acórdão', 'DataJud · Data movimento': '2026-10-01T00:00:00Z' }, { processo: '33', tarefa_atual: 'Triagem de Gabinete', data_entrada_tarefa: '2026-12-01' }, { processo: '44', tarefa_atual: 'Processo com prazo em curso' }, { processo: '55', tarefa_atual: '[ED] Minutar ato judicial' }] };
  const arq = { registros: [{ processo: '99', origem: { saiu_do_gabinete: '2026-12-09' } }] };
  const G = { 'acervo/fonte.json': fonte, 'acervo/operacional.json': op, 'acervo/operacional-arquivo.json': arq };
  const lib = { diaLocal: () => '2026-12-12', lerGrande: async (r) => ({ txt: JSON.stringify(G[r]) }), lerJson: async (r) => ({ dados: r === 'apoio/chegadas.json' ? { registros: [{ k: '77', dia: '2026-12-12', urg: true, tarefa: 'Triagem de Gabinete' }, { k: '78', dia: '2026-12-12', tarefa: '[Sessão] Assinar inteiro teor' }, { k: '79', dia: '2026-11-01', tarefa: 'Triagem de Gabinete' }] } : { triar: [{ tarefa: 'Triagem de Gabinete' }, { tarefa: 'Minutar ato judicial' }] } }) };
  await comLib(lib, async (H) => {
    const o = await H.objetos(7);
    assert.deepEqual(o.saidas.cont, { liberacao: 1, assinatura: 1, publicacao: 1, saiu: 1 });
    assert.deepEqual(o.naoTriados.itens.map((x) => x.cnj), ['33'], 'urgência primeiro; fora do escopo e triado ficam fora; a tarefa casa por inteiro, como na Triagem do Ex Officio (0.88.39)');
    assert.deepEqual(['nao', 'pend', 'mono', 'ses'].map((c) => o.triagem[c].n), [1, 0, 0, 1], 'o funil da Triagem (o 11, triado para sessão, é pronto · sessão)');
    assert.equal(o.naoTriados.urg, 1);
    assert.deepEqual([o.entradas.n, o.entradas.urg], [1, 1], 'entradas do período só nas tarefas de entrada');
    assert.equal(o.atualizacoes.djen.n, 1); assert.equal(o.atualizacoes.datajud.n, 0, 'movimento fora do período');
  });
});

test('Calendário: entradas e saídas do dia depois do rodapé do calendário (ausências)', () => {
  const g = ler('extensao/painel-gabinete.js');
  const i = g.indexOf('<details class="gbn-aus"'), k = g.indexOf("secao('gbn-es', 'Entradas e saídas <em>do dia.</em>'"), m = g.indexOf("secao('gbn-mar'");
  assert.ok(i > 0 && k > i && m > k, 'depois das ausências e antes das próximas sessões');
  assert.ok(g.includes("'/api/pauta?fontes=1&objetos=1&dias=1'"));
  assert.ok(ler('apoio/ex-officio/api/_fontes.js').includes('!ac.desembargador'), 'o Desembargador também vê');
});

test('relatórios: Saídas, Atualizações (DataJud e DJEN) e Não triados no gerador do Monitoramento, com o período e o botão em cada vista', async () => {
  const h = ler('extensao/relatorio-monitoramento.html'), j = ler('extensao/relatorio-monitoramento.js'), m = ler('extensao/monitor.js');
  for (const t of ['saidas', 'atualizacoes', 'ntri']) assert.ok(h.includes('value="' + t + '"') && j.includes(t + ': ['), 'tipo ' + t);
  assert.ok(j.includes("'/api/pauta?fontes=1&objetos=1' + (S.tipo === 'ntri' ? '&dias=1' : '&de=' + P.de + '&ate=' + P.ate)"));
  assert.ok(j.includes('!j.gestor && !j.monitoramento'), 'gestor e quem vê o Monitoramento');
  assert.ok(m.includes('data-ob="rel"') && m.includes("'relatorio-monitoramento.html') + '?tipo=' + tp"));
  const G = { 'acervo/fonte.json': { registros: [] }, 'acervo/operacional.json': { registros: [{ processo: '11', producao: { 'Data da Liberação': '2026-11-03' } }, { processo: '22', producao: { 'Data da Liberação': '2026-12-12' } }] }, 'acervo/operacional-arquivo.json': { registros: [] } };
  await comLib({ diaLocal: () => '2026-12-12', lerGrande: async (r) => ({ txt: JSON.stringify(G[r]) }), lerJson: async () => ({ dados: null }) }, async (H) => {
    const o = await H.objetos(7, { de: '2026-11-01', ate: '2026-11-30' });
    assert.deepEqual([o.de, o.hoje, o.saidas.cont.liberacao], ['2026-11-01', '2026-11-30', 1], 'período escolhido');
  });
});

test('Triagem: o funil da Triagem do Ex Officio (padrao/triagem-funil.js) com as mesmas regras do Cognitio', () => {
  const F = require(path.join(root, 'padrao/triagem-funil.js')), cog = ler('cognitio/index.html'), src = ler('padrao/triagem-funil.js');
  /* as expressões das regras são as mesmas nos dois (se mudar no Cognitio, mude no módulo) */
  for (const rx of ['/ag\\. parecer|aguardando parecer|intimar mpf/', '/ag\\. contrarraz|ag\\. contraminuta/', '/aguardar novos precedentes|tema 1433/', '/\\bapto(s)?\\b|apto para julgamento/i', '/retirados e adiados/i', "'SELECIONADO PREVIAMENTE'", '/despacho|urg[eê]ncia|interlocut/i', '/^(PESAp|Pet|TutCautAnt|RestAut)$/', '/apenas remessa/i', '/Recebidos com Embargos/i'])
    assert.ok(src.includes(rx) && cog.includes(rx), 'regra igual nos dois: ' + rx);
  const p = (etq, row, extra) => F.proc(Object.assign({ processo: '1', classe_judicial: 'APELAÇÃO CÍVEL', tarefa_atual: 'Triagem de Gabinete', Etiquetas: etq }, extra || {}), row || {});
  const R = F.funil([p(''), p('Ag. parecer do MPF'), p('Apto para julgamento'), p('', { Destino: 'Monocrática' }), p('', { Destino: 'Sessão' }), p('', { Destino: 'Outro destino' }), p('', {}, { classe_judicial: 'EMBARGOS DE DECLARAÇÃO' })]);
  assert.deepEqual([R.nao.length, R.pend.length, R.mono.length, R.ses.length], [1, 1, 2, 2]);
  assert.equal(F.escopo({ triar: [{ tarefa: 'Triagem de Gabinete' }] })('Triagem  de   Gabinete'), true);
  assert.ok(ler('apoio/ex-officio/api/_fontes.js').includes("require('../../../padrao/triagem-funil.js')"));
  const m = ler('extensao/monitor.js'); assert.ok(m.includes('Triagem inicial das chegadas') && m.includes('data-ob-fn') && m.includes('#triagem'));
});
