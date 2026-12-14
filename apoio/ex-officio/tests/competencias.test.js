'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Competências da equipe: página válida e publicada na Coordenação do Caput',()=>{
  const pag=read('caput/triagem/index.html');
  assert.ok(pag.includes('<script id="dados" type="application/json">{}</script></div></template>'),'cópia do repositório sem dados embutidos');
  [...pag.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m,i)=>new vm.Script(m[1],{filename:'caput-'+i+'.js'}));
  const wf=read('.github/workflows/vercel-caput.yml');
  assert.ok(wf.includes('cp caput/competencias/index.html site/public/caput/competencias/index.html'));
  const caput=read('caput/triagem/index.html');
  assert.ok(caput.includes('W.CMTCaput = Object.assign'),'Caput expõe o motor à página');
  assert.ok(caput.includes("compEquipe(ABA === 'coordenacao')"),'competências só na Coordenação');
});
test('Motor: competências, regras de designação e histórico completo',()=>{
  const m=read('caput/motor/assets/js/21-sessoes-equipe.js');
  for(const x of ['equipeCompetencias:','desigRegra:','equipeMatriz:','matrizCarregar','apoio/equipe-matriz.json'])assert.ok(m.includes(x),x);
  const mat=JSON.parse(read('apoio/equipe-matriz.json'));
  assert.equal(mat.versao,2);
  assert.ok(Array.isArray(mat.minutas)&&mat.minutas.length);
  const chaves=new Set();
  for(const r of mat.minutas){
    assert.equal(r.length,13);
    assert.ok(r[0]||r[5]);
    if(r[0])assert.match(r[8],/^\d{4}-\d{2}-\d{2}$/);
    if(r[5])assert.match(r[11],/^\d{4}-\d{2}-\d{2}$/);
    const k=[r[9],r[7],r[1]].join('|');
    assert.ok(!chaves.has(k),'registro repetido na mesma sessão e modalidade');
    chaves.add(k);
  }
});
test('Coordenação cruza entregas por papel, sessão e modalidade',()=>{
  const motor=read('caput/motor/assets/js/21-sessoes-equipe.js');
  const trecho=motor.slice(motor.indexOf('function consolidarEntregas('),motor.indexOf('function matrizCarregar()'));
  const cnj='12345678901234567890', i={cnj,servidor:'A',corretor:'B',dataMinuta:'2026-12-01',dataCorrecao:'2026-12-03'};
  const S={sessoes:[{data:'2026-12-07',itens:[i,i]},{data:'2026-12-15',itens:[{...i,dataMinuta:'',dataCorrecao:''}]}]};
  const juntar=vm.runInNewContext(trecho+';consolidarEntregas',{S,hoje:()=>'2026-12-14',dig:x=>x,N:x=>String(x||'').toLowerCase(),acervo:()=>({by:new Map()}),membro:()=>true,nomeCad:n=>n||''});
  const tipos=JSON.parse(read('apoio/equipe-matriz.json')).tipos;
  const linha=['A',tipos[0],'','','Tema','B',0,'2026-12-15','2026-08-27',cnj,1,'','sessão'];
  const mat=juntar({tipos,minutas:[linha]},[{...i,dataCorrecao:'2029-10-01'}]);
  assert.equal(mat.minutas.length,2);
  assert.equal(mat.servidores.find(x=>x.servidor==='A').total,2);
  assert.equal(mat.servidores.find(x=>x.servidor==='B').correcoes,1);
  assert.equal(mat.minutas.find(r=>r[7])[11],'2026-12-03');
  assert.equal(mat.minutas.filter(r=>r[1]==='Decisão monocrática').length,1);
  assert.ok(!mat.minutas.some(r=>r[7]==='2026-12-15'));
});
