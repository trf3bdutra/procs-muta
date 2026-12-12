/* HERO 0.83.13 · relatórios do Monitoramento: monta os dados de cada relatório, sem tela (testável em node).
   Fontes, pela ordem de confiança:
   1. a tarefa do PJe conferida processo a processo ("hero-ronda-tarefa:<data>": caixas Liberar relatório/voto/ementa);
   2. o Painel do magistrado ("hero-ronda:<id>": voto lançado, pendentes de liberação, retirados, mesa, sessão anterior);
   3. a pauta do aplicativo (/api/pauta?data=: servidor, revisor, datas de minuta, correção e liberação).
   Critério de liberado: a caixa "Liberar voto" marcada na tarefa. Sem leitura da tarefa, vale o painel; sem painel, o app. */
(function (raiz) {
  'use strict';

  function dig(v) { var d = String(v || '').replace(/\D/g, ''); return d.length === 20 ? d : ''; }
  function fmt(n) { var d = dig(n); return d ? d.slice(0, 7) + '-' + d.slice(7, 9) + '.' + d.slice(9, 13) + '.' + d[13] + '.' + d.slice(14, 16) + '.' + d.slice(16) : String(n || ''); }
  function porItem(a, b) { return (parseInt(a.item, 10) || 9e9) - (parseInt(b.item, 10) || 9e9); }
  function mapa(L, f) { var m = {}; (L || []).forEach(function (x) { var k = dig(typeof x === 'string' ? x : x && x.numero); if (k) m[k] = f ? f(x) : x; }); return m; }
  function contar(L, f) {
    var m = {}; L.forEach(function (x) { var k = f(x) || '–'; m[k] = (m[k] || 0) + 1; });
    return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
  }
  var SIGLA = [[/apela[cç][aã]o\s*\/\s*remessa|apelremnec/i, 'AC/RN'], [/apela[cç][aã]o c[ií]vel|^apciv/i, 'AC'], [/agravo de instrumento|^ai\b/i, 'AI'],
    [/remessa necess|^remnec/i, 'RN'], [/mandado de seguran/i, 'MS'], [/embargos de declara/i, 'ED'], [/agravo interno/i, 'AgInt']];
  function classe(i) {
    var c = String(i.classe || ''), s = c;
    for (var k = 0; k < SIGLA.length; k++) if (SIGLA[k][0].test(c)) { s = SIGLA[k][1]; break; }
    if (s === c) s = c.split(' - ')[0].trim() || c;
    var j = String(i.julgamento || '').trim(); if (!/[a-z]/i.test(j)) j = '';
    return j && !/^(ap|apela)/i.test(j) && s.indexOf(j) < 0 ? s + ' (' + j + ')' : s;
  }
  function linha(i) {
    return { item: String(i.item || ''), cnj: fmt(i.cnj), classe: classe(i), assunto: String(i.assunto || ''), servidor: String(i.servidor || '–') || '–',
      revisor: String(i.corretor || i.revisor || '–') || '–', resultado: String(i.resultado || ''), dataMinuta: i.dataMinuta || '', dataCorrecao: i.dataCorrecao || '',
      dataLiberacao: i.dataLiberacao || '', obs: String(i.obs || '') };
  }

  /* situação de cada processo da pauta quanto ao voto */
  function situacao(itens, tarefa, painel) {
    var T = tarefa && tarefa.ok ? mapa([].concat(tarefa.liberados || [], tarefa.parciais || [], tarefa.semLiberar || []), function (o) { return o; }) : null;
    var Tfora = tarefa && tarefa.ok ? mapa(tarefa.fora || []) : {};
    var P = painel && painel.ok && !painel.vazio ? painel : null;
    var Pret = P ? mapa(P.retirados) : {}, Pme = P ? mapa(P.mesa) : {}, Pad = P ? mapa(P.anterior) : {}, Plib = P ? mapa(P.liberados) : {}, Ppen = P ? mapa(P.pendentes) : {}, Psem = P ? mapa(P.semVoto) : {};
    /* processos do gabinete no painel que não estão na pauta do app (os apresentados em mesa costumam não estar) */
    var base = (itens || []).slice(), noApp = mapa(base.map(function (i) { return i.cnj; }));
    if (P) [].concat(P.liberados || [], P.pendentes || [], P.semVoto || []).forEach(function (d) {
      var k = dig(d.numero); if (!k || noApp[k]) return; noApp[k] = 1;
      base.push({ item: d.ordem || '', cnj: d.numero, classe: d.classe || '', assunto: d.assunto || '', servidor: '', corretor: '', foraDoApp: true });
    });
    return base.map(function (i) {
      var k = dig(i.cnj), l = linha(i), t = T && T[k];
      l.foraDoApp = !!i.foraDoApp;
      l.retirado = !!Pret[k]; l.mesa = !!Pme[k]; l.anterior = !!Pad[k];
      if (t) { l.liberado = !!t.voto; l.parcial = !!(t.rel || t.voto || t.ementa) && !(t.rel && t.voto && t.ementa); l.fonte = 'tarefa'; l.tarefa = t.tarefa || ''; }
      else if (P && (Plib[k] || Ppen[k] || Psem[k])) { l.liberado = !!Plib[k]; l.semVoto = !!Psem[k]; l.fonte = 'painel'; }
      else { l.liberado = !!l.dataLiberacao; l.fonte = 'app'; }
      if (T && Tfora[k] && !t) l.foraTarefa = true;
      return l;
    }).sort(porItem);
  }

  function situacaoVotos(o) {
    var L = situacao(o.itens, o.tarefa, o.painel);
    var ret = L.filter(function (l) { return l.retirado; }), pauta = L.filter(function (l) { return !l.retirado; });
    var lib = pauta.filter(function (l) { return l.liberado; }), nl = pauta.filter(function (l) { return !l.liberado; });
    return {
      tipo: 'votos', total: L.length, emPauta: pauta.length, liberados: lib.length, naoLiberados: nl, retirados: ret,
      mesa: pauta.filter(function (l) { return l.mesa; }), anterior: pauta.filter(function (l) { return l.anterior; }),
      pct: pauta.length ? Math.round(100 * lib.length / pauta.length) : 0,
      porRevisor: contar(nl, function (l) { return l.revisor; }), porServidor: contar(nl, function (l) { return l.servidor; }),
      semVoto: nl.filter(function (l) { return l.semVoto; }), parciais: pauta.filter(function (l) { return l.parcial; }),
      foraTarefa: pauta.filter(function (l) { return l.foraTarefa; }),
      fontes: fontes(L, o)
    };
  }

  function minutas(o) {
    var L = situacao(o.itens, o.tarefa, o.painel).filter(function (l) { return !l.retirado; });
    var semMin = L.filter(function (l) { return !l.dataMinuta && !l.liberado; });
    var semCor = L.filter(function (l) { return l.dataMinuta && !l.dataCorrecao && !l.liberado; });
    var semLib = L.filter(function (l) { return l.dataCorrecao && !l.liberado; });
    function grupo(campo, feito) {
      var m = {};
      L.forEach(function (l) { var k = l[campo] || '–', g = m[k] || (m[k] = { nome: k, total: 0, feitos: 0, pendentes: 0 }); g.total++; if (feito(l)) g.feitos++; else g.pendentes++; });
      return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.pendentes - a.pendentes || b.total - a.total || a.nome.localeCompare(b.nome); });
    }
    return {
      tipo: 'minutas', total: L.length,
      minutados: L.filter(function (l) { return l.dataMinuta || l.liberado; }).length,
      corrigidos: L.filter(function (l) { return l.dataCorrecao || l.liberado; }).length,
      liberados: L.filter(function (l) { return l.liberado; }).length,
      semMinuta: semMin, semCorrecao: semCor, semLiberacao: semLib,
      porServidor: grupo('servidor', function (l) { return l.dataMinuta || l.liberado; }),
      porRevisor: grupo('revisor', function (l) { return l.dataCorrecao || l.liberado; }),
      fontes: fontes(L, o)
    };
  }

  var ETAPA = [
    [/^\[Sessão( - ED)?\] Aguardando a sessão$/, 'aguardando', 'Ainda em "Aguardando a sessão"'],
    [/retirados e adiados/i, 'retirado', 'Retirados e adiados'],
    [/Lançar movimenta/i, 'movimentos', 'Lançar movimentações'],
    [/Assinar Inteiro Teor/i, 'assinar', 'Assinar inteiro teor']
  ];
  function acordaos(o) {
    var A = o.acordaos && o.acordaos.ok ? o.acordaos : null, onde = A ? A.onde || {} : {};
    var L = (o.itens || []).map(function (i) {
      var l = linha(i), w = onde[dig(i.cnj)];
      l.tarefaPje = w ? w.tarefa : ''; l.etapa = '';
      if (w) for (var k = 0; k < ETAPA.length; k++) if (ETAPA[k][0].test(w.tarefa)) { l.etapa = ETAPA[k][1]; break; }
      if (!l.etapa) l.etapa = A ? (w ? 'outra' : 'concluido') : 'sem-leitura';
      return l;
    }).sort(porItem);
    var g = function (e) { return L.filter(function (l) { return l.etapa === e; }); };
    return {
      tipo: 'acordaos', total: L.length, lido: !!A, lidoEm: A ? A.lidoEm : '',
      concluidos: g('concluido'), assinar: g('assinar'), movimentos: g('movimentos'), aguardando: g('aguardando'), retirados: g('retirado'), outra: g('outra'),
      porResultado: contar(L.filter(function (l) { return l.etapa !== 'retirado'; }), function (l) { return l.resultado || 'Sem resultado no app'; }),
      fontes: { acordaos: A ? A.lidoEm : '', app: o.lidoApp || '' }
    };
  }

  function fontes(L, o) {
    var n = { tarefa: 0, painel: 0, app: 0 }; L.forEach(function (l) { n[l.fonte] = (n[l.fonte] || 0) + 1; });
    return { n: n, tarefa: o.tarefa && o.tarefa.ok ? o.tarefa.lidoEm : '', painel: o.painel && o.painel.ok ? o.painel.lidoEm : '', app: o.lidoApp || '' };
  }

  /* 0.86.13 (pedido do gestor) · chegadas ao gabinete no período (dia, semana ou mês), no padrão dos relatórios do Monitoramento.
     Registros: os da extensão (storage 'muta-chegadas') e os do site (/api/pauta?chegadas=1), {k, em, urg, motivos[], tarefa, texto}.
     Dia no fuso de MS (UTC-4); o mesmo processo conta uma vez (o primeiro registro). */
  function diaMS(iso) { var t = Date.parse(iso); return isFinite(t) ? new Date(t - 4 * 3600e3).toISOString().slice(0, 10) : ''; }
  function periodo(per, ref) {
    var d = new Date((ref || diaMS(new Date().toISOString())) + 'T12:00:00Z'), ini, fim;
    if (per === 'mes') { ini = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); fim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); }
    else if (per === 'semana') { var w = (d.getUTCDay() + 6) % 7; ini = new Date(d.getTime() - w * 864e5); fim = new Date(ini.getTime() + 6 * 864e5); }
    else { ini = fim = d; }
    return { de: ini.toISOString().slice(0, 10), ate: fim.toISOString().slice(0, 10) };
  }
  var TAREFA_ENTRADA = /^\s*(recebidos da unidade|recebidos com (ed|embargos)|triagem de gabinete|analisar tipo de decis)/i; /* faixa "Entrada" do Mapa de tarefas da Enciclopédia (0.86.21) */
  function chegadas(o) {
    var P = periodo(o.per, o.ref), m = {};
    (o.registros || []).forEach(function (x) { var k = dig(x.k || x.cnj), d = x.dia || diaMS(x.em); if (!k || !d || d < P.de || d > P.ate || (x.tarefa && !TAREFA_ENTRADA.test(x.tarefa))) return; if (!m[k] || String(x.em) < String(m[k].em)) m[k] = { k: k, cnj: fmt(k), em: x.em, dia: d, urg: !!x.urg, motivos: x.motivos || [], tarefa: x.tarefa || '', texto: x.texto || '' }; });
    var L = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return (b.urg - a.urg) || String(a.em).localeCompare(String(b.em)); });
    var dias = [], t = Date.parse(P.de + 'T12:00:00Z'), fim = Date.parse(P.ate + 'T12:00:00Z');
    for (; t <= fim; t += 864e5) { var d = new Date(t).toISOString().slice(0, 10), dl = L.filter(function (x) { return x.dia === d; }); dias.push([d, dl.length, dl.filter(function (x) { return x.urg; }).length]); }
    var M = []; L.forEach(function (x) { (x.motivos || []).forEach(function (mt) { M.push({ m: mt }); }); });
    return { tipo: 'chegadas', de: P.de, ate: P.ate, total: L.length, urgentes: L.filter(function (x) { return x.urg; }), demais: L.filter(function (x) { return !x.urg; }), porDia: dias,
      porTarefa: contar(L, function (x) { return x.tarefa || 'Tarefa não informada'; }), porMotivo: contar(M, function (x) { return x.m; }) };
  }

  var API = { situacaoVotos: situacaoVotos, minutas: minutas, acordaos: acordaos, chegadas: chegadas, periodo: periodo, TAREFA_ENTRADA: TAREFA_ENTRADA, situacao: situacao, classe: classe, fmt: fmt, dig: dig, contar: contar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.HeroRelDados = API;
})(typeof self !== 'undefined' ? self : this);
