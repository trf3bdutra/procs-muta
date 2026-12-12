'use strict';
/* HERO 0.83.13 · relatórios do Monitoramento (Situação dos votos · Minutas · Acórdãos): montagem dos dados,
   leitura nas duas tarefas de sessão, e o gerador só lê (nada grava no app nem no PJe). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.resolve(__dirname, '../../..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const D = require(path.join(raiz, 'extensao/relatorio-monitoramento-dados.js'));

const cnj = i => String(5000000 + i).padStart(7, '0') + '-00.2024.4.03.6000';
const item = (i, x) => Object.assign({ item: String(i), cnj: cnj(i), classe: 'ApCiv - APELAÇÃO CÍVEL', assunto: 'Assunto ' + i, servidor: 'Ana', corretor: 'Bia' }, x || {});

test('situação dos votos: retirado sai da pauta e não conta duas vezes; tarefa prevalece sobre painel e app', () => {
  const itens = [item(1, { dataLiberacao: '2026-12-10' }), item(2), item(3), item(4, { corretor: 'Caio' }), item(5)];
  const tarefa = { ok: true, lidoEm: 'x', liberados: [{ numero: cnj(2), rel: true, voto: true, ementa: true }], parciais: [], semLiberar: [{ numero: cnj(1) }, { numero: cnj(4) }], fora: [] };
  const painel = { ok: true, lidoEm: 'y', retirados: [{ numero: cnj(5) }], mesa: [{ numero: cnj(3) }], anterior: [], liberados: [{ numero: cnj(3) }], pendentes: [{ numero: cnj(5) }],
    semVoto: [{ numero: cnj(9), ordem: 9, classe: 'ApCiv', assunto: 'Só no painel' }] };
  const r = D.situacaoVotos({ itens, tarefa, painel });
  assert.equal(r.total, 6, 'o processo só do painel entra');
  assert.equal(r.retirados.length, 1);
  assert.equal(r.emPauta, 5);
  assert.deepEqual(r.naoLiberados.map(l => l.item), ['1', '4', '9'], 'a tarefa vence o app (item 1) e o painel decide quem a tarefa não leu');
  assert.equal(r.liberados, 2);
  assert.equal(r.mesa.length, 1);
  assert.ok(r.naoLiberados.find(l => l.item === '9').foraDoApp);
  assert.deepEqual(r.porRevisor.map(x => x[0]).sort(), ['Bia', 'Caio', '–']);
});

test('minutas: liberado conta como minutado e corrigido; pendências por etapa', () => {
  const itens = [item(1, { dataMinuta: '2026-12-01', dataCorrecao: '2026-12-02' }), item(2, { dataMinuta: '2026-12-01' }), item(3), item(4, { dataMinuta: '', dataCorrecao: '' })];
  const tarefa = { ok: true, liberados: [{ numero: cnj(4), rel: true, voto: true, ementa: true }], parciais: [], semLiberar: [{ numero: cnj(1) }, { numero: cnj(2) }, { numero: cnj(3) }], fora: [] };
  const r = D.minutas({ itens, tarefa });
  assert.equal(r.total, 4); assert.equal(r.minutados, 3); assert.equal(r.corrigidos, 2); assert.equal(r.liberados, 1);
  assert.deepEqual([r.semMinuta, r.semCorrecao, r.semLiberacao].map(L => L.map(l => l.item)), [['3'], ['2'], ['1']]);
});

test('acórdãos: etapa pela tarefa de sessão; fora de todas = concluído', () => {
  const itens = [item(1, { resultado: 'Provido' }), item(2), item(3), item(4), item(5)];
  const ac = { ok: true, lidoEm: 'z', onde: { [D.dig(cnj(1))]: { tarefa: '[Sessão] Assinar Inteiro Teor' }, [D.dig(cnj(2))]: { tarefa: '[Sessão] Lançar movimentações' },
    [D.dig(cnj(3))]: { tarefa: '[Sessão - ED] Aguardando a sessão' }, [D.dig(cnj(4))]: { tarefa: '[Sessão] Processos retirados e adiados' } } };
  const r = D.acordaos({ itens, acordaos: ac });
  assert.deepEqual([r.assinar, r.movimentos, r.aguardando, r.retirados, r.concluidos].map(L => L.map(l => l.item)), [['1'], ['2'], ['3'], ['4'], ['5']]);
  assert.equal(D.acordaos({ itens }).concluidos.length, 0, 'sem leitura, nada vira concluído');
});

test('ronda: a tarefa cobre também "[Sessão - ED] Aguardando a sessão" e há a leitura dos acórdãos', () => {
  const ctx = { self: {}, chrome: { runtime: { onMessage: { addListener() {} } } }, setTimeout };
  vm.createContext(ctx); vm.runInContext(ler('extensao/ronda-fundo.js'), ctx);
  assert.ok(ctx.self.HeroRonda.TAREFAS_SESSAO.includes('[Sessão - ED] Aguardando a sessão'));
  assert.ok(ctx.self.HeroRonda.TAREFAS_POS.includes('[Sessão] Assinar Inteiro Teor'));
  assert.equal(typeof ctx.self.HeroRonda.localizarAcordaos, 'function');
  assert.match(ler('extensao/ronda-sessao.js'), /inclusao: el\.dataset\.tipoInclusao/);
});

test('gerador: página, scripts e botão no Monitoramento; só leitura', () => {
  const html = ler('extensao/relatorio-monitoramento.html');
  const ordem = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ordem, ['relatorio-arte.js', 'relatorio-monitoramento-dados.js', 'relatorio-monitoramento.js']);
  const js = ler('extensao/relatorio-monitoramento.js');
  assert.doesNotMatch(js, /method:\s*'POST'|acao:\s*'liberar'/, 'o gerador não grava no app');
  assert.match(js, /hero-ronda-tarefa/); assert.match(js, /hero-acordaos/);
  assert.match(js, /function docCombinado/); assert.match(html, /value="combinado"/, 'relatório Votos e minutas, com topo compacto');
  assert.match(ler('extensao/ronda.js'), /relatorio-monitoramento\.html/);
  const arte = ler('extensao/relatorio-arte.js');
  assert.match(arte, /"cover": ?"<svg/); assert.match(arte, /"logo": ?"<svg/);
});

test('só do gestor: fora do pacote público, botão só para o gestor e com o gerador no pacote', () => {
  const pac = ler('scripts/extensao/pacote.py');
  assert.match(pac, /SO_GESTOR = \('relatorio-monitoramento\.html'/);
  assert.match(pac, /--gestor/);
  assert.match(ler('extensao/ronda.js'), /function relatoriosOk\(\) \{[^}]*e\.gestor/);
  assert.match(ler('extensao/relatorio-monitoramento.js'), /só do gestor/);
});
