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

/* 0.83 · Monitoramento em duas vistas: Chegadas | Pautas; as pautas ativas do app, cada uma ligada à sessão do PJe */
test('Monitoramento › Pautas: pautas ativas do app e ligação com a sessão do PJe', async () => {
  const host = { hidden: false, innerHTML: '', addEventListener() {}, querySelector() { return null; } };
  const hoje = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10), mais = n => new Date(Date.parse(hoje) + n * 864e5).toISOString().slice(0, 10);
  /* datas relativas a hoje (antes fixas em 2027-01-29 e 2027-02-12, que só valiam no dia em que o teste foi escrito) */
  const ST = { 'hero-ronda-vinculos': { [mais(49)]: '7001' }, 'hero-ronda-sessoes': { 5240: { id: '5240', data: mais(63), visto: 1 } } };
  const ctx = {
    document: { getElementById: id => id === 'ronda-app' ? host : null, addEventListener() {}, dispatchEvent() {} }, CustomEvent: function () {},
    chrome: { runtime: {}, storage: { local: { get: () => Promise.resolve(ST), set: () => Promise.resolve() }, onChanged: { addListener() {} } } },
    MutaPerfil: { monitor: () => true },
    MutaSessao: { estado: () => ({ estado: 'on' }), api: () => Promise.resolve({
      sessoes: [{ date: mais(-7), pauta: true, processos: 150 }, { date: hoje, pauta: true, processos: 179, numeroPje: '5123' }, { date: mais(49), pauta: true, previa: 12 }, { date: mais(60), pauta: false }],
      futuras: [{ date: mais(63), processos: 31, publicada: false }, { date: mais(70), processos: 0, previa: 0, publicada: false }] }) }
  };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(ler('extensao/ronda.js'), ctx);
  await ctx.MutaRonda.abrir();
  const A = ctx.MutaRonda.ativas();
  assert.deepEqual([...A.map(s => s.date)], [hoje, mais(49), mais(63)], 'de hoje em diante, com pauta ou prévia; não publicadas do gestor entram');
  assert.equal(A[2].naoPublicada, true);
  assert.deepEqual({ ...ctx.MutaRonda.vinculo(A[0]) }, { id: '5123', origem: 'app' }, 'o id gravado na pauta vale primeiro');
  assert.deepEqual({ ...ctx.MutaRonda.vinculo(A[1]) }, { id: '7001', origem: 'local' });
  assert.deepEqual({ ...ctx.MutaRonda.vinculo(A[2]) }, { id: '5240', origem: 'visto' }, 'sessão aberta no Painel do magistrado com a mesma data');
  assert.match(host.innerHTML, /Pauta atual/); assert.match(host.innerHTML, /Outras pautas ativas/);
  const mon = ler('extensao/monitor.js');
  /* 0.83.6: o Monitoramento mostra só as pautas; as Chegadas vão para a Comunicação (#hn-cheg-slot em gestao.js) */
  assert.match(mon, /Recém-chegados ao gabinete/); assert.match(mon, /hn-ind/); assert.match(ler('extensao/gestao.js'), /hn-cheg-slot/);
  assert.match(ler('extensao/ronda.js'), /Abaixo, a última ronda/);
  const api = ler('apoio/ex-officio/api/sessoes.js');
  assert.match(api, /if \(req\.query\.pje\)/); assert.match(api, /!L\.gestor\(u\) && !ac\.monitoramento/);
  assert.equal((api.match(/numeroPje: s\.numeroPje \|\| ''/g) || []).length, 2, 'publicadas e futuras levam o id do PJe');
});

/* 0.83 · notificações unificadas: a mesma lista e o mesmo "lido" no sino do app, na aba Notificações da HERO e nos avisos do Chrome */
test('Notificações: uma lista e um lido no app e na extensão', () => {
  const api = ler('apoio/ex-officio/api/notificacoes.js'), app = ler('apoio/ex-officio/index.html'), g = ler('extensao/gestao.js'), f = ler('extensao/fundo.js');
  assert.match(api, /req\.query\.lida/); assert.match(api, /CMT\.gravarLeitura\(u, ch\)/); assert.match(api, /lidas: lidas\.filter\(k => chaves\.has\(k\)\)/);
  assert.match(api, /e\.id \+ '\|' \+ e\.time/);
  assert.match(app, /function ntChave\(e\)\{return e\.id\+'\|'\+e\.time;\}/); assert.match(app, /api\('\/api\/notificacoes\?lida=1'/);
  assert.match(g, /ses\.api\('\/api\/notificacoes'\)/); assert.match(g, /ses\.api\('\/api\/notificacoes\?lida=1'/);
  assert.match(g, /function chaveLida\(n\)\{return String\(n\.id/, 'a chave da extensão é a mesma do app: <id>|<time>');
  assert.match(g, /<b>Para deliberar<\/b>/); ['Dúvidas e solicitações', 'Decisões terminativas para assinar e votos para liberar', 'Decisões interlocutórias e despachos'].forEach(t => assert.ok(g.includes("'" + t + "'"), t)); assert.doesNotMatch(g, /data-gx="relatorio"|function relatorio/); assert.doesNotMatch(g, /Abrir o mesmo quadro no Ex Officio/, "0.84.2: sem o atalho do quadro do Ex Officio"); assert.match(g, /class="dq-ic pri" data-gx="nova"/);
  assert.match(f, /lidas\[e\.id \+ '\|' \+ e\.time\]/);
});

/* 0.83.7 · 2ª frente: caixas de liberação na tarefa Aguardando a sessão, só leitura */
test('ronda 0.83.7: frente da tarefa só lê as caixas de liberação', () => {
  const f = ler('extensao/ronda-fundo.js'), r = ler('extensao/ronda.js');
  assert.match(f, /\[Sessão\] Aguardando a sessão/); assert.match(f, /checkLiberarRelatorio\$/); assert.match(f, /checkLiberarVoto\$/); assert.match(f, /checkLiberarEmenta\$/);
  assert.match(f, /movimentar\.seam\?idProcesso=/);
  assert.doesNotMatch(f.slice(f.indexOf('function rondarTarefa')), /method: 'POST'[^\n]*movimentar|\.click\(\)|checked = true/);
  assert.match(r, /data-rd="rondar2:/); assert.match(r, /hero-ronda-tarefa/);
});

test('ronda 0.83.8: andamento ao vivo', () => {
  const f = ler('extensao/ronda-fundo.js'), r = ler('extensao/ronda.js'), l = ler('extensao/ronda-sessao.js');
  assert.match(f, /hero-ronda-tarefa-item/); assert.match(f, /hero-ronda-tarefa-ini/); assert.match(l, /hero-ronda-prog/);
  assert.match(r, /R\.parcial\[m\.data\]\.itens\.push/); assert.match(r, /Lendo na tarefa/);
});

/* 0.83.9 · Para deliberar: o pronunciamento separa as terminativas das interlocutórias e despachos; votos corrigidos da próxima pauta */
test('Comunicação › Para deliberar em três grupos', () => {
  const src = ler('extensao/gestao.js');
  const f = new Function(src.match(/function grupoAto\(t\)\{[^\n]*\}/)[0] + '; return grupoAto;')();
  assert.equal(f('Decisão interlocutória'), 'inter'); assert.equal(f('Despacho'), 'inter'); assert.equal(f('Decisão de urgência'), 'inter');
  ['Decisão monocrática (art. 932)', 'Decisão de admissibilidade', 'Juízo de retratação', 'Homologação / extinção', ''].forEach(t => assert.equal(f(t), 'term', t));
  assert.match(src, /it\.etapa==='corrigido'/); assert.match(src, /post\(\{ acao: 'liberar', cnj: cnj, sessao: sessao \}\)/);
  /* 0.84.1: Para deliberar e Recém-chegados saíram das Notificações; o Para deliberar fica no alto do Gabinete */
  assert.doesNotMatch(src, /hn-cheg-slot"><\/div>'/); assert.match(src, /function paraDeliberarHtml\(\)/);
  /* 0.86.3: o Para deliberar saiu do Gabinete; as decisões vão à subaba Decisões e dúvidas e votos, à Pautas */
  const pg = ler('extensao/painel-gabinete.js'); assert.doesNotMatch(pg, /MutaGestao\.paraDeliberarHtml\(\)/); assert.match(pg, /decisoesHtml\(\)/); assert.match(ler('extensao/monitor.js'), /pautaDelibHtml\(\)/);
});
test('0.83.10: minuta do acórdão lida dos Autos digitais › Documentos, só leitura', () => {
  const c = ler('extensao/conteudo-pje.js'), e = ler('extensao/editor.js'), p = ler('extensao/pje.js'), cmp = ler('extensao/comparar.js');
  assert.match(c, /muta-minutas-autos/); assert.match(c, /ainda n\[ãa\]o juntado/); assert.match(c, /#bdInnerContent/);
  assert.match(p, /lerMinutasAutos/); assert.match(e, /deAutos: deAutos/); assert.match(e, /E\.colado \|\| E\.autos/); assert.match(cmp, /data-c="lerAutos"/);
});
test('0.83.11: liberação registrada sozinha com as caixas do editor todas marcadas', () => {
  const g = ler('extensao/gabinete.js');
  assert.match(g, /function autoLiberacao\(\)/); assert.match(g, /l\.ok!==l\.tot/); assert.match(g, /destino\(\)==='monocratica'/);
  assert.match(g, /marcar\('producao\.LIBERADO','Sim'\);marcar\('producao\.Data da Liberação',hojeIso\(\)\)/);
  assert.match(g, /addEventListener\('muta:pje'/);
});
test('0.83.12: ronda integrada às etapas do Controle de pauta (só registra a liberação)', () => {
  const r = ler('extensao/ronda.js');
  assert.match(r, /function integrar\(date\)/);
  assert.match(r, /acao: 'liberar', cnj: i\.cnj, sessao: date/);
  assert.match(r, /lib\[digitos20\(i\.cnj\)\] && !i\.dataLiberacao/, 'só o que ainda não tem liberação no app');
  assert.doesNotMatch(r, /desfazer: *true/, 'a ronda nunca desfaz liberação');
  assert.match(r, /return integrar\(date\)/); assert.match(r, /if \(s\) return integrar\(s\.date\)/);
  assert.match(r, /Liberados no app, sem liberar no PJe/);
});

/* 0.83.12 · Monitoramento em duas abas: Chegadas (tarefas e triagem) | Pautas (deliberações e estado de cada voto) */
test('Monitoramento: abas Chegadas e Pautas; estado de cada voto app × PJe', () => {
  const mon = ler('extensao/monitor.js'), r = ler('extensao/ronda.js'), g = ler('extensao/gestao.js'), css = ler('extensao/hero-design.css');
  /* 0.83.17: Chegadas e Pauta são botões do cabeçalho (#tu-mon), com o seletor da sessão no botão Pauta */
  assert.match(mon, /data-tu-mon="chegadas"/); assert.match(mon, /data-tu-mon="pautas"/); assert.match(mon, /data-tu-ref aria-label="Sessão da pauta"/);
  assert.match(mon, /Tarefas de chegada/); assert.match(mon, /Triagem das chegadas · inteiro teor, categorização e ficha/);
  assert.match(mon, /\/api\/pauta\?fichas='/); assert.match(mon, /'Deliberações'|>Deliberações</); assert.match(mon, />Solicitações</);
  ['Retirada', 'Adiamento', 'Inclusão', 'Dúvidas', 'Sust. oral', 'Videoconf.', 'Preferência'].forEach(t => assert.ok(mon.includes("'" + t + "'"), t));
  assert.match(mon, /radar\.id = 'mon-radar'/); assert.match(r, /function radar\(\)/);
  assert.match(mon, /compactoHtml: compactoHtml/); assert.match(g, /MutaMonitor\.compactoHtml\(\)/); assert.doesNotMatch(g, /MON_APP/);
  assert.match(css, /#panel-mon\[data-mon=pautas\] #mon-app\{display:none!important\}/);
  assert.match(ler('apoio/ex-officio/api/_ficha.js'), /inteiroTeor: \(r\.origem \|\| \{\}\)\['Autos - Inteiro teor'\]/);
  assert.match(r, /function estadoHtml\(s\)/); assert.match(r, /\(pj === 'com voto' \|\| pj === 'liberado'\) && !it\.dataMinuta/, 'a tabela só grava a minuta; a liberação é do integrar()');
  assert.match(r, /ses\(\)\.api\('\/api\/pauta\?data=' \+ encodeURIComponent\(d\), \{ method: 'POST'/);
  assert.match(r, /liberado no app e sem voto no PJe/);
});

/* 0.83.13 · Produção: Conformidade nas duas subabas; a faixa do pé dividida com Indicar dúvida e Encaminhar revisão,
   cada um com o seu painel fora da Conformidade; solicitações ficam nas sinalizações */
test('Produção: Conformidade em Revisão e Gerador; Indicar dúvida e Encaminhar revisão na mesma faixa, fora do painel', () => {
  const c = ler('extensao/conformidade.js'), css = ler('extensao/hero-design.css');
  assert.doesNotMatch(css, /#panel-min\.cor-ger #min-conf\{display:none/);
  assert.match(c, /function faixaAcoes\(\)/); assert.match(c, /var FAIXA_ACOES = false;/, '0.83.23: as ações saíram da faixa (vão às Etapas)');
  assert.doesNotMatch(c.slice(c.indexOf('function faixaAcoes'), c.indexOf('function pop()')), /'sol'|Pedido de retirada/, 'solicitação não fica na faixa');
  assert.match(c, /p\.id = 'cf-acao-pop'/); assert.match(c, /w\.parentNode\.insertBefore\(p, w\)/, 'painel da ação fora da Conformidade');
  assert.match(c, /if \(K\.acao\) rodape\(false\)/, 'abrir a ação fecha a Conformidade');
  assert.ok(c.includes("(t === 'duvida' ? 'Dúvida · ' :"), 'dúvida com o número no título'); assert.match(c, /ss\.api\('\/api\/pendencias', \{ method: 'POST'/);
  assert.doesNotMatch(c, /comandoRevisao\(caixa, r\.itens\)/);
});

/* 0.83.14 · Comunicação na pílula do cabeçalho (0.87: Diligências junto dela; rodapé por modo);
   seletor da pauta de referência na aba Pautas, com o atalho para o Controle de pauta do Ex Officio */
test('Cabeçalho e rodapé da HERO; pauta de referência no Monitoramento', () => {
  const g = ler('extensao/gestao.js'), gb = ler('extensao/gabinete.js'), mon = ler('extensao/monitor.js'), r = ler('extensao/ronda.js');
  /* 0.89.0: rodapé em dois grupos — Processo (Prontuário, Autos, Correção, Repertório) e Gabinete (Calendário, Deliberações,
     Diligências); o Monitoramento vira ícone no cabeçalho, depois do sino */
  assert.match(g, /\(des\?\['tab-pront','tab-acd','tab-autos','tab-min','tab-acervo'\]:\['tab-pront','tab-autos','tab-min','tab-acervo'\]\)\.forEach\(function\(id\)\{var b=\$\(id\);if\(b&&\(b\.parentNode!==gP/, 'grupo Processo (no Desembargador, com o Monitor)');
  assert.match(g, /\(des\?\['tab-gab','tab-cl','tab-dil','tab-urgd'\]:\['tab-gab','tab-cl','tab-dil','tab-urgd','tab-acd'\]\)\.forEach\(function\(id\)\{var b=\$\(id\);if\(b&&\(b\.parentNode!==gG/, 'grupo Gabinete, com as Diligências');
  assert.match(g, /tm\.classList\.add\('tu-mon'\)/, 'Monitoramento no cabeçalho');
  assert.match(g, /function modo\(m\)/); assert.match(gb, /if\(monNoTopo&&on\)utils\.appendChild\(monBtn\)/); assert.match(g, /pa\.hidden=!q\.on\|\|mon/, 'quem vê o Monitoramento não tem o botão Pauta');
  assert.match(g, /document\.querySelector\('#tu-main \.hero-header-utilities'\)/); assert.match(gb, /if\(comBtn&&on\)utils\.appendChild\(comBtn\)/);
  assert.match(mon, /https:\/\/www\.gabinete-cmt\.com\/#controle:' \+ esc\(ref\)/);
  assert.doesNotMatch(mon, /localStorage\.getItem\('hero-mon-ref'\)/, 'a pauta de referência começa sempre na próxima');
  assert.match(g, /MutaMonitor\.cabecalho\(\)/); assert.match(g, /function comPop\(s\)/); assert.match(ler('extensao/prontuario.js'), /NOMES\[i\]==='del'&&!comCompleta&&window\.MutaGestao&&MutaGestao\.comPop/);
  assert.match(r, /function refDe\(A\)/); assert.match(r, /'Pauta de referência'/);
});

/* 0.83.16 · o painel universal (o que a extensão abre) não pode esconder as Diligências do rodapé */
test('Painel universal: Diligências visíveis no rodapé', () => {
  const u = ler('scripts/extensao/previa/universal-layout.css');
  assert.doesNotMatch(u, /#pv-nav-main #tab-dil[^{]*\{display:none/);
});

/* 0.83.18 · Deliberações e Solicitações em cartões; o balão conta as pendentes (0.83.21: cartões no padrão MutaCartao) */
test('Monitoramento › Pauta: deliberações e solicitações em cartões; balão das Notificações conta as pendentes', () => {
  const mon = ler('extensao/monitor.js'), g = ler('extensao/gestao.js');
  assert.match(mon, /function cartaoDelib\(x, ROT\)/); assert.match(mon, /'<ol class="mdk-l">'/);
  assert.doesNotMatch(mon.slice(mon.indexOf('function cartaoDelib'), mon.indexOf('function cartaoDelib') + 3000), /data-pa=|data-gx-dec|deferir/i, 'o cartão só mostra; as ações seguem na lista completa');
  assert.match(mon, /delibPendentes: function/); assert.match(g, /MutaMonitor\.delibPendentes\(\)/); assert.match(g, /'hero:delib'/);
});

/* 0.83.21/0.83.22 · um só cartão (padrão da notificação): ícone em caixa, etiqueta do tipo, título, quem · número · data; número copia e o ícone abre */
test('Cartão único para deliberações, solicitações, decisões e notificações; número copia e o ícone abre o processo', () => {
  const m = ler('extensao/monitor.js'), g = ler('extensao/gestao.js'), css = ler('extensao/hero-design.css');
  assert.match(g, /function hc\(o\)/); assert.match(g, /window\.MutaCartao=\{hc:hc/);
  assert.ok(g.includes('data-hc-cp="') && g.includes('data-hc-ab="'), 'número copia; ícone abre');
  assert.match(g, /navigator\.clipboard\.writeText\(n\)/); assert.match(g, /BR\.abrirProcesso\(b\.dataset\.hcAb\)/);
  assert.match(g, /p: 'ped', k: ret \? 'ret' : 'adi'/); assert.match(g, /p: 'dec', k: 'duv'/); assert.match(g, /p: 'dec', k: 'ass'/); assert.match(g, /p:'dec',k:'lib'/);
  assert.match(g, /return hc\(\{p:'not',k:kk,tag:tag/, 'as notificações usam o mesmo cartão');
  assert.match(m, /pad = 'sol'/); assert.match(m, /pad = 'ped'/); assert.match(m, /C\.hc\(\{ p: pad/);
  ['ret', 'adi', 'inc', 'so', 'vid', 'pref', 'duv', 'ass', 'lib'].forEach(k => assert.match(css, new RegExp('\\.hc\\.hc-' + k + '\\{--k:')));
  assert.match(css, /\.hc \.hc-tg\{[^}]*text-transform:uppercase/); assert.match(css, /\.hc \.hc-ic\{[^}]*border:1px solid/);
  /* o tipo muda só a cor: nenhuma família tem moldura própria */
  assert.doesNotMatch(css, /\.hc\.hc-(ped|sol|dec)\{/);
});

/* 0.83.20 · trilha só onde há devolutiva: na decisão a assinar e no voto a liberar */
test('Trilha das etapas só na decisão a assinar e no voto a liberar (fora de Deliberações e Solicitações)', () => {
  const m = ler('extensao/monitor.js'), g = ler('extensao/gestao.js');
  assert.ok(!m.slice(m.indexOf('function cartaoDelib'), m.indexOf('function cartaoDelib') + 3000).includes('mdk-stp'), 'Deliberações e Solicitações sem a trilha');
  assert.match(g, /function trilha\(dm,dc,dl,ult\)/); assert.match(g, /trilha\(a\.dataMinuta, a\.dataCorrecao, a\.desde, 'a'\)/);
  assert.match(g, /trilha\(it\.dataMinuta,it\.dataCorrecao,'','l'\)/); assert.match(g, /formDev\(it\.cnj,\[it\.servidor,it\.corretor\],it\.sessao\)/);
  assert.match(g, /sessao: f\.getAttribute\('data-ses'\) \|\| ''/);
});

/* 0.83.23 · Etapas do prontuário: ao corretor, encaminhar revisão, indicar dúvida e devolutiva da revisão em botões redondos entre Minuta e Correção */
test('Etapas do prontuário: dúvida entre Minuta e Correção (registrar a Minuta abre a revisão); devolutiva entre Correção e Liberação', () => {
  assert.match(ler('extensao/gabinete.js'), /if\(x\.ic==='min'\)\{G\.hpAc='rev'/, 'registrar a minuta abre o encaminhamento da revisão');
  const g = ler('extensao/gabinete.js'), c = ler('extensao/conformidade.js'), css = ler('extensao/hero-design.css');
  assert.match(g, /x\.ic==='min'\?hpAcoes\('mc'\)/); assert.match(g, /x\.ic==='rev'\?hpAcoes\('cl'\)/);
  assert.ok(!g.includes("'nota','Ao corretor"), 'sem o ao corretor (o recado fica nas anotações)');
  ["'rev','Encaminhar revisão'", "'duv','Dúvida ou indicação", "'dev','Devolutiva da revisão'"].forEach(k => assert.ok(g.includes(k), k));
  assert.doesNotMatch(g, /\['producao','Rev - Nota de atenção','Ao corretor'\]\]\)\]\]/, 'ao corretor saiu do Julgamento');
  assert.match(g, /caixa\.innerHTML=hpRender\(st0\);hpAcMonta\(\);/); assert.match(g, /CF\.acaoEm\(k,w,/);
  assert.match(c, /acaoEm: function \(k, host, fim, info\)/); assert.match(c, /'Devolutiva da revisão · ' \+ c\.cnj/);
  assert.match(css, /#gab \.hp-ac\{[^}]*border-radius:50%/);
});
