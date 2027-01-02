/* Conector do Claude (/api/mcp): entrada com nome e senha, só Desembargador e gestor, retorno só ao Claude,
   leituras condensadas e gravações pela mesma porta do painel do Desembargador. */
const test = require('node:test'), assert = require('node:assert'), path = require('path'), crypto = require('crypto');
const api = p => path.join(__dirname, '..', 'api', p);
const RET = 'https://claude.ai/api/mcp/auth_callback', VER = 'v'.repeat(50), DES = crypto.createHash('sha256').update(VER).digest('base64url');
const A = '5000001-11.2024.4.03.6000', B = '5000002-22.2024.4.03.6000', C = '5000003-33.2024.4.03.6000', D = '5000004-44.2024.4.03.6000';

function montar() {
  process.env.CMT_SESSION_SECRET = 'segredo-de-teste-com-mais-de-24';
  process.env.CMT_USERS_JSON = JSON.stringify({ CM: 'senha-cm', Ana: 'senha-ana' });
  const norm = s => String(s || '').trim().toUpperCase(), arq = {
    'acervo/sessoes/calendario.json': { sessoes: [
      { date: '2027-01-29', hora: '10:00', publicada: true, marcos: { entregaMinutas: '2027-01-15', liberacao: '2027-01-22' } },
      { date: '2027-02-12', publicada: true, marcos: { pautarAte: '2027-01-08' } }, { date: '2027-03-05', publicada: false, marcos: { pautarAte: '2027-02-01' } }] },
    'acervo/sessoes/2027-01-29.json': { itens: [
      { cnj: A, item: 1, servidor: 'Ana' }, { cnj: B, item: 2, servidor: 'Ana', dataMinuta: '2027-01-01' },
      { cnj: C, item: 3, servidor: 'Ana', dataMinuta: '2027-01-01', dataCorrecao: '2027-01-02' },
      { cnj: D, item: 4, dataMinuta: '2027-01-01', dataCorrecao: '2027-01-02', ctl: { intercor: 'pedido de vista' } }] },
    'apoio/chegadas.json': { registros: [{ cnj: A, em: '2027-01-03T12:00:00Z', dia: '2027-01-03', urg: true, motivos: ['liminar'], tarefa: 'Recebidos da unidade' }, { cnj: B, dia: '2027-01-03', em: '2027-01-03T13:00:00Z', urg: true, tarefa: 'Outra tarefa' }] },
    'apoio/equipe-pendencias.json': { registros: [{ title: 'Juntar', stage: 'todo', dueDate: '2027-01-02', assignee: 'Ana' }, { title: 'Apagada', stage: 'todo', excluida: true }, { title: 'Feita', stage: 'done' }] },
    'apoio/equipe.json': { registros: [{ nome: 'Ana', minuta: true }, { nome: 'Saiu', minuta: true, ativo: false }] } };
  const lib = { norm, diaLocal: () => '2027-01-03', dataOk: s => /^\d{4}-\d{2}-\d{2}$/.test(s || ''), equipe: () => ['CM', 'Ana', 'Bruno'], gestor: u => norm(u) === 'BRUNO',
    conferir: (u, s) => { const x = JSON.parse(process.env.CMT_USERS_JSON), k = Object.keys(x).find(n => norm(n) === norm(u)); return k && x[k] === s ? k : null; },
    acessos: async u => ({ desembargador: norm(u) === 'CM' }),
    lerGrande: async r => { throw new Error('404 ' + r); },
    lerJson: async r => { if (!arq[r]) throw Object.assign(new Error('404'), { status: 404 }); return { dados: arq[r], sha: 'x' }; } };
  const posts = [], cmt = async (req, res, u) => { posts.push({ u, b: req.body });
    const b = req.body, i = arq['acervo/sessoes/2027-01-29.json'].itens.find(x => x.cnj === b.cnj);
    if (b.acao === 'liberar') { i.dataLiberacao = b.desfazer ? '' : '2027-01-03'; return res.status(200).json({ ok: true, dataLiberacao: i.dataLiberacao }); }
    if (b.acao === 'etapa') { i[b.campo] = b.desfazer ? '' : '2027-01-03'; return res.status(200).json({ ok: true }); }
    if (b.acao === 'situacao') return res.status(200).json({ ok: true, resultado: b.valor });
    if (b.acao === 'responder') return res.status(200).json({ ok: true, task: {} });
    if (b.acao === 'designar') return res.status(200).json({ ok: true, cnj: b.cnj, servidor: b.servidor, corretor: b.corretor });
    return res.status(409).json({ erro: 'Recusado pelo painel.' }); };
  const fichas = [{ processo: A, triagem: { 'Urgência': 'x' }, c: { urgTipo: 'Liminar', urgSit: 'Pendente · não apreciada', urgEm: '2026-12-30' } },
    { processo: B, triagem: { 'Urgência': 'x' }, c: { urgTipo: 'Liminar', urgSit: 'Apreciada · deferida' } },
    { processo: C, triagem: { 'Urgência': 'x' }, c: { urgTipo: 'Efeito suspensivo', urgSit: 'Pendente · não apreciada' } },
    { processo: D, producao: { Destino: 'Monocrática' }, lib: '2027-01-02' }];
  const fontes = { [A]: { processo: A, polo_ativo: 'FULANO', polo_passivo: 'INSS', classe_judicial: 'APELAÇÃO CÍVEL' }, [B]: { processo: B, polo_ativo: 'SEGREDO', Sigiloso: 'Sim' } };
  const mocks = { '_lib.js': lib, '_cmt.js': cmt, 'login.js': { registrarEntrada: async () => {} }, '_ficha.js': { lerOpLeitura: async () => ({ doc: { registros: fichas } }), fonteDe: async c => fontes[c] || null },
    '_sigilo.js': { sigiloDe: f => f && f.Sigiloso === 'Sim' ? 'Sigiloso' : '' },
    '_mono.js': { item: r => ({ cnj: r.processo, mono: !!r.producao, servidor: 'Ana', corretor: 'CM', dataLiberacao: r.lib || '', ctl: r.c || {} }) },
    '_urgbase.js': { filtro: async () => cnj => cnj === A } };
  Object.entries(mocks).forEach(([k, e]) => { require.cache[api(k)] = { id: api(k), filename: api(k), exports: e, loaded: true }; });
  delete require.cache[api('_chegadas.js')]; delete require.cache[api('mcp.js')];
  const h = require(api('mcp.js'));
  const http = async (method, query, body, headers) => { const o = { code: 200, h: {}, body: null, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, status(n) { this.code = n; return this; }, json(x) { this.body = x; return this; }, send(x) { this.body = x; return this; }, end() { return this; } };
    await h({ method, query, body, headers: Object.assign({ host: 'www.gabinete-cmt.com' }, headers) }, o); return o; };
  const ped = m => Object.assign({ client_id: 'claude-gabinete-cmt', redirect_uri: RET, response_type: 'code', code_challenge: DES, code_challenge_method: 'S256', state: 's1' }, m);
  const entrar = async (usuario, senha) => { const r = await http('POST', { rota: 'autorizar' }, ped({ usuario, senha })); return r.code === 302 ? new URL(r.h.location).searchParams.get('code') : r; };
  const tokens = async code => http('POST', { rota: 'token' }, { grant_type: 'authorization_code', code, redirect_uri: RET, code_verifier: VER });
  const usar = tok => async (name, args) => { const r = await http('POST', {}, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { authorization: 'Bearer ' + tok }); return r.code === 200 && r.body.result ? r.body.result : r; };
  return { http, ped, entrar, tokens, usar, posts, arq, logar: async () => usar((await tokens(await entrar('CM', 'senha-cm'))).body.access_token) };
}

test('sem token: 401 com o endereço da autorização; anúncios OAuth coerentes', async () => {
  const m = montar(), r = await m.http('POST', {}, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(r.code, 401); assert.match(r.h['www-authenticate'], /oauth-protected-resource\/api\/mcp/);
  assert.equal((await m.http('GET', { rota: 'recurso' })).body.resource, 'https://www.gabinete-cmt.com/api/mcp');
  assert.deepEqual((await m.http('GET', { rota: 'servidor' })).body.code_challenge_methods_supported, ['S256']);
});
test('retorno só ao Claude: outro endereço é recusado sem redirecionar', async () => {
  const m = montar();
  assert.equal((await m.http('POST', { rota: 'registrar' }, { redirect_uris: ['https://mau.example/cb'] })).code, 400);
  assert.equal((await m.http('POST', { rota: 'registrar' }, { redirect_uris: [RET] })).code, 201);
  const r = await m.http('GET', Object.assign({ rota: 'autorizar' }, m.ped({ redirect_uri: 'https://mau.example/cb' })));
  assert.equal(r.code, 400); assert.equal(r.h.location, undefined);
  const x = await m.http('GET', Object.assign({ rota: 'autorizar' }, m.ped({ state: '"><script>' })));
  assert.equal(x.code, 200); assert.doesNotMatch(x.body, /<script>/);
});
test('senha errada e servidor comum não entram', async () => {
  const m = montar();
  assert.equal((await m.entrar('CM', 'errada')).code, 401);
  assert.equal((await m.entrar('Ana', 'senha-ana')).code, 403);
});
test('PKCE conferido; código não serve de acesso; trocar a senha derruba os acessos', async () => {
  const m = montar(), code = await m.entrar('CM', 'senha-cm');
  assert.equal((await m.http('POST', { rota: 'token' }, { grant_type: 'authorization_code', code, redirect_uri: RET, code_verifier: 'outro' })).code, 400);
  assert.equal((await m.usar(code)('ver_pauta', {})).code, 401);
  const t = (await m.tokens(code)).body;
  assert.equal((await m.usar(t.refresh_token)('ver_pauta', {})).code, 401);
  assert.equal((await m.http('POST', { rota: 'token' }, { grant_type: 'refresh_token', refresh_token: t.refresh_token })).code, 200);
  process.env.CMT_USERS_JSON = JSON.stringify({ CM: 'nova' });
  assert.equal((await m.usar(t.access_token)('ver_pauta', {})).code, 401);
  assert.equal((await m.http('POST', { rota: 'token' }, { grant_type: 'refresh_token', refresh_token: t.refresh_token })).code, 400);
});
test('ver_pauta: etapas, ordem e só sessões publicadas', async () => {
  const m = montar(), r = (await (await m.logar())('ver_pauta', {})).structuredContent;
  assert.deepEqual(r.totais, { processos: 4, pendente: 1, minutado: 1, corrigido: 2, liberado: 0 });
  assert.equal(r.sessao.dias, 26); assert.equal(r.itens[0].cnj, C); assert.equal(r.prazos[0].marco, 'Pautar até');
  assert.ok(!JSON.stringify(r).includes('2027-03-05'));
});
test('ver_gabinete: só urgência pendente, novas antes das históricas; chegadas de entrada; diligências abertas', async () => {
  const m = montar(), r = (await (await m.logar())('ver_gabinete', {})).structuredContent;
  assert.deepEqual([r.urgencias.pendentes, r.urgencias.novas, r.urgencias.historicas, r.urgencias.semData], [2, 1, 1, 1]);
  assert.equal(r.urgencias.itens[0].cnj, A); assert.equal(r.urgencias.itens[0].espera, 4);
  assert.deepEqual([r.chegadas.hoje, r.chegadas.urgentesHoje], [1, 1]);
  assert.deepEqual([r.diligencias.abertas, r.diligencias.vencidas, r.assinatura.total], [1, 1, 1]);
  assert.deepEqual(r.equipe.minutantes, ['Ana']);
});
test('liberação: pela porta do painel, em nome de quem entrou, com desfazer; fora da pauta é recusada', async () => {
  const m = montar(), f = await m.logar(), s = '2027-01-29';
  assert.equal((await f('informar_liberacao', { sessao: s, cnj: '5999999-99.2024.4.03.6000' })).isError, true); assert.equal(m.posts.length, 0);
  assert.equal((await f('informar_liberacao', { sessao: s, cnj: C })).structuredContent.dataLiberacao, '2027-01-03');
  assert.deepEqual(m.posts[0], { u: 'CM', b: { acao: 'liberar', sessao: s, cnj: C, desfazer: false } });
  assert.equal((await f('informar_liberacao', { sessao: s, cnj: C, desfazer: true })).structuredContent.dataLiberacao, '');
});
test('lote: só corrigidos e sem intercorrência em aberto', async () => {
  const m = montar(), r = (await (await m.logar())('informar_liberacao_lote', { sessao: '2027-01-29', cnjs: [A, B, C, D] })).structuredContent;
  assert.deepEqual(r.liberados, [C]); assert.equal(r.recusados, 3); assert.equal(r.restantes, 0);
});
test('designar mantém o nome não informado; fora da equipe é recusado; erro do painel chega à pessoa', async () => {
  const m = montar(), f = await m.logar();
  assert.deepEqual((await f('designar', { cnj: A, servidor: 'bruno' })).structuredContent, { ok: true, cnj: A, servidor: 'Bruno', corretor: 'CM' });
  assert.equal((await f('designar', { cnj: A, servidor: 'Fulano' })).isError, true);
  assert.match((await f('registrar_assinatura', { cnj: A })).content[0].text, /Recusado pelo painel/);
  assert.equal((await f('marcar_situacao', { sessao: '2027-01-29', cnj: A, situacao: 'Outra' })).isError, true);
});
test('leituras marcadas como leitura; gravações, não', async () => {
  const m = montar(), t = (await m.tokens(await m.entrar('CM', 'senha-cm'))).body.access_token;
  const l = (await m.http('POST', {}, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { authorization: 'Bearer ' + t })).body.result.tools;
  assert.deepEqual(l.filter(x => x.annotations.readOnlyHint).map(x => x.name), ['ver_pauta', 'ver_gabinete', 'ver_ficha', 'ver_avisos', 'ver_calendario', 'ver_ementario']);
  assert.ok(l.every(x => !x.fn));
});
test('trocar a senha própria do Desembargador também derruba os acessos dele', async () => {
  const m = montar(); process.env.CMT_SENHA_DESEMBARGADOR = 'uma';
  try {
    const t = (await m.tokens(await m.entrar('CM', 'senha-cm'))).body.access_token;
    assert.ok((await m.usar(t)('ver_pauta', {})).structuredContent);
    process.env.CMT_SENHA_DESEMBARGADOR = 'outra';
    assert.equal((await m.usar(t)('ver_pauta', {})).code, 401);
  } finally { delete process.env.CMT_SENHA_DESEMBARGADOR; }
});
test('ver_ficha: só blocos preenchidos, etapa da pauta; sigiloso sem partes nem textos; sem ficha é recusado', async () => {
  const m = montar(), f = await m.logar(), r = (await f('ver_ficha', { cnj: A })).structuredContent;
  assert.deepEqual([r.sessao, r.item, r.etapa, r.servidor, r.sigiloso], ['2027-01-29', '1', 'pendente', 'Ana', false]);
  assert.deepEqual(r.blocos.find(b => b.titulo === 'Partes'), { titulo: 'Partes', texto: 'FULANO × INSS' });
  assert.ok(r.blocos.every(b => b.texto));
  const s = (await f('ver_ficha', { cnj: B })).structuredContent;
  assert.equal(s.sigiloso, true); assert.deepEqual(s.blocos, []); assert.ok(!JSON.stringify(s).includes('SEGREDO'));
  assert.equal((await f('ver_ficha', { cnj: '5999999-99.2024.4.03.6000' })).isError, true);
});
test('ver_avisos: dúvida, pedido, sustentação, urgência e o que ficou pronto; resumo do dia; o já liberado não avisa', async () => {
  const m = montar();
  Object.assign(m.arq['acervo/sessoes/2027-01-29.json'].itens[3], { dataLiberacao: '2027-01-03' });
  m.arq['apoio/equipe-pendencias.json'].registros.push({ id: 'd1', title: 'Dúvida · ' + C, description: 'Aplica o tema?', stage: 'todo', assignee: 'CM', creator: 'Ana', numero: C, criadoEm: '2027-01-04T01:30:00Z' }, { id: 'x', title: 'De outro', stage: 'todo', urgency: 'Urgente', assignee: 'Ana' },
    { id: 'p1', title: 'Pedido de adiamento · ' + A, razao: 'Falta mídia', stage: 'todo', assignee: 'Bruno', creator: 'Ana', numero: A, sessao: '2027-01-29' });
  m.arq['apoio/sustentacoes.json'] = { registros: [{ cnj: A, tipo: 'Presencial', data: '2027-01-29', recebidoEm: '2027-01-02T12:00:00Z', advogado: 'Fulano' }, { cnj: B, tipo: 'Preferência', data: '2026-12-01', recebidoEm: '2027-01-02T12:00:00Z' }] };
  const r = (await (await m.logar())('ver_avisos', {})).structuredContent, n = t => r.itens.filter(x => x.tipo === t).map(x => x.cnj);
  assert.deepEqual(['corrigido', 'urgencia', 'duvida', 'pedido', 'sustentacao', 'preferencia'].map(n), [[C], [A], [C], [A], [A], []]);
  assert.equal(r.itens.find(x => x.tipo === 'duvida').detalhe, 'Aplica o tema?'); assert.equal(r.responder, 2);
  assert.deepEqual([r.dia.entradas, r.dia.entradasUrgentes, r.dia.liberadas, r.dia.saidas, r.dia.prontas], [1, 1, 1, 1, 1]);
});
test('responder_deliberacao: deferir grava a situação e a resposta; indeferir, só a resposta; dúvida não se defere', async () => {
  const m = montar(), P = m.arq['apoio/equipe-pendencias.json'].registros, s = '2027-01-29';
  P.push({ id: 'p1', title: 'Pedido de retirada · ' + A, stage: 'todo', creator: 'Ana', numero: A, sessao: s }, { id: 'd1', title: 'Dúvida', stage: 'todo', assignee: 'CM' });
  const f = await m.logar();
  assert.equal((await f('responder_deliberacao', { id: 'd1', resposta: 'Deferir' })).isError, true); assert.equal(m.posts.length, 0);
  assert.equal((await f('responder_deliberacao', { id: 'p1', resposta: 'Deferir' })).structuredContent.resposta, 'Retirada deferida.');
  assert.deepEqual(m.posts.map(x => [x.b.acao, x.b.valor || x.b.texto]), [['situacao', 'Retirado'], ['responder', 'Retirada deferida.']]);
  await f('responder_deliberacao', { id: 'p1', resposta: 'Indeferir' });
  assert.equal(m.posts.length, 3); assert.equal(m.posts[2].b.texto, 'Retirada indeferida.');
  await f('responder_deliberacao', { id: 'd1', resposta: 'De acordo' }); assert.equal(m.posts[3].b.texto, 'De acordo.');
});
test('ementário: por gabinete, com filtros contados sob os demais e o endereço que abre o precedente', async () => {
  const x = (id, t, g, d, m, k, a) => ({ id, t, g, n: A, c: 'ApCiv', d, rl: 'CARLOS MUTA', m, k, a, x: '', r: '', s: 'Tese.', e: 'EMENTA.' });
  const e = api('_ementario.json'); require.cache[e] = { id: e, filename: e, loaded: true, exports: { itens: [x('A1', 'A', 'A', '2026-12-07', 'Civil', 'Provido', 'Seguro'), x('A2', 'A', 'A', '2026-10-01', 'Civil', 'Desprovido', 'Seguro'), x('M1', 'M', 'A', '2026-09-01', '', 'Desprovido', 'Nego'), x('C1', 'A', 'B', '2026-12-01', 'Civil', 'Provido', 'Outro')] } };
  const M = require('module'), res = M._resolveFilename; M._resolveFilename = function (r, ...y) { return r === './_ementario.json' ? e : res.call(this, r, ...y); };
  try {
    const f = await montar().logar(), r = (await f('ver_ementario', { resultado: 'Desprovido', tipo: 'acordao' })).structuredContent;
    assert.deepEqual([r.total, r.itens[0].id, r.itens[0].relator], [1, 'A2', 'Carlos Muta']);
    assert.deepEqual(r.filtros.resultado, [{ valor: 'Provido', n: 1 }, { valor: 'Desprovido', n: 1 }]); assert.deepEqual(r.filtros.tipo.map(y => y.n), [1, 1]);
    assert.equal(r.itens[0].link, 'https://www.gabinete-cmt.com/compendio/#v=ement&proc=' + A + '&abre=A-2026-10-01');
    assert.equal((await f('ver_ementario', { dias: 60 })).structuredContent.total, 1);
    assert.match((await f('ver_ementario', { gabinete: 'B' })).structuredContent.itens[0].link, /\/amicus\//);
    assert.equal((await f('ver_ementario', { resultado: 'Talvez' })).isError, true);
  } finally { M._resolveFilename = res; delete require.cache[e]; }
});
test('ver_calendario: semanas inteiras, marcos com a ordem da sessão, produção e sessão não publicada fora', async () => {
  const m = montar(), f = await m.logar(), r = (await f('ver_calendario', {})).structuredContent, d = x => r.dias.find(y => y.data === x);
  assert.equal(r.dias.length % 7, 0); assert.equal(r.dias[0].data, '2026-12-27'); assert.equal(d('2026-12-27').fora, true);
  assert.deepEqual(d('2027-01-08').marcos, [{ letra: 'P', ordem: 2, sessao: '2027-02-12' }]); assert.equal(d('2027-01-29').marcos[0].letra, 'S');
  assert.equal(r.votos, 3); assert.deepEqual(r.sessoes.map(x => x.data), ['2027-01-29', '2027-02-12']); assert.ok(!JSON.stringify(r).includes('2027-03-05'));
  assert.equal((await f('ver_calendario', { mes: '2027-02' })).structuredContent.dias[0].data, '2027-01-31');
  assert.equal((await f('ver_calendario', { mes: '2027-13' })).isError, true);
});
