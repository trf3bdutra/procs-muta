'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('extrator estruturado conserva comandos, evidências e base literal',()=>{
 const w={};new Function('window',read('padrao/inteiro-teor.js'))(w);const T=w.CMTInteiroTeor;
 const rows=T.comandosRelatorio({id:'123456789',text:'Relatório. Fundamentação. DISPOSITIVO. Ante o exposto, JULGO PARCIALMENTE PROCEDENTE o pedido. Reconheço o tempo especial. Determino a averbação. Condeno o INSS ao pagamento de honorários de 10% sobre o valor atualizado da causa. Publique-se.'});
 assert.equal(rows.length,4);assert.equal(rows[0].confirmado,'Não');assert.equal(T.sucumbenciaRelatorio(rows)[0].base,'valor atualizado da causa');assert.equal(read('padrao/inteiro-teor.js'),read('extensao/padrao-inteiro-teor.js'));
});
test('Editorial usa as variáveis calculadas e a ficha tem os comandos',()=>{
 const f=JSON.parse(read('padrao/ficha.json'));assert.ok(f.abas.flatMap(a=>a.grupos.flatMap(g=>g.campos)).some(c=>c.chave==='Sentença - Comandos'));
 const e=JSON.parse(read('apoio/modus-operandi/fonte/editorial_pecas.json'));assert.match(e.pecas.find(p=>p.id==='rel-ap').elementos[0].f,/^Trata-se de apelação à sentença \(ID @sentenca_id\)/);
 assert.match(read('extensao/gerador.js'),/confirmadosOrigem/);assert.match(read('extensao/autos.js'),/!it.manual/);
});
test('composição confirmada mantém comandos e base de cálculo',()=>{
 const w={},s=read('extensao/gerador.js');new Function('window',s)(w);
 const cp={'origem.Sentença - ID':'123456789','origem.Sentença - Comandos':[
 {id_decisao:'123456789',ordem:'1',categoria:'Resultado',redacao:'julgou parcialmente procedente o pedido',confirmado:'Sim'},
 {id_decisao:'123456789',ordem:'2',categoria:'Providência',redacao:'determinou a averbação',confirmado:'Sim'},
 {id_decisao:'123456789',ordem:'3',categoria:'Honorários',redacao:'fixou honorários advocatícios em 10% sobre o valor atualizado da causa',confirmado:'Sim'}]};
 let d=w.MutaGerador.comporFicha(cp,{},'Apelação');assert.equal(d.rel[0],'Trata-se de apelação à sentença (ID 123456789) que julgou parcialmente procedente o pedido; determinou a averbação. Honorários advocatícios fixados em 10% sobre o valor atualizado da causa.');
 cp['producao.Voto - Resultado']='Extinto';assert.match(w.MutaGerador.comporFicha(cp,{},'Apelação').em.cab,/VALIDAR/);
 cp['origem.Sentença - Comandos'][0].confirmado='Não';assert.match(w.MutaGerador.comporFicha(cp,{},'Apelação').rel[0],/conferir capítulos/);
 assert.match(read('extensao/gabinete.js'),/esp\.after\(nt\)/);
});

test('Editorial: honorários dependem de resultado, verba prévia, recorrente e solução registrada',()=>{
 const w={};new Function('window',read('extensao/gerador.js'))(w);
 const cp={'origem.Sentença - Data':'2026-05-02','producao.Voto - Resultado':'Negado provimento','producao.Voto - Honorários':'Majorados','producao.Honorários - Percentual ou valor':'1%','origem.Recursos':[{ids:'123456789',parte:'parte autora'}],'origem.Sucumbência da decisão recorrida':[{devedor:'parte autora',honorarios:'Sim',base:'valor da causa',criterio:'Percentual',percentual:'10',suspensao:'Não',gratuidade:'Indeferida'}]};
 const f=(c,fo={})=>w.MutaGerador.comporFicha(c,fo,'Apelação').variaveis;
 assert.match(f(cp).honorarios_recursais_texto,/deve suportar/);assert.doesNotMatch(f(cp).honorarios_recursais_texto,/gratuidade/);assert.match(f(cp).dispositivo_ementa_ficha,/acréscimo/);
 assert.match(f({...cp,'producao.Voto - Resultado':'Parcialmente provido'}).honorarios_recursais_texto,/incompatível/);
 assert.match(f({...cp,'origem.Sucumbência da decisão recorrida':[]}).honorarios_recursais_texto,/VALIDAR/);
 assert.match(f({...cp,'producao.Voto - Honorários':''},{classe_judicial:'Mandado de segurança'}).honorarios_recursais_texto,/artigo 25/);
 assert.match(f({...cp,'origem.Sentença - Publicação':'2016-03-17'}).honorarios_recursais_texto,/anterior/);
});

test('contrarrazões não verificadas ou contraditórias não viram ausência confirmada',()=>{
 const w={};new Function('window',read('extensao/gerador.js'))(w);
 const x=w.MutaGerador.comporFicha({'origem.Contrarrazões - Situação':'Não verificado'},{},'Apelação');
 assert.match(x.variaveis.contrarrazoes_relatorio,/VALIDAR/);
 const y=w.MutaGerador.comporFicha({'origem.Contrarrazões - Situação':'Não houve','origem.Contrarrazões':[{ids:'123456789'}]},{},'Apelação');
 assert.match(y.variaveis.contrarrazoes_relatorio,/divergência/);
});

 test('fórmulas integradas: sem modo separado de preenchimento e fecho fora do canhoto',()=>{
 const e=JSON.parse(read('apoio/modus-operandi/fonte/editorial_pecas.json')),js=read('apoio/modus-operandi/fonte/editorial_d.js');
 assert.equal(e.pecas.find(p=>p.id==='rel-ap').elementos[0].alts.length,1);
 assert.ok(e.pecas.flatMap(p=>p.elementos).flatMap(x=>x.alts||[]).every(a=>! /^(Automático · ficha|Ficha do processo)$/.test(a.lab)));
 const r=e.pecas.find(p=>p.id==='rel-ap').elementos.find(x=>x.n==='Razões');assert.match(r.f,/Apelou @recurso_1_parte @recurso_1_referencia/);
 assert.match(js,/!dkFixoCanhoto\(pt,t\)/);assert.match(js,/function dkFragmentosFicha/);
 });


test('Compendium: Modelos e Parágrafos públicos; Minutário restrito; Padrões decisórios na Enciclopédia',()=>{
 const nav=read('apoio/modus-operandi/fonte/editorial_d.js');
 const access=read('apoio/modus-operandi/fonte/acesso.js');
 const build=read('apoio/modus-operandi/fonte/build.py');
 const enc=read('apoio/modus-operandi/fonte/enciclopedia.js');
 const data=JSON.parse(read('apoio/enciclopedia.json'));
 const manual=read('apoio/modus-operandi/fonte/diretrizes_manual.html');
 const tpl=read('apoio/modus-operandi/fonte/template.html');
 const editorial=read('apoio/modus-operandi/fonte/ementario.js');
 assert.match(nav,/\['mod','Modelos'\],\['par','Parágrafos'\],\['\|\|'\],\['pecas','Minutário','Acesso avançado'\]/);
 assert.match(nav,/var AV=\['pecas','temas','rep','enc'\]/);
 assert.match(nav,/class="cn-lkw" data-av hidden/,'as abas restritas surgem do cadeado (balão)');
 assert.match(nav,/bal\.className='cn-sub'/);
 assert.match(access,/Ementário, Diretrizes, Modelos e Parágrafos, só leitura/);
 assert.match(access,/if\(!av&&q\('#v-edit'\).*xRender\(\)/);
 assert.match(build,/data-v="edit" aria-selected="false" hidden aria-hidden="true"/);
 assert.doesNotMatch(build,/data-v="edit" aria-selected="false" data-av hidden/);
 assert.match(build,/Minutário, Enunciados, Repertório e Enciclopédia/);
 assert.match(tpl,/id="x-title"/);
 assert.match(tpl,/id="x-sub" hidden/);
 assert.match(editorial,/ed==='pecas'&&\!\(ac&&ac\.avancado\)/);
 assert.match(enc,/\['padroes','Padrões decisórios'\]/);
 assert.match(enc,/function mainPadroes\(\)/);
 assert.ok(data.padroesHtml.includes('Padrões decisórios por matéria'));
 assert.doesNotMatch(manual,/id="mn-rural" data-aba="padroes"/);
 assert.doesNotMatch(manual,/Por matéria<\/div><ol data-aba="padroes"/);
});
test('Roteiros públicos incorporam as orientações recentes sobre incapacidade, rural, qualidade e remessa',()=>{
 const r=JSON.parse(read('apoio/modus-operandi/fonte/roteiros.json'));
 const get=n=>r.blocos.find(b=>b.nome===n);
 const inc=get('Benefícios por incapacidade'),rural=get('Rural e segurado especial'),rn=get('Remessa necessária'),m=get('Roteiro-mestre');
 assert.match(inc.itens.find(i=>i.q==='O laudo responde ao que importa?').o,/idade da parte autora.*DER.*CIDs.*DID e DII/s);
 assert.match(inc.itens.find(i=>i.q==='Laudo desfavorável × demais provas').o,/robusto e coerente/);
 assert.match(inc.itens.find(i=>i.q==='DIB e DCB fixadas?').o,/presunção de validade e legitimidade/);
 assert.match(rural.itens.find(i=>i.q==='Trabalho rural antes dos 12 anos comprovado?').o,/AgInt no AREsp 1\.811\.727/);
 assert.match(rural.itens.find(i=>i.q==='Aposentadoria híbrida?').o,/artigo 18, § 1º, da EC 103\/2019/);
 assert.match(rn.itens.find(i=>i.q==='A sentença está sujeita ao reexame?').o,/só mencionar o reexame no relatório/);
 assert.match(m.itens.find(i=>i.q==='Ementa na estrutura do gabinete (Recomendação CNJ 154\/2024 adaptada)?').o,/IV\. DISPOSITIVO/);
 assert.doesNotMatch(m.itens.find(i=>i.q==='Ementa na estrutura do gabinete (Recomendação CNJ 154\/2024 adaptada)?').o,/DISPOSITIVO E TESE/);
 assert.ok(m.itens.some(i=>i.q==='Compatibilidade entre ficha, dispositivo, ementa e acórdão conferida?'));
});
test('fixação recente da Ementa aparece nas Entradas rápidas como incorporada',()=>{
 const r=JSON.parse(read('apoio/diretrizes-rapidas.json')).registros;
 const e=r.find(x=>x.id==='rap-20261126-ementa-conformidade');
 assert.ok(e);assert.equal(e.situacao,'incorporada');assert.match(e.destino,/Diretrizes.*Ementa/);assert.match(e.texto,/Ficha\/Prontuário.*dispositivo.*ementa.*acórdão\/proclamação/);
 assert.match(read('apoio/modus-operandi/fonte/ementario.js'),/filtro:'todas'/);
});
test('Novidades e definições: entrada ligada ao tópico, caixa no tópico e indicador de novas',()=>{
 const js=read('apoio/modus-operandi/fonte/ementario.js'),ed=read('apoio/modus-operandi/fonte/editorial_d.js');
 const e=JSON.parse(read('apoio/diretrizes-rapidas.json')).registros.find(x=>x.id==='rap-20261126-ementa-conformidade');
 assert.equal(e.topico,'mn-estrutura-2');
 assert.match(js,/var RAP_TIPOS=\['Nova definição','Mudança de padrão','Novo paradigma','Correção do Relator','Aviso'\];/);
 assert.match(js,/function rapNosTopicos\(D\)/);
 assert.match(js,/function rapIndicador\(\)/);
 assert.match(js,/topico:RAP\.top\|\|''/);
 assert.match(ed,/rapNosTopicos\(D\)/);
 assert.match(ed,/if\(e\.target\.matches\('\[data-raptop\]'\)\)RAP\.top=e\.target\.value;/);
});
test('Novidades: fila vertical que acompanha a rolagem e faixa no topo do manual',()=>{
 const js=read('apoio/modus-operandi/fonte/ementario.js'),ed=read('apoio/modus-operandi/fonte/editorial_d.js');
 assert.match(js,/fx\.id='rap-faixa'/);
 assert.match(js,/data-rapver/);
 assert.match(ed,/D\.__rapseg=1/);
 assert.match(ed,/R\.style\.transform='translateY\('/);
});

test('Diretrizes: painel das peças no alto da Parte I e sem a aba Padrões decisórios; Parágrafos sem caixa, como Modelos',()=>{
  const fs=require('fs'),path=require('path'),R=p=>fs.readFileSync(path.join(__dirname,'..','..','..',p),'utf8');
  const html=R('apoio/modus-operandi/modus-operandi.html');
  const m=html.match(/<script type="application\/json" id="dir-manual">([\s\S]*?)<\/script>/);assert.ok(m);
  const man=JSON.parse(m[1]);
  assert.ok(man.indexOf('id="mn-pecas"')>=0&&man.indexOf('id="mn-pecas"')<man.indexOf('id="mn-estrutura"'),'painel antes do Acórdão');
  for(const c of ['estrutura','monocratica','despacho'])assert.match(man,new RegExp('class="pc-card" data-pccap="'+c+'"'));
  assert.doesNotMatch(man,/data-abab="padroes"/);
  assert.doesNotMatch(man,/acesso restrito/);
  const css=R('apoio/modus-operandi/fonte/editorial_d.css');
  assert.doesNotMatch(css,/#x-banco #e-layout\{[^}]*overflow:hidden/,'overflow:hidden prende a coluna de filtros (sticky)');
});

test('Diretrizes: sumário acompanha a rolagem com o tópico atual; Novidades com texto recolhido em 4 linhas',()=>{
  const fs=require('fs'),path=require('path'),R=p=>fs.readFileSync(path.join(__dirname,'..','..','..',p),'utf8');
  const ed=R('apoio/modus-operandi/fonte/editorial_d.js'),em=R('apoio/modus-operandi/fonte/ementario.js');
  assert.match(ed,/T\.style\.transform='translateY\(/);
  assert.match(ed,/a\.atual/);
  assert.match(em,/class="rap-x"/);
  assert.match(em,/-webkit-line-clamp:4/);
});

test('Diretrizes: regras de elaboração no alto da parte (sem seção 1.8 própria) e marcas por tipo de subtópico',()=>{
  const fs=require('fs'),path=require('path'),R=p=>fs.readFileSync(path.join(__dirname,'..','..','..',p),'utf8');
  const man=JSON.parse(R('apoio/modus-operandi/modus-operandi.html').match(/<script type="application\/json" id="dir-manual">([\s\S]*?)<\/script>/)[1]);
  assert.doesNotMatch(man,/<div class="mn-sec" id="mn-estrutura-regras">/);
  assert.match(man,/<span id="mn-estrutura-regras"><\/span>/);
  for(const k of ['relatorio','voto','ementa','acordao'])assert.match(man,new RegExp('<span id="mn-orientacoes-'+k+'"></span>'));
  const v=man.indexOf('id="mn-estrutura-1"');assert.ok(man.indexOf('class="mn-ep"',v)-v<300,'regras logo abaixo do título do Voto');
  assert.match(man,/data-tp="questoes"/);assert.match(man,/id="tp-css"/);
});

test('Diretrizes: Conferência da minuta fecha a Parte I (capítulo 4) e o sumário sem legenda',()=>{
  const fs=require('fs'),path=require('path'),R=p=>fs.readFileSync(path.join(__dirname,'..','..','..',p),'utf8');
  const man=JSON.parse(R('apoio/modus-operandi/modus-operandi.html').match(/<script type="application\/json" id="dir-manual">([\s\S]*?)<\/script>/)[1]);
  const d=man.indexOf('id="mn-despacho"'),c=man.indexOf('id="mn-conferencia"'),f=man.indexOf('id="mn-frase"');
  assert.ok(d<c&&c<f,'conferência entre Despacho e Redação');
  assert.match(man,/<h2><span>4<\/span>Conferência da minuta/);
  assert.match(man,/<h2><span>8<\/span>Matérias/);
  assert.doesNotMatch(man,/class="mn-legtp"/);
});
