'use strict';
/* HERO 0.90.0 · etiquetar no PJe: rotas, corpos, regras de segurança e conferência pela releitura (fetch simulado). */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ext = path.resolve(__dirname, '../../../extensao');

function carregar() {
  const self = {}, chrome = { runtime: { onMessage: { addListener() {} }, sendMessage: () => Promise.resolve() }, storage: { local: { get: () => Promise.resolve({}), set: () => Promise.resolve() }, session: { get: () => Promise.resolve({}), set: () => Promise.resolve(), remove: () => Promise.resolve() } } };
  vm.runInNewContext(fs.readFileSync(path.join(ext, 'etiquetar-fundo.js'), 'utf8'), { self, chrome, AbortController, setTimeout, clearTimeout, JSON, fetch: (...a) => global.fetch(...a) });
  const f = self.HeroEtiquetar._noPje; /* JSON: tira os objetos do outro contexto (vm), para o deepEqual */
  return op => f(op).then(x => JSON.parse(JSON.stringify(x)));
}
const NUM = '5001289-76.2023.4.03.6006';
/* PJe simulado: um processo na tarefa "[Sessão] Aguardando a sessão", cadastro com três etiquetas */
function pjeFalso(inicial) {
  const tags = inicial.slice(), chamadas = [];
  const cad = [{ id: 1, nomeTag: 'APTO' }, { id: 2, nomeTag: 'ver. preparo' }, { id: 3, nomeTag: 'Tema 1081 STJ' }, { id: 9, nomeTag: 'AUTOMÁTICA' }];
  const resp = (s, corpo) => Promise.resolve({ status: s, type: 'basic', text: () => Promise.resolve(corpo === undefined ? '' : JSON.stringify(corpo)) });
  global.fetch = (url, o) => {
    const rota = url.replace('/pje/seam/resource/rest/pje-legacy/painelUsuario/', ''), corpo = o.body ? JSON.parse(o.body) : undefined;
    chamadas.push({ metodo: o.method, rota, corpo });
    if (/^recuperarProcessosTarefaPendenteComCriterios\//.test(rota)) {
      const t = decodeURIComponent(rota.split('/')[1]);
      return resp(200, { entities: t === '[Sessão] Aguardando a sessão' && corpo.numeroProcesso === NUM ? [{ idProcesso: 777, numeroProcesso: NUM, tagsProcessoList: tags.map(x => Object.assign({}, x)) }] : [], count: 1 });
    }
    if (rota === 'processoTags/todas') return resp(200, cad);
    if (rota === 'processoTags/inserir') { const c = cad.find(x => x.nomeTag.toUpperCase() === corpo.tag.toUpperCase()); tags.push({ id: c ? c.id : 99, nomeTag: corpo.tag, idUsuario: 5 }); return resp(200, {}); }
    if (rota === 'processoTags/remover') { const i = tags.findIndex(x => x.id === corpo.idTag); if (i >= 0) tags.splice(i, 1); return resp(200, {}); }
    return resp(404);
  };
  return { tags, chamadas };
}

test('ler: acha o processo pela tarefa e devolve as etiquetas atuais, marcando as da automação', async () => {
  const noPje = carregar(), F = pjeFalso([{ id: 1, nomeTag: 'APTO', idUsuario: 5 }, { id: 9, nomeTag: 'AUTOMÁTICA', idUsuario: null }]);
  const r = await noPje({ acao: 'ler', num: NUM, dicas: ['Triagem de Gabinete', '[Sessão] Aguardando a sessão'] });
  assert.equal(r.ok, true); assert.equal(r.idProcesso, 777); assert.equal(r.tarefa, '[Sessão] Aguardando a sessão');
  assert.deepEqual(r.etiquetas.map(t => [t.nome, t.auto]), [['APTO', false], ['AUTOMÁTICA', true]]);
  assert.ok(F.chamadas.every(c => c.metodo === 'POST' && /^recuperarProcessos/.test(c.rota)), 'ler não escreve');
});

test('aplicar: inclui pelo nome do cadastro (idProcesso em texto), remove pelo código (números) e confere pela releitura', async () => {
  const noPje = carregar(), F = pjeFalso([{ id: 2, nomeTag: 'ver. preparo', idUsuario: 5 }]);
  const r = await noPje({ acao: 'aplicar', num: NUM, dicas: ['[Sessão] Aguardando a sessão'], incluir: ['apto', 'Tema 1081 STJ'], remover: ['VER. PREPARO'], criar: false });
  assert.equal(r.ok, true);
  const ins = F.chamadas.filter(c => c.rota === 'processoTags/inserir'), rem = F.chamadas.filter(c => c.rota === 'processoTags/remover');
  assert.deepEqual(ins.map(c => c.corpo), [{ idProcesso: '777', tag: 'APTO' }, { idProcesso: '777', tag: 'Tema 1081 STJ' }]);
  assert.deepEqual(rem.map(c => c.corpo), [{ idProcesso: 777, idTag: 2 }]);
  assert.deepEqual(r.resultado.map(x => [x.acao, x.nome, x.estado]), [['incluir', 'APTO', 'incluida'], ['incluir', 'Tema 1081 STJ', 'incluida'], ['remover', 'ver. preparo', 'removida']]);
  assert.deepEqual(r.etiquetas.map(t => t.nome).sort(), ['APTO', 'Tema 1081 STJ']);
});

test('aplicar: não cria etiqueta fora do cadastro, não repete a que já está e não remove a automática', async () => {
  const noPje = carregar(), F = pjeFalso([{ id: 1, nomeTag: 'APTO', idUsuario: 5 }, { id: 9, nomeTag: 'AUTOMÁTICA', idUsuario: null }]);
  const r = await noPje({ acao: 'aplicar', num: NUM, dicas: ['[Sessão] Aguardando a sessão'], incluir: ['APTO', 'ETIQUETA INVENTADA'], remover: ['AUTOMÁTICA', 'NÃO TEM'], criar: false });
  assert.deepEqual(r.resultado.map(x => x.estado), ['ja-tinha', 'nao-existe', 'automatica', 'nao-tinha']);
  assert.equal(F.chamadas.filter(c => /inserir|remover/.test(c.rota)).length, 0, 'nada foi escrito');
});

test('aplicar com criar (gestor): nome fora do cadastro é enviado e marcado como nova', async () => {
  const noPje = carregar(), F = pjeFalso([]);
  const r = await noPje({ acao: 'aplicar', num: NUM, dicas: ['[Sessão] Aguardando a sessão'], incluir: ['NOVA DO GESTOR'], remover: [], criar: true });
  assert.deepEqual(r.resultado.map(x => [x.estado, x.nova]), [['incluida', true]]);
  assert.equal(F.chamadas.filter(c => c.rota === 'processoTags/inserir').length, 1);
});

test('sessão caída: redirecionamento para o login vira erro claro e nada é escrito', async () => {
  const noPje = carregar(), chamadas = [];
  global.fetch = (url, o) => { chamadas.push(url); return Promise.resolve({ status: 0, type: 'opaqueredirect', text: () => Promise.resolve('') }); };
  await assert.rejects(noPje({ acao: 'aplicar', num: NUM, dicas: ['[Sessão] Aguardando a sessão'], incluir: ['APTO'], remover: [] }), /login/);
  assert.ok(chamadas.every(u => !/inserir|remover/.test(u)));
});

test('painel: etiquetar.js carregado no painel e no service worker; versão 0.90.0', () => {
  const html = fs.readFileSync(path.join(ext, 'painel.html'), 'utf8'), fundo = fs.readFileSync(path.join(ext, 'fundo.js'), 'utf8');
  assert.ok(html.includes('<script src="etiquetar.js"></script>'));
  assert.ok(fundo.includes("importScripts('etiquetar-fundo.js')"));
  assert.ok(/^0\.(9\d|\d{3,})\./.test(JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8')).version), 'versão 0.90.0 ou posterior');
  const src = fs.readFileSync(path.join(ext, 'etiquetar-fundo.js'), 'utf8');
  assert.match(src, /PERMITIDAS = \[/, 'lista fechada de rotas');
  assert.doesNotMatch(src, /movimentar\/|assinarDocumento|processoTags\/(?!todas|inserir|remover)/, 'não toca em movimentação, assinatura nem outras rotas de etiqueta');
});
