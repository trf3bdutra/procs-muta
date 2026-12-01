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
test('certidão com ressalva de matéria (exceto criminal) se aplica, mas avisa',()=>{
  const F=motor(),c=F.prazo({publicacao:'2026-03-13',prazo:5,grau:'1G'});
  assert.ok(c.pulados.some(x=>x[0]==='2026-03-16'));assert.ok(c.avisos.some(a=>/ressalva: exceto competência exclusiva criminal/.test(a)));
});
test('tipo de julgamento com mais de um recurso não escolhe um grau sozinho',()=>{
  const F=motor();assert.equal(F.grauDe('Apelação / Embargos de declaração'),'');assert.equal(F.grauDe('Apelação / Remessa necessária'),'1G');assert.equal(F.grauDe('Agravo de instrumento'),'2G');
});
