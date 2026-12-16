const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.resolve(__dirname,'../..'), read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('cognitio/index.html');
const authSource=read('cognitio/auth.js');
function auth(){const window={};vm.runInNewContext(authSource,{window});return window.CognitioAuth;}
const response=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>data});
test('sessão existente do Office: usa cookie, sem outro login',async()=>{
 const a=auth(), result=await a.lerSessao(async(u,i)=>{assert.equal(u,'/api/login');assert.equal(i.method,'GET');assert.equal(i.credentials,'same-origin');return response(200,{usuario:'Teste',gestor:false})});
 assert.equal(result.usuario,'Teste');
});
test('sessão ausente ou inválida não abre o Cognitio',async()=>{
 const a=auth();assert.equal(await a.lerSessao(async()=>response(401,{})),null);
 await assert.rejects(a.lerSessao(async()=>response(200,{soTriagem:true,nome:'Teste'})));
 await assert.rejects(a.lerSessao(async()=>response(500,{})));
});
test('novo login usa POST do Office e verifica o cookie emitido',async()=>{
 const a=auth();let n=0;
 const u=await a.entrar('Teste','senha-ficticia',async(url,opts)=>{assert.equal(url,'/api/login');assert.equal(opts.credentials,'same-origin');if(++n===1){assert.equal(opts.method,'POST');assert.equal(JSON.parse(opts.body).usuario,'Teste')}else assert.equal(opts.method,'GET');return response(200,{usuario:'Teste'})});
 assert.equal(u.usuario,'Teste');assert.equal(n,2);
 await assert.rejects(a.entrar('Teste','errada',async()=>response(401,{erro:'Senha inválida'})),/Senha inválida/);
});
test('ponte exige acesso institucional ao acervo',async()=>{
 const a=auth();await a.ponte(async(u,i)=>{assert.equal(u,'/api/acesso?gh=1&office=1&p=');assert.equal(i.credentials,'same-origin');return response(200,{})});
 await assert.rejects(a.ponte(async()=>response(403,{})));
});
test('servidor: cookie de colaborador não substitui a sessão Office no Cognitio',async()=>{
 const mod={exports:{}};
 const lib={quem:()=>null,quemTriagem:async()=>{throw Error('Não deve tentar autenticar pelo link');}};
 new Function('module','require','process',read('apoio/ex-officio/api/_gh.js'))(mod,p=>p==='./_lib'?lib:require(p),process);
 let status;const res={setHeader(){},status(s){status=s;return this},json(x){return x}};
 const r=await mod.exports({query:{office:'1',p:''},method:'GET'},res);
 assert.equal(status,401);assert.match(r.message,/Ex Officio/);
});
test('ponte rejeita token pessoal somente no Cognitio, preservando o Caput',async()=>{
 const code=read('caput/assets/js/gh-ponte.js'), url='https://api.github.com/repos/trf3bdutra/procs-muta';
 function setup(pathname,search=''){const calls=[];const window={fetch:async(u,i)=>{calls.push(u);return new Response('{}',{status:200});}};vm.runInNewContext(code,{window,location:{pathname,search},URLSearchParams,Headers,Response});return {window,calls};}
 const c=setup('/cognitio/');let r=await c.window.fetch(url,{headers:{Authorization:'Bearer pessoal-ficticio'}});assert.equal(r.status,401);assert.equal(c.calls.length,0);
 await c.window.__ghPonte.confere();assert.match(c.calls[0],/office=1/);
 const motor=setup('/init/motor/index.html','?cognitio=1');await motor.window.__ghPonte.confere();assert.match(motor.calls[0],/office=1/);
 const cap=setup('/caput/triagem');r=await cap.window.fetch(url,{headers:{Authorization:'Bearer pessoal-ficticio'}});assert.equal(r.status,200);assert.equal(cap.calls[0],url);
});
test('a duplicação conserva integralmente o painel de processo, matriz e visão geral',()=>{
 for(const [start,end] of [['function cartao(l,it){','const propSit='],['function tabela(l){','/* painel do processo:'],['function vInicio(emb) {','let REG =']]){
  const i=html.indexOf(start),j=html.indexOf(end,i);assert.ok(i>=0&&j-i>100,'Componente original ausente: '+start);
 }
 for(const p of ['acervo','triagem','selecao','mono'])assert.ok(html.includes('data-cog="'+p+'"'));
 assert.ok(!html.includes('data-cog="outras"'));assert.ok(html.includes("r:'Outros destinos'"));
 assert.ok(html.includes("frame.src = 'about:blank'"));
 assert.ok(html.indexOf('await W.CognitioAuth.ponte()')<html.indexOf("frame.src='/init/motor/index.html?cognitio=1'"));
 assert.ok(!html.includes('id="pt-alt"'));
});
test('classificação conservadora dos atos, sem conclusão fictícia',()=>{
 const start=html.indexOf('function cogTipo(o){'),end=html.indexOf('function cogMatrizDestino',start);
 const nz=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const a=new Function('nz','cogMonoBase',html.slice(start,end)+';return {cogTipo,cogRecorte}')(nz,()=>items);
 const o=(tipo,assinado='')=>({row:{Destino:'Monocrática','Mono - Tipo de ato':tipo,Assinado:assinado}});
 const items=[o('Decisão monocrática (art. 932)'),o('Despacho','Sim'),o('Decisão de admissibilidade'),o('')];
 assert.equal(a.cogRecorte('mono','ativos',items).length,3);
 assert.equal(a.cogRecorte('mono','concluidos',items).length,1);
 assert.equal(a.cogRecorte('outras','concluidos',items).length,1);
 assert.equal(a.cogRecorte('outras','confirmar',items).length,2);
});
test('aba Monocráticas oferece filtros independentes de certeza e situação da minuta e agrupa por assunto',()=>{
 assert.match(html,/data-cog-mono-cert/);
 assert.match(html,/data-cog-mono-minuta/);
 assert.match(html,/o\.monoCerteza=cfF\?/,'a certeza da ficha vem primeiro');
 assert.match(html,/vars\.includes\('ALTA'\)/,'a planilha só completa a certeza');
 const mi=html.indexOf('o.monoMinuta='),mj=html.indexOf(';',mi);
 assert.ok(mi>=0&&mj>mi,'a situação da minuta deve ser derivada da projeção da planilha');
 const minuta=new Function('it','return '+html.slice(mi+'o.monoMinuta='.length,mj)+';');
 assert.equal(minuta({pje:{em:'registrado'}}),'PJE');
 assert.equal(minuta({minuta:true}),'COM');
 assert.equal(minuta({minuta:'Sim'}),'COM');
 assert.equal(minuta({minuta:'No PJe'}),'PJE');
 assert.equal(minuta({minuta:false}),'SEM');
 assert.match(html,/if\(COG==='mono'&&z\)return z\.it\.bloco\|\|z\.it\.tipo_caso/);
 assert.match(html,/Matriz de/);
 assert.match(html,/correspondentes=COG==='mono'&&full/);
 assert.match(html,/nf\(correspondentes\)\+' de '\+nf\(total\)/);
 assert.match(html,/cog_mono_cert/);
 assert.match(html,/cog_mono_minuta/);
});
test('aba Monocráticas reproduz a fila ativa e preserva os 22 destinos colegiados da planilha',()=>{
 const lote=JSON.parse(read('acervo/lotes/monocraticas-planilha.json'));
 const ids=lote.itens.map(x=>String(x.processo||'').replace(/\D/g,''));
 assert.equal(lote.total_matriz,302);
 assert.equal(lote.total_ativos,280);
 assert.equal(lote.total_colegiado,22);
 assert.equal(ids.length,280);
 assert.equal(new Set(ids).size,ids.length,'a fila ativa não deve conter CNJs duplicados');
 assert.equal(lote.fora_fila.length,22);
 assert.equal(lote.consolidacao_28_11.total,123);
 assert.equal(lote.consolidacao_28_11.prioritarios,67);
 assert.equal(lote.consolidacao_28_11.relacao_com_matriz_atual.correspondencias_na_fila_ativa,97);
 assert.equal(lote.consolidacao_28_11.relacao_com_matriz_atual.fora_da_matriz_atual,26);
 assert.equal(lote.itens.filter(x=>x.levantamento_28_11).length,97);
 assert.equal(lote.itens.filter(x=>['1','2','3'].includes(x.levantamento_28_11?.grupo)).length,67);
 assert.ok(lote.itens.every(x=>String(x.destino||'').startsWith('Monocrática')));
 assert.ok(lote.fora_fila.every(x=>String(x.destino||'').startsWith('Sessão')));
 const start=html.indexOf('const COG_LINHA_INC='),end=html.indexOf('function cogDestinoCarregar()',start);
 assert.ok(start>=0&&end>start&&html.indexOf('function cogMonoBase(){',start)>start,'a aba deve montar sua base a partir da projeção da planilha');
 const rows=new Map(ids.map(d=>[d,{d,cnj:d,row:{Destino:'Sessão'},etq:[],classe:'Classe',cl:'Cl',assunto:'Assunto',tarefa:'Tarefa',secao:'Seção',partes:'Partes'}]));
 const make=new Function('COG_MONO_LOTE','IDX','dg','cogMonoFallback','nz','COG_MONO_BY_ID',html.slice(start,end)+';return cogMonoBase;');
 const base=make(lote,rows,x=>String(x||'').replace(/\D/g,''),()=>{throw Error('fallback inesperado');},x=>String(x||'').toLowerCase(),new Map())();
 assert.deepEqual(base.map(x=>x.d),ids,'a ordem e o conjunto devem ser os da fila ativa');
 assert.ok(base.every(x=>x.row.Destino==='Monocrática'&&x.dest.k==='mono'));
 assert.ok(base.every(x=>x.monoProntuario&&x.monoProntuario.inteiro_teor_extraido));
 assert.equal(base.filter(x=>x.monoConsolidacao28).length,97);
 assert.ok([...rows.values()].every(x=>x.row.Destino==='Sessão'),'a montagem não pode alterar a ficha original');
 assert.equal(base.filter(x=>x.monoCerteza==='ALTA').length,119);
 assert.equal(base.filter(x=>x.monoCerteza==='MEDIA').length,136);
 assert.equal(base.filter(x=>x.monoCerteza==='BAIXA').length,25);
 assert.equal(base.filter(x=>x.monoMinuta==='COM').length,48);
 assert.equal(base.filter(x=>x.monoMinuta==='SEM').length,225);
 assert.equal(base.filter(x=>x.monoMinuta==='PJE').length,7);
 assert.ok(lote.itens.every(x=>x.verEquipe===true&&x.verRelator===true));
 assert.equal(lote.resumo.pronto.Sim,138);
 assert.equal(lote.resumo.pronto.Não,142);
});
test('Prontuário de Monocráticas distingue extração do inteiro teor e análise dos autos',()=>{
 assert.match(html,/acervo\/lotes\/monocraticas-planilha\.json/);
 assert.doesNotMatch(html,/acervo\/lotes\/adp-mono-terminativas\.json/);
 assert.match(html,/Fonte oficial · matriz da planilha/);
 assert.match(html,/Inteiro teor extraído\?/);
 assert.match(html,/Registro de conferência na ficha/);
 assert.match(html,/Indicação atual para monocrática/);
 assert.match(html,/reconferência atual pendente/);
 assert.ok(html.includes('Classificação histórica de 28/11'));
 assert.match(html,/data-cog-mono-pronto/);
 assert.match(html,/aptidão indicada na planilha/);
 assert.match(html,/fila com ressalva/);
});
test('gerador reproduz a projeção da planilha sem divergência entre as duas abas',t=>{
 const cp=require('node:child_process'),os=require('node:os'),lote=JSON.parse(read('acervo/lotes/monocraticas-planilha.json'));
 const py=cp.spawnSync('python3',['--version']);if(py.error)return t.skip('Python 3 não disponível neste ambiente.');
 const headers=['Ordem','Certeza do tipo de caso','Processo','Conferência nos autos / pendência','Resposta','Proposta','Matéria','Bloco','Classe','Minuta','Incluído no PJe','Assinado','ID da decisão','Destino na ficha','Ficha','Pronto para julgar','Inteiro teor extraído?','Data da extração','Registro de conferência na ficha','Indicação atual para monocrática','Fila monocrática'];
 const row=x=>[x.ordem,x.certeza,x.processo,x.conferencia,x.resposta,x.proposta,x.materia,x.bloco,x.classe,x.minuta,x.incluido_no_pje,x.assinado,x.id_decisao,x.destino,x.ficha,x.pronto_para_julgar,x.inteiro_teor_extraido,x.data_extracao,x.registro_conferencia,x.indicacao_atual,x.fila];
 const matriz=[...lote.itens,...lote.fora_fila].sort((a,b)=>a.ordem-b.ordem);
 const entrada={matriz:{values:[headers,...matriz.map(row)]},ativos:{values:[headers,...lote.itens.map(row)]}};
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cognitio-mono-')),input=path.join(dir,'entrada.json'),output=path.join(dir,'saida.json');
 try{
  fs.writeFileSync(input,JSON.stringify(entrada),'utf8');
  cp.execFileSync('python3',[path.join(root,'scripts/planilhas/monocraticas_cognitio.py'),input,output],{cwd:root,stdio:'pipe'});
  const gerado=JSON.parse(fs.readFileSync(output,'utf8'));
  assert.equal(gerado.total_matriz,302);assert.equal(gerado.total_ativos,280);assert.equal(gerado.total_colegiado,22);
  assert.deepEqual(gerado.itens.map(x=>x.processo),lote.itens.map(x=>x.processo));
  assert.equal(gerado.consolidacao_28_11.total,123);
  assert.equal(gerado.itens.filter(x=>x.levantamento_28_11).length,97);
  assert.ok(gerado.itens.every(x=>x.verEquipe===true&&x.verRelator===true));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('todos os scripts inline têm sintaxe válida',()=>{
 for(const [,attrs,code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 if(!/\bsrc=|application\/(?:json|ld\+json)|type="module"/.test(attrs))new vm.Script(code);
 }
});

test('outros destinos é um recorte dos Triados, preservando a pauta',()=>{
 const nz=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const start=html.indexOf('function cogTipo(o){'),end=html.indexOf('function cogOutrosLote()',start);
 const f=new Function('nz',html.slice(start,end)+';return cogGrupoOutro')(nz);
 const o=(d,a='',extra={})=>({row:{Destino:d,'Mono - Tipo de ato':a,...extra}});
 assert.equal(f(o('Despacho')),'ativos');assert.equal(f(o('Interlocutória','',{Assinado:'Sim'})),'assinados');assert.equal(f(o('Outro destino')),'encaminhamentos');assert.equal(f(o('Monocrática')),'confirmar');assert.equal(f(o('Monocrática','art. 932')),'');assert.equal(f({...o('Despacho'),dest:{k:'pauta'}}),'');
});

test('destino canônico distingue colegiado, seleção e ato não terminativo',()=>{
 const src=read('apoio/ex-officio/api/_ficha.js'),i=src.indexOf('function destinoCoerente('),j=src.indexOf('/* grava {secao:',i);const n=new Function(src.slice(i,j)+';return destinoCoerente;')();const r={producao:{Destino:'Sessão'},triagem:{'Seleção Prévia':'SELECIONADO PREVIAMENTE'},pauta:{'Nova sessão de destino':'15/12/2026'}};const m=n(r,{producao:{Destino:'Monocrática','Mono - Tipo de ato':'Despacho'}});assert.equal(m.triagem['Seleção Prévia'],'');assert.equal(m.pauta['Nova sessão de destino'],'');const x=n({producao:{Destino:'Monocrática'}},{triagem:{'Seleção Prévia':'SELECIONADO PREVIAMENTE'}});assert.equal(x.producao.Destino,'Sessão');assert.equal(x.producao['Mono - Tipo de ato'],'');const unchanged=n(r,{origem:{'Próxima ação':'Conferir cumprimento'}});assert.deepEqual(unchanged,{origem:{'Próxima ação':'Conferir cumprimento'}});
 const a=html.indexOf('function destinoAtual(o)'),b=html.indexOf('function proc(f, r)',a);const d=new Function('nz',html.slice(a,b)+';return destinoAtual;')(s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());assert.equal(d({row:{Destino:'Sessão'}}).k,'sessao');assert.equal(d({row:{Destino:'Monocrática','Mono - Tipo de ato':'Decisão interlocutória'}}).k,'outro');assert.equal(d({row:{Destino:'Sessão','Seleção Prévia':'SELECIONADO PREVIAMENTE'}}).k,'pauta');assert.match(html,/destinos:lote/);
});

test('gerador de relatórios restrito a gestor, editor e Bruno',()=>{
 const p=auth().podeGerarRelatorio;
 assert.equal(p(null),false);assert.equal(p({usuario:'Servidor',gestor:false,perfil:'equipe'}),false);assert.equal(p({usuario:'Servidor',perfil:'avancado'}),false);assert.equal(p({usuario:'Servidor',perfil:'desembargador'}),false);assert.equal(p({usuario:'Gestor',gestor:true}),true);assert.equal(p({usuario:'Editor',perfil:'editor'}),true);assert.equal(p({usuario:'Bruno',perfil:'equipe'}),true);assert.equal(p({usuario:'Brunolino',perfil:'equipe'}),false);
 assert.match(html,/id="cog-report-toggle" hidden/);assert.match(html,/function cogReportOpen\(\)\{\s*if\(!PRONTO\|\|!cogPodeGerarRelatorio\(\)\)return/);assert.match(html,/function cogReportPrint\(\)\{if\(!cogPodeGerarRelatorio\(\)\|\|!COG_RP\)return/);
});

test('link de consulta: sem Office, a sessão de consulta abre só leitura e não gera relatório',async()=>{
 const a=auth(),urls=[];
 const s=await a.lerSessao(async(u,i)=>{urls.push(u);assert.equal(i.method,'GET');return u==='/api/login'?response(401,{}):response(200,{usuario:'Consulta · Maria',perfil:'consulta',leitura:true,gestor:true});});
 assert.deepEqual(urls,['/api/login','/api/acesso?consulta=1']);assert.equal(s.leitura,true);assert.equal(s.gestor,false,'a consulta nunca vira gestor');
 assert.equal(a.podeGerarRelatorio(Object.assign({},s,{perfil:'editor'})),false);
 assert.equal(await a.lerSessao(async u=>u==='/api/login'?response(401,{}):response(200,{usuario:'X'})),null,'resposta sem leitura não abre');
 let n=0;const e=await a.entrarConsulta('chave','Maria',async(u,i)=>{assert.equal(u,'/api/acesso?consulta=1');if(++n===1){assert.equal(i.method,'POST');assert.deepEqual(JSON.parse(i.body),{chave:'chave',nome:'Maria'});return response(200,{ok:true});}return response(200,{usuario:'Consulta · Maria',leitura:true});});
 assert.equal(e.leitura,true);
 await assert.rejects(a.entrarConsulta('x','Maria',async()=>response(401,{erro:'Este link de consulta não vale mais.'})),/não vale mais/);
});
test('modo consulta: só Triagem, Seleção Prévia e Monocráticas, ficha em leitura e nenhuma gravação',()=>{
 assert.match(html,/const COG_LEITURA_PAGES=\['triagem','selecao','mono'\];/);
 assert.match(html,/if\(cogLeitura\(\)&&!COG_LEITURA_PAGES\.includes\(next\)\)next='mono';/);
 assert.match(html,/if\(cogLeitura\(\)&&!COG_LEITURA_PAGES\.includes\(p\)\)return;/);
 assert.match(html,/editarAoAbrir:!cogLeitura\(\),leitura:cogLeitura\(\)/);
 assert.match(html,/if\(chaveCons&&!COG_SESSAO\.leitura\)COG_SESSAO=cogComoConsulta\(COG_SESSAO\);/,'pelo link, mesmo com login do Office, entra no modo consulta');
 assert.match(html,/COG_SESSAO=COG_SESSAO\.forcada&&!s\.leitura\?cogComoConsulta\(s\):s;/,'a revalidação da sessão não desfaz o modo consulta');
 const k=html.indexOf('function cogComoConsulta('),c=new Function(html.slice(k,html.indexOf('\n',k))+';return cogComoConsulta;')()({usuario:'Bruno',gestor:true,perfil:'editor'});
 assert.equal(c.leitura,true);assert.equal(c.gestor,false);assert.equal(c.nome,'Bruno');
 assert.match(html,/on=PRONTO&&!cogLeitura\(\)&&/);
 assert.match(html,/html\[data-leitura\] #modulos \[data-cog="acervo"\],html\[data-leitura\] #rodape\{display:none!important\}/);
 assert.match(html,/html\[data-leitura\] #top \.amicus-brand,[^{]*#top \.amicus-eyebrow,[^{]*html\[data-leitura\] #top #estado,[^{]*html\[data-leitura\] #cog-over-toggle,[^{]*\{display:none!important\}/,'cabeçalho resumido às três abas');
 assert.ok(html.indexOf('if(COG_SESSAO.leitura)cogModoLeitura();')<html.indexOf("frame.src='/init/motor/index.html?cognitio=1'"),'o bloqueio entra antes do motor');
 const i=html.indexOf('function cogModoLeitura(){'),j=html.indexOf('/* gestor: copia o link',i);
 const W={fetch:async(u,o)=>({passou:u,metodo:(o&&o.method)||'GET'})},tag=[],D={documentElement:{dataset:{}},getElementById:id=>id==='top'?{appendChild:e=>tag.push(e)}:null,createElement:()=>({})};
 new Function('W','D','toast','COG_LEITURA_MSG','Response','COG_SESSAO',html.slice(i,j)+';cogModoLeitura();')(W,D,()=>{},'só leitura',class{constructor(b,o){this.status=o.status;this.b=b;}},{nome:'Maria',leitura:true});
 return (async()=>{
  assert.equal(D.documentElement.dataset.leitura,'1');assert.equal(tag.length,1);assert.equal(tag[0].textContent,'Cognitio · consulta, só leitura · Maria');
  assert.equal((await W.fetch('/api/pauta?ficha=1',{method:'POST'})).status,403);
  assert.equal((await W.fetch('/api/painel?lote=1&modo=cg',{method:'POST'})).status,403);
  assert.equal((await W.fetch('/api/pauta?ficha=5000187-84.2026.4.03.0001')).passou,'/api/pauta?ficha=5000187-84.2026.4.03.0001');
  assert.equal((await W.fetch('/api/acesso?consulta=1',{method:'DELETE'})).passou,'/api/acesso?consulta=1');
 })();
});


test('Monocráticas consolida a matriz com inclusões do Ex Officio sem duplicar nem absorver urgências',()=>{
 const i=html.indexOf('function cogMonoMesclarFicha('),j=html.indexOf('async function cogMonoFichaAtualizar',i);
 assert.ok(i>=0&&j>i,'função de integração da ficha ausente');
 const dg=s=>String(s||'').replace(/\D/g,'');
 const merge=new Function('dg',html.slice(i,j)+';return cogMonoMesclarFicha;')(dg);
 const cnj=n=>String(n).repeat(20);
 const base={total_matriz:3,total_ativos:2,total_colegiado:1,atualizado_em:'2026-11-29',
  itens:[
   {processo:cnj(1),destino:'Monocrática · Pronto para julgar',certeza:'1 · Alta',minuta:true,assinado:'Não',materia:'Tema A'},
   {processo:cnj(3),destino:'Monocrática · Pendente',certeza:'2 · Média',minuta:false,assinado:'Não',materia:'Tema B'}
  ],
  fora_fila:[{processo:cnj(2),destino:'Sessão · Pronto para julgar',fila:'EXCLUIR — destino Sessão/Outro'}]
 };
 const out=merge(base,{mono:true,atualizadoEm:'2026-11-30',
  itens:[
   {cnj:cnj(1),mono:true,assunto:'Tema A',classe:'Agravo de instrumento',dataMinuta:'2026-11-29',servidor:'Ana',assinado:false},
   {cnj:cnj(2),mono:true,assunto:'Tema C',classe:'Agravo de instrumento',tipoAto:'Decisão monocrática (art. 932)'},
   {cnj:cnj(4),mono:true,assunto:'Tema externo',classe:'Apelação cível',tipoAto:'Decisão monocrática (art. 932)'},
   {cnj:cnj(5),mono:false,assunto:'Somente urgência',classe:'Agravo de instrumento'}
  ],
  retiradas:[
   {cnj:cnj(3),mono:false,destinoAnterior:'Sessão',retiradaEm:'2026-11-30',retiradaPor:'Bruno'},
   {cnj:cnj(6),mono:false,destinoAnterior:'Outro destino',retiradaEm:'2026-11-30',retiradaPor:'Bruno'}
  ]
 });
 const ativos=out.itens.map(x=>dg(x.processo)),fora=out.fora_fila.map(x=>dg(x.processo));
 assert.deepEqual(ativos,[cnj(1),cnj(2),cnj(4)].map(dg));
 assert.deepEqual(fora,[cnj(3),cnj(6)].map(dg));
 assert.equal(new Set([...ativos,...fora]).size,5,'cada CNJ deve aparecer uma única vez');
 assert.equal(out.total_matriz_origem,3);assert.equal(out.total_matriz,5);assert.equal(out.total_ativos,3);
 assert.equal(out.total_colegiado,1);assert.equal(out.total_outros_destinos,1);
 assert.equal(out.total_inclusoes_ex_officio,2);assert.equal(out.total_retiradas_ex_officio,2);
 assert.equal(out.itens.find(x=>dg(x.processo)===dg(cnj(4))).registro_conferencia,'Entrada Ex Officio; triagem complementar pendente no Cognitio');
 assert.equal(out.itens.find(x=>dg(x.processo)===dg(cnj(4))).pronto_para_julgar,'Não');
 assert.equal(out.itens.find(x=>dg(x.processo)===dg(cnj(4))).origemIndicacao,'Ex Officio');
 assert.equal(out.itens.find(x=>dg(x.processo)===dg(cnj(1))).operacional.servidor,'Ana');
 assert.equal(out.fora_fila[0].destino,'Sessão');assert.equal(out.fora_fila[0].retiradaPor,'Bruno');
 assert.ok(!ativos.includes(dg(cnj(5))),'urgência sem indicação monocrática não entra na fila');
});

test('Ex Officio registra origem, destino anterior e retirada sem apagar a urgência',()=>{
 const src=read('apoio/ex-officio/api/_mono.js'),i=src.indexOf('function registrarRastro('),j=src.indexOf('function itemIntegracao(',i);
 assert.ok(i>=0&&j>i,'trilha de proveniência ausente');
 const f=new Function(src.slice(i,j)+';return registrarRastro;')();
 const atual={producao:{Destino:'Monocrática'},controles:{}},antes={producao:{Destino:'Sessão'},controles:{}},out=[];
 f(atual,{mono:true},out,antes,'Ana','2026-11-29T12:00:00Z');
 assert.equal(atual.controles['Monocrática - Origem da indicação'],'Ex Officio');
 assert.equal(atual.controles['Monocrática - Destino anterior'],'Sessão');
 assert.equal(atual.controles['Monocrática - Registrada em'],'2026-11-29');
 const retirado={producao:{Destino:'Sessão'},controles:Object.assign({},atual.controles)},antesRetirada={producao:{Destino:'Monocrática'},controles:Object.assign({},atual.controles)},out2=[];
 f(retirado,{mono:false},out2,antesRetirada,'Ana','2026-11-30T12:00:00Z');
 assert.equal(retirado.controles['Monocrática - Retirada em'],'2026-11-30');
 assert.equal(retirado.controles['Monocrática - Retirada por'],'Ana');
 const sessao={producao:{Destino:'Sessão'},controles:{}};
 f(sessao,{mono:false},[],{producao:{Destino:'Sessão'},controles:{}},'Ana','2026-11-30T12:00:00Z');
 assert.deepEqual(sessao.controles,{},'retirar urgência não cria retirada nem apaga destino de Sessão');
});

test('payload de integração do Ex Officio é mínimo e não expõe cartão ou observações',()=>{
 const src=read('apoio/ex-officio/api/_mono.js'),i=src.indexOf('function registrarRastro('),j=src.indexOf('const vale =',i);
 const f=new Function(src.slice(i,j)+';return itemIntegracao;')();
 const x=f({processo:'5000187-84.2026.4.03.0001',producao:{Destino:'Monocrática',SERVIDOR:'Ana',Assinado:'Sim','Data da Assinatura':'2026-11-29'},controles:{'Monocrática - Registrada em':'2026-11-28','Monocrática - Origem da indicação':'Ex Officio','_monoExtra':'{"cartao":{"notas":["sigilosa"]}}'}},{assunto:'Tema',classe:'Agravo de instrumento',partes:'A x B',tarefa:'No gabinete'});
 assert.equal(x.mono,true);assert.equal(x.origemIndicacao,'Ex Officio');assert.equal(x.servidor,'Ana');assert.equal(x.assinado,true);
 assert.equal(x.assunto,'Tema');assert.equal(x.classe,'Agravo de instrumento');
 assert.equal(Object.prototype.hasOwnProperty.call(x,'ctl'),false);assert.equal(Object.prototype.hasOwnProperty.call(x,'obs'),false);
});

test('gravação da ficha aceita patch calculado sobre o registro atual e fornece snapshot anterior',()=>{
 const src=read('apoio/ex-officio/api/_ficha.js');
 assert.ok(src.includes("const patch = typeof mud === 'function' ? mud(r) : mud"));
 assert.ok(src.includes("if (extra) extra(r, out, antes)"));
 assert.ok(html.includes("cogApi('/api/pauta?mono=1&integracao=1')"));
 assert.ok(html.includes("setInterval(()=>{if(COG==='mono'"));
});


test('Monocráticas separa os controles do prontuário e discrimina os destinos consolidados',()=>{
 const i=html.indexOf('function cogMonoProntuarioResumo(){'),j=html.indexOf('function cogLoteBar(){',i);
 const resumo=html.slice(i,j),wi=html.indexOf("function cogWorkspace(k,soTarefa=''"),wj=html.indexOf('function aTriarBands(',wi),w=html.slice(wi,wj);
 assert.ok(resumo.includes('class="cog-mono-summary"'));
 assert.ok(resumo.includes('total_outros_destinos'));
 assert.ok(resumo.includes('fora da fila/colegiado'));
 /* 0.82: fonte da planilha e ferramentas da fila num bloco recolhível */
 assert.ok(w.includes("cogLoteBar()+'</div>'+(k==='mono'?'<details class=\"cog-mono-ferr\" data-cog-mono-ferr'"));
 assert.ok(w.includes("'+cogMonoProntuarioResumo()+cogTriarQuadro()+cogMonoQuadros()+'</details>':'')+'<div class=\"cog-list-header-actions\">"));
 assert.ok(html.includes('.cog-mono-summary{display:grid;grid-template-columns:minmax(0,1fr) auto'));
 assert.ok(w.includes("' · acervo de '"),'a data do acervo deve ser distinguida da data da matriz');
});


test('mesa de trabalho: Monocráticas distingue produção, aptidão e revalidação sem inferir regularidade',()=>{
 assert.match(html,/function cogWorkspaceMetrics\(k,base,task,visiveis\)/);
 assert.match(html,/Minuta no acervo/);
 assert.match(html,/Minuta no PJe/);
 assert.match(html,/Sem indicação de minuta/);
 assert.match(html,/'Aptidão indicada na planilha'\)/);
 assert.match(html,/Inteiro teor integralmente comprovado/);
 assert.match(html,/Reconferência atual pendente/);
 assert.match(html,/function cogMonoRowMeta\(o\)/);
 assert.match(html,/cogMonoRowMeta\(o\)/,'os chips de certeza e minuta devem integrar a identificação da linha');
 const li=html.slice(html.indexOf('function linha(o)'),html.indexOf('function cogListaCabecalho',html.indexOf('function linha(o)')));assert.ok(li.includes('cogMonoRowMeta(o)'),'a visualização Lista também deve exibir os indicadores de Monocráticas');
 assert.match(html,/Certeza · /);
 assert.match(html,/Minuta · /);
 assert.match(html,/data-cog-mono-pje/);
 assert.match(html,/PJe · revisar minuta/);
});

test('Monocráticas mantém grupos temáticos da matriz separados da classificação histórica de 28/11',()=>{
 const i=html.indexOf('function cogLoteBar(){'),j=html.indexOf("D.addEventListener('change',e=>{if(e.target.matches('[data-cog-lote-select]'))",i);
 assert.ok(i>=0&&j>i,'barra de lotes e grupos ausente');
 const bar=html.slice(i,j);
 assert.match(bar,/Origem · lote\/série/);
 assert.match(bar,/Assunto \/ bloco da matriz/);
 assert.match(bar,/Classificação histórica · 28\/11/);
 assert.match(bar,/data-cog-grupo/);
 assert.doesNotMatch(bar,/Grupos de monocráticas/,'grupos não devem duplicar o seletor de lotes');
 const base=html.slice(html.indexOf('function cogTriBaseOrig(){'),html.indexOf('async function cogLotesCarregar()',html.indexOf('function cogTriBaseOrig(){')));
 assert.match(base,/COG_MONO_GRUPO/);
});

test('Triagem, Seleção Prévia e Monocráticas compartilham indicadores contextuais sem misturar os critérios',()=>{
 const i=html.indexOf('function cogWorkspaceMetrics('),j=html.indexOf('function cogWorkspace(',i);
 assert.ok(i>=0&&j>i,'faixa de indicadores comum ausente');
 const metrics=html.slice(i,j);
 assert.match(metrics,/k==='mono'/);
 assert.match(metrics,/k==='selecao'/);
 assert.match(metrics,/k==='triagem'/);
 assert.match(metrics,/cogTriStatusUi/);
 assert.match(metrics,/cogTemPendencia/);
 assert.ok(metrics.includes('q.split(/\\s+/)'),'a busca deve separar termos por espaços');
 assert.match(metrics,/cogSelecaoData/);
 assert.match(metrics,/cogSelecaoFaixa\(cogSelecaoData\(\)\)/);assert.match(html,/function cogSelecaoFaixa\(P\)[\s\S]{0,800}Banco de reserva/);
 assert.match(html,/cogWorkspaceMetrics\(k,base,soTarefa,P\)/);
});

test('Triagem distingue A triar, Em análise, Triado e A reconferir sem ampliar o vocabulário persistido',()=>{
 const i=html.indexOf('function cogTriTemRegistro(o)'),j=html.indexOf('const TRI_FAC',i);
 assert.ok(i>=0&&j>i,'classificador de situação da triagem ausente');
 const api=new Function(html.slice(i,j)+';return {cogTriStatusUi,cogTriAnalisado};')();
 const status=row=>api.cogTriStatusUi({row});
 assert.equal(status({'Status da triagem':'A triar'}),'A triar');
 assert.equal(status({'Status da triagem':'A triar','Registro - Triagem':'análise parcial'}),'Em análise');
 assert.equal(status({'Status da triagem':'A triar','Registro - Atualizado em':'2026-11-28'}),'A triar','timestamp de atualização isolado não comprova início da triagem');
 assert.equal(status({'Status da triagem':'Triado','Registro - Triagem':'análise concluída'}),'Triado');
 assert.equal(status({'Status da triagem':'A reconferir'}),'A reconferir');
 assert.equal(api.cogTriAnalisado({row:{'Status da triagem':'A triar','Registro - Atualizado em':'2026-11-28'}}),false,'registro parcial não pode ser contado como triagem concluída');
 assert.match(html,/id:'em_analise',r:'Em análise'/);
 assert.match(html,/id:'reconferir',r:'A reconferir'/);
 assert.match(html,/TRI_SUBABA==='em_analise'/);
 assert.match(html,/TRI_SUBABA==='reconferir'/);
 assert.doesNotMatch(html,/key==='triagem\\.Status da triagem'\\?cogTriStatusUi\\(o\\)/,'situação derivada não pode virar opção persistida no seletor da ficha');
 assert.match(html,/\['triar','em_analise','reconferir'\]\.includes\(TRI_SUBABA\)/);
});

test('ficha aberta em Monocráticas prioriza a aba Produção com as minutas',()=>{
 const i=html.indexOf('function fichaDe(cnj,aba)'),j=html.indexOf('/* a ficha atual do processo',i),src=html.slice(i,j);
 assert.ok(i>=0&&j>i,'função de abertura da ficha ausente');
 assert.match(src,/const abaInicial=aba\|\|\(COG==='mono'\?'Produção':'Triagem'\)/);
 assert.match(src,/W\.CMTFicha\.abrir\(n,\{aba:abaInicial/);
 assert.match(src,/const o=IDX\.get\(dg\(cnj\)\),n=o\?o\.cnj:cnj;/);
});
test('indicadores da triagem acompanham a subaba e os filtros da lista (Triados não mostra A triar)',()=>{
 const start=html.indexOf('function cogWorkspaceMetrics('),end=html.indexOf('\n}\n',start)+2;
 assert.ok(start>0&&end>start);
 const st=o=>o.st,ctx={nz:s=>String(s||''),LS:{get:(k,d)=>d===undefined?'':d},cogTriBase:()=>{throw Error('não deve recalcular o recorte quando a lista visível foi informada');},cogTriStatusUi:st,cogTemPendencia:()=>false,atTri:()=>true,nf:n=>String(n),esc:s=>s,cogTriStatus:()=>true,
  cogWorkspaceMetric:(r,n)=>'['+r+':'+n+']',cogFunilFaixa:()=>''};
 const f=new Function(...Object.keys(ctx),html.slice(start,end)+';return cogWorkspaceMetrics;')(...Object.values(ctx));
 const visiveis=[{st:'Triado'},{st:'Triado'}];
 const out=f('triagem',[{st:'A triar'},{st:'Triado'},{st:'Triado'}],'',visiveis);
 assert.match(out,/\[A triar:0\]/);assert.match(out,/\[Triados:2\]/);
});

test('Monocráticas traz da planilha a etapa, as exceções, as pendências no PJe, o lote PJe e o painel',()=>{
 const lote=JSON.parse(fs.readFileSync(path.join(__dirname,'../../acervo/lotes/monocraticas-planilha.json'),'utf8'));
 assert.ok(lote.itens.every(x=>x.etapa),'toda linha ativa tem a etapa operacional');
 assert.ok(lote.itens.every(x=>x.inteiro_teor_extraido),'coluna vazia na planilha é completada pela ficha');
 assert.equal([...lote.itens,...lote.fora_fila].filter(x=>x.excecao).length,lote.apoio.excecao);
 assert.equal(lote.lote_pje.length,lote.apoio.lote_pje);
 assert.ok(Array.isArray(lote.painel)&&lote.painel.length>10);
 assert.ok(html.includes('function cogMonoFiltrosExtras(')&&html.includes("['tarefa','Tarefa no PJe'"));
 assert.ok(html.includes('function cogMonoQuadros(')&&html.includes('function cogMonoChipsPlanilha('));
});

test('Mesa de triagem por tarefa: proposta pela ficha, planilha e etiquetas; decisão grava pelo acao',()=>{
 const i=html.indexOf('function cogTriarProposta('),j=html.indexOf('function cogTriarQuadro(');
 const f=new Function('COG_MONO_BY_ID','COG_MONO_LOTE','dg',html.slice(i,j)+';return cogTriarProposta;')(new Map(),{itens:[{processo:'1',certeza:'1 · Alta',proposta:'P'}],fora_fila:[]},x=>String(x));
 assert.equal(f({d:'1',row:{Destino:'Monocrática'},etq:[]}).cert,'Alta');
 assert.equal(f({d:'2',row:{Destino:'Sessão','O que falta sanar':'habilitar'},etq:[]}).t,'Pauta, depois de ato prévio');
 assert.equal(f({d:'3',row:{},etq:['MONOCRÁTICA TERMINATIVA']}).t,'Monocrática (provável)');
 assert.equal(f({d:'4',row:{},etq:[]}).t,'A triar');
 assert.ok(html.includes("acao('Triagem da tarefa · '"));
});


test('Tela cheia dentro do Ex Officio: fundo próprio e acima do menu', () => {
  const fs = require('fs'), path = require('path'), assert = require('assert');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /html\.cog-embed \.cog-workspace\.cog-full\{background:var\(--p,#fbfaf5\)!important;z-index:10000!important/);
});
