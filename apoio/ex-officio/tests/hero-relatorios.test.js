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

test('chegadas (0.86.13): período dia, semana e mês; o mesmo processo conta uma vez; urgentes primeiro', () => {
  const R = [{ k: '50000010120264030000', em: '2026-12-10T13:00:00Z', urg: true, motivos: ['liminar'], tarefa: 'Triagem de Gabinete' },
    { k: '50000020220264030000', em: '2026-12-11T15:00:00Z', tarefa: 'Triagem de Gabinete' }, { k: '50000020220264030000', em: '2026-12-11T19:00:00Z' },
    { k: '50000030320264030000', em: '2026-11-30T15:00:00Z', tarefa: 'Recebidos da unidade processante' }];
  const sem = D.chegadas({ registros: R, per: 'semana', ref: '2026-12-12' });
  assert.deepStrictEqual([sem.de, sem.ate, sem.total, sem.urgentes.length, sem.porDia.length], ['2026-12-07', '2026-12-13', 2, 1, 7]);
  assert.strictEqual(sem.urgentes[0].cnj, '5000001-01.2026.4.03.0000');
  assert.deepStrictEqual([D.chegadas({ registros: R, per: 'mes', ref: '2026-12-12' }).total, D.chegadas({ registros: R, per: 'mes', ref: '2026-11-05' }).total, D.chegadas({ registros: R, per: 'dia', ref: '2026-12-11' }).total], [2, 1, 1]);
  const g = ler('extensao/relatorio-monitoramento.html'), j = ler('extensao/relatorio-monitoramento.js');
  assert.ok(g.includes('value="chegadas"') && g.includes('id="rm-per"'), 'tipo e período no gerador');
  assert.ok(j.includes("/api/pauta?chegadas=1") && j.includes('docChegadas'), 'chegadas no gerador');
  assert.ok(ler('extensao/relatorio.js').includes("tipo=chegadas"), 'a página antiga leva ao gerador');
});

test('chegadas (0.86.21): só tarefas de entrada — a faixa "Entrada" do Mapa de tarefas da Enciclopédia', () => {
  const E = JSON.parse(ler('apoio/enciclopedia.json')).mapaFluxos, faixa = E.lanes.find(l => l[4] === 'Entrada');
  const nomes = Object.values(E.nodes).filter(n => n[0] >= faixa[0] && n[0] <= faixa[0] + faixa[2]).map(n => n[2]);
  assert.ok(nomes.length >= 4);
  nomes.forEach(n => assert.ok(D.TAREFA_ENTRADA.test(n), 'entrada: ' + n));
  ['Assinar ato judicial', '[Sessão] Aguardando a sessão', 'Minutar ato judicial', '[SU] Sobrestados - Analisar petição'].forEach(n => assert.ok(!D.TAREFA_ENTRADA.test(n), 'não é entrada: ' + n));
  const R = [{ k: '50000010120264030000', em: '2026-12-11T13:00:00Z', tarefa: 'Assinar ato judicial' }, { k: '50000020220264030000', em: '2026-12-11T13:00:00Z', tarefa: 'Triagem de Gabinete' }];
  assert.strictEqual(D.chegadas({ registros: R, per: 'dia', ref: '2026-12-11' }).total, 1);
  const f = ler('extensao/fundo.js'), sv = ler('apoio/ex-officio/api/_chegadas.js');
  assert.ok(f.includes('TAREFA_ENTRADA.test(tarefa)') && sv.includes('filter(deEntrada)'), 'extensão e servidor filtram');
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

test('pacote público sem o Monitoramento: nada do gestor no zip nem referência a arquivo ausente (0.83.15)', () => {
  const { execFileSync } = require('node:child_process');
  const os = require('node:os');
  const raiz = path.resolve(__dirname, '../../..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hero-pac-'));
  const pub = path.join(dir, 'pub.zip'), ges = path.join(dir, 'ges.zip');
  try {
    execFileSync('python3', ['scripts/extensao/pacote.py', '--saida', pub], { cwd: raiz, stdio: 'pipe' });
    execFileSync('python3', ['scripts/extensao/pacote.py', '--gestor', '--saida', ges], { cwd: raiz, stdio: 'pipe' });
  } catch (e) { if (/No module|not found|ENOENT/.test(String(e.stderr || e.message))) return; throw e; }
  const lista = z => execFileSync('python3', ['-c', 'import sys,zipfile;print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', z]).toString().split('\n');
  const ler = (z, f) => execFileSync('python3', ['-c', 'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]).decode())', z, f]).toString();
  const so = ['monitor.js', 'ronda.js', 'ronda-fundo.js', 'ronda-sessao.js', 'relatorio-monitoramento.html', 'relatorio-arte.js'];
  const lp = lista(pub), lg = lista(ges);
  so.forEach(f => { assert.ok(!lp.includes(f), f + ' no pacote público'); assert.ok(lg.includes(f), f + ' fora do pacote do gestor'); });
  assert.ok(lp.includes('autos-fundo.js') && lp.includes('pje-abrir.js'));
  const man = JSON.parse(ler(pub, 'manifest.json'));
  assert.ok(!JSON.stringify(man).includes('colegiado-frontend'));
  assert.ok(!/ronda-fundo/.test(ler(pub, 'fundo.js')));
  lp.filter(f => /\.html$/.test(f) && !f.includes('/')).forEach(h => {
    const t = ler(pub, h);
    (t.match(/<script src="([^"]+)"/g) || []).map(s => s.slice(13, -1)).filter(s => !/^https?:/.test(s)).forEach(s => assert.ok(lp.includes(s), h + ' pede ' + s));
  });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('nota metodológica só no painel do gerador, fora do relatório impresso (0.83.15)', () => {
  const js = ler('extensao/relatorio-monitoramento.js'), html = ler('extensao/relatorio-monitoramento.html');
  assert.match(js, /function nota\(t\) \{ NOTA = t \+ [^}]*return ''; \}/);
  assert.match(html, /<aside class="rm-op"[\s\S]*<details id="rm-nota"[\s\S]*<\/aside>/);
  assert.doesNotMatch(js, /class="nota"/);
});

test('pacotes sincronizados: padrão e desenvolvedor do mesmo commit, download do desenvolvedor só ao gestor (0.83.19)', () => {
  const { execFileSync } = require('node:child_process');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hero-sinc-'));
  const pub = path.join(dir, 'pub.zip'), ges = path.join(dir, 'ges.zip');
  try {
    execFileSync('python3', ['scripts/extensao/pacote.py', '--saida', pub], { cwd: raiz, stdio: 'pipe' });
    execFileSync('python3', ['scripts/extensao/pacote.py', '--gestor', '--saida', ges], { cwd: raiz, stdio: 'pipe' });
  } catch (e) { if (/No module|not found|ENOENT/.test(String(e.stderr || e.message))) return; throw e; }
  const lerZ = (z, f) => execFileSync('python3', ['-c', 'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]).decode())', z, f]).toString();
  const v = JSON.parse(ler('extensao/manifest.json')).version;
  assert.deepEqual(JSON.parse(lerZ(pub, 'pacote.json')), { tipo: 'padrao', versao: v });
  assert.deepEqual(JSON.parse(lerZ(ges, 'pacote.json')), { tipo: 'desenvolvedor', versao: v });
  assert.match(lerZ(ges, 'atualizar-muta.cmd'), /api\/acesso\?pacote=gestor/, 'o atualizador do desenvolvedor baixa pelo navegador, com login');
  assert.match(lerZ(pub, 'atualizar-muta.cmd'), /extensao\/muta-pje\.zip/);
  fs.rmSync(dir, { recursive: true, force: true });
  const wf = ler('.github/workflows/vercel-caput.yml');
  assert.match(wf, /pacote\.py --gestor --saida site\/api\/_hero-gestor\.zip/, 'o do desenvolvedor fica fora de site\/public');
  assert.match(wf, /p\['versao'\]==g\['versao'\]==/, 'a publicação para se as versões não baterem');
  assert.match(wf, /"api\/acesso\.js":\{"maxDuration":60,"includeFiles":"api\/_hero-gestor\.\*"\}/);
  const ac = ler('apoio/ex-officio/api/acesso.js');
  assert.match(ac, /req\.query\.pacote !== undefined\) \{\n\s+const u = L\.quem\(req\); if \(!u \|\| !L\.gestor\(u\)\) return res\.status\(403\)/);
  const cap = ler('caput/triagem/index.html');
  assert.match(cap, /function cgHeroDl\(\)/); assert.match(cap, /href="\/api\/acesso\?pacote=gestor"/); assert.match(cap, /href="\/extensao\/muta-pje\.zip"/);
  assert.match(ler('extensao/alertas.js'), /getURL\('pacote\.json'\)/); assert.match(ler('extensao/saude.js'), /getURL\('pacote\.json'\)/);
});
