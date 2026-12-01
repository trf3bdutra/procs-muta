'use strict';
/* Comportamento do painel da extensão HERO18810 (não só o texto do código): o painel de verdade, montado pela prévia
   (scripts/extensao/previa.py), roda num Chrome sem janela com a API simulada; o teste abre um processo e confere o que a
   pessoa vê. Sem Playwright ou Chrome na máquina, o teste é pulado (a publicação na Vercel não depende dele). */
const { test } = require('node:test'), assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), http = require('node:http'), { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '../../..');
let pw = null;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) {} }
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => fs.existsSync(f));
const pular = !pw || !CHROME ? 'sem Playwright/Chrome nesta máquina' : false;
if (process.env.HERO_TEST_REQUIRED === '1' && pular) throw new Error(pular);

const CNJ = '5033560-12.2026.4.03.0000';
const FICHA = JSON.parse(fs.readFileSync(path.join(ROOT, 'padrao/ficha.json'), 'utf8'));
function apiFalsa(op, sig) {
  return (url) => {
    const u = new URL(url, 'http://x'), q = u.searchParams;
    if (u.pathname === '/api/login') return { usuario: 'Bruno', gestor: true, perfil: 'desembargador' };
    if (u.pathname === '/api/sessoes') return q.get('pedidos') ? { registros: [{ id: 'so-1', tipo: 'Presencial', cnj: CNJ, data: '2026-12-07', advogado: 'Fulana', oab: 'MS 1', estado: 'vinculado', vinculo: { sessao: '2026-12-07', item: '3' } }] } : { sessoes: [{ date: '2026-12-07' }] };
    if (u.pathname === '/api/pauta') {
      if (q.get('ficha')) return { ficha: FICHA, operacional: op, fonte: { classe_judicial: 'ApCiv - APELAÇÃO CÍVEL', Assunto: 'Atraso na Entrega do Imóvel', polo_ativo: 'A', polo_passivo: 'CEF' }, sinais: [], gestor: true, controles: {} };
      if (q.get('prontuario')) return { processo: CNJ, prontuario: null, atualizadoEm: '', cartoes: [] };
      if (q.get('sigilo')) return sig;
      if (q.get('data')) return { itens: [{ cnj: CNJ, item: '3', classe: 'ApCiv - APELAÇÃO CÍVEL', assunto: 'Atraso', servidor: 'Rodrigo', dataMinuta: '2026-11-13' }] };
    }
    return {};
  };
}
async function abrir(op, sig) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'hero-comp-'));
  execFileSync('python3', [path.join(ROOT, 'scripts/extensao/previa.py'), '--saida', saida]);
  const responder = apiFalsa(op, sig);
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(responder(req.url))); return; }
    const f = path.join(saida, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(saida) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end(); return; }
    res.setHeader('Content-Type', /\.html$/.test(f) ? 'text/html' : /\.js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : /\.json$/.test(f) ? 'application/json' : 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(ok => srv.listen(0, ok));
  let b; const fim = async () => { try { if (b) await b.close(); } finally { await new Promise(ok => srv.close(ok)); fs.rmSync(saida, { recursive: true, force: true }); } };
  try {
  b = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const pg = await b.newPage({ viewport: { width: 520, height: 1400 } });
  const erros = []; pg.on('pageerror', e => erros.push(e.stack || e.message));
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/painel/painel.html');
  await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
  /* o "PJe" informa o processo aberto, como o conteudo-pje.js faria */
  await pg.evaluate(cnj => { var reg = { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' }; window.chrome.storage.session.set({ 'aba:1': reg }); }, CNJ);
  await pg.waitForSelector('.pm-pills', { timeout: 15000 });
  return { pg, erros, fim };
  } catch (e) { await fim(); throw e; }
}

test('painel: abre o processo com sigla, etapas, roteiros e notas; sem erro de script', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tema': 'IMO-A' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: { sessoes: [{ sessao: '2026-12-07', item: '3', resultado: '' }] }, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    assert.equal(await pg.textContent('.pc-cl'), 'ApCiv', 'sigla da classe');
    const pil = await pg.$$eval('.pm-pl', L => L.map(x => ({ t: x.textContent.trim(), c: x.className })));
    assert.ok(pil.some(x => /^Minuta: Rodrigo · 13\/11\/2026$/.test(x.t) && /k-min ok/.test(x.c)), 'minuta verde com nome e data: ' + JSON.stringify(pil));
    assert.ok(!pil.some(x => /Liberada/.test(x.t)), 'sem "Liberada" sem as caixas do editor nem registro');
    assert.deepEqual(await pg.$$eval('.hero-main-tabs [data-rot]', L => L.map(b=>b.dataset.rot)), ['res'], 'Resumo e Autos na área Processo');
    assert.ok(await pg.$('.hero-main-tabs [data-aba="Autos"]'), 'Autos em aba própria');
    assert.ok(await pg.$('.hero-tipo-ref'), 'tipo de julgamento no cartão');
    assert.equal(await pg.$$eval('.hero-sn-ind [data-sn-kind]', L => L.length), 3, 'sinalizações independentes');
    assert.ok(await pg.$('.hero-ann-unified button[title="Incluir anotação"]'), 'inclusão de sínteses e anotações no cartão');
    assert.ok(!(await pg.$('#hs-mod')), 'todos os módulos carregaram');
    assert.deepEqual(P.erros, [], 'sem erro de script');
    /* Roteiro de produção: perfil acórdão, sem Pauta e julgamento (está na aba Pauta) */
    await pg.click('#tab-pront');
    await pg.click('.hero-main-tabs [data-rot="pro"]');
    await pg.waitForSelector('.hero-minuta-roteiro', { timeout: 15000 });
    assert.equal(await pg.getAttribute('.hero-main-tabs [data-rot="pro"]','aria-selected'),'true');
    const prod = await pg.$$eval('.hero-minuta-secao[data-cc]', L => L.map(x => x.getAttribute('data-cc')));
    assert.deepEqual(prod,['minuta-relatorio','minuta-questoes','minuta-solucao','minuta-fundamentacao','minuta-sucumbencia','minuta-dispositivo']);
    await pg.click('.hero-minuta-nav-steps [data-minuta-nav="solucao"]');
    await pg.waitForSelector('#pv-julgamento', { timeout: 15000 });
    assert.ok((await botoes(pg)).includes('Desprovido'), 'resultado de recurso na seção Solução');
    assert.equal(await pg.$$eval('.gbody [data-fk="producao.Destino"]', L=>L.length),0,'destino não se repete no roteiro');
    /* O pedido do processo fica na aba Solicitações da ficha; os pedidos da sessão na subaba Solicitações da Pauta. */
    await pg.evaluate(() => window.MutaAbas.ir('pauta'));
    await pg.waitForSelector('.pa-it', { timeout: 15000 });
    assert.equal(await pg.textContent('.pa-it .pa-cl'), 'ApCiv');
    assert.match(await pg.textContent('.pa-it .pa-al'), /Sustentação/);
    await pg.click('[data-pa="aba:so"]');
    await pg.waitForSelector('#pauta-app .pa-ped', { timeout: 15000 });
    assert.match(await pg.textContent('#pauta-app .pa-so .pc-sh'), /1 pedidos/);
    const pedido = await pg.textContent('#pauta-app .pa-ped');
    assert.match(pedido, /Presencial/);
    assert.match(pedido, /item 3/);
    assert.ok(pedido.includes(CNJ) && pedido.includes('Fulana'), 'pedido identificado e vinculado à sessão');
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('painel: processo sigiloso sem liberação bloqueia a leitura dos autos e mostra o aviso', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: {}, producao: {}, pauta: {}, controles: {} }, { sigilo: 'Segredo de Justiça', liberado: false, porque: '' });
  try {
    const { pg } = P;
    await pg.waitForSelector('.status-sigilo[data-estado="restrito"]', { timeout: 15000 });
    assert.equal(await pg.evaluate(() => window.MutaSigilo.bloqueado()), true);
    await pg.click('.status-sigilo[data-estado="restrito"]');
    await pg.waitForSelector('.hero-steps.hero-steps-mon .hero-sig-details .sg-b', { timeout: 15000 });
    assert.match(await pg.textContent('.hero-steps .hero-sig-details .sg-b'), /Segredo de Justiça · leitura e gravação do inteiro teor bloqueadas/);
    assert.ok(await pg.$('.sg-b [data-sg="abrir"]'), 'liberar com senha');
    assert.equal(await pg.evaluate(() => window.MutaSigilo.bloqueado()), true);
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* prontuário universal (prévia): painel Julgamento na Produção, com as opções pelo pronunciamento e pelo tipo de julgamento */
async function abrirUniversal(op) {
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
  const url = P.pg.url().replace('/painel/painel.html', '/painel/universal.html');
  await P.pg.goto(url);
  await P.pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
  await P.pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
  await P.pg.click('#tab-pront');
  await P.pg.waitForSelector('.hero-main-tabs [data-rot="pro"]', { timeout: 15000 });
  await P.pg.click('.hero-main-tabs [data-rot="pro"]');
  await P.pg.waitForSelector('.hero-minuta-roteiro', { timeout: 15000 });
  await P.pg.click('.hero-minuta-nav-steps [data-minuta-nav="solucao"]');
  await P.pg.waitForSelector('#pv-julgamento', { timeout: 15000 });
  return P;
  } catch(e) { const diagnostico = await P.pg.evaluate(() => ({ abas: [...document.querySelectorAll('.hero-main-tabs button')].map(x=>[x.textContent,x.getAttribute('aria-selected')]), corpo: document.querySelector('.gbody')?.innerText?.slice(0,800) || '', gabinete: document.querySelector('#gab')?.innerText?.slice(0,800) || '' })).catch(()=>({})); await P.fim(); throw new Error(e.message+'\nErros da página: '+P.erros.join('\n')+'\nEstado: '+JSON.stringify(diagnostico),{cause:e}); }
}
const RJ = '[data-fk="producao.Voto - Resultado"],[data-ch="producao.Voto - Resultado"]';
const botoes = pg => pg.$$eval('#pv-julgamento :is(' + RJ + ')', L => L.map(x => x.tagName === 'SELECT' ? [].map.call(x.options, o => o.value).filter(Boolean) : [x.getAttribute('data-v')]).flat());
test('universal: Julgamento do acórdão — resultado de recurso, tese e precedentes, um só lugar de edição', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { Destino: 'Sessão', 'Voto - Resultado': 'Negado provimento' }, pauta: {}, controles: {} };
  const P = await abrirUniversal(op);
  try {
    const { pg } = P;
    assert.match(await pg.textContent('#pv-julgamento'), /Solução do julgamento/);
    assert.ok(await pg.$('[data-cc="minuta-fundamentacao"] [data-fk="producao.Tese jurídica adotada"]'), 'tese na Fundamentação');
    assert.equal(await pg.$$eval('#hero-encaminhamento [data-fk="triagem.Hipóteses Monocrática"]', L=>L.length),0,'sem art. 932 em acórdão');
    const R = await botoes(pg);
    assert.ok(R.includes('Desprovido') && !R.includes('Deferido'), 'opções de recurso: ' + R.join(', '));
    const escolhido = await pg.evaluate(() => { const p=document.querySelector('#pv-julgamento'),sel=p.querySelector('select[data-fk="producao.Voto - Resultado"]'),bt=p.querySelector('[data-ch="producao.Voto - Resultado"].on');return sel?sel.value:bt?.dataset.v;});
    assert.equal(escolhido, 'Desprovido', '"Negado provimento" convertido');
    if (process.env.HERO_FOTO) await pg.screenshot({ path: process.env.HERO_FOTO + '-ac.png', fullPage: true });
    assert.equal(await pg.$$eval(RJ, L => L.filter(x => !x.closest('#pv-julgamento')).length), 0, 'resultado editável só no Julgamento');
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});
test('universal: Julgamento da monocrática e da urgência — hipótese do art. 932 e opções próprias', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { Destino: 'Monocrática', 'Mono - Tipo de ato': 'Decisão monocrática (art. 932)' }, pauta: {}, controles: {} };
  const P = await abrirUniversal(op);
  try {
    const { pg } = P;
    await pg.click('.hero-main-tabs [data-rot="tri"]');assert.ok(await pg.$('#hero-encaminhamento [data-fk="triagem.Hipóteses Monocrática"]'), 'art. 932 no Encaminhamento');await pg.click('.hero-main-tabs [data-rot="pro"]');await pg.click('.hero-minuta-nav-steps [data-minuta-nav="solucao"]');
    assert.ok(await pg.$('[data-cc="minuta-fundamentacao"] [data-fk="producao.Mono - Fundamento"]'), 'precedente ou fundamento na Fundamentação');
    assert.ok((await botoes(pg)).includes('Desprovido'));
    if (process.env.HERO_FOTO) await pg.screenshot({ path: process.env.HERO_FOTO + '-mono.png', fullPage: true });
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
  const P2 = await abrirUniversal(Object.assign({}, op, { producao: { Destino: 'Monocrática', 'Mono - Tipo de ato': 'Decisão de urgência' } }));
  try {
    const R = await botoes(P2.pg);
    assert.ok(R.includes('Deferido') && !R.includes('Desprovido'), 'urgência: ' + R.join(', '));
    assert.equal(await P2.pg.$$eval('#hero-encaminhamento [data-fk="triagem.Hipóteses Monocrática"]', L=>L.length),0,'urgência não é enquadramento no art. 932');
    assert.equal(await P2.pg.$$eval('[data-cc="minuta-sucumbencia"]', L=>L.length),0,'sem sucumbência na urgência');
  } finally { await P2.fim(); }
});

test('universal v53: Encaminhamento na Triagem, Monitoramento e sinalizações no Resumo', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Seleção Prévia': 'SELECIONADO PREVIAMENTE', META: 'Sim', Avisos: 'x', 'Registro - Situação atual': 'Acervo importado' }, producao: { Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: 'x', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.click('#tab-pront');
    await pg.waitForSelector('.hero-main-tabs [data-rot="tri"]', { timeout: 15000 });
    await pg.click('.hero-main-tabs [data-rot="tri"]');
    /* Encaminhamento é a segunda face do prontuário (seta ›), não aba do rodapé */
    assert.ok(!(await pg.$('#hero-dock-tab-acompanhamento')), 'sem a aba Encaminhamento no rodapé');
    await pg.waitForSelector('.gbody #hero-encaminhamento', { state: 'visible', timeout: 15000 });
    assert.equal(await pg.getAttribute('.hero-main-tabs [data-rot="tri"]', 'aria-selected'), 'true', 'Encaminhamento na Triagem');
    assert.ok(await pg.$('#hero-encaminhamento [data-fk="producao.Destino"]'), 'destino no Encaminhamento');
    assert.equal(await pg.inputValue('#hero-encaminhamento [data-fk="triagem.Seleção Prévia"]'),'SELECIONADO PREVIAMENTE');
    assert.ok(await pg.$('#hero-encaminhamento .pm-sitj'), 'situação para julgar no Encaminhamento');
    await pg.click('#tab-processo');assert.ok(await pg.$('.hero-designacoes [data-fk="origem.Responsável"]'), 'responsável na faixa de designações');
    assert.ok(!(await pg.$('.pv-flowbox .pm-sitj')), 'sem duplicação na faixa de etapas');
    assert.ok(await pg.$('.hero-top-page .hero-reg-acervo'), 'registro no acervo em Autuação');
    assert.equal(await pg.getAttribute('.hero-main-tabs [data-rot="res"]','aria-selected'),'true');
    await pg.click('.hero-sn-ind [data-sn-kind="av"]');
    await pg.waitForSelector('#hero-dock-pane-sinalizacoes #g-sn', { timeout: 15000 });
    assert.equal(await pg.getAttribute('.hero-sn-ind [data-sn-kind="av"]','aria-pressed'),'true');
    assert.ok(await pg.$('#hero-dock-pane-sinalizacoes .sn-i.av'), 'avisos na categoria selecionada');
    /* as sinalizações ocupam o lugar das etapas no mesmo cartão */
    const sn = await pg.evaluate(() => ({ noCartao: !!document.querySelector('.hero-steps.hero-steps-sn>#hero-dock-pane-sinalizacoes'), etapasOcultas: !document.querySelector('.hero-steps .pv-flowbox').offsetParent, titulo: document.querySelector('.hero-sn-ind [data-sn-kind="av"]').getAttribute('aria-label') }));
    assert.ok(sn.noCartao && sn.etapasOcultas, 'sinalizações no lugar das etapas: ' + JSON.stringify(sn));
    assert.match(sn.titulo,/Avisos/i);
    await pg.click('.hero-v53-dock-tabs [data-hero-dock=""]');
    assert.ok(await pg.$eval('.hero-steps .pv-flowbox', e => !!e.offsetParent), 'volta às etapas');
    /* Monitoramento é uma terceira visão do cartão Etapas, sem janela sobreposta. */
    await pg.click('.hero-case-status .status-meta');
    await pg.waitForSelector('.hero-steps.hero-steps-mon>#hero-dock-pane-monitoramento .ct-i.meta', { state: 'visible', timeout: 15000 });
    assert.equal(await pg.getAttribute('.hero-v53-dock-tabs [data-hero-dock="monitoramento"]','aria-pressed'),'true');
    assert.equal(await pg.getAttribute('.hero-case-status .status-meta','aria-pressed'),'true');
    assert.ok(!(await pg.$('#hero-mon-dlg')), 'sem diálogo');
    assert.ok(await pg.$eval('.hero-steps .pv-flowbox', e => !e.offsetParent), 'etapas substituídas');
    await pg.click('.hero-sn-ind [data-sn-kind="av"]');
    await pg.waitForSelector('.hero-steps.hero-steps-sn>#hero-dock-pane-sinalizacoes', { state: 'visible', timeout: 15000 });
    assert.ok(await pg.$eval('#hero-dock-pane-monitoramento', e => e.hidden), 'visões mutuamente exclusivas');
    await pg.click('.hero-case-status .status-meta');
    await pg.waitForSelector('.hero-steps.hero-steps-mon>#hero-dock-pane-monitoramento', { state: 'visible', timeout: 15000 });
    await pg.click('.hero-case-status .status-meta');
    assert.ok(await pg.$eval('.hero-steps .pv-flowbox', e => !!e.offsetParent), 'mesmo indicador volta às etapas');
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

/* 0.73 · organização do prontuário universal: abas das faces sem as setas, Diligências e Deliberações na faixa de abas,
   etapa atual distinta, sinalizações com rótulo e um só "Ler os autos" (nas outras abas, aviso que leva à aba Autos) */
test('universal v53: quatro subabas, sinalizações na barra, cinco páginas no rodapé e leitura em Autos', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-steps-head .hero-sn-ind', { timeout: 15000 });
    const v = await pg.evaluate(() => {
      const vis = e => !!(e && e.offsetParent);
      return {
        setas: [...document.querySelectorAll('.hero-header-nav>button[aria-label^="Próxima"],.hero-header-nav>button[aria-label^="Anterior"]')].filter(vis).length,
        faces: [...document.querySelectorAll('.hero-v53-tabs button')].filter(vis).map(b => b.textContent.trim()),
        abas: [...document.querySelectorAll('#pv-nav-main button')].filter(vis).map(b => b.querySelector('b').textContent.trim()),
        etapas: [...document.querySelectorAll('.pv-stage')].map(e => e.className),
        rotulos: [...document.querySelectorAll('.pv-snr')].map(e => e.textContent),
        lerAutos: [...document.querySelectorAll('[data-au="ler"]')].filter(vis).length,
        frase: (document.body.innerText.match(/Abra os autos digitais/g) || []).length
      };
    });
    assert.equal(v.setas, 0, 'sem setas de navegação');
    assert.deepEqual(v.faces,['Resumo','Autos']);
    assert.ok(await pg.$('.hero-steps-head .hero-sn-ind'), 'sinalizações na barra do cartão Etapas');
    assert.equal(await pg.locator('.hero-header-nav .hero-face-label').count(),0,'sem face antiga');
    assert.equal(await pg.$$eval('.hero-case-status .hero-status-icon[data-ativo="false"]', L => L.filter(x => x.offsetParent).length),0,'ícones inativos ocultos');
    await pg.click('.hero-v53-dock-tabs [data-hero-dock="monitoramento"]');
    await pg.waitForSelector('.hero-steps.hero-steps-mon>#hero-dock-pane-monitoramento');
    await pg.click('.hero-v53-dock-tabs [data-hero-dock=""]');
    assert.deepEqual(v.abas, ['Processo', 'Prontuário', 'Corretor', 'Repertório'], 'faixa principal sem gestão duplicada');
    for (const [id, nome] of [['tab-gab','Gabinete'], ['tab-pauta', 'Pauta'], ['tab-dil', 'Diligências'], ['tab-urg','Urgências'], ['tab-del', 'Deliberações']]) {
      const seletor = '.layout>aside #tu-gestao #' + id;
      await pg.waitForSelector(seletor, { state: 'visible', timeout: 15000 });
      assert.equal(await pg.locator(seletor).getAttribute('aria-label'), nome);
      assert.equal(await pg.locator('#' + id).count(), 1, nome + ' sem duplicação');
      await pg.click(seletor);
      await pg.waitForSelector('#panel-' + id.slice(4), { state: 'visible', timeout: 15000 });
    }
    await pg.click('#tab-processo');
    assert.ok(v.etapas.some(c => /\bok\b/.test(c)) && v.etapas.some(c => /\bat\b/.test(c)) && v.etapas.some(c => /\bpend\b/.test(c)), 'feita, atual e pendente: ' + v.etapas.join(' | '));
    for (const k of ['pd','ic','av']) assert.ok(await pg.locator('.hero-steps-head [data-sn-kind="'+k+'"]').getAttribute('aria-label'), 'sinalização com rótulo acessível: '+k);
    assert.equal(v.lerAutos, 0, 'leitura exclusiva da aba Autos');
    await pg.click('.hero-sn-ind [data-sn-kind="av"]');
    await pg.waitForSelector('#hero-dock-pane-sinalizacoes .hero-ann-unified button[title="Incluir anotação"]',{state:'visible'});
    await pg.click('#hero-dock-pane-sinalizacoes .hero-ann-unified button[title="Incluir anotação"]');
    await pg.waitForSelector('#hero-dock-pane-sinalizacoes textarea[placeholder="Registrar anotação"]',{state:'visible'});
    await pg.click('.hero-v53-dock-tabs [data-hero-dock=""]');
    assert.ok(v.frase <= 1, 'sem a frase repetida');
    await pg.click('#tab-pront');
    await pg.waitForSelector('.hero-v53-autos-link', { timeout: 15000 });
    assert.equal(await pg.$$eval('[data-au="ler"]', L => L.filter(x => x.offsetParent).length), 0, 'na Triagem, só o aviso');
    await pg.click('.hero-v53-autos-link');
    await pg.waitForSelector('#g-lei [data-au="ler"]', { timeout: 15000 });
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.73.5: Controle dentro dos Ajustes, Gerador na Produção e cabeçalho do resumo no padrão do painel', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Assunto detalhado': 'Saúde — vosoritida para acondroplasia', 'Detalhamento do caso': 'Apelação da União e remessa necessária em ação de obrigação de fazer.' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrirUniversal(op);
  try {
    const { pg } = P;
    const cab = await pg.evaluate(() => { const b = document.querySelector('button.hero-case-detail'), s = b && getComputedStyle(b); return s ? [s.textAlign, s.borderTopStyle, s.backgroundColor] : null; });
    assert.ok(cab, 'detalhamento no cabeçalho'); assert.equal(cab[0], 'left'); assert.notEqual(cab[1], 'outset', 'sem o botão padrão do navegador');
    await pg.evaluate(() => window.MutaAbas.ir('ctl'));
    await pg.waitForSelector('#pv-ajustes-ctl:not([hidden]) #ctl-app', { timeout: 10000 });
    assert.equal(await pg.evaluate(() => document.getElementById('pv-ajustes-dialog').open), true, 'Controle abre nos Ajustes, sem tela à parte');
    assert.match(await pg.evaluate(() => document.getElementById('pv-ajustes-ctl').innerText), /Prazos/);
    await pg.evaluate(() => document.getElementById('pv-ajustes-ok').click());
    await pg.evaluate(() => window.MutaGabinete.irGerador());
    await pg.waitForSelector('.hero-v53-gerador #ger-app :is(.gr-doc,.hero-ger-sheet)', { timeout: 10000 });
    assert.equal(await pg.evaluate(() => document.querySelectorAll('#ger-app').length), 1);
    assert.match(await pg.evaluate(() => document.getElementById('ger-app').innerText), /RELATÓRIO|Relatório/);
    assert.equal(await pg.locator('#panel-min #ger-app').count(),0,'Corretor não tem o Gerador');
  } finally { await P.fim(); }
});

test('universal 0.74.2: faixa das abas sem caixa, títulos sem repetição em Autos e hierarquia padronizada', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-v53-tabs', { timeout: 15000 });
    await pg.click('.hero-v53-tabs [data-aba="Autos"]');
    await pg.waitForSelector('#g-docs', { timeout: 15000 });
    assert.equal(await pg.locator('#g-lei>.pc-sh [data-au="ler"]').count(),1,'botão de leitura no cabeçalho');
    assert.equal(await pg.locator('#g-lei [data-au="ler"]').count(),1,'sem botão duplicado');
    const v = await pg.evaluate(() => {
      const cs = e => getComputedStyle(e), pm = document.querySelector('#gab .pc.pm');
      return {
        caixa: cs(pm).borderTopWidth + ' ' + cs(pm).backgroundColor,
        merito: !!(document.querySelector('#gab .pc.pm>.pm-mer') && document.querySelector('#gab .pc.pm>.pm-mer').offsetParent),
        titulos: [...document.querySelectorAll('#gab .pc-sh h3')].filter(h => h.offsetParent).map(h => h.textContent.trim()),
        grupos: [...document.querySelectorAll('#g-docs details.pc-s>summary b')].map(b => b.textContent.trim()),
        l1: [...new Set([...document.querySelectorAll('#gab .pc-sh h3')].map(h => cs(h).fontSize + ' ' + cs(h).textTransform))],
        raio: [...new Set([...document.querySelectorAll('#gab section.card:not(.hero-v53-painel):not(#g-lei):not(#g-docs):not(#hero-encaminhamento)')].filter(c => c.offsetParent).map(c => cs(c).borderTopLeftRadius))]
      };
    });
    assert.ok(v.caixa.startsWith('0px '), 'faixa das abas sem caixa');
    assert.equal(v.merito, false, 'fora do Resumo, sem a faixa do mérito');
    assert.deepEqual(v.titulos, ['Leitura dos autos', 'Peças e documentos']);
    assert.ok(v.grupos.includes('Extração e outras peças') && !v.grupos.includes('Teor dos autos · Documentos e peças'), 'grupo da ficha sem repetir o título do cartão: ' + v.grupos);
    assert.deepEqual(v.l1, ['9.5px uppercase'], 'rótulo de cartão num só tamanho (protótipo v53: 9,5px dourado)');
    assert.ok(v.raio.every(r => r === '8px'), 'cartões com um só raio (protótipo v53): ' + v.raio);
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.75: Resumo como o protótipo v53 — sínteses no cabeçalho (destacadas por padrão), sem cartões extras', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Síntese Fática': 'Compra na planta com atraso.', 'Síntese Processual': 'Sentença de procedência.', 'Alegações': 'Há dano moral?' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-v53-highlights', { timeout: 15000 });
    const v = await pg.evaluate(() => ({
      sint: [...document.querySelectorAll('.hero-v53-highlights .hero-v53-highlight')].map(e => e.className.split(' ').pop() + ':' + e.textContent),
      cartoes: document.querySelectorAll('.hero-v53-resumo,.hero-v53-autos-resumo').length,
      ordem: [...document.querySelectorAll('#gab .hero-v53-highlights, #gab .hero-steps, #gab .hero-v53-painel')].map(e => e.className.split(' ').filter(c => /^hero-/.test(c)).pop())
    }));
    assert.deepEqual(v.sint, ['fatica:Compra na planta com atraso.', 'processual:Sentença de procedência.']);
    assert.equal(v.cartoes, 0, 'sem os cartões Resumo do processo e Autos');
    assert.deepEqual(v.ordem, ['hero-v53-highlights', 'hero-steps', 'hero-v53-painel']);
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.74.4: Perfil do processo e Pauta e julgamento como abas de um painel; Ficha completa por botão', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: { sessoes: [{ sessao: '2026-12-07', item: '3', resultado: '' }] }, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-v53-painel', { timeout: 15000 });
    const abas = await pg.$$eval('.hero-v53-painel-tabs [data-painel]', L => L.map(b => b.textContent));
    assert.deepEqual(abas, ['Perfil do processo', 'Pauta e julgamento']);
    assert.equal(await pg.$$eval('#gab details.hero-v53-profile>summary', L => L.filter(s => s.offsetParent).length), 0, 'sem os acordeões soltos');
    await pg.click('.hero-v53-painel-tabs [data-painel="pauta"]');
    const st = await pg.evaluate(() => [...document.querySelectorAll('.hero-v53-painel .hero-v53-profile')].map(d => d.open));
    assert.deepEqual(st, [false, true], 'uma aba aberta por vez');
    await pg.click('.hero-v53-painel-tabs [data-painel="perfil"]');
    assert.deepEqual(await pg.evaluate(() => [...document.querySelectorAll('.hero-v53-painel .hero-v53-profile')].map(d => d.open)), [true, false]);
    await pg.click('.hero-v53-painel-head .hero-v53-ficha-btn');
    await pg.waitForSelector('.hero-v53-ficha-dlg[open] .hero-v53-ficha-body *', { timeout: 15000 });
    await pg.click('.hero-v53-ficha-dlg .hero-v53-dlg-head .btn');
    assert.equal(await pg.$('.hero-v53-ficha-dlg[open]'), null, 'janela fecha');
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.75.1: faixa das subabas colada ao cabeçalho, da mesma cor, e presa no alto ao rolar', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-v53-tabs', { timeout: 15000 });
    await pg.setViewportSize({ width: 500, height: 700 });
    await pg.click('#tab-pront');
    await pg.waitForTimeout(500);
    const v = await pg.evaluate(() => {
      const nav = document.getElementById('hero-area-header-tabs'), topo = document.getElementById('topo-u');
      const antes = { nav: Math.round(nav.getBoundingClientRect().bottom), base: Math.round(topo.getBoundingClientRect().bottom) };
      window.scrollTo(0, 900);
      return { antes, integrado:nav.parentNode===topo, labels:[...nav.children].map(b=>b.textContent.trim()), origemOculta:getComputedStyle(document.querySelector('#gab .hero-v53-tabs')).display==='none', dot:!!topo.querySelector('.hero-cmt-brand .hero-pje-indicator'), cor:getComputedStyle(nav).backgroundColor===getComputedStyle(topo).backgroundColor };
    });
    assert.ok(v.integrado && v.origemOculta && v.dot,'subabas no cabeçalho, sem duplicação, PJe junto ao título');
    assert.deepEqual(v.labels,['Triagem','Produção']);
    assert.ok(Math.abs(v.antes.nav-v.antes.base)<=2,'subabas na última linha do cabeçalho');
    assert.ok(v.cor,'mesma cor do cabeçalho');
    await pg.locator('#hero-area-header-tabs button').filter({hasText:'Produção'}).click();
    await pg.waitForFunction(()=>document.querySelector('#hero-area-header-tabs button[aria-selected=true]')?.textContent==='Produção');
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.75.2: aba aberta ligada ao painel (cor do papel, sem linha de baixo) e estética do Office', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-v53-tabs', { timeout: 15000 });
    const v = await pg.evaluate(() => {
      const b = document.querySelector('.hero-v53-tabs>[aria-selected=true]'), nav = document.querySelector('.hero-header-nav'), cs = getComputedStyle(b);
      return { aba: cs.backgroundColor, painel: getComputedStyle(document.getElementById('gab')).backgroundColor, faixa: getComputedStyle(nav).backgroundColor, divisor: getComputedStyle(nav).borderBottomWidth, inativa: getComputedStyle(document.querySelector('.hero-v53-tabs>button[aria-selected=false]')).backgroundColor, sobrepoe: Math.round(b.getBoundingClientRect().bottom) >= Math.round(nav.getBoundingClientRect().bottom), fonte: cs.fontFamily, titulo: getComputedStyle(document.querySelector('.hero-assunto-stack>span')).fontFamily, ponto: getComputedStyle(document.querySelector('.hero-assunto-stack>span'), '::after').content };
    });
    assert.equal(v.faixa, v.painel, 'cabeçalho branco');
    assert.equal(v.inativa, v.painel, 'abas inativas na cor da folha branca');
    assert.notEqual(v.aba, v.inativa, 'contraste entre ativa e inativa');
    assert.notEqual(v.aba, v.painel, 'aba ativa creme');
    assert.equal(await pg.locator('.hero-first-panel').evaluate(e=>getComputedStyle(e).backgroundColor),v.aba,'primeiro painel na cor da aba ativa');
    assert.equal(await pg.locator('.hero-steps').evaluate(e=>getComputedStyle(e).backgroundColor),v.painel,'card operacional branco sobre creme');
    for(const k of ['acompanhamento','monitoramento','']){await pg.locator('.hero-v53-dock-tabs [data-hero-dock="'+k+'"]').click();assert.equal(await pg.locator('.hero-steps').evaluate(e=>getComputedStyle(e).backgroundColor),v.painel,'mesma superfície em todas as abas internas');}
    assert.equal(v.divisor, '1px', 'divisória fina');
    assert.ok(v.sobrepoe, 'aba ativa se conecta à superfície creme');
    assert.match(v.fonte, /Georgia/); assert.match(v.titulo, /Georgia/); assert.equal(v.ponto, 'none');
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.76: Pauta sem título duplicado, marcos externos e filtros segmentados', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: {}, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.locator('#tu-gestao #tab-pauta').click();
    await pg.waitForSelector('#pauta-app .pa-f .chip', { timeout: 15000 });
    const v = await pg.evaluate(() => {
      const t = document.querySelector('#pauta-app .pa-titulo'), c = document.querySelector('#pauta-app .pa-busca .pa-f .chip'), cs = getComputedStyle(c);
      return { titulo: !!t, marcosDentro: !!document.querySelector('#pauta-app .pa-ses .pa-marcos'), indicadoresDentro: !!document.querySelector('#pauta-app .pa-ses .hero-cmt-pauta-metrics'), raio: cs.borderTopLeftRadius + '|' + cs.borderTopRightRadius, borda: cs.borderTopWidth, metr: [...document.querySelectorAll('#pauta-app .hero-cmt-pauta-metrics b')].map(b => b.textContent) };
    });
    assert.equal(v.titulo, false, 'sem título redundante');
    assert.equal(v.marcosDentro, false, 'marcos fora do card');
    assert.equal(v.indicadoresDentro, false, 'indicadores fora do card');
    assert.equal(v.borda, '1px', 'filtros com borda fina, sem a pílula de contorno grosso');
    assert.notEqual(v.raio, '9999px|9999px');
    assert.equal(v.metr.length,6); assert.equal(v.metr[0],'1'); assert.equal(Number(v.metr[1])+Number(v.metr[4]),Number(v.metr[0]));
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('universal 0.76.1: seção e assunto sempre no cabeçalho; primeiro bloco das faces colado à faixa', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.waitForSelector('.hero-top-classif', { timeout: 15000 });
    const v = await pg.evaluate(() => ({ secao: document.querySelector('.hero-top-classif .hero-secao').textContent, vazia: document.querySelector('.hero-top-classif .hero-secao').classList.contains('hero-secao-vazia'), assunto: document.querySelector('.hero-assunto-stack>span').textContent }));
    assert.deepEqual(v, { secao: 'Seção ?', vazia: true, assunto: 'Atraso na Entrega do Imóvel' }, 'sem seção na fonte, a etiqueta aparece vazia');
    await pg.evaluate(cnj => { window.MutaPje.autuacao=()=>({numero:cnj,classe:'PETIÇÃO CÍVEL (241)',assunto:'Esbulho / Turbação / Ameaça (10445)'}); window.MutaGabinete.render(); }, CNJ);
    await pg.waitForFunction(()=>document.querySelector('.hero-assunto-cnj')?.textContent==='Esbulho / Turbação / Ameaça (10445)');
    assert.match(await pg.locator('.hero-class-only').innerText(),/PETIÇÃO CÍVEL/i);

    await pg.click('.hero-v53-tabs [data-aba="Autos"]');
    await pg.waitForSelector('#g-lei', { timeout: 15000 });
    const a = await pg.evaluate(() => { const l = document.getElementById('g-lei'), n = document.querySelector('.hero-header-nav'), cs = getComputedStyle(l); return { borda: cs.borderTopWidth, gap: Math.round(l.getBoundingClientRect().top - n.getBoundingClientRect().bottom) }; });
    assert.equal(a.borda, '0px', 'Leitura dos autos fora de cartão');
    assert.ok(a.gap <= 2, 'colada à faixa: ' + a.gap);
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

// A conferência de autos não usa a namespace reservada aos botões de sigilo.
test('conferência dos autos: seletor independente de sigilo', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const root = path.resolve(__dirname,'../../..');
  const a = fs.readFileSync(path.join(root,'extensao/autos.js'),'utf8');
  const g = fs.readFileSync(path.join(root,'extensao/gabinete.js'),'utf8');
  const s = fs.readFileSync(path.join(root,'extensao/sigilo.js'),'utf8');
  assert.match(a,/type="checkbox" data-au-sug=/);
  assert.match(g,/dataset\.auSug/);
  assert.doesNotMatch(a,/type="checkbox" data-sg=/);
  assert.match(s,/button\[data-sg="abrir"\]/);
});

test('Autos: card de cobertura separa Localizados e A conferir; produção sem atalho externo',()=>{const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'../../..'),a=fs.readFileSync(path.join(root,'extensao/autos.js'),'utf8'),g=fs.readFileSync(path.join(root,'extensao/gabinete.js'),'utf8');assert.match(a,/function htmlLocalizados\(/);assert.match(a,/Comprovante de preparo/);assert.match(a,/ID na ficha · não localizado/);assert.match(g,/au-coverage-card/);assert.doesNotMatch(g,/>Minutário ↗<\/a>/);});

test('HERO: Processo e Prontuário compartilham a ficha; Pauta recebe Sustentações', { skip: pular, timeout: 90000 }, async () => {
  const P=await abrir({processo:CNJ,origem:{},triagem:{'Tipo de Julgamento':'Apelação'},producao:{Destino:'Sessão'},pauta:{},controles:{}},{sigilo:'',liberado:true,porque:'gestor'});
  try {
    const pg=P.pg;
    await pg.click('#tab-processo');
    const faces=()=>pg.$$eval('.hero-main-tabs>button',L=>L.map(b=>b.textContent.trim().replace(/\s+\d+$/,'')));
    assert.deepEqual(await faces(),['Resumo','Autos']);
    await pg.click('.hero-main-tabs [data-aba="Autos"]');
    assert.equal(await pg.locator('#tab-processo').getAttribute('aria-selected'),'true');
    await pg.click('#tab-pront');
    assert.deepEqual(await faces(),['Triagem','Produção']);
    assert.equal(await pg.locator('#panel-pront').getAttribute('aria-labelledby'),'tab-pront');
    assert.equal(await pg.locator('#gab').count(),1);
    assert.equal(await pg.evaluate(()=>window.MutaGabinete.cnj()),CNJ);
    await pg.evaluate(()=>window.MutaGabinete.ir('Autos'));
    assert.equal(await pg.locator('#tab-processo').getAttribute('aria-selected'),'true');
    assert.equal(await pg.locator('#panel-pront').getAttribute('aria-labelledby'),'tab-processo');
    for(const id of ['tab-gab','tab-pauta','tab-dil','tab-urg','tab-del']) assert.equal(await pg.locator('#tu-gestao #'+id).count(),1);
    await pg.click('#tab-pauta');
    await pg.click('[data-pa="aba:so"]');
    await pg.waitForSelector('#pauta-app .pa-so .pa-ped');
    assert.match(await pg.locator('#pauta-app .pa-so').innerText(),/Presencial/);
    await pg.click('#tab-del');
    assert.equal(await pg.locator('#del-app [data-gx-a="so"],#del-app [data-gx-a="as"]').count(),0);
    assert.equal(await pg.locator('#topo-u>#pv-nav-main>button:not([hidden])').count(),4);
    assert.equal(await pg.locator('.layout>aside #tu-gestao>button:not([hidden])').count(),5);
    await pg.click('#tab-urg'); await pg.waitForSelector('#panel-urg:not([hidden])');
    await pg.click('#tab-gab'); await pg.waitForSelector('#panel-gab:not([hidden])');
    assert.deepEqual(P.erros,[]);
  } finally {await P.fim();}
});

test('universal 0.77.61: cabeçalho do Resumo enxuto, seção por extenso, rótulo do Encaminhamento inteiro e datas dd/mm/aaaa', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg } = P;
    await pg.goto(pg.url().replace('/painel/painel.html', '/painel/universal.html'));
    await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' } }); }, CNJ);
    await pg.click('#tab-pront');
    await pg.evaluate(cnj => { window.MutaPje.autuacao = () => ({ numero: cnj, classe: 'APELAÇÃO CÍVEL (198)', assunto: 'Atraso na Entrega do Imóvel', secao: '2ª Seção', 'Seção competente': '2ª Seção' }); window.MutaGabinete.render(); }, CNJ);
    await pg.waitForSelector('.hero-top-page .pm-top .hero-pront-commands', { state: 'attached', timeout: 15000 });
    const v = await pg.evaluate(() => ({
      fase: document.querySelector('.hero-top-page .pm-fase')?.hidden,
      cmds: [...document.querySelectorAll('.pm-top .hero-pront-command')].map(b => b.textContent.trim()),
      secao: document.querySelector('.hero-top-classif .hero-secao').textContent,
      topo: getComputedStyle(document.documentElement).getPropertyValue('--h53-topo').trim(),
      altura: Math.round(document.getElementById('topo-u').getBoundingClientRect().height) + 'px',
      iso: /\d{4}-\d{2}-\d{2}T/.test(document.querySelector('.hero-top-pages').innerText)
    }));
    assert.equal(v.fase, true, 'sem o rótulo da fase (as Etapas mostram a atual)');
    assert.deepEqual(v.cmds, ['Encaminhamento', 'Indexação'], 'comandos na linha dos dias na tarefa');
    assert.match(v.secao, /^(\dª Seção|Seção \?)$/, 'seção por extenso: ' + v.secao);
    assert.equal(v.topo, v.altura, 'cartão fixo abaixo do cabeçalho medido');
    assert.equal(v.iso, false, 'sem data ISO crua no Resumo');
    await pg.click('.pm-top [data-hero-dialog-open="enc"]');
    await pg.waitForSelector('#hero-pront-dialog-enc .pm-sitj', { timeout: 15000 });
    const w = await pg.evaluate(() => { const g = document.querySelector('#hero-pront-dialog-enc .pm-sitj>.gl').getBoundingClientRect(); return { largura: g.width, altura: g.height }; });
    assert.ok(w.largura > 150 && w.altura < 40, 'rótulo "Situação para julgar" numa linha: ' + JSON.stringify(w));
    assert.deepEqual(P.erros, [], 'sem erro de script');
  } finally { await P.fim(); }
});

test('conformidade 0.78: cinco blocos, nota única, sem interruptor nem prontuário; Trocar chama o editor', { skip: pular, timeout: 90000 }, async () => {
  const op = { processo: CNJ, origem: {}, triagem: {}, producao: { SERVIDOR: 'Rodrigo', MINUTADO: '2026-11-13', Destino: 'Sessão' }, pauta: {}, controles: {} };
  const P = await abrir(op, { sigilo: '', liberado: true, porque: 'gestor' });
  try {
    const { pg, erros } = P;
    await pg.evaluate(cnj => {
      const ps = ['RELATÓRIO', 'Trata-se de apelação à sentença (ID 9999999) que julgou improcedente o pedido.', 'É o relatório.', 'VOTO', 'O Desembargador Federal Carlos Muta (Relator):',
        'Senhores Desembargadores, a apelação não prospera.', 'Na espécie, ' + Array.from({ length: 70 }, (_, i) => 'termo' + i).join(' ') + '.', 'O recurso recurso não prospera.', 'Ante o exposto, nego provimento à apelação.', 'É como voto.'];
      window.__trocas = [];
      window.MutaPje.lerEditor = () => Promise.resolve({ texto: ps.join('\n'), paragrafos: ps.map(t => ({ t })), fonte: 'editor do PJe', numero: cnj });
      window.MutaPje.trocar = l => { window.__trocas.push(l); return Promise.resolve({ ok: true, feitas: l.length, falhas: 0 }); };
      window.MutaAbas.ir('min');
      const w = document.getElementById('min-conf'); if (w && w.tagName === 'DETAILS') w.open = true; if (w) w.dataset.aberto = '1';
      window.MutaConformidade.abrir();
    }, CNJ);
    await pg.waitForSelector('#conf-app .cf-bk', { timeout: 15000 });
    const v = await pg.evaluate(() => ({ t: document.getElementById('conf-app').innerText, blocos: [...document.querySelectorAll('#conf-app .cf-bk > summary b')].map(b => b.textContent), sw: document.querySelectorAll('#conf-app .cf-sw, #conf-app [data-k=fmt], #conf-app .cf-matrix, #conf-app .cf-mx').length, nota: document.querySelector('#conf-app .cf-nota b').textContent, titulo: document.getElementById('mc-resumo').textContent }));
    assert.deepEqual(v.blocos, ['Estrutura do ato', 'Dispositivo e resultado', 'Dados do caso', 'Pendências no texto', 'Estilo do Relator']);
    assert.equal(v.sw, 0, 'sem interruptor, formatação, matriz de ajustes nem minuta-matriz');
    assert.ok(!/prontuário|uma ideia por frase/i.test(v.t), v.t);
    assert.ok(v.titulo.includes(v.nota), 'o título da aba mostra a mesma nota do círculo');
    await pg.evaluate(() => { const d = document.querySelector('#conf-app .cf-bk[data-k=estilo]'); d.open = true; });
    await pg.locator('#conf-app [data-troca]').first().click();
    await pg.waitForFunction(() => window.__trocas.length === 1);
    assert.equal(await pg.evaluate(() => window.__trocas[0][0].novo), 'recurso');
    await pg.screenshot({ path: process.env.HERO_SHOT || path.join(os.tmpdir(), 'hero-conformidade.png'), fullPage: false });
    assert.deepEqual(erros, []);
  } finally { await P.fim(); }
});
