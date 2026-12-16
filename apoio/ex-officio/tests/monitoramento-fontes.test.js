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

test('leitura automática: horários fixos dos dias úteis (0.91.0), só o gestor; retrato e diferença por tarefa', () => {
  const src = ler('extensao/monitor-fundo.js');
  assert.ok(ler('extensao/fundo.js').includes("importScripts('monitor-fundo.js')"));
  const ctx = { self: {}, chrome: { alarms: { onAlarm: { addListener() {} }, create() {}, clear: () => Promise.resolve(true), get: () => Promise.resolve({}) }, storage: { local: { get: () => Promise.resolve({}), set: () => Promise.resolve() } }, notifications: { onButtonClicked: { addListener() {} } }, runtime: { onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener() {} } } }, Promise, Date, Object };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const M = ctx.self.HeroMonPje;
  assert.deepEqual(Array.from(M.HORARIOS), ['08:00', '12:00', '13:30', '15:00', '16:30', '18:00']);
  const px = (d) => { const x = M.proximoHorario(d); return [x.getDate(), x.getHours(), x.getMinutes()]; };
  assert.deepEqual(px(new Date(2026, 11, 14, 7, 0)), [14, 8, 0], 'segunda 7h → 8h');
  assert.deepEqual(px(new Date(2026, 11, 14, 12, 0)), [14, 13, 30], 'no horário exato → o seguinte');
  assert.deepEqual(px(new Date(2026, 11, 14, 18, 30)), [15, 8, 0], 'depois das 18h → dia seguinte');
  assert.deepEqual(px(new Date(2026, 11, 18, 19, 0)), [21, 8, 0], 'sexta à noite → segunda');
  assert.equal(M.ultimoHorario(new Date(2026, 11, 14, 7, 59)), null, 'antes das 8h');
  assert.equal(M.ultimoHorario(new Date(2026, 11, 14, 14, 0)).getHours(), 13);
  assert.equal(M.ultimoHorario(new Date(2026, 11, 13, 14, 0)), null, 'domingo');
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
  assert.ok(m.includes("fontesHost.id = 'mon-fontes'") && m.includes("tipo: 'hero-sonda-rodar'") && m.includes("'/api/pauta?fontes=1'"));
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

test('sonda de urgências (0.91.0): sem PJe, "!" e notificação com Abrir PJe e Rodar agora; batida ao site; os mesmos horários na extensão, no painel e no servidor', () => {
  const src = ler('extensao/monitor-fundo.js'), fundo = ler('extensao/fundo.js'), mon = ler('extensao/monitor.js');
  assert.ok(src.includes("buttons: [{ title: 'Abrir PJe' }, { title: 'Rodar agora' }]") && src.includes('requireInteraction: true'));
  assert.ok(src.includes("'/api/pauta?fontes=1&batida=1'") && src.includes("tipo !== 'hero-sonda-rodar'"));
  assert.ok(src.includes("if (LENDO) return { ok: false"), 'agendada e manual não se sobrepõem');
  assert.ok(src.includes('chrome.alarms.create(ALARME, { when: a.getTime() })') && !src.includes('periodInMinutes: PERIODO'), 'alarme por horário, não periódico');
  assert.ok(src.includes('onStartup.addListener(function () { agendar(); recuperar(); })'), 'recupera o horário perdido ao abrir o Chrome');
  assert.ok(fundo.includes("if (BADGE.sonda)") && fundo.includes("setBadgeText({ text: '!' })"));
  assert.ok(mon.includes("tipo: 'hero-sonda-rodar'"), 'o Ler agora do painel usa a mesma rodada');
  const lista = (t, nome) => JSON.parse(t.match(new RegExp(nome + "\\s*=\\s*(\\[[^\\]]+\\])"))[1].replace(/'/g, '"'));
  const H = lista(src, 'HORARIOS');
  assert.deepEqual(lista(mon, 'HORARIOS_SONDA'), H);
  assert.deepEqual(lista(ler('apoio/ex-officio/api/_fontes.js'), 'HORARIOS_SONDA'), H);
});

test('sonda de urgências: batida grava em fontes-pje.json sem apagar a carga; atraso só depois de 30 min de um horário sem leitura', async () => {
  const commits = []; let arq = { schema: 'gabA.fontes-pje', ultimo: { em: 'x' }, historico: [1] };
  const lib = { gestor: (u) => u === 'Bruno', lerJson: async () => ({ dados: arq, sha: 's' }), commitArquivos: async (a) => { commits.push(a); arq = JSON.parse(a[0].txt); return {}; }, gh: async () => [] };
  await comLib(lib, async (H) => {
    let r = res(); await H({ method: 'POST', query: { fontes: '1', batida: '1' }, body: { ok: true } }, r, 'Fulano'); assert.equal(r.code, 403);
    r = res(); await H({ method: 'POST', query: { fontes: '1', batida: '1' }, body: { ok: true, origem: 'agendada', total: 10 } }, r, 'Bruno');
    assert.equal(r.code, 200); assert.equal(arq.ultimo.em, 'x', 'mantém o registro da carga'); assert.ok(arq.sonda.okEm); assert.equal(arq.sonda.ultima.total, 10);
    r = res(); await H({ method: 'POST', query: { fontes: '1', batida: '1' }, body: { ok: false, origem: 'agendada', motivo: 'sem aba' } }, r, 'Bruno');
    assert.equal(arq.sonda.ultima.ok, false); assert.ok(arq.sonda.okEm, 'falha não apaga a última leitura feita');
    const A = H.sondaAtrasada, T = (s) => Date.parse(s); /* horários em UTC: 12h UTC = 8h em Cuiabá */
    assert.equal(A({}, T('2026-12-14T12:20:00Z')), null, 'segunda 8h20: ainda na tolerância');
    assert.equal(A({}, T('2026-12-14T12:31:00Z')).horario, '2026-12-14T12:00:00.000Z', 'segunda 8h31 sem leitura');
    assert.equal(A({ okEm: '2026-12-14T12:01:00Z' }, T('2026-12-14T12:31:00Z')), null, 'leu às 8h01');
    assert.equal(A({ okEm: '2026-12-14T12:01:00Z' }, T('2026-12-14T16:45:00Z')).horario, '2026-12-14T16:00:00.000Z', '12h perdida');
    assert.equal(A({ okEm: '2026-12-14T12:01:00Z', ultima: { em: '2026-12-14T16:00:10Z', ok: false, motivo: 'sem aba' } }, T('2026-12-14T16:45:00Z')).motivo, 'sem aba');
    assert.equal(A({}, T('2026-12-13T16:45:00Z')), null, 'domingo');
    assert.equal(A({}, T('2026-12-14T11:00:00Z')), null, 'antes das 8h');
    arq.sonda = { okEm: '2026-12-14T12:01:00Z' };
    const ev = await H.eventoSonda('Bruno'); assert.ok(Array.isArray(ev));
    assert.deepEqual(await H.eventoSonda('Fulano'), [], 'só o gestor');
  });
});

test('sonda de urgências: leitura incompleta por sessão vencida (401) não conta como rodada feita', async () => {
  const src = ler('extensao/monitor-fundo.js'), bat = [], notif = [], st = { 'muta-gestor': true };
  const ctx = { self: {}, console, Promise, Date, JSON, Object, String, Number, Array, Math, setTimeout,
    SITE: 'https://x', BADGE: { pje: 0, app: 0, sonda: false }, badge() {},
    fetch: (url, o) => { if (/batida=1/.test(url)) bat.push(JSON.parse(o.body)); return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); },
    chrome: { alarms: { onAlarm: { addListener() {} }, create() {}, clear: () => Promise.resolve(true), get: () => Promise.resolve({}) },
      storage: { local: { get: (k) => Promise.resolve(Object.fromEntries([].concat(k).map((x) => [x, st[x]]))), set: (o) => { Object.assign(st, o); return Promise.resolve(); } } },
      notifications: { onButtonClicked: { addListener() {} }, create: (id, o) => notif.push(id), clear() {} },
      tabs: { query: () => Promise.resolve([{ id: 1 }]) },
      runtime: { onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener() {} }, sendMessage: () => Promise.resolve() } } };
  ctx.self.HeroAcervoPje = { lerPje: () => Promise.resolve({ ok: true, incompleto: true, linhas: [], tarefas: {}, avisos: ['A lista de tarefas do painel não veio (o PJe pediu login de novo; entre e tente outra vez)'] }) };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  await ctx.self.HeroMonPje.sondar('agendada');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bat.length, 1); assert.equal(bat[0].ok, false, 'batida de falha'); assert.match(bat[0].motivo, /login/);
  assert.ok(notif.includes('hero-sonda-pje'), 'avisa com Abrir PJe e Rodar agora'); assert.equal(ctx.BADGE.sonda, true);
});
