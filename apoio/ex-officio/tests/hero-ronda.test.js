'use strict';
/* HERO 0.79.0 · ronda da sessão (protótipo): ligação no manifesto, no service worker e no painel,
   e a comparação entre duas rondas da mesma sessão (ronda-fundo.js › diferenca). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.resolve(__dirname, '../../..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

test('ronda da sessão: manifesto, service worker e painel ligados', () => {
  const man = JSON.parse(ler('extensao/manifest.json'));
  assert.ok(man.host_permissions.includes('https://colegiado-frontend.trf3.jus.br/*'), 'permissão do painel da sessão');
  const cs = man.content_scripts.find(c => c.matches.includes('https://colegiado-frontend.trf3.jus.br/*'));
  assert.ok(cs && cs.all_frames && cs.js.includes('ronda-sessao.js'), 'leitor no quadro do colegiado');
  assert.equal(man.content_scripts[0].js[0], 'etiquetas.js', 'o primeiro bloco de scripts do PJe não muda');
  assert.match(ler('extensao/fundo.js'), /importScripts\('ronda-fundo\.js'\)/);
  const html = ler('extensao/painel.html');
  assert.match(html, /<div id="mon-app" class="gx-app"><\/div><div id="ronda-app"><\/div>/); /* 0.80: a ronda fica no Monitoramento */
  const ordem = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(ordem.indexOf('sessao.js') < ordem.indexOf('ronda.js') && ordem.indexOf('pauta.js') < ordem.indexOf('ronda.js'), 'ronda.js depois de sessao.js e pauta.js');
});

test('ronda da sessão: o leitor só filtra a tela (nada de votar, liberar ou pedir vista)', () => {
  const src = ler('extensao/ronda-sessao.js');
  assert.doesNotMatch(src, /votarItemPauta|pedirVista|removerPedidoVista|declararSuspeicao|\bvotar\(/);
  const cliques = [...src.matchAll(/\.click\(\)/g)].length;
  assert.equal(cliques, 2, 'só "Resumo de pauta" e o item "Votos Pendentes de Liberação"');
  assert.match(src, /Votos Pendentes de Liberação/);
});

test('ronda da sessão: diferença entre duas rondas', () => {
  const ctx = { self: {}, chrome: { runtime: { onMessage: { addListener() {} } } }, setTimeout };
  vm.createContext(ctx); vm.runInContext(ler('extensao/ronda-fundo.js'), ctx);
  const d = ctx.self.HeroRonda.diferenca;
  const P = n => ({ numero: n });
  const ant = { ok: true, lidoEm: '2026-12-11T15:30:00Z', semVoto: [P('A'), P('B')], pendentes: [P('C'), P('D')], liberados: [P('E')] };
  const atual = { ok: true, semVoto: [P('B')], pendentes: [P('A'), P('E')], liberados: [P('C')] };
  const r = d(ant, atual);
  assert.deepEqual([...r.novosComVoto], ['A']);
  assert.deepEqual([...r.novosLiberados], ['C']);
  assert.deepEqual([...r.liberacaoDesfeita], ['E']);
  assert.deepEqual([...r.saiuDaPauta], ['D']);
  assert.equal(d(null, atual), null, 'primeira ronda não tem comparação');
});
