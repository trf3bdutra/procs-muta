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
  assert.match(c, /location\.replace\('\/office\/#triagem'/);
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

test('0.81 · Monitoramento com balão; uma subaba por pauta ativa; Triagem sem o login do Cognitio', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('cognitio/index.html');
  assert.doesNotMatch(h, /<a href="#mono" data-vw="mono">/);
  assert.match(h, /id="c-mono"/); assert.match(h, /function monoBalao\(/);
  assert.match(h, /<nav class="sub-ex mon-sub" id="mon-sub"/);
  assert.match(h, /<nav class="sub-ex ses-tabs" id="ses-tabs"/); assert.match(h, /function sesTabs\(/);
  assert.match(c, /html\.cog-embed \.amicus-brand,html\.cog-embed \.amicus-actions,html\.cog-embed #cog-chip/);
});

test('0.81 · subabas sob o menu e Urgências como 01 do Monitoramento', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /<div class="nx-sub" id="nx-sub" hidden>/); assert.match(h, /function nxSub\(v\)/);
  assert.match(h, /<nav class="sub-ex tri-sub" id="tri-sub"/);
  assert.ok(h.indexOf('id="ctl-urgencias"') < h.indexOf('id="ctl-metas"'));
  assert.match(h, /<p class="ctl-k">01 \/ Atender as urgências<\/p>/);
  assert.match(ler('cognitio/index.html'), /html\.cog-embed #modulos \.cn-b/);
});

test('0.81 · pautas: subabas verticais só com as pautas ativas e endereço próprio por pauta', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /href="#controle:'\+esc\(x\.date\)/);
  assert.match(h, /function sesUrl\(\)/);
  assert.match(h, /\/\^\(\?:pauta\|controle\):\(\\d\{4\}-\\d\{2\}-\\d\{2\}\)\$\/\.exec\(v\|\|''\)/);
  /* balão: as pautas ativas pela lista do Caput › Pautamento (toda sessão de hoje em diante; ao gestor, também as não publicadas) */
  assert.match(h, /\(S\.cal\|\|\[\]\)\.concat\(S\.calF\|\|\[\]\)\.forEach\(function\(x\)\{if\(x\.date>=h/);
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
  assert.deepEqual([...nav.matchAll(/data-cap="(\w+)"/g)].map(m => m[1]), ['pautamento', 'coordenacao', 'comunicacao']);
  assert.match(h, /var CAPT=\{chefia:'Caput',/); assert.match(h, /function capHash\(m\)\{return '#caput'\+/);
  assert.match(h, /'\/caput\/'\+sub\+'\?embed=1'/);
  assert.match(h, /e\.data\.tipo!=='caput-aba'/);
  assert.match(h, /\/\^#caput\/\.test\(location\.hash\)/);
  /* balão: surge no mouseover/foco do item do menu e some ao sair; em tela de toque, fica sob o item ativo */
  assert.match(h, /t\.addEventListener\('mouseover'/); assert.match(h, /function nxSubEsconde\(/); assert.match(h, /matchMedia\('\(hover: none\)'\)/);
  const c = ler('caput/triagem/index.html');
  assert.match(c, /var destino=pg==='triagem'\?'\/office\/#triagem':'\/office\/#caput'\+\(pg==='chefia'\?'':':'\+pg\);/); assert.match(c, /location\.replace\(destino\)/); assert.match(c, /<h1>Caput\.<\/h1>/);
  assert.match(c, /q\.has\('acesso'\)/); assert.match(c, /a&&a\.soTriagem/);
  assert.match(c, /html\.cap-embed #marca\{display:none/); assert.match(c, /html\.cap-embed:not\(\.cap-escuro\),html\.cap-embed:not\(\.cap-escuro\) body\{background:transparent/); assert.match(c, /cap-escuro/); assert.match(c, /html\.cap-embed:not\(\.cap-escuro\) #top\{background:var\(--cap-fundo/);
  assert.match(c, /tipo: 'caput-aba'/); assert.match(c, /W\.__caputIr =/);
});

test('Triagem do menu abre a página Triagem; Acervo, Seleção prévia e Monocráticas são as subabas; sem barra abaixo do menu', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('cognitio/index.html');
  const nav = h.match(/<nav class="sub-ex tri-sub" id="tri-sub"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/data-tri="(\w+)"/g)].map(m => m[1]), ['acervo', 'selecao', 'mono']);
  assert.match(h, /function triAbrir\(sub\)\{var fr=\$\('#tri-fr'\);if\(!fr\)return;sub=sub\|\|'triagem';/);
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

test('0.82 · página Triagem com a Visão geral da triagem do Caput no alto (funil e seleções prévias), recolhível', () => {
  const c = ler('cognitio/index.html');
  assert.match(c, /function cogVgTopo\(\)/);
  assert.match(c, /return \(k==='triagem'\?cogVgTopo\(\):''\)\+/);
  assert.match(c, /selecoesPrevias\(prC,prM\)/); assert.match(c, /LS\.set\('cog_vg'/);
});

test('0.82 · 01 Controle (Controle de pauta), em #controle e #controle:AAAA-MM-DD (os #pauta antigos seguem); Pautas do Caput em pautamento', () => {
  const h = ler('apoio/ex-officio/index.html'), c = ler('caput/triagem/index.html'), wf = ler('.github/workflows/vercel-caput.yml');
  assert.match(h, /<a href="#controle" data-vw="pauta" title="Controle de pauta"><i class="nx-n">01<\/i>Controle<i class="bdg nx-bdg" id="c-mono"/);
  assert.match(h, /'#controle:'\+S\.ses/); assert.match(h, /\/\^#\(\?:pauta\|controle\):/);
  assert.match(h, /data-cap="pautamento"/); assert.match(h, /if\(capSub==='pautas'\)capSub='pautamento';/);
  assert.match(c, /pautas: 'pautamento'/); assert.match(c, /m\[1\] === 'pautamento' \|\| m\[1\] === 'pautas'/);
  assert.ok(wf.includes('triagem|pautas|pautamento|coordenacao'));
});

test('0.82 · Monocráticas é a 1ª subaba do 01 Controle; Urgências e Metas do CNJ são subabas do Monitoramento', () => {
  const h = ler('apoio/ex-officio/index.html');
  /* menu: o selo das monocráticas em andamento fica no 01 Controle */
  assert.match(h, /data-vw="pauta" title="Controle de pauta"><i class="nx-n">01<\/i>Controle<i class="bdg nx-bdg" id="c-mono"/);
  assert.match(h, /data-vw="ctrl"><i class="nx-n">02<\/i>Monitoramento<\/a>/);
  /* Monitoramento: Urgências e Metas do CNJ; Monocráticas saiu */
  const mon = h.slice(h.indexOf('<nav class="sub-ex mon-sub" id="mon-sub"'), h.indexOf('</nav>', h.indexOf('id="mon-sub"')));
  assert.match(mon, /data-vw="urgencias">Urgências</); assert.match(mon, /data-vw="metas">Metas do CNJ</); assert.doesNotMatch(mon, /data-vw="mono"/);
  /* balão do Controle: Monocráticas antes das pautas, com o rótulo do grupo entre eles */
  const st = h.slice(h.indexOf('function sesTabs()'), h.indexOf('function sesUrl()'));
  assert.ok(st.indexOf('data-vw="mono"') >= 0 && st.indexOf('data-vw="mono"') < st.indexOf('Pautas ativas') && st.indexOf('Pautas ativas') < st.indexOf('href="#controle:'));
  assert.match(st, /id="c-mono2"/);
  assert.match(h, /function nxSubAlvo\(v\)\{return \(v==='pauta'\|\|v==='mono'\)\?'ses-tabs':v==='ctrl'\?'mon-sub'/);
  /* a Mono marca o 01 Controle e a subaba; #mono e #monocraticas seguem abrindo a Mono */
  assert.match(h, /a\.getAttribute\('data-vw'\)===\(v==='mono'\?'pauta':v\)/);
  assert.match(h, /if\(v==='monocraticas'\)v='mono';/); assert.match(h, /\/mono\|urg\/\.test\(location\.hash\)\?'mono'/);
  assert.match(h, /<small class="trb-ey trm-ey">01 \/ Controle · Monocráticas<\/small>/); assert.doesNotMatch(h, /02 \/ Monitoramento · Monocráticas/);
});
