'use strict';
/* Tempestividade com as indisponibilidades do PJe no TRF3 (padrao/indisponibilidades-trf3.js + padrao/calendario-forense.js). */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function motor(){const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('padrao/indisponibilidades-trf3.js'),ctx);vm.runInContext(read('padrao/calendario-forense.js'),ctx);return ctx.window.CMTForense;}
test('5001023: DJEN em 10/11/2025, certidão de 19/11 e feriado de 20/11; limite 04/12 e aviso da hora do protocolo',()=>{
  const F=motor(),c=F.prazo({disponibilizacao:'10/11/2025',protocolo:'05/12/2025',prazo:15,grau:'Apelação'});
  assert.equal(c.publicacao,'2025-11-11');assert.equal(c.limite,'2025-12-04');assert.equal(c.ok,false);assert.equal(c.grau,'1G');
  assert.equal(JSON.stringify(c.pulados.map(x=>x[0])),JSON.stringify(['2025-11-19','2025-11-20']));assert.equal(c.prorrogacoes.length,0);
  assert.match(c.avisos[0],/hora exata do protocolo/);
});
test('queda longa no último dia prorroga para o dia útil seguinte, pelo grau do protocolo',()=>{
  const F=motor();
  const a=F.prazo({publicacao:'2026-01-20',protocolo:'2026-01-26',prazo:3,grau:'1G'});
  assert.equal(a.limiteSemProrrogacao,'2026-01-23');assert.equal(a.limite,'2026-01-26');assert.equal(a.ok,true);
  const b=F.prazo({publicacao:'2026-01-20',prazo:3,grau:'Agravo de instrumento'});
  assert.equal(b.grau,'2G');assert.equal(b.limite,'2026-02-03','2º grau: portarias de 26/01 e 27/01 a 01/02 e certidão de 02/02');
});
test('queda curta no último dia não prorroga, mas avisa',()=>{
  const F=motor(),c=F.prazo({publicacao:'2025-11-12',prazo:15,grau:'1G'});
  assert.equal(c.limite,'2025-12-05');assert.equal(c.prorrogacoes.length,0);assert.ok(c.avisos.some(a=>/abaixo do limite de 60 minutos/.test(a)));
});
test('portal: ciência tácita em 10 dias corridos; sem base de indisponibilidades o motor segue funcionando',()=>{
  const F=motor(),c=F.prazo({expedicao:'2026-11-05',prazo:5});assert.equal(c.publicacao,'2026-11-16');
  const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('padrao/calendario-forense.js'),ctx);
  assert.equal(ctx.window.CMTForense.prazo({publicacao:'2025-11-11',prazo:15}).limite,'2025-12-03');
});
test('a base e o motor chegam à HERO, ao Ex Officio e ao Caput',()=>{
  assert.equal(read('extensao/padrao-indisponibilidades-trf3.js'),read('padrao/indisponibilidades-trf3.js'));
  assert.equal(read('extensao/padrao-calendario-forense.js'),read('padrao/calendario-forense.js'));
  const h=read('extensao/painel.html');assert.ok(h.indexOf('padrao-indisponibilidades-trf3.js')>0&&h.indexOf('padrao-indisponibilidades-trf3.js')<h.indexOf('padrao-calendario-forense.js'));
  for(const f of ['apoio/ex-officio/index.html','caput/assets/js/cmt-ficha.js','caput/motor/assets/js/24-prazos.js'])assert.match(read(f),/window\.CMTIndispTRF3 = /,f);
  assert.match(read('extensao/roteiro.js'),/calcTempestHtml/);assert.match(read('padrao/ficha-dialogo.js'),/Fr\.quadro/);
});
test('portal: ciência efetiva em dia não útil vale no dia útil seguinte (Lei 11.419, art. 5º, § 2º)',()=>{
  const F=motor(),c=F.prazo({expedicao:'2026-11-11',ciencia:'2026-11-14',prazo:5});assert.equal(c.publicacao,'2026-11-16');assert.equal(c.limite,'2026-11-24');
});
test('DJEN entre 7 e 20/01: há expediente, a publicação é no dia seguinte e só a contagem espera o fim da suspensão (CPC, art. 220)',()=>{
  const F=motor(),a=F.prazo({disponibilizacao:'2026-01-08',prazo:5,grau:'1G'}),b=F.prazo({publicacao:'2026-01-09',prazo:5,grau:'1G'});
  assert.equal(a.publicacao,'2026-01-09');assert.equal(a.limite,b.limite);
  assert.equal(F.prazo({disponibilizacao:'2025-12-19',prazo:5,grau:'1G'}).publicacao,'2026-01-07');
});
test('certidão com ressalva de matéria (exceto criminal) se aplica, mas avisa',()=>{
  const F=motor(),c=F.prazo({publicacao:'2026-03-13',prazo:5,grau:'1G'});
  assert.ok(c.pulados.some(x=>x[0]==='2026-03-16'));assert.ok(c.avisos.some(a=>/ressalva: exceto competência exclusiva criminal/.test(a)));
});
test('tipo de julgamento com mais de um recurso não escolhe um grau sozinho',()=>{
  const F=motor();assert.equal(F.grauDe('Apelação / Embargos de declaração'),'');assert.equal(F.grauDe('Apelação / Remessa necessária'),'1G');assert.equal(F.grauDe('Agravo de instrumento'),'2G');
});
test('Informação automática de dados de tramitação: meio, ciência e limite do PJe sugeridos; hora do protocolo confirma',()=>{
  const ctx={window:{}};vm.createContext(ctx);for(const f of ['padrao/indisponibilidades-trf3.js','padrao/calendario-forense.js','padrao/inteiro-teor.js'])vm.runInContext(read(f),ctx);
  const T=ctx.window.CMTInteiroTeor,F=ctx.window.CMTForense;
  const txt='PODER JUDICIÁRIO INFORMAÇÃO AUTOMÁTICA DE DADOS DE TRAMITAÇÃO DO PROCESSO EXPEDIENTES GERADOS Identificador do expediente: 51253037 Tipo de documento utilizado: Sentença Destinatário: UNIAO FEDERAL - FAZENDA NACIONAL Representante: PRFN Expedição eletrônica (07/11/2025 18:08:18) FULANO registrou ciência em 2025-11-13 14:39:42.765 Prazo: 30 dias Data limite prevista para manifestação: 29/01/2026 23:59:59 Expediente fechado Identificador do expediente: 51253039 Tipo de documento utilizado: Sentença Destinatário: GALES PARK HOTEL LTDA Diário Eletrônico (07/11/2025 18:08:18) O sistema registrou ciência em 2025-11-11 00:00:00.0 Prazo: 15 dias Data limite prevista para manifestação: 04/12/2025 23:59:59 Expediente fechado';
  const docs=[{id:'352707381',text:txt,date:'2026-01-30'}];
  assert.equal(T.expedientesTramitacao({docs}).length,2);
  const e=T.expedienteDoRecurso({docs},{date:'2025-12-05'},'GALES PARK HOTEL LTDA');
  assert.equal(e.meio,'DJEN');assert.equal(e.ciencia,'2025-11-11');assert.equal(e.limite,'2025-12-04');
  const u=T.expedienteDoRecurso({docs},{date:'2026-01-20'},'UNIAO FEDERAL');assert.equal(u.meio,'Portal (expediente eletrônico)');assert.equal(u.envio,'2025-11-07');
  const v={'Tempest - Ciência':e.ciencia,'Tempest - Meio':e.meio,'Tempest - Limite PJe':e.limite,'Tempest - Protocolo':'2025-12-05','Tempest - Hora protocolo':'00:40','Tempest - Prazo legal':'15','Tipo de Julgamento':'Apelação'};
  const c=F.prazo(F.daFicha(k=>v[k]));
  assert.equal(c.limite,'2025-12-04');assert.equal(c.ok,false);assert.match(c.avisos[0],/às 00:40.*intempestividade confirmada/);assert.ok(c.avisos.some(a=>/Limite igual ao previsto pelo PJe/.test(a)));
});
test('ficha: campos do meio de intimação, ciência, hora do protocolo e limite do PJe',()=>{
  const f=JSON.parse(read('padrao/ficha.json')),k=f.abas.flatMap(a=>a.grupos.flatMap(g=>g.campos)).map(c=>c.chave);
  for(const x of ['Tempest - Meio','Tempest - Disponibilização','Tempest - Envio','Tempest - Ciência','Tempest - Hora protocolo','Tempest - Limite PJe'])assert.ok(k.includes(x),x);
});
