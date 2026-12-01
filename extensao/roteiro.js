/* Muta · Prontuário › Roteiro (0.13)
   Modo alternativo da triagem: os passos de conferência do tipo de julgamento (Padrão Muta 2 — roteiro-mestre e roteiros
   por espécie), na ordem em que se triagem o processo. Cada passo mostra só os campos da ficha que lhe dizem respeito
   (os mesmos do modo Triagem: o que se grava num aparece no outro) e um estado:
     ✓ conferido · ! alerta · ○ a conferir · — não se aplica.
   O estado sai dos campos (ex.: Tempestividade = Tempestivo) e dos alertas da leitura dos autos; passo sem campo na ficha
   tem "Conferi", guardado só neste navegador.
   O tipo vem da espécie, do tipo de julgamento, da classe e da tarefa do PJe; os botões no topo trocam ou somam tipos. */
(function () {
  'use strict';
  var S = function (v) { return v == null ? '' : String(v).trim(); };
  var N = function (v) { return S(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  var esc = function (s) { return S(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  var TIPOS = [['ap', 'Apelação'], ['rn', 'Remessa necessária'], ['ai', 'Agravo de instrumento'], ['ms', 'Mandado de segurança'], ['ed', 'Embargos de declaração'], ['agint', 'Agravo interno'], ['ret', 'Juízo de retratação']];
  var FASES = [['rec', 'Recurso'], ['adm', 'Admissibilidade'], ['mp', 'Ministério Público'], ['pre', 'Preliminares e prejudiciais'], ['gab', 'Mídias e etiquetas'], ['mer', 'Mérito'], ['enc', 'Encaminhamento']];
  var OK_PREPARO = /^(comprovado|justica gratuita|isento|assistencia da dpu|nao se aplica)/, AL_PREPARO = /^(recolhido sem comprovante|recolhido a menor|recolhido apos|nao recolhido)/;

  /* passos: tipos ('*' = todos), campos [seção, chave, rótulo?, condição?], estado(ctx) e dica curta do Padrão Muta */
  /* campos de documento (moram em Autos › Peças e documentos): no Roteiro, só indicação quando já preenchidos; vazios, preenchíveis aqui */
  var DOC_RT = { 'origem.Sentença - ID': 1, 'origem.Sentença - Data': 1, 'origem.Sentença - Resultado': 1, 'triagem.Impugnada - ID': 1, 'triagem.Impugnada - Data': 1, 'triagem.Impugnada - Síntese': 1,
    'triagem.Impugnada - Órgão': 1, 'triagem.Impugnada - Relator': 1, 'triagem.ID do Parecer MPF': 1, 'triagem.MPF - Data': 1, 'triagem.Parecer - Sentido': 1, 'triagem.Parecer - Sentido (outro)': 1,
    'triagem.MPF - Info adicional': 1, 'triagem.ID da Procuração': 1, 'triagem.Procurações': 1, 'producao.Acórdão - ID': 1 };
  /* 0.46: mérito e encaminhamento saíram do Roteiro e foram para a 2ª seta do cartão do processo (gabinete.js › merEnc) */
  var NO_CARTAO = { mer: 1, enc: 1 };
  var ADM_EDIT={'triagem.ID da Procuração':1,'triagem.Procurações':1};
  function admEditavel(id){return !!ADM_EDIT[id];}
  function admEstado(c,k,ok,al){var v=N(c.v('triagem',k));return ok.test(v)?'ok':al.test(v)?'al':'pend';}
  function juntarEstados(a){return a.indexOf('al')>=0?'al':a.every(function(x){return x==='ok';})?'ok':'pend';}
  /* 0.54: a identificação da decisão recorrida/impugnada saiu do Roteiro de triagem e mora no Roteiro de produção (gabinete.js › camposCaso) */
  var FORA_TRIAGEM = { decisao: 1, impugnada: 1 };
  var PASSOS = [
    { id: 'decisao', f: 'rec', t: 'Decisão recorrida identificada', tipos: ['ap', 'rn', 'ms'],
      campos: [['origem', 'Sentença - ID', 'ID da sentença'], ['origem', 'Sentença - Data', 'Data da sentença'], ['origem', 'Sentença - Resultado', 'Resultado']],
      estado: function (c) { return c.v('origem', 'Sentença - ID') ? 'ok' : 'pend'; },
      dica: 'O fundamento decisivo da sentença é o alvo do recurso e a régua da dialeticidade.' },
    { id: 'impugnada', f: 'rec', t: 'Decisão impugnada identificada', tipos: ['ai', 'agint', 'ed', 'ret'],
      campos: [['triagem', 'Impugnada - ID', 'ID'], ['triagem', 'Impugnada - Data', 'Data'], ['triagem', 'Impugnada - Síntese', 'Síntese / ementa']],
      mais: [['triagem', 'Padrão - Espécie', 'Espécie'], ['triagem', 'Impugnada - Órgão', 'Órgão julgador'], ['triagem', 'Impugnada - Relator', 'Relator(a)']],
      estado: function (c) { return c.v('triagem', 'Impugnada - ID') ? 'ok' : 'pend'; },
      dica: 'ED: transcrever a ementa embargada no relatório. AgInt: indicar a decisão agravada e o recurso de origem.' },
    { id: 'prolator', f: 'rec', t: 'Decisão da Turma Regional de MS?', tipos: ['ed', 'agint'],
      campos: [['triagem', 'Impugnada - Órgão', 'Órgão julgador'], ['triagem', 'Impugnada - Relator', 'Relator(a)']],
      estado: function (c) { var o = N(c.v('triagem', 'Impugnada - Órgão')); if (c.alerta(/orgao prolator|outra turma/)) return 'al'; if (!o) return 'pend'; return /regional|mato grosso do sul|trgms/.test(o) ? 'ok' : 'al'; },
      dica: 'Acórdão ou decisão de outra Turma, anterior à redistribuição, volta ao órgão prolator. Conferir a certidão de julgamento antes de minutar (orientação do Relator, 19/11/2026).' },
    { id: 'tempest', f: 'adm', t: 'Tempestividade', tipos: '*', nao: ['rn'],
      campos: [['triagem', 'Tempestividade por recurso'], ['triagem', 'Tempestividade'], ['triagem', 'Tempest - Publicação', 'Intimação / publicação', 'calc'], ['triagem', 'Tempest - Protocolo', 'Protocolo', 'calc'], ['triagem', 'Tempest - Prazo legal', 'Prazo (dias úteis)', 'calc'], ['triagem', 'Tempest - Dobro', 'Contagem', 'calc'], ['triagem', 'Tempest - Suspensões', 'Suspensões', 'calc'], ['triagem', 'Tempest - Meio', 'Meio de intimação', 'calc'], ['triagem', 'Tempest - Disponibilização', 'Disponibilização no DJEN', 'calc'], ['triagem', 'Tempest - Envio', 'Envio pelo portal', 'calc'], ['triagem', 'Tempest - Ciência', 'Ciência registrada', 'calc'], ['triagem', 'Tempest - Hora protocolo', 'Hora do protocolo', 'calc'], ['triagem', 'Tempest - Limite PJe', 'Limite previsto pelo PJe', 'calc']],
      mais: [['triagem','Admissibilidade - Observação']],
      estado: function (c) { return c.tempestividade(); },
      dica: function (c) { return 'Dias úteis (artigo 219 do CPC), em dobro para a Fazenda (artigo 183). ' + (c.tem('ed') ? 'ED: 5 dias.' : c.tem('ai') || c.tem('agint') ? 'AI e AgInt: 15 dias.' : 'Apelação: 15 dias.'); } },
    { id: 'preparo', f: 'adm', t: 'Preparo', tipos: ['ap', 'ai', 'ms'],
      campos: [['triagem', 'Preparo'], ['triagem', 'AJG', 'Gratuidade (AJG)', function (c) { return /gratuit/.test(N(c.v('triagem', 'Preparo'))); }]],
      estado: function (c) { var v = N(c.v('triagem', 'Preparo')); return OK_PREPARO.test(v) ? 'ok' : AL_PREPARO.test(v) ? 'al' : 'pend'; },
      dica: 'Pix ou cartão só com o comprovante do Tesouro (PagTesouro, "Pagamento realizado com sucesso"); comprovante do banco não basta: intimar uma vez (artigo 1.007, § 4º, do CPC).' },
    { id: 'repres', f: 'adm', t: 'Representação processual', tipos: '*', nao: ['rn'],
      campos: [['triagem', 'Representação'], ['triagem', 'ID da Procuração', 'ID da procuração', function (c) { return !/^dispensada/.test(N(c.v('triagem', 'Representação'))); }]],
      mais: [['triagem', 'DPU (controle)', 'DPU'], ['triagem', 'Procurações'], ['triagem', 'Observação da Representação', 'Observação da representação'], ['triagem', 'Impedimento / Suspeição', 'Impedimento ou suspeição'], ['triagem', 'Observação do Impedimento', 'Observação do impedimento'], ['triagem', 'Regularidade'], ['triagem', 'Regularidade Manual', 'Regularidade · observação']],
      estado: function (c) { var v = N(c.v('triagem', 'Representação')); return /^regular|^dispensada/.test(v) ? 'ok' : /^irregular/.test(v) ? 'al' : 'pend'; } },
    { id: 'reexame', f: 'adm', t: 'Sentença sujeita ao reexame?', tipos: ['rn'],
      campos: [['triagem','Reexame - Cabimento'],['triagem','Reexame - Fundamento']],
      estado:function(c){return admEstado(c,'Reexame - Cabimento',/^cabivel$/,/^dispensada$|^incabivel$/);},
      dica: 'Hipóteses e dispensas do artigo 496 do CPC; previdenciário abaixo do limite do § 3º, I: dispensada (Tema 1.081/STJ). Sem agravar a Fazenda (Súmula 45/STJ).' },
    { id: 'cabimento', f: 'adm', t: 'Cabimento e instrução do agravo', tipos: ['ai'],
      campos: [['triagem','Cabimento recursal'],['triagem','Instrução recursal']],
      mais: [['triagem','Cabimento - Fundamento'],['triagem','Instrução - Pendências']],
      estado:function(c){return juntarEstados([admEstado(c,'Cabimento recursal',/^cabivel$|^nao se aplica$/,/^incabivel$/),admEstado(c,'Instrução recursal',/^regular$|^nao se aplica$/,/^incompleta|^irregular/)]);},
      dica: 'Rol do artigo 1.015 do CPC ou urgência (taxatividade mitigada, Tema 988/STJ); peças do artigo 1.017.' },
    { id: 'vicios', f: 'adm', t: 'Vícios apontados nos embargos', tipos: ['ed'],
      campos: [['triagem', 'ED - Vício', 'Vício(s) apontado(s)'], ['triagem', 'ED - Ponto', 'Ponto dos embargos']],
      mais: [['producao', 'Acórdão - ID', 'ID do acórdão embargado'], ['producao', 'Acórdão - Assinado', 'Acórdão assinado'], ['producao', 'Acórdão - Publicado', 'Acórdão publicado'], ['producao', 'Acórdão - Data da publicação', 'Data da publicação'], ['producao', 'Acórdão - ED opostos', 'Embargos opostos'], ['producao', 'Acórdão - Trânsito', 'Trânsito em julgado']],
      estado: function (c) { return c.v('triagem', 'ED - Vício') ? 'ok' : 'pend'; },
      dica: 'Omissão, contradição, obscuridade ou erro material (artigo 1.022 do CPC). Rediscussão do mérito não é omissão.' },
    { id: 'impug', f: 'adm', t: 'Impugnação específica da decisão agravada', tipos: ['agint'],
      campos: [['triagem','AgInt - Impugnação específica'],['triagem', 'AgInt - Fundamentos', 'Fundamentos do agravo interno']],
      estado:function(c){return admEstado(c,'AgInt - Impugnação específica',/^presente$/,/^ausente$|^parcial$/);},
      dica: 'Artigo 1.021, § 1º, do CPC; Súmula 182/STJ. Distinção genérica atrai a multa de 1% (Tema 1.201/STJ).' },
    { id: 'dialet', f: 'adm', t: 'Dialeticidade e inovação recursal', tipos: ['ap', 'ai', 'ms'],
      campos: [['triagem','Dialeticidade'],['triagem','Inovação recursal']],
      mais: [['triagem','Dialeticidade - Fundamento'],['triagem','Inovação - Pontos']],
      estado:function(c){return juntarEstados([admEstado(c,'Dialeticidade',/^presente$|^nao se aplica$/,/^ausente$|^parcial$/),admEstado(c,'Inovação recursal',/^nao identificada$|^nao se aplica$/,/^identificada$/)]);},
      dica: 'As razões enfrentam o fundamento da decisão (artigo 1.010, II e III, do CPC)? Matéria nova não se conhece (artigo 1.014).' },
    { id: 'mpf', f: 'mp', t: 'Ministério Público Federal', tipos: '*',
      campos: [['triagem', 'MPF', 'Parecer'], ['triagem', 'MPF - Custos Legis', 'Hipótese de intervenção', function (c) { return !/^com parecer/.test(N(c.v('triagem', 'MPF'))) || !!c.v('triagem', 'MPF - Custos Legis'); }],
        ['triagem', 'ID do Parecer MPF', 'ID do parecer', function (c) { return /^com parecer/.test(N(c.v('triagem', 'MPF'))); }], ['triagem', 'Parecer - Sentido', 'Sentido', function (c) { return /^com parecer/.test(N(c.v('triagem', 'MPF'))); }]],
      mais: [['triagem', 'MPF - Data', 'Data do parecer'], ['triagem', 'MPF - Info adicional', 'Fundamentos do parecer'], ['triagem', 'Parecer - Sentido (outro)', 'Conclusão (texto)'], ['triagem', 'Observação MPF', 'Observação']],
      estado: function (c) { var v = N(c.v('triagem', 'MPF'));
        if (c.tem('ms') && !/^com parecer|^intimado sem manifestacao/.test(v)) return v ? 'al' : 'pend';
        if (c.alerta(/mpf|idos/) && !/^com parecer|^intimado/.test(v)) return 'al';
        return /^com parecer|^intimado sem manifestacao|^nao se aplica/.test(v) ? 'ok' : /^vista a abrir/.test(v) ? 'al' : 'pend'; },
      dica: function (c) { return c.tem('ms') ? 'Mandado de segurança sem vista ao MPF no 2º grau não vai a julgamento; "intimado sem manifestação" só com a intimação comprovada no 2º grau (orientação do Relator, 20/11/2026).' : 'Intervenção obrigatória: incapaz, idoso em risco, indígenas, litígio coletivo pela posse, interesse público (artigo 178 do CPC).'; } },
    { id: 'contra', f: 'pre', t: 'Contrarrazões e preliminares', tipos: '*', nao: ['rn'],
      campos: [['origem', 'Contrarrazões - Situação', 'Contrarrazões'], ['triagem', 'Prelim.', 'Preliminares'], ['triagem', 'Descrição da Preliminar', 'Descrição da preliminar', function (c) { return !/^sem preliminares/.test(N(c.v('triagem', 'Prelim.'))) && !!c.v('triagem', 'Prelim.'); }]],
      estado: function (c) { var p = N(c.v('triagem', 'Prelim.')); if (!p) return c.alerta(/contrarraz.*preliminar/) ? 'al' : 'pend'; return /^ha preliminares|^preliminar de oficio/.test(p) && !c.v('triagem', 'Descrição da Preliminar') ? 'pend' : 'ok'; },
      dica: 'Legitimidade, interesse, competência e prescrição antes do mérito; interlocutórias não agraváveis vêm em preliminar (artigo 1.009, § 1º).' },
    { id: 'tema', f: 'pre', t: 'Tema afetado manda suspender este grau?', tipos: '*', manual: true,
      campos: [['controles', 'Sobrestamento - Tema', 'Tema ou precedente']],
      dica: 'Ler o alcance da ordem de suspensão: muitas alcançam só REsp e AREsp na Vice-Presidência ou no STJ.' },
    { id: 'efeito', f: 'pre', t: 'Efeito suspensivo ou tutela recursal; sentença superveniente', tipos: ['ai'], manual: true,
      dica: 'Probabilidade do direito e perigo de dano (artigos 300 e 1.019, I). Sentença superveniente: perda do objeto.' },
    { id: 'infring', f: 'pre', t: 'Efeitos infringentes pedidos?', tipos: ['ed'], manual: true,
      dica: 'Se o acolhimento puder modificar o julgado, intimar o embargado antes (artigo 1.023, § 2º, do CPC).' },
    { id: 'retrat', f: 'pre', t: 'Precedente que motivou a devolução', tipos: ['ret'],
      campos: [['triagem', 'Retratação - Tribunal', 'Tribunal'], ['triagem', 'Retratação - Tema', 'Tema'], ['triagem', 'Retratação - Precedente', 'Precedente'], ['triagem', 'Retratação - Devolução ID', 'ID da devolução'], ['triagem', 'Retratação - Síntese', 'Síntese']],
      mais: [['triagem', 'Retratação - Devolução órgão', 'Órgão da devolução'], ['triagem', 'Retratação - Devolução mês', 'Mês da devolução'], ['triagem', 'Retratação - ED', 'Resultado dos embargos'], ['triagem', 'Retratação - ED IDs', 'IDs dos embargos'], ['triagem', 'Retratação - ED data', 'Data dos embargos']],
      estado: function (c) { return c.v('triagem', 'Retratação - Tema') || c.v('triagem', 'Retratação - Precedente') ? 'ok' : 'pend'; } },
    { id: 'materia', f: 'mer', t: 'Matéria e questões em discussão', tipos: '*',
      campos: [['triagem', 'Detalhamento do caso', 'Detalhamento do caso']],
      questoes: true,
      mais: [['triagem', 'Síntese Fática', 'Síntese fática'], ['triagem', 'COMPLEXIDADE', 'Complexidade'], ['triagem', 'Tipo de Voto', 'Tipo de voto']],
      estado: function (c) { return c.v('triagem', 'Detalhamento do caso') && c.v('triagem', 'Alegações') ? 'ok' : 'pend'; },
      dica: 'Uma frase por questão, na ordem em que o voto vai enfrentá-las.' },
    { id: 'destino', f: 'enc', t: 'Destino do julgamento', tipos: '*',
      campos: [['producao', 'Destino', 'Destino'], ['producao', 'Destino - Situação', 'Situação para julgar'],
        ['triagem', 'Hipóteses Monocrática', 'Hipótese do artigo 932', function (c) { return N(c.v('producao', 'Destino')) === 'monocratica'; }],
        ['triagem', 'O que falta sanar', 'Pendências', function (c) { return N(c.v('producao', 'Destino - Situação')) === 'pendente' || !!c.v('triagem', 'O que falta sanar'); }]],
      mais: [['producao', 'Destino - Outro', 'Outro destino'], ['triagem', 'Destino - Confirmado em', 'Confirmado em'], ['triagem', 'Destino - Confirmado por', 'Confirmado por']],
      estado: function (c) { var d = c.v('producao', 'Destino'), s = N(c.v('producao', 'Destino - Situação')); if (!d) return 'pend'; return s === 'pendente' ? 'al' : s ? 'ok' : 'pend'; },
      dica: function (c) { return c.tem('ms') ? 'Mandado de segurança: sem honorários (Súmula 512/STF; artigo 25 da Lei 12.016/2009).' : 'Monocrática: indicar o inciso do artigo 932 do CPC e o precedente que autoriza.'; } },
    /* 0.59: mídias e etiquetas (do gabinete e sugeridas) no Roteiro de triagem; gravam na ficha como antes */
    { id: 'etiquetas', f: 'gab', t: 'Mídias e etiquetas', tipos: '*', extra: 'etiquetas',
      campos: [['triagem', 'Etiquetas', 'Etiquetas do gabinete'], ['triagem', 'Mídias'], ['triagem', 'Seleção Prévia', 'Seleção prévia']],
      estado: function (c) { return c.v('triagem', 'Etiquetas') || c.v('triagem', 'Etiquetas sugeridas') ? 'ok' : 'pend'; },
      dica: 'As sugeridas seguem as regras do Caput; "Copiar" leva ao PJe.' }
  ];
  /* alertas da leitura dos autos: cada um no passo a que se refere */
  var AL_PASSO = [[/orgao prolator|outra turma/, 'prolator'], [/contrarraz/, 'contra'], [/gratuidade|pix|tesouro|preparo/, 'preparo'], [/remessa necessaria/, 'reexame'], [/mpf|ministerio publico|idos/, 'mpf'], [/procura/, 'repres'], [/tempest|prazo/, 'tempest']];

  /* ---------- tipo de julgamento ---------- */
  var R = { cnj: '', tipos: null, aberto: {}, modo:'focus', foco:null };
  function chaveLocal(cnj) { return 'muta-pje:roteiro:' + String(cnj || '').replace(/\D/g, ''); }
  function lerLocal(cnj) { try { return JSON.parse(localStorage.getItem(chaveLocal(cnj)) || '{}'); } catch (e) { return {}; } }
  function gravarLocal(cnj, o) { try { localStorage.setItem(chaveLocal(cnj), JSON.stringify(o)); } catch (e) {} }

  function detectar(g) {
    var esp = N(g.V('triagem', 'Padrão - Espécie')), tj = N(g.V('triagem', 'Tipo de Julgamento')),
      cl = N([g.F('classe_judicial'), g.F('Classe'), window.MutaPje && window.MutaPje.classe ? window.MutaPje.classe() : ''].join(' ')),
      tf = N(window.MutaPje && window.MutaPje.tarefa ? window.MutaPje.tarefa() : g.F('tarefa_atual')),
      ass = N(g.F('Assunto')) + ' ' + N(g.V('triagem', 'MPF - Custos Legis')), t = {};
    if (/embargos de declaracao/.test(esp + ' ' + tj) || /embargos de declara/.test(tf)) t.ed = 1;
    if (/agravo interno/.test(esp + ' ' + tj) || /agint/.test(cl)) t.agint = 1;
    if (/retratacao/.test(esp + ' ' + tj) || /retratac/.test(tf)) t.ret = 1;
    if (!t.ed && !t.agint && !t.ret) {
      if (/agravo de instrumento|(^|\W)ai(\W|$)/.test(cl + ' ' + tj)) t.ai = 1;
      if (/apelacao|apciv|apremnec|(^|\W)ap(\W|$)/.test(cl + ' ' + tj)) t.ap = 1;
      if (/remessa necessaria|remnec|reexame/.test(cl + ' ' + tj) || N(g.V('origem', 'Sentença - Reexame')) === 'sim') t.rn = 1;
    }
    if (/mandado de seguranca|mscivcol|msciv/.test(cl + ' ' + ass)) t.ms = 1;
    if (!Object.keys(t).length) t.ap = 1;
    return t;
  }
  function tipos(g, cnj) {
    if (R.cnj !== cnj) { R.cnj = cnj; R.tipos = null; R.aberto = {}; R.foco=null; }
    var valor=S(g.V('triagem','Tipo de Julgamento')),T=tiposFicha(valor);return Object.keys(T).length?T:detectar(g);
  }
  function tiposFicha(valor){var t={},v=N(valor);TIPOS.forEach(function(x){var nome=N(x[1]);if(v.indexOf(nome)>=0)t[x[0]]=1;});var aliases={ap:/^(ap|apciv)$|\bapelacao\b/,rn:/\b(remnec|reexame|remessa necessaria)\b/,ai:/\bai\b/,ms:/\bms\b/,ed:/\bed\b/,agint:/\bagint\b/,ret:/\b(jr|retratacao)\b/};Object.keys(aliases).forEach(function(k){if(aliases[k].test(v))t[k]=1;});return t;
  }
  function gravarTipos(g,T){var nomes=TIPOS.filter(function(x){return T[x[0]];}).map(function(x){return x[1];});if(g.marcar){g.marcar('triagem.Tipo de Julgamento',nomes.join(' / '));if(g.gravar)g.gravar().catch(function(){});}return true;
  }

  function estadoTempestividade(g){
    function rows(s,k){var a=g.V(s,k);if(typeof a==='string')try{a=JSON.parse(a);}catch(e){a=[];}return Array.isArray(a)?a:[];}
    var R=rows('origem','Recursos'),T=rows('triagem','Tempestividade por recurso'),AU=window.MutaAutos,refs=AU&&AU.referenciasTempestividade?AU.referenciasTempestividade():null;
    if(refs&&refs.recursos.length>R.length)R=refs.recursos;if(!R.length||!T.length)return 'pend';
    var states=R.map(function(r){var ids=S(r.ids).match(/\b\d{6,}\b/g)||[],L=T.filter(function(t){return ids.indexOf(S(t.id_recurso))>=0;});
      if(L.length!==1||N(L[0].confirmado)!=='sim')return 'pend';var t=L[0],s=N(t.situacao);
      if(s==='nao se aplica')return S(t.evidencia)?'ok':'pend';
      if(!S(t.id_decisao)||!S(t.id_intimacao)||!S(t.publicacao)||!S(t.protocolo)||!S(t.evidencia))return 'pend';
      return s==='intempestivo'?'al':s==='tempestivo'?'ok':'pend';});
    return states.indexOf('al')>=0?'al':states.every(function(s){return s==='ok';})?'ok':'pend';
  }
  /* calculadora de tempestividade: calendário forense do gabinete + indisponibilidades do PJe no TRF3 (padrao/calendario-forense.js) */
  function calcTempestHtml(g, unico){
    var F=window.CMTForense;if(!F||!F.prazo)return '';
    function rows(s,k){var a=g.V(s,k);if(typeof a==='string')try{a=JSON.parse(a);}catch(e){a=[];}return Array.isArray(a)?a:[];}
    var tipo=S(g.V('triagem','Tipo de Julgamento')),exp=F.atual,h='';
    function br(t){return t?t.split('-').reverse().join('/'):'';}
    function bloco(rot,c){
      if(!c||c.falta)return '';
      var res=c.ok==null?'informe o protocolo':c.ok?'✓ Tempestivo':'✕ Intempestivo';
      return '<div class="rt-tc'+(c.ok===false?' is-warn':'')+'">'+(rot?'<b>'+esc(rot)+'</b> · ':'')+'limite <b>'+esc(br(c.limite))+'</b>'+(c.limite!==c.limiteSemProrrogacao?' (prorrogado de '+esc(br(c.limiteSemProrrogacao))+')':'')+' · '+c.total+' dias úteis'+(c.dobro===2?' (em dobro)':'')+' · <b>'+esc(res)+'</b>'+
        (c.pulados.length?'<div class="muted">Não contados: '+esc(c.pulados.map(function(x){return br(x[0])+' ('+x[1]+')';}).join(' · '))+'</div>':'')+(F.quadro?F.quadro(c):'')+'</div>';
    }
    if(unico){var t=function(k){return g.V('triagem',k);};
      h+=bloco('',F.prazo(F.daFicha?F.daFicha(t):{publicacao:t('Tempest - Publicação'),protocolo:t('Tempest - Protocolo'),prazo:t('Tempest - Prazo legal'),dobro:t('Tempest - Dobro'),suspensoes:t('Tempest - Suspensões'),grau:tipo},exp));}
    rows('triagem','Tempestividade por recurso').forEach(function(r){if(!S(r.publicacao))return;
      h+=bloco('Recurso '+(S(r.id_recurso)||'?')+(S(r.recorrente)?' · '+S(r.recorrente):''),F.prazo({publicacao:r.publicacao,protocolo:r.protocolo,prazo:r.prazo,dobro:r.dobro,suspensoes:r.suspensoes,grau:S(r.prazo)==='5'?'ED':tipo},exp));});
    return h?'<div class="rt-tcalc">'+h+'</div>':'';
  }
  /* ---------- desenho ---------- */
  var ICO = { ok: '✓', al: '!', pend: '', na: '–' }, ROT = { ok: 'conferido', al: 'alerta', pend: 'a conferir' };
  function referenciaAdm(id,g){
    var AU=window.MutaAutos,SG=window.MutaSigilo;if(SG&&SG.bloqueado())return '';
    var cfg={tempest:['recurso','intimacao'],preparo:['custas'],repres:['procuracao'],reexame:['sentenca'],cabimento:['decisao','recurso'],vicios:['acordao','recurso'],impug:['decisao','recurso'],dialet:['sentenca','decisao','recurso']}[id];if(!cfg)return '';
    var L=AU&&AU.doProcesso&&AU.doProcesso(),docs=L&&L.lista||[],r=[];
    function restrito(ids){var a=S(ids).match(/\d{6,}/g)||[];return !!(SG&&docs.some(function(d){return a.indexOf(String(d.id))>=0&&SG.docBloqueado(d);}));}
    function line(k,v){if(S(v))r.push('<div><span class="muted">'+esc(k)+': </span>'+esc(S(v).slice(0,350))+'</div>');}
    if(cfg.indexOf('recurso')>=0){var rec=g.V('origem','Recursos');if(Array.isArray(rec))rec.forEach(function(x){if(!x||restrito(x.ids))return;line('Recurso',[x.ids?'ID '+x.ids:'',x.parte,x.data].filter(Boolean).join(' · '));line('Razões',x.teses);});}
    if(cfg.indexOf('sentenca')>=0&&!restrito(g.V('origem','Sentença - ID'))){line('Sentença',g.V('origem','Sentença - ID'));line('Remessa na origem',g.V('origem','Sentença - Reexame'));line('Fundamento',g.V('origem','Sentença - Fundamento'));}
    if(cfg.indexOf('decisao')>=0&&!restrito(g.V('triagem','Impugnada - ID'))){line('Decisão',g.V('triagem','Impugnada - ID'));line('Síntese',g.V('triagem','Impugnada - Síntese'));}
    if(id==='tempest'){var tr=AU&&AU.referenciasTempestividade?AU.referenciasTempestividade():{candidatos:[]};tr.candidatos.forEach(function(d){line(d.vinculo,['ID '+d.id,d.data,'Recurso '+d.recurso].join(' · '));});line('Intimação do ato recorrido','Confirmar vínculo e marco inicial nos Autos');}
    else docs.filter(function(d){return !d.anexo&&cfg.indexOf(d.k)>=0&&!(SG&&SG.docBloqueado(d));}).forEach(function(d){line(d.tipo||'Documento',['ID '+d.id,d.data].filter(Boolean).join(' · '));});
    return '<div class="rt-adm-doc"><div class="rt-adm-head"><b>Referências dos autos</b><button type="button" class="lnk" data-aba="Autos">Ver em Autos</button></div>'+(r.join('')||'<small class="muted">Nenhuma referência documental identificada.</small>')+'</div>';
  }

  /* Um contrato HTML para Triagem e Produção. Conteúdo e eventos pertencem a cada roteiro. */
  function painelRoteiro(o){
    var p=Math.max(0,Math.min(100,Number(o.pct)||0)),attr=o.attr;
    function btn(k,label,on,disabled){return '<button type="button" '+attr+'="'+esc(k)+'"'+(on==null?'':' aria-pressed="'+on+'"')+(disabled?' disabled':'')+'>'+esc(label)+'</button>';}
    return '<details class="hero-route-overview hero-route-canonical hero-route-shared hero-route-essential" open><summary class="rt-tt"><b>'+esc(o.title)+'</b><span class="rt-n" title="'+esc(o.caption)+'">'+esc(o.total)+' · '+p+'%</span><span class="hero-route-overview-chevron" aria-hidden="true"></span></summary><div class="hero-route-overview-body"><div class="hero-route-metrics" role="group" aria-label="Filtrar etapas">'+o.metrics.map(function(m){return '<button type="button" data-route-filter="'+esc(m[0])+'" aria-pressed="false"><span class="hero-stat-title"><i aria-hidden="true"></i>'+esc(m[1])+'</span><b>'+esc(m[2])+'</b></button>';}).join('')+'</div><div class="hero-route-progress"><div class="rt-bar hero-minuta-meter" role="progressbar" aria-label="'+esc(o.caption)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'"><i style="width:'+p+'%"></i></div></div><div class="hero-route-tools"><div class="hero-route-modes" role="group" aria-label="Modo do roteiro">'+btn(o.focus,'Em foco',!o.list)+btn(o.listKey,'Lista',o.list)+'</div><div class="hero-minuta-nav-foot">'+btn(o.prev,'‹',null,o.index<=0).replace('<button ','<button title="Etapa anterior" aria-label="Etapa anterior" ')+'<small>'+(o.index>=0?o.index+1:'—')+'/'+o.length+'</small>'+btn(o.next,'›',null,o.index>=o.length-1).replace('<button ','<button title="Próxima etapa" aria-label="Próxima etapa" ')+'</div><div class="hero-route-search"><input type="search" data-route-search aria-label="Localizar etapa ou campo" placeholder="Localizar etapa…"><button type="button" data-route-next title="Próxima pendência">Pendência ›</button><button type="button" '+attr+'="'+esc(o.collapse)+'" title="Recolher etapas" aria-label="Recolher etapas">−</button></div></div></div></details>';
  }
  function faseRoteiro(title,ok,total,alerts){return '<li class="rt-f"><span>'+esc(title)+'</span><small class="rt-phase-count" aria-label="'+ok+' de '+total+' etapas concluídas">'+ok+'/'+total+'</small>'+(alerts?'<small class="rt-phase-alert">'+alerts+' alerta'+(alerts===1?'':'s')+'</small>':'')+'</li>';}
  function inicioEtapa(o){
    var tone=['azul','lilas','verde','rosa','turquesa','areia'][(Math.max(1,parseInt(o.number,10)||1)-1)%6];
    return '<li data-route-tone="'+tone+'" class="rt-p hero-route-step is-'+esc(o.status)+(o.open?' ab':'')+(o.advance?' rt-avanco':'')+'" data-route-status="'+esc(o.status)+'" data-route-text="'+esc(o.search)+'"><span class="rt-i" aria-label="'+esc(o.state)+'">'+esc(o.number)+'</span><div class="rt-c"'+(o.cardAttrs||'')+'><button type="button" class="rt-h" '+o.attr+'="'+esc(o.key)+'" aria-expanded="'+!!o.open+'"><b>'+esc(o.title)+(o.titleExtra||'')+'</b><span class="rt-step-meta"><span class="rt-step-chevron" aria-hidden="true"></span></span></button><div class="rt-step-strip"><span class="rt-step-state">'+esc(o.state)+'</span>'+(!o.open&&o.summary?'<small>'+esc(o.summary)+'</small>':'')+'</div>';
  }
  function html(g, campoRot, questoesHtml, X) {
    X = X || {};
    var mostrados = {};
    var cnj = g.cnj(), T = tipos(g, cnj), loc = lerLocal(cnj), AU = window.MutaAutos;
    var SG = AU && AU.sugestoes ? AU.sugestoes() : [], usados = [];
    /* sugestão da leitura dos autos para o campo, quando difere do que está na ficha */
    var comSug = function (c) {
      var alvo = c[0] + '.' + c[1], k = -1;
      /* 0.44: informação de documento já localizada fica em Autos › Peças e documentos; aqui, só a indicação */
      /* Contrato de apresentação: o proprietário do documento pode ser fornecido pelo host. */
      if (X.docOwned && X.docOwned(alvo)) { mostrados[alvo] = 1; return ''; }
      if (DOC_RT[alvo] && !mostrados[alvo]) { var vd = g.V(c[0], c[1]), tem = Array.isArray(vd) ? vd.length : S(vd);
        if (tem && !admEditavel(alvo)) { mostrados[alvo] = 1; var tx = Array.isArray(vd) ? vd.length + (vd.length === 1 ? ' linha' : ' linhas') : S(vd); if (/^\d{4}-\d{2}-\d{2}$/.test(tx)) tx = tx.split('-').reverse().join('/');
          return '<div class="gf rt-doc' + (tx.length > 60 ? ' w' : '') + '"><span class="gl">' + esc(c[2] || c[1]) + ' <button type="button" class="lnk" data-aba="Autos" title="Editar em Autos › Peças e documentos">em Autos</button></span><span class="ro">' + esc(tx.slice(0, 300)) + '</span></div>'; } }
      SG.forEach(function (it, i) { if (k < 0 && !it.manual && it.alvo === alvo && it.status !== 'igual' && it.kind !== 'tabela' && S(it.value)) k = i; });
      if (mostrados[alvo]) return ''; mostrados[alvo] = 1;
      var h = campoRot(c[0], c[1], c[2]); if (k < 0) return h;
      if (usados.indexOf(k) < 0) usados.push(k);
      var v = S(SG[k].value); if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v = v.split('-').reverse().join('/');
      return h + '<div class="rt-s"><span>Autos' + (SG[k].doc ? ' (ID ' + esc(SG[k].doc) + ')' : '') + ':</span> <b>' + esc(v.slice(0, 140)) + '</b><button type="button" class="btn line sm" data-rt="u:' + k + '">Usar</button></div>';
    };
    var als = AU && AU.estado().itens ? AU.alertas() : [];
    var ctx = { tempestividade:function(){return estadoTempestividade(g);}, v: function (s, k) { var x = g.V(s, k); return Array.isArray(x) ? (x.length ? 'tabela' : '') : S(x); }, tem: function (k) { return !!T[k]; },
      alerta: function (re) { return als.some(function (a) { return a.nivel === 'al' && re.test(N(a.t)); }); } };
    var ativos = Object.keys(T);
    var vale = function (p) {
      if (p.tipos !== '*' && !p.tipos.some(function (k) { return T[k]; })) return false;
      return !(p.nao && ativos.every(function (k) { return p.nao.indexOf(k) >= 0; }));
    };
    var L = PASSOS.filter(function (p) { return vale(p) && !NO_CARTAO[p.f] && !FORA_TRIAGEM[p.id]; }).map(function (p) {
      var st = p.manual ? (loc[p.id] ? 'ok' : 'pend') : p.estado(ctx);
      if (p.manual && p.estado) { var e2 = p.estado(ctx); if (e2 === 'al') st = 'al'; }
      return { p: p, st: st };
    });
    var n = { ok: 0, al: 0, pend: 0 }; L.forEach(function (x) { n[x.st]++; });
    var visiveis_ = {}; L.forEach(function (x) { visiveis_[x.p.id] = 1; });
    var alPasso = {}, alTopo = [];
    als.forEach(function (a, i) { if (/^Tipo de julgamento:/.test(a.t)) return; var t = N(a.t), dest = null;
      AL_PASSO.some(function (q) { if (q[0].test(t) && visiveis_[q[1]]) { dest = q[1]; return true; } return false; });
      (dest ? (alPasso[dest] = alPasso[dest] || []) : alTopo).push([a, i]); });
    var alHtml = function (x) { var a = x[0]; return '<div class="al-i ' + a.nivel + '"><span>' + esc(a.t) + '</span>' + (a.campo ? '<button type="button" class="btn line sm" data-au="al:' + x[1] + '">Gravar “' + esc(a.valor) + '”</button>' : '') + '</div>'; };
    var pct = L.length ? Math.round(100 * n.ok / L.length) : 0;
    if(R.foco===null){var inicial=L.find(function(x){return x.st==='al';})||L.find(function(x){return x.st!=='ok';})||L[0];R.foco=inicial?inicial.p.id:'';}
    if(R.foco&&!L.some(function(x){return x.p.id===R.foco;})){R.foco=(L.find(function(x){return x.st!=='ok';})||L[0]||{p:{id:''}}).p.id;}
    var h = '@@TOPO@@', avancou=true;
    R.ordem=L.map(function(x){return x.p.id;});
    var topo=painelRoteiro({title:'Roteiro de triagem',total:n.ok+'/'+L.length,caption:'Etapas conferidas',pct:pct,metrics:[['ok','Conferidas',n.ok],['al','Alertas',n.al],['pend','A conferir',n.pend]],attr:'data-rt',index:R.ordem.indexOf(R.foco),length:L.length,prev:'anterior',next:'proximo',focus:'modo:focus',listKey:'modo:list',list:R.modo==='list',collapse:'recolher'});
    var auxiliares = '<details class="rt-tsel"' + (R.tipoAb ? ' open' : '') + '><summary><span class="rt-kind-main"><span class="rt-kind-label">Tipo de julgamento</span><b>' + esc(TIPOS.filter(function (x) { return T[x[0]]; }).map(function (x) { return x[1]; }).join(' · ') || 'A definir') + '</b></span><span class="rt-kind-mode">' + (S(g.V('triagem','Tipo de Julgamento')) ? 'Registrado' : 'Auto') + '</span><span class="rt-kind-arrow" aria-hidden="true"></span></summary>' +
      '<div class="rt-kind-body"><div class="rt-tipos" role="group" aria-label="Tipo de julgamento">' + TIPOS.map(function (x) { var sig={ap:'Ap',rn:'RemNec',ai:'AI',ms:'MS',ed:'ED',agint:'AgInt',ret:'JR'}[x[0]]; return '<button type="button" class="chip rt-kind-option' + (T[x[0]] ? ' on' : '') + '" data-rt="t:' + x[0] + '" aria-pressed="' + !!T[x[0]] + '"><span class="rt-kind-sig">' + esc(sig) + '</span><span class="rt-kind-name">' + esc(x[1]) + '</span><span class="rt-kind-check" aria-hidden="true">' + (T[x[0]]?'✓':'') + '</span></button>'; }).join('') + '</div>' +
      '<div class="rt-kind-foot"><small>Seleção múltipla</small>' + (S(g.V('triagem','Tipo de Julgamento')) ? '<button type="button" class="lnk" data-rt="auto" title="Volta ao tipo identificado pela classe, espécie e tarefa">Restaurar automático</button>' : '<small>Identificado automaticamente</small>') + '</div></div></details>' + (X.barra || '') + (alTopo.length ? '<div class="al-l rt-alt">' + alTopo.map(alHtml).join('') + '</div>' : '') + '@@USAR@@';
    h += '<ol class="rt">';
    FASES.forEach(function (f) {
      var F = L.filter(function (x) { return x.p.f === f[0]; }); if (!F.length) return;
      var fo=F.filter(function(x){return x.st==='ok';}).length, fa=F.filter(function(x){return x.st==='al';}).length;
      h += faseRoteiro(f[1],fo,F.length,fa);
      F.forEach(function (x) {
        var p = x.p, ab = R.modo==='focus'?R.foco===p.id:!!R.aberto[p.id], trecho=avancou&&x.st==='ok';if(x.st!=='ok')avancou=false;
        var cs = (p.campos || []).filter(function (c) { return typeof c[3] !== 'function' || c[3](ctx); });
        if(p.id==='tempest'){var rs=g.V('origem','Recursos'),trs=g.V('triagem','Tempestividade por recurso'),ref=AU&&AU.referenciasTempestividade?AU.referenciasTempestividade():null;if((Array.isArray(rs)&&rs.length>1)||(Array.isArray(trs)&&trs.length>1)||(ref&&ref.recursos.length>1))cs=cs.filter(function(c){return c[1]==='Tempestividade por recurso';});}
        var visiveis = cs.filter(function (c) { return c[3] !== 'calc'; }), calc = cs.filter(function (c) { return c[3] === 'calc'; });
        var resumo = visiveis.map(function (c) { var v = ctx.v(c[0], c[1]); return v ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v) : ''; }).filter(Boolean).join(' · ');
        var dica = typeof p.dica === 'function' ? p.dica(ctx) : p.dica;
        var AP = alPasso[p.id] || [];
        var AU0 = window.MutaAutos, doAuto = AU0 && AU0.preenchido && cs.concat(p.mais || []).some(function (c) { return AU0.preenchido(c[0] + '.' + c[1]); });
        h += inicioEtapa({status:x.st,open:ab,advance:trecho,search:[p.t,resumo].concat((p.campos||[]).concat(p.mais||[]).map(function(c){return c[2]||c[1];})).join(' '),state:ROT[x.st]||'A conferir',number:String(L.indexOf(x)+1).padStart(2,'0'),attr:'data-rt',key:'a:'+p.id,title:p.t,titleExtra:(AP.length?' <i class="rt-av">'+AP.length+' aviso'+(AP.length>1?'s':'')+'</i>':'')+(doAuto?' <i class="au-tag" title="Preenchido pela leitura dos autos: confira">autos</i>':''),summary:resumo.slice(0,120)});
        /* Referências documentais do host, sem alterar o estado da etapa. */
        if (X.docRef) h += X.docRef(p.id);
        if (ab) {
          var mais = (p.mais || []).map(comSug).filter(Boolean);
          h += '<div class="rt-b">' + (!X.docRef && p.f === 'adm' ? referenciaAdm(p.id,g) : '') + (AP.length ? '<div class="al-l">' + AP.map(alHtml).join('') + '</div>' : '') + (visiveis.length ? '<div class="gr">' + visiveis.map(comSug).join('') + '</div>' : '') +
            (p.questoes && questoesHtml ? questoesHtml() : '') +
            (calc.length || p.id === 'tempest' ? '<details class="rt-calc"' + (x.st === 'ok' ? '' : ' open') + '><summary>Cálculo do prazo</summary>' + (calc.length ? '<div class="gr">' + calc.map(comSug).join('') + '</div>' : '') + (p.id === 'tempest' ? calcTempestHtml(g, calc.length > 0) : '') + '</details>' : '') +
            (p.extra === 'etiquetas' && X.etiquetas ? X.etiquetas : '') +
            (mais.length ? '<details class="rt-mais"><summary>Mais campos</summary><div class="gr">' + mais.join('') + '</div></details>' : '') +
            (dica ? '<p class="rt-d">' + esc(dica) + '</p>' : '') +
            (p.manual ? '<label class="rt-m"><input type="checkbox" data-rtc="' + p.id + '"' + (loc[p.id] ? ' checked' : '') + '> Conferi</label>' : '') + '</div>';
        }
        h += '</div></li>';
      });
    });
    /* o que a ficha tem na Triagem e nenhum passo mostrou: entra em "Outros campos", para nada ficar de fora */
    var usadosPassos = {}; PASSOS.forEach(function (p) { (p.campos || []).concat(p.mais || []).forEach(function (c) { usadosPassos[c[0] + '.' + c[1]] = 1; }); });
    var outros = (X.todos || []).filter(function (c) { return !usadosPassos[c[0] + '.' + c[1]] && !mostrados[c[0] + '.' + c[1]]; });
    if (outros.length) h += '<li class="rt-f"><span>Outros campos da triagem</span></li><li class="rt-p is-na ab"><span class="rt-i">–</span><div class="rt-c"><div class="rt-b" style="border:0"><div class="gr">' + outros.map(comSug).join('') + '</div></div></div></li>';
    R.usados = usados.slice();
    var usar = usados.length ? '<div class="rt-u"><span>' + usados.length + ' campo(s) com sugestão da leitura dos autos</span><button type="button" class="btn solid sm" data-rt="ut">Usar todas</button></div>' : '';
    return h.replace('@@TOPO@@', topo + '<div class="hero-route-aux">' + auxiliares.replace('@@USAR@@', usar) + '</div>') + '</ol>' + (X.registro || '');
  }
  /* resumo para a aba: passos conferidos e total */
  function resumo(g) {
    var cnj = g.cnj(), T = tipos(g, cnj), loc = lerLocal(cnj), AU = window.MutaAutos, als = AU && AU.estado().itens ? AU.alertas() : [], ativos = Object.keys(T);
    var ctx = { tempestividade:function(){return estadoTempestividade(g);}, v: function (s, k) { var x = g.V(s, k); return Array.isArray(x) ? (x.length ? 'tabela' : '') : S(x); }, tem: function (k) { return !!T[k]; }, alerta: function (re) { return als.some(function (a) { return a.nivel === 'al' && re.test(N(a.t)); }); } };
    var L = PASSOS.filter(function (p) { if (NO_CARTAO[p.f] || FORA_TRIAGEM[p.id]) return false; if (p.tipos !== '*' && !p.tipos.some(function (k) { return T[k]; })) return false; return !(p.nao && ativos.every(function (k) { return p.nao.indexOf(k) >= 0; })); });
    var ok = L.filter(function (p) { var st = p.manual ? (loc[p.id] ? 'ok' : 'pend') : p.estado(ctx); if (p.manual && p.estado && p.estado(ctx) === 'al') st = 'al'; return st === 'ok'; }).length;
    return { ok: ok, total: L.length };
  }
  if (typeof document !== 'undefined') document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.classList && d.classList.contains('rt-tsel')) R.tipoAb = d.open; }, true);
  function clique(b, g) {
    var a = b.dataset.rt || '', cnj = g.cnj(), loc = lerLocal(cnj);
    if (/^modo:/.test(a)){R.modo=a.slice(5)==='list'?'list':'focus';if(R.modo==='list'&&R.foco)R.aberto[R.foco]=true;return true;}
    if(a==='anterior'||a==='proximo'){var ordem=R.ordem||[],i=ordem.indexOf(R.foco);if(!ordem.length)return false;R.foco=ordem[Math.max(0,Math.min(ordem.length-1,i+(a==='anterior'?-1:1)))];if(R.modo==='list')R.aberto[R.foco]=true;return true;}
    if(a==='recolher'){R.foco='';R.aberto={};return true;}
    if (/^a:/.test(a)) { var id = a.slice(2), el = b.closest('.rt-p'),open=!(el&&el.classList.contains('ab'));if(R.modo==='focus')R.foco=open?id:'';else{R.aberto[id]=open;if(open)R.foco=id;}return true; }
    if (/^t:/.test(a)) { if(window.MUTA_WEB&&window.MUTA_WEB.leitura)return false;var T=tipos(g,cnj),k=a.slice(2);if(!TIPOS.some(function(x){return x[0]===k;}))return false;if(T[k]){if(Object.keys(T).length===1)return false;delete T[k];}else T[k]=1;delete loc._tipos;gravarLocal(cnj,loc);R.tipoAb=true;return gravarTipos(g,T); }
    if (/^u:/.test(a)) { var it = (window.MutaAutos && window.MutaAutos.sugestoes ? window.MutaAutos.sugestoes() : [])[Number(a.slice(2))]; if (it && it.alvo && g.marcar) { g.marcar(it.alvo, it.value); if (g.gravar) g.gravar().catch(function () {}); } return true; }
    if (a === 'ut') { var SG = window.MutaAutos && window.MutaAutos.sugestoes ? window.MutaAutos.sugestoes() : []; (R.usados || []).forEach(function (k) { var x = SG[k]; if (x && x.alvo && g.marcar) g.marcar(x.alvo, x.value); }); if (g.gravar) g.gravar().catch(function () {}); return true; }
    if (a === 'auto') { if(window.MUTA_WEB&&window.MUTA_WEB.leitura)return false;delete loc._tipos;gravarLocal(cnj,loc);return gravarTipos(g,{}); }
    return false;
  }
  function conferir(id, on, g) { var cnj = g.cnj(), loc = lerLocal(cnj); if (on) loc[id] = new Date().toISOString().slice(0, 10); else delete loc[id]; gravarLocal(cnj, loc); }
  window.MutaRoteiro = { painel:painelRoteiro, fase:faseRoteiro, inicioEtapa:inicioEtapa, tipos: tipos, html: html, resumo: resumo, clique: clique, conferir: conferir, detectar: detectar, PASSOS: PASSOS, TIPOS: TIPOS, tiposFicha: tiposFicha, admEditavel: admEditavel };
})();
