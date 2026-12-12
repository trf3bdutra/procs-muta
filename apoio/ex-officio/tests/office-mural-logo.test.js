'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const app=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
test('Ex Officio: o Mural volta como página inicial, aberto pela marca e não pela barra de abas',()=>{
 assert.ok(app.includes('<main id="v-inicio" class="home-v2">'));
 assert.ok(app.includes("if(v==='mural')v='inicio'") && !app.includes("if(v==='inicio'||v==='mural')v='pauta'"));
 assert.ok(app.includes('class="br nx-home" href="#inicio" data-home'));
 assert.ok(!/<nav class="tabs"[^]*?data-vw="inicio"[^]*?<\/nav>/.test(app.slice(app.indexOf('<nav class="tabs" id="nx-tabs"'),app.indexOf('</nav>',app.indexOf('<nav class="tabs" id="nx-tabs"'))+6)),'sem aba do Mural');
 for(const f of ['function painel(','function ausencias(','function historico(']) assert.ok(app.includes(f),f);
});
test('Pautas: cartão do processo numa faixa só quando o cartão é largo, linhas da esquerda alinhadas às da direita',()=>{
 assert.ok(app.includes('#v-pauta.ed .edr.mrw>.rw{flex-wrap:nowrap!important;align-items:flex-start!important}'));
 assert.ok(app.includes('#v-pauta.ed .edr.mrw .ga .id{display:grid!important;grid-template-rows:28px 28px;row-gap:6px'));
 assert.ok(app.includes('#v-pauta.ed .edr.mrw .gb>.sn{height:28px;align-items:center;margin-bottom:6px}'));
});
test('Prontuário: pendências legíveis por inteiro e sustentação/preferência recolhida quando não há pedido',()=>{
 assert.ok(app.includes('<textarea data-acp-d="'));
 assert.ok(app.includes('#prq .ac-pl textarea{grid-column:2;width:100%'));
 assert.ok(app.includes(`'<details class="ac-s ac-det" id="ac-so"'+(so?' open':'')`));
 assert.ok(app.includes("if(dt&&pedidos.length)dt.open=true;"));
 assert.ok(app.includes("if(x.tagName==='DETAILS')x.open=true;"));
});
test('Prontuário: títulos de seção leves e campos compactos',()=>{
 assert.ok(app.includes('#prq .prt-p>section:nth-of-type(n)>h3{display:flex;align-items:baseline'));
 assert.ok(app.includes('#prq .sgx button{flex:1 1 auto!important;padding:3px 8px!important'));
 assert.ok(app.includes('#prq .ac-s,#prq .ac .prt-nt{border:0!important;border-bottom:1px solid var(--el)!important'));
});
test('Prontuário: copiar processo e IDs, peças numa linha; cartões com contagem mesmo quando é 1',()=>{
 for(const x of ["class=\"cpy '+cls+'\"",'#prq .prt:not(.pmn) .prt-body .rec.rec-pc{grid-template-columns:minmax(0,1fr) 88px 82px 20px 20px','text-align:justify',"A.length||'')+","N||'');})()+",'.sn-b.on.nt i{background:']) assert.ok(app.includes(x),x);
});
test('Prontuário: precedentes relacionados vêm do Ementário, com link para o Compendium',()=>{
 for(const x of ["jurGz('/jurisprudencia/curados.json.gz')","jurGz('/jurisprudencia/indice.json.gz')",'function precRelacionados(it,C)',"'/compendio/#v=ement&proc='",'Buscar “']) assert.ok(app.includes(x),x);
 assert.ok(!app.includes("'<div class=\"lv-c\">'+T.map(function(x){return '<span>'+esc(x)+'</span>';}).join('')"),'sem as etiquetas soltas de antes');
 const em=fs.readFileSync(path.resolve(__dirname,'../../modus-operandi/fonte/ementario.js'),'utf8');
 assert.ok(em.includes("irEmentarioProc(p.proc.split(',').filter(Boolean)"));
});

test('prontuário: botões do topo numa linha de pills; painel esquerdo com buscador rápido no rodapé; sem contador solto', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ['<div class="prt-tb">', '<span class="prt-nv">', 'class="prt-x"', '#prq .prt-tb .prt-hb,#prq .prt-tb .prt-nv{display:inline-flex','#prq .prt-tb{flex:0 0 auto;margin-left:auto;display:grid', 'function ppSubAltura()', ".pp-sub{height:auto;max-height:calc(100vh - 84px - var(--qf-h", '.pp-sub>.pp-num-rail{order:1;flex:1 1 auto;min-height:0;overflow-y:auto']) assert.ok(app.includes(x), x);
  assert.ok(!app.includes("' intercorrência'+(ic===1?'':'s')+' · '+mt+' meta'"));
  /* 0.82: sem os itens em desuso na barra do cabeçalho (modo essencial, Compendium e LIA) */
  for (const x of ['<span class="tl">Compendium</span>', 'class="prt-lia"', 'class="prt-modo" data-prt-modo=']) assert.ok(!app.includes(x), x);
  /* 12/12/2026: sem o botão Ficha (abria o Prontuário Universal embutido) nos painéis da Pauta e das Monocráticas */
  for (const x of ['<span class="tl">Ficha</span>', '<span class="pm-tb"><button type="button" data-a="ficha"']) assert.ok(!app.includes(x), x);
});

test('prontuário: modo essencial aplicado sem redesenhar, com aviso; decisão na origem numa linha', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ['function prtModoAplica(el)', "if($('#prq .prt'))prtModoAplica();else prontLateral();", 'prt-essn', '<div class="row orig-ln">', "inp('orig.id','ID')+inp('orig.data','','date')+'</div>'", '#prq .row.orig-ln{display:grid!important']) assert.ok(app.includes(x), x);
});

test('prontuário: sem a prévia da minuta', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(!app.includes('abas[2].html+=previaMinuta('));
});

test('prontuário: tópico-síntese só é essencial nos casos previdenciários', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  const nq = x => String(x == null ? '' : x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const a = app.indexOf('function ehPrev(it)'), b = app.indexOf('function prtEssencial');
  const ehPrev = new Function('nq', app.slice(a, b) + ';return ehPrev;')(nq);
  assert.ok(ehPrev({ assunto: 'Aposentadoria Especial (Art. 57/8)', partes: 'FULANO x INSTITUTO NACIONAL DO SEGURO SOCIAL - INSS' }));
  assert.ok(!ehPrev({ assunto: 'Índice de 28,86% Lei 8.622/1993 e 8.627/1993', partes: 'FULANO x INSTITUTO NACIONAL DO SEGURO SOCIAL - INSS' }));
  assert.ok(ehPrev({ assunto: 'Aposentadoria por Tempo de Contribuição (Art. 55/6)', partes: 'X x INSS' }));
  assert.ok(!ehPrev({ assunto: 'Contribuição sobre a folha de salários', partes: 'EMPRESA x UNIAO FEDERAL - FAZENDA NACIONAL' }));
  assert.ok(!ehPrev({ assunto: 'Fornecimento de medicamentos', partes: 'FULANO x UNIAO FEDERAL' }));
  assert.ok(app.includes("if(!mono)prtEssencial(el,it);"));
});

test('prontuário: sem redesenho quando nada mudou; atualização silenciosa sem mudança não redesenha; posição por quadro', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ["if(el._sig===sig&&el.getAttribute('data-k')===S.prt&&el.querySelector('.prt')){prtPos();return;}", 'el._sig=sig;if(sc0)', '(silencioso&&!mud&&S.doc)', "f=requestAnimationFrame(function(){f=0;prtPos();})"]) assert.ok(app.includes(x), x);
});

test('pedido por e-mail: grava tipo e os dados do pedido na seção do prontuário', async () => {
  const path = require('path');
  const pauta = require.resolve(path.join(__dirname, '..', 'api', 'pauta.js'));
  let rec = null;
  require.cache[pauta] = { id: pauta, filename: pauta, loaded: true, exports: { gravarItem: async (d, b) => { rec = { d, b }; return { status: 200, body: {} }; } } };
  const P = require(path.join(__dirname, '..', 'api', '_pedidos.js'));
  await P.marcar('2026-11-30', { lista: 'itens' }, { cnj: '5000791-85.2025.4.03.6207', tipo: 'Virtual', advogado: 'Fulana de Tal', oab: 'MS 12345', parte: 'Autora', recebidoEm: '2026-11-20T15:00:00Z', id: 'so-abc' });
  delete require.cache[pauta];
  assert.equal(rec.b.campos.sopref, 'Virtual');
  assert.deepEqual(rec.b.campos.cartao.so, { advogado: 'Fulana de Tal', oab: 'MS 12345', parte: 'Autora', recebido: '2026-11-20', origem: 'e-mail', pedido: 'so-abc' });
  const app = require('fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ["fl('Advogado(a)','advogado','nome')", "fl('Pedido recebido em','recebido','','date')", "if(dialogo.id==='ac-so')"]) assert.ok(app.includes(x), x);
});

test('prontuário: pendência mostra o texto inteiro (altura acompanha o texto)', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(app.includes('#prq .ac-pl textarea{height:auto!important;min-height:0!important;max-height:none!important}'));
});

test('pauta: etiqueta Retidos (adiados ou retirados de pauta)', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(app.includes("['rt','Retidos','Adiados ou retirados de pauta (resultado da sessão ou intercorrência)',function(i){return !!retidoDe(i);}]"));
});

test('prontuário: Sinalizações (intercorrência com chamado ao TI e retido, pendência, aviso) e diligência automática do retido', () => {
  const path = require('path'), fs = require('fs');
  const app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ['function sinalizacoes(it,c,PL,auto)', 'function icAberta(it)', "['ti','Chamado ao TI','ad','Adiado','rt','Retirado de pauta','ic','Outra']", "sec('Intercorrências',nI)", "data-ac=\"retidoOk\"", "data-acv-ok=", "cart(it).avisos=AV", "ic=n(icAberta)", "(inssParte(it)?f('Tópico-síntese'", "(RN||/remessa/.test(nq(it.classe||''))?f('Remessa necessária'"]) assert.ok(app.includes(x), x);
  const pauta = fs.readFileSync(path.join(__dirname, '..', 'api', 'pauta.js'), 'utf8');
  assert.ok(pauta.includes("'intercorTipo', 'intercorChamado', 'retidoOk'"));
  const pend = fs.readFileSync(path.join(__dirname, '..', 'api', 'pendencias.js'), 'utf8');
  for (const x of ["origem: 'retido'", "'ret:' + s.date", "if (alvo.origem === 'retido')", "String(c.intercorTipo).toLowerCase()"]) assert.ok(pend.includes(x), x);
});

test('números da sessão: alertas em botões curtos que levam ao processo', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ['class="kd-it', 'data-ir-k="', "closest('[data-ir-k]')", 'mostrarItemNaPauta(it);});']) assert.ok(app.includes(x), x);
});

test('buscador rápido sem Enter, processo localizado marcado; Sinalizações em cartão', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ['setTimeout(function(){irPara(true);},380)', 'function achadoLimpa()', "el.classList.add('flash','achado')", 'achadoMarca();prontLateral();', '#v-pauta #lst .pc.achado::before{content:"localizado"', '#prq #ac-sn{background:#fbf6ec']) assert.ok(app.includes(x), x);
});

test('faixas de produção com o que falta clicável; Sinalizações por seções; intercorrência adiado/retirado', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ['data-et-seg="n', "S.fEt.charAt(0)==='n'&&ETF[S.fEt.slice(1)]&&it[ETF[S.fEt.slice(1)]]", 'class="tp-fal', "sec('Pendências',nP)", "sec('Avisos',nA)", "{ti:'Chamado ao TI',ad:'Adiado',rt:'Retirado de pauta'}[tg]", '@container edtabs (max-width:759px)']) assert.ok(app.includes(x), x);
});

test('Mural só com as entregas de quem está logado; painel do gabinete nativo na Chefia do Caput (sem iframe)', () => {
  const path = require('path'), fs = require('fs');
  const app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const x of ["var HC={escopo:PAINEL_GAB?'todos':'minhas',", 'id="hc-esc" aria-label="Escopo" hidden', "if(PAINEL_GAB){document.body.classList.add('painel-gab');", 'html body.painel-gab #app header.nx']) assert.ok(app.includes(x), x);
  const caput = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'caput', 'triagem', 'index.html'), 'utf8');
  for (const x of ["fetch('/api/painel?entregas=1'", 'function voPinta(', 'function voMontar(', "voMontar();"]) assert.ok(caput.includes(x), x);
  assert.ok(!caput.includes('src="/office/?painel=gabinete"') && !caput.includes('cgGabAltura'), 'sem o Ex Officio embutido');
});

test('Mural: calendário do gabinete aberto no lugar da agenda de entregas', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(!app.includes('▦ Agenda de entregas'));
  assert.ok(app.includes('id="hc-cal-full" aria-label="Calendário do gabinete"><div id="cc-cal"'));
  assert.ok(app.includes("if($('#hc-mini-cal'))hcMiniCalendario();calendario();"));
});

test('Mural do servidor: desenho do protótipo num shadow root, com o quadro antigo só no painel do gabinete', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const p = fs.readFileSync(path.join(__dirname, '..', 'api', 'painel.js'), 'utf8');
  assert.match(h, /<div id="mu-host"/);
  assert.match(h, /<script id="mu-lib">[\s\S]*attachShadow\(\{mode:'open'\}\)/);
  assert.match(h, /body:not\(\.painel-gab\) #v-inicio>\.hc-board\{display:none!important\}/);
  assert.match(h, /if\(!PAINEL_GAB\)try\{MU\.montar\(P\.dados,\{eu:U\.eu/);
  assert.match(h, /<slot name=\\"cal\\"><\\\/slot>/);
  const cal = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'caput', 'motor', 'assets', 'js', '11-calendario.js'), 'utf8');
  assert.match(cal, /return \(ex\.alertasExtra\|\|\[\]\)\.concat\(U,A\.slice\(0,4\)\)/);
  assert.match(h, /<script id="cc-cal-lib" src="\/monitor\/motor\/assets\/js\/11-calendario\.js(\?v=[^"]*)?"><\/script>/);
  assert.match(h, /semanaLateral:true,semanaRecolhida:true/);
  assert.match(h, /function calMeus\(D\)/);
  assert.match(p, /meta: \(it\.ctl \|\| \{\}\)\.meta/);
  assert.match(p, /pend: \(\(\(it\.ctl/);
});

test('Pautas: sessão e buscador em linha única; ações de Sinalizações e Notas no cabeçalho; Solicitações no fim; seções como cartões', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#v-pauta\.pt2 \.pp-sub \.pp-ses \.pp-ses-k\{display:none!important\}/);
  assert.match(h, /\.pt-ir\.quick-find>span:not\(\.qf-row\),#v-pauta\.pt2 \.pp-sub \.pt-ir\.quick-find \.qf-help/);
  assert.match(h, /<span class="ac-hb"><select id="sg-tp"/);
  assert.match(h, /class="b pri nt-add" data-nota-add/);
  assert.ok(h.indexOf('notasBloco(it)+\n') < h.indexOf("'<details class=\"ac-s ac-det\" id=\"ac-so\"'"), 'Solicitações depois das Notas');
  assert.match(h, /#prq \.prt-p>section\{background:#fff/);
});

test('Mural: sem a lista de avisos na coluna (destaque no topo), ausências como vista do painel do calendário, sem a faixa de sessões em andamento', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#mu-host \.cc-dir\{display:none!important\}/);
  assert.doesNotMatch(h, /av\.setAttribute\('slot','avisos'\)/);
  assert.match(h, /body:not\(\.painel-gab\) #v-inicio>:not\(#mu-host\)\{display:none!important\}/);
  /* desde 946706b/3f43a28: ausências e histórico ficam em slots próprios do Mural, sob as designações */
  assert.match(h, /if\(au\)\{au\.setAttribute\('slot','aus'\);host\.appendChild\(au\);\}/);
  assert.match(h, /<slot name=\\"avisos\\"><\\\/slot>/);
});

test('Monocráticas: fila de urgências aberta na coluna da esquerda, em cartões compactos', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /function urgColuna\(\)/);
  assert.match(h, /if\(\$\('#v-pauta'\)\._ed\)\{painelUrgEd\(el\);urgColuna\(\);return;\}/);
  assert.match(h, /#urg\.urg-col \.pc\.ux\.aberto \.ux-b\{display:grid!important/);
  assert.match(h, /#urg\.urg-col:not\(\.nova\) \.urg-n\{display:none!important\}/);
});

test('Fila de urgências sem os botões "Comunicar o desembargador" (aviso automático na chegada e na assinatura)', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(!h.includes('<button data-uq-com="') && !h.includes('data-uq-com-todas aria-label'));
});

test('Monocráticas: "Copiar mensagem" só para o Bruno, no cartão da decisão que aguarda assinatura', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /oM===3&&nq\(U\.eu\|\|''\)==='bruno'\?'<button type="button" class="b ms-cp" data-ms-copia=/);
  assert.match(h, /var tit=!urg\?'MONOCRÁTICAS · PARA ASSINATURA'/);
});

test('Monocráticas · revisão: prontuário sem abas inertes, Notas alinhadas, diálogo sem campo vazando, título do filtro Urgências', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#v-pauta\.ed #prq \.prt\.pmn \.prt-tabs\{display:none!important\}/);
  assert.match(h, /#prq \.prt\.pmn #prt-nt\{margin:0 14px 12px!important\}/);
  assert.match(h, /\.sn-dlg \.dv-r>label\{flex:1 1 0;min-width:0\}/);
  assert.match(h, /\$\('#f-pri'\)\.title=MO\?'Só as decisões com pedido urgente'/);
});

test('Mural: passos do ponto de vista de quem está logado, sinalizações por processo, ações rápidas e coluna da direita na altura do calendário', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /aguarda:\{t:'Aguardando outros'/);
  assert.match(h, /k:'corrigir',t:'A corrigir'/);
  assert.match(h, /data-ab="pront" data-ses="'\+esc\(e\.ses\)\+'" data-cnj="'\+esc\(e\.cnj\)\+'">Prontuário</);
  assert.match(h, /\.calrow #lista\{flex:1;min-height:0;overflow:auto/);
  assert.match(h, /<div class=\\"calrow\\"><div class=\\"esq\\"><slot name=\\"cal\\"><\\\/slot><nav class=\\"kpis\\" id=\\"kpis\\"[^>]*><\\\/nav><div class=\\"board\\">/);
  assert.match(h, /#mu-host>\.av-box #avisos>\.nt:nth-child\(n\+3\)\{display:none!important\}/);
  assert.match(h, /class=\\"sessions lsess\\" id=\\"sesl\\"/);
  assert.match(h, /if\(\/minuta\/\.test\(x\.papel\|\|'minuta'\)&&!x\.dataMinuta/);
});

test('Mural: Hoje/Semana como lateral do calendário e aviso em destaque no alto dos Avisos', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#mu-host \.cg-cal \.cc-esq\{border:0!important;border-right:1px solid var\(--l\)!important/);
  assert.match(h, /<div id="av-dest" class="av-dest" hidden aria-live="polite"><\/div><div id="avisos"><\/div>/);
  assert.match(h, /\(dd&&dx\?av\.slice\(1\):av\)\.concat\(ou\)/);
});

test('Mural: calendário sem os botões Dia/Semana/Mês, sempre no mês', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#mu-host \.cg-cal \.cc-ps\{display:none!important\}/);
  assert.match(h, /if\(!PAINEL_GAB\)try\{localStorage\.setItem\('cc_passo',JSON\.stringify\('mes'\)\);/);
});

test('Mural: registros da Assessoria fora do calendário de quem não é da assessoria; meta do dia no canhoto; Meu histórico', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const cal = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'caput', 'motor', 'assets', 'js', '11-calendario.js'), 'utf8');
  const lib = fs.readFileSync(path.join(__dirname, '..', 'api', '_lib.js'), 'utf8');
  const pn = fs.readFileSync(path.join(__dirname, '..', 'api', 'painel.js'), 'utf8');
  assert.match(lib, /assessoria: !!\(reg && reg\.papel === 'assessoria'\)/);
  assert.match(h, /ocultarQuem:!PAINEL_GAB&&!U\.assessoria&&!U\.gestor\?\/\^assessoria\$\/i:null/);
  assert.match(cal, /const oculto=q=>!!\(ex\.ocultarQuem&&ex\.ocultarQuem\.test\(q\|\|''\)\);/);
  assert.match(cal, /\$\{dia===hoje&&ex\.hojeHtml\?ex\.hojeHtml:''\}/);
  assert.match(pn, /minutasDia \|\| 3/);
  assert.match(h, /function calHoje\(D\)/);
  assert.match(h, /<b>Meu histórico<\/b>/);
  assert.ok(!/>Minha produtividade</.test(h));
});

test('Mural: histórico sob a lista (coluna da esquerda) e Minhas ausências logo abaixo dos avisos', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /hi\.open=true;hi\.setAttribute\('slot','hist'\);host\.appendChild\(hi\)/);
  assert.match(h, /<slot name=\\"avisos\\"><\\\/slot><slot name=\\"aus\\"><\\\/slot>/);
  assert.match(h, /<slot name=\\"hist\\"><\\\/slot>/);
});

test('Login diário: a sessão vence à meia-noite (UTC-4) do dia em que foi aberta', () => {
  process.env.CMT_SESSION_SECRET = process.env.CMT_SESSION_SECRET || '0123456789abcdef0123456789abcdef';
  const L = require('../api/_lib.js'), real = Date.now;
  try {
    let ck = ''; const res = { setHeader: (k, v) => { ck = v; } };
    Date.now = () => Date.parse('2026-11-22T03:30:00Z'); L.emitir(res, 'Bruno');
    const req = { headers: { cookie: ck.split(';')[0] } };
    assert.match(ck, /Max-Age=1800/);
    assert.equal(L.quem(req), 'Bruno');
    Date.now = () => Date.parse('2026-11-22T04:00:30Z');
    assert.equal(L.quem(req), null);
  } finally { Date.now = real; }
});

test('Mural: Hoje/Semana integrado à lateral do calendário (abas em linha, seções sem caixa)', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#mu-host \.cg-cal \.cc-lado button\.on\{color:var\(--v\)!important;border-bottom-color:var\(--v\)!important\}/);
  assert.match(h, /#mu-host \.cg-cal \.cc-esq \.cc-meta,#mu-host \.cg-cal \.cc-esq \.cc-td\{/);
});

test('Mural: cabeçalho do calendário no padrão da Pauta, com a cor da borda no contorno', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#mu-host \.cg-cal \.cc-h\{background:#fbfaf5!important;border-bottom:1px solid var\(--l\)!important/);
  assert.match(h, /#mu-host>#hc-cal-full\{padding:0!important;overflow:hidden;border-color:var\(--l\)!important\}/);
});

test('Mural: Histórico no próprio slot (não mais vista do calendário); dia do canhoto no cabeçalho', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.doesNotMatch(h, /data-vista="hist">Histórico</);
  assert.match(h, /<slot name=\\"hist\\"><\\\/slot>/);
  assert.match(h, /#hc-cal-full\.ver-hist #cc-cal \.cc-body\{display:none!important\}/);
  assert.match(h, /#hc-cal-full:not\(\.ver-hist\) #prod\{display:none!important\}/);
  assert.match(h, /new MutationObserver\(function\(\)\{sinc\(\);cantoJa\(\);\}\)\.observe\(cal,\{childList:true,subtree:true\}\)/);
});

test('Agenda: todos cadastram; quem não é gestor grava só os próprios itens, privados (visíveis para ele e para a chefia)', async () => {
  process.env.CMT_SESSION_SECRET = process.env.CMT_SESSION_SECRET || '0123456789abcdef0123456789abcdef';
  const L = require('../api/_lib.js'), o = { lerJson: L.lerJson, gravarJson: L.gravarJson, exigir: L.exigir, gestor: L.gestor };
  let store = { itens: [{ id: 'a', criador: 'Bruno' }, { id: 'b', criador: 'Victor', privado: true }, { id: 'c', criador: 'Estela', privado: true }], feitos: { x: 1 } }, USER = 'Victor';
  L.lerJson = async p => p.includes('agenda') ? { dados: JSON.parse(JSON.stringify(store)), sha: 's' } : { dados: { registros: [] } };
  L.gravarJson = async (p, doc) => { store = doc; }; L.exigir = () => USER; L.gestor = u => u === 'Bruno';
  try {
    const h = require('../api/sessoes.js');
    const call = (method, body) => new Promise(ok => h({ method, query: { agenda: 1 }, body, headers: {} }, { status(n) { this.n = n; return this; }, json(d) { ok([this.n, d]); }, setHeader() {} }));
    let [, d] = await call('GET'); assert.deepEqual(d.itens.map(i => i.id), ['a', 'b']);
    await call('POST', { itens: [{ id: 'b', titulo: 'x', criador: 'Victor' }, { id: 'n1', titulo: 'nova' }], feitos: {} });
    assert.deepEqual(store.itens.map(i => i.id).sort(), ['a', 'b', 'c', 'n1']);
    assert.ok(store.itens.find(i => i.id === 'n1').privado && store.itens.find(i => i.id === 'n1').quem === 'Victor');
    assert.deepEqual(store.feitos, { x: 1 });
    USER = 'Estela'; [, d] = await call('GET'); assert.deepEqual(d.itens.map(i => i.id).sort(), ['a', 'c']);
    USER = 'Bruno'; [, d] = await call('GET'); assert.equal(d.itens.length, 4);
  } finally { Object.assign(L, o); }
  const h = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /usuario:U\.eu\|\|'',gestor:!!U\.gestor,/);
  assert.match(h, /#mu-host \.cg-cal \.cc-esq \.cc-al::before\{content:"Alertas e meta do dia"/);
});

test('Mural: sem a opção de recolher o calendário', () => {
  const h = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#mu-host \.cg-cal \.cc-h \[data-a="min"\]\{display:none!important\}/);
  assert.match(h, /localStorage\.setItem\('cc_min','false'\)/);
});

test('Mural: rodapé "Feito" na lateral do calendário, recolhido por padrão, com afazeres marcados e registros do dia', () => {
  const fs = require('fs'), path = require('path');
  const lib = fs.readFileSync(path.join(__dirname, '../../../caput/motor/assets/js/11-calendario.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.match(lib, /class="cc-fe2\$\{st\.fe\?' on':''\}"><button type="button" class="cc-td-t cc-fe-t" data-a="feito"/);
  assert.match(lib, /k==='feito'\)\{st\.fe=!st\.fe;\}/);
  assert.match(lib, /afazeres\(dia\)\.filter\(x=>fz\[x\.id\]\)/);
  assert.match(html, /function calFeito\(D\)/);
  assert.match(html, /feitoHtml:ME\.feito\?ME\.feito\.html:null/);
  assert.doesNotMatch(html.slice(html.indexOf('function calHoje'), html.indexOf('function calFeito')), /cc-feito/);
  assert.doesNotMatch(lib.slice(lib.indexOf('cc-fe2')-200, lib.indexOf('cc-fe2')+600), /<details/);
});

test('Calendário: voltar para hoje, feriado neutro e cabeçalho no padrão da Pauta', () => {
  const fs = require('fs'), path = require('path');
  const lib = fs.readFileSync(path.join(__dirname, '../../../caput/motor/assets/js/11-calendario.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.match(lib, /class="cc-volta" data-a="hoje"/);
  assert.match(lib, /if\(k==='lado-hoje'\)st\.dia=null;/);
  assert.match(lib, /ex\.titulo\?ex\.titulo\(tit\)/);
  assert.match(html, /Calendário <em>do gabinete\.<\/em>/);
  assert.doesNotMatch(html, /\.cg-cal \.cc-fe\{background:#f6ece0/);
  assert.match(html, /\.lado #sgl,\.lado #ofl\{max-height:360px;overflow-y:auto/);
});

test('Mural: sem o aviso de marcos inválidos; contagem de processos na primeira faixa', () => {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.doesNotMatch(html, /marcos inválidos no calendário/);
  assert.match(html, /var tt=pri\?'<small class="tot">'\+tot\+'<\/small>':''/);
  assert.match(html, /\$\('#info'\)\.hidden=!fl\.length/);
});

test('Mural v2: saudação com atalhos, Foco de hoje, sessões com trilha, cards de etapa após o calendário e painel do processo', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const lib = fs.readFileSync(path.join(__dirname, '../../../caput/motor/assets/js/11-calendario.js'), 'utf8');
  assert.match(h, /id=\\"hchips\\"/);
  assert.match(h, /function foco\(\)\{/);
  assert.match(h, /class=\\"focus\\" id=\\"focus\\"/);
  assert.match(h, /\{k:'atr',t:'Vencidos'/);
  assert.match(h, /data-o=\\"prazo\\"/);
  assert.doesNotMatch(h, /function gaveta\(k\)\{/);
  assert.match(h, /function abre\(k\)\{[^\n]*CX\.abrir\(e\.ses,e\.cnj,true\)/);
  assert.match(h, /data-min="'\+esc\(e\.k\)\+'" title="Marca a minuta como feita hoje">Marcar minutado<\/button>/);
  assert.match(h, /CX\.etapa\(e\.ses,e\.cnj,'dataMinuta'\)/);
  assert.match(h, /function muEtapa\(ses,cnj,campo\)\{if\(\['dataMinuta','dataCorrecao'\]\.indexOf\(campo\)<0\)/);
  assert.match(h, /meta:muMeta,etapa:muEtapa/);
  assert.match(h, /chips:!PAINEL_GAB/);
  assert.match(lib, /if\(ex\.chips\) vis\.forEach/);
  assert.match(lib, /class="cc-leg"/);
  assert.match(h, /id=\\"pspark\\"|id="pspark"/);
});

test('Ausências: datas pessoais (aniversário, posse, chegada) gravadas por usuário; vista Ausências e cartão no canto do calendário', async () => {
  process.env.CMT_SESSION_SECRET = process.env.CMT_SESSION_SECRET || '0123456789abcdef0123456789abcdef';
  const L = require('../api/_lib.js'), o = { lerJson: L.lerJson, gravarJson: L.gravarJson, exigir: L.exigir };
  let store = { registros: [{ id: 'a1', nome: 'Victor', de: '2026-12-01', ate: '2026-12-03', estado: 'pendente', criadoEm: '1' }], perfis: { Estela: { aniversario: '1990-05-02' } } }, USER = 'Victor';
  L.lerJson = async () => ({ dados: JSON.parse(JSON.stringify(store)), sha: 's' }); L.gravarJson = async (p, doc) => { store = doc; }; L.exigir = () => USER;
  try {
    const h = require('../api/ausencias.js');
    const call = (method, body) => new Promise(ok => h({ method, query: {}, body, headers: {} }, { status(n) { this.n = n; return this; }, json(d) { ok([this.n, d]); }, setHeader() {} }));
    let [n, d] = await call('POST', { perfil: { aniversario: '1988-11-30', posse: '2015-03-10', chegada: '2019-08-01' } }); assert.equal(n, 200);
    assert.deepEqual(Object.keys(store.perfis).sort(), ['Estela', 'Victor']);
    [, d] = await call('GET'); assert.equal(d.perfil.posse, '2015-03-10'); assert.equal(d.registros.length, 1);
    [n] = await call('POST', { perfil: { aniversario: '30/11/1988' } }); assert.equal(n, 400);
    await call('POST', { perfil: { chegada: '' } }); assert.ok(!('chegada' in store.perfis.Victor));
    USER = 'Estela'; [, d] = await call('GET'); assert.equal(d.perfil.aniversario, '1990-05-02'); assert.ok(!d.perfil.posse);
  } finally { Object.assign(L, o); }
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const lib = fs.readFileSync(path.join(__dirname, '../../../caput/motor/assets/js/11-calendario.js'), 'utf8');
  assert.match(h, /id="pf-aniv"[^]*id="pf-posse"[^]*id="pf-cheg"/);
  assert.match(h, /<slot name=\\"aus\\">/);
  assert.match(h, /function ausCanto/);
  assert.match(lib, /class="cc-c cc-canto fim"/);
  assert.match(h, /function destGira\(L\)\{/);
  assert.match(h, /<slot name=\\"dest\\">/);
});

test('Prontuário: etapas dentro do cartão do processo (Monocráticas e Pauta, com o mesmo visual); Resultado numa linha; o Mural dispensa o painel Alertas do dia', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  /* 30/11/2026: pedido urgente e título do caso saíram do cabeçalho para o corpo, que rola; o cartão do caso não tem rolagem própria */
  assert.match(h, /<section class="pm-s pm-urgb'\+\(uon\?' on':''\)\+'"'\+\(uon\?'':' hidden'\)\+'>/);
  assert.match(h, /\.prt\.pmn\.pmn2 \.prt-body\.pm-bd\.pm-bd\{flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important/);
  assert.match(h, /\.prt\.pmn2 \.pm-caso\.pm-caso\{max-height:none!important;overflow:visible!important\}/);
  assert.match(h, /function prtMini\(\)\{/);
  /* o cartão do caso da Pauta é um .pc com data-k: as etapas e a designação acham o processo */
  assert.match(h, /cx\.className='pm-caso pc prt-pc';cx\.setAttribute\('data-k',S\.prt\);/);
  /* a etapa Assinada marca e desfaz a assinatura */
  assert.match(h, /if\(i===3\)ac='data-a="'\+\(ass\?'desassinar':'assinar'\)/);
  assert.match(h, /if\(a==='desassinar'\)\{/);
  assert.match(h, /pill\('corretor','Revisão'\)\+'<\/div>'\+pm2Rod\(it\)\+'<\/div><\/div>'\+/);
  assert.match(h, /if\(!mono&&vp\._ed\)prtPauta2\(el,it,o3,ix,V\);/);
  assert.match(h, /function prtPauta2\(el,it,o3,ix,V\)\{/);
  assert.match(h, /html body #prq \.pmn2 \.pm-caso\{flex:none;max-height:58vh;overflow-y:auto/);
  assert.match(h, /html body #prq \.pmn2 \.pm-res\{flex-wrap:nowrap!important/);
  assert.doesNotMatch(h, /<slot name=\\"alm\\"|<h2 class="fx-strip-title">Alertas do dia/);
  assert.match(h, /#mu-host #hc-cal-full \.cc-esq \.cc-al,#mu-host #hc-cal-full \.cc-esq \.cc-al\+\.cc-meta\{display:none!important\}/);
});

test('Mural: aviso em destaque na linha do Foco de hoje; fonte das sessões e sinalizações', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /<div class=\\"toprow\\"><div class=\\"focus\\" id=\\"focus\\"[^>]*><\\\/div><slot name=\\"dest\\"><\\\/slot><\\\/div>/);
  assert.match(h, /<div class=\\"sessions lsess\\" id=\\"sesl\\"[^>]*><\\\/div><section class=\\"panel\\"><h2>Sinalizações em aberto/);
});

test('Mural: coluna da direita até a borda de baixo da lista, sem rolagem própria; só as sinalizações rolam', () => {
  const fs = require('fs'), path = require('path');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /\.lado\{position:static!important;max-height:none!important;overflow:visible!important/);
  assert.match(h, /\.lado #sgl\{flex:1 1 auto;min-height:0;max-height:none!important;overflow-y:auto\}/);
  assert.match(h, /overflow:visible!important;display:flex;flex-direction:column;align-self:stretch!important\}/);
  assert.match(h, /#mu-host>#mu-alm>\.cc-esq\{display:block!important;position:static!important;top:auto!important;margin:0!important/);
});
