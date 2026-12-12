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

test('Amicus (antes Collegium) é página independente com os julgados da Turma; Compendium canônico; Cortex, Referências e Collectio fora da publicação',()=>{
 assert.ok(workflow.includes('cp apoio/modus-operandi/collegium.html site/public/amicus/index.html'),'o /amicus/ publica o Collegium');
 assert.ok(workflow.includes('site/public/compendio/index.html'));
 assert.ok(!workflow.includes('site/public/amicus/compendium'),'o Compendium sai do caminho do Amicus');
 for(const x of ['site/public/amicus/cortex','site/public/amicus/collectio','amicus/collegium/fonte.html','apoio/amicus/index.html','references.py','material.py'])assert.ok(!workflow.includes(x),x);
 for(const f of ['apoio/amicus/index.html','apoio/amicus/material.json','apoio/amicus/material.py','apoio/amicus/references.py','apoio/modus-operandi/collectio.html','apoio/modus-operandi/fonte/collectio.js'])
  assert.ok(!fs.existsSync(path.join(root,f)),f+' removido');
 const config=workflow.match(/^\s*printf '(\{"framework":.*\})\\n' > site\/vercel\.json$/m);
 assert.ok(config,'configuração Vercel gerada pelo workflow');
 const routes=new Map(JSON.parse(config[1]).redirects.map(({source,destination})=>[source,destination]));
 for(const old of ['/index/cmt','/lote/cmt','/cmt/lotes','/amicus/index/cmt','/amicus/collectio/cmt','/amicus/cortex']){
  for(const suffix of ['','/']) assert.equal(routes.get(old+suffix),'/exofficio/',old+suffix);
 }
 for(const x of ['/collegium','/collegium/','/amicus/collegium','/amicus/collegium/','/amicus/collegium/index.html'])assert.equal(routes.get(x),'/amicus/',x);
 for(const x of ['/amicus/collectio','/amicus/collectio/','/amicus/collectio/index.html','/amicus/compendium','/amicus/compendium/','/amicus/compendium/index.html'])assert.equal(routes.get(x),'/compendio/',x);
 assert.ok(![...routes.values()].some(d=>/#collegium|\/amicus\/collectio/.test(d)),'nenhum destino leva ao painel ou à Collectio antigos');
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
test('Referências do Amicus na Enciclopédia do Compendium (acesso avançado): mapa, rotina, metas, impedimentos e Regimento',()=>{
 const enc=read('apoio/modus-operandi/fonte/enciclopedia.js'),D=JSON.parse(read('apoio/enciclopedia.json')),api=read('apoio/ex-officio/api/compendio.js');
 new vm.Script(enc);
 assert.ok(api.includes("if (!a.avancado) return res.status(403)"),'a Enciclopédia só chega a quem tem acesso avançado');
 assert.ok(enc.includes("['mapa','Mapa de tarefas'],['rotina','Rotina do gabinete'],['checks','Checklists'],['pje','Caixas e fluxos do PJe'],['metas','Metas do CNJ']"),'subseção Mapa de tarefas');assert.ok(read('apoio/modus-operandi/fonte/build.py').includes("('mapa', 'Mapa de tarefas')"),'aba no build');
 const M=D.mapaFluxos;assert.equal(Object.keys(M.nodes).length,33);assert.equal(M.flows.length,8);assert.equal(M.lanes.length,7);/* 7ª faixa: Prazos e expedientes (12/12/2026) */
 for(const f of M.flows)for(const id of f[2])assert.ok(M.nodes[id],'percurso '+f[0]+' com tarefa '+id);
 for(const [a,b] of M.edges.concat(M.ghosts))assert.ok(M.nodes[a]&&M.nodes[b],'aresta '+a+' → '+b);
 assert.ok(D.fases.every(f=>Array.isArray(f.caixas))&&D.fases.filter(f=>f.caixas.length).length>=9,'caixas do PJe e procedimentos por fase');
 assert.equal(D.metasCnj.length,7);assert.ok(D.regimentoDia.length>=19&&D.assentos.length>=4);
 for(const x of ['function caixasFase(f)','function metas()','function afNaRotina(nome)','function mainMapa()',"fetch('/api/impedimentos'","['impedimentos','Impedimentos e suspeições'],['turma'",'function regDia()','function assentos()','data-erart'])assert.ok(enc.includes(x),x);
 assert.ok(read('apoio/modus-operandi/fonte/ementario.js').includes('window.VDM_regArtigo=function(n)'),'artigo do Regimento abre no Repertório');
});

test('Enciclopédia unificada com as antigas Referências: cinco blocos à vista, Checklists, Metas e busca geral',()=>{
 const enc=read('apoio/modus-operandi/fonte/enciclopedia.js'),css=read('apoio/modus-operandi/fonte/enciclopedia.css'),b=read('apoio/modus-operandi/fonte/build.py');
 for(const g of ["['op','Operacional'","['jur','Repertório jurisprudencial'","['norm','Repertório legislativo e normativo'","['imp','Competência e imparcialidade'","['ref','Referências jurídicas'"])assert.ok(enc.includes(g),'bloco '+g);
 for(const x of ['function navHtml()','#enc-nav','data-egrp','data-eext','function mainChecks()','function rotHtml(v)','function mainMetas()','function achados()','function mainBusca()','id="enc-gq"'])assert.ok(enc.includes(x),x);
 /* todas as seções estão em algum bloco (fora a busca), e o build tem as mesmas, para os endereços #v=enc&s=… */
 const subs=[...enc.match(/var SUBS=\[(.*?)\];/)[1].matchAll(/\['(\w+)'/g)].map(m=>m[1]);
 const grupos=enc.slice(enc.indexOf('var GRUPOS='),enc.indexOf('var EXTS='));
 for(const s of subs)if(s!=='busca'){assert.ok(grupos.includes("'"+s+"'"),'seção '+s+' num bloco');assert.ok(b.includes("('"+s+"', "),'seção '+s+' no build');}
 assert.ok(css.includes('#enc-nav .enc-gr'),'estilo da navegação');
 /* a rotina do recurso é a mesma na ficha e nos Checklists (mesmas chaves) */
 assert.equal((enc.match(/'via:'\+v\.id\+':'\+gi\+':'\+ii/g)||[]).length>=2,true);
});

test('Âncoras antigas do /amicus/ levam à seção certa da Enciclopédia; o resto do endereço segue no Amicus',()=>{
 const shared=read('apoio/amicus/header.py');
 for(const x of ["operacional:'mapa'","fluxos:'mapa'","'guia-pje':'pje'","'temas-proc':'guias'",'assuntos:\'mat\'',"impedimentos:'comp'","regimento:'reg'","location.replace('/compendio/#v=enc&s='+ENC[ant])","location.replace('/compendio/#v=temas')","location.replace('/compendio/#v=edit&s=mod')"])assert.ok(shared.includes(x),x);
 const enc=read('apoio/modus-operandi/fonte/enciclopedia.js');
 for(const s of ['mapa','rotina','pje','vias','guias','mat','lex','comp','reg'])assert.ok(new RegExp("\\['"+s+"','").test(enc),'subseção '+s);
});

test('Collectio desfeita: Modelos e Parágrafos ficam no Editorial do Compendium; Compendium e Amicus apontam um para o outro',()=>{
 const b=read('apoio/modus-operandi/fonte/build.py'),nav=read('apoio/modus-operandi/fonte/editorial_d.js');
 assert.ok(!b.includes("gerar_html('collectio')")&&!/collectio\.(js|css)/.test(b),'sem a variante Collectio');
 assert.match(nav,/\['mod','Modelos'\],\['par','Parágrafos'\]/);
 assert.ok(b.includes('<a class="eq-cmp" href="/amicus/" title="Julgados da Turma Regional de MS">Amicus</a>'));
 assert.ok(b.includes('<a class="eq-cmp nx-on" href="/amicus/" aria-current="page">Amicus<em>.</em></a>'));
 for(const f of ['editor.js','acesso.js'])assert.ok(!read('apoio/modus-operandi/fonte/'+f).includes('VDM_COLLECTIO'),f);
});

test('Barras por família: Compendium (equipe), Amicus independente e Caput (gestor: Caput e Cognitio)',()=>{
 const shared=read('apoio/amicus/header.py');
 assert.match(shared,/'caput\/index\.html'/,'a barra também entra no Caput');
 assert.match(shared,/'amicus\/index\.html'/,'e no Amicus (/amicus/)');
 assert.ok(!shared.includes("'amicus/collectio/index.html'"));
 assert.ok(shared.includes("gestor=cognitio||caput"),'família do gestor');
 assert.ok(shared.includes("[['Caput','/caput/',caput],['Cognitio','/cognitio/',cognitio]]"),'atalhos da família do gestor');assert.ok(shared.includes("const fam=gestor?[['Caput','/caput/',caput],['Cognitio','/cognitio/',cognitio]]:[];"),'Amicus independente: sem atalho pela barra com o Compendium (consulta aberta a outros gabinetes)');assert.ok(shared.includes("(name==='Amicus'?'':'<a class"),'o Amicus não leva ao Ex Officio');assert.match(read('apoio/modus-operandi/fonte/padrao_paginas.js'),/if\(t\)return '';/,'no Amicus, sem o seletor Relator/Turma que leva ao Compendium');
 assert.ok(!/amicus\/cortex/.test(shared),'o Cortex saiu da barra e das rotas do cabeçalho');
 assert.ok(!/am-home-header|am-nav-apps|Amicus Curiae'/.test(shared),'sem o cabeçalho do antigo portal');
 assert.ok(shared.includes("/.test(path))?'Amicus':'Compendium';"),'/amicus/ leva o nome Amicus');
 assert.ok(shared.includes("if(!gestor)for(const a of h.querySelectorAll('a[href]'))"),'só a família da equipe omite o Caput');
 assert.ok(read('cognitio/index.html').includes('CMT · Caput'),'cognitio/index.html');
});

test('Amicus acessível pelo botão Turma do Ementário, com o título próprio',()=>{
 const pp=read('apoio/modus-operandi/fonte/padrao_paginas.js'),b=read('apoio/modus-operandi/fonte/build.py');
 assert.ok(pp.includes('<a href="/amicus/" target="_top" data-fonte="turma"'),'botão Turma leva ao /amicus/');
 assert.ok(pp.includes("dest=hr.split('#')[0]+'#'+h.join('&')"),'a busca segue no endereço');
 assert.ok(b.includes("'<title>Amicus · Turma Regional de MS · Gabinete CMT</title>'"));
 assert.ok(!/>Collegium</.test(b+read('apoio/amicus/header.py')+read('padrao/loading/gabinete-loader.js')),'o nome visível é Amicus');
});
