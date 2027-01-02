'use strict';
/* HERO · Acervo fonte pelo PJe (pedido do gestor, 12/12/2026): botão Buscar no PJe do Caput, ponte do site e leitor no service worker. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../../..'), ler = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('o leitor devolve exatamente as colunas do Painel gerencial que a carga principal usa', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(ler('padrao/acervo-fonte.js'), ctx);
  const src = ler('extensao/acervo-pje-fundo.js');
  const corpo = src.slice(src.indexOf('var linha = function'), src.indexOf('return tarefas().then')); const cols = [...corpo.matchAll(/'([^']+)':\s/g)].map((m) => m[1]);
  const pje = ['Número do Processo', 'Classe', 'Assunto', 'Tarefa', 'Etiquetas', 'Prioridade', 'Data de Chegada', 'Polo Ativo', 'Polo Passivo',
    'Órgão Julgador', 'Colegiado', 'Sigiloso', 'Liminar Pendente', 'Cargo Judicial', 'Peso Prioridade', 'Data Último Movimento'];
  assert.deepEqual(cols, pje);
  /* a página monta a linha principal com tipo pje; o módulo comum aceita (montarCarga) */
  const m = ctx.window.CMTAtualizarFonte.montarCarga([{ nome: 'PJe · tarefas', tipo: 'pje', papel: 'principal', processos: 1, tarefas: { A: 1 }, linhas: [{ 'Número do Processo': '5000001-11.2024.4.03.6000', Tarefa: 'A' }] }]);
  assert.equal(m.modo, 'completa');
});

test('só lê no PJe e marca leitura incompleta', () => {
  const src = ler('extensao/acervo-pje-fundo.js');
  assert.ok(src.includes("'recuperarProcessosTarefaPendenteComCriterios/'") && src.includes("post('tarefas'"));
  assert.ok(!/movimentar\.seam|gravar|assinar/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'sem abrir tarefa nem gravar');
  assert.ok(src.includes('incompleto = true'));
});

test('ponte do site: só gabinete-cmt.com, só os tipos permitidos, no pacote único', () => {
  const man = JSON.parse(ler('extensao/manifest.json'));
  const cs = man.content_scripts.find((c) => c.js.includes('ponte-site.js'));
  assert.ok(cs && cs.all_frames && cs.matches.every((u) => /gabinete-cmt\.com/.test(u)));
  const p = ler('extensao/ponte-site.js');
  assert.ok(p.includes("var PODE = { 'hero-acervo-pje': 1, 'hero-etq-minutador': 1, 'hero-correcao-texto': 1 }") && p.includes('ev.source !== window'));
  assert.doesNotMatch(ler('scripts/extensao/pacote.py'), /SO_GESTOR/, '0.87.1: pacote único, a ponte vai para todos (o Caput, que a usa, é só do gestor)');
  assert.ok(ler('extensao/fundo.js').includes("importScripts('acervo-pje-fundo.js')"));
});

test('Caput: Buscar no PJe e importar só atualiza (lista de tarefa, ninguém sai) e não envia sozinho com leitura incompleta', () => {
  const c = ler('caput/triagem/index.html');
  for (const x of ['data-ia="pje"', "else if (k === 'pje') buscarPje();", 'function heroPonte(', "heroPonte('hero-acervo-pje'", "papel: 'tarefa', processos: n", 'if (r.incompleto) {', 'await enviarFonte();']) assert.ok(c.includes(x), x);
  assert.ok(!c.includes("tipo: 'pje', papel: 'principal', processos: n"), 'a busca no PJe nunca entra como principal');
});
