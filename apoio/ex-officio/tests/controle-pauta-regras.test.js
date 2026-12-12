'use strict';
/* 12/12/2026 (pedidos do gestor): filtros do Controle de pauta com as siglas do prontuário e os recortes do Monitoramento,
   Diligências do cabeçalho em Resumo, guia do art. 932 em fonte única (Controle de decisões e Regras gerais)
   e etiquetagem automática da pauta, com as regras escritas em Regras gerais › Regras de etiquetas */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.resolve(__dirname, '../../..'), ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

test('Controle de pauta: etiquetas Classe (siglas da pauta), Julgamento e Monitoramento, além de Prioridade e Atenção', () => {
  const h = ler('apoio/ex-officio/index.html');
  for (const x of ["['Julgamento',[['j1','1º julg'", "['Prioridade',[['so','Sustentação'", "['Atenção',[['pd','Pendências'"])
    assert.ok(h.includes(x), x);
  /* 12/12/2026, depois (pedido do gestor): o grupo Monitoramento saiu da faixa de filtros */
  assert.ok(!h.includes("['Monitoramento',[['ur','Urgência'"), 'grupo Monitoramento fora da faixa');
  assert.match(h, /function tgsDe\(L\)\{/);
  assert.match(h, /function clEtq\(it\)\{var c=it\.classe\|\|'',s=String\(pm2Cl\(c\)\)/);
  assert.match(h, /function tgOk\(it\)\{var T=S\.tg\|\|\{\};return tgsDe\(lista\(\)\)\.every\(/);
  assert.match(h, /GS=tgsDe\(L\);if\(!GS\.some\(function\(g\)\{return g\[0\]==='Classe';\}\)\)GS=\[\['Classe',\[\]\]\]\.concat\(GS\);/);
  /* 12/12/2026 (pedido do gestor): Todos e Excel no grupo Classe; o grupo Pauta saiu */
  assert.ok(h.includes("<div class=\"ed-tgb\">'+(g[0]==='Classe'?TOD:'')+g[1].map("));
  assert.ok(!h.includes('<div class="ed-tgp" role="group" aria-label="Pauta">'));
  assert.ok(!/var TGS=\[\['Recurso'/.test(h), 'o grupo antigo Recurso saiu');
  assert.match(h, /#v-pauta\.ed \.ed-tags\{flex-wrap:wrap!important/);
});

test('Cartões do Controle de pauta: rodapé de filtro (sem minuta, não corrigidos, com voto e não liberado)', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.ok(h.includes("var RFT={min:['n','sem minuta'],cor:['n','não corrigidos'],lib:['v','com voto, não liberados']}"));
  assert.ok(h.includes("if(S.fEt==='vlib'&&!(it.dataMinuta&&!it.dataLiberacao))return false;"));
});

test('API da pauta: cada item leva os recortes do Monitoramento (urgência atual, sensível, meta, sobrestado)', () => {
  const a = ler('apoio/ex-officio/api/pauta.js');
  assert.match(a, /async function monIdx\(\)/);
  assert.match(a, /require\('\.\/_urgbase'\)\.anteriores\(\)/);
  assert.match(a, /if \(MI\) \['itens', 'previa'\]\.forEach\(k => \(dados\[k\] \|\| \[\]\)\.forEach\(i => \{ const m = MI\[dg\(i\.cnj\)\]; if \(m && Object\.keys\(m\)\.length\) i\.mon = m; \}\)\);/);
  assert.match(a, /MON && Date\.now\(\) - MON_T < 120e3/);
});

test('Diligências do cabeçalho: Resumo (do usuário, urgentes e recentes) e Completo', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /<div class="pen-modo" id="pen-modo" role="group" aria-label="Vista das diligências"><button type="button" data-pen-modo="resumo"/);
  assert.match(h, /function penResumo\(t,eu\)\{/);
  assert.match(h, /return \(!RES\|\|penResumo\(t,eu\)\)&&/);
  assert.match(h, /#p-pen\[data-modo=resumo\] #pen-ow/);
  /* a regra do Resumo */
  const ctx = { nq: s => String(s || '').toLowerCase(), Date };
  vm.createContext(ctx);
  vm.runInContext(h.match(/var PEN_REC=3;\n[\s\S]*?\n(?=function pendencias)/)[0], ctx);
  const agora = new Date().toISOString(), antigo = '2020-01-01T10:00:00Z';
  assert.equal(ctx.penResumo({ assignee: 'Bruno', stage: 'todo', criadoEm: antigo }, 'bruno'), true, 'minha');
  assert.equal(ctx.penResumo({ assignee: 'X', creator: 'Y', urgency: 'Urgente', stage: 'todo', criadoEm: antigo }, 'bruno'), true, 'urgente');
  assert.equal(ctx.penResumo({ assignee: 'X', creator: 'Y', urgency: 'Média', stage: 'todo', criadoEm: agora }, 'bruno'), true, 'recente');
  assert.equal(ctx.penResumo({ assignee: 'X', creator: 'Y', urgency: 'Média', stage: 'todo', criadoEm: antigo }, 'bruno'), false, 'antiga de outro');
  assert.equal(ctx.penResumo({ assignee: 'Bruno', stage: 'done', criadoEm: antigo, concluidaEm: antigo }, 'bruno'), false, 'concluída há tempos');
});

test('Art. 932 · linha do gabinete: só nas Regras gerais (Triagem), fora do Controle de decisões', () => {
  const h = ler('apoio/ex-officio/index.html'), rg = ler('caput/assets/js/regras-gerais.js'), g = ler('caput/assets/js/art932.js');
  assert.ok(!h.includes('m932'), 'o painel das hipóteses saiu do Controle de decisões');
  assert.ok(!h.includes('<section id="m9-s1">'), 'o texto do guia saiu do Ex Officio');
  for (const x of ['m9-s1', 'm9-s2', 'm9-s3', 'm9-s4', 'm9-s5', 'Súmula 568/STJ', 'W.CMTArt932={montar:montar'])
    assert.ok(g.includes(x), x);
  assert.match(rg, /\['destino', 'Destino provável e candidatos'\], \['art932', 'Monocrática · art\. 932'\],/);
  assert.match(rg, /function vArt932\(\)/);
  assert.match(rg, /sc\.src = BASE \+ 'art932\.js'/);
  /* o guia monta sem erro num elemento */
  const el = { classList: { add() {} }, ownerDocument: { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } }, addEventListener() {}, innerHTML: '' };
  const W = {}; vm.runInNewContext(g, { window: W, document: el.ownerDocument, navigator: {}, setTimeout });
  W.CMTArt932.montar(el);
  assert.ok(el.innerHTML.includes('Hipóteses') && el.innerHTML.includes('class="m9-bd"'));
});

test('Etiquetagem automática da pauta: o motor aplica as regras sozinho e a etapa 3 só confirma; regras escritas nas Regras gerais', () => {
  const m = ler('caput/motor/assets/js/21-sessoes-equipe.js'), t = ler('caput/triagem/index.html'), rg = ler('caput/assets/js/regras-gerais.js');
  assert.match(m, /function autoEtiquetagem\(\)/);
  assert.match(m, /try \{ autoEtiquetagem\(\); \}/);
  assert.match(m, /var livre = p\.dif\.indexOf\(k\) >= 0, minha = p\.man\.indexOf\(k\) >= 0 && au\[k\] != null && it\[cpo\[k\]\] === au\[k\];/);
  assert.match(m, /etiquetagemAuto: function \(id\)/); assert.match(m, /confirmarEtiquetagem: function \(id, por\)/);
  assert.match(t, /function etqAutoFaixa\(ss, d, C\)/); assert.match(t, /k === 'etq-confirmar'/);
  assert.match(rg, /function etqComoAplica\(\)/);
  assert.match(rg, /return etqComoAplica\(\) \+ '<p class="rg-n">A administração/);
});

test('Tarefa [Sessão] Aguardando a sessão não decide o tipo; [Sessão - ED] Aguardando a sessão dá ED', () => {
  const m = ler('caput/motor/assets/js/19-motor-etiquetas.js'), f = m.match(/function tipoDaTarefa\(t\) \{[^\n]*\}/)[0];
  const tipoDaTarefa = new Function(f + '; return tipoDaTarefa;')();
  assert.equal(tipoDaTarefa('[Sessão] Aguardando a sessão'), '');
  assert.equal(tipoDaTarefa('[Sessão - ED] Aguardando a sessão'), 'ED');
  assert.match(ler('caput/assets/js/regras-gerais.js'), /“\[Sessão\] Aguardando a sessão” só diz que o processo já está pautado/);
  assert.match(ler('caput/triagem/index.html'), /fixado à mão · a regra dá /);
});
