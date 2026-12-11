'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
/* o Cortex (apoio/ex-officio/lotes/*.html) saiu em 11/12/2026; ficam a API das coleções, o portal Amicus e as barras */
const api=read('apoio/ex-officio/api/_lote.js');
const workflow=read('.github/workflows/vercel-caput.yml');
test('API das coleções possui JavaScript sintaticamente válido',()=>{
 new vm.Script(api,{filename:'_lote.js'});
});

test('Amicus tem URLs canônicas; endereços antigos do Cortex vão ao Ex Officio',()=>{
 for(const x of ['site/public/amicus/compendium','site/public/amicus/index.html','/amicus/compendium/']) assert.ok(workflow.includes(x),x);
 assert.ok(!workflow.includes('site/public/amicus/cortex'),'o build não publica mais o Cortex');
 const config=workflow.match(/^\s*printf '(\{"framework":.*\})\\n' > site\/vercel\.json$/m);
 assert.ok(config,'configuração Vercel gerada pelo workflow');
 const routes=new Map(JSON.parse(config[1]).redirects.map(({source,destination})=>[source,destination]));
 for(const old of ['/index/cmt','/lote/cmt','/cmt/lotes','/amicus/index/cmt','/amicus/collectio/cmt','/amicus/cortex']){
  for(const suffix of ['','/']) assert.equal(routes.get(old+suffix),'/exofficio/',old+suffix);
 }
 assert.ok(read('apoio/amicus/index.html').includes('/amicus/compendium/'));
});

test('Matriz automática agrupa assuntos da sessão e não modifica o acervo',()=>{
 for(const x of ['async function indicePauta(s)','rotuloAssunto(it)','virtual:true','it.grupo=id']) assert.ok(api.includes(x),x);
 assert.match(api,/const sessaoVirtual=\/\^pauta-\(\\d\{4\}/);
});

test('Permissões originais preservadas',()=>{
 assert.ok(api.includes("CMT.porChave(req)"));
 assert.ok(api.includes("if (!gestor) return res.status(403)"));
 assert.ok(api.includes('loteVe(lote)'));
 assert.ok(api.includes('it.verRelator'));
});
test('Leitura da pauta tira o cabeçalho da sessão grudado no processo',()=>{
 const m=api.match(/const CAB_SESSAO = .*;\nconst limpaPauta = .*;/); assert.ok(m);
 const f=new Function(m[0]+';return limpaPauta')();
 assert.equal(f('Atraso na Entrega do Imóvel Sessão de Julgamento ORDINÁRIA PRESENCIAL / VIDEOCONFERÊNCIA, segunda- feira, 7 de dezembro de 2026 às 14:00'),'Atraso na Entrega do Imóvel');
 assert.equal(f('Índice de 28,86% LL 8.622/1993 e 8.627/1993'),'Índice de 28,86% Lei 8.622/1993 e 8.627/1993');
});
test('Portal Amicus: laterais modulares mais largas e Referências jurídicas em coluna única',()=>{
 const home=read('apoio/amicus/index.html');
 assert.match(home,/max-width:2160px;display:grid;grid-template-columns:minmax\(290px,340px\) minmax\(0,1fr\) minmax\(300px,360px\)/);
 assert.match(home,/\.am-rail-nav\{padding:10px 11px 12px;display:grid;gap:9px\}/);
 assert.match(home,/\.am-rail-group\{padding:10px 11px 8px;border:1px solid var\(--el\);border-left:3px solid var\(--eo\)/);
 assert.match(home,/\.am-main \.am-legal-grid\{grid-template-columns:minmax\(0,1fr\);gap:10px/);
 assert.match(home,/@media\(max-width:1350px\) and \(min-width:901px\)/);
});
test('Portal Amicus: visão geral dentro do cabeçalho e duas colunas laterais',()=>{
 const home=read('apoio/amicus/index.html'), shared=read('apoio/amicus/header.py');
 const hd=home.match(/<header class="am-home-header">([\s\S]*?)<\/header>/);assert.ok(hd);
 assert.doesNotMatch(hd[1],/am-over-head|Visão geral|Triagem, organização e apoio à elaboração/);assert.match(hd[1],/am-over-nav am-home-overview/);assert.match(home,/\.am-home-header>\.am-over-nav\{grid-column:2;grid-row:1;/);for(const id of ['ferramentas','referencias-juridicas','referencias-operacionais'])assert.equal((home.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(home,/<aside class="am-rail am-refs"/);assert.match(home,/<aside class="am-rail am-competence"/);
 // a navbar só leva às aplicações: sem atalhos internos da página
 assert.doesNotMatch(hd[1],/href="#/);assert.doesNotMatch(hd[1],/am-nav-areas/);
 for(const id of ['recursos','fluxos','enunciados','regimento','temas-proc','assuntos','competencia','impedimentos'])
  assert.equal((home.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 // material de referência do Amicus (material.json → material.py)
 const C=JSON.parse(read('apoio/amicus/material.json'));
 assert.equal(C.recursos.length,10);assert.ok(C.atos.length>=8&&C.temas.length>=8&&C.assuntos.length>=30);
 assert.ok(!C.lexico&&!home.includes('id="lexico"'),'léxico só na Enciclopédia');
 assert.ok(!home.includes('id="jurisprudencia"'),'sem a pesquisa federada');
 assert.match(home,/<script type="application\/json" id="amicus-material">\{/);
 assert.ok(shared.includes("!e.classList.contains('am-home-overview')"));
 for(const m of home.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
});
test('Amicus: Operação do gabinete reúne Fluxos, Rotina, Checklists, Guia do PJe e Metas num painel único; sem a aba HERO · prévia',()=>{
 const home=read('apoio/amicus/index.html');
 assert.ok(home.includes("[['operacional','Operação do gabinete',true]]"),'grupo Operacional com um só módulo');
 for(const x of ["['fluxos','Fluxos'],['rotina','Rotina'],['checks','Checklists'],['guia-pje','Guia do PJe'],['metas','Metas']",'class="am-op-q"',"dataset.full='operacional'",'am-op-links','amicus-operacional-aba'])assert.ok(home.includes(x),x);
 assert.ok(!home.includes('data-amtab="hero"')&&!home.includes('am-tab-hero'),'sem a aba HERO · prévia');
});
test('Amicus: Competência e imparcialidade num painel, com Impedimentos e suspeições em destaque',()=>{
 const home=read('apoio/amicus/index.html');
 assert.ok(home.includes("['competencia-grupo','Competência e imparcialidade','Impedimentos, suspeições e competência da Turma',[['competencia-imparcialidade','Competência e imparcialidade',true]]]"));
 for(const x of ['class="ci-destaque"',"[['competencia','Competência da Turma'],['competencia-assuntos','Competência por assunto']]","dataset.full='competencia-imparcialidade'"])assert.ok(home.includes(x),x);
 assert.ok(!/\['impedimentos','Imparcialidade'\]/.test(home),'imparcialidade não é mais módulo solto');
});

test('Amicus: a parte da Rotina relativa à tarefa aparece no painel lateral do fluxo',()=>{
 const home=read('apoio/amicus/index.html');
 for(const x of ['function rotinaNoFluxo(nome)','function fasesDe(nome)','data-rot-fase','.am-op-rot-cx i.on'])assert.ok(home.includes(x),x);
});
test('Amicus: Recursos, Temas processuais e Assuntos recorrentes como faces de um painel; Regimento no painel lateral',()=>{
 const home=read('apoio/amicus/index.html');
 assert.ok(home.includes("[['recursos-temas','Recursos, temas e assuntos',true]"),'um só módulo nas Referências jurídicas');
 for(const x of ["[['recursos','Recursos cabíveis'],['temas-proc','Temas processuais'],['assuntos','Assuntos recorrentes']]","class='am-drawer'","dr.className='am-drawer'","aria-controls','am-regimento'","amicus-regimento"].filter(x=>!x.startsWith("class=")))assert.ok(home.includes(x),x);
 assert.ok(!home.includes("[['regimento','Regimento',true]"),'Regimento fora da grade de módulos');
});

test('Barras por família: Amicus (equipe) e Caput (gestor: Caput e Cognitio)',()=>{
 const shared=read('apoio/amicus/header.py'), home=read('apoio/amicus/index.html');
 assert.match(shared,/'caput\/index\.html'/,'a barra também entra no Caput');
 assert.ok(shared.includes("gestor=cognitio||caput"),'família do gestor');
 assert.ok(shared.includes("[['Caput','/caput/',caput],['Cognitio','/cognitio/',cognitio]]"),'atalhos da família do gestor');
 assert.ok(!/amicus\/cortex/.test(shared),'o Cortex saiu da barra e das rotas do cabeçalho');
 assert.ok(shared.includes("if(!gestor)for(const a of h.querySelectorAll('a[href]'))"),'só o Amicus omite o Caput');
 assert.ok(shared.includes("[['Compendium','/amicus/compendium/'],['Collectio','/amicus/collectio/'],['Collegium','/amicus/collegium/']]"),'Amicus só com as ferramentas da equipe');
 const hd=home.match(/<header class="am-home-header">([\s\S]*?)<\/header>/)[1];
 assert.doesNotMatch(hd,/\/amicus\/cortex\/|\/cognitio\//,'portal do Amicus sem as ferramentas do gestor');
 assert.ok(read('cognitio/index.html').includes('CMT · Caput'),'cognitio/index.html');
});
