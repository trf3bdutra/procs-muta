'use strict';
/* 0.78 · conformidade enxuta da aba Minuta: só o texto da minuta, cinco blocos, nota única, Trocar / Ir ao trecho */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../../..'), read = p => fs.readFileSync(path.join(root, p), 'utf8');
const M = require(path.join(root, 'extensao/conformidade-motor.js'));
const longa = 'Na espécie, ' + Array(70).fill('palavra').join(' ') + '.';
const ACORDAO = ['RELATÓRIO', 'Trata-se de apelação à sentença (ID 9999999) que julgou improcedente o pedido.', 'O Ministério Público Federal opinou pelo desprovimento.', 'É o relatório.',
  'VOTO', 'O Desembargador Federal Carlos Muta (Relator):', 'Senhores Desembargadores, a apelação não prospera.', longa, 'Outrossim, o recurso recurso não prospera [VALIDAR].',
  'Ante o exposto, nego provimento à apelação.', 'É como voto.'];
const CTX = { prontuario: { pecas: [{ id: '1234567' }], julgamento: { resultado: 'Dar provimento' }, regularidade: { mpfParecer: 'Sem Parecer' } } };

test('fica só o que vem do texto: sem prontuário, ficha cruzada, frase longa nem ID fora da cronologia', () => {
  const r = M.enxuto(ACORDAO, CTX);
  assert.ok(!r.itens.some(x => x.grupo === 'Prontuário' || x.grupo === 'Conformidade processual'), 'sem prontuário');
  assert.ok(!r.itens.some(x => x.regra === 'MAN-CMT-001' || x.regra === 'ID-autos' || x.regra === 'ID-prontuario'));
  /* a mesma minuta, com e sem prontuário, tem a mesma nota */
  assert.equal(r.nota, M.enxuto(ACORDAO, {}).nota);
});

test('cinco blocos, elementos obrigatórios sem duplicar e nota 100 − 15 graves − 5 a revisar', () => {
  const r = M.enxuto(ACORDAO, {});
  assert.deepEqual(r.blocos.map(b => b.k), ['estrutura', 'resultado', 'dados', 'pendencias', 'estilo']);
  const est = r.blocos[0].itens.map(x => x.msg);
  assert.deepEqual(est.filter(m => /^Falta/.test(m)), ['Falta a ementa (cabeçalho e seções I a IV).'], 'ementa ausente apontada uma vez');
  assert.ok(!r.elementos.some(e => /Vistos e relatados/.test(e.nome)), 'o acórdão “Vistos e relatados” não está no editor do PJe');
  assert.ok(r.blocos[3].itens.some(x => /VALIDAR/.test(x.msg)));
  assert.equal(r.nota, Math.max(0, 100 - 15 * r.resumo.alta - 5 * r.resumo.media));
  const ks = r.itens.filter(x => x.pos).map(x => x.par + ':' + x.pos.ini);
  assert.equal(new Set(ks).size, ks.length, 'um trecho, um apontamento');
});

test('Trocar só onde a troca é certa; os demais têm Ir ao trecho', () => {
  const it = M.enxuto(ACORDAO, {}).itens;
  const rep = it.find(x => x.pos && x.pos.alvo === 'recurso recurso');
  assert.equal(rep.troca, 'recurso');
  const outro = it.find(x => x.pos && x.pos.alvo === 'Outrossim');
  assert.ok(outro && outro.troca == null, '“Ademais, / Além disso,” tem alternativa: só Ir ao trecho');
  const mpf = it.find(x => x.regra === 'MAN-CMT-049');
  assert.ok(mpf && mpf.troca == null && mpf.pos.alvo === 'Ministério Público Federal', 'PRR muda o artigo: sem troca automática');
});

test('monocrática do Relator fecha com “Publique-se. Intimem-se.” sem falso erro', () => {
  const r = M.enxuto(['Vistos.', 'Trata-se de agravo de instrumento à decisão (ID 583345432, origem) que indeferiu a tutela.', 'DECIDO.', 'Ante o exposto, com esteio no artigo 932 do CPC, nego provimento ao agravo de instrumento.', 'Publique-se. Intimem-se.'], {});
  assert.equal(r.peca, 'decisao');
  assert.equal(r.blocos[0].itens.length, 0, JSON.stringify(r.blocos[0].itens));
  assert.ok(!r.itens.some(x => x.regra === 'id-origem'));
  const sem = M.enxuto(['Vistos.', 'Trata-se de agravo de instrumento à decisão (ID 583345432) que indeferiu a tutela.', 'Ante o exposto, nego provimento.', 'Publique-se. Intimem-se.'], {});
  assert.ok(sem.blocos[2].itens.some(x => x.regra === 'id-origem'), 'AI sem “(ID …, origem)”');
});

test('painel: sem interruptor, sem caixa de formatação, sem matriz de ajustes nem minuta-matriz parágrafo a parágrafo', () => {
  const c = read('extensao/conformidade.js');
  assert.ok(!/Conformidade ativa<\/b>/.test(c) && !/data-k="fmt"/.test(c) && !/matrizHtml|estruturaConformidade|cf-grupos/.test(c));
  assert.ok(c.includes('MO.enxuto(') && c.includes('data-troca') && c.includes('data-ir') && c.includes('Trocar todos'));
  assert.ok(!read('extensao/alertas.js').includes("ck('confAtiva'"));
  assert.ok(read('extensao/pje.js').includes("tipo: 'muta-trocar'") && read('extensao/conteudo-pje.js').includes("msg.tipo !== 'muta-trocar'"));
});

/* a troca no editor: o content script acha o parágrafo e troca só o trecho (várias no mesmo parágrafo, do fim ao começo) */
let pw = null; for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) {} }
test('editor: Trocar substitui só o trecho e Ir ao trecho não altera', { skip: pw ? false : 'sem Playwright', timeout: 60000 }, async () => {
  const b = await pw.chromium.launch(); const p = await b.newPage();
  try {
    await p.setContent('<div class="ProseMirror" contenteditable="true"><p>Outro editor: Outrossim, o recurso recurso não prospera.</p></div><div class="ProseMirror" contenteditable="true"><p>Trata-se de apelação.</p><p>Outrossim, o recurso recurso não prospera.</p><p>Fim.</p><p>Outrossim, o recurso recurso não prospera.</p></div>');
    await p.evaluate(() => { window.__L = []; window.chrome = { runtime: { onMessage: { addListener: f => __L.push(f) }, sendMessage() {}, getURL: x => x, id: 'x' }, storage: { local: { get() { return Promise.resolve({}); }, set() {} }, onChanged: { addListener() {} } } }; });
    await p.addScriptTag({ content: read('extensao/conteudo-pje.js') });
    const ped = lista => p.evaluate(l => { let g = null; __L.forEach(f => f({ tipo: 'muta-trocar', lista: l }, {}, x => { g = x; })); return { g, t: document.querySelectorAll('.ProseMirror')[1].innerText }; }, lista);
    const P = 'Outrossim, o recurso recurso não prospera.';
    const pars = t => t.split(/\n+/).map(x => x.trim()).filter(Boolean);
    let r = await ped([{ ptxt: P, ocorr: 1, ini: 0, fim: 9, alvo: 'Outrossim', novo: null }]);
    assert.equal(r.g.feitas, 1); assert.deepEqual(pars(r.t)[3], P, 'Ir ao trecho não altera');
    /* duas trocas na 2ª ocorrência do parágrafo repetido: a 1ª fica como estava */
    r = await ped([{ ptxt: P, ocorr: 1, ini: 13, fim: 28, alvo: 'recurso recurso', novo: 'recurso' }, { ptxt: P, ocorr: 1, ini: 0, fim: 9, alvo: 'Outrossim', novo: 'Ademais' }]);
    assert.deepEqual([r.g.feitas, r.g.falhas], [2, 0]);
    assert.deepEqual(pars(r.t), ['Trata-se de apelação.', P, 'Fim.', 'Ademais, o recurso não prospera.'], 'mexe no editor que tem o parágrafo, não no primeiro');
    assert.equal(await p.evaluate(() => document.querySelector('.ProseMirror').innerText.trim()), 'Outro editor: Outrossim, o recurso recurso não prospera.');
    /* quebra de linha (<br>) e espaços repetidos: o trecho é achado como a leitura o vê */
    await p.evaluate(() => { document.querySelectorAll('.ProseMirror')[1].insertAdjacentHTML('beforeend', '<p>Nego  o recurso<br>recurso hoje.</p>'); });
    const Q = await p.evaluate(() => { const b = document.querySelectorAll('.ProseMirror')[1].lastElementChild; return b.innerText.trim(); });
    r = await ped([{ ptxt: Q, ocorr: 0, ini: Q.indexOf('recurso'), fim: Q.indexOf('recurso') + 15, alvo: Q.slice(Q.indexOf('recurso'), Q.indexOf('recurso') + 15), novo: 'recurso' }]);
    assert.deepEqual([r.g.feitas, r.g.falhas], [1, 0]);
    assert.equal(pars(r.t).pop().replace(/\s+/g, ' '), 'Nego o recurso hoje.');
  } finally { await b.close(); }
});

test('revisão: dados do caso não mudam a nota; parágrafo repetido leva a ocorrência certa', () => {
  const ps = ['Vistos.', 'Trata-se de apelação contra a sentença (ID 1234567).', 'DECIDO.', 'O recurso recurso não prospera.', 'Ademais, nada há.', 'O recurso recurso não prospera.', 'Ante o exposto, nego provimento.', 'Publique-se. Intime-se.'];
  const a = M.enxuto(ps, {}), b = M.enxuto(ps, { autos: [{ id: '1234567', tipo: 'Laudo', k: 'laudo' }], fluxo: { resultados: [{}, {}] }, questoes: ['Prescrição intercorrente reconhecida'] });
  assert.equal(a.nota, b.nota); assert.deepEqual(a.itens.map(x => x.regra), b.itens.map(x => x.regra));
  const rep = a.itens.filter(x => x.pos && x.pos.alvo === 'recurso recurso').map(x => x.pos.ocorr).sort();
  assert.deepEqual(rep, [0, 1]);
});

test('revisão: elementos procurados na parte certa; voto-vista é voto', () => {
  /* "Ante o exposto," transcrito no relatório não supre o dispositivo do voto */
  const semDisp = M.enxuto(['RELATÓRIO', 'Trata-se de apelação à sentença que concluiu: “Ante o exposto, julgo improcedente.”', 'Ante o exposto, julgo improcedente o pedido.', 'É o relatório.', 'VOTO', 'Senhores Desembargadores, a apelação não prospera.', 'É como voto.'], {});
  assert.ok(semDisp.blocos[0].itens.some(x => /Ante o exposto/.test(x.msg)), JSON.stringify(semDisp.elementos));
  const vista = M.enxuto(['RELATÓRIO', 'Trata-se de apelação.', 'É o relatório.', 'VOTO-VISTA', 'Senhores Desembargadores, peço vênia.', 'Ante o exposto, nego provimento à apelação.', 'É como voto.'], {});
  assert.ok(vista.elementos.find(e => e.nome === 'Voto').ok, 'VOTO-VISTA conta como Voto');
  /* cabeçalho da ementa com hífen, dois-pontos ou números continua em caixa alta */
  const cab = c => M.enxuto(['RELATÓRIO', 'Trata-se de apelação.', 'É o relatório.', 'VOTO', 'Senhores Desembargadores,', 'Ante o exposto, nego provimento.', 'É como voto.', 'EMENTA', c, 'I. Caso em exame', 'II. Questão em discussão', 'III. Razões de decidir', 'IV. Dispositivo'], {}).elementos.find(e => /Cabeçalho/.test(e.nome)).ok;
  assert.ok(cab('PREVIDENCIÁRIO - APOSENTADORIA POR IDADE. APELAÇÃO DESPROVIDA.'));
  assert.ok(cab('DIREITO TRIBUTÁRIO: IRPJ. LEI 9.430/96. APELAÇÃO DESPROVIDA.'));
  assert.ok(!cab('Direito previdenciário. Aposentadoria por idade.'));
});

test('revisão: troca que muda o gênero fica só com Ir ao trecho', () => {
  const D = [{ id: 'red-cor-04', tipo: 'correcao', padrao: 'decisum\\b', flags: 'gi', subst: 'decisão', artigo: 'masc>fem' }, { id: 'red-cor-x', tipo: 'correcao', padrao: '\\bOutrossim\\b', flags: 'g', subst: 'Ademais', artigo: '' }];
  const it = M.enxuto(['Vistos.', 'Trata-se de apelação.', 'O decisum foi mantido. Outrossim, nada há.', 'Ante o exposto, nego provimento.', 'Publique-se. Intime-se.'], { diretrizes: D }).itens;
  const dec = it.find(x => x.regra === 'red-cor-04'); assert.ok(dec && dec.troca == null && dec.pos, 'decisum: Ir ao trecho, sem troca');
  const out = it.find(x => x.regra === 'red-cor-x'); assert.equal(out.troca, 'Ademais');
  /* lista de caça: "o despacho saneador" → "a decisão de saneamento" também muda o gênero */
  const caca = M.enxuto(['Vistos.', 'Trata-se de apelação.', 'O despacho saneador foi proferido ontem.', 'Ante o exposto, nego provimento.', 'Publique-se. Intime-se.'], {}).itens.find(x => /saneamento/.test(x.sug || ''));
  assert.ok(caca && caca.troca == null && caca.pos, 'despacho saneador: Ir ao trecho, sem troca');
  /* palavra repetida dentro de citação entre aspas não é tocada */
  const cit = M.enxuto(['Vistos.', 'Trata-se de apelação.', 'A sentença consignou: “o recurso recurso é intempestivo”.', 'Ante o exposto, nego provimento.', 'Publique-se. Intime-se.'], {}).itens;
  assert.ok(!cit.some(x => /palavra repetida/.test(x.msg)), 'citação preservada');
});
