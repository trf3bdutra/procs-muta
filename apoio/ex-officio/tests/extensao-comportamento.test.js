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
function apiFalsa(op, sig, extra) {
  return (url) => {
    if (extra) { const r = extra(url); if (r !== undefined) return r; }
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
/* painel: 'v53' (padrão destes casos) liga o layout anterior; 'pauta' usa o padrão do painel da Pauta (0.82) */
async function abrir(op, sig, painel, extra, opc) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'hero-comp-'));
  execFileSync('python3', [path.join(ROOT, 'scripts/extensao/previa.py'), '--saida', saida]);
  const responder = apiFalsa(op, sig, extra);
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
  await pg.addInitScript(() => { window.__abertas = []; const reg = u => { window.__abertas.push(String(u)); return null; }; window.open = reg; const t = () => { try { if (window.chrome && chrome.tabs) chrome.tabs.create = o => reg(o && o.url); } catch (e) {} }; t(); document.addEventListener('DOMContentLoaded', t); });
  await pg.addInitScript(v => { try { if (v) localStorage.setItem('hero-painel', v); else localStorage.removeItem('hero-painel'); } catch (e) {} }, painel === 'pauta' ? '' : 'v53');
  /* 0.89.4: Deliberações, Diligências e Notificações estão pausadas; os testes desses painéis rodam com a pausa desligada neste navegador */
  await pg.addInitScript(p => { try { if (p) localStorage.removeItem('hero-pausa'); else localStorage.setItem('hero-pausa', '0'); } catch (e) {} }, !!(opc && opc.pausa));
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/painel/painel.html');
  await pg.waitForFunction(() => window.MutaSessao && window.MutaSessao.estado().estado === 'on', null, { timeout: 15000 });
  /* o "PJe" informa o processo aberto, como o conteudo-pje.js faria */
  await pg.evaluate(cnj => { var reg = { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: false, lib: '' }; window.chrome.storage.session.set({ 'aba:1': reg }); }, CNJ);
  await pg.waitForSelector(painel === 'pauta' ? '#gab .hp' : '.pm-pills', { timeout: 15000 });
  return { pg, erros, fim };
  } catch (e) { await fim(); throw e; }
}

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
  await P.pg.waitForSelector('.hero-main-tabs [data-rot="pro"]', { state: 'attached', timeout: 15000 });
  await P.pg.dispatchEvent('.hero-main-tabs [data-rot="pro"]','click');
  await P.pg.waitForSelector('.hero-production-route', { timeout: 15000 });
  await P.pg.click('[data-minuta-nav="step:solucao"]');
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
    await pg.click('[data-minuta-nav="step:fundamentacao"]'); /* as etapas da Produção só montam os campos quando abertas */
    assert.ok(await pg.$('[data-cc="minuta-fundamentacao"] [data-fk="producao.Tese jurídica adotada"]'), 'tese na Fundamentação');
    await pg.click('[data-minuta-nav="step:solucao"]');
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
    await pg.dispatchEvent('.hero-main-tabs [data-rot="tri"]','click');assert.ok(await pg.$('#hero-encaminhamento [data-fk="triagem.Hipóteses Monocrática"]'), 'art. 932 no Encaminhamento');await pg.dispatchEvent('.hero-main-tabs [data-rot="pro"]','click');await pg.click('[data-minuta-nav="step:solucao"]');
    await pg.click('[data-minuta-nav="step:fundamentacao"]');
    assert.ok(await pg.$('[data-cc="minuta-fundamentacao"] [data-fk="producao.Mono - Fundamento"]'), 'precedente ou fundamento na Fundamentação');
    await pg.click('[data-minuta-nav="step:solucao"]');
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

/* 0.73 · organização do prontuário universal: abas das faces sem as setas, Diligências e Deliberações na faixa de abas,
   etapa atual distinta, sinalizações com rótulo e um só "Ler os autos" (nas outras abas, aviso que leva à aba Autos) */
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
    assert.deepEqual(erros, []);
  } finally { await P.fim(); }
});

/* 0.82 · prontuário no padrão do painel da Pauta: cabeçalho com etapas e pessoas, abas Acompanhamento · Caso · Admissibilidade · Julgamento · Autos · Gerador,
   campos gravados direto na ficha e a ficha completa por cima do painel */
test('painel 0.82: padrão da Pauta — abas, sigilo no cartão, gravação na ficha e botão Ficha', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: {}, pauta: {}, controles: {} }, { sigilo: 'Segredo de Justiça', liberado: false, porque: '' }, 'pauta');
  try {
    const { pg } = P;
    assert.deepEqual(await pg.$$eval('#gab .hp-tabs [data-hp]', L => L.map(x => x.dataset.hp)), ['tri', 'pro']); /* 0.88.30: o Caso é a aba Autos do rodapé */ /* 12/12/2026: o Caso fica no verso do painel do objeto */
    assert.equal(await pg.$('#gab .hp-cab2 .hp-vira2'), null); assert.ok(await pg.$('#tab-autos')); /* 0.88.30: sem verso; o Caso é a aba Autos do rodapé */ /* 0.84.3: o Acompanhamento está no cartão do cabeçalho */
    /* 0.82.5: sem destino, as etapas são as da triagem (Autos · Análise · Destino) */
    assert.deepEqual(await pg.$$eval('#gab .hp-steps .hp-e b', L => L.map(x => x.textContent)), ['Autos', 'Análise', 'Destino']);
    /* 0.82.11: na triagem o Encaminhamento traz destino e providência ou ato (opções de um toque); o responsável fica só no cabeçalho */
    await pg.click('#gab [data-hp="tri"]');
    /* 0.86.1: providência ou ato num menu */
    await pg.waitForSelector('#gab .hp-prov select[data-fk="origem.Próxima ação"]', { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-body [data-fk="origem.Responsável"]'), null);
    await pg.selectOption('#gab .hp-prov select[data-fk="origem.Próxima ação"]', 'Despacho');
    await pg.waitForFunction(() => window.MutaGabinete.V('origem', 'Próxima ação') === 'Despacho', null, { timeout: 5000 });
    /* na triagem, a pílula é a do responsável (sem minuta nem correção) */
    assert.deepEqual(await pg.$$eval('#gab .hp-pess [data-fk]', L => L.map(x => x.dataset.fk)), ['triagem.Destino - Confirmado por', 'origem.Responsável']); /* 12/12/2026: Triagem e Acompanhamento */
    await pg.click('#gab .hp-steps .hp-e[data-hp-et="1"]');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Status da triagem') === 'Triado', null, { timeout: 5000 });
    await pg.waitForFunction(() => /Segredo de Justiça/.test((document.querySelector('#gab .hp-card') || {}).textContent || ''), null, { timeout: 15000 });
    assert.equal(await pg.evaluate(() => window.MutaSigilo.bloqueado()), true);
    await pg.click('#gab [data-hp="tri"]');
    await pg.selectOption('#gab .hp-body select[data-fk="triagem.Representação"]', 'Irregular – intimar'); /* 0.86.1: menus no lugar dos botões */
    const adv = '#gab .hp-body [data-fk="triagem.Representação - Advogado"]';
    await pg.waitForSelector(adv, { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-body [data-fk="triagem.Preparo - ID comprovante"]'), null, 'sem preparo comprovado, o comprovante fica fora');
    await pg.fill(adv, 'Advogada X'); await pg.dispatchEvent(adv, 'change');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Representação - Advogado') === 'Advogada X', null, { timeout: 5000 });
    /* 0.84.2: a Caracterização do caso fica nas Notas sobre o caso */
    /* 12/12/2026: o recurso relacionado fica no Caso › Recursos e peças (saiu do Julgamento) */
    await dock(pg, 'nt'); /* 0.88.17: o caso (lâminas e leitura dos autos) é a aba Caso da faixa do pé */
    if (!(await pg.$('#gab .hp-body [data-fk="triagem.Recurso relacionado"]'))) await pg.evaluate(() => { const sel = [...document.querySelectorAll('#gab .hp-body [data-hp-ver-sel]')].find(x => [...x.options].some(o => o.value === 'triagem.Recurso relacionado')); sel.value = 'triagem.Recurso relacionado'; sel.dispatchEvent(new Event('change', { bubbles: true })); }); /* 0.87.2: menu "+ Adicionar campo" */
    await pg.waitForSelector('#gab .hp-body [data-fk="triagem.Recurso relacionado"]', { timeout: 15000 });
    await pg.click('#gab .hp-sl-nav [data-hp-ficha]'); /* 12/12/2026: o botão da ficha fica na linha das lâminas do verso */
    /* 0.82.16: o botão Ficha abre o site com o diálogo padrão da ficha do processo (?ficha=<CNJ>), sem ficha por cima do painel */
    await pg.waitForFunction(() => (window.__abertas || []).some(u => /\/\?ficha=/.test(u)), null, { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-ficha'), null);
    /* 0.82.4: sem aba Autos; o cartão do inteiro teor (sigiloso: não lê nem grava, sem botão de ler) — 0.84.7: no alto da aba Caso */
    /* 0.88.4: no verso, a leitura dos autos fica no bloco de baixo (no lugar das Etapas) */
    await pg.waitForSelector('#gab .hp-dock-caso .hp-au-bx .hp-au-d.sg', { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-au-bx [data-au="ler"]'), null);
    await pg.click('#tab-pront'); await pg.waitForSelector('#gab .hp-cab2 .hp-obc', { timeout: 15000 }); /* 12/12/2026: de Autos volta ao Prontuário */
    await pg.click('#gab [data-hp="tri"]');
    assert.equal(await pg.$('#gab .hp > .hp-body .hp-autos'), null, 'a Triagem não traz mais o inteiro teor');
    /* Em dobro e Dispensa DPU são caixas de marcar, como na Pauta */
    await pg.check('#gab [data-hp-ck="triagem.Tempest - Dobro"]');
    await pg.waitForFunction(() => String(window.MutaGabinete.V('triagem', 'Tempest - Dobro')) === '2', null, { timeout: 5000 });
    assert.equal(await pg.evaluate(() => window.MutaSigilo.bloqueado()), true);
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.82.1 · sugestões no painel: regra pelo tipo de julgamento e pelas partes; só grava com "usar" */
test('painel 0.82.1: sugestões por regra, "usar" grava e lista de valores de costume', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Embargos de Declaração' }, producao: {}, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: 'gestor' }, 'pauta');
  try {
    const { pg } = P;
    await pg.click('#gab [data-hp="tri"]');
    const usa = '#gab .hp-usa[data-hp-usa="triagem.Tempest - Prazo legal"]';
    await pg.waitForSelector(usa, { timeout: 15000 });
    assert.equal(await pg.getAttribute(usa, 'data-v'), '5', 'embargos de declaração: 5 dias');
    assert.equal(await pg.evaluate(() => window.MutaGabinete.V('triagem', 'Tempest - Prazo legal')), '', 'sugestão não grava sozinha');
    await pg.click(usa);
    await pg.waitForFunction(() => String(window.MutaGabinete.V('triagem', 'Tempest - Prazo legal')) === '5', null, { timeout: 5000 });
    assert.equal(await pg.$(usa), null, 'campo preenchido deixa de sugerir');
    assert.equal(await pg.getAttribute('#gab .hp-usa[data-hp-usa="triagem.Preparo"]', 'data-v'), 'Não se aplica');
    await dock(pg, 'nt'); /* 0.88.17: o caso fica na aba Caso da faixa do pé */
    await pg.waitForSelector('#gab .hp-dock-caso .hp-body[data-hp-aba="caso"]', { timeout: 15000 });
    await pg.click('#tab-pront'); await pg.waitForSelector('#gab .hp-cab2 .hp-obc', { timeout: 15000 }); /* 12/12/2026: de Autos volta ao Prontuário */
    /* 0.85.3: o tipo de julgamento fica no Encaminhamento da Triagem */
    await pg.click('#gab [data-hp="tri"]');
    assert.ok(await pg.$('#gab .hp-body input[data-fk="triagem.Tipo de Julgamento"][list] + datalist option[value="Agravo Interno"]'), 'tipo de julgamento com valores de costume');
    /* Gerador no Corretor */
    await pg.evaluate(() => window.MutaGabinete.irGerador());
    /* 0.88.29: o Gerador fica no fim do Julgamento do prontuário, num ícone que abre e fecha */
    await pg.waitForSelector('#gab .hp-body > .hp-gerx.on #hp-ger-slot #ger-app:not([hidden])', { state: 'attached', timeout: 15000 });
    /* 0.86.2: precedentes relacionados no Gerador */
    await pg.waitForSelector('#ger-app .ger-prec', { state: 'attached', timeout: 15000 });
    assert.equal(await pg.$$eval('#ger-app', L => L.length), 1);
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.82.5 · destinado, a triagem vira um passo feito com o destino e seguem as etapas do destino, de onde parou */
test('painel 0.82.5: etapas da triagem até o destino; depois, as do colegiado ou da monocrática', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-12-10' }, producao: { Destino: 'Monocrática', MINUTADO: '2026-12-11' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: 'gestor' }, 'pauta');
  try {
    const { pg } = P;
    assert.deepEqual(await pg.$$eval('#gab .hp-steps .hp-e b', L => L.map(x => x.textContent)), ['Minuta', 'Revisão', 'Enviada', 'Assinada']);
    assert.match(await pg.textContent('#gab .hp-tabs [data-hp="pro"]'), /Monocrática/); /* 0.88.3: o destino fica na aba Julgamento */
    assert.doesNotMatch(await pg.textContent('#gab .hp-tabs [data-hp="tri"] small'), /destino a definir/); /* 0.88.6: embaixo da Triagem, o próximo ato ou "sem pendência" */
    assert.deepEqual(await pg.$$eval('#gab .hp-pess [data-fk]', L => L.map(x => x.dataset.fk)), ['producao.SERVIDOR', 'producao.CORRETOR']);
    assert.ok(await pg.$('#gab .hp-steps .hp-e[data-hp-et="1"].at'), 'parou na revisão');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.82.7 · Acompanhamento como a aba do painel da Pauta: sinalizações no alto, encaminhamento, monitoramento, notas e solicitações */
/* 0.86.7: faixa do pé do Prontuário (Acompanhamento | Anotações); abre a pedida, sem fechar se já aberta */
async function dock(pg, k) { /* 0.88.27: Acompanhamento na faixa da Etapa · 0.88.31: o Caso é a 3ª aba (sem faixa do pé) */
  if (k === 'aco') { await pg.waitForSelector('#gab [data-hp-ett="aco"]', { timeout: 15000 }); if (await pg.$eval('#gab [data-hp-ett="aco"]', b => b.getAttribute('aria-selected') !== 'true')) await pg.click('#gab [data-hp-ett="aco"]'); await pg.waitForSelector('#gab .hp-et-acob #hp-aco', { timeout: 5000 }); return; }
  /* 12/12/2026 (pedido do gestor): o Caso da faixa do pé virou a aba Autos do rodapé, ao lado do Prontuário */
  await pg.waitForSelector('#tab-autos', { timeout: 15000 }); await pg.click('#tab-autos'); await pg.waitForSelector('#gab .hp-autos-pg .hp-dock-caso', { timeout: 15000 }); }
test('painel 0.82.8: Acompanhamento com sinalizações, notas e solicitações; Encaminhamento no alto da Triagem', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'O que falta sanar': 'Juntar comprovante · Bruno · 10/12' }, producao: {}, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: 'gestor' }, 'pauta');
  try {
    const { pg } = P;
    /* 0.84.3: o Acompanhamento fica no cartão do cabeçalho, depois das Anotações gerais; abre sozinho com sinalização em aberto */
    /* 0.85.6: o Acompanhamento é uma seção como a Etapa, sempre à vista */
    /* 0.86.7: o Acompanhamento está na faixa do pé (Acompanhamento | Anotações) */
    await dock(pg, 'aco');
    await pg.waitForSelector('#gab .hp-et-acob #hp-aco.hp-aco2 .hp-sg.pd', { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-dock #hp-aco'), null, '0.88.27: o Acompanhamento saiu do pé');
    /* 0.82.14: Caso é a 1ª aba — caracterização, processo e origem, recursos e os precedentes com a consulta ao Compendium */
    await dock(pg, 'nt');
    await pg.waitForSelector('#gab .hp-dock-caso .hp-sl-nav [data-hp-ficha]', { timeout: 15000 });
    /* 0.85.3: ficha completa no cartão dos autos; os precedentes relacionados saíram da aba Caso (Gerador e Repertório) */
    assert.deepEqual(await pg.$$eval('#gab .hp-sl-nav .hp-sl-d', L => L.map(x => x.title)), ['Origem, 1º grau e recursos'] /* 12/12/2026: Origem e 1º grau e Recursos e peças numa lâmina, um depois do outro; 0.88.2: verso unificado e ordenado; 12/12/2026: Matéria e indexação foi para o Detalhamento da faixa do pé */); /* 12/12/2026: o inteiro teor entra em Recursos e peças; campos do Roteiro antigo (0.73) recolhidos */
    assert.ok(await pg.$('#gab .hp-dock-caso .hp-au-bx .hp-au'), '0.88.4: a leitura dos autos no lugar das Etapas');
    /* 0.88.14: as peças em colunas (Origem › Tribunal › Agora), com data e os expedientes que geraram; na faixa, só o importante */
    await pg.evaluate(() => { const c = window.MutaGabinete.cnj(); window.MutaAutos._carregar({ numero: c, itens: [
      { data: '20/04/2026', docs: [{ id: '500000001', tipo: 'Petição' }], movs: ['Juntada de Petição de manifestação'] },
      { data: '15/04/2026', docs: [], movs: ['Decorrido prazo de INSTITUTO NACIONAL DO SEGURO SOCIAL - INSS em 14/04/2026 23:59.'] },
      { data: '10/03/2026', docs: [{ id: '400000001', tipo: 'Decisão' }], movs: ['Expedida/certificada a intimação eletrônica (INSTITUTO NACIONAL DO SEGURO SOCIAL - INSS)', 'Não Concedida a Medida Liminar'] },
      { data: '01/03/2026', docs: [{ id: '300000001', tipo: 'Apelação', origem: '99' }], movs: ['Recebidos os autos', 'Juntada de documento'] },
      { data: '01/02/2026', docs: [{ id: '200000001', tipo: 'Sentença', origem: '98' }], movs: [] },
      { data: '05/01/2026', docs: [{ id: '100000001', tipo: 'Petição Inicial', origem: '97' }], movs: [] }] }, {}); window.MutaGabinete.render(); });
    await pg.waitForSelector('#gab .hp-dock-caso .hp-lp .hp-lp-c', { timeout: 5000 });
    const cols = await pg.$$eval('#gab .hp-dock-caso .hp-lp .hp-lp-c', L => L.map(c => c.innerText.replace(/\s+/g, ' ').trim()));
    /* 0.88.15: Origem e Tribunal enxutos, numa coluna; o Agora ao lado */
    assert.match(cols[0], /^Origem 1º grau Petição inicial 05\/01\/26 Sentença 01\/02\/26 Apelação 01\/03\/26$/i);
    assert.match(cols[1], /^Tribunal 2º grau Decisão 10\/03\/26 intim\. 10\/03 · decorrido 14\/04$/i, 'a intimação e o decurso ficam com a decisão');
    assert.match(await pg.getAttribute('#gab .hp-dock-caso .hp-lp-mn li[title*="400000001"]', 'title'), /intimação 10\/03\/2026 \(INSS\)/);
    assert.match(cols[2], /Última movimentação 20\/04\/2026 Juntada de Petição[^]*Última decisão Decisão 10\/03\/2026[^]*prazo decorrido em 14\/04\/2026[^]*Últimas manifestações Petição 20\/04\/2026[^]*Apelação 01\/03\/2026(?![^]*Petição inicial)/i);
    const [hs, ag] = await pg.$$eval('#gab .hp-dock-caso .hp-lp2 > div', L => L.map(x => x.getBoundingClientRect().left));
    assert.ok(ag > hs + 100, 'o Agora fica ao lado');
    assert.deepEqual(await pg.$$eval('#gab .hp-dock-caso .hp-au-ft .hp-au-tg', L => L.map(x => x.textContent.replace(/\s+/g, ' ').trim())), ['Peças 5', 'Expedientes 2', 'Movimentações 2'], 'só o importante: sem as juntadas; e todas as peças');
    await pg.click('#gab .hp-dock-caso [data-hp-aumv="mv"]');
    await pg.waitForSelector('#gab .hp-dock-caso .hp-au-ls [data-hp-autod]', { timeout: 5000 });
    assert.equal(await pg.$$eval('#gab .hp-dock-caso .hp-au-ls li', L => L.length), 2);
    await pg.click('#gab .hp-dock-caso [data-hp-autod]');
    await pg.waitForFunction(() => document.querySelectorAll('#gab .hp-dock-caso .hp-au-ls li').length === 6, null, { timeout: 5000 });
    await pg.click('#gab .hp-dock-caso [data-hp-aumv="pc"]');
    await pg.waitForSelector('#gab .hp-dock-caso .hp-au-pcs li', { timeout: 5000 });
    assert.match(await pg.textContent('#gab .hp-dock-caso .hp-au-pcs'), /05\/01\/2026 Petição Inicial · ID 100000001/);
    assert.equal(await pg.$eval('#tab-autos', e => e.getAttribute('aria-selected')), 'true', 'Autos marcado no rodapé');
    await pg.click('#tab-pront'); await pg.waitForSelector('#gab .hp-cab2 .hp-obc', { timeout: 15000 }); /* 12/12/2026: de Autos volta ao Prontuário */
    assert.equal(await pg.$('#gab #hp-prec'), null);
    /* 0.88.17: virar o painel é um ícone; a frente traz o detalhamento principal, o verso o complementar */
    /* 0.88.30: sem verso; a frente em três linhas (assunto · tarefa, partes, detalhamento em itálico); o ✎ abre o detalhamento, um cartão só
       para as sínteses (fática | processual) e as questões; os cartões numa faixa acima da Etapa */
    assert.equal(await pg.$('#gab .hp-cab2 .hp-vira2'), null, 'sem o ícone de virar');
    assert.ok(await pg.$('#gab .hp-cab2 .hp-hd .hp-obc .hp-obc-1 b'), 'frente em três linhas');
    assert.ok(await pg.$('#gab .hp-cab2 .hp-atr.hp-atr-f'), 'cartões numa faixa');
    assert.equal(await pg.$('#gab .hp-cab2 .hp-fdet textarea'), null, 'sem caixas de texto na frente');
    await pg.click('#gab .hp-cab2 [data-hp-deted]');
    await pg.waitForSelector('#gab .hp-cab2 .hp-ob-det .hp-fdet .hp-fd.d textarea', { timeout: 5000 });
    assert.ok(await pg.$('#gab .hp-cab2 .hp-fdet .hp-fd-s.sf [data-fk="triagem.Síntese Fática"]'));
    await pg.click('#gab .hp-cab2 [data-hp-sint="sp"]');
    await pg.waitForSelector('#gab .hp-cab2 .hp-fdet .hp-fd-s.sp [data-fk="triagem.Síntese Processual"]', { timeout: 5000 });
    await pg.click('#gab .hp-cab2 [data-hp-sint="sf"]');
    assert.ok(await pg.$('#gab .hp-cab2 .hp-ob-det .hp-qsl [data-qs-i]'), 'questões no ✎');
    await pg.click('#gab .hp-cab2 [data-hp-detok]');
    await pg.waitForSelector('#gab .hp-cab2 .hp-obc', { timeout: 5000 });
    /* 0.88.31: a Etapa é o rodapé do painel do objeto (sem faixa de título); a faixinha do Acompanhamento, com os indicadores, expande */
    assert.equal(await pg.$('#gab .hp-cab2 .hp-eth2'), null); assert.ok(await pg.$('#gab .hp-cab2 .hp-et-rod .hp-steps')); assert.ok(await pg.$('#gab .hp-acod > [data-hp-ett="aco"]'), '0.89.1: o Acompanhamento na faixa do pé'); assert.ok(await pg.$('#gab .hp-cab2 .hp-etf2 .hp-et-pess2'), '0.89.1: os responsáveis na faixa da Etapa'); assert.ok(await pg.$('#gab .hp-cab2 .hp-sint [data-hp-sab="sf"]'), '0.89.1: sínteses em abas');
    await pg.click('#gab .hp-sint [data-hp-sab="sp"]'); await pg.waitForSelector('#gab .hp-sint [data-hp-sint-ed="sp"]', { timeout: 5000 });
    await pg.focus('#gab [data-hp-sint-ed="sp"]'); await pg.keyboard.type('Apelação do INSS; contrarrazões juntadas.'); await pg.evaluate(() => document.activeElement.blur());
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Síntese Processual') === 'Apelação do INSS; contrarrazões juntadas.', null, { timeout: 5000 });
    await pg.click('#gab .hp-sint [data-hp-sab="qs"]'); await pg.focus('#gab [data-hp-sint-ed="qs"]'); await pg.keyboard.type('Prescrição'); await pg.keyboard.press('Enter'); await pg.keyboard.type('Juros'); await pg.evaluate(() => document.activeElement.blur());
    await pg.waitForFunction(() => /^1\. Prescrição\n2\. Juros$/.test(String(window.MutaGabinete.V('triagem', 'Alegações'))), null, { timeout: 5000 });
    await dock(pg, 'aco');
    await pg.click('#gab [data-hp-snnovo]'); /* 0.85.8: o criador abre pelo + do título */ await pg.selectOption('#gab #sn-tp', 'av'); await pg.fill('#gab #sn-tx', 'Parte idosa'); await pg.press('#gab #sn-tx', 'Enter');
    await pg.waitForSelector('#gab #hp-aco .hp-sg.av', { timeout: 5000 });
    await pg.click('#gab #hp-aco .hp-sg.pd input[type=checkbox]'); /* 0.85.7: resolvida some da lista (fica no ícone) */
    await pg.waitForFunction(() => /^✓/.test(String(window.MutaGabinete.V('triagem', 'O que falta sanar'))), null, { timeout: 5000 });
    /* 0.85.7: resolvidas pelo ícone ao lado do título; o texto da sinalização se edita com um clique */
    await pg.waitForSelector('#gab #hp-aco [data-hp-snres]', { timeout: 5000 });
    assert.equal(await pg.$('#gab #hp-aco .hp-sg.pd.ok'), null, 'resolvidas ocultas');
    await pg.click('#gab #hp-aco [data-hp-snres]');
    await pg.waitForSelector('#gab #hp-aco .hp-sg.pd.ok', { state: 'attached', timeout: 5000 });
    await pg.click('#gab #hp-aco .hp-sg.av .hp-sg-tx');
    await pg.fill('#gab #hp-aco [data-sn-edtx]', 'Parte idosa (80 anos)');
    await pg.click('#gab #hp-aco [data-sn-edok]');
    await pg.waitForFunction(() => /Parte idosa \(80 anos\) · /.test(String(window.MutaGabinete.V('triagem', 'Avisos'))), null, { timeout: 5000 });
    /* 0.82.10: solicitação entra pelas sinalizações e grava o pedido; 0.84.3: aparece como cartão de contexto */
    await pg.selectOption('#gab #sn-tp', 'so:Preferência'); await pg.click('#gab [data-sn-inc]');
    /* 0.85.4: a sustentação ou preferência vira quadro no cabeçalho */
    await pg.waitForFunction(() => /Sustentação[\s\S]*Preferência/i.test((document.querySelector('#gab .hp-cab2 .hp-mn-so') || {}).textContent || ''), null, { timeout: 5000 });
    /* 0.85.4: a anotação entra pelo seletor das sinalizações e aparece no Acompanhamento */
    await pg.selectOption('#gab #sn-tp', 'nt'); await pg.fill('#gab #sn-tx', 'Lembrar do laudo'); await pg.press('#gab #sn-tx', 'Enter');
    await pg.waitForFunction(() => /Lembrar do laudo/.test(String(window.MutaGabinete.V('origem', 'Observações'))), null, { timeout: 5000 });
    await dock(pg, 'aco'); await pg.waitForSelector('#gab .hp-et-acob .hp-sg.nt', { state: 'attached', timeout: 5000 }); /* 12/12/2026: as notas voltaram ao Acompanhamento */
    assert.equal(await pg.evaluate(() => window.MutaGabinete.V('pauta', 'Sustentação oral')), 'Preferência');
    /* 0.84.3: as sínteses ficam na faixa recolhível abaixo do detalhamento (que vai sem título, logo abaixo das partes) */
    /* 0.85.2: a síntese fática é um quadro abrível no cabeçalho; vazia, abre já para escrever */
    /* 0.86.0: a síntese fática se escreve na aba Caso */
    if (!(await pg.$('#gab .hp-cab2 .hp-ob-det'))) await pg.click('#gab .hp-cab2 [data-hp-deted]'); await pg.waitForSelector('#gab .hp-fdet [data-fk="triagem.Síntese Fática"]', { timeout: 5000 });
    await pg.fill('#gab .hp-fdet [data-fk="triagem.Síntese Fática"]', 'Fatos do caso'); await pg.dispatchEvent('#gab .hp-fdet [data-fk="triagem.Síntese Fática"]', 'change');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Síntese Fática') === 'Fatos do caso', null, { timeout: 5000 });
    /* monitoramento só na página Monitoramento e na ficha; o Encaminhamento abre a Triagem, seguido do cartão dos autos */
    assert.equal(await pg.$('#gab .hp-mon'), null);
    await pg.click('#gab [data-hp="tri"]');
    await pg.waitForSelector('#gab .hp-body[data-hp-aba="tri"]', { timeout: 15000 });
    assert.deepEqual(await pg.$$eval('#gab .hp-body > .hp-sec > h3', L => L.slice(0, 3).map(x => x.childNodes[1].textContent.trim())), ['Encaminhamento', 'Competência e julgadores' /* 0.88.12 */, 'Regularidade e admissibilidade'], '0.84.7: o inteiro teor saiu da Triagem (fica na aba Caso)');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.83.1 · o botão Pauta da barra abre o Controle de pauta do site; Solicitações e Sustentações ficam no Monitoramento › Pautas */
test('Pauta abre o Controle de pauta do site; Solicitações e Sustentações no Monitoramento › Pautas', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: {}, producao: {}, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: '' });
  try {
    const { pg } = P;
    await pg.evaluate(() => { localStorage.setItem('hero-mon-vista', 'chegadas'); document.getElementById('tab-pauta').hidden = false; document.getElementById('tab-pauta').click(); });
    await pg.waitForFunction(() => (window.__abertas || []).some(u => /\/#controle$/.test(u)), null, { timeout: 10000 });
    assert.equal(await pg.$eval('#panel-pauta', p => p.hidden), true, 'a aba Pauta não abre no painel');
    assert.equal(await pg.$('#panel-pauta #pauta-app'), null);
    await pg.waitForFunction(() => window.MutaPerfil && MutaPerfil.monitor(), null, { timeout: 10000 });
    /* 0.88.25: sem a chave Processo | Gabinete; no rodapé, Prontuário · Produção · Repertório · Gabinete; as subabas do Gabinete numa faixa só */
    assert.equal(await pg.$('#pv-nav-main #hero-modo:not([hidden])'), null, 'sem a chave Processo | Gabinete');
    assert.equal(await pg.$('#tu-gestao #tab-gab, #tu-gestao #tab-mon'), null, 'Gabinete e Monitoramento saíram do cabeçalho');
    /* 0.89.0: Diligências no grupo Gabinete do rodapé; o Monitoramento em ícone no cabeçalho */
    assert.ok(await pg.$('#pv-nav-main>.hc-gab>#tab-dil'), 'Diligências no grupo Gabinete do rodapé');
    assert.ok(await pg.$('#tu-main .hero-header-utilities>#tab-mon'), 'Monitoramento no cabeçalho, junto do sino');
    assert.deepEqual(await pg.$$eval('#pv-nav-main>.hc-g', L => L.map(g => g.dataset.l)), ['Processo', 'Gabinete']);
    const rodape = () => pg.$$eval('#pv-nav-main>.hc-g>button', L => L.filter(b => !b.hidden && getComputedStyle(b).display !== 'none').map(b => b.querySelector('.nav-text b').childNodes[0].textContent.trim()));
    /* 12/12/2026 (pedido do gestor): no rodapé, no lugar de Gabinete, Calendário · Deliberações · Monitoramento */
    const RODAPE = ['Prontuário', 'Autos', 'Correção', 'Repertório', 'Calendário', 'Deliberações', 'Diligências'];
    assert.deepEqual(await rodape(), RODAPE);
    /* o balão da bolinha do PJe fecha ao clicar fora */
    await pg.evaluate(() => { const d = document.querySelector('#topo-u .hero-pje-details'); if (d) d.open = true; });
    if (await pg.$('#topo-u .hero-pje-details[open]')) { await pg.mouse.click(5, 700); assert.equal(await pg.$('#topo-u .hero-pje-details[open]'), null, 'o balão do PJe fecha ao clicar fora'); }
    await pg.click('#tab-gab');
    await pg.waitForFunction(() => !document.getElementById('panel-gab').hidden && !!document.querySelector('#gbn-app .gbn-cal'), null, { timeout: 15000 });
    assert.deepEqual(await rodape(), RODAPE, 'o rodapé não muda');
    assert.equal(await pg.$eval('#tab-gab', e => e.getAttribute('aria-selected')), 'true');
    const faixa = () => pg.$$eval('#hero-area-header-tabs button:not(.hero-sub-ic)', L => L.map(b => b.textContent.replace(/\s+\d+$/, '')));
    await pg.click('#tab-cl');
    await pg.waitForFunction(() => !document.getElementById('panel-gab').hidden && !!document.querySelector('#gbn-app .gbn-dec'), null, { timeout: 15000 });
    assert.equal(await pg.$eval('#tab-cl', e => e.getAttribute('aria-selected')), 'true', 'Deliberações marcado');
    assert.deepEqual(await pg.$$eval('#gbn-app .gbn-dh', L => L.map(h => h.textContent)), ['Pauta', 'Decisões']);
    /* 0.88.34: as Monocráticas (controle da produção) ficam nas Deliberações */
    assert.deepEqual(await faixa(), ['Deliberações', 'Monocráticas']);
    await pg.click('#hero-area-header-tabs [data-gb="mono"]');
    await pg.waitForFunction(() => !document.getElementById('panel-mon').hidden && document.getElementById('panel-mon').dataset.mon === 'mono', null, { timeout: 15000 });
    assert.equal(await pg.$eval('#tab-cl', e => e.getAttribute('aria-selected')), 'true', 'Monocráticas marca as Deliberações');
    assert.equal(await pg.$eval('#mon-fontes', e => e.hidden), true, 'sem a faixa das Fontes nas Monocráticas');
    await pg.click('#tab-mon');
    await pg.waitForFunction(() => !document.getElementById('panel-mon').hidden, null, { timeout: 15000 });
    await pg.waitForFunction(() => document.querySelectorAll('#hero-area-header-tabs [data-gb="vig"]').length === 1, null, { timeout: 15000 });
    /* 0.88.35: o Monitoramento separado pelo objeto — Acervo (entradas, saídas, atualizações do DataJud e do DJEN) · Não triados · Minutas e votos · Vigiados */
    assert.deepEqual(await faixa(), ['Acervo', 'Triagem', 'Minutas e votos', 'Vigiados']);
    await pg.click('#hero-area-header-tabs [data-gb="acervo"]'); await pg.click('#mon-acsub [data-mo-ac="chegadas"]');
    await pg.waitForFunction(() => !document.getElementById('panel-mon').hidden && /Tarefas de chegada/.test(document.getElementById('mon-app').textContent), null, { timeout: 15000 });
    assert.equal(await pg.$eval('#tab-mon', e => e.getAttribute('aria-selected')), 'true', 'o Monitoramento fica marcado');
    /* 0.88.34: a faixa das Fontes no alto e a subaba Tarefas */
    await pg.waitForFunction(() => /PJe · tarefas/.test((document.getElementById('mon-fontes') || {}).textContent || '') && /DataJud/.test(document.getElementById('mon-fontes').textContent), null, { timeout: 15000 });
    await pg.click('#hero-area-header-tabs [data-gb="acervo"]');
    await pg.waitForFunction(() => document.getElementById('panel-mon').dataset.mon === 'chegadas' && !document.getElementById('mon-tarefas').hidden && /Movimento nas tarefas do PJe/.test(document.getElementById('mon-tarefas').textContent), null, { timeout: 15000 });
    assert.deepEqual(await pg.$$eval('#mon-acsub [data-mo-ac]', L => L.map(b => b.dataset.moAc)), ['chegadas', 'saidas', 'atual']);
    for (const v of ['saidas', 'atual']) { await pg.click('#mon-acsub [data-mo-ac="' + v + '"]');
      await pg.waitForFunction((v) => document.getElementById('panel-mon').dataset.mon === v && !document.getElementById('mon-obj').hidden && document.getElementById('mon-tarefas').hidden, v, { timeout: 15000 }); }
    for (const v of ['ntri']) { await pg.click('#hero-area-header-tabs [data-gb="' + v + '"]');
      await pg.waitForFunction((v) => document.getElementById('panel-mon').dataset.mon === v && !document.getElementById('mon-obj').hidden && document.getElementById('mon-tarefas').hidden, v, { timeout: 15000 }); }
    /* 0.88.39: a Triagem com o funil da Triagem do Ex Officio e o atalho para ela */
    await pg.waitForFunction(() => document.querySelectorAll('#mon-obj [data-ob-fn]').length === 4, null, { timeout: 15000 });
    assert.deepEqual(await pg.$$eval('#mon-obj [data-ob-fn] span', L => L.map(e => e.textContent.replace(/ ·.*/, ''))), ['Não triados', 'Com pendência', 'Prontos · monocrática'.replace(/ ·.*/, ''), 'Prontos · sessão'.replace(/ ·.*/, '')]);
    assert.ok(await pg.$('#mon-obj a[href$="/#triagem"]'), 'atalho para a Triagem do Ex Officio');
    await pg.click('#hero-area-header-tabs [data-gb="vig"]');
    await pg.waitForFunction(() => !document.getElementById('panel-mon').hidden && document.getElementById('panel-mon').dataset.mon === 'sens', null, { timeout: 15000 });
    assert.deepEqual(await faixa(), ['Acervo', 'Triagem', 'Minutas e votos', 'Vigiados']);
    await pg.waitForSelector('#mon-lista .mo-vig [data-mo-vig="metas"]', { timeout: 15000 });
    assert.equal(await pg.$('#mon-vistas [data-mo-v]'), null, 'as abas Chegadas | Pautas saíram do painel');
    await pg.click('#mon-lista .mo-vig [data-mo-vig="metas"]');
    await pg.waitForFunction(() => document.getElementById('panel-mon').dataset.mon === 'metas' && !document.getElementById('mon-lista').hidden && /Metas do CNJ/.test(document.getElementById('mon-lista').textContent), null, { timeout: 15000 });
    await pg.waitForSelector('#mon-lista [data-ml="csv"]', { timeout: 15000 }); /* 0.88.35: o rótulo "Metas do CNJ" também está no filtro dos Vigiados; espera a lista */
    assert.ok(await pg.$('#mon-lista [data-ml="csv"]') && await pg.$('#mon-lista [data-ml="pdf"]'), 'cada subaba tem o seu relatório');
    await pg.click('#hero-area-header-tabs [data-gb="pautas"]');
    await pg.waitForFunction(() => document.getElementById('panel-mon').dataset.mon === 'pautas', null, { timeout: 15000 });
    /* 0.83.13: em Pautas, a faixa Deliberações | Solicitações e a lista enxuta; a lista completa com as ações fica recolhida; os votos, na faixa do pé */
    await pg.waitForSelector('#mon-delib', { state: 'attached', timeout: 15000 });
    assert.ok(await pg.$('#mon-radar #ronda-app'), 'a ronda no cartão Votos');
    /* 0.88.37: a ronda no alto, aberta; deliberações e solicitações recolhidas abaixo */
    assert.deepEqual(await pg.evaluate(() => { const r = document.getElementById('mon-radar'), d = document.getElementById('mon-delib-d'); return [r.open, getComputedStyle(r).position, !!(r.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING), d.contains(document.getElementById('mon-delib'))]; }), [true, 'static', true, true]);
    await pg.evaluate(() => { document.getElementById('mon-gerir').open = true; });
    await pg.waitForSelector('#pauta-app [data-pa="aba:sol"]', { state: 'visible', timeout: 15000 });
    assert.equal(await pg.$eval('#mon-app', e => getComputedStyle(e).display), 'none');
    assert.deepEqual(await pg.$$eval('#pauta-app [data-pa^="aba:"]', L => L.map(b => b.textContent)), ['Solicitações', 'Sustentações']);
    await pg.click('#pauta-app [data-pa="aba:so"]');
    await pg.waitForFunction(() => /Sustenta/.test(document.querySelector('#pauta-app').textContent), null, { timeout: 10000 });
    /* 0.83.6: a Comunicação (antes Notificações) traz as Chegadas (0.83.9: Recém-chegados ao gabinete; sem o PDF) */
    /* 0.83.17: o botão Comunicação abre um balão (só avisos, cada um leva à aba devida) e não troca o painel */
    const antes = await pg.evaluate(() => [...document.querySelectorAll('section[role=tabpanel]')].filter(p => !p.hidden).map(p => p.id).join());
    await pg.evaluate(() => { const t = document.getElementById('tab-del'); t.hidden = false; t.click(); });
    await pg.waitForSelector('#tu-com-pop:not([hidden]) .tc-tudo', { timeout: 15000 });
    assert.equal(await pg.evaluate(() => [...document.querySelectorAll('section[role=tabpanel]')].filter(p => !p.hidden).map(p => p.id).join()), antes, 'o balão não troca o painel');
    assert.equal(await pg.$('#tu-com-pop button[data-gx-lib], #tu-com-pop button[data-gx-dec]'), null, 'nada se responde no balão');
    await pg.click('#tu-com-pop .tc-tudo');
    await pg.waitForSelector('#tu-com-pop', { state: 'hidden', timeout: 5000 });
    await pg.waitForSelector('#panel-del .hn2-rec', { timeout: 15000 });
    assert.equal(await pg.$('#del-app [data-gx="relatorio"]'), null, '0.83.9: o PDF saiu da Comunicação');
    /* 0.84.1: Recém-chegados e Para deliberar saíram das Notificações (Gabinete › Chegadas e o alto do Gabinete) */
    assert.equal(await pg.$('#del-app .mo-cheg, #del-app .hn-delib'), null);
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.84 · aba Gabinete (o painel do Gabinete do /cmt) e Notificações no padrão do /cmt: recortes, dias e etiquetas */
test('Gabinete com calendário, marcos e equipe; Notificações por recorte como no /cmt', { skip: pular, timeout: 90000 }, async () => {
  const hj = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
  const ses = new Date(Date.parse(hj + 'T12:00:00Z') + 4 * 864e5).toISOString().slice(0, 10), br = d => d.split('-').reverse().join('/');
  /* o /api/painel?cmt=1 e o sino do app com dados de uma pauta à frente */
  const extra = url => {
    const u = new URL(url, 'http://x');
    if (u.pathname === '/api/painel' && u.searchParams.get('cmt')) return { hoje: hj, agenda: [{ date: ses, hora: '10:00', publicada: true, processos: 179, marcos: { entregaMinutas: hj, liberacao: hj } }], producao: { [hj]: { voto: 3, mono: 1 } },
      pauta: { date: ses, itens: [] }, prazos: [{ sessao: ses, marco: 'Entrega das minutas', data: hj, dias: 0 }], equipe: [], ausencias: [{ nome: 'Rodrigo', tipo: 'Férias', de: ses, ate: ses }],
      produtividade: { de: hj, ate: hj, diasUteis: 1, pertoMeta: 80, linhas: [{ nome: 'Bruno', pontos: 2, meta: 1.5, pct: 133, entra: true, votos: 2 }] },
      assinar: { assinatura: [] }, duvidas: [], pedidos: [], urgencias: [],
      notificacoes: [{ id: 'as-1', tipo: 'assinatura', titulo: 'Decisão submetida à assinatura', numero: '5032739-08.2026.4.03.0000', em: hj, de: 'Wellington' }] };
    if (u.pathname === '/api/pendencias') return { equipe: ['Bruno', 'Rodrigo'], tasks: [{ id: 't1', title: 'Dúvida · item 1', urgency: 'Alta', assignee: 'Bruno', creator: 'Rodrigo', stage: 'todo', numero: '5007018-67.2024.4.03.6000', sessao: ses, description: 'teste', _rev: 1 }] };
    if (u.pathname === '/api/notificacoes') return { lidas: [], events: [{ id: 'pedido-1', action: 'pedido-sessao', time: hj + 'T12:00:00Z', title: 'Sustentação oral por videoconferência · sessão de ' + br(ses), message: '5006208-92.2024.4.03.6000 · item 9 · Fulana · OAB MS 1', numero: '5006208-92.2024.4.03.6000', sessao: ses },
      { id: 'pp-1', action: 'pauta', time: hj + 'T11:00:00Z', title: 'Pauta publicada', message: '12 processos designados a você', sessao: ses }] };
    return undefined;
  };
  const P = await abrir({ processo: CNJ, origem: {}, triagem: {}, producao: {}, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: '' }, undefined, extra);
  try {
    const { pg } = P;
    await pg.waitForSelector('#tab-gab', { state: 'visible', timeout: 15000 });
    await pg.click('#tab-gab');
    await pg.waitForSelector('#gbn-app .gbn-cal .gbn-d.hoje', { timeout: 15000 });
    assert.ok(await pg.$('#gbn-app .gbn-d.hoje .gbn-mk'), 'marco de hoje no calendário');
    assert.match(await pg.$eval('#gbn-app .gbn-tot', e => e.textContent), /3 minutas de voto no mês/);
    assert.match(await pg.$eval('#gbn-app .gbn-sp-2', e => e.textContent), /Entrega das minutas/); /* 12/12/2026: Próximas sessões com a régua dos marcos */
    /* marcos da semana: a data em destaque é a do marco, e a sessão vai ao lado */
    assert.equal(await pg.$eval('#gbn-app .gbn-sem .gbn-it>b', e => e.textContent), br(hj));
    assert.match(await pg.$eval('#gbn-app .gbn-sem .gbn-it>span', e => e.textContent), new RegExp('sessão de ' + br(ses).slice(0, 5)));
    /* 0.86.3: sem Equipe e ausências; as ausências no rodapé do calendário; o Para deliberar saiu do Gabinete (Decisões e Pautas) */
    assert.equal(await pg.$('#gbn-app .gbn-eq'), null);
    assert.ok(await pg.$('#gbn-app .gbn-cal details.gbn-aus'), 'ausências no rodapé do calendário');
    assert.equal(await pg.$('#gbn-app .hn-delib'), null, 'sem Para deliberar no Gabinete');
    await pg.click('#tab-cl'); /* 12/12/2026: Deliberações é botão do rodapé */
    await pg.waitForSelector('#gbn-app .gbn-dec', { state: 'attached', timeout: 15000 });
    assert.equal(await pg.$eval('#tab-cl', e => e.getAttribute('aria-selected')), 'true'); /* 12/12/2026: Deliberações marcado no rodapé */
    await pg.click('#tab-gab'); /* 12/12/2026: Calendário é botão do rodapé */
    await pg.waitForSelector('#gbn-app .gbn-cal', { timeout: 15000 });
    /* Notificações completas: os sete recortes do /cmt, com contagem; Sustentações agrupadas por sessão */
    await pg.evaluate(() => MutaAbas.comunicacao());
    await pg.waitForSelector('#del-app .hc.g-as', { timeout: 15000 });
    assert.deepEqual(await pg.$$eval('#del-app .hn2-rec button', L => L.map(b => b.childNodes[0].textContent)), ['Tudo', 'Equipe', 'Sessões', 'Sustentações', 'Dúvidas e pedidos', 'Assinatura', 'Urgências']);
    assert.equal(await pg.$eval('#del-app [data-gx-rec="tudo"] i', e => e.textContent), '3');
    assert.match(await pg.$eval('#del-app .hc.g-as', e => e.textContent), /para assinatura[\s\S]*Abrir ficha/i);
    assert.equal(await pg.$eval('#del-app .hn2-dia', e => e.textContent), 'Hoje');
    await pg.click('#del-app [data-gx-rec="so"]');
    await pg.waitForSelector('#del-app .hn2-so li', { timeout: 5000 });
    assert.match(await pg.$eval('#del-app .hn2.so', e => e.textContent), /Sessão de[\s\S]*1 pedido[\s\S]*1 por vídeo/);
    assert.equal(await pg.$('#del-app .hn-delib, #del-app .mo-cheg'), null, 'sem Para deliberar nem Recém-chegados nas Notificações');
    /* 0.84.1: Diligências como o quadro do Ex Officio; clicar no cartão abre "Editar diligência" com os campos do Ex Officio */
    /* 0.88.1: o botão Diligências do cabeçalho abre o balão (as suas, com "Ver o painel completo"); o painel completo abre por MutaAbas.diligencias */
    /* 0.89.0: no rodapé, Diligências abre o quadro completo */
    await pg.click('#tab-dil');
    /* 0.88.16: o painel completo no desenho das Notificações — faixa, recortes com número, lista por dia, avisos com etiqueta */
    await pg.waitForSelector('#dil-app .hc.hc-urg[data-dq="t1"]', { timeout: 15000 });
    assert.match(await pg.$eval('#dil-app .hd-s', e => e.textContent), /em aberto[\s\S]*suas[\s\S]*prioritárias/i);
    assert.deepEqual(await pg.$$eval('#dil-app .hn2-rec button', L => L.map(b => b.childNodes[0].textContent)), ['Em aberto', 'Minhas', 'A fazer', 'Em andamento', 'Em revisão', 'Concluídas']);
    assert.ok(await pg.$('#dil-app .hn2-lst .hn2-dia'));
    assert.match(await pg.$eval('#dil-app [data-dq="t1"] .hc-tg', e => e.textContent), /a fazer · alta/i);
    await pg.click('#dil-app [data-dq="t1"] .hc-t'); /* 0.88.24: cartão das Deliberações */
    await pg.waitForSelector('#dq-dlg[open] h2', { timeout: 5000 });
    assert.equal(await pg.$eval('#dq-dlg h2', e => e.textContent), 'Editar diligência');
    assert.deepEqual(await pg.$$eval('#dq-dlg label', L => L.map(l => l.childNodes[0].textContent.trim())), ['Título', 'Descrição', 'Responsável', 'Prioridade', 'Prazo', 'Etapa', 'Processo', 'Sessão']);
    assert.equal(await pg.$eval('#dq-dlg [name=sessao]', e => e.value), ses);
    await pg.click('#dq-dlg [data-dq-b="cancelar"]');
    await pg.waitForSelector('#dq-dlg:not([open])', { state: 'attached', timeout: 5000 });
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.83.11 · caixas Liberar relatório/voto/ementa marcadas no editor da tarefa Aguardando a sessão: a liberação se registra sozinha */
test('liberação registrada sozinha com as três caixas marcadas no editor', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: { Destino: 'Sessão', MINUTADO: '2026-12-10', CORRIGIDO: 'Sim', 'Data da Revisão': '2026-12-11' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: '' }, 'pauta');
  try {
    const { pg } = P;
    await pg.evaluate(cnj => { window.chrome.storage.session.set({ 'aba:1': { numero: cnj, classe: 'ApCiv', tarefa: '[Sessão] Aguardando a sessão', ctx: '', ed: true, lib: '3/3' } }); }, CNJ);
    await pg.waitForFunction(() => window.MutaGabinete.V('producao', 'LIBERADO') === 'Sim' && !!window.MutaGabinete.V('producao', 'Data da Liberação'), null, { timeout: 15000 });
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.83.23 · Etapas: entre Minuta e Correção, botões redondos — ao corretor, encaminhar revisão, indicar dúvida e devolutiva da revisão */
test('painel 0.83.23: botões redondos nas Etapas (Minuta › Correção: revisão e dúvida; Correção › Liberação: devolutiva)', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-12-10' }, producao: { Destino: 'Sessão', MINUTADO: '2026-12-11', SERVIDOR: 'Renato', CORRETOR: 'Vanilda', 'Rev - Nota de atenção': 'Conferir a DII' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true }, 'pauta');
  try {
    const { pg } = P, foto = n => process.env.HERO_FOTO ? pg.$('#gab .hp-cab').then(e => e && e.screenshot({ path: path.join(process.env.HERO_FOTO, n) })) : null;
    assert.deepEqual(await pg.$$eval('#gab .hp-steps > *', L => L.map(x => x.dataset.hpEt != null ? 'e' + x.dataset.hpEt : x.className)), ['e0', 'hp-acs hp-acs-mc', 'e1', 'hp-acs hp-acs-cl', 'e2']);
    assert.deepEqual(await pg.$$eval('#gab .hp-acs-mc [data-hp-ac]', L => L.map(x => x.dataset.hpAc)), ['duv'], 'entre Minuta e Correção, só a dúvida');
    assert.deepEqual(await pg.$$eval('#gab .hp-acs-cl [data-hp-ac]', L => L.map(x => x.dataset.hpAc)), ['dev'], 'devolutiva entre Correção e Liberação');
    assert.match(await pg.getAttribute('#gab .hp-et-rod .hp-et-pess2', 'title'), /Etapa: para correção/i, '0.88.32: sem o indicador; a fase fica no título da faixa dos responsáveis'); assert.equal(await pg.$('#gab .hp-et-st'), null);
    assert.equal(await pg.$('#gab .hp-top .hp-fase'), null);
    assert.equal(await pg.$('#gab [data-hp-ac="nota"]'), null, 'sem o "ao corretor": o recado fica nas anotações');
    await foto('etp-0.png');
    await pg.click('#gab [data-hp-ac="dev"]');
    await pg.waitForSelector('#gab #hp-acp .cf-acao-card textarea[name="tx"]', { timeout: 15000 });
    assert.match(await pg.textContent('#gab #hp-acp'), /Devolutiva da revisão/);
    await foto('etp-dev.png');
    await pg.click('#gab [data-hp-ac="duv"]');
    await pg.waitForSelector('#gab #hp-acp .cf-dq select[name="tipo"]', { timeout: 15000 });
    /* 0.84.4: dúvida ou pedido, como o diálogo do item da pauta do Ex Officio; fora da pauta, sem retirada nem adiamento */
    assert.deepEqual(await pg.$$eval('#gab #hp-acp select[name="tipo"] option', L => L.map(x => x.value)), ['duvida', 'mesa']);
    assert.equal(await pg.$('#gab #hp-acp .cf-dq-chs'), null, '0.84.5: sem repetir etapa e pessoas');
    await foto('etp-duv.png');
    await pg.click('#gab #hp-acp [data-cf-fechar]');
    await pg.waitForFunction(() => !document.querySelector('#gab #hp-acp'), null, { timeout: 15000 });
    /* 0.84.3: registrar a Minuta (clicar na etapa) abre o encaminhamento da revisão; desfazer fecha */
    await pg.click('#gab .hp-steps .hp-e[data-hp-et="0"]');
    await pg.waitForFunction(() => !window.MutaGabinete.V('producao', 'MINUTADO'), null, { timeout: 5000 });
    await pg.click('#gab .hp-steps .hp-e[data-hp-et="0"]');
    await pg.waitForSelector('#gab #hp-acp .cf-acao-card', { timeout: 15000 });
    assert.match(await pg.textContent('#gab #hp-acp'), /Encaminhar revisão/);
    await foto('etp-rev.png');
    await pg.click('#gab #hp-acp [data-cf-fechar]');
    await pg.waitForFunction(() => !document.querySelector('#gab #hp-acp'), null, { timeout: 15000 });
    /* 0.85.3: questões, síntese fática e síntese processual num bloco com setas */
    /* 0.86.0: questões e sínteses na aba Caso, como campos */
    assert.equal(await pg.$('#gab .hp-car'), null);
    /* 0.88.26: as questões ficam no verso do painel do objeto (Detalhamento) */
    await pg.click('#gab .hp-cab2 [data-hp-deted]'); /* 0.88.30: sem verso, as questões se editam no ✎ */
    await pg.waitForSelector('#gab .hp-cab2 .hp-ob-det .hp-qsl [data-qs-i]', { timeout: 5000 }); /* 0.86.1: questões enumeradas */
    await pg.fill('#gab .hp-qsl [data-qs-i="0"]', 'Cabimento de lucros cessantes'); await pg.press('#gab .hp-qsl [data-qs-i="0"]', 'Enter');
    await pg.fill('#gab .hp-qsl [data-qs-i="1"]', 'Termo inicial'); await pg.dispatchEvent('#gab .hp-qsl [data-qs-i="1"]', 'change');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Alegações') === '1. Cabimento de lucros cessantes\n2. Termo inicial', null, { timeout: 5000 });
    if (process.env.HERO_FOTO) await (await pg.$('#gab .hp-body')).screenshot({ path: path.join(process.env.HERO_FOTO, 'dock-nt.png') });
    await foto('etp-notas.png');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.84.8 · Julgamento da monocrática no desenho das Monocráticas do Ex Officio; Urgente e Art. 932 no cabeçalho */
test('painel 0.84.8: Decisão da monocrática (título, pronunciamento, hipótese, resultado) e chave Urgente', { skip: pular, timeout: 90000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-12-10', 'Hipóteses Monocrática': 'III · recurso inadmissível, prejudicado ou sem impugnação específica' }, producao: { Destino: 'Monocrática', MINUTADO: '2026-12-11', SERVIDOR: 'Renato', CORRETOR: 'Vanilda' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true }, 'pauta');
  try {
    const { pg } = P, foto = n => process.env.HERO_FOTO ? pg.$('#gab .hp').then(e => e && e.screenshot({ path: path.join(process.env.HERO_FOTO, n) })) : null;
    assert.match(await pg.textContent('#gab .hp-h932b'), /Art\. 932\s*III/);
    await pg.click('#gab [data-hp="pro"]');
    await pg.waitForSelector('#gab .hp-dec', { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-dec .hp-dtit'), null, '0.85.8: o título do caso foi para o cabeçalho');
    /* 0.87.3: faixa do pé — a aba abre; a seta minimiza e reabre a última; Esc minimiza; Anotações sem cartão em volta */
    await dock(pg, 'nt'); assert.ok(await pg.$('#gab .hp-autos-pg .hp-dock-caso .hp-sl-nav')) /* 12/12/2026: o Caso é a aba Autos do rodapé */; assert.equal(await pg.$('#gab .hp-dock'), null, 'sem a faixa do pé');
    await pg.click('#tab-pront'); await pg.waitForSelector('#gab .hp-cab2 .hp-obc', { timeout: 15000 }); /* 12/12/2026: de Autos volta ao Prontuário */
    if (!(await pg.$('#gab .hp-cab2 .hp-ob-det'))) await pg.click('#gab .hp-cab2 [data-hp-deted]'); assert.ok(await pg.$('#gab .hp-cab2 .hp-fdet .hp-fd.sf textarea'), 'detalhamento sem cartão em volta');
    /* 0.86.7: vazio, nada no cabeçalho; o detalhamento da minuta se registra no Julgamento */
    assert.equal(await pg.$('#gab .hp-cab2 .hp-dc-add'), null); assert.ok(await pg.$('#gab .hp-dec [data-fk="producao.Mono - Título"]'));
    /* 0.86.5: hipótese e resultado em botões, como na página Mono do Ex Officio */
    assert.match(await pg.$eval('#gab .hp-dhip .pm-ch.on', x => x.dataset.v), /^III/, 'hipótese marcada');
    assert.deepEqual(await pg.$$eval('#gab .hp-dres .pm-ch', L => L.map(x => x.dataset.v)), ['Provido', 'Parcialmente provido', 'Desprovido', 'Não conhecido']);
    await pg.click('#gab .hp-dres .pm-ch[data-v="Desprovido"]');
    await pg.waitForFunction(() => window.MutaGabinete.V('producao', 'Voto - Resultado') === 'Desprovido', null, { timeout: 5000 });
    /* 12/12/2026: o resultado fica ao lado da aba Julgamento, na forma da pílula do destino; dentro dela, TRIAGEM, INSTRUÇÃO ou JULGAMENTO */
    /* 0.88.3: a aba Julgamento mostra o destino; embaixo, o dispositivo como proposta (sem minuta) ou minuta */
    await pg.waitForFunction(() => /proposta:\s*negar provimento|minuta:\s*negar provimento/.test((document.querySelector('#gab .hp-tabs [data-hp="pro"] small') || {}).textContent || ''), null, { timeout: 5000 });
    assert.match(await pg.textContent('#gab .hp-tabs [data-hp="pro"] .hp-tab2-e'), /Monocrática/);
    assert.ok(await pg.$('#gab .hp-cab2 .hp-et-pess > .hp-pess2 .hp-pp'), '0.88.27: as pessoas na linha das etapas');
    assert.match(await pg.textContent('#gab .hp-tabs [data-hp="tri"] .hp-tab2-e'), /Apto|Pendente|A triar/);
    await foto('jul-mono.png');
    assert.equal(await pg.$('#gab .hp-urgb'), null, 'sem urgência, sem o Pedido urgente');
    /* 12/12/2026: na monocrática, a urgência é um quadro do cabeçalho (sem a chave) */
    assert.equal(await pg.$('#gab .hp-urgsw'), null);
    /* 0.88.18: a urgência é o quadrinho "!" colado ao cartão do art. 932; a seção é um cartão; o título é só o assunto */
    assert.ok(await pg.$('#gab .hp-cab2 .hp-at-u2:not(.on) .hp-u2-l1.hp-h932b[data-hp-h932] + .hp-u2-l2 input[data-hp-urg]'), '0.88.22: art. 932 em cima, urgência embaixo');
    assert.equal(await pg.$('#gab .hp-cab2 .hp-tit .hp-sxn'), null);
    /* 0.88: o quadro é Apreciação; leva às pendências do Encaminhamento com o tipo Apreciação; "urgente" liga a urgência da triagem */
    /* 12/12/2026 (pedido do gestor): sem pedido a apreciar, sem o quadro Apreciação; as pendências ficam no Encaminhamento da Triagem */
    assert.equal(await pg.$('#gab .hp-urgq'), null, 'sem apreciação pendente, sem quadro');
    await pg.click('#gab [data-hp="tri"]');
    await pg.waitForSelector('#gab .hp-pre [data-pre-tipo]', { timeout: 15000 });
    await pg.selectOption('#gab .hp-pre [data-pre-tipo]', 'apr');
    await pg.waitForSelector('#gab .hp-pre [data-pre-obj]', { timeout: 5000 });
    await pg.selectOption('#gab .hp-pre [data-pre-obj]', 'Efeito suspensivo');
    await pg.check('#gab .hp-pre [data-pre-urg]');
    await pg.selectOption('#gab .hp-pre [data-pre-g]', '3'); /* 12/12/2026: grau da pendência escolhido ao registrar */
    await pg.fill('#gab .hp-pre [data-pre-nova]', 'pedido de efeito suspensivo na petição');
    await pg.click('#gab .hp-pre [data-pre-padd]');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Urgência') === 'Efeito suspensivo', null, { timeout: 5000 });
    assert.match(String(await pg.evaluate(() => window.MutaGabinete.V('triagem', 'O que falta sanar'))), /\[Apreciação · Efeito suspensivo\] \{3\} pedido de efeito suspensivo/);
    await pg.waitForSelector('#gab .hp-urgq.on.urg', { timeout: 5000 });
    assert.match(await pg.textContent('#gab .hp-urgq'), /pendente · efeito suspensivo/);
    await foto('jul-urg.png');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.86.5: Encaminhamento com pendências prévias e ato prévio vinculado à pendência; seleção prévia só no colegiado */
test('painel 0.86.5: pendências prévias e ato prévio no Encaminhamento; seleção prévia só no colegiado', { skip: pular, timeout: 120000 }, async () => {
  let P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'O que falta sanar': 'Conferir o preparo · Bruno · 11/12/2026 10:00' }, producao: { Destino: 'Monocrática', 'Voto - Resultado': 'Ato a proferir: intimar a CEF para regularizar a representação ‖ Proposta: voto' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true }, 'pauta');
  try {
    const { pg } = P;
    await pg.click('#gab [data-hp="tri"]');
    await pg.waitForSelector('#gab .hp-body[data-hp-aba="tri"] .hp-pre', { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-body [data-fk="triagem.Seleção Prévia"]'), null, 'monocrática não tem seleção prévia');
    assert.equal(await pg.$('#gab .hp-body [data-fk="producao.Mono - Tipo de ato"]'), null, 'o ato da monocrática terminativa fica no Julgamento');
    /* 0.88.4: cada pendência é um cartão; o ato se inclui pelo "+ ato" da pendência e fica dentro dela; a sem tipo é "A definir" */
    assert.equal(await pg.$$eval('#gab .hp-pre .hp-pdc', L => L.length), 1);
    assert.match(await pg.textContent('#gab .hp-pre'), /A definir/);
    await pg.click('#gab .hp-pre [data-pre-alvo="0"]');
    await pg.waitForSelector('#gab .hp-pre .hp-pdc-f [data-pre-ato]', { timeout: 5000 });
    await pg.selectOption('#gab .hp-pre [data-pre-ato]', 'Despacho');
    await pg.fill('#gab .hp-pre [data-pre-teor]', 'Intime-se a apelante para comprovar o preparo em 5 dias'); /* 0.86.13: teor do ato */
    await pg.fill('#gab .hp-pre [data-pre-fund]', 'art. 1.007, § 4º, do CPC');
    await pg.click('#gab .hp-pre [data-pre-aadd]');
    await pg.waitForFunction(() => { const m = JSON.parse(window.MutaGabinete.V('origem', 'Mapa de próximos passos') || '{}'); const p = (m.passos || []).find(x => x.tipo === 'ato'); return p && p.previo && p.pronunciamento === 'Despacho' && /^Intime-se/.test(p.teor) && /1\.007/.test(p.fundamento) && /Conferir o preparo/.test(p.pendencia || ''); }, null, { timeout: 5000 });
    await pg.waitForSelector('#gab .hp-pre .hp-pdc .hp-pdc-at', { timeout: 5000 });
    /* o tipo da pendência "A definir" escolhido no próprio cartão; o ato segue ligado a ela */
    await pg.selectOption('#gab .hp-pre [data-pre-tipo-set="0"]', 'inst');
    await pg.waitForFunction(() => /^\[Instrução\] Conferir o preparo/.test(window.MutaGabinete.V('triagem', 'O que falta sanar')), null, { timeout: 5000 });
    await pg.waitForSelector('#gab .hp-pre .hp-pdc.pd-inst .hp-pdc-at', { timeout: 5000 });
    assert.match(await pg.textContent('#gab .hp-tabs [data-hp="tri"] small'), /instrução:\s*despacho · Intime-se/); /* 0.88.6: o próximo ato embaixo da aba Triagem */
    /* 0.88.6: a pendência e o seu ato integram o Trâmite (passo "pendência" ligado à sinalização, antes do ato) */
    await pg.waitForFunction(() => { const m = JSON.parse(window.MutaGabinete.V('origem', 'Mapa de próximos passos') || '{}'), P = m.passos || [], i = P.findIndex(p => p.tipo === 'pendencia' && /^\[Instrução\] Conferir o preparo/.test(p.vinculo) && p.pendTipo === 'inst'), j = P.findIndex(p => p.tipo === 'ato' && /Instrução\] Conferir o preparo/.test(p.pendencia || '')); return i >= 0 && j > i; }, null, { timeout: 5000 });
    /* 0.86.13: o teor que ficou no Resultado do Julgamento vai ao ato prévio */
    await pg.click('#gab .hp-pre [data-pre-mover]');
    await pg.waitForFunction(() => !window.MutaGabinete.V('producao', 'Voto - Resultado') && /intimar a CEF/.test(window.MutaGabinete.V('origem', 'Mapa de próximos passos')), null, { timeout: 5000 });
    await pg.fill('#gab .hp-pre [data-pre-nova]', 'Juntar a procuração'); await pg.press('#gab .hp-pre [data-pre-nova]', 'Enter');
    await pg.waitForFunction(() => /Juntar a procuração/.test(window.MutaGabinete.V('triagem', 'O que falta sanar')), null, { timeout: 5000 });
    if (process.env.HERO_FOTO) { await pg.waitForTimeout(300); await (await pg.$('#gab .hp-body > .hp-sec')).screenshot({ path: path.join(process.env.HERO_FOTO, 'tri-enc.png') }); }
    await pg.click('#gab [data-hp="pro"]');
    await pg.waitForSelector('#gab .hp-body[data-hp-aba="pro"] .hp-dec', { timeout: 15000 });
    assert.equal(await pg.$('#gab .hp-body [data-fk="producao.Mono - Tipo de ato"]'), null, '0.86.6: sem Pronunciamento no Julgamento');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
  P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado' }, producao: { Destino: 'Sessão' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true }, 'pauta');
  try {
    const { pg } = P;
    await pg.click('#gab [data-hp="tri"]');
    /* 0.86.12: seleção prévia ou inclusão em mesa, num só menu */
    await pg.waitForSelector('#gab .hp-body[data-hp-aba="tri"] .hp-sel [data-hp-pv]', { timeout: 15000 });
    await pg.selectOption('#gab .hp-sel [data-hp-pv]', 'mesa');
    await pg.fill('#gab .hp-sel [data-hp-mesa-tx]', 'liminar'); await pg.click('#gab .hp-sel [data-hp-mesa-add]');
    await pg.waitForFunction(() => /Inclusão em mesa[\s\S]*liminar/.test(String(window.MutaGabinete.V('origem', 'Solicitações manuais'))), null, { timeout: 5000 });
    await pg.waitForSelector('#gab .hp-sel .hp-mesa-ok', { timeout: 5000 });
    await pg.click('#gab .hp-sel [data-hp-mesa-x]');
    await pg.waitForFunction(() => /Cancelada/.test(String(window.MutaGabinete.V('origem', 'Solicitações manuais'))), null, { timeout: 5000 });
    await pg.selectOption('#gab .hp-sel [data-hp-pv]', 'sel');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Seleção Prévia') === 'SELECIONADO PREVIAMENTE', null, { timeout: 5000 });
    await pg.waitForSelector('#gab .hp-sel [data-fk="pauta.Nova sessão de destino"]', { timeout: 5000 });
    if (process.env.HERO_FOTO) { await pg.waitForTimeout(300); await (await pg.$('#gab .hp-body > .hp-sec')).screenshot({ path: path.join(process.env.HERO_FOTO, 'tri-coleg.png') }); }
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* 0.86.7: Produção com a faixa Conformidade | Gerador (Gerador só para acórdão ou monocrática terminativa); Prontuário com Acompanhamento | Anotações */
test('painel 0.88.12: Triagem › Competência e julgadores com a competência da Turma e os sinais do cadastro de impedimentos', { skip: pular, timeout: 120000 }, async () => {
  const CAD = { origens: { '6000': 'Campo Grande' }, julgadores: [{ id: 'jean', nome: 'Dr. Jean', periodos: [{ loc: '6000', vara: '6ª Vara Federal de Campo Grande', ini: '', fim: '2014-12-31' }] }, { id: 'ney', nome: 'Dr. Ney', periodos: [{ loc: '6006', vara: '', ini: '', fim: '' }] }],
    advogados: [{ nome: 'Fulana de Tal', oab: 'MS 30.615', oabNum: '30615', vinculo: 'Filha do magistrado', tipo: 'imp', base: 'CPC, art. 144, III', julgador: 'jean' }], processosMarcados: [] };
  let P = await abrir({ processo: CNJ, origem: { 'Origem - Juízo': '6ª Vara Federal de Campo Grande' }, triagem: { 'Tipo de Julgamento': 'Apelação', 'Representação - Advogado': 'Fulana de Tal' }, producao: {} }, { sigilo: '', liberado: true, porque: '' }, 'pauta',
    url => new URL(url, 'http://x').pathname === '/api/impedimentos' ? CAD : undefined);
  try {
    const { pg } = P;
    await pg.click('#gab [data-hp="tri"]');
    await pg.waitForSelector('#gab .hp-cj-sec .hp-cj-j', { timeout: 15000 });
    const t = await pg.textContent('#gab .hp-cj-sec');
    assert.match(t, /Competência da Turma Regional/);
    assert.match(t, /Seção Judiciária de MS/, 'origem pelo juízo, já que o número é do tribunal');
    assert.match(t, /Dr\. Jean · impedimento provável/);
    assert.match(t, /Atuou no 1º grau em 6ª Vara Federal de Campo Grande até 31\/12\/2014[^]*sem a data de distribuição no 1º grau, conferir se o processo é do período/, 'número do tribunal: o ano do número não serve; pede a data');
    assert.match(t, /Dr\. Ney · nenhum sinal/);
    await pg.click('#gab .hp-cj-sec [data-hp-cj-reg]');
    await pg.waitForFunction(() => window.MutaGabinete.V('triagem', 'Impedimento / Suspeição') === 'Impedimento' && /Dr\. Jean/.test(String(window.MutaGabinete.V('triagem', 'Observação do Impedimento'))), null, { timeout: 5000 });
    assert.equal(await pg.$('#gab .hp-cj-sec [data-hp-cj-reg]'), null, 'registrado, o atalho sai');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

test('painel 0.86.7: faixas do pé — Conformidade | Gerador e Acompanhamento | Anotações', { skip: pular, timeout: 120000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: { 'Observações': '11/12/2026 10:00 · Bruno · Conferir o laudo' }, triagem: { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado', 'O que falta sanar': 'Juntar procuração · Bruno · 11/12/2026 09:00', 'Alegações': '1. Termo inicial' }, producao: { Destino: 'Sessão' }, pauta: {}, controles: {} }, { sigilo: '', liberado: true }, 'pauta');
  try {
    const { pg } = P;
    await dock(pg, 'aco');
    await pg.waitForSelector('#gab .hp-et-acob #hp-aco .hp-sg.pd', { timeout: 5000 });
    assert.match(await pg.$eval('#gab .hp-et-acob #hp-aco .hp-sg.pd', e => e.title), /Criada por Bruno em 11\/12\/2026 09:00/);
    if (process.env.HERO_FOTO) await pg.screenshot({ path: path.join(process.env.HERO_FOTO, 'dock-aco.png') });
    /* 0.86.11: intercorrência pré-sessão vai à Deliberação (pedido no quadro); pós-sessão (chamado) abre diligência */
    await pg.click('#gab [data-hp-snnovo]');
    const rq = pg.waitForRequest(r => r.url().includes('/api/pendencias') && r.method() === 'POST' && /Pedido de adiamento · /.test(r.postData() || ''), { timeout: 5000 });
    await pg.selectOption('#gab #sn-tp', 'ic:ad'); await pg.fill('#gab #sn-tx', 'aguardar o parecer do MPF'); await pg.press('#gab #sn-tx', 'Enter');
    const corpo = JSON.parse((await rq).postData()); assert.match(corpo.description, /Intercorrência pré-sessão levantada por/); assert.equal(corpo.razao, 'aguardar o parecer do MPF');
    await pg.waitForFunction(() => /^Pedido de adiamento: aguardar o parecer do MPF · /.test(String(window.MutaGabinete.V('triagem', 'Intercorrências'))), null, { timeout: 5000 });
    const rq2 = pg.waitForRequest(r => r.url().includes('/api/pendencias') && r.method() === 'POST' && /Chamado ao TI · /.test(r.postData() || ''), { timeout: 5000 });
    await pg.selectOption('#gab #sn-tp', 'ic:ti'); await pg.fill('#gab #sn-tx', 'nº 4821 · editor não abre'); await pg.press('#gab #sn-tx', 'Enter');
    await rq2;
    await pg.waitForSelector('#gab .hp-et-acob .hp-sg.ic', { timeout: 5000 });
    if (process.env.HERO_FOTO) await (await pg.$('#gab .hp-et-acob')).screenshot({ path: path.join(process.env.HERO_FOTO, 'dock-ic.png') });
    /* 0.88.26: o detalhamento e as sínteses na frente; as questões e os complementares no verso */
    if (!(await pg.$('#gab .hp-cab2 .hp-ob-det'))) await pg.click('#gab .hp-cab2 [data-hp-deted]'); 
    await pg.waitForSelector('#gab .hp-cab2 .hp-fdet', { timeout: 5000 });
    assert.ok(!(await pg.$('#gab .hp-cab2 .hp-fdet .hp-sg.nt')), 'as notas ficam no Acompanhamento');
    assert.equal(await pg.$('#gab .hp-cab2 .hp-ob-comp'), null, '0.88.31: os complementares ficam só na ficha do processo');
    if (process.env.HERO_FOTO) await pg.screenshot({ path: path.join(process.env.HERO_FOTO, 'dock-nt.png') });
    await pg.click('#tab-min');
    /* 0.88.29: sem o Gerador na faixa da Produção */
    await pg.waitForSelector('#min-conf>summary', { state: 'visible', timeout: 15000 });
    assert.equal(await pg.$('#min-conf [data-dock-ger]:not([hidden])'), null, 'o Gerador saiu da faixa da Produção');
    await pg.click('#tab-pront');
    /* 0.88.30: os campos do Julgamento em etapas pelo roteiro da espécie (apelação: objeto, admissibilidade, mérito, resultado, sucumbência, relatório) */
    await pg.click('#gab [data-hp="pro"]');
    await pg.waitForSelector('#gab .hp-dec-est .hp-dec-et h4', { timeout: 15000 });
    const et = await pg.$$eval('#gab .hp-dec-est .hp-dec-et h4', L => L.map(h => h.textContent.replace(/^\d+/, '').trim()));
    assert.deepEqual(et.slice(0, 6), ['Objeto e limites', 'Admissibilidade', 'Mérito', 'Resultado', 'Sucumbência e consectários', 'Relatório']);
    assert.match(await pg.textContent('#gab .hp-dec-est .hp-dl'), /Roteiro · Apelação/);
    assert.equal(await pg.$('#gab .hp-dec-est [data-fk="producao.ED - Multa"]'), null, 'campo de outra espécie fica de fora');
    if (await pg.$('#gab .hp-acod.ab')) await pg.click('#gab .hp-acod-t'); /* 0.89.1: a faixa do Acompanhamento aberta cobre o pé da página */
    await pg.waitForSelector('#gab .hp-body > .hp-gerx [data-hp-ger]', { timeout: 15000 });
    await pg.click('#gab .hp-body > .hp-gerx [data-hp-ger]');
    await pg.waitForFunction(() => /\S/.test((document.querySelector('#gab #hp-ger-slot #ger-app') || {}).textContent || ''), null, { timeout: 15000 });
    await pg.click('#gab .hp-body > .hp-gerx [data-hp-ger]');
    await pg.waitForFunction(() => !document.querySelector('#gab #hp-ger-slot'), null, { timeout: 5000 });
    assert.equal(await pg.$$eval('#ger-app', L => L.length), 1, 'o Gerador continua um só');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

/* prévias: o prontuário nas três situações (não triado, destino monocrática, destino colegiado), com HERO_FOTO */
test('painel 0.89.1: Repertório com a pesquisa na faixa do pé e Correção com Ler | dos autos numa linha', { skip: pular, timeout: 120000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: { 'Tipo de Julgamento': 'Apelação' }, producao: {}, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: '' }, 'pauta');
  try {
    const { pg } = P;
    await pg.click('#tab-acervo'); await pg.waitForSelector('#panel-acervo .hero-rep-search.hero-rep-dock .hero-rep-query .hero-rep-dock-sel', { timeout: 15000 });
    assert.equal(await pg.$eval('#panel-acervo .hero-rep-dock', e => getComputedStyle(e).position), 'fixed', 'a pesquisa fica na faixa do pé');
    assert.deepEqual(await pg.$$eval('#panel-acervo .hero-rep-dock-sel option', L => L.map(o => o.textContent)), ['Todos', 'Precedentes', 'Parágrafos', 'Modelos']);
    assert.equal(await pg.$eval('#hero-rep-header-tabs', e => getComputedStyle(e).display), 'none', 'as abas do cabeçalho saem quando a faixa está montada');
    assert.equal(await pg.$eval('#panel-acervo .hero-rep-filters', e => getComputedStyle(e).display), 'none', 'filtros recolhidos');
    await pg.click('#panel-acervo .hero-rep-dock-tg'); assert.notEqual(await pg.$eval('#panel-acervo .hero-rep-filters', e => getComputedStyle(e).display), 'none', 'a seta mostra os filtros');
    await pg.selectOption('#panel-acervo .hero-rep-dock-sel', '3'); await pg.waitForFunction(() => !document.getElementById('panel-modelos').hidden, null, { timeout: 5000 });
    await pg.click('#tab-min'); await pg.waitForSelector('#panel-min .mn-ed-h [data-c="lerAutos"]', { timeout: 15000 });
    const y = await pg.$$eval('#panel-min .mn-ed-h :is(select,[data-c="ler"],[data-c="lerAutos"])', L => L.map(e => Math.round(e.getBoundingClientRect().top)));
    assert.ok(Math.max(...y) - Math.min(...y) < 6, 'o pronunciamento, Ler e dos autos na mesma linha: ' + y);
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

test('painel 0.89.4: Deliberações, Diligências e Notificações pausadas, sem números', { skip: pular, timeout: 120000 }, async () => {
  const P = await abrir({ processo: CNJ, origem: {}, triagem: {}, producao: {}, pauta: {}, controles: {} }, { sigilo: '', liberado: true, porque: 'gestor' }, 'pauta', undefined, { pausa: true });
  try {
    const { pg } = P;
    await pg.evaluate(() => MutaAbas.comunicacao()); await pg.waitForSelector('#del-app .hero-pausa', { timeout: 15000 });
    assert.equal(await pg.$('#del-app .hn2-lst'), null, 'sem a lista das notificações');
    await pg.click('#tab-dil'); await pg.waitForSelector('#dil-app .hero-pausa', { timeout: 15000 });
    await pg.click('#tab-cl'); await pg.waitForSelector('#gbn-app .gbn-dec .hero-pausa', { timeout: 15000 });
    assert.deepEqual(await pg.$$eval('#dil-badge,#del-badge,#urg-badge', L => L.filter(b => !b.hidden).length), 0, 'sem números');
    assert.deepEqual(P.erros, []);
  } finally { await P.fim(); }
});

test('painel 0.85: prontuário não triado, monocrática e colegiado', { skip: pular || !process.env.HERO_FOTO, timeout: 120000 }, async () => {
  const casos = [
    ['pront-nao-triado.png', { 'Tipo de Julgamento': 'Apelação', 'Assunto detalhado': 'Juros de obra', 'O que falta sanar': 'Conferir o preparo · Bruno · 11/12' }, {}],
    ['pront-mono.png', { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-12-10', 'Hipóteses Monocrática': 'IV a · contrário a súmula do STF, STJ ou do TRF', 'Síntese Fática': 'Compra de imóvel na planta com atraso de 18 meses na entrega.' }, { Destino: 'Monocrática', MINUTADO: '2026-12-11', SERVIDOR: 'Renato', CORRETOR: 'Vanilda', 'Voto - Resultado': 'Desprovido' }],
    ['pront-colegiado.png', { 'Tipo de Julgamento': 'Apelação', 'Status da triagem': 'Triado', 'Destino - Confirmado em': '2026-12-08', 'Detalhamento do caso': 'SFH · atraso na entrega · lucros cessantes', 'Alegações': '1. Cabimento de lucros cessantes. 2. Termo inicial.' }, { Destino: 'Sessão', MINUTADO: '2026-12-10', 'Data da Revisão': '2026-12-11', CORRIGIDO: 'Sim', SERVIDOR: 'Salah', CORRETOR: 'Bruno' }]
  ];
  for (const [nome, tri, pro] of casos) {
    const P = await abrir({ processo: CNJ, origem: { 'Observações': '11/12/2026 10:00 · Bruno · Conferir o laudo' }, triagem: tri, producao: pro, pauta: pro.Destino === 'Sessão' ? { 'Item (Pauta de Julgamento)': '42', 'Sessão original': '2026-12-15' } : {}, controles: {} }, { sigilo: '', liberado: true }, 'pauta');
    try { await P.pg.waitForTimeout(600); await (await P.pg.$('#gab .hp')).screenshot({ path: path.join(process.env.HERO_FOTO, nome) }); } finally { await P.fim(); }
  }
});
