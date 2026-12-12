'use strict';
/* 0.81 · Triagem no Ex Officio (Cognitio aposentado como app à parte), marcas "tria" e "edita" da Coordenação,
   prazo de 30 dias da monocrática em qualquer porta e aviso de conflito seleção prévia × monocrática */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const raiz = path.resolve(__dirname, '../../..'), ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

test('Ex Officio: página Triagem só para "tria" (e gestor), com o Cognitio por dentro', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /data-vw="triagem" id="nx-tri" hidden/);
  assert.match(h, /nxT\.hidden=!\(U\.tria\|\|U\.gestor\)/);
  assert.match(h, /\/cognitio\/\?embed=1#/);
  assert.match(h, /if\(v==='triagem'&&!\(U\.tria\|\|U\.gestor\)\)/);
  assert.match(h, /\/\^#triagem\/\.test\(location\.hash\)/);
});

test('Cognitio: aberto direto vai ao Ex Officio; dentro dele sem cabeçalho; sem "tria" não entra; consulta segue', () => {
  const c = ler('cognitio/index.html');
  assert.match(c, /location\.replace\('\/#triagem'/);
  assert.match(c, /!q\.has\('consulta'\)/);
  assert.match(c, /html\.cog-embed #marca/);
  assert.match(c, /!COG_SESSAO\.gestor&&!COG_SESSAO\.tria&&!chaveCons/);
  assert.match(c, /também na seleção prévia/);
});

test('Coordenação › Equipe: marcas tria e edita; acesso e login', () => {
  assert.match(ler('caput/assets/js/regras-gerais.js'), /\['tria', 'tria', m\.tria === true/);
  assert.match(ler('caput/assets/js/regras-gerais.js'), /\['edita', 'edita', m\.edita === true/);
  const lib = ler('apoio/ex-officio/api/_lib.js');
  assert.match(lib, /editor = desembargador \|\| tem\(P\.editor\) \|\| !!\(reg && reg\.edita === true\)/);
  assert.match(lib, /tria: !!\(reg && reg\.tria === true\)/);
  assert.equal((ler('apoio/ex-officio/api/login.js').match(/tria: L\.gestor\((u|nome)\) \|\| !!a?c?\.tria/g) || []).length, 2);
});

test('ficha: monocrática ganha o prazo de 30 dias em qualquer porta', () => {
  const F = require(path.join(raiz, 'apoio/ex-officio/api/_ficha'));
  const r = { processo: '5000001-11.2024.4.03.6000', triagem: {}, producao: { Destino: 'Monocrática' }, controles: {} }, out = ['producao.Destino'];
  F.regras(r, out, 'X');
  const reg = r.controles['Monocrática - Registrada em'], pz = r.controles['Monocrática - Prazo'];
  assert.match(reg, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((new Date(pz) - new Date(reg)) / 864e5, 30);
});

test('0.81 · Monocráticas como subaba do Monitoramento, com balão; uma subaba por pauta ativa; Triagem sem o login do Cognitio', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('cognitio/index.html');
  assert.doesNotMatch(h, /<a href="#mono" data-vw="mono">/);
  assert.match(h, /id="c-mono"/); assert.match(h, /function monoBalao\(/);
  assert.match(h, /<nav class="sub-ex mon-sub" id="mon-sub"/);
  assert.match(h, /<nav class="sub-ex ses-tabs" id="ses-tabs"/); assert.match(h, /function sesTabs\(/);
  assert.match(c, /html\.cog-embed \.amicus-brand,html\.cog-embed \.amicus-actions,html\.cog-embed #cog-chip/);
});

test('0.81 · subabas sob o menu; Urgências antes de Metas', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /<div class="nx-sub" id="nx-sub" hidden>/); assert.match(h, /function nxSub\(v\)/);
  assert.match(h, /<nav class="sub-ex tri-sub" id="tri-sub"/);
  assert.ok(h.indexOf('id="ctl-urgencias"') < h.indexOf('id="ctl-metas"'));
  assert.match(ler('cognitio/index.html'), /html\.cog-embed #modulos \.cn-b/);
});

test('0.81 · pautas: subabas verticais só com as pautas ativas e endereço próprio por pauta', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /href="#controle:'\+esc\(x\.date\)/);
  assert.match(h, /function sesUrl\(\)/);
  assert.match(h, /\/\^\(\?:pauta\|controle\):\(\\d\{4\}-\\d\{2\}-\\d\{2\}\)\$\/\.exec\(v\|\|''\)/);
  /* balão: as pautas ativas pela lista do Caput › Pautamento (toda sessão de hoje em diante; ao gestor, também as não publicadas) */
  assert.match(h, /\(S\.cal\|\|\[\]\)\.concat\(S\.calF\|\|\[\]\)\.forEach\(function\(x\)\{if\(x\.date>=h&&\(x\.processos\|\|x\.previa\)/);
  assert.match(h, /if\(b\.getAttribute\('data-ses-sem'\)\)\{if\(U\.gestor\)vista\('caput:pautamento'\)/);
  assert.match(ler('apoio/ex-officio/api/sessoes.js'), /const futuras = L\.gestor\(u\) \? \(dados\.sessoes \|\| \[\]\)\.filter\(s => s\.date >= hoje && !s\.publicada\)/);
  assert.match(ler('caput/triagem/index.html'), /W\.top\.location\.hash=alvo\.split\('#'\)\[1\]/);
  assert.ok(!h.includes('#v-pauta .pp-ses label.trb-sl[for=ses]'));
  assert.match(h, /\.sub-ex\{display:flex;flex-direction:column/);
});

test('0.82 · Caput dentro do Ex Officio, só do gestor, com as páginas como subabas; balão das subabas ao passar o cursor', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /data-vw="caput" id="nx-cap" hidden/);
  assert.match(h, /nxC\.hidden=!U\.gestor/);
  assert.match(h, /if\(v==='caput'&&!U\.gestor\)/);
  /* o item do menu abre o Caput (a antiga Chefia, renomeada); Pautas, Coordenação e Comunicação são as subabas (a Triagem é a 03 Triagem) */
  const nav = h.match(/<nav class="sub-ex cap-sub" id="cap-sub"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/data-cap="(\w+)"/g)].map(m => m[1]), ['acervo', 'pautamento', 'coordenacao', 'comunicacao']);
  assert.match(h, /var CAPT=\{chefia:'Caput',/); assert.match(h, /function capHash\(m\)\{return '#caput'\+/);
  assert.match(h, /'\/caput\/'\+sub\+'\?embed=1'/);
  assert.match(h, /e\.data\.tipo!=='caput-aba'/);
  assert.match(h, /\/\^#caput\/\.test\(location\.hash\)/);
  /* balão: surge no mouseover/foco do item do menu e some ao sair; em tela de toque, fica sob o item ativo */
  assert.match(h, /t\.addEventListener\('mouseover'/); assert.match(h, /function nxSubEsconde\(/); assert.match(h, /matchMedia\('\(hover: none\)'\)/);
  const c = ler('caput/triagem/index.html');
  assert.match(c, /var destino=pg==='triagem'\?'\/#triagem':'\/#caput'\+\(pg==='chefia'\?'':':'\+pg\);/); assert.match(c, /location\.replace\(destino\)/); assert.match(c, /<h1>Caput\.<\/h1>/);
  assert.match(c, /q\.has\('acesso'\)/); assert.match(c, /a&&a\.soTriagem/);
  assert.match(c, /html\.cap-embed #marca\{display:none/); assert.match(c, /html\.cap-embed:not\(\.cap-escuro\),html\.cap-embed:not\(\.cap-escuro\) body\{background:transparent/); assert.match(c, /cap-escuro/); assert.match(c, /html\.cap-embed:not\(\.cap-escuro\) #top\{background:var\(--cap-fundo/);
  assert.match(c, /tipo: 'caput-aba'/); assert.match(c, /W\.__caputIr =/);
});

test('Triagem do menu abre a página Triagem; Acervo, Seleção prévia e Monocráticas são as subabas; sem barra abaixo do menu', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('cognitio/index.html');
  const nav = h.match(/<nav class="sub-ex tri-sub" id="tri-sub"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/data-tri="(\w+)"/g)].map(m => m[1]), ['selecao', 'mono']);
  assert.match(h, /function triAbrirIframe\(sub\)\{var fr=\$\('#tri-fr'\);if\(!fr\)return;fr\.hidden=false;[^]*?sub=sub\|\|'triagem';/);
  assert.ok(!h.includes('class="tri-h"'), 'sem a linha "03 / Triagem" acima do conteúdo');
  assert.match(h, /#tri-fr\{display:block;width:100%;height:calc\(100vh - 66px\);min-height:560px;border:0;background:transparent\}/);
  assert.match(c, /html\.cog-embed #top\{position:absolute!important;/, 'no Ex Officio as ferramentas do Cognitio ficam soltas, sem barra');
  assert.match(c, /html\.cog-embed #top::before\{display:none!important\}/);
});

test('Triagem no Ex Officio: o Cognitio segue o tema do Ex Officio (claro ou noturno) e não pinta fundo próprio', () => {
  const c = ler('cognitio/index.html');
  assert.match(c, /window\.parent\.document\.documentElement/, 'lê o tema da página de fora');
  assert.match(c, /new MutationObserver\(sinc\)\.observe\(F,\{attributes:true,attributeFilter:\['data-theme'\]\}\)/, 'acompanha a troca de tema');
  assert.match(c, /html\.cog-embed,html\.cog-embed body\{background:transparent!important\}/);
  const i = c.indexOf('<style id="cog-tema-escuro">'), f = c.indexOf('</style><!-- /cog-tema-escuro -->');
  assert.ok(i > 0 && f > i, 'bloco do tema escuro gerado');
  const bloco = c.slice(i, f);
  assert.match(bloco, /:root\[data-theme=dark\]\{--bg:#0a1821;--p:#10222e;--w:#132835;--tx:#ebeff1;/);
  assert.ok(!/:is\([^)]*html\[data-theme=dark\]/.test(bloco), 'vírgulas dentro de :is() não viram seletores soltos');
  // o bloco está em dia com o CSS da página
  const { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cog-')), raiz = path.resolve(__dirname, '../../..');
  fs.mkdirSync(path.join(tmp, 'cognitio')); fs.mkdirSync(path.join(tmp, 'scripts/cognitio'), { recursive: true });
  fs.copyFileSync(path.join(raiz, 'cognitio/index.html'), path.join(tmp, 'cognitio/index.html'));
  fs.copyFileSync(path.join(raiz, 'scripts/cognitio/tema_escuro.py'), path.join(tmp, 'scripts/cognitio/tema_escuro.py'));
  try { execFileSync('python3', [path.join(tmp, 'scripts/cognitio/tema_escuro.py')], { stdio: 'pipe' }); }
  catch (e) { return; } // sem python3 no ambiente
  assert.equal(fs.readFileSync(path.join(tmp, 'cognitio/index.html'), 'utf8'), c, 'rode python3 scripts/cognitio/tema_escuro.py depois de mexer no CSS do Cognitio');
});

test('0.82 · Triagem, Seleção prévia e Monocráticas no Ex Officio com uma rolagem só, como o Acervo', () => {
  const c = ler('cognitio/index.html');
  assert.match(c, /html\.cog-embed \.tri-em2 \.tri-lado\{position:static!important;max-height:none!important;overflow:visible!important\}/);
  assert.match(c, /html\.cog-embed \.cog-unified-scroll\{max-height:calc\(100vh - 16px\)\}/);
});

test('0.82 · triagem unificada: a do Caput leva à 03 Triagem do Ex Officio; ficam a lista aberta por um número da Chefia e o link de colaborador', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('caput/triagem/index.html');
  assert.ok(!h.includes('data-cap="triagem"'));
  assert.match(h, /if\(m==='triagem'\)\{if\(!\$\('#v-cap'\)\.hidden\)vista\('triagem'\);return;\}/);
  assert.match(h, /if\(capSub==='triagem'\)\{v='triagem';capSub='';\}/);
  assert.match(c, /if \(a === 'fila' && W\.parent !== W && !SO_TRI && !\(typeof F !== 'undefined' && F && F\.conj\)\)/);
});

test('11/12/2026 · Triagem sem a faixa Visão geral: funil na linha do título, seleções prévias na Seleção prévia, ferramentas na pílula do cabeçalho', () => {
  const c = ler('cognitio/index.html'), h = ler('apoio/ex-officio/index.html');
  assert.doesNotMatch(c, /function cogVgTopo\(\)/);
  assert.match(c, /return \(k==='triagem'\?\(TRI_CONJ\?'<div class="cog-conj">/);
  assert.match(c, /'<\/section>'\+cogFunilFaixa\(\);/);
  assert.match(c, /reg\('fnao','Não triados',F4\.nao\);reg\('fpend','Com pendência',F4\.pend\)/);
  assert.match(c, /return cogSelecaoFaixa\(cogSelecaoData\(\)\)\+/);
  assert.match(c, /closest\('\[data-cog-ses\]'\)/);
  assert.match(c, /\+cogSideIcone\(k\)\+cogFullButton\(k\)\+/);
  assert.match(c, /\+cogGruposIcone\(soTarefa\)/);
  assert.match(c, /html\.cog-embed #cog-over-toggle,html\.cog-embed #cog-report-toggle,html\.cog-embed #estado/);
  assert.match(h, /<div id="tri-pill" class="tri-pill" role="toolbar" aria-label="Ferramentas da triagem" hidden><\/div><div id="cap-pill" class="tri-pill" role="toolbar" aria-label="Ferramentas do Caput" hidden><\/div><button class="hb hbx nx-tx" id="b-not"/);
  assert.match(h, /var triPilula=\(function\(\)\{/);
  assert.match(h, /R\.querySelector\('\[data-cog-lotes-refresh\]'\)/);
});

test('0.82 · 01 Controle (Controle de pauta), em #controle e #controle:AAAA-MM-DD (os #pauta antigos seguem); Pautas do Caput em pautamento', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('caput/triagem/index.html'), wf = ler('.github/workflows/vercel-caput.yml');
  assert.match(h, /<a href="#controle" data-vw="pauta" title="Pautas[^"]*"><i class="nx-n">01<\/i>Pautas<\/a>/);
  assert.match(h, /'#controle:'\+S\.ses/); assert.match(h, /\/\^#\(\?:pauta\|controle\):/);
  assert.match(h, /data-cap="pautamento"/); assert.match(h, /if\(capSub==='pautas'\)capSub='pautamento';/);
  assert.match(c, /pautas: 'pautamento'/); assert.match(c, /m\[1\] === 'pautamento' \|\| m\[1\] === 'pautas'/);
  assert.ok(wf.includes('triagem|pautas|pautamento|coordenacao'));
});

test('12/12/2026 · o Mural tem o botão da casa no menu; 01 Pautas abre a pauta; as subabas abrem a página direto (pauta, Triagem e Caput)', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /<nav class="tabs" id="nx-tabs" aria-label="Seções"><a class="nx-mural" href="#inicio" data-home /);
  assert.match(h, /var v=a\.getAttribute\('data-vw'\);vista\(v\);\}\);/);
  assert.match(h, /nxMuralMarca\(v==='inicio'\);/);
  assert.match(h, /function nxSubAlvo\(v\)\{return \(v==='pauta'\|\|v==='inicio'/);
  assert.match(h, /vista\('pauta:'\+b\.getAttribute\('data-ses'\)\)/);
  assert.match(h, /var m=t\.getAttribute\('data-tri'\);vista\('triagem:'\+m\);/);
  assert.match(h, /var m=t\.getAttribute\('data-cap'\);vista\('caput:'\+m\);/);
});

test('0.82 · Urgências e Metas do CNJ como páginas próprias, subabas do Monitoramento', () => {
  const h = ler('apoio/ex-officio/index.html');
  const nav = h.match(/<nav class="sub-ex mon-sub" id="mon-sub"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/data-vw="(\w+)"/g)].map(m => m[1]), ['urgencias', 'metas', 'sobr']);
  assert.match(h, /function ctlPagina\(a\)/);
  assert.match(h, /#v-pauta\.ctl\[data-ctl=urgencias\] :is\(#ctl-metas,#metas,#ctl-sobr,#sobr,#ctl-sub\)/);
  assert.match(h, /#v-pauta\.ctl\[data-ctl=sobr\] :is\(#ctl-urgencias,#urgencias,#ctl-metas,#metas,#ctl-sens,#sens,#ctl-sub\)/);
  assert.match(h, /sobr:\['03 \/ Monitoramento · Sobrestados','Sobrestados <em>e suspensos\.<\/em>'\]/);
  assert.match(h, /if\(v==='ctrl'&&!CTL_PROPRIA\[alvo\]\)\{rola=alvo==='sens'\?'sens':'';alvo='urgencias';\}/);
});

test('12/12/2026 · Controle de pauta e Controle de decisões são itens próprios do menu; as subabas do Controle de pauta são só as pautas', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /data-vw="pauta"[^>]*><i class="nx-n">01<\/i>Pautas<\/a><a href="#mono" data-vw="mono"[^>]*><i class="nx-n">02<\/i>Decisões<i class="bdg nx-bdg" id="c-mono"/);
  assert.match(h, /<i class="nx-n">03<\/i>Monitoramento<\/a>/); assert.match(h, /<i class="nx-n">04<\/i>Triagem<\/a>/); assert.match(h, /<i class="nx-n">05<\/i>Caput<\/a>/);
  assert.ok(!/sub-ex-mono|Controle de Pautas<\/b>/.test(h.slice(h.indexOf('function sesTabs'), h.indexOf('function sesUrl'))), 'sem a subaba das decisões nas pautas');
  assert.match(h, /function nxSubAlvo\(v\)\{return \(v==='pauta'\|\|v==='inicio'\)\?'ses-tabs'/);
  assert.match(h, /02 \/ Controle de decisões/); assert.match(h, /Controle <em class="trm-em">de decisões\.<\/em>/);
  assert.match(ler('cognitio/index.html'), /04 \/ Triagem · /);
});

test('0.82 · Ex Officio na raiz do site (sem /office nos endereços); /office/ e /exofficio/ seguem abrindo e o endereço vira a raiz', () => {
  const h = ler('apoio/ex-officio/index.html'), wf = ler('.github/workflows/vercel-caput.yml');
  assert.match(wf, /cp apoio\/ex-officio\/index\.html site\/public\/index\.html/);
  assert.ok(!wf.includes('{"source":"/","destination":"/monitor/index.html"'));
  assert.match(h, /history\.replaceState\(null,'','\/'\+\(\/\^#\(\?:inicio\|mural\)\$\/\.test\(location\.hash\)\?'':location\.hash\)\)/);
  assert.ok(!/'\/office\/#/.test(ler('cognitio/index.html')) && !/'\/office\/#/.test(ler('caput/triagem/index.html')));
});

test('0.82 · Triagem montada na página do Ex Officio, sem iframe (quadro só como plano B); Fila monocrática × Monocráticas minutadas', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /var TRIM=\(function\(\)\{/);
  assert.match(h, /host\.attachShadow\(\{mode:'open'\}\)/);
  assert.match(h, /fetch\('\/cognitio\/\?embed=1'/);
  assert.match(h, /'with\(__W\)\{\\n'\+partes\.join/);
  assert.match(h, /function triAbrir\(sub\)\{if\(typeof TRIM!=='undefined'&&TRIM\.abrir\(sub\)\)return;triAbrirIframe\(sub\);\}/);
  assert.match(h, /modo==='quadro'\|\|\(modo!=='montada'&&!\(typeof U!=='undefined'&&U\.gestor\)\)/);
  assert.match(h, /data-tri="mono">Fila monocrática</);
  assert.match(ler('cognitio/index.html'), /mono:'Fila monocrática'\}/);
});

test('0.82 · Urgências atuais × históricas (indicadores e selo só das atuais); Controle de pauta e Controle de decisões', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /function utAtuais\(\)\{return \(UT\.dados\|\|\[\]\)\.filter\(function\(x\)\{return x\.urgNova!==false;\}\);\}/);
  assert.match(h, /urgencias:utAtuais\(\)\.length\}/);
  assert.match(h, /data-ut-h="1"[^>]*>Históricas/);
  assert.match(h, /<h1 id="trb-t">Controle <em class="trb-em">de pauta\.<\/em><\/h1>/);
  assert.ok(!h.includes('>Pauta <em class="trb-em">de julgamento.</em>'));
});

test('0.82 · as listas de subabas ficam no balão desde o carregamento (não aparecem soltas na página)', () => {
  assert.match(ler('apoio/ex-officio/index.html'), /\['ses-tabs','mon-sub'\]\.forEach\(function\(id\)\{var e=document\.getElementById\(id\);if\(e&&inn&&e\.parentNode!==inn\)\{inn\.appendChild\(e\);e\.hidden=true;\}\}\);/);
});

test('0.82 · leitura que falha sem cópia guardada deixa a página limpa (sem números e barra da página anterior)', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /function falhaLimpa\(e,k\)\{if\(e\.status!==401\)\{try\{if\(k==='mono'\)aplicarMono\(\{itens:\[\]\}\);else aplicarPauta\(\{itens:\[\],previa:\[\]\}\);render\(\);\}catch\(x\)\{\}\}falha\(e\);\}/);
  assert.match(h, /falhaLimpa\(e,'mono'\)/); assert.match(h, /falhaLimpa\(e,'pauta'\)/);
});

test('0.82 · o # do endereço troca a página (voltar/avançar, link colado), só para nomes de página conhecidos', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /function rotaHash\(\)\{return /); assert.match(h, /vista\(rotaHash\(\)\)/);
  assert.match(h, /if\(!U\.eu\|\|!\/\^#\(cmt\|triagem\|caput\|pauta\|controle\|urgencias/);
});

test('0.82 · Acervo no Caput (só gestor, #caput:acervo); Triagem só com o que é dela; totais da Visão geral filtram a própria lista', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('cognitio/index.html');
  assert.match(h, /if\(v==='caput'&&capSub==='acervo'\)\{/); assert.match(h, /triAbrir\('acervo'\)/);
  assert.match(h, /if\(triSub==='acervo'\)\{if\(U\.gestor\)return vista\('caput:acervo'\);triSub='';\}/);
  assert.match(h, /function enderecoTri\(x\)\{return x==='acervo'\?'#caput:acervo'/);
  assert.match(c, /if\(next==='acervo'&&!\(COG_SESSAO&&COG_SESSAO\.gestor\)\)next='triagem';/);
  assert.match(c, /if\(COG==='triagem'&&TRI_CONJ&&!TRI_CONJ\.ids\.has\(o\.d\)\)return false;/);
  assert.match(c, /Filtrado pelo funil/);
});

test('0.82 · Triagem no desenho aberto do Ex Officio (sem caixas umas dentro das outras), como o Controle de pauta e o de decisões', () => {
  const c = ler('cognitio/index.html');
  assert.match(c, /<style id="cog-embed-aberto">/);
  assert.match(c, /html\.cog-embed \.cog-workspace,html\.cog-embed \.tri-em-corpo,html\.cog-embed \.cog-list-header,html\.cog-embed \.tri-vg,html\.cog-embed \.sp-fx\{background:transparent!important;border:0!important/);
  assert.match(c, /html\.cog-embed \.at-h em\{font-family:Georgia/);
  assert.match(c, /esc\(p\[0\]\)\+' <em>'\+esc\(p\.slice\(1\)\.join\(' '\)\)\+'\.<\/em>'/);
});

test('Monitoramento: Urgências com Casos sensíveis, Metas e Sobrestados, cada um só na própria página', () => {
  const fs = require('fs'), path = require('path'), assert = require('assert');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /#v-pauta\.ctl\[data-ctl=metas\] :is\(#ctl-urgencias,#urgencias,#ctl-sobr,#sobr,#ctl-sens,#sens,#ctl-sub\),/);
});

test('Urgências: Atuais | Históricas na barra de filtros da tabela, indicadores sempre visíveis e atalho às históricas', () => {
  const fs = require('fs'), path = require('path'), assert = require('assert');
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(h, /<div class="ct-fb">'\+abas\+'<label class="ct-fl ct-q">Buscar/);
  assert.match(h, /class="ut-ir" data-ut-h="1">Ver as '\+H\.length\+' históricas/);
  assert.match(h, /if\(b\)\{UT\.h=false;UT\.f=b\.getAttribute\('data-ut-f'\)/);
});

test('12/12/2026 · Caput: a faixa do topo vira a pílula do cabeçalho do Ex Officio', () => {
 const fs = require('fs'), path = require('path');
 const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
 const c = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'caput', 'triagem', 'index.html'), 'utf8');
 assert.match(h, /var capPilula=\(function\(\)/);
 assert.match(h, /ALVO=\{atu:'#bt-acervo',reg:'#bt-regras',grava:'#st-grava'\}/);
 assert.match(h, /de\.classList\.add\('cap-pilula'\)/);
 assert.match(c, /html\.cap-embed\.cap-pilula #top\{display:none!important\}/);
});
