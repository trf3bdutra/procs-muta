'use strict';
/* HERO · versão do Desembargador (0.90.7): rodapé enxuto, ficha compacta só leitura, Urgências e Acervo. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', '..', '..');
const ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');

test('painel.html carrega o módulo e tem as abas Urgências e Acervo', () => {
  const h = ler('extensao/painel.html');
  assert.match(h, /id="tab-urgd"/); assert.match(h, /id="tab-acd"/);
  assert.match(h, /id="urgd-app"/); assert.match(h, /id="acd-app"/);
  assert.ok(h.indexOf('src="desembargador.js"') > h.indexOf('src="painel-gabinete.js"'));
});

test('o rodapé do Desembargador tira Autos, Correção, Repertório, Calendário e Monitoramento', () => {
  const c = ler('extensao/hero-design.css');
  const r = /html\[data-hero-des\] #tab-autos,[^{]*\{display:none!important\}/.exec(c);
  assert.ok(r, 'regra de ocultação');
  for (const id of ['tab-autos', 'tab-min', 'tab-acervo', 'tab-gab', 'tab-mon']) assert.match(r[0], new RegExp('#' + id + '\\b'));
  for (const id of ['tab-cl', 'tab-dil', 'tab-pront']) assert.doesNotMatch(r[0], new RegExp('#' + id + '\\b'));
  assert.match(c, /html:not\(\[data-hero-des\]\) #tab-urgd/);
});

test('ficha compacta: só o que está preenchido, sem edição', () => {
  const g = ler('extensao/gabinete.js');
  assert.match(g, /function hpFichaDes\(\)/);
  assert.match(g, /MutaDes\.ativo\(\)\)\{G\.hpAutos=false;return/);
  const f = g.slice(g.indexOf('function hpFichaDes()'), g.indexOf('function hpFichaDes()') + 1200);
  assert.doesNotMatch(f, /<input|<select|<textarea|data-hp-ed/);
  const SV = (d) => '<svg>' + d + '</svg>';
  const fn = new Function('S', 'esc', 'V', 'G', 'SV', g.slice(g.indexOf('var HP_DES_FORA'), g.indexOf('function hpRender(')) + 'return {hpFichaDes:hpFichaDes,hpDesValor:hpDesValor};');
  const S = (v) => String(v == null ? '' : v).trim(), esc = (v) => String(v == null ? '' : v).replace(/</g, '&lt;');
  const dados = { triagem: { A: 'x', B: '', C: '2026-12-05', T: '[{"Tipo":"Apelação","ID":"123"}]' } };
  const G = { F: { abas: [{ aba: 'Triagem', grupos: [{ grupo: 'G1', campos: [{ rotulo: 'A', chave: 'A', secao: 'triagem' }, { rotulo: 'B', chave: 'B', secao: 'triagem' }, { rotulo: 'C', chave: 'C', secao: 'triagem', tipo: 'data' }, { rotulo: 'T', chave: 'T', secao: 'triagem', tipo: 'tabela' }] }, { grupo: 'Registro no acervo', campos: [{ rotulo: 'A', chave: 'A', secao: 'triagem' }] }] }] } };
  const o = fn(S, esc, (s, k) => (dados[s] || {})[k], G, SV).hpFichaDes();
  assert.match(o, /<div class="hp-ds-t"><span>A<\/span><b>x<\/b><\/div>/);
  assert.doesNotMatch(o, /<span>B<\/span>/);
  assert.match(o, /class="hp-ds-ab" data-hp-ficha/); assert.match(o, /class="hp-ds-h">Triagem</);
  assert.match(o, /05\/12\/2026/);
  assert.match(o, /<i>Tipo<\/i> Apelação/);
  assert.doesNotMatch(o, /Registro no acervo/);
});

test('Urgências e Acervo: fases, terminativas e perfil do mês', () => {
  const d = ler('extensao/desembargador.js');
  assert.match(d, /\/api\/painel\?cmt=1/);
  assert.match(d, /\/api\/pauta\?fontes=1&objetos=1/);
  for (const f of ['Chegou', 'Em minuta', 'Revisão', 'Para assinar']) assert.ok(d.includes("'" + f + "'"), f);
  assert.match(d, /Decisões <em>terminativas\.<\/em>/);
  assert.match(d, /Perfil de entrada/);
  assert.match(d, /MutaPerfil\.nivel\(\) === 'desembargador'/);
});

test('API: urgências com classe e assunto; saídas com o ato', () => {
  assert.match(ler('apoio/ex-officio/api/_cmt.js'), /urgencias\.forEach\(x => \{ const a =/);
  const f = ler('apoio/ex-officio/api/_fontes.js');
  assert.match(f, /ato: S\(p\['Mono - Tipo de ato'\]\)/);
  assert.match(f, /ent\.slice\(0, 1500\)/);
});

test('CSS do Gabinete copiado sem quebrar seletores com :is()', () => {
  const c = ler('extensao/hero-design.css');
  assert.doesNotMatch(c, /#urgd-app :is\(\.[\w-]+,#acd-app/);
  assert.match(c, /:is\(#panel-urgd,#panel-acd\)\{--gb-p:/);
});

test('0.90.8: Encaminhar para correção leva o texto do editor à Correção do /cmt, sem URL nem servidor', () => {
  const d = ler('extensao/desembargador.js'), f = ler('extensao/correcao-fundo.js'), p = ler('extensao/ponte-site.js'), fu = ler('extensao/fundo.js'), h = ler('apoio/ex-officio/index.html');
  assert.match(d, /Encaminhar para correção/); assert.match(d, /tipo: 'hero-correcao-guardar'/);
  assert.match(fu, /importScripts\('correcao-fundo\.js'\)/);
  assert.match(f, /chrome\.storage\.session/); assert.match(f, /URL_COR = 'https:\/\/gabinete-cmt\.com\/cmt\/#cmt-correcao'/);
  assert.match(f, /if \(sender && sender\.tab\) return;/); assert.match(f, /SITE_RX\.test\(sender\.url\)/);
  assert.doesNotMatch(f, /fetch\(/);
  assert.match(p, /'hero-correcao-texto': 1/); assert.match(p, /hero-correcao-nova/);
  assert.match(h, /id="cmt-p-cor"/); assert.match(h, /data-cmt-dock="cor"/); assert.match(h, /id="cmt-b-cor" data-cpn="cor"/);
  assert.match(h, /MutaConformidadeMotor\.enxuto\(ps,/); assert.match(h, /\/extensao\/previa\/painel\/conformidade-motor\.js/);
  assert.match(h, /ccPonte\('hero-correcao-texto'\)/);
  const js = h.slice(h.indexOf('<script id="cmt-correcao-js">'), h.indexOf('</script>', h.indexOf('<script id="cmt-correcao-js">')));
  assert.doesNotMatch(js, /method:\s*'POST'|\/api\//, 'a Correção do /cmt não grava');
});

test('celular: barra do alto sem Buscar e Atualizar, com o título da página aberta', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /<style id="cmt-mobile-titulo">/);
  assert.match(h, /#v-cmt \.cmt-hd2 #cmt-b-bus,html body #v-cmt \.cmt-hd2 #cmt-atu2\{display:none!important\}/);
  assert.match(h, /function cmtHdTitulo\(open,aba,c,pnCor\)/); assert.match(h, /cmtHdTitulo\(open,aba,c,pnCor\);/);
  assert.ok(h.indexOf('<style id="cmt-mobile-titulo">') < h.indexOf('</head>'));
});

test('/cmt: Encaminhar por Outlook no diálogo da dúvida e do pedido, sem gravar', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /data-col="'\+esc\(x\.id\)\+'"/);
  assert.equal((h.match(/Encaminhar por Outlook<\/button>/g) || []).length, 2);
  const f = h.slice(h.indexOf('function cmtOutlook('), h.indexOf('function cmtDuvDlg('));
  assert.match(f, /ms-outlook:\/\/compose\?/); assert.match(f, /mailto:\?/);
  assert.doesNotMatch(f, /fetch\(|\/api\//);
});

test('0.90.9: casca do Desembargador — rodapé no cabeçalho, balões do perfil, marca no canto de baixo', () => {
  const c = ler('extensao/hero-design.css'), d = ler('extensao/desembargador.js');
  assert.match(c, /html\[data-hero-des\] body \.nav\{position:fixed!important;top:0!important;bottom:auto!important/);
  assert.match(c, /#topo-u \.hero-header-utilities:is\(:hover,\.hd-ut-on,:focus-within\)>:not\(#tu-sino\)/);
  assert.match(c, /html\[data-hero-des\] #hd-marca\{display:inline-flex;align-items:center;gap:6px;position:fixed;left:0;bottom:0/);
  assert.match(d, /rotular\('tab-pront', on \? 'Processo em tela'/);
  assert.match(c, /#tab-urgd \.nav-text\{display:none!important\}/);
  assert.match(d, /rotular\('tab-acd', on \? 'Monitor'/);
  assert.match(c, /#tab-acd\{order:2!important\}html\[data-hero-des\] body #pv-nav-main#pv-nav-main#pv-nav-main #tab-urgd\{order:3!important\}/);
  assert.match(d, /m\.id = 'hd-marca'/); assert.match(d, /u\.classList\.toggle\('hd-ut-on'\)/);
});

test('/cmt: Assinar e Análise viram Deliberações, e o ponto final do título sai do painel', () => {
  const h = ler('apoio/ex-officio/index.html');
  assert.match(h, /data-cmt-dock="a" aria-label="Deliberações"/); assert.match(h, /<span>Deliberações<\/span>/);
  assert.match(h, /#cmt-mobile-dock \[data-cmt-dock="d"\],html body #v-cmt #cmt-b-dvt\{display:none!important\}/);
  assert.match(h, /#v-cmt \.cmt-dr\[data-t="a"\] #cmt-dv-p\{display:block\}/);
  assert.match(h, /if\(a==='d'\)\{a='a';/);
  assert.match(h, /var n=k==='a'\?\(c\.a\|\|0\)\+\(c\.d\|\|0\):c\[k\]\|\|0/);
  assert.match(h, /Painel do <em>Desembargador<span class="cmt-pt" role="button" tabindex="0" title="Sair do painel"/);
  assert.match(h, /function cmtSairPonto\(\)\{if\(!confirm\('Sair do painel\?'\)\)return;/);
  assert.match(h, /function cmtDelCol\(\)/);
});
