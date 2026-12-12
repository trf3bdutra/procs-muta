'use strict';
/* HERO 0.80.0 · perfis (servidor, assessor, desembargador, desenvolvedor) e versão simples */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.resolve(__dirname, '../../..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

function perfilCom(sessao, verComo) {
  const html = { dataset: {} };
  const ctx = { window: {}, document: { documentElement: html, querySelector: () => null, getElementById: () => null, dispatchEvent() {} }, Event: function () {},
    localStorage: { getItem: () => verComo || null, setItem() {}, removeItem() {} } };
  ctx.window.MutaSessao = ctx.MutaSessao = { estado: () => sessao, ouvir() {} };
  vm.createContext(ctx); vm.runInContext(ler('extensao/perfil.js'), ctx);
  return { P: ctx.window.MutaPerfil, html };
}

test('perfil: quatro versões pelo login', () => {
  const on = o => Object.assign({ estado: 'on', usuario: 'X' }, o);
  assert.equal(perfilCom(on({ gestor: true })).P.nivel(), 'desenvolvedor');
  assert.equal(perfilCom(on({ desembargador: true })).P.nivel(), 'desembargador');
  assert.equal(perfilCom(on({ assessoria: true })).P.nivel(), 'assessor');
  const s = perfilCom(on({ perfil: 'equipe', versaoSimples: true }));
  assert.equal(s.P.nivel(), 'servidor'); assert.equal(s.P.simples(), true); assert.equal(s.html.dataset.heroSimples, '1');
  const fora = perfilCom(on({ perfil: 'equipe' }));
  assert.equal(fora.P.simples(), false, 'fora de perfis.versaoSimples, a versão completa'); assert.equal(fora.html.dataset.heroSimples, undefined);
  assert.equal(perfilCom(on({ gestor: true }), 'assessor').P.simples(), true, 'o desenvolvedor vê a versão simples sem liberação');
  assert.equal(perfilCom(on({ desembargador: true })).P.simples(), false);
  assert.equal(perfilCom(on({ gestor: true }), 'servidor').P.nivel(), 'servidor', 'o desenvolvedor vê como servidor');
  assert.equal(perfilCom(on({ perfil: 'equipe' }), 'desembargador').P.nivel(), 'servidor', 'só o desenvolvedor troca de visão');
});

test('versão simples: ligações no painel, prontuário, autos e diligências', () => {
  const html = ler('extensao/painel.html'), ordem = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(ordem.indexOf('sessao.js') < ordem.indexOf('perfil.js') && ordem.indexOf('perfil.js') < ordem.indexOf('gabinete.js'));
  assert.match(ler('extensao/sessao.js'), /S\.desembargador = !!j\.desembargador; S\.assessoria = !!j\.assessoria;/);
  assert.match(ler('extensao/gabinete.js'), /MutaPerfil\.simples\(\)&&\(x\[0\]==='pro'\|\|x\[0\]==='ger'\|\|x\[0\]==='autos'\)/);
  assert.match(ler('extensao/autos.js'), /function gravarSozinho\(\)/);
  assert.match(ler('extensao/gestao.js'), /var ver = \{ dil: q\.on, del: q\.on,/); /* 0.83: Diligências e Notificações para todos que entram, como no app */
  assert.match(ler('extensao/hero-design.css'), /html\[data-hero-simples\] #cmp-app\{display:none!important\}/);
});

test('Monitoramento: gestor e designados; urgência afastada encerra o aviso', () => {
  const on = o => Object.assign({ estado: 'on', usuario: 'X' }, o);
  assert.equal(perfilCom(on({ gestor: true })).P.monitor(), true);
  assert.equal(perfilCom(on({ gestor: true }), 'servidor').P.monitor(), false, 'vendo como servidor, sem Monitoramento');
  assert.equal(perfilCom(on({ perfil: 'equipe', monitoramento: true })).P.monitor(), true, 'designado');
  assert.equal(perfilCom(on({ perfil: 'equipe' })).P.monitor(), false);
  assert.match(ler('extensao/prontuario.js'), /if\(NOMES\[i\]==='mon'&&!\(window\.MutaPerfil&&MutaPerfil\.monitor\(\)\)\)return;/);
  assert.match(ler('extensao/painel.html'), /<section id="panel-mon"[^>]*><div class="wrap"><nav class="gb-modos" id="gb-modos-m"[^>]*><\/nav><div id="mon-app" class="gx-app"><\/div><div id="ronda-app"><\/div>/); /* 0.84: subabas do Gabinete no alto */
  assert.match(ler('extensao/prontuario.js'), /NOMES\[i\]==='gab'&&window\.MutaPerfil&&MutaPerfil\.monitor\(\)/, '0.84: quem vê o Monitoramento entra no Gabinete');
  assert.match(ler('apoio/ex-officio/api/login.js'), /monitoramento: L\.gestor\(u\) \|\| !!a\.monitoramento/);
  assert.match(ler('apoio/ex-officio/api/acesso.js'), /req\.query\.monitoramento !== undefined/);
  assert.match(ler('apoio/ex-officio/api/pendencias.js'), /const APRECIADA = \/\^\(Apreciada\|Afastada\) · \//);
  assert.ok(ler('padrao/ficha.json').includes('"Afastada · sem urgência"'));
  assert.match(ler('extensao/autos-fundo.js'), /gerarChaveAcessoProcesso/);
  assert.match(ler('extensao/autos.js'), /function lerAoAbrir\(n\)/);
});

test('versão simples: liberação por apoio/acessos.json › perfis.versaoSimples ("*" = todos)', () => {
  const ac = JSON.parse(ler('apoio/acessos.json'));
  assert.ok(Array.isArray(ac.perfis.versaoSimples));
  assert.match(ler('apoio/ex-officio/api/_lib.js'), /n === '\*' \|\| nomes\.has/);
  assert.match(ler('apoio/ex-officio/api/_lib.js'), /versaoSimples: tem\(P\.versaoSimples\)/);
  assert.equal((ler('apoio/ex-officio/api/login.js').match(/versaoSimples: !!a?c?\.versaoSimples/g) || []).length, 2);
  assert.match(ler('extensao/sessao.js'), /S\.versaoSimples = !!j\.versaoSimples/);
});

test('0.81 · visual enxuto só na versão simples', () => {
  const css = ler('extensao/hero-design.css'), i = css.indexOf('0.81 · versão simples · visual enxuto');
  assert.ok(i > 0);
  css.slice(i, css.indexOf('fim do bloco 0.81 da versão simples')).split('\n').filter(l => /\{/.test(l) && !/^\s*\/\*/.test(l)).forEach(l => {
    if (/^html\[data-hero-simples\]\{/.test(l)) return;
    const partes = [], sel0 = l.split('{')[0]; let d = 0, ini = 0;
    for (let k = 0; k < sel0.length; k++) { const ch = sel0[k]; if (ch === '(') d++; else if (ch === ')') d--; else if (ch === ',' && !d) { partes.push(sel0.slice(ini, k)); ini = k + 1; } }
    partes.push(sel0.slice(ini));
    partes.forEach(sel => assert.match(sel.trim(), /^html\[data-hero-simples\]/, 'seletor fora da versão simples: ' + sel));
  });
  assert.match(ler('extensao/gabinete.js'), /MutaPerfil\.simples\(\)\)\{st\.s81=1;/);
});

test('0.81 · destino provável na Triagem', () => {
  const g = ler('extensao/gabinete.js');
  assert.match(g, /function destinoProvavel\(root\)/);
  assert.match(g, /art\. 932, III/);
  assert.match(g, /insertAdjacentHTML\('beforebegin',destinoProvavelHtml\(root\)\)/);
  assert.match(g, /data-pv-abrir-enc>confirmar/);
});

test('0.81 · Autos na Triagem da versão simples e leitura que só grava o que mudou', () => {
  const g = ler('extensao/gabinete.js'), a = ler('extensao/autos.js'), f = ler('apoio/ex-officio/api/_ficha.js');
  assert.match(g, /x\[0\]==='pro'\|\|x\[0\]==='ger'\|\|x\[0\]==='autos'/);
  assert.match(g, /G\.aba==='Autos'\)\{G\.aba='Processo';G\.rot='tri';G\.triAutos=true;\}/);
  assert.match(g, /corpo=triAutosHtml\(\)\+corpo/);
  assert.match(g, /data-tri-autos/);
  assert.match(a, /A\.sel\[d\.id\] = !A\.gravados\[d\.id\]/);
  assert.match(f, /semMudanca: true/);
  const { juntarAutos } = require(path.join(raiz, 'apoio/ex-officio/api/_ficha'));
  const env = { lista: JSON.stringify([['300100200', 'Sentença', 'Sentença', '', '10/12/2026', '', '']]), docs: JSON.stringify([{ id: '300100200', tipo: 'Sentença' }]),
    secoes: [{ id: '300100200', sec: '===== ID 300100200 | Sentença\nJulgo procedente.' }], mov: '' };
  const v = juntarAutos(null, env, '5000001-11.2024.4.03.6000'), n = juntarAutos(v, env, '5000001-11.2024.4.03.6000');
  ['texto', 'lista', 'docs'].forEach(k => assert.equal(n[k], v[k], 'a mesma leitura não muda ' + k));
});

test('0.81 · perfis pelo cadastro da equipe (Coordenação › Equipe)', () => {
  const lib = ler('apoio/ex-officio/api/_lib.js');
  assert.match(lib, /monitoramento: tem\(P\.monitoramento\) \|\| !!\(reg && reg\.monitora === true\)/);
  assert.match(lib, /versaoSimples: tem\(P\.versaoSimples\) \|\| !!\(reg && reg\.heroSimples === true\)/);
  assert.match(lib, /papel: reg \? \(reg\.papel === 'assessoria' \? 'Assessoria' : 'Equipe'\)/);
  assert.match(lib, /\/\^desembargador\/i\.test\(String\(reg\.cargo/);
  assert.match(ler('caput/assets/js/regras-gerais.js'), /\['heroSimples', 'HERO simples'/);
  assert.match(ler('caput/assets/js/regras-gerais.js'), /\['monitora', 'monitora'/);
  assert.match(ler('caput/motor/assets/js/21-sessoes-equipe.js'), /'heroSimples', 'monitora', 'tria', 'edita'\]\.indexOf\(campo\)/);
  assert.match(ler('apoio/ex-officio/api/acesso.js'), /r\.monitora = true/);
  const on = o => Object.assign({ estado: 'on', usuario: 'X' }, o);
  assert.equal(perfilCom(on({ papel: 'Assessoria' })).P.rotulo(), 'Assessoria');
  assert.equal(perfilCom(on({ papel: 'Equipe' })).P.rotulo(), 'Equipe');
});
