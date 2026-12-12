/* CMT · Ficha única do processo — diálogo no visual v198 (padrão cmtx), com os campos de padrao/ficha.json.
   Um só módulo para o Ab Initio e a Ex Officio: scripts/ficha/embutir.py copia este arquivo e padrao/ficha-dialogo.css
   para os dois HTML. Cada página entrega um adaptador:
     CMTFicha.abrir(cnj, {
       carregar: cnj => Promise<{ ficha, operacional, fonte, controles?, gestor? }>,
       gravar:   (cnj, campos) => Promise<{ operacional, recusados? }>   campos = { 'triagem.Tempestividade': 'Tempestivo', ... }
       irPara?:  controle => void        (botão "Abrir a página" dos Controles especiais)
       lista?:   [cnj, ...]              (anterior / próximo)
       avisar?:  (texto, tipo) => void
       leitura?: true                    (só leitura: sem o botão Editar e sem gravar; a Ex Officio edita pelo prontuário lateral)
       teor?: true                       (com leitura: ainda assim importa o inteiro teor e grava os campos confirmados)
     })
   Regras dos Controles especiais (quando cada grupo vale): CMTFicha.controlesDe(fonte, operacional), as mesmas do servidor (api/_metas, _sobr, _sens). */
(function () {
'use strict';
if (window.CMTFicha && window.CMTFicha.versao >= 1) return;
var doc = document;
var E = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
var S = function (v) { return String(v == null ? '' : v).trim(); };
var N = function (v) { return S(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
var dg = function (v) { return S(v).replace(/\D/g, ''); };
var sim = function (v) { return /^(sim|s|true|1|x|ok)$/i.test(S(v)); };
var iso = function (v) { var s = S(v), m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return s.slice(0, 10); m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : ''; };
var brD = function (v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(S(v)); return m ? m[3] + '/' + m[2] + '/' + m[1] : S(v); };
var cnjFmt = function (v) { var d = dg(v); return d.length === 20 ? d.slice(0, 7) + '-' + d.slice(7, 9) + '.' + d.slice(9, 13) + '.' + d[13] + '.' + d.slice(14, 16) + '.' + d.slice(16) : S(v); };
/* data ISO (com ou sem hora) vira dd/mm/aaaa na leitura */
var mostra = function (v) { var s = S(v), m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s); return m && s.length <= 30 ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] && (m[4] !== '00' || m[5] !== '00') ? ' ' + m[4] + ':' + m[5] : '') : s; };
var hoje = function () { return new Date().toISOString().slice(0, 10); };
var agora = function () { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
var IC = {
  ficha: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>', print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', rule: '<path d="M18 5H6l6 7-6 7h12"/>', ok: '<path d="M5 12l5 5 9-10"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>', back: '<path d="M15 18l-6-6 6-6"/>', fwd: '<path d="M9 18l6-6-6-6"/>',
  json: '<path d="M8 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1"/><path d="M16 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  txt: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5"/>'
};
var svg = function (k, c) { return '<svg class="' + (c || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; };

/* ───── regras dos Controles especiais (iguais às do servidor) ───── */
var R_SOBR = /Sobrestad|\[SU\]\s*Sobrest|Motivos Diversos|IRDR ou IAC/i;
var R_SAUDE = /medicament|oncol[oó]g|cirurg|home care|tratamento (m[eé]dico|domiciliar)|assist[eê]ncia (à|a) sa[uú]de|assist[eê]ncia m[eé]dico|servi[cç]os de sa[uú]de|n[aã]o padronizado|registrado na anvisa|interna[cç][aã]o|leito|pr[oó]tese|[oó]rtese|insumo|sistema [uú]nico de sa[uú]de/i;
var R_NAO = /ressarcimento|servi[cç]o militar|aptid[aã]o f[ií]sica|multas/i;
function numerosMeta(d) {
  var out = [], re = /metas?\s*(?:cnj\s*)?[-:#]?\s*0?(\d{1,2})(?!\d)((?:\s*(?:e|,|\/)\s*0?\d{1,2}(?!\d))*)/gi, m;
  while ((m = re.exec(d))) [m[1]].concat((m[2] || '').match(/\d{1,2}/g) || []).forEach(function (n) { n = String(Number(n)); if (+n >= 1 && +n <= 12 && out.indexOf(n) < 0) out.push(n); });
  return out;
}
function temas(et) { var out = [], re = /tema\s*(?:n[ºo.]*\s*)?(\d{1,2}\.\d{3}|\d{1,4})\s*(?:\/|-|\s)?\s*(STF|STJ|TNU|TRF3?)?/gi, m; while ((m = re.exec(et))) { var t = 'Tema ' + m[1].replace('.', '') + (m[2] ? ' ' + m[2].toUpperCase() : ''); if (out.indexOf(t) < 0) out.push(t); } return out; }
function categoria(s) { return /oncol/i.test(s) ? 'Saúde · oncológico' : /medicament|n[aã]o padronizado|anvisa|insumo/i.test(s) ? 'Saúde · medicamento' : /cirurg|interna|leito|pr[oó]tese|[oó]rtese/i.test(s) ? 'Saúde · cirurgia ou internação' : /home care|tratamento/i.test(s) ? 'Saúde · tratamento' : 'Saúde · outro'; }
function controlesDe(fo, op) {
  fo = fo || {}; op = op || {};
  var tri = op.triagem || {}, tarefa = S(fo.tarefa_atual), et = S(fo.Etiquetas || fo.etiquetas), assunto = S(fo.Assunto || fo.Assunto_Principal), L = {};
  var mts = numerosMeta([et, tri.META].filter(Boolean).join(' ; '));
  if (mts.length && !/Sobrestad|\[SU\]/i.test(tarefa)) L.metas = { metas: mts, fase: tarefa };
  if (R_SOBR.test(tarefa) && !/Arquivo|Contadoria/i.test(tarefa)) {
    var tm = temas(et), mot = /IRDR ou IAC/i.test(tarefa) ? 'IRDR ou IAC' : /Tribunais Superiores/i.test(tarefa) || tm.length ? 'Tribunal superior (repetitivo ou repercussão geral)' : /Motivos Diversos/i.test(tarefa) ? 'Outro motivo' : '';
    L.sobrestados = { motivoAuto: mot, temasAuto: tm, tarefa: tarefa };
  }
  if (R_SAUDE.test(assunto + ' ' + et) && !R_NAO.test(assunto) && !/Baixad|Arquivo/i.test(tarefa)) L.sensiveis = { catAuto: categoria(assunto + ' ' + et) };
  return { naLista: L };
}

/* ───── estado ───── */
var ST = { cnj: '', ad: null, d: null, err: '', tab: 'resumo', edit: false, draft: {}, busy: false, view: 'ficha', mostra: {}, histAll: false, teor: null, vz: {}, vzTodos: false };
/* organização: a aba Pauta fica no fim da Produção (a aba Controles especiais se chama Monitoramento); quem abre a ficha na aba Pauta cai na Produção */
var PAUTA = 'Pauta', ROT_CE = 'Monitoramento especial', PRI_PROC = ['Identificação e Autuação', 'Caso, Conteúdo e Questões', 'Partes', 'Tramitação', '1º grau', '2º grau', 'Autuação', 'Matéria'];
ST.v2 = true;
function tabNorm(t) { return t === PAUTA ? (ST.v2 ? 'Produção' : CE) : t; }
function temValor(c) { return c.tipo === 'tabela' ? linhas(c.secao, c.chave).length > 0 : !!S(valorCampo(c)).trim(); }
var host = null;
function F() { return ST.d && ST.d.ficha; }
function op() { return (ST.d && ST.d.operacional) || {}; }
function fo() { return (ST.d && ST.d.fonte) || {}; }
function gravado(sec, k) { var v = (op()[sec] || {})[k]; return v == null ? '' : typeof v === 'object' ? '' : String(v); }
function linhasGravadas(sec, k) { var v = (op()[sec] || {})[k]; return Array.isArray(v) ? v : []; }
function linhas(sec, k) { var id = sec + '.' + k; return Object.prototype.hasOwnProperty.call(ST.draft, id) && Array.isArray(ST.draft[id]) ? ST.draft[id] : linhasGravadas(sec, k); }
/* grupo condicionado (ex.: embargos de declaração só para a espécie ED): aparece se a condição vale ou se já tem algum valor */
function grupoVisivel(g) { if (!g.quando) return true; var q = g.quando.campo.split('.'); if(g.quando.campo==='triagem.Tipo de Julgamento'||g.quando.campo==='triagem.Padrão - Espécie'){var raw=val('triagem','Tipo de Julgamento');if(!raw)raw=val('triagem','Padrão - Espécie');var aliases={ed:'Embargos de declaração',interno:'Agravo interno',agint:'Agravo interno',retratacao:'Juízo de retratação'};if(String(raw||'').split(/\s*(?:\+|;|,|·)\s*/).map(function(x){return aliases[x.toLowerCase()]||x;}).indexOf(g.quando.valor)>=0)return true;}else if (val(q[0], q.slice(1).join('.')) === g.quando.valor) return true;
  return g.campos.some(function (c) { return c.tipo === 'tabela' ? linhas(c.secao, c.chave).length : !!valorCampo(c); }); }
function val(sec, k) { var id = sec + '.' + k; return Object.prototype.hasOwnProperty.call(ST.draft, id) ? ST.draft[id] : gravado(sec, k); }
function fonteVal(c) { var f = fo(), L = c.fonte || []; for (var i = 0; i < L.length; i++) { var v = f[L[i]]; if (v != null && S(v) !== '' && typeof v !== 'object') return S(v); } return ''; }
function valorCampo(c) { return c.secao ? val(c.secao, c.chave) : fonteVal(c); }
function editavel(c) { return !!c.secao && c.editavel !== false && !c.calculado; }
function bloqueado(c) { return (c.chave === 'SERVIDOR' || c.chave === 'CORRETOR') && c.secao === 'producao' && ST.d && ST.d.gestor === false; }
function destino() { var v = val('producao', 'Destino'); return v === 'Monocrática' ? 'monocratica' : v === 'Outro destino' ? 'outro' : 'sessao'; }
/* destino confirmado: "Sessão" ou "Monocrática" (gravado pela triagem ou pelo seletor); vazio = a definir na triagem */
function destinoDef() { var v = val('producao', 'Destino'); return v === 'Monocrática' ? 'monocratica' : v === 'Sessão' ? 'sessao' : v === 'Outro destino' ? 'outro' : ''; } /* destino + situação (colegiado ou monocrática: pronto ou pendente; outro destino) no seletor da ficha */ function destSel() { var v = val('producao', 'Destino'); if (!v) return ''; if (v === 'Outro destino') return 'Outro destino|'; return v + '|' + (val('producao', 'Destino - Situação') || 'Pendente'); }
function abaDe(nome) { return (F().abas || []).filter(function (a) { return a.aba === nome; })[0]; }
function slug(s) { return N(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
var CE = 'Controles especiais';
function naLista() { return ((ST.d && ST.d.controles) || {}).naLista || {}; }
function vale(g) {
  var L = naLista();
  if (g === 'urgencia') return !!val('triagem', 'Urgência');
  if (g === 'monocratica') return val('producao', 'Destino') === 'Monocrática';
  if (g === 'meta') return !!L.metas || numerosMeta(val('triagem', 'META')).length > 0;
  if (g === 'sobrestamento') return !!L.sobrestados;
  if (g === 'sensivel') return val('controles', 'Sensível - Excluído') !== 'Sim' && (!!L.sensiveis || val('controles', 'Sensível - Incluído') === 'Sim');
  return false;
}
var ORDEM_CE = ['urgencia', 'monocratica', 'meta', 'sobrestamento', 'sensivel'];
function ativos() { return ORDEM_CE.filter(vale); }

/* ───── leitura do processo: regras, fluxo, pendências ───── */
function regras() {
  var L = [], u = val('triagem', 'Urgência'), sec = S(fo()['Seção Competente'] || fo()['Seção']), na = naLista();
  if (u) { var a = val('triagem', 'Urgência - Apreciação'); L.push(['Urgência', u + (a && !/^Pendente/.test(a) ? ' · ' + a.replace('Apreciada · ', '') : ' · pendente'), /^Apreciada/.test(a) ? 'ouro' : 'ruim']); }
  if (sec) L.push(['Seção', (sec.match(/\d+/) || [sec])[0] + (/\d/.test(sec) ? 'ª' : ''), 'neutro']);
  var mt = (na.metas && na.metas.metas) || numerosMeta(val('triagem', 'META'));
  if (mt.length) L.push(['Meta', mt.map(function (m) { return 'M' + m; }).join(' · '), 'ouro']);
  if (vale('sobrestamento')) L.push(['Sobrestado', val('controles', 'Sobrestamento - Tema') || (na.sobrestados.temasAuto || []).join(', ') || 'sim', 'warn']);
  if (vale('sensivel')) L.push(['Caso sensível', val('controles', 'Sensível - Categoria') || (na.sensiveis || {}).catAuto || 'sim', 'warn']);
  var g = [sim(val('triagem', 'AJG')) ? 'AJG' : '', sim(val('triagem', 'DPU (controle)')) ? 'DPU' : ''].filter(Boolean); if (g.length) L.push(['Gratuidade', g.join(' · '), 'neutro']);
  var imp = val('triagem', 'Impedimento / Suspeição'); if (imp && !/^(n[aã]o|nenhum)/i.test(imp)) L.push(['Impedimento', imp, 'ruim']);
  var st = val('pauta', 'Status de Julgamento'); if (st) L.push(['Status', st.charAt(0) + st.slice(1).toLowerCase(), /ADIADO|RETIRADO/.test(st) ? 'ouro' : 'ok']);
  return L;
}
function sessoes() { var s = (op().pauta || {}).sessoes; return Array.isArray(s) ? s.slice().sort(function (a, b) { return S(b.sessao || b.data).localeCompare(S(a.sessao || a.data)); }) : []; }
function fluxo() {
  var p = function (k) { return val('producao', k); }, ss = sessoes(), ult = ss[0] || {}, sessao = iso(ult.sessao || ult.data || val('pauta', 'Nova sessão de destino') || val('pauta', 'Sessão original'));
  var min = { etapa: 'Minutado', feito: !!iso(p('MINUTADO')), quem: p('SERVIDOR'), quando: brD(iso(p('MINUTADO'))) || 'sem data' };
  var cor = { etapa: 'Corrigido', feito: sim(p('CORRIGIDO')) || !!iso(p('Data da Revisão')), quem: p('CORRETOR'), quando: brD(iso(p('Data da Revisão'))) || (sim(p('CORRIGIDO')) ? 'feito' : 'aguardando') };
  var L = destino() === 'monocratica' ? [min, cor,
    { etapa: 'Assinado', feito: sim(p('Assinado')) || !!iso(p('Data da Assinatura')), quem: '', quando: brD(iso(p('Data da Assinatura'))) || (iso(p('Data da Liberação')) ? 'enviada em ' + brD(iso(p('Data da Liberação'))) : 'pendente') },
    { etapa: 'Publicada', feito: sim(p('Publicado')) || !!iso(p('Mono - Data da publicação')), quem: p('Decisão - ID') ? 'ID ' + p('Decisão - ID') : '', quando: brD(iso(p('Mono - Data da publicação'))) || 'a publicar', destino: true }]
    : [{ etapa: 'Pautado', feito: !!sessao, quem: ult.item ? 'item ' + ult.item : '', quando: sessao ? brD(sessao) : 'sem sessão' }, min, cor,
    { etapa: 'Liberado', feito: sim(p('LIBERADO')) || !!iso(p('Data da Liberação')), quem: '', quando: brD(iso(p('Data da Liberação'))) || 'pendente' },
    { etapa: 'Sessão', feito: !!(sessao && sessao <= hoje() && !/ADIADO|RETIRADO/.test(val('pauta', 'Status de Julgamento'))), quem: ult.item ? 'item ' + ult.item : '', quando: brD(sessao) || '—', destino: true }];
  var k = -1; L.forEach(function (s, j) { if (k < 0 && !s.feito) k = j; s.atual = j === k; });
  return L;
}
var ACAO = { Pautado: 'Incluir em pauta', Minutado: 'Minutar', Corrigido: 'Corrigir', Liberado: 'Liberar para a sessão', 'Sessão': 'Julgar em sessão', Assinado: 'Assinar', Publicada: 'Publicar a decisão' };
function pendencias() {
  var t = function (k) { return val('triagem', k); }, c = function (k) { return val('controles', k); }, L = [], na = naLista();
  if (t('O que falta sanar')) L.push([t('O que falta sanar'), 'Triagem']);
  if (N(t('Tempestividade')) === 'intempestivo') L.push(['Recurso intempestivo', 'Triagem']);
  if (N(t('Representação')) === 'negativo') L.push(['Representação irregular', 'Triagem']);
  if (N(t('Preparo')) === 'nao recolhido') L.push(['Preparo não recolhido', 'Triagem']);
  if (N(t('Mídias')) === 'faltante') L.push(['Mídias faltantes', 'Triagem']);
  var nv = ['Tempestividade', 'Preparo', 'Representação'].filter(function (k) { return !t(k) || N(t(k)) === 'nao verificado'; });
  if (nv.length) L.push(['A verificar: ' + nv.join(', ').toLowerCase(), 'Triagem']);
  if (sim(val('producao', 'Rev - Atenção')) || val('producao', 'Rev - Nota de atenção')) L.push([val('producao', 'Rev - Nota de atenção') || 'Revisão com ponto de atenção', 'Produção']);
  if (vale('urgencia') && !/^Apreciada/.test(t('Urgência - Apreciação'))) L.push(['Urgência aguardando apreciação' + (t('Urgência - Data') ? ' desde ' + brD(iso(t('Urgência - Data'))) : ''), CE]);
  if (vale('sobrestamento') && /retirar/i.test(c('Sobrestamento - Situação do precedente'))) L.push(['Retirar o sobrestamento', CE]);
  if (vale('sobrestamento') && iso(c('Sobrestamento - Previsão de retirada')) && iso(c('Sobrestamento - Previsão de retirada')) < hoje()) L.push(['Previsão de retirada vencida', CE]);
  if (vale('sensivel') && iso(c('Sensível - Próxima verificação')) && iso(c('Sensível - Próxima verificação')) <= hoje()) L.push(['Verificação do caso sensível ' + (iso(c('Sensível - Próxima verificação')) < hoje() ? 'vencida' : 'hoje'), CE]);
  if (vale('sensivel') && /Pendente de cumprimento|Descumprimento/.test(c('Sensível - Cumprimento'))) L.push([c('Sensível - Cumprimento'), CE]);
  if (vale('meta') && iso(c('Meta - Prazo da providência')) && iso(c('Meta - Prazo da providência')) < hoje()) L.push(['Providência da meta vencida', CE]);
  return L;
}

/* ───── casca ───── */
function ensureHost() {
  if (host && doc.body.contains(host)) return host;
  host = doc.createElement('div'); host.id = 'cmt-fx'; host.setAttribute('aria-hidden', 'true');
  /* menu do tipo de julgamento no cabeçalho: o quadro abre fixo, logo abaixo da pílula (a coluna do caso corta o que transborda) */
  host.addEventListener('toggle', function (e) { var d = e.target; if (!d.classList || !d.classList.contains('fx-tj-menu') || !d.open) return; var s = d.querySelector('summary'), p = d.querySelector('.fx-tj-pop'); if (!s || !p) return; var r = s.getBoundingClientRect(); p.style.top = Math.round(r.bottom + 4) + 'px'; p.style.left = Math.round(Math.min(r.left, innerWidth - 240)) + 'px'; }, true);
  host.addEventListener('click', onClick); host.addEventListener('change', onChange); host.addEventListener('input', onInput); host.addEventListener('paste', onPastePostit);
  host.addEventListener('dragover', function (ev) { if (!ST.teor || ST.view !== 'ficha') return; if ([].slice.call((ev.dataTransfer && ev.dataTransfer.types) || []).indexOf('Files') >= 0) { ev.preventDefault(); host.classList.add('is-drop'); } });
  host.addEventListener('dragleave', function (ev) { if (ev.target === host || !host.contains(ev.relatedTarget)) host.classList.remove('is-drop'); });
  host.addEventListener('drop', function (ev) { host.classList.remove('is-drop'); var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]; if (!f || !ST.teor) return; ev.preventDefault(); lerTxt(f); });
  doc.body.appendChild(host); return host;
}
function abrir(cnj, ad) {
  ensureHost();
  ST.ad = ad || ST.ad || {}; ST.cnj = cnjFmt(cnj); ST.d = null; ST.err = ''; ST.edit = false; ST.draft = {}; ST.busy = false; ST.view = 'ficha'; ST.mostra = {}; ST.histAll = false; ST.obsEd = false; ST.obsTx = ''; descartarTeor();
  ST.tab = tabNorm((ad && ad.aba) || 'resumo'); ST.vz = {};
  host.classList.add('on'); host.setAttribute('aria-hidden', 'false'); doc.documentElement.classList.add('cmt-fx-open');
  doc.addEventListener('keydown', onKey, true);
  render();
  var alvo = ST.cnj;
  Promise.resolve().then(function () { return ST.ad.carregar(alvo); }).then(function (d) {
    if (ST.cnj !== alvo) return;
    ST.d = d || {}; if (window.CMTForense) window.CMTForense.atual = ST.d.expediente || null; if (!ST.d.controles || !ST.d.controles.naLista) ST.d.controles = Object.assign({}, ST.d.controles, controlesDe(ST.d.fonte, ST.d.operacional));
    render(); requestAnimationFrame(function () { var dl = host.querySelector('.fx-dlg'); if (dl) dl.focus({ preventScroll: true }); });
  }).catch(function (e) { if (ST.cnj !== alvo) return; ST.err = (e && e.message) || String(e); render(); });
}
function fechar(force) {
  if (!host) return;
  if (!force && Object.keys(ST.draft).length && !window.confirm('Descartar as alterações não salvas da ficha?')) return;
  descartarTeor(); host.classList.remove('on', 'is-drop'); host.setAttribute('aria-hidden', 'true'); host.innerHTML = '';
  doc.documentElement.classList.remove('cmt-fx-open'); doc.removeEventListener('keydown', onKey, true); ST.edit = false; ST.draft = {};
}
function passo(n) {
  var L = ST.ad.lista || [], i = L.map(dg).indexOf(dg(ST.cnj)); if (L.length < 2 || i < 0) return;
  if ((Object.keys(ST.draft).length || (ST.obsEd && S(ST.obsTx) !== S(val('origem', 'Observações')))) && !window.confirm('Descartar as alterações não salvas da ficha?')) return;
  var ad = Object.assign({}, ST.ad, { aba: ST.tab }); abrir(L[(i + n + L.length) % L.length], ad);
}
function onKey(ev) {
  if (!host || !host.classList.contains('on')) return;
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (ST.view === 'doc') { ST.view = 'ficha'; render(); return; } if (ST.teor) { fecharTeor(); return; } fechar(); return; }
  if (ev.target.closest && ev.target.closest('input,select,textarea')) return;
  if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && ev.altKey) { ev.preventDefault(); passo(ev.key === 'ArrowDown' ? 1 : -1); }
}
function avisar(t, tipo) { try { if (ST.ad.avisar) ST.ad.avisar(t, tipo); } catch (e) {} }

/* ───── desenho ───── */
function render() {
  if (!host) return;
  var m = host.querySelector('.fx-main'), y = m ? m.scrollTop : 0, b = host.querySelector('.fx2-body'), yb = b ? b.scrollTop : 0, tb = render._tab;
  host.innerHTML = ST.view === 'doc' && ST.d ? docView() : fichaView();
  var m2 = host.querySelector('.fx-main'); if (m2) m2.scrollTop = y;
  /* no celular a ficha rola inteira (.fx2-body): mantém a posição; ao trocar de aba, volta ao início da aba e mostra a aba ativa na faixa */
  var b2 = host.querySelector('.fx2-body'), nv = host.querySelector('.fx2-nav'), sel = host.querySelector('.fx2-nav [aria-selected="true"]');
  if (b2) { b2.scrollTop = tb !== undefined && tb !== ST.tab && nv ? Math.min(yb, nv.offsetTop - b2.offsetTop) : yb; }
  if (sel && sel.parentNode.scrollWidth > sel.parentNode.clientWidth) sel.parentNode.scrollLeft = sel.offsetLeft - (sel.parentNode.clientWidth - sel.offsetWidth) / 2;
  /* linha única das Etapas: se não couber, rola até deixar o "agora" à vista */
  var tr1 = host.querySelector('.fx2-tr1'), ag = tr1 && tr1.querySelector('li[aria-current]'); if (tr1 && ag && tr1.scrollWidth > tr1.clientWidth) tr1.scrollLeft = Math.max(0, ag.offsetLeft - tr1.clientWidth / 2 + ag.offsetWidth / 2);
  render._tab = ST.tab;
}
/* 12/12/2026 (pedido do gestor): o pronunciamento do processo com a cor registrada no vocabulário único (vocabulario.json › cores),
   a mesma da HERO: acórdão, monocrática terminativa, interlocutória ou despacho */
function fxPronCor(k) { var V0 = window.VOC, c = V0 && V0.cor ? V0.cor(k) : null; return c || { rotulo: k, cor: '#9aa3a6', texto: '#5b666a', claro: '#eef0ef' }; }
function fxPron() { var d = S(val('producao', 'Destino')), t = S(val('producao', 'Mono - Tipo de ato')), k = d === 'Sessão' ? 'Acórdão' : d === 'Monocrática' ? (t || 'Decisão monocrática (art. 932)') : '';
  if (!k) return ''; var c = fxPronCor(k);
  return '<span class="fx-pron" title="Pronunciamento" style="display:inline-block;margin-left:8px;padding:1px 7px;border-radius:2px;border:1px solid ' + c.texto + ';background:' + c.claro + ';color:' + c.texto + ';font:600 10px/16px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;vertical-align:middle;white-space:nowrap">' + E(c.rotulo || k) + '</span>'; }
function cabecalho() {
  var f = fo(), cl = S(f.classe_judicial || f.Classe || f['Descrição da Classe']), as = S(f.Assunto || f.Assunto_Principal || f.assunto_judicial);
  var partes = [S(f.polo_ativo || f.Polo_Ativo || f['Polo Ativo']), S(f.polo_passivo || f.Polo_Passivo || f['Polo Passivo'])].filter(Boolean).join(' × ');
  var L = ST.ad.lista || [], i = L.map(dg).indexOf(dg(ST.cnj));
  var nav = L.length > 1 && i >= 0 ? '<button type="button" class="fx-sq" data-fx="ant" title="Processo anterior (Alt+↑)">' + svg('back') + '</button><span class="fx-note">' + (i + 1) + ' de ' + L.length + '</span><button type="button" class="fx-sq" data-fx="prox" title="Próximo processo (Alt+↓)">' + svg('fwd') + '</button>' : '';
  return '<header class="fx-head"><span class="fx-ic">' + svg('ficha') + '</span>' +
    '<div class="fx-tt"><span>' + E(['Ficha do processo', cl, as].filter(Boolean).join(' · ')) + '</span><div class="fx-num"><h2 id="fx-titulo">' + E(ST.cnj) + '</h2><button type="button" class="fx-sq" data-fx="copiar-num" aria-label="Copiar número do processo" title="Copiar número">' + svg('copy') + '</button>' + fxPron() + '</div>' + (partes ? '<small>' + E(partes) + '</small>' : '') + '</div>' +
    '<div class="fx-acts" role="group" aria-label="Ações da ficha">' + (window.CMTInteiroTeor && ST.d && !ST.err && (!ST.ad.leitura || ST.ad.teor) ? '<button type="button" class="fx-pill' + (ST.teor ? ' is-on' : '') + '" data-fx="teor" title="Importar o inteiro teor (.txt do PJe ou .md da extensão TecJustiça): lista os documentos e sugere os campos; grava só o que for confirmado">' + svg('txt') + 'Inteiro teor</button>' : '') + (ST.d && !ST.err ? '<button type="button" class="fx-pill" data-fx="teor-json" title="Baixar o inteiro teor extraído do PJe (.json): lista de peças com ID, tipo e data de juntada, e o texto de cada uma">' + svg('txt') + 'Baixar .json</button>' : '') + nav + '</div>' +
    '<button type="button" class="fx-sq fx-x" data-fx="fechar" aria-label="Fechar" title="Fechar (Esc)">' + svg('x') + '</button></header>';
}
function faixa() {
  var R = regras(), FL = fluxo();
  return '<div class="fx-strip"><div class="fx-rules"><span class="fx-k">' + svg('rule') + 'Regras</span>' +
    (R.length ? R.map(function (r) { return '<span class="fx-chip t-' + r[2] + '"><i>' + E(r[0]) + '</i>' + E(r[1]) + '</span>'; }).join('') : '<span class="fx-dim">sem regras calculadas</span>') + '</div>' +
    '<ol class="fx-flow" aria-label="Fluxo do processo">' + FL.map(function (s, j) {
      return '<li class="' + (s.feito ? 'is-done' : s.atual ? 'is-cur' : 'is-todo') + '"' + (s.atual ? ' aria-current="step"' : '') + '><span class="fx-dot">' + (s.feito ? svg('ok') : s.atual ? '<i></i>' : '') + '</span>' + (j < FL.length - 1 ? '<span class="fx-line"></span>' : '') +
        (s.destino ? '<select class="fx-dest-sel" data-fx-destino' + (ST.ad.leitura ? ' disabled' : '') + ' aria-label="Destino do julgamento" title="Destino do julgamento: sessão (acórdão) ou decisão monocrática">' + [['', 'A definir'], ['Sessão|Pronto para julgar', 'Colegiado · pronto'], ['Sessão|Pendente', 'Colegiado · pendente'], ['Monocrática|Pronto para julgar', 'Monocrática · pronta'], ['Monocrática|Pendente', 'Monocrática · pendente'], ['Outro destino|', 'Outro destino final']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === destSel() ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' : '<b>' + E(s.etapa) + '</b>') +
        '<small>' + E([s.quem, s.quando].filter(Boolean).join(' · ')) + '</small></li>';
    }).join('') + '</ol></div>';
}
function abas() {
  var P = pendencias(), L = [['resumo', 'Resumo', 0]];
  (F().abas || []).forEach(function (a) { if (a.aba === PAUTA) return; var n = a.aba === CE ? (ST.v2 ? ativos().filter(function (g) { return g !== 'monocratica'; }).length : ativos().length + P.filter(function (p) { return p[1] === PAUTA; }).length) : P.filter(function (p) { return p[1] === a.aba || (ST.v2 && a.aba === 'Produção' && p[1] === PAUTA); }).length; if (a.aba === 'Produção') L.push(['Julgamento', 'Julgamento', 0]); L.push([a.aba, a.aba === CE ? (ST.v2 ? 'Monitoramento' : ROT_CE) : a.aba, n, a.aba === CE]); if (a.aba === 'Processo') L.push(['Autos', 'Autos', 0]); });
  if(!L.some(function(a){return a[0]==='Histórico';}))L.push(['Histórico','Histórico',0]);
  return L;
}
/* ───── casca v2: topo fino; à esquerda o caso, as etapas, as regras e as pendências; à direita as abas (mesmos campos) ───── */
/* grupos que a coluna do processo já mostra (etapas): saem da aba na leitura e voltam no modo de edição */
var FX2_SO_LADO = ['Liberação para a sessão'];
var FX2_COR = { Pautado: 'p', Minutado: 'm', Corrigido: 'c', Liberado: 'l', 'Sessão': 's', Assinado: 'a', Publicada: 's' };
var FX2_IC = { Pautado: '<path d="M19 17V5a2 2 0 0 0-2-2H4"/><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/><path d="M12.5 6v7M11 13h3M9.8 7.2h5.4M9.8 7.2l-1.1 2.6a1.1 1.1 0 0 0 2.2 0zM15.2 7.2l-1.1 2.6a1.1 1.1 0 0 0 2.2 0z"/>', Minutado: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', Corrigido: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', Liberado: '<path d="M4 12l15-7-5 15-3-6z"/>', 'Sessão': '<path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6z"/>', Assinado: '<path d="M4 17c3-6 5-9 7-9s0 8 2 8 2-4 4-4 2 3 4 3M4 21h16"/>', Publicada: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>' };
/* paleta das fases e destinos (12/12/2026, pedido do gestor): destinos pela cor do pronunciamento final — colegiado = acórdão #33b46d, monocrática = monocrática terminativa #3360b4 —, outro destino azul-aço;
   entrada ouro, triagem petróleo, pendência âmbar, sobrestamento ameixa, ED terracota, recursos internos tijolo, prazos e expedientes cinza.
   As etapas da produção seguem as cores e os símbolos das Etapas da HERO (--k-*): minuta, dúvida, correção, devolutiva, liberação. Variáveis --fl-* e --k-* em ficha-dialogo.css. */
var FX_FL = { g1: '#c9a21c', g2: '#e0a21b', g3: '#e0661b', ic: '#b23a2e', desp: 'var(--pr-desp)', int: 'var(--pr-int)', ent: 'var(--fl-ent)', tri: 'var(--fl-tri)', pen: 'var(--fl-pen)', ok: 'var(--k-lib)', sessao: 'var(--fl-ses)', monocratica: 'var(--fl-mon)', outro: 'var(--fl-out)', sob: 'var(--fl-sob)', ed: 'var(--fl-ed)', ai: 'var(--fl-ai)',
  min: 'var(--k-min)', duv: 'var(--k-duv)', rev: 'var(--k-rev)', dev: 'var(--k-dev)', lib: 'var(--k-lib)' };
/* 12/12/2026 (pedido do gestor): símbolos do destino — colegiado (o tribunal: frontão e três colunas) e monocrática terminativa (a coluna com a pena) */
var FX_IC = { col: '<path d="M3 9 12 4l9 5z"/><path d="M4.5 11h15"/><path d="M7 13v5M12 13v5M17 13v5"/><path d="M4 20h16"/>', mono: '<path d="M5 3.5h14"/><circle cx="5.5" cy="5" r="1.5"/><circle cx="18.5" cy="5" r="1.5"/><path d="M8 7h8"/><path d="M9 9v4M12 9v4M15 9v4"/><path d="M8.5 14.5h7l1 2.5L12 22l-4.5-5z"/><path d="M12 18.2V22"/><circle cx="12" cy="17.3" r=".7"/>', ato: '<path d="M7 4h10M7 20h10M9 8h6M9 12h6M9 16h4"/>', ic: '<path d="M12 3 2 20h20z" stroke="#a9a293"/><path d="M12 10v4M12 17h.01"/>', ent: '<path d="M3 12h11"/><path d="M10 8l4 4-4 4"/><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/>', dc: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>', tri: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  ins: '<path d="M12 8v5M12 16.5v.5"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>', apr: '<path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6z"/>', sob: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  et: '<path d="M4 12h4l3-8 4 16 3-8h2"/>', min: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', rev: '<path d="M20 6 9 17l-5-5"/>', env: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  ass: '<path d="M4 17c3-6 5-9 7-9s0 8 2 8 2-4 4-4 2 3 4 3M4 21h16"/>', pau: '<path d="M19 17V5a2 2 0 0 0-2-2H4"/><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/><path d="M12.5 6v7M11 13h3M9.8 7.2h5.4M9.8 7.2l-1.1 2.6a1.1 1.1 0 0 0 2.2 0zM15.2 7.2l-1.1 2.6a1.1 1.1 0 0 0 2.2 0z"/>', pub: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' };
var FX_ETK = { Pautado: ['pau', 'sessao'], Minutado: ['min', 'min'], Corrigido: ['rev', 'rev'], Liberado: ['env', 'lib'], 'Sessão': ['col', 'sessao'], Assinado: ['ass', 'lib'], Publicada: ['mono', 'monocratica'] };
var FX_DEST_ROT = { sessao: 'Colegiado', monocratica: 'Monocrática', outro: 'Outro destino' };
/* fase recursal atual pelo tipo de julgamento: ED (terracota) e recursos internos — agravo interno, juízo de retratação — (tijolo) */
function fxFaseRec() { var j = N(val('triagem', 'Tipo de Julgamento') || val('triagem', 'Padrão - Espécie'));
  return /embargos de declara|\bed\b/.test(j) ? ['ed', 'Embargos de declaração'] : /agravo interno|agint|retratac/.test(j) ? ['ai', /retratac/.test(j) ? 'Juízo de retratação' : 'Agravo interno'] : null; }
/* linha da triagem: chegada, autos, análise, pendências (instrução e apreciação, com a resolução), sobrestamento e o destino definido */
function fluxoTri() { var f = fo(), t = function (k) { return val('triagem', k); }, ent = /recebidos da unidade|triagem de gabinete|analisar tipo de decis|recebidos com ed|recebidos com embargos/i.test(S(f.tarefa_atual));
  var cheg = iso(ent ? f.data_entrada_tarefa : (f['data_distribuição'] || f.data_distribuicao || f.Data_Distribuicao || f.data_entrada_tarefa));
  var dd = destinoDef(), conf = iso(t('Destino - Confirmado em')), triado = S(t('Status da triagem')) === 'Triado', item = !!(sessoes()[0] || {}).item, destinado = !!conf || (!!dd && triado) || item || !!iso(val('producao', 'MINUTADO'));
  var lido = !!S(val('origem', 'Autos - Inteiro teor'));
  var L = [{ etapa: 'Chegada', k: 'ent', ic: 'ent', feito: true, quando: brD(cheg) || '—', quem: ent ? 'tarefa de entrada' : 'distribuição' },
    { etapa: 'Autos', k: 'tri', ic: 'dc', feito: lido, quando: lido ? S(val('origem', 'Autos - Inteiro teor')).replace(/ em peças secundárias| sem texto/, '') : 'a ler', fixo: true },
    { etapa: 'Análise', k: 'tri', ic: 'tri', feito: triado || destinado, quando: triado || destinado ? 'feita' : 'a triar', quem: t('Destino - Confirmado por') }];
  /* 12/12/2026 (pedido do gestor): cada pendência (quadrado) seguida dos atos ligados a ela (quadrado tracejado); atos sem pendência depois */
  var RAW = S(t('O que falta sanar')).split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean), TR = (fxTrMap() || { passos: [] }).passos.filter(function (p) { return p && p.tipo === 'ato' && p.previo; }), usados = [];
  var atoNo = function (p) { var pr = N(p.pronunciamento || p.texto), k = /interloc|urgenc/.test(pr) ? 'int' : /despacho/.test(pr) ? 'desp' : 'tri';
    return { etapa: k === 'int' ? 'Interloc.' : k === 'desp' ? 'Despacho' : 'Ato gab.', k: k, ic: 'ato', feito: !!p.feito, quando: p.feito ? 'proferido' : 'a proferir', quem: [p.pronunciamento, p.teor || p.texto, p.fundamento].filter(Boolean).join(' · '), pend: true, ato: true }; };
  RAW.slice(0, 3).forEach(function (l) { var p = fxPd(l), ap = p.t === 'apr', base = l.replace(/^✓\s*/, '');
    L.push({ etapa: ap ? 'Apreciação' : p.t === 'inst' ? 'Instrução' : 'Pendência', k: p.ok ? 'ok' : p.g ? 'g' + p.g : 'pen', ic: p.ok ? 'ok' : ap ? 'apr' : 'ins', feito: p.ok, quando: p.ok ? (ap ? 'apreciada' : 'sanada') : 'aberta', quem: (p.g ? 'grau ' + p.g + ' · ' : '') + (p.obj ? p.obj + ' · ' : '') + p.txt, pend: true });
    TR.forEach(function (a, j) { if (usados.indexOf(j) < 0 && S(a.pendencia).replace(/^✓\s*/, '') === base) { usados.push(j); L.push(atoNo(a)); } }); });
  if (RAW.length > 3) { var R3 = RAW.slice(3).map(fxPd); L.push({ etapa: '+' + (RAW.length - 3), k: 'pen', ic: 'ins', feito: R3.every(function (p) { return p.ok; }), quando: 'pendências', quem: R3.map(function (p) { return p.txt; }).join(' · '), pend: true }); }
  TR.forEach(function (a, j) { if (usados.indexOf(j) < 0 && (RAW.length <= 3 || !S(a.pendencia))) L.push(atoNo(a)); });
  var P = RAW.map(fxPd);
  if (vale('sobrestamento')) L.push({ etapa: 'Sobrestado', k: 'sob', ic: 'sob', feito: false, quando: S(val('controles', 'Sobrestamento - Tema')) || 'suspenso', quem: val('controles', 'Sobrestamento - Motivo'), sob: true });
  L.push({ etapa: 'Destino', k: dd || 'sessao', ic: dd === 'monocratica' ? 'mono' : dd === 'sessao' ? 'col' : 'et', feito: destinado, quando: dd ? FX_DEST_ROT[dd] : 'a definir', quem: brD(conf), destino: true, semCor: !dd });
  var k = -1; L.forEach(function (s, j) { if (k < 0 && !s.feito && !s.fixo && !s.pend) k = j; s.atual = j === k; });
  return { L: L, destinado: destinado, abertas: P.filter(function (p) { return !p.ok; }).length }; }
function fxTrilha(L, rot, cor, sub) { var n = L.length, iCur = L.findIndex(function (x) { return !x.feito && !x.fixo; }), p = n > 1 ? Math.round(Math.max(0, iCur < 0 ? n - 1 : iCur) / (n - 1) * 100) : 0;
  return '<div class="fx2-tr" style="--T:' + cor + '"><p class="fx2-trh"><b>' + E(rot) + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</p><ol class="fx2-et" style="--n:' + n + ';--p:' + p + '%" aria-label="' + E(rot) + '"><i class="fx2-ln"><i></i></i>' +
    L.map(function (x) { var c = x.semCor ? '#9aa3a8' : FX_FL[x.k] || '#9aa3a8', q = S(x.quando);
      return '<li class="' + (x.pend ? 'is-pd ' + (x.feito ? '' : 'is-open ') : '') + (x.feito ? 'is-done' : x.atual ? 'is-cur' : '') + (x.sob ? ' is-sob' : '') + '" style="--C:' + c + '"' + (x.atual ? ' aria-current="step"' : '') + ' title="' + E([x.etapa, x.quem, x.quando].filter(Boolean).join(' · ')) + '">' + (x.atual ? '<em class="fx2-ag">agora</em>' : '') + '<span class="fx2-c">' + fx2Sv(x.feito && !x.pend && x.ic !== 'ent' ? FX_IC.ok : FX_IC[x.ic] || '', 14) + '</span><b>' + E(x.etapa) + '</b><small>' + E(/^\d{2}\/\d{2}\/\d{4}$/.test(q) ? q.slice(0, 5) : q && !/^(sem data|pendente|aguardando|sem sessão)$/.test(q) ? q : '—') + '</small></li>'; }).join('') + '</ol></div>'; }
/* 12/12/2026 (pedido do gestor): uma linha só, da chegada ao destino final — entrada e triagem, pendências e resoluções, destino definido e as etapas do julgamento —,
   com as faixas de cada fase em cima (cor da fase) e um só "agora" */
function fxEtCont(FL) { var T = fluxoTri().L.filter(function (x) { return !x.pend && !x.sob; }), L = T.concat(FL); return L.filter(function (x) { return x.feito; }).length + ' de ' + L.length; }
function fxTrilhas(FL) { var T = fluxoTri(), dd = destinoDef(), d = destino(), fr = fxFaseRec(), cor = FX_FL[d] || FX_FL.sessao;
  var P = FL.map(function (x) { var m = FX_ETK[x.etapa] || ['et', d]; return { etapa: x.etapa === 'Minutado' ? 'Minuta' : x.etapa === 'Corrigido' ? (d === 'monocratica' ? 'Revisão' : 'Correção') : x.etapa === 'Liberado' ? 'Liberação' : x.etapa === 'Assinado' ? 'Assinada' : x.etapa, ic: m[0], k: x.destino ? d : m[1], feito: x.feito, quando: x.quando, quem: x.quem, semCor: !dd && !x.feito, fim: !!x.destino }; });
  var L = T.L.concat(P), n = L.length, nT = T.L.length, cur = -1;
  L.forEach(function (x, j) { x.atual = false; if (cur < 0 && !x.feito && !x.fixo && !x.pend && (j < nT || T.destinado)) cur = j; });
  /* intercorrências em aberto (moldura triangular) entram no ponto do "agora": retêm o andamento */
  var IC = S(val('triagem', 'Intercorrências')).split(/\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^✓/.test(x); }).map(function (x) { return { etapa: 'Intercorr.', k: 'ic', ic: 'ic', feito: false, quando: 'em aberto', quem: x, pend: true, icor: true }; });
  if (IC.length) { var at = cur >= 0 ? cur : L.length; L.splice.apply(L, [at, 0].concat(IC)); if (cur >= 0) cur += IC.length; if (at < nT) nT += IC.length; n = L.length; }
  if (cur >= 0) L[cur].atual = true;
  var p = n > 1 ? Math.round(Math.max(0, cur < 0 ? n - 1 : cur) / (n - 1) * 100) : 0, b = n > 1 ? Math.round((nT - 1) / (n - 1) * 100) : 100;
  var corJ = dd ? cor : '#9aa3a8', rot2 = (dd ? FX_DEST_ROT[dd] : 'Julgamento · destino a definir');
  var seg = '<div class="fx2-segs" style="--n:' + n + '"><span style="grid-column:1/span ' + nT + ';--T:var(--fl-tri)"><b>Entrada e triagem</b>' + (T.abertas ? '<small>' + T.abertas + ' pend.</small>' : '') + '</span><span style="grid-column:' + (nT + 1) + '/span ' + (n - nT) + ';--T:' + corJ + '">' + (dd === 'sessao' || dd === 'monocratica' ? fx2Sv(dd === 'sessao' ? FX_IC.col : FX_IC.mono, 11) : '') + '<b>' + E(dd ? 'Julgamento · ' + rot2 : rot2) + '</b>' + (fr ? '<i style="--F:' + FX_FL[fr[0]] + '">' + E(fr[0] === 'ed' ? 'ED' : fr[1] === 'Agravo interno' ? 'AgInt' : 'JR') + '</i>' : '') + '</span></div>';
  return '<div class="fx2-tr fx2-tr1" style="--T:var(--fl-tri);--T2:' + corJ + ';--b:' + b + '%">' + seg + '<ol class="fx2-et" style="--n:' + n + ';--p:' + p + '%;--bb:' + (p > 0 ? Math.round(b / p * 1000) / 10 : 100) + '%" aria-label="Etapas do processo"><i class="fx2-ln"><i></i></i>' +
    L.map(function (x, j) { var c = x.semCor ? '#9aa3a8' : FX_FL[x.k] || '#9aa3a8', q = S(x.quando);
      return '<li class="' + (x.pend ? 'is-pd ' + (x.feito ? '' : 'is-open ') : '') + (x.ato ? 'is-ato ' : '') + (x.icor ? 'is-ic ' : '') + (x.feito ? 'is-done' : x.atual ? 'is-cur' : '') + (x.sob ? ' is-sob' : '') + (j === nT ? ' is-j0' : '') + '" style="--C:' + c + '"' + (x.atual ? ' aria-current="step"' : '') + ' title="' + E([x.etapa, x.quem, x.quando].filter(Boolean).join(' · ')) + '">' + (x.atual ? '<em class="fx2-ag">agora</em>' : '') + '<span class="fx2-c">' + fx2Sv(x.feito && (!x.pend || x.ato) && !/^(ent|col|mono)$/.test(x.ic) ? FX_IC.ok : FX_IC[x.ic] || '', x.icor ? 26 : 13) + '</span><b>' + E(x.etapa) + '</b><small>' + E(/^\d{2}\/\d{2}\/\d{4}$/.test(q) ? q.slice(0, 5) : q && !/^(sem data|pendente|aguardando|sem sessão)$/.test(q) ? q : '—') + '</small></li>'; }).join('') + '</ol></div>'; }
function fx2Sv(d, n) { return '<svg viewBox="0 0 24 24" width="' + (n || 13) + '" height="' + (n || 13) + '" aria-hidden="true">' + d + '</svg>'; }
function fx2Cl(c) { var k = N(c), M = { 'apelacao civel': 'ApCiv', 'apelacao criminal': 'ApCrim', 'agravo de instrumento': 'AI', 'remessa necessaria civel': 'RemNecCiv', 'remessa necessaria': 'RemNec', 'agravo interno': 'AgInt', 'embargos de declaracao': 'ED', 'mandado de seguranca': 'MS', 'conflito de competencia': 'CC' }; return M[k] || c; }
/* bloco Monocrática (fim da Produção, quando o destino é monocrática): o título do caso, como no prontuário das monocráticas */
function fx2MonoX() { try { return JSON.parse(((op().controles || {})._monoExtra) || '{}'); } catch (e) { return {}; } }
function fx2Mono() {
  var x = fx2MonoX();
  return card('Caso da monocrática', (x.titulo ? '<p class="fx2-tit">' + E(x.titulo) + '</p><p class="fx-note">título do caso · aparece no painel do Desembargador (edite no prontuário das monocráticas)</p>' : '<p class="fx-dim">Sem título do caso. Ele é escrito no prontuário das monocráticas e aparece no painel do Desembargador.</p>') +
    '', { cls: 'fx2-monoc' });
}
document.addEventListener('click', function (ev) { var t = ev.target && ev.target.closest && ev.target.closest('#cmt-fx [data-fx-pmv]'); if (!t) return; ST.pmv = t.getAttribute('data-fx-pmv'); ST.pmvCnj = ST.cnj; render(); });
/* sinalizações dos prontuários (Pauta e Monocráticas): intercorrência, pendências e avisos, mais as pendências calculadas pela ficha */
function fx2Sinais() {
  var SG = (ST.d && ST.d.sinais) || [], I = [], dt = function (p) { return [p.por, p.ok ? 'resolvida' + (p.okEm || p.resolvidaEm ? ' em ' + brD(iso(p.okEm || p.resolvidaEm)) : '') : p.em ? brD(iso(p.em)) : ''].filter(Boolean).join(' · '); };
  SG.forEach(function (o) {
    if (o.intercor) I.push({ k: 'ic', ok: !!o.intercorOk, t: o.intercorTipo || 'Intercorrência', d: o.intercor, m: [o.origem, o.intercorChamado ? 'chamado ' + o.intercorChamado : '', o.intercorOk ? 'resolvida' : 'retém a liberação'].filter(Boolean).join(' · ') });
    if (!o.intercor && /^(adiad|retirad)/i.test(o.resultado || '')) I.push({ k: 'ic', ok: !!o.retidoOk, t: /^adiad/i.test(o.resultado) ? 'Adiado' : 'Retirado de pauta', d: o.resultado, m: o.origem });
    (o.pendencias || []).forEach(function (p) { if (p && p.desc) I.push({ k: 'pd', ok: !!p.ok, t: 'Pendência', d: p.desc, m: [o.origem, dt(p)].filter(Boolean).join(' · ') }); });
    (o.avisos || []).forEach(function (p) { if (p && p.desc) I.push({ k: 'av', ok: !!p.ok, t: 'Aviso', d: p.desc, m: [o.origem, dt(p)].filter(Boolean).join(' · ') }); });
  });
  var sf=[['ic','Intercorrência','Intercorrências'],['pd','Pendência','O que falta sanar'],['av','Aviso','Avisos']];
  sf.forEach(function(z){S(val('triagem',z[2])).split(/\n+/).map(function(x){return x.trim();}).filter(Boolean).forEach(function(x){var ok=/^✓\s*/.test(x),d=x.replace(/^✓\s*/,'');if(!I.some(function(i){return i.k===z[0]&&N(i.d)===N(d);}))I.push({k:z[0],ok:ok,t:z[1],d:d,m:'Ficha do processo'});});});
  var P = pendencias().filter(function(x){return x[0]!==val('triagem','O que falta sanar');}), man = I.map(function (x) { return N(x.d); });
  P.forEach(function (x) { if (man.indexOf(N(x[0])) < 0) I.push({ k: 'pd', ok: false, t: 'Pendência · calculada', d: x[0], m: 'ficha · aba ' + (x[1] === CE ? ROT_CE : x[1] === PAUTA ? 'Produção' : x[1]), tab: x[1] }); });
  var n = function (k) { return I.filter(function (x) { return x.k === k && !x.ok; }).length; }, ab = I.filter(function (x) { return !x.ok; }), rs = I.filter(function (x) { return x.ok; });
  var li = function (x) { return '<' + (x.tab ? 'button type="button" data-fx-tab="' + E(x.tab) + '"' : 'div') + ' class="fx2-sg k-' + x.k + (x.ok ? ' is-ok' : '') + '"><em>' + E(x.t) + '</em><span>' + E(x.d) + '</span><small>' + E(x.m) + '</small></' + (x.tab ? 'button' : 'div') + '>'; };
  return '<section class="fx2-m"><p class="fx2-sh"><span class="fx2-ic">' + fx2Sv('<path d="M5 21V4h11l-2 4 2 4H5"/>') + '</span>Sinalizações<i>registre e resolva no prontuário</i></p>' +
    '<div class="fx2-cnt">' + [['ic', 'intercorrência', 'intercorrências'], ['pd', 'pendência', 'pendências'], ['av', 'aviso', 'avisos']].map(function (c) { var v = n(c[0]); return '<span class="k-' + c[0] + (v ? ' on' : '') + '"><b>' + v + '</b>' + (v === 1 ? c[1] : c[2]) + '</span>'; }).join('') + '</div>' +
    (ab.length ? ab.map(li).join('') : '<p class="fx2-ok">' + svg('ok') + 'Nenhuma sinalização em aberto</p>') + (rs.length ? '<details class="fx2-rs"><summary>' + rs.length + (rs.length > 1 ? ' resolvidas' : ' resolvida') + '</summary>' + rs.map(li).join('') + '</details>' : '') + (ST.edit&&!ST.ad.leitura?'<details class="fx2-rs"><summary>Editar sinalizações da ficha</summary>'+sf.map(function(z){return '<label style="display:block;margin:8px 0"><span class="fx-lab">'+E(z[1])+'</span><textarea style="width:100%;box-sizing:border-box" rows="3" data-fx-k="'+E('triagem.'+z[2])+'" aria-label="'+E(z[1])+'">'+E(val('triagem',z[2]))+'</textarea></label>';}).join('')+'</details>':'') + '</section>';
}
/* anotações dos prontuários (Notas sobre o caso), como mensagens */
function fx2Anot(dentro) {
  var L = []; ((ST.d && ST.d.sinais) || []).forEach(function (o) { (o.notas || []).forEach(function (n) { if (n && n.tx) L.push({ tx: n.tx, por: n.por || '', em: n.em || '', o: o.origem }); }); });
  var log=S(val('origem','Observações'));
  log.split(/\n+/).filter(Boolean).forEach(function(l){var m=/^(\d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?)\s*·\s*(?:([^·]+?)\s*·\s*)?(.+)$/.exec(l),tx=m?m[3]:l;if(!L.some(function(n){return n.tx===tx&&(!m||!m[2]||n.por===m[2]);}))L.push({tx:tx,por:m&&m[2]||'',em:'',data:m&&m[1]||'',o:'Ficha / HERO'});});
  L.sort(function (a, b) { return S(a.em).localeCompare(S(b.em)); });
  var campos=[['Detalhamento do caso','Detalhamento do caso'],['Síntese Processual','Síntese processual'],['Síntese Fática','Síntese fática'],['Alegações','Questões controvertidas']].map(function(z){return {secao:'triagem',chave:z[0],rotulo:z[1],tipo:'texto-longo'};});
  var notas=grade(ST.edit?campos:campos.filter(temValor));
  if(ST.edit&&!ST.ad.leitura)notas+='<details style="margin:8px 0"><summary>Editar notas compartilhadas com a HERO</summary>'+campo({secao:'origem',chave:'Observações',rotulo:'Notas sobre o caso',tipo:'texto-longo'})+'</details>';
  var ini = function (n) { n = S(n); var p = n.split(/[\s\/]+/).filter(Boolean); return n ? (p.length > 1 ? p[0][0] + p[1][0] : n.slice(0, 2)).toUpperCase() : '—'; };
  var hr = function (v) { var d = new Date(v); return isNaN(d) ? '' : brD(iso(v)).slice(0, 5) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  var corpoAn = notas+(L.length ? '<div class="fx2-nts">' + L.map(function (n) { return '<div class="fx2-nt"><span class="fx2-av">' + E(ini(n.por)) + '</span><div><p>' + E(n.tx) + '</p><small>' + E([n.por, n.data||hr(n.em), n.o].filter(Boolean).join(' · ')) + '</small></div></div>'; }).join('') + '</div>' : '<p class="fx-dim">Sem anotações. As notas escritas nos prontuários da Pauta e das Monocráticas aparecem aqui.</p>');
  if (dentro) return '<div class="fx2-anot-in"><h4 style="margin:12px 0 4px">Anotações · questões, sínteses e notas (as mesmas da HERO)</h4>' + corpoAn + '</div>';
  return card('Anotações', corpoAn, { cls: 'fx2-anot', nota: L.length ? L.length + (L.length > 1 ? ' notas' : ' nota') : '' });
}
/* 12/12/2026 (pedido do gestor): Acompanhamento no Resumo, como o painel Acompanhamento da HERO — responsável, sinalizações
   (pendências, intercorrências, avisos) e as pendências calculadas pela ficha; as Anotações (questões, sínteses, notas) ficam em Processo › 02 */
/* pronunciamentos e pendências (regra do gestor, Regras gerais › Pronunciamentos e pendências): pendência de instrução → despacho
   (providência às partes ou à secretaria) ou ato do gabinete; pendência de apreciação (tutela, liminar e afins) → decisão interlocutória;
   nenhuma muda o destino. Usa os campos que já existem: Pendências (O que falta sanar), Próxima ação, Urgência e Urgência - Apreciação. */
/* pendências no mesmo registro da HERO (0.88.0): linhas de triagem.O que falta sanar, "[Instrução] …" ou "[Apreciação · pedido] …"; "✓ " = sanada */
/* grau da pendência (12/12/2026, pedido do gestor): {1} leve, {2} média, {3} grave, logo depois do tipo */
function fxPd(l) { var t = S(l).trim(), ok = /^✓\s*/.test(t); t = t.replace(/^✓\s*/, ''); var m = /^\[(Instrução|Apreciação)(?:\s*·\s*([^\]]+))?\]\s*/.exec(t), r = m ? t.slice(m[0].length) : t, g = /^\{([123])\}\s*/.exec(r); if (g) r = r.slice(g[0].length); return { ok: ok, t: m ? (m[1] === 'Instrução' ? 'inst' : 'apr') : '', obj: m && m[2] ? m[2] : '', txt: r, g: g ? +g[1] : 0 }; }
function fxPds() { return S(val('triagem', 'O que falta sanar')).split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).map(fxPd); }
/* apreciação pendente: pendências de apreciação abertas e o pedido urgente ainda não apreciado (afastado = postergado, segue pendente), como o quadro Apreciação da HERO */
function fxApreciacao() {
  var O = fxPds().filter(function (x) { return !x.ok && x.t === 'apr'; }).map(function (x) { return x.obj || 'pedido'; });
  var u = S(val('triagem', 'Urgência')), ap = S(val('triagem', 'Urgência - Apreciação'));
  if (u && !/^Apreciada/i.test(ap)) { var ou = /liminar/i.test(u) ? 'Liminar' : /suspensivo/i.test(u) ? 'Efeito suspensivo' : /tutela|antecipa/i.test(u) ? 'Tutela de urgência' : u; if (O.indexOf(ou) < 0) O.unshift(ou); }
  return O.length ? { pend: true, txt: 'pendente · ' + O.join(', ') } : { pend: false, txt: u ? 'apreciada' + (ap ? ' · ' + ap.replace(/^Apreciada\s*·\s*/i, '') : '') : 'sem pedido a apreciar' };
}
function fxPronPend(ed) {
  var ap = fxApreciacao(), PD = fxPds(), ins = PD.filter(function (x) { return !x.ok && x.t === 'inst'; }), apr = PD.filter(function (x) { return !x.ok && x.t === 'apr'; }), sem = PD.filter(function (x) { return !x.ok && !x.t; });
  var lst = function (L) { return L.length ? '<ul style="margin:0 0 6px;padding-left:18px;font-size:12.5px">' + L.map(function (x) { return '<li>' + E(x.txt) + (x.obj ? ' <small class="fx-dim">· ' + E(x.obj) + '</small>' : '') + '</li>'; }).join('') + '</ul>' : ''; };
  var col = function (t, sub, ato, lista, corpo) { return '<div style="flex:1 1 240px;min-width:0;border:1px solid #d8d3c6;border-radius:8px;padding:10px 12px;background:#fff"><p style="margin:0 0 4px;font:600 9.5px SFMono-Regular,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:#805b18">' + E(t) + '</p><p class="fx-dim" style="margin:0 0 6px;font-size:12px">' + E(sub) + ' <b>Ato: ' + E(ato) + '.</b></p>' + (lista || '') + '<div class="fx-grid">' + corpo + '</div></div>'; };
  return '<div style="display:flex;flex-wrap:wrap;gap:10px">' +
    col('Pendência de instrução' + (ins.length ? ' · ' + ins.length + ' aberta' + (ins.length > 1 ? 's' : '') : ''), 'Falta providência para julgar.', 'despacho às partes ou à secretaria, ou ato do próprio gabinete', lst(ins), fxCampo('origem', 'Próxima ação', 'Providência')) +
    col('Pendência de apreciação · ' + ap.txt, 'Pedido ainda não apreciado (tutela, liminar e afins).', 'decisão interlocutória (ou de urgência)', lst(apr), fxCampo('triagem', 'Urgência', 'Pedido urgente') + fxCampo('triagem', 'Urgência - Apreciação', 'Situação')) +
    col('Pronunciamento prévio', 'O ato que resolve a pendência, antes do julgamento.', 'despacho ou decisão interlocutória', '', fxCampo('origem', 'Próximo pronunciamento') + fxCampo('origem', 'Ato a proferir')) +
    '</div>' + (sem.length ? '<p style="margin:8px 0 0;font-size:12.5px"><b>Pendências a definir o tipo:</b></p>' + lst(sem) : '') + (ST.edit && !ST.ad.leitura ? '<div class="fx-grid" style="margin-top:8px">' + fxCampo('triagem', 'O que falta sanar', 'Pendências (uma por linha: "[Instrução] …" ou "[Apreciação · pedido] …", com o grau logo depois — {1} leve, não segura a pauta; {2} média; {3} grave —; "✓ " no começo = sanada)') + '</div>' : '') + '<p class="fx-dim" style="margin:6px 0 0;font-size:12px">Pendência não muda o destino: o pronunciamento final segue o destino (acórdão ou monocrática terminativa). Regra em Regras gerais › Pronunciamentos e pendências.</p>';
}
function fx2Acomp() {
  var P = pendencias(), g = '<div class="fx-grid">' + fxCampo('origem', 'Responsável', 'Responsável pelo acompanhamento') + fxCampo('triagem', 'O que falta sanar', 'Pendências') + fxCampo('triagem', 'Intercorrências') + fxCampo('triagem', 'Avisos') + '</div>';
  var calc = P.length ? '<div class="rs-pend">' + svg('warn') + '<b>' + P.length + (P.length > 1 ? ' pendências calculadas' : ' pendência calculada') + '</b>' + P.map(function (p) { return '<button type="button" class="fx-pend" data-fx-tab="' + E(p[1]) + '"><span>' + E(S(p[0]).replace(/\[(Instrução|Apreciação)(?:\s*·\s*([^\]]+))?\]\s*/g, function (_, t, o) { return t + (o ? ' · ' + o : '') + ': '; })) + '</span></button>'; }).join('<i>·</i>') + '</div>' : '';
  var ap = fxApreciacao(), PD = fxPds(), ins = PD.filter(function (x) { return !x.ok && x.t === 'inst'; }).length, adef = PD.filter(function (x) { return !x.ok && !x.t; }).length, pp = val('origem', 'Próximo pronunciamento');
  var q = '<div class="rs-tiles" style="margin-bottom:8px"><div class="rs-t' + (ins ? ' is-warn' : '') + '"><span>Instrução</span><b>' + E((ins ? ins + (ins > 1 ? ' pendentes' : ' pendente') + ' · despacho ou ato do gabinete' : 'sem pendência') + (adef ? ' · ' + adef + ' a definir o tipo' : '')) + '</b></div><div class="rs-t' + (ap.pend ? ' is-warn' : '') + '"><span>Apreciação</span><b>' + E(ap.txt) + '</b></div><div class="rs-t"><span>Pronunciamento prévio</span><b>' + E(pp || '—') + '</b></div></div>';
  return card('Acompanhamento', calc + q + g, { cls: 'fx2-acomp' });
}
/* Resumo · rodapé do cartão Processo: a Pauta (no colegiado) ou a Urgência (na monocrática) */
function fx2RodProc(mono, pau, t) {
  var h = mono ? (t('Urgência') ? '<div class="rs-tiles">' + [['Medida', t('Urgência')], ['Apreciação', t('Urgência - Apreciação') || 'Pendente · não apreciada', !/^Apreciada/.test(t('Urgência - Apreciação')) ? 'is-warn' : ''], ['Pedido em', brD(iso(t('Urgência - Data')))], ['Nível', t('Urgência - Nível')]].filter(function (x) { return S(x[1]); }).map(function (x) { return '<div class="rs-t ' + (x[2] || '') + '"><span>' + E(x[0]) + '</span><b>' + E(x[1]) + '</b></div>'; }).join('') + '</div>' : '<p class="rs-empty">Sem pedido urgente registrado.</p>') : pau;
  return '<div class="fx2-rod"><p class="fx2-rodh"><span>' + (mono ? 'Urgência' : 'Pauta') + '</span><button type="button" data-fx-tab="' + (mono ? CE : 'Produção') + '" title="Abrir a aba">Abrir ›</button></p>' + h + '</div>';
}
/* produção na coluna (integrada às etapas): quem fez e quando, no colegiado ou na monocrática */
function fx2Prod() {
  var p = function (k) { return val('producao', k); }, mono = destino() === 'monocratica', d = function (k) { return brD(iso(p(k))); };
  var L = mono ? [['Minuta', [p('SERVIDOR'), d('MINUTADO')]], ['Revisão', [p('CORRETOR'), d('Data da Revisão')]], ['Resultado', [p('Voto - Resultado')]], ['Enviada p/ assinatura', [d('Data da Liberação')]], ['Assinada', [sim(p('Assinado')) || iso(p('Data da Assinatura')) ? 'Sim' : '', d('Data da Assinatura')]], ['Publicada', [sim(p('Publicado')) ? 'Sim' : '', d('Mono - Data da publicação')]]]
    : [['Minuta', [p('SERVIDOR'), d('MINUTADO')]], ['Revisão', [p('CORRETOR'), sim(p('CORRIGIDO')) && !iso(p('Data da Revisão')) ? 'corrigido' : d('Data da Revisão')]], ['Liberado', [sim(p('LIBERADO')) && !iso(p('Data da Liberação')) ? 'Sim' : d('Data da Liberação')]], ['Resultado do voto', [p('Voto - Resultado')]], ['Tópico-síntese', [p('Tópico-síntese')]]];
  return '<div class="fx2-pro"><p class="fx2-proh"><span>Produção · ' + (mono ? 'monocrática' : 'acórdão') + '</span><button type="button" data-fx-tab="Produção" title="Abrir a aba Produção">Abrir ›</button></p><dl>' +
    L.map(function (x) { var v = x[1].filter(Boolean).join(' · '); return '<dt>' + E(x[0]) + '</dt><dd' + (v ? '' : ' class="vz"') + '>' + E(v || '—') + '</dd>'; }).join('') + '</dl></div>';
}
function fx2Topo() {
  var f = fo(), de = iso(f.data_entrada_tarefa), dd = de ? Math.max(0, Math.round((Date.parse(hoje()) - Date.parse(de)) / 864e5)) : null;
  var L = ST.ad.lista || [], i = L.map(dg).indexOf(dg(ST.cnj));
  var nav = L.length > 1 && i >= 0 ? '<button type="button" class="fx-sq" data-fx="ant" title="Processo anterior (Alt+↑)">' + svg('back') + '</button><span class="fx2-nv">' + (i + 1) + ' de ' + L.length + '</span><button type="button" class="fx-sq" data-fx="prox" title="Próximo processo (Alt+↓)">' + svg('fwd') + '</button>' : '';
  return '<header class="fx2-top"><span class="fx2-k">Ficha do processo</span>' + (dd != null ? '<span class="fx2-dt' + (dd > 15 ? ' is-al' : '') + '">' + dd + (dd === 1 ? ' dia' : ' dias') + ' na tarefa<span class="fx2-mt"><i style="width:' + Math.min(100, Math.round(dd * 100 / 30)) + '%"></i></span></span>' : '') +
    '<span class="fx-grow"></span><div class="fx-acts" role="group" aria-label="Ações da ficha">' + (window.CMTInteiroTeor && ST.d && !ST.err && (!ST.ad.leitura || ST.ad.teor) ? '<button type="button" class="fx-pill' + (ST.teor ? ' is-on' : '') + '" data-fx="teor" title="Importar o inteiro teor (.txt do PJe ou .md da extensão TecJustiça): lista os documentos e sugere os campos; grava só o que for confirmado">' + svg('txt') + 'Inteiro teor</button>' : '') + (ST.d && !ST.err ? '<button type="button" class="fx-pill" data-fx="teor-json" title="Baixar o inteiro teor extraído do PJe (.json): lista de peças com ID, tipo e data de juntada, e o texto de cada uma">' + svg('txt') + 'Baixar .json</button>' : '') +
    (ST.d && !ST.err ? '<button type="button" class="fx-pill" data-fx="doc" title="Ficha completa · ler, imprimir ou salvar em PDF">' + svg('print') + 'Ficha completa</button>' : '') + nav + '</div>' +
    '<button type="button" class="fx-sq fx-x" data-fx="fechar" aria-label="Fechar" title="Fechar (Esc)">' + svg('x') + '</button></header>';
}
/* seção do processo, numerada na cor da seção (12/12/2026, pedido do gestor: 1ª azulada, 2ª arroxeada, 3ª rosa-púrpura) */
function fxSecChip(f) { var t = [f['Seção competente'], f.secao, f['Seção'], f.Etiquetas, f.etiquetas, f['Etiquetas Originais']].map(S).join(' '), m = /([1-4])ª\s*Seç/i.exec(t); return m ? '<i class="fx2-sxn s' + m[1] + '" title="' + m[1] + 'ª Seção">' + m[1] + '</i>' : ''; }
function fx2Lado() {
  var f = fo(), cl = S(f.classe_judicial || f.Classe || f['Descrição da Classe']), as = S(f.Assunto || f.Assunto_Principal || f.assunto_judicial), ta = S(f.tarefa_atual);
  var partes = [S(f.polo_ativo || f.Polo_Ativo || f['Polo Ativo']), S(f.polo_passivo || f.Polo_Passivo || f['Polo Passivo'])].filter(Boolean).join(' × ');
  var caso = '<section class="fx2-cd"><div class="fx2-l1">' + fxSecChip(f) + '<h2 id="fx-titulo">' + E(ST.cnj) + '</h2>' + (cl ? '<span class="fx2-cl" title="' + E(cl) + '">' + E(fx2Cl(cl)) + '</span>' : '') + fxTipoHeader() + '<button type="button" class="fx-sq fx2-cp" data-fx="copiar-num" aria-label="Copiar número do processo" title="Copiar número">' + svg('copy') + '</button></div>' +
    (as || ta ? '<p class="fx2-as">' + (as ? '<b>' + E(as) + '</b>' : '') + (ta ? '<span>' + E(ta) + '</span>' : '') + '</p>' : '') +
    (partes ? '<p class="fx2-pt" title="' + E(partes) + '">' + fx2Sv('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15 15c3 0 6 1.5 6 4"/>', 14) + E(partes) + '</p>' : '') + '</section>';
  var FL = fluxo(), nOk = FL.filter(function (x) { return x.feito; }).length, dest = FL.filter(function (x) { return x.destino; })[0];
  var et = '<section class="fx2-m"><p class="fx2-sh"><span class="fx2-ic">' + fx2Sv('<path d="M4 12h4l3-8 4 16 3-8h2"/>') + '</span>Etapas<i>' + fxEtCont(FL) + '</i></p>' + fxTrilhas(FL) + fx2Prod() + '</section>';
  var rg = fxHistLado();
  var pd = fx2Sinais();
  return '<aside class="fx2-side" aria-label="O processo">' + caso + et + rg + pd + '</aside>';
}
function fichaView() {
  ST.v2 = true;
  if (ST.v2 && ST.d && !ST.err) return fichaView2();

  var corpo, nav = '', pode = !!ST.d && !ST.err;
  if (ST.err) corpo = '<section class="fx-card fx-alert"><h4>' + svg('warn') + 'Não foi possível ler a ficha</h4><p>' + E(ST.err) + '</p></section>';
  else if (!ST.d) corpo = '<section class="fx-card"><p class="fx-lead">Lendo a ficha do processo…</p><p>Modelo (padrao/ficha.json), registro do gabinete (operacional) e dados do acervo (fonte).</p></section>';
  else corpo = ST.tab === 'resumo' ? abaResumo() : ST.tab === 'Histórico' ? fxHistAba() : ST.tab === 'Autos' ? fxAutosAba() : ST.tab === 'Julgamento' ? fxJulgAba() : abaGrupos(abaDe(ST.tab) || F().abas[0]);
  if (pode) nav = '<nav class="fx-nav" aria-label="Seções da ficha"><div class="fx-seg" role="tablist">' + abas().map(function (a) {
    return '<button type="button" role="tab" data-fx-tab="' + E(a[0]) + '" aria-selected="' + (ST.tab === a[0]) + '">' + E(a[1]) + (a[2] ? '<span class="fx-badge' + (a[3] ? ' is-ce' : '') + '">' + a[2] + '</span>' : '') + '</button>';
  }).join('') + '</div><span class="fx-grow"></span><div class="fx-seg fx-acts2" role="group" aria-label="Ficha completa e edição"><button type="button" data-fx="doc" aria-label="Ficha completa" title="Ficha completa · ler, imprimir ou salvar em PDF">' + svg('print') + '</button>' +
    (ST.ad.leitura ? '' : '<button type="button" data-fx="editar" aria-pressed="' + ST.edit + '" title="Liberar a edição dos campos do gabinete">' + svg('edit') + (ST.edit ? 'Editando' : 'Editar') + '</button>') + '</div></nav>';
  var n = Object.keys(ST.draft).length;
  return '<section class="fx-dlg' + (ST.teor ? ' has-teor' : '') + '" role="dialog" aria-modal="true" aria-labelledby="fx-titulo" tabindex="-1">' + cabecalho() + (pode ? faixa() : '') + nav +
    (ST.edit ? '<div class="fx-editbar" role="status">' + svg('edit') + 'Modo de edição: os campos do gabinete estão liberados. Os dados do acervo (PJe) e os campos calculados continuam bloqueados.</div>' : '') +
    '<div class="fx-work"><main class="fx-main">' + corpo + '</main>' + (ST.teor ? teorPanel() : '') + '</div>' +
    '<footer class="fx-foot"><span class="fx-legend"><span><kbd>Esc</kbd> fecha</span><span>' + svg('lock', 'is-imp') + 'acervo (PJe) · só leitura</span><span>' + svg('rule', 'is-calc') + 'calculado</span><span><i class="fx-sw"></i>campo do gabinete · grava no operacional</span></span>' +
    (ST.edit ? '<button type="button" class="fx-b" data-fx="descartar">Descartar</button><button type="button" class="fx-b pri" data-fx="salvar"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Salvando…' : 'Salvar alterações' + (n ? ' (' + n + ')' : '')) + '</button>' : '<button type="button" class="fx-b" data-fx="fechar">Fechar</button>') +
    '</footer></section>';
}
function fichaView2() {
  var corpo = ST.tab === 'resumo' ? abaResumo() : ST.tab === 'Histórico' ? fxHistAba() : ST.tab === 'Autos' ? fxAutosAba() : ST.tab === 'Julgamento' ? fxJulgAba() : abaGrupos(abaDe(ST.tab) || F().abas[0]);
  var nav = '<nav class="fx-nav fx2-nav" aria-label="Seções da ficha"><div class="fx-seg" role="tablist">' + abas().map(function (a) {
    return '<button type="button" role="tab" data-fx-tab="' + E(a[0]) + '" aria-selected="' + (ST.tab === a[0]) + '">' + E(a[1]) + (a[2] ? '<span class="fx-badge' + (a[3] ? ' is-ce' : '') + '">' + a[2] + '</span>' : '') + '</button>';
  }).join('') + '</div><span class="fx-grow"></span>' + (ST.ad.leitura ? '' : '<div class="fx-seg fx-acts2" role="group" aria-label="Edição"><button type="button" data-fx="editar" aria-pressed="' + ST.edit + '" title="Liberar a edição dos campos do gabinete">' + svg('edit') + (ST.edit ? 'Editando' : 'Editar') + '</button></div>') + '</nav>';
  var n = Object.keys(ST.draft).length;
  return '<section class="fx-dlg fx-v2' + (ST.teor ? ' has-teor' : '') + '" role="dialog" aria-modal="true" aria-labelledby="fx-titulo" tabindex="-1">' + fx2Topo() +
    '<div class="fx2-body">' + fx2Lado() + '<div class="fx2-main">' + nav +
    (ST.edit ? '<div class="fx-editbar" role="status">' + svg('edit') + 'Modo de edição: os campos do gabinete estão liberados. Os dados do acervo (PJe) e os campos calculados continuam bloqueados.</div>' : '') +
    '<div class="fx-work"><main class="fx-main">' + corpo + '</main>' + (ST.teor ? teorPanel() : '') + '</div></div></div>' +
    '<footer class="fx-foot"><span class="fx-legend"><span><kbd>Esc</kbd> fecha</span><span>' + svg('lock', 'is-imp') + 'acervo (PJe) · só leitura</span><span>' + svg('rule', 'is-calc') + 'calculado</span><span><i class="fx-sw"></i>campo do gabinete · grava no operacional</span></span>' +
    (ST.edit ? '<button type="button" class="fx-b" data-fx="descartar">Descartar</button><button type="button" class="fx-b pri" data-fx="salvar"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Salvando…' : 'Salvar alterações' + (n ? ' (' + n + ')' : '')) + '</button>' : '<button type="button" class="fx-b pri" data-fx="fechar">Fechar</button>') +
    '</footer></section>';
}
function card(titulo, corpo, o) { o = o || {}; return '<section class="fx-card ' + (o.cls || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '><h4>' + (o.n ? '<b class="fx-n">' + E(o.n) + '</b>' : '') + E(titulo) + (o.chip || '') + '<span class="fx-grow"></span>' + (o.nota ? '<em>' + E(o.nota) + '</em>' : '') + (o.acoes || '') + '</h4>' + corpo + '</section>'; }
function span(c, v) {
  if (c.tipo === 'texto-longo') return 4;
  if (c.tipo === 'lista') return (c.opcoes || []).some(function (o) { return o.length > 26; }) ? 2 : 1;
  if (c.tipo === 'texto') { var n = S(v).length; return n > 90 ? 4 : n > 30 || c.rotulo.length > 26 ? 2 : 1; }
  return 1;
}
function campoTabela(c) {
  var id = c.secao + '.' + c.chave, L = linhas(c.secao, c.chave), cols = c.colunas || [], ed = ST.edit && editavel(c) && !ST.ad.leitura, sujo = Object.prototype.hasOwnProperty.call(ST.draft, id);
  var lab = '<span class="fx-lab">' + E(c.rotulo) + ' <em class="fx-dim">· ' + L.length + (L.length === 1 ? ' linha' : ' linhas') + '</em></span>';
  if (!ed) return '<div class="fx-f s4">' + lab + (L.length ? '<div class="fx-tbl fx-tb" style="grid-template-columns:repeat(' + cols.length + ',minmax(0,1fr))!important">' + cols.map(function (k) { return '<span class="th">' + E(k.rotulo) + '</span>'; }).join('') +
    L.map(function (l) { return cols.map(function (k) { var x = S(l[k.chave]); return '<span class="' + (k.chave === 'ids' || k.chave === 'id' ? 'fx-mono' : '') + '">' + E(k.tipo === 'data' ? brD(iso(x) || x) : x) + '</span>'; }).join(''); }).join('') + '</div>' : '<span class="fx-v fx-dim">—</span>') + '</div>';
  return '<div class="fx-f s4 is-edit' + (sujo ? ' is-dirty' : '') + '">' + lab + '<div class="fx-tbe">' + L.map(function (l, i) {
    return '<div class="fx-tbr">' + cols.map(function (k) { var x = S(l[k.chave]), a = 'data-fx-tb="' + E(id) + '" data-fx-i="' + i + '" data-fx-c="' + E(k.chave) + '" placeholder="' + E(k.rotulo) + '" aria-label="' + E(k.rotulo) + '"';
      return k.tipo === 'texto-longo' ? '<textarea rows="2" ' + a + '>' + E(x) + '</textarea>' : '<input ' + (k.tipo === 'data' ? 'type="date" value="' + E(iso(x) || x) + '"' : 'value="' + E(x) + '"') + ' ' + a + '>'; }).join('') +
      '<button type="button" class="fx-sq" data-fx-tbx="' + E(id) + '" data-fx-i="' + i + '" title="Excluir a linha">' + svg('x') + '</button></div>'; }).join('') +
    '<button type="button" class="fx-pill fx-mini" data-fx-tba="' + E(id) + '">' + svg('plus') + 'Linha</button></div></div>';
}
/* Observações formatadas: colar o resumo do processo (Próximo ato, Prazos e alertas, O caso, Partes e andamento, Post-its…) vira texto
   padronizado ("## Seção", "- item", "Rótulo: valor", "• Nota: texto — Peça · id N"); na leitura, seções, listas e post-its coloridos */
var PI_TIPOS = [['nota', 'Nota'], ['aten[cç][aã]o', 'Atenção'], ['pend[eê]ncia', 'Pendência'], ['alerta', 'Alerta'], ['lembrete', 'Lembrete'], ['d[uú]vida', 'Dúvida'], ['importante', 'Importante']];
var PI_RE = new RegExp('^(' + PI_TIPOS.map(function (t) { return t[0]; }).join('|') + ')(?=\\s*[:\\-–—]|\\s+|[A-ZÀ-Ú(“"0-9])\\s*[:\\-–—]?\\s*', 'i');
var PI_LINHA = new RegExp('^•\\s*(' + PI_TIPOS.map(function (t) { return t[1]; }).join('|') + '):\\s*(.*)$');
var OBS_SEC = ['Próximo ato', 'Prazos e alertas', 'O caso', 'Partes e andamento', 'Post-its colados nas peças', 'Pendências', 'Providências', 'Resumo'];
var OBS_ROT = ['Por quê', 'Polo ativo', 'Polo passivo', 'Fase', 'Último ato', 'Prazo', 'Classe', 'Assunto', 'Relator', 'Origem'];
var OBS_ROT_RE = new RegExp('^(' + OBS_ROT.join('|') + '):\\s*(.*)$', 'i');
function semAc(x) { return S(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
function piTipo(x) { for (var i = 0; i < PI_TIPOS.length; i++) if (new RegExp('^' + PI_TIPOS[i][0] + '$', 'i').test(x)) return PI_TIPOS[i][1]; return 'Nota'; }
function obsSec(l) { var x = semAc(l.replace(/\s*·\s*\d+\s*$/, '').replace(/:\s*$/, '')); if (/^post-?its?\b/.test(x)) return 'Post-its colados nas peças'; for (var i = 0; i < OBS_SEC.length; i++) if (x === semAc(OBS_SEC[i])) return OBS_SEC[i]; return ''; }
function obsRot(l) { var x = semAc(l.replace(/:\s*$/, '')); for (var i = 0; i < OBS_ROT.length; i++) if (x === semAc(OBS_ROT[i])) return OBS_ROT[i]; return ''; }
function obsPostit(l, naSecao) {
  var bala = /^[*•\-–]\s*/.test(l), x = l.replace(/^[*•\-–]\s*/, '').replace(/\s*Descolar\s*$/i, ''), m = PI_RE.exec(x);
  if (!m || (!naSecao && !bala) || (!naSecao && !/^[^:]{0,12}:/.test(x) && !/^[A-ZÀ-Ú]/.test(x.slice(m[1].length).trim()))) return '';
  var resto = x.slice(m[0].length).trim(), f = /^(.*?)\s+—\s+([^—]*·\s*id\s*\d+)\s*$/i.exec(resto) || /^(.*[.;!?)”"])\s*([^.;!?]{2,90}?·\s*id\s*\d+)\s*$/i.exec(resto);
  return '• ' + piTipo(m[1]) + ': ' + (f ? f[1].trim() + ' — ' + f[2].trim() : resto);
}
function obsNormaliza(txt) {
  var out = [], sec = '', pend = '', ach = 0;
  S(txt).replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (l) {
    var sc = obsSec(l.replace(/^##\s*/, '')); if (sc) { if (pend) { out.push(pend + ':'); pend = ''; } out.push('## ' + sc); sec = sc; ach++; return; }
    var rt = obsRot(l); if (rt && !/:\s*\S/.test(l)) { pend = rt; return; }
    if (pend) { out.push(pend + ': ' + l); pend = ''; return; }
    var pi = obsPostit(l, sec === 'Post-its colados nas peças'); if (pi) { out.push(pi); ach++; return; }
    if (/^[*•\-–]\s+/.test(l)) { out.push('- ' + l.replace(/^[*•\-–]\s+/, '')); return; }
    out.push(l);
  });
  if (pend) out.push(pend + ':');
  return ach ? out.join('\n') : null;
}
function temFormato(v) { return S(v).split('\n').some(function (l) { l = l.trim(); return /^##\s/.test(l) || PI_LINHA.test(l); }); }
function obsIds(h) { return h.replace(/\b(id\s*)(\d{6,})/gi, '$1<b class="fx-mono">$2</b>'); }
function obsHtml(v) {
  var secs = [], cur = null, novo = function (t) { cur = { t: t, L: [] }; secs.push(cur); };
  S(v).split('\n').map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (l) { var m = /^##\s*(.+)$/.exec(l); if (m) novo(m[1].trim()); else { if (!cur) novo(''); cur.L.push(l); } });
  return '<div class="fx-obs">' + secs.map(function (sc) {
    var h = '', ul = [], pis = [], fecha = function () { if (ul.length) { h += '<ul class="fx-obs-ul">' + ul.join('') + '</ul>'; ul = []; } if (pis.length) { h += '<div class="fx-pis">' + pis.join('') + '</div>'; pis = []; } };
    sc.L.forEach(function (l) {
      var m = PI_LINHA.exec(l);
      if (m) { if (ul.length) fecha(); var tx = m[2], fo = '', k = tx.lastIndexOf(' — '); if (k > 0 && /·\s*id\s*\d+/i.test(tx.slice(k))) { fo = tx.slice(k + 3); tx = tx.slice(0, k); }
        var cls = { 'Nota': 'nota', 'Atenção': 'atencao', 'Alerta': 'atencao', 'Importante': 'atencao', 'Pendência': 'pend', 'Lembrete': 'pend', 'Dúvida': 'duvida' }[m[1]] || 'nota';
        pis.push('<div class="fx-pi t-' + cls + '"><span class="fx-pi-t">' + E(m[1]) + '</span><p>' + obsIds(E(tx)) + '</p>' + (fo ? '<small>' + obsIds(E(fo)) + '</small>' : '') + '</div>'); return; }
      if (/^-\s+/.test(l)) { if (pis.length) fecha(); ul.push('<li>' + obsIds(E(l.replace(/^-\s+/, ''))) + '</li>'); return; }
      fecha(); var r = OBS_ROT_RE.exec(l);
      if (r) { h += '<div class="fx-obs-kv"><span>' + E(obsRot(r[1]) || r[1]) + '</span><p>' + (r[2] ? obsIds(E(r[2])) : '<em class="fx-dim">—</em>') + '</p></div>'; return; }
      h += '<p class="fx-obs-p">' + obsIds(E(l)) + '</p>';
    }); fecha();
    var np = sc.L.filter(function (l) { return PI_LINHA.test(l); }).length, cl = semAc(sc.t).replace(/[^a-z]+/g, '-');
    return '<section class="fx-obs-s s-' + cl + '">' + (sc.t ? '<h6>' + E(sc.t) + (np ? ' <em>· ' + np + '</em>' : '') + '</h6>' : '') + h + '</section>';
  }).join('') + '</div>';
}
function fxEquipeCampo(c){return c&&((c.vocabulario==='equipe')||/^(Responsável|SERVIDOR|CORRETOR|Destino - Confirmado por)$| - Responsável$/.test(c.chave));}
function fxEquipeNomes(v){var L=(ST.d&&ST.d.equipe)||[];if(!L.length&&ST.ad&&ST.ad.equipeDisponivel)L=ST.ad.equipeDisponivel()||[];return Array.from(new Set(L.filter(function(x){return x&&x.situacao!=='inativo';}).map(function(x){return typeof x==='string'?x:x.nome;}).concat(v?[v]:[]).filter(Boolean))).sort(function(a,b){return a.localeCompare(b,'pt-BR');});}
function fxEquipeInput(v,at,id){var dl='fx-equipe-'+id.replace(/[^a-zA-Z0-9_-]/g,'-');return '<input type="text" '+at+' list="'+E(dl)+'" value="'+E(v||'')+'" placeholder="Selecione ou digite o nome"><datalist id="'+E(dl)+'">'+fxEquipeNomes(v).map(function(x){return '<option value="'+E(x)+'"></option>';}).join('')+'</datalist>';}
function campo(c) {
  if(c.legado||c.chave==='Padrão - Espécie')return '';
  if(c.chave==='Status da triagem')c=Object.assign({},c,{rotulo:'Situação da triagem'});
  if (c.tipo === 'tabela') return campoTabela(c);
  var v = valorCampo(c), ed = ST.edit && editavel(c) && !bloqueado(c), id = c.secao ? c.secao + '.' + c.chave : '', sujo = id && Object.prototype.hasOwnProperty.call(ST.draft, id);
  var ic = !c.secao ? svg('lock', 'is-imp') : c.calculado || c.editavel === false ? svg('rule', 'is-calc') : '';
  var lab = '<span class="fx-lab" title="' + E((c.regra || '') + (c.secao ? (c.regra ? ' · ' : '') + c.secao + ' · ' + c.chave : ' · acervo')) + '">' + ic + E(c.rotulo) + (bloqueado(c) ? ' <em class="fx-dim">· só o gestor</em>' : '') + '</span>', body;
  if (ed) {
    var a = 'data-fx-k="' + E(id) + '" aria-label="' + E(c.rotulo) + '"';
    if (fxEquipeCampo(c)) body=fxEquipeInput(v,a,id);
    else if (c.tipo === 'lista') { var O = c.opcoes || [], pc = id === 'producao.Mono - Tipo de ato' && v ? fxPronCor(v) : null; body = '<select ' + a + (pc ? ' style="border-left:4px solid ' + pc.cor + '"' : '') + '><option value="">—</option>' + O.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + E(o) + '</option>'; }).join('') + (v && O.indexOf(v) < 0 ? '<option selected>' + E(v) + '</option>' : '') + '</select>'; }
    else if (c.tipo === 'simnao') body = '<label class="fx-tg"><input type="checkbox" ' + a + (sim(v) ? ' checked' : '') + '><span>' + (sim(v) ? 'Sim' : 'Não') + '</span></label>';
    else if (c.tipo === 'data' && (!v || iso(v))) body = '<input type="date" ' + a + ' value="' + E(iso(v)) + '">';
    else if (c.tipo === 'numero') body = '<input type="number" ' + a + ' value="' + E(v) + '">';
    else if (c.tipo === 'texto-longo') body = '<textarea rows="' + Math.min(c.chave === 'Observações' ? 12 : 6, Math.max(2, S(v).split('\n').length)) + '" ' + a + (c.chave === 'Observações' ? ' data-fx-postit' : '') + '>' + E(v) + '</textarea>' + (c.chave === 'Observações' ? '<small class="fx-pi-h">Cole o resumo do processo (Próximo ato, Prazos e alertas, O caso, Partes e andamento, Post-its…): o texto é padronizado ao colar e aparece formatado na leitura.</small>' : '');
    else body = '<input ' + a + ' value="' + E(v) + '">';
  } else if (c.calculado) body = v ? '<span class="fx-calc">' + E(v) + '</span>' : '<span class="fx-dim">—</span>';
  else if (c.tipo === 'simnao') body = '<span class="fx-v ' + (sim(v) ? '' : 'fx-dim') + '">' + (sim(v) ? 'Sim' : v ? E(v) : '—') + '</span>';
  else if (c.tipo === 'data') body = '<span class="fx-v fx-mono ' + (v ? '' : 'fx-dim') + '">' + E(brD(iso(v) || v) || '—') + '</span>';
  else if (c.tipo === 'texto-longo' && temFormato(v)) body = obsHtml(v);
  else body = '<span class="fx-v ' + (v ? '' : 'fx-dim') + (/ID\b/.test(c.rotulo) ? ' fx-mono' : '') + '">' + E(mostra(v) || '—') + '</span>';
  return '<div class="fx-f s' + span(c, v) + (ed ? ' is-edit' : '') + (sujo ? ' is-dirty' : '') + '">' + lab + body + '</div>';
}
var grade = function (campos) { return '<div class="fx-grid">' + campos.map(campo).join('') + '</div>'; };
function abaGrupos(A) {
  if (ST.v2 && (A.aba === CE || A.aba === 'Produção')) {
    /* Monitoramento: só os controles de acompanhamento. Pauta (ou, na monocrática, o caso e o controle da monocrática) vai para o fim da Produção */
    var mn = ((abaDe(CE) || {}).grupos || []).filter(function (g) { return g.controle === 'monocratica'; });
    if (A.aba === CE) return abaControles({ grupos: (A.grupos || []).filter(function (g) { return g.controle !== 'monocratica'; }) });
    var AP2 = abaDe(PAUTA), mono = destino() === 'monocratica';
    A = Object.assign({}, A, { grupos: (A.grupos || []).filter(function (g) { return FX_JULG.indexOf(g.grupo) < 0; }) });
    return abaGruposCorpo(A) + (mono ? '<h3 class="fx-sub">Monocrática</h3>' + fx2Mono() + abaControles({ grupos: mn }, true) : AP2 ? '<h3 class="fx-sub">Pauta</h3>' + abaGruposCorpo(AP2) : '');
  }
  if (A.aba === CE) { var AP = abaDe(PAUTA); return abaControles(A) + (AP ? '<h3 class="fx-sub">' + E(PAUTA) + '</h3>' + abaGruposCorpo(AP) : ''); }
  return abaGruposCorpo(A);
}
/* grupos de uma aba: na leitura, só os campos preenchidos; grupo sem nada vai para "Sem registro" (abre com um clique); na edição, tudo */
function devolutivasFicha(){
 var L=(ST.d&&ST.d.devolutivas)||[],estado={todo:'Pendente',doing:'Em andamento',done:'Concluída'};
 return '<div style="margin-top:12px;border-top:1px solid #dce4df;padding-top:8px"><b>Devolutivas às minutas · '+L.length+'</b>'+((ST.d&&ST.d.devolutivasErro)?'<p class="fx-dim">Não foi possível consultar as diligências.</p>':!L.length?'<p class="fx-dim">Sem devolutivas vinculadas ao processo.</p>':L.slice().sort(function(a,b){return S(b.data).localeCompare(S(a.data));}).map(function(t){return '<details style="border-bottom:1px solid #dce4df;padding:8px 0"><summary style="cursor:pointer"><b>'+E(t.autor||'Autor não identificado')+'</b> → '+E(t.destinatario||'Equipe')+' · '+E(t.data?brD(iso(t.data)||t.data):'')+' · '+E(estado[t.situacao]||t.situacao||'Sem situação')+'</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+E(t.texto||'')+'</p>'+(t.resposta?'<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>Resposta:</b> '+E(t.resposta)+'</p>':'')+'</details>';}).join(''))+'</div>';
}
function indexacaoFicha(){
 var L=ST.d&&ST.d.indexacao||[],ed=ST.d&&ST.d.indexacaoGestor&&ST.ad.gravarIndexacao&&!ST.ad.leitura;
 var h='<div class="fx-subgrupo" style="padding:10px 0"><b>Indexação · lotes e séries</b>';
 if(ST.d&&ST.d.indexacaoErro)return h+'<p class="fx-note">Não foi possível consultar os lotes: '+E(ST.d.indexacaoErro)+'</p></div>';
 if(!L.length)return h+'<p class="fx-note">Nenhum vínculo de lote disponível nesta consulta.</p></div>';
 return h+L.map(function(l){return '<details open style="padding:8px 0;border-bottom:1px solid #dce4df"><summary><b>'+E(l.titulo||l.id)+'</b> '+E(l.grupo||'')+(l.arquivado?' · arquivado':'')+'</summary>'+['proposta','modelo','variacoes','resultado'].map(function(k){return l[k]?'<p><b>'+E({proposta:'Proposta',modelo:'Modelo',variacoes:'Variações',resultado:'Resultado registrado no lote'}[k])+':</b> '+E(l[k])+'</p>':'';}).join('')+'<div class="fx-g3">'+(l.campos||[]).map(function(c){var v=S(c.valor),a=' data-fx-index-lote="'+E(l.id)+'" data-fx-index-col="'+E(c.id)+'" aria-label="'+E(c.nome)+'"';return '<div class="fx-f"><span class="fx-lab">'+E(c.nome)+'</span>'+(!ed||l.arquivado?'<span class="fx-v">'+E(v||'—')+'</span>':/^(lista|simnao)$/.test(c.tipo)?'<select'+a+'><option value="">—</option>'+[...new Set((c.opcoes||[]).concat(v?[v]:[]))].map(function(x){return '<option'+(x===v?' selected':'')+'>'+E(x)+'</option>';}).join('')+'</select>':c.tipo==='longo'?'<textarea rows="2"'+a+'>'+E(v)+'</textarea>':'<input type="'+(c.tipo==='data'?'date':c.tipo==='numero'?'number':'text')+'"'+a+' value="'+E(v)+'">')+'</div>';}).join('')+'</div><small class="fx-dim">Colunas próprias do lote · gravação direta na matriz.</small></details>';}).join('')+'</div>';
}
document.addEventListener('change',async function(e){var el=e.target;if(!el.matches||!el.matches('[data-fx-index-col]')||!ST.ad||!ST.ad.gravarIndexacao)return;var l=(ST.d.indexacao||[]).find(function(x){return x.id===el.dataset.fxIndexLote;}),c=l&&(l.campos||[]).find(function(x){return x.id===el.dataset.fxIndexCol;});if(!c)return;var v=el.value,old=c.valor;el.disabled=true;try{await ST.ad.gravarIndexacao(l.id,c.id,ST.cnj,v);c.valor=v;}catch(err){el.value=old;alert('Não foi possível gravar a coluna: '+err.message);}finally{el.disabled=false;}},true);

/* Acompanhamento: mesmas chaves e mapa versionado utilizados no Cognitio e na HERO. */
var FX_TR='origem.Mapa de próximos passos', FX_HJ='triagem.Histórico de julgamento';
function fxModelo(sec,key){var c=null;(F().abas||[]).forEach(function(a){(a.grupos||[]).forEach(function(g){(g.campos||[]).forEach(function(x){if(x.secao===sec&&x.chave===key)c=x;});});});return c;}
function fxCampo(sec,key,label){var c=fxModelo(sec,key);return c?campo(Object.assign({},c,label?{rotulo:label}:{})):'';}
function fxOpt(L,v){return '<option value="">—</option>'+Array.from(new Set(L.concat(v?[v]:[]))).map(function(x){return '<option value="'+E(x)+'"'+(x===v?' selected':'')+'>'+E(x)+'</option>';}).join('');}
function fxTrMap(){try{var m=JSON.parse(val('origem','Mapa de próximos passos')||'{}');if(!m||Array.isArray(m)||typeof m!=='object')return null;m.versao=m.versao||1;m.passos=Array.isArray(m.passos)?m.passos:[];m.historico=Array.isArray(m.historico)?m.historico:[];return m;}catch(e){return null;}}
function fxTrPend(){return S(val('triagem','O que falta sanar')).split(/\n+/).map(function(x){return x.trim();}).filter(Boolean);}
function fxTrLog(m,p,acao){m.historico.push({id:p.id,texto:p.texto,acao:acao,origem:'Ficha',data:new Date().toISOString(),autor:S(ST.d&&ST.d.usuario)});}
function fxTrStore(m){ST.draft[FX_TR]=JSON.stringify(m);}
function fxTrHtml(ed){
 var m=fxTrMap();if(!m)return '<p class="fx-note">Mapa de trâmite inválido; registro preservado.</p>';
 var h=m.passos.map(function(p,i){var cond=p.tipo==='pendencia',done=cond?fxTrPend().some(function(x){return /^✓/.test(x)&&x.replace(/^✓\s*/,'')===p.vinculo;}):p.feito,at=' data-fx-tr-i="'+i+'" ',field=function(k){return at+'data-fx-tr-k="'+k+'"';};
 var b=function(a,t){return '<button type="button" class="fx-pill fx-mini" data-fx="tr-'+a+'"'+at+'>'+E(t)+'</button>';};
 return '<div class="fx-subgrupo" style="padding:10px 0;border-bottom:1px solid #dce4df"><b>'+String(i+1).padStart(2,'0')+' · '+E(p.tipo==='ato'?'Pronunciamento':cond?'Pendência condicionante':'Providência')+'</b> · '+(done?'Concluído':'Pendente')+
 (!ed?'<p>'+E(p.texto||'')+'</p><small>'+E([p.responsavel,p.prazo,p.vinculo].filter(Boolean).join(' · '))+'</small>':
 '<div class="fx-grid"><div class="fx-f s2"><span class="fx-lab">Tipo</span><select '+field('tipo')+(cond?' disabled':'')+'>'+fxOpt(cond?['pendencia']:['ato','providencia'],p.tipo).replace('>ato</option>','>Pronunciamento</option>').replace('>providencia</option>','>Providência</option>').replace('>pendencia</option>','>Pendência condicionante</option>')+'</select></div><div class="fx-f s2"><span class="fx-lab">Responsável</span>'+fxEquipeInput(p.responsavel||'',field('responsavel'),'tr-'+i)+'</div><div class="fx-f s4"><span class="fx-lab">Descrição</span><textarea rows="2" '+field('texto')+(cond?' readonly':'')+'>'+E(p.texto||'')+'</textarea></div><div class="fx-f s2"><span class="fx-lab">Prazo</span><input type="date" '+field('prazo')+' value="'+E(p.prazo||'')+'"></div><div class="fx-f s2"><span class="fx-lab">Pendência vinculada</span><select '+field('vinculo')+(cond?' disabled':'')+'>'+fxOpt(fxTrPend().map(function(x){return x.replace(/^✓\s*/,'');}),p.vinculo||'')+'</select></div><div class="fx-f s4"><label><input type="checkbox" '+field('feito')+(done?' checked':'')+(cond?' disabled':'')+'> Concluído</label>'+(cond?'<small>Resolva a pendência em Sinalizações.</small>':'')+'</div></div><div class="fx-acts">'+b('up','↑')+b('down','↓')+b('remove','Remover')+'</div>')+'</div>';}).join('');
 return (h||'<p class="fx-dim">Nenhum passo registrado.</p>')+(ed?'<button type="button" class="fx-pill" data-fx="tr-add">+ Passo</button>':'')+(m.historico.length?'<details><summary>Histórico do trâmite · '+m.historico.length+'</summary>'+m.historico.slice().reverse().map(function(x){return '<p>'+E([x.data,x.acao,x.texto,x.autor].filter(Boolean).join(' · '))+'</p>';}).join('')+'</details>':'');
}
function fxHistHtml(ed){
 var c=fxModelo('triagem','Histórico de julgamento'),L=linhas('triagem','Histórico de julgamento'),cols=c?c.colunas||[]:[],P=op().pauta||{},ss=sessoes(),seen={};
 if(P['Sessão original'])ss=ss.concat([{sessao:P['Sessão original'],item:P['Item (Pauta de Julgamento)'],status:P['Status de Julgamento'],motivo:P['Motivo da remarcação']}]);
 var auto=ss.filter(function(x){var k=[x.sessao||x.data,x.item,x.status||x.resultado].join('|');if(seen[k])return false;seen[k]=true;return true;}).map(function(x){return '<p>'+E([brD(iso(x.sessao||x.data))||x.sessao||x.data,x.item?'Item '+x.item:'',x.status,x.resultado,x.motivo].filter(Boolean).join(' · '))+'</p>';}).join('');
 var rec=linhas('origem','Recursos').map(function(x){return '<p>'+E([x.data,'Recurso interposto',x.parte,x.ids].filter(Boolean).join(' · '))+'</p>';}).join('');
 return '<div><b>Registros da pauta e dos autos</b>'+(auto+rec||'<p class="fx-dim">Sem registros disponíveis.</p>')+'</div><div><b>Eventos e justificativas</b>'+L.map(function(x,i){return '<details class="fx-subgrupo" '+(ed?'open':'')+' style="padding:8px 0;border-bottom:1px solid #dce4df"><summary>'+E([x.data,x.evento,x.tipo_julgamento,x.sessao].filter(Boolean).join(' · ')||'Novo evento')+'</summary>'+(ed?'<div class="fx-grid">'+cols.map(function(k){var v=S(x[k.chave]),at=' data-fx-tb="'+FX_HJ+'" data-fx-i="'+i+'" data-fx-c="'+E(k.chave)+'" aria-label="'+E(k.rotulo)+'"';return '<div class="fx-f s'+(k.tipo==='texto-longo'?4:2)+'"><span class="fx-lab">'+E(k.rotulo)+'</span>'+(k.opcoes?'<select'+at+'>'+fxOpt(k.opcoes,v)+'</select>':k.tipo==='texto-longo'?'<textarea rows="2"'+at+'>'+E(v)+'</textarea>':'<input type="'+(k.tipo==='data'?'date':'text')+'"'+at+' value="'+E(v)+'">')+'</div>';}).join('')+'</div><button type="button" class="fx-pill fx-mini" data-fx="hj-remove" data-fx-i="'+i+'">Remover evento</button>':cols.filter(function(k){return x[k.chave];}).map(function(k){return '<p><b>'+E(k.rotulo)+':</b> '+E(x[k.chave])+'</p>';}).join(''))+'</details>';}).join('')+(ed&&c?'<button type="button" class="fx-pill" data-fx="hj-add">+ Evento de julgamento</button>':'')+'</div>';
}

/* 12/12/2026 (pedido do gestor): fluxo recursal do processo, integrado ao tipo de julgamento atual — da decisão de origem ao julgamento
   no tribunal e aos recursos internos; o tipo atual (triagem.Tipo de Julgamento) fica em destaque, os já julgados (Histórico de julgamento,
   sessões) aparecem como feitos e os recursos que ainda cabem ficam tracejados */
/* 12/12/2026 (pedido do gestor): a Produção se divide em Julgamento (o conteúdo da decisão) e Produção (gestão: designação, revisão,
   lote, liberação, pauta ou monocrática). Julgamento abre com o julgamento atual — tipo de julgamento e a minuta destinada (acórdão ou
   monocrática terminativa) —, o fluxo recursal e o histórico de julgamento (que saíram da aba Histórico) */
var FX_JULG = ['Relatório, voto e ementa', 'Ato e fundamento', 'Decisão monocrática', 'Plano do pronunciamento', 'Solução processual', 'Fundamentação e dispositivo', 'Sucumbência e consectários do julgamento', 'Resultado individualizado', 'Questões específicas da espécie'];
function fxJulgAba() {
  var A = abaDe('Produção') || { grupos: [] }, d = destino(), p = op().producao || {}, ed = ST.edit && !ST.ad.leitura;
  var minuta = d === 'monocratica' ? 'Decisão monocrática terminativa (art. 932)' : destinoDef() ? 'Acórdão · voto, relatório e ementa (sessão)' : 'A definir na triagem';
  var st = [p.MINUTADO ? 'minutada em ' + (brD(iso(p.MINUTADO)) || p.MINUTADO) + (p.SERVIDOR ? ' por ' + p.SERVIDOR : '') : 'não minutada', p['Data da Revisão'] ? 'revisada em ' + brD(iso(p['Data da Revisão'])) : '', d === 'monocratica' ? (p['Data da Assinatura'] ? 'assinada em ' + brD(iso(p['Data da Assinatura'])) : '') : (p['Data da Liberação'] ? 'liberada em ' + brD(iso(p['Data da Liberação'])) : '')].filter(Boolean).join(' · ');
  var atual = '<div class="fx-grid">' + (ed ? '' : fxCampo('triagem', 'Tipo de Julgamento', 'Tipo de julgamento atual')) + '<div class="fx-f s2"><span class="fx-lab">Pronunciamento final · minuta destinada</span><span class="fx-v">' + E(minuta) + '</span></div><div class="fx-f s2"><span class="fx-lab">Situação da minuta</span><span class="fx-v">' + E(st) + '</span></div>' + fxCampo('producao', 'Voto - Resultado', 'Resultado') + '</div>' +
    (ed ? '<p class="fx-dim" style="margin:4px 0 0">Tipo de julgamento: no menu ao lado do número do processo.</p>' : '') + '<p class="fx-dim" style="margin:6px 0 0">Gestão da minuta (designação, revisão, liberação, pauta): <button type="button" class="fx-pill fx-mini" data-fx-tab="Produção">Produção ›</button></p>';
  var J = Object.assign({}, A, { aba: 'Produção', n0: 3, grupos: (A.grupos || []).filter(function (g) { return FX_JULG.indexOf(g.grupo) >= 0; }) });
  return card('Julgamento atual', atual, { n: '01' }) + card('Fluxo recursal', fxFluxoRecursal(), { n: '02' }) + card('Histórico de julgamento', fxHistHtml(ed), { n: '03' }) + abaGruposCorpo(J);
}
function fxFluxoRecursal(compacto){
 var j=val('triagem','Tipo de Julgamento')||val('triagem','Padrão - Espécie'),jt=S(j).split(/\s*(?:\+|;|,|·)\s*/).filter(Boolean).map(N);
 var L=linhas('triagem','Histórico de julgamento'),ss=sessoes(),d=N(val('producao','Destino')),res=val('producao','Resultado do Julgamento')||val('producao','Voto - Resultado');
 var hist=function(re){return L.filter(function(x){return re.test(N([x.tipo_julgamento,x.evento].join(' ')));});};
 var orig=val('origem','Decisão recorrida - Tipo')||(val('origem','Sentença - ID')?'Sentença':''),origD=val('origem','Sentença - Data')||val('origem','1G - Decisão Data');
 var inaug=[['Apelação',/apelac/],['Remessa necessária',/remessa/],['Agravo de instrumento',/agravo de instrumento/],['Mandado de segurança',/mandado de seguranca/],['Primeiro julgamento',/primeiro julgamento/]];
 var tem=function(re){return jt.some(function(t){return re.test(t);});};
 var ini=inaug.filter(function(x){return tem(x[1])||hist(x[1]).length;});
 var interno=tem(/embargos de declaracao/)||tem(/agravo interno/)||tem(/retratacao/),julgado=interno||ss.some(function(x){return /julgad|proclamad/i.test(S(x.status||x.resultado));})||L.some(function(x){return /julgad|acordao|monocratic/.test(N(x.evento));});
 var passos=[{t:'Origem',sub:orig?orig+(origD?' · '+(brD(iso(origD))||origD):''):'decisão recorrida não registrada',st:orig?'feito':'vazio'}];
 (ini.length?ini:[['Recurso ou ação no tribunal',/$^/]]).forEach(function(x){var h=hist(x[1]);passos.push({t:x[0],sub:h.length?h.map(function(y){return [brD(iso(y.data))||y.data,y.evento].filter(Boolean).join(' · ');}).join('; '):'',st:tem(x[1])&&!interno?'atual':h.length||julgado||tem(x[1])?'feito':'vazio'});});
 passos.push({t:d==='monocratica'?'Decisão monocrática':d==='sessao'||!d?'Acórdão (sessão)':'Julgamento',sub:res?res:(d?'':'destino a definir'),st:res||julgado?'feito':'prox'});
 [['Embargos de declaração',/embargos de declaracao/],['Agravo interno',/agravo interno/],['Juízo de retratação',/retratacao/]].forEach(function(x){var h=hist(x[1]),cur=tem(x[1]);if(!cur&&!h.length&&x[0]!=='Embargos de declaração'&&!(x[0]==='Agravo interno'&&d==='monocratica'))return;passos.push({t:x[0],sub:h.map(function(y){return [brD(iso(y.data))||y.data,y.evento].filter(Boolean).join(' · ');}).join('; ')||(cur?'em julgamento agora':'cabível'),st:cur?'atual':h.length?'feito':'possivel'});});
 var cor={feito:'#235a55',atual:'#a57829',prox:'#55584f',possivel:'#8a8d86',vazio:'#b7b3a8'},rot={feito:'feito',atual:'atual',prox:'a seguir',possivel:'cabível',vazio:'sem registro'};
 if(compacto)return '<p style="margin:0 0 6px;font-size:12px">Tipo atual: <b>'+E(j||'a definir')+'</b></p><ol style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px">'+passos.map(function(x){var c=cor[x.st];return '<li style="display:flex;align-items:baseline;gap:6px;padding:3px 0 3px 8px;border-left:3px '+(x.st==='possivel'||x.st==='vazio'?'dotted':'solid')+' '+c+';font-size:11.5px'+(x.st==='atual'?';background:#f8eed5':'')+'"><b style="flex:1;min-width:0">'+E(x.t)+'</b><span style="font:600 9px SFMono-Regular,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:'+c+'">'+rot[x.st]+'</span></li>';}).join('')+'</ol>';
 return '<p class="fx-info-p">'+svg('rule')+'<span>Tipo de julgamento atual: <b>'+E(j||'a definir')+'</b>. O caminho do processo, da origem aos recursos internos; o tipo atual fica em destaque.</span></p>'+
  '<ol style="list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px;align-items:stretch">'+passos.map(function(x,i){var c=cor[x.st];return (i?'<li aria-hidden="true" style="align-self:center;color:#8a8d86">→</li>':'')+'<li style="min-width:130px;max-width:220px;padding:7px 10px;border:1px '+(x.st==='possivel'||x.st==='vazio'?'dashed':'solid')+' '+c+';border-left:3px solid '+c+';border-radius:6px;background:'+(x.st==='atual'?'#f8eed5':'#fff')+'"><span style="display:block;font:600 9.5px SFMono-Regular,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:'+c+'">'+rot[x.st]+'</span><b style="display:block;font-size:12.5px">'+E(x.t)+'</b>'+(x.sub?'<small style="display:block;color:#55584f;font-size:11px">'+E(x.sub)+'</small>':'')+'</li>';}).join('')+'</ol>';
}
function fxHistAba(){
 var ed=ST.edit&&!ST.ad.leitura,m=fxTrMap(),h=m&&m.historico||[],p=op().producao||{},prod=[['MINUTADO','Minuta elaborada','SERVIDOR'],['Data da Revisão','Revisão','CORRETOR'],['Data da Liberação','Liberação / envio à assinatura',''],['Data da Assinatura','Assinatura',''],['Mono - Data da publicação','Publicação','']].filter(function(x){return p[x[0]];}).map(function(x){return {data:p[x[0]],evento:x[1],autor:p[x[2]]||''};}).sort(function(a,b){return (iso(a.data)||S(a.data)).localeCompare(iso(b.data)||S(b.data));});
 var list=function(L){return L.length?'<ol style="padding-left:20px;margin:8px 0">'+L.map(function(x){return '<li style="padding:5px 0"><b>'+E(brD(iso(x.data))||S(x.data)||'Sem data')+'</b> · '+E(x.evento||x.acao||'Registro')+(x.texto?'<p style="margin:2px 0;white-space:pre-wrap">'+E(x.texto)+'</p>':'')+(x.autor?'<small class="fx-dim">'+E(x.autor)+'</small>':'')+'</li>';}).join('')+'</ol>':'<p class="fx-dim">Sem registros disponíveis.</p>';};
 var leg=['Registro - Triagem','Registro - Proposta','Registro - Situação atual','Registro - Lote','Registro - Grupo','Registro - Modelo','Registro - Variações'].filter(function(k){return val('triagem',k);}).map(function(k){return fxCampo('triagem',k);}).join('');
 return '<p class="fx-info-p">'+svg('rule')+'<span>Fluxo recursal e histórico de julgamento: <button type="button" class="fx-pill fx-mini" data-fx-tab="Julgamento">aba Julgamento ›</button></span></p>'+card('Histórico do trâmite',list(h.slice().sort(function(a,b){return S(a.data).localeCompare(S(b.data));})),{n:'01'})+card('Histórico da produção',list(prod),{n:'02'})+card('Registros históricos da análise e indexação',leg?'<div class="fx-grid">'+leg+'</div>':'<p class="fx-dim">Sem registros históricos.</p>',{n:'03'});
}
function fxHistLado(){
 var L=linhas('triagem','Histórico de julgamento'),ss=sessoes(),m=fxTrMap(),events=L.map(function(x){return {data:x.data,texto:[x.evento,x.tipo_julgamento,x.sessao].filter(Boolean).join(' · ')};}).concat(ss.map(function(x){return {data:x.sessao||x.data,texto:['Sessão',x.item?'Item '+x.item:'',x.resultado||x.status].filter(Boolean).join(' · ')};})),seen={};
 events=events.filter(function(x){var k=[x.data,x.texto].join('|');if(seen[k])return false;seen[k]=true;return true;}).sort(function(a,b){return (iso(b.data)||S(b.data)).localeCompare(iso(a.data)||S(a.data));});
 return '<section class="fx2-m"><p class="fx2-sh"><span class="fx2-ic">'+fx2Sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')+'</span>Histórico<button type="button" class="fx-pill fx-mini" style="margin-left:auto" data-fx-tab="Julgamento" title="Histórico de julgamento e fluxo recursal, na aba Julgamento">Abrir ›</button></p>'+fxFluxoRecursal(true)+'<p style="margin:8px 0 2px;font:600 9.5px SFMono-Regular,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:#55584f">Eventos de julgamento</p>'+ (events.length?events.slice(0,3).map(function(x){return '<div style="padding:5px 0;font-size:11px;border-bottom:1px solid #dce4df"><b>'+E(brD(iso(x.data))||S(x.data)||'Sem data')+'</b> · '+E(x.texto)+'</div>';}).join(''):'<p class="fx-dim">Sem eventos de julgamento registrados.</p>')+'<small class="fx-dim">'+events.length+' registro(s) de julgamento · '+(m&&m.historico?m.historico.length:0)+' de trâmite</small></section>';
}

function fxAcomp(g){
 var ed=ST.edit&&!ST.ad.leitura,d=val('producao','Destino'),j=val('triagem','Tipo de Julgamento')||val('triagem','Padrão - Espécie'),jt=S(j).split(/\s*(?:\+|;|,|·)\s*/).filter(Boolean),types=['Primeiro julgamento','Apelação','Remessa necessária','Agravo de instrumento','Mandado de segurança','Embargos de declaração','Agravo interno','Juízo de retratação'];
 var tipos=ed?'<div class="fx-f s4"><span class="fx-lab">Tipo de julgamento</span><div class="fx-acts">'+Array.from(new Set(types.concat(jt))).map(function(x){return '<label><input type="checkbox" data-fx-jtipo value="'+E(x)+'"'+(jt.indexOf(x)>=0?' checked':'')+'> '+E(x)+'</label>';}).join('')+'</div></div>':fxCampo('triagem','Tipo de Julgamento');
 var sel=ed?'<div class="fx-f s4"><span class="fx-lab">Enquadramento</span><select data-fx-ac-dest>'+[['','A definir'],['Sessão','Seleção prévia'],['Monocrática','Hipóteses de monocrática'],['Outro destino','Outro destino final']].map(function(x){return '<option value="'+E(x[0])+'"'+(d===x[0]?' selected':'')+'>'+E(x[1])+'</option>';}).join('')+'</select></div>':'<p>'+E(d||'A definir')+'</p>';
 var sub='';
 if(d==='Sessão'){
   var sp=val('triagem','Seleção Prévia'),ses=val('pauta','Nova sessão de destino'),sv=sp==='SELECIONADO PREVIAMENTE'?(ses||'__reserva'):'',av=ST.ad.sessoesDisponiveis?ST.ad.sessoesDisponiveis():[];
   sub=ed?'<div class="fx-f s4"><span class="fx-lab">Seleção prévia</span><select data-fx-ac-sess><option value="">Não selecionado</option><option value="__reserva"'+(sv==='__reserva'?' selected':'')+'>Banco de reserva</option>'+Array.from(new Set((av||[]).concat(ses?[ses]:[]))).map(function(x){return '<option value="'+E(x)+'"'+(x===sv?' selected':'')+'>'+E(x)+'</option>';}).join('')+'</select></div>':'<p>'+E(sv==='__reserva'?'Banco de reserva':sv||'Não selecionado')+'</p>';
   sub+=fxCampo('triagem','Seleção Prévia - Nota','Nota de enquadramento');
 }else if(d==='Monocrática')sub=fxCampo('triagem','Hipóteses Monocrática','Hipótese do artigo 932')+fxCampo('triagem','Art. 932 - Nota de enquadramento','Nota de enquadramento');
 else if(d==='Outro destino')sub=fxCampo('producao','Destino - Outro')+fxCampo('triagem','Destino - Outro Nota','Nota de enquadramento');
 var final=d==='Sessão'?'Colegiado · Acórdão':d==='Monocrática'?'Relator · Monocrática terminativa':d==='Outro destino'?'Conforme destino indicado':'A definir';
 return '<div class="fx-grid">'+fxCampo('triagem','Status da triagem')+fxCampo('producao','Destino - Situação')+'</div><p class="fx-dim" style="margin:4px 0 0">Responsável e sinalizações do acompanhamento: <button type="button" class="fx-pill fx-mini" data-fx-tab="resumo">Resumo ›</button></p>'+fxSubcard('Encaminhamento','<div class="fx-grid">'+sel+sub+'</div><p><b>Destino e pronunciamento final:</b> '+E(final)+'</p>')+fxSubcard('Pendências prévias e pronunciamento',fxPronPend(ed))+fxSubcard('Trâmite',fxTrHtml(ed))+fxSubcard('Conferência, notas e solicitações','<div class="fx-grid">'+['Conferência dos autos','Notas fixadas','Solicitações manuais','Solicitações de despacho'].map(function(k){return fxCampo('origem',k);}).join('')+'</div>')+'<div class="fx-acts"><button type="button" class="fx-pill fx-mini" data-fx-tab="Julgamento">Consultar histórico de julgamento ›</button></div>';
}
function fxAcompChange(t){
 if(!ST.edit||ST.ad.leitura)return false;
 if(t.hasAttribute('data-fx-jtipo')){var box=t.closest('.fx-acts')||host;ST.draft['triagem.Tipo de Julgamento']=Array.from(new Set(Array.from(box.querySelectorAll('[data-fx-jtipo]:checked')).map(function(x){return x.value;}))).join(' + ');ST.tjAb=!!t.closest('.fx-tj-menu');render();return true;}
 if(t.hasAttribute('data-fx-ac-dest')){ST.draft['producao.Destino']=t.value;if(t.value==='Monocrática')ST.draft['producao.Mono - Tipo de ato']='Decisão monocrática (art. 932)';render();return true;}
 if(t.hasAttribute('data-fx-ac-sess')){ST.draft['triagem.Seleção Prévia']=t.value?'SELECIONADO PREVIAMENTE':'';ST.draft['pauta.Nova sessão de destino']=t.value==='__reserva'?'':t.value;render();return true;}
 return false;
}
function fxAcompAction(a,t){
 if(!/^tr-|^hj-/.test(a||''))return false;if(!ST.edit||ST.ad.leitura)return true;
 if(a.indexOf('hj-')===0){var L=linhas('triagem','Histórico de julgamento').map(function(x){return Object.assign({},x);});if(a==='hj-add'){if(L.length>=60){avisar('Limite de 60 eventos.','warn');return true;}L.push({data:hoje()});}else if(window.confirm('Excluir este evento?'))L.splice(+t.dataset.fxI,1);else return true;ST.draft[FX_HJ]=L;render();return true;}
 var m=fxTrMap();if(!m)return true;var i=+t.dataset.fxTrI,p=m.passos[i];if(a==='tr-add'){p={id:'tr-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),tipo:'providencia',texto:'',feito:false,data:new Date().toISOString()};m.passos.push(p);fxTrLog(m,p,'incluído');}else if(a==='tr-remove'&&p){if(!window.confirm('Remover o passo? A sinalização será preservada.'))return true;fxTrLog(m,p,'removido');m.passos.splice(i,1);}else if(p){var j=i+(a==='tr-up'?-1:1);if(j<0||j>=m.passos.length)return true;m.passos.splice(i,1);m.passos.splice(j,0,p);fxTrLog(m,p,'reordenado');}fxTrStore(m);render();return true;
}
function fxAcompInput(t){if(!t.hasAttribute('data-fx-tr-k')||!ST.edit||ST.ad.leitura)return false;var m=fxTrMap(),p=m&&m.passos[+t.dataset.fxTrI],k=t.dataset.fxTrK;if(!p)return true;var v=t.type==='checkbox'?t.checked:t.value;if(p[k]!==v){p[k]=v;if(k==='feito')fxTrLog(m,p,v?'concluído':'reaberto');fxTrStore(m);}var b=host.querySelector('[data-fx="salvar"]');if(b)b.textContent='Salvar alterações ('+Object.keys(ST.draft).length+')';return true;}
function fxAcompValid(){if(Object.prototype.hasOwnProperty.call(ST.draft,FX_TR)){var m=fxTrMap();if(!m||m.passos.some(function(p){return !S(p.texto).trim();}))return 'Preencha a descrição de todos os passos do Trâmite.';}if(Object.prototype.hasOwnProperty.call(ST.draft,FX_HJ)&&ST.draft[FX_HJ].some(function(x){return !x.data||!x.evento||(['Retirada','Adiamento','Vista','Suspensão','Conversão em diligência'].indexOf(x.evento)>=0&&!S(x.justificativa).trim());}))return 'Informe data, evento e justificativa das intercorrências.';return '';}


function fxSucPronMap(){
 return [{nome:'Sentença',sec:'origem',key:'Sentença - ID'},{nome:'Decisão interlocutória / outra decisão',sec:'origem',key:'1G - Decisão ID'},{nome:'Decisão monocrática anterior',sec:'origem',key:'2G - Monocrática ID'},{nome:'Acórdão anterior',sec:'producao',key:'Acórdão - ID'}].map(function(p){p.id=S(val(p.sec,p.key)).trim();return p;});
}
function fxSucDono(row){
 var P=fxSucPronMap(),id=S(row.id_decisao).trim(),tipo=S(row.pronunciamento).trim(),hits=id?P.filter(function(p){return p.id&&p.id===id;}):[];
 if(hits.length===1)return hits[0].nome;
 if(hits.length>1)return hits.some(function(p){return p.nome===tipo;})?tipo:'';
 return P.some(function(p){return p.nome===tipo&&(!id||!p.id);})?tipo:'';
}
function fxSucPron(nome){
 var c=fxModelo('origem','Sucumbência da decisão recorrida');if(!c)return '';
 var key='origem.Sucumbência da decisão recorrida',L=linhas(c.secao,c.chave),P=fxSucPronMap(),p=P.find(function(x){return x.nome===nome;}),ed=ST.edit&&!ST.ad.leitura,rows=L.map(function(row,i){return {row:row,i:i};}).filter(function(x){return fxSucDono(x.row)===nome;}),cols=c.colunas||[];
 if(!p&&!rows.length&&!ed)return '';
 var body=rows.map(function(x){var l=x.row,i=x.i;return '<details class="fx-subgrupo" style="padding:8px 0;border-top:1px solid #dce4df"'+(ed?' open':'')+'><summary style="cursor:pointer">'+E(l.capitulo||'Capítulo de sucumbência')+(l.id_decisao?' · ID '+E(l.id_decisao):'')+'</summary><div class="fx-grid" style="padding-top:6px">'+cols.filter(function(k){return ed||S(l[k.chave]).trim();}).map(function(k){var v=S(l[k.chave]),at=' data-fx-tb="'+E(key)+'" data-fx-i="'+i+'" data-fx-c="'+E(k.chave)+'" aria-label="'+E(k.rotulo)+'"';return '<div class="fx-f s'+(k.tipo==='texto-longo'?4:2)+'"><span class="fx-lab">'+E(k.rotulo)+'</span>'+(ed?(k.opcoes?'<select'+at+'>'+fxOpt(k.opcoes,v)+'</select>':k.tipo==='texto-longo'?'<textarea rows="2"'+at+'>'+E(v)+'</textarea>':'<input'+at+' value="'+E(v)+'">'):'<span class="fx-v">'+E(v)+'</span>')+'</div>';}).join('')+'</div>'+(ed?'<button type="button" class="fx-pill fx-mini" data-fx-tbx="'+E(key)+'" data-fx-i="'+i+'">Remover capítulo</button>':'')+'</details>';}).join('');
 return '<section class="fx-subgrupo" style="margin-top:8px;padding:10px 0;border-top:1px solid #dce4df"><div style="display:flex;align-items:center;gap:8px"><b>'+E(p?'Sucumbência, custas e honorários':'Capítulos sem vínculo identificado')+'</b><span class="fx-dim">'+rows.length+'</span></div>'+(!p?'<p class="fx-note">Registros anteriores sem correspondência inequívoca. Confira o ID ou selecione o pronunciamento de referência.</p>':'')+(body||'<p class="fx-dim">Sem capítulos registrados.</p>')+(ed?'<button type="button" class="fx-pill fx-mini" data-fx-tba="'+E(key)+'" data-fx-suc-pron="'+E(nome)+'" data-fx-suc-id="'+E(p&&p.id||'')+'">+ Capítulo</button>':'')+'</section>';
}
function fxGrau(g){
 var by=new Map();(g.campos||[]).forEach(function(c){if(c.chave==='Sucumbência da decisão recorrida')return;var k=c.subgrupo||'Dados';if(!by.has(k))by.set(k,[]);by.get(k).push(c);});
 return Array.from(by.entries()).map(function(pair){var title=pair[0],C=pair[1],flag=C.find(function(c){return /^[12]G - .*recorrid[ao]$/.test(c.chave);}),cheios=C.filter(temValor),flagHtml=flag?campo(flag):'',isPron=!!flag,rest=(ST.edit?C:cheios).filter(function(c){return c!==flag&&(!isPron||['Sentença - Honorários','Sentença - Custas'].indexOf(c.chave)<0);}),on=flag&&sim(valorCampo(flag)),leg=C.filter(function(c){return ['Sentença - Honorários','Sentença - Custas'].indexOf(c.chave)>=0&&(ST.edit||temValor(c));});return '<details class="fx-subgrupo" style="padding:10px 0;border-bottom:1px solid #dce4df"'+(ST.edit||cheios.length?' open':'')+'><summary style="cursor:pointer;font-weight:650">'+E(title)+(on?' <span class="fx-chip t-ouro">Recorrida</span>':'')+'</summary><div class="fx-grid" style="padding-top:8px">'+flagHtml+rest.map(campo).join('')+'</div>'+(!rest.length?'<p class="fx-dim">Sem dados registrados.</p>':'')+(isPron?(leg.length?'<div class="fx-grid" style="padding-top:8px">'+leg.map(campo).join('')+'</div>':'')+fxSucPron(title):'')+'</details>';}).join('')+(g.grupo==='2º grau'?fxSucPron(''):'');
}

/* Aba Processo: projeção das chaves existentes, sem migração nem exclusão de registros. */
function fxProcDetalhe(t,html,ab){return '<details class="fx-subgrupo" style="padding:9px 0;border-top:1px solid #dce4df"'+(ab?' open':'')+'><summary style="cursor:pointer;font-weight:650">'+E(t)+'</summary><div style="padding-top:8px">'+html+'</div></details>';}
function fxTipoHeader(){
 var j=val('triagem','Tipo de Julgamento')||val('triagem','Padrão - Espécie'),jt=S(j).split(/\s*(?:\+|;|,|·)\s*/).filter(Boolean),types=['Primeiro julgamento','Apelação','Remessa necessária','Agravo de instrumento','Mandado de segurança','Embargos de declaração','Agravo interno','Juízo de retratação'];
 if(!ST.edit||ST.ad.leitura)return ST.ad.leitura?'<span class="fx2-cl" title="Tipo de julgamento">'+E(j||'A definir')+'</span>':'<button type="button" class="fx-pill fx-mini" data-fx="editar" title="Editar tipo de julgamento">'+E(j||'Tipo de julgamento')+'</button>';
 /* 12/12/2026: em edição, o tipo de julgamento é um menu fechado (pílula) que abre por cima, sem empurrar o cabeçalho */
 var ab=ST.tjAb;ST.tjAb=false;return '<details class="fx-subgrupo fx-tj-menu"'+(ab?' open':'')+'><summary class="fx-pill fx-mini" style="cursor:pointer" title="Tipo de julgamento">'+E(j||'Tipo de julgamento')+' ▾</summary><div class="fx-acts fx-tj-pop">'+Array.from(new Set(types.concat(jt))).map(function(x){return '<label><input type="checkbox" data-fx-jtipo value="'+E(x)+'"'+(jt.indexOf(x)>=0?' checked':'')+'> '+E(x)+'</label>';}).join('')+'</div></details>';
}
/* 12/12/2026 (pedido do gestor): Teor dos autos · Documentos e peças em aba própria, Autos, ao lado de Processo (antes de Triagem e Produção),
   com todos os campos que ficavam no bloco 03 da aba Processo (atos e peças do 1º e do 2º grau, registros especializados, pareceres, procurações) */
function fxAutosAba(){ var A=abaDe('Processo')||{grupos:[]}; return fxProcesso(A,'autos'); }
function fxProcesso(A,modo){
 var gs=A.grupos||[],ident=[],caso=[],docs=[],docg=null;
 gs.forEach(function(g){
  if(g.grupo==='Teor dos autos · Documentos e peças'){docg=g;return;}
  if(g.grupo==='1º grau'){
   var dados=g.campos.filter(function(c){return c.subgrupo==='Origem e dados do processo'&&c.tipo!=='tabela';});
   if(dados.length)ident.push(fxProcDetalhe('Origem e dados do processo',grade(dados),ST.edit||dados.some(temValor)));
   var rest=g.campos.filter(function(c){return dados.indexOf(c)<0;});docs.push(fxProcDetalhe('Atos e peças · 1º grau',fxGrau(Object.assign({},g,{campos:rest})),false));return;
  }
  if(g.grupo==='2º grau'){docs.push(fxProcDetalhe('Atos e peças · 2º grau',fxGrau(g),false));return;}
  if(/^(Identificação e Autuação|Autuação|Partes|Tramitação|Registro no acervo)$/.test(g.grupo)){ident.push(g.grupo==='Identificação e Autuação'||g.grupo==='Autuação'?grade(g.campos):fxProcDetalhe(g.grupo,grade(g.campos),g.grupo==='Partes'));return;}
  if(/^(Caso, Conteúdo e Questões|Matéria)$/.test(g.grupo)){caso.push(grade(ST.v2?g.campos.filter(function(c){return ['Detalhamento do caso','Síntese Processual','Síntese Fática','Alegações'].indexOf(c.chave)<0;}):g.campos));return;}
  docs.push(fxProcDetalhe(g.grupo,grade(g.campos),false));
 });
 var parecer=(abaDe('Triagem')||{grupos:[]}).grupos.find(function(g){return g.grupo==='Ministério Público';});
 if(parecer)docs.push(fxProcDetalhe('Pareceres e manifestações · campos vinculados',grade(parecer.campos),false));
 var pr=fxModelo('triagem','Procurações');if(pr)docs.push(fxProcDetalhe('Representação processual · instrumentos',grade([pr]),false));
 var subs={};(docg?docg.campos:[]).forEach(function(c){var k=c.subgrupo||'Outros registros';(subs[k]||(subs[k]=[])).push(c);});
 Object.keys(subs).forEach(function(k){docs.push(fxProcDetalhe(k,grade(subs[k]),false));});
 if(modo==='autos')return cardDocumental('01','<h4 style="margin:12px 0 4px">Registros especializados e fontes documentais</h4>'+docs.join(''));
 return card('Identificação e Autuação',ident.join(''),{n:'01'})+card('Caso, Conteúdo e Questões',caso.join('')+(ST.v2?fx2Anot(true):''),{n:'02'})+'<p class="fx-info-p">'+svg('rule')+'<span>Teor dos autos, documentos e peças: <button type="button" class="fx-pill fx-mini" data-fx-tab="Autos">aba Autos ›</button></span></p>';
}
var FX_DOC_CATS=['Decisões e atos judiciais','Recursos e respostas','Pareceres e manifestações','Representação processual','Peças postulatórias','Documentos e provas','Certidões e expedientes','Outras peças e ocorrências'];
function fxDocCat(r){
 if(FX_DOC_CATS.indexOf(r.categoria)>=0)return r.categoria;
 var v=N([r.tipo,r.titulo,r.descricao].filter(Boolean).join(' '));
 if(/sentenca|acordao|decisao|despacho/.test(v)&&!/recurso|agravo|embargo|apelacao|contra/.test(v))return FX_DOC_CATS[0];
 if(/apelacao|agravo|embargo|recurso|contrarrazo|contraminuta|resposta/.test(v))return FX_DOC_CATS[1];
 if(/parecer|ministerio publico|manifestacao ministerial/.test(v))return FX_DOC_CATS[2];
 if(/procuracao|substabelecimento|mandato/.test(v))return FX_DOC_CATS[3];
 if(/inicial|contestacao|replica|peticao/.test(v))return FX_DOC_CATS[4];
 if(/certidao|expediente|intimacao/.test(v))return FX_DOC_CATS[6];
 if(/laudo|prova|documento/.test(v))return FX_DOC_CATS[5];
 return FX_DOC_CATS[7];
}
function fxDocMeta(r,i){
 var c=fxModelo('origem','Classificação documental'),ed=ST.edit&&!ST.ad.leitura;
 if(!c)return '';
 if(i<0)return ed?'<button type="button" class="fx-pill fx-mini" data-fx="doc-meta-add" data-id="'+E(r.id||'')+'" data-titulo="'+E(r.titulo||r.descricao||r.tipo||'')+'" data-tipo="'+E(r.tipo||'')+'" data-data="'+E(r.data||'')+'" data-cat="'+E(fxDocCat(r))+'">Editar título e detalhamento</button>':'';
 var l=linhas(c.secao,c.chave)[i]||{}, universal=['id','titulo','detalhamento','data','categoria','instancia','cnj_referencia','ato_impugnado','recursos_vinculados','pertinencia_atual'],spec=['fundamentos','dispositivo','resultado','sucumbencia'];
 return '<div class="fx-grid">'+(c.colunas||[]).filter(function(k){return universal.indexOf(k.chave)>=0||spec.indexOf(k.chave)>=0&&([0,1,2].indexOf(FX_DOC_CATS.indexOf(fxDocCat(r)))>=0||S(l[k.chave]));}).filter(function(k){return ed||S(l[k.chave]).trim();}).map(function(k){
 var v=S(l[k.chave]),at=' data-fx-tb="origem.Classificação documental" data-fx-i="'+i+'" data-fx-c="'+E(k.chave)+'" aria-label="'+E(k.rotulo)+'"';
 return '<div class="fx-f s'+(k.tipo==='texto-longo'?4:2)+'"><span class="fx-lab">'+E(k.rotulo)+'</span>'+(ed?(k.chave==='categoria'?'<select'+at+'>'+fxOpt(FX_DOC_CATS,v)+'</select>':k.tipo==='texto-longo'?'<textarea rows="3"'+at+'>'+E(v)+'</textarea>':'<input'+at+' value="'+E(v)+'">'):'<span class="fx-v">'+E(v)+'</span>')+'</div>';
 }).join('')+'</div>';
}
function fxDocMetaAdd(t){
 if(!ST.edit||ST.ad.leitura)return;
 var L=linhas('origem','Classificação documental').map(function(x){return Object.assign({},x);}),id=t.getAttribute('data-id')||'';
 if(id&&L.some(function(x){return S(x.id)===id;}))return;
 L.push({id:id,titulo:t.getAttribute('data-titulo')||'',tipo:t.getAttribute('data-tipo')||'',data:t.getAttribute('data-data')||'',categoria:t.getAttribute('data-cat')||'',detalhamento:''});ST.draft['origem.Classificação documental']=L;render();
}

function fxDocGrupo(g,n){
 var details=['Extração do PJe','Peças e ocorrências complementares','Classificação documental','Registros históricos'].map(function(sub){var C=g.campos.filter(function(c){return c.subgrupo===sub;});return C.length?'<details class="fx-subgrupo" style="padding:8px 0;border-top:1px solid #dce4df"><summary style="cursor:pointer;font-weight:650">'+E(sub)+'</summary><div class="fx-grid" style="padding-top:8px">'+C.map(campo).join('')+'</div></details>':'';}).join('');
 return cardDocumental(n,details);
}
function abaGruposCorpo(A) {
  if(A.aba==='Processo')return fxProcesso(A);
  var dn = destino(), h = '', n = A.n0 || 0;
  if (A.destino && A.destino !== dn) return card('Não se aplica a este processo', '<p>' + (A.destino === 'sessao' ? 'O destino do julgamento é decisão monocrática: o processo não vai à pauta. A decisão fica em Produção › Decisão monocrática.' : 'Esta parte só vale para a decisão monocrática.') + '</p><p>Para mudar, use o destino no fim do fluxo, acima.</p>');
  if (A.seletor) h += '<p class="fx-info-p">' + svg('rule') + '<span><b>' + E(A.seletor.rotulo) + ':</b> ' + (dn === 'monocratica' ? 'decisão monocrática' : destinoDef() ? 'sessão (acórdão)' : 'a definir na triagem (o fluxo mostra o da sessão)') + '. ' + E(A.seletor.regra || '') + '</span></p>';
  var analiseStatus='', registrosHtml='';
  var gs = (A.grupos || []).filter(function (g) { return !(ST.v2 && A.aba==='Triagem' && g.grupo==='Sinalizações') && (!g.destino || g.destino === dn) && grupoVisivel(g) && !(ST.v2 && !ST.edit && FX2_SO_LADO.indexOf(g.grupo) >= 0); }), vazios = [];
  if (A.aba === 'Processo') gs = gs.map(function (g, i) { var k = PRI_PROC.indexOf(g.grupo); return [k < 0 ? 99 + i : k, g]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
  if(ST.v2)gs=gs.map(function(g){return Object.assign({},g,{campos:g.campos.filter(function(c){return (['Matéria','Caso, Conteúdo e Questões'].indexOf(g.grupo)>=0||['Detalhamento do caso','Síntese Processual','Síntese Fática','Alegações'].indexOf(c.chave)<0)&&c.chave!=='Observações'&&c.chave!=='Padrão - Espécie'&&!c.legado;})});}).filter(function(g){return g.campos.length;});
  h += gs.map(function (g) {
    if(A.aba==='Processo'&&g.grupo==='Teor dos autos · Documentos e peças')return fxDocGrupo(g,('0'+(++n)).slice(-2));
    if(A.aba==='Processo'&&['1º grau','2º grau'].indexOf(g.grupo)>=0)return card(g.grupo,fxGrau(g),{n:('0'+(++n)).slice(-2)});
    if(A.aba==='Triagem'&&g.grupo==='Análise e Acompanhamento')return card(g.grupo,fxAcomp(g),{n:('0'+(++n)).slice(-2)});
    var analise=A.aba==='Triagem'&&/^(Análise e Indexação|Análise|Conclusão da análise)$/.test(g.grupo), adm=A.aba==='Triagem'&&g.grupo==='Admissibilidade e regularidade';
    if(analise&&ST.v2)g=Object.assign({},g,{campos:g.campos.filter(function(c){return ['Destino - Situação','Destino - Confirmado em','Destino - Confirmado por'].indexOf(c.chave)<0 && (ST.edit||c.chave!=='Status da triagem');})});
    var cheios = (g.campos || []).filter(temValor), tudo = ST.edit || ST.vzTodos || ST.vz[g.grupo], nv = (g.campos || []).length - cheios.length;
    if(analise)return card('Análise e Indexação',grade(tudo?g.campos:cheios)+indexacaoFicha(),{n:('0'+(++n)).slice(-2)});
    if(adm)return card('Admissibilidade e regularidade',grade(tudo?g.campos:cheios)+cardTempest(true),{n:('0'+(++n)).slice(-2),acoes:!ST.edit&&nv?'<button type="button" class="fx-pill fx-mini" data-fx-vz="'+E(g.grupo)+'">'+(ST.vz[g.grupo]?'Esconder vazios':'+ '+nv+' campos vazios')+'</button>':''});
    if (!tudo && !cheios.length && g.grupo!=='Lote e correção (Index)') { vazios.push(g.grupo); return ''; }
    var ac = !ST.edit && !ST.vzTodos && nv ? '<button type="button" class="fx-pill fx-mini" data-fx-vz="' + E(g.grupo) + '">' + (ST.vz[g.grupo] ? 'esconder vazios' : '+ ' + nv + (nv > 1 ? ' campos vazios' : ' campo vazio')) + '</button>' : '';
    var rev=g.grupo==='Lote e correção (Index)', ocas=!!g.quando||!!g.controle||/^(Espécie e decisão impugnada|Acórdão recorrido|Embargos de declaração|Agravo interno|Juízo de retratação|Questões específicas da espécie|Sucumbência e consectários do julgamento)/.test(g.grupo);
    var corpo=grade(tudo?g.campos:cheios)+(rev?devolutivasFicha():'');
    var titulo=rev?'Revisão e devolutivas':g.grupo;
    if(ocas)return '<details class="fx-card fx-ocasional" style="padding:10px 12px"><summary style="cursor:pointer;font-weight:650">'+E(titulo)+' <small class="fx-dim">· '+cheios.length+' campo(s) registrado(s)</small></summary><div style="padding-top:10px">'+corpo+'</div></details>';
    return card(titulo,corpo,{n:('0'+(++n)).slice(-2),nota:g.destino?(g.destino==='sessao'?'acórdão':'monocrática'):'',acoes:ac});
  }).join('');
  if (!ST.edit && vazios.length) h += card('Sem registro', '<div class="fx-acts">' + vazios.map(function (g) { return '<button type="button" class="fx-pill fx-mini" data-fx-vz="' + E(g) + '">' + E(g) + '</button>'; }).join('') + '</div><p class="fx-note">Grupos sem nenhum campo preenchido. Clique num deles para abrir; em Editar, todos os campos aparecem.</p>', { cls: 'fx-vazios', acoes: '<button type="button" class="fx-pill fx-mini" data-fx-vz="*">Mostrar todos os campos</button>' });
  else if (!ST.edit && ST.vzTodos) h += '<p class="fx-note fx-vz-off"><button type="button" class="fx-pill fx-mini" data-fx-vz="*">Esconder campos vazios</button></p>';
  if (A.aba === 'Pauta') { var SS = sessoes(); h += card('Histórico de sessões', SS.length ? '<div class="fx-tbl"><span>Sessão</span><span>Item · situação</span><span>Resultado</span>' + SS.map(function (s) { return '<span class="fx-mono">' + E(brD(iso(s.sessao || s.data)) || s.sessao) + '</span><span>' + E([s.item ? 'item ' + s.item : '', S(s.status).toLowerCase()].filter(Boolean).join(' · ') || '—') + '</span><span>' + E(s.resultado || s.motivo || '—') + '</span>'; }).join('') + '</div>' : '<p class="fx-dim">Sem passagens por pauta.</p>', { n: ('0' + (++n)).slice(-2), nota: 'inclusões, adiamentos e retiradas' }); }
  return h;
}
/* destino do julgamento confirmado na triagem: Sessão ou Monocrática (producao.Destino); a data e o autor ficam na triagem */
function fxSubcard(titulo,corpo,o){o=o||{};return '<div class="fx-subgrupo" style="padding:10px 0;border-bottom:1px solid #dce4df"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b>'+E(titulo)+'</b><span class="fx-grow"></span>'+(o.acoes||'')+'</div>'+corpo+'</div>';}
function cardDestino(interno) {
  var d = destinoDef(), em = val('triagem', 'Destino - Confirmado em'), por = val('triagem', 'Destino - Confirmado por'), hip = val('triagem', 'Hipóteses Monocrática'), ro = ST.ad.leitura;
  var est = d ? '<b>' + (d === 'monocratica' ? 'Decisão monocrática' : d === 'outro' ? ('Outro destino final'+(val('producao','Destino - Outro')?' · '+val('producao','Destino - Outro'):'')) : 'Sessão (colegiado)') + '</b> <span class="fx-dim">· confirmado' + (iso(em) ? ' em ' + E(brD(iso(em))) : '') + (por ? ' por ' + E(por) : '') + '</span>' : '<b>A definir</b> <span class="fx-dim">· o processo segue na fila de triagem até a confirmação</span>';
  var bt = function (v, t, on) { return '<button type="button" class="fx-pill' + (on ? ' is-on' : '') + '" data-fx-confdest="' + v + '"' + (ro || on ? ' disabled' : '') + '>' + t + '</button>'; };
  var acoes = bt('Sessão', 'Confirmar sessão', d === 'sessao') + bt('Monocrática', 'Confirmar monocrática', d === 'monocratica') + (d ? '<button type="button" class="fx-pill fx-mini" data-fx-confdest=""' + (ro ? ' disabled' : '') + '>Desfazer</button>' : '');
  return (interno?fxSubcard:card)('Destino do julgamento', '<p>' + est + '</p>' + (hip && hip !== 'Não se aplica' ? '<p class="fx-note">Hipótese de monocrática anotada: ' + E(hip) + '</p>' : '') + (ST.v2 ? '<label class="fx2-dsel"><span>Destino</span>' + '<select class="fx-dest-sel" data-fx-destino' + (ST.ad.leitura ? ' disabled' : '') + ' aria-label="Destino do julgamento" title="Destino do julgamento: sessão (acórdão) ou decisão monocrática">' + [['', 'A definir'], ['Sessão|Pronto para julgar', 'Colegiado · pronto'], ['Sessão|Pendente', 'Colegiado · pendente'], ['Monocrática|Pronto para julgar', 'Monocrática · pronta'], ['Monocrática|Pendente', 'Monocrática · pendente'], ['Outro destino|', 'Outro destino final']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === destSel() ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' + '</label>' : '<div class="fx-acts">' + acoes + '</div>'), { cls: 'fx-destino' + (d ? ' is-ok' : ' is-warn') });
}
/* tempestividade calculada pelo calendário forense do gabinete (padrao/calendario-forense.js) */
function cardTempest(interno) {
  var Fr = window.CMTForense, t = function (k) { return val('triagem', k); }; if (!Fr) return '';
  var c = Fr.prazo(Fr.daFicha ? Fr.daFicha(t) : { publicacao: t('Tempest - Publicação'), protocolo: t('Tempest - Protocolo'), prazo: t('Tempest - Prazo legal'), dobro: t('Tempest - Dobro') === '2' || sim(t('Tempest - Dobro')) ? 2 : 1, suspensoes: t('Tempest - Suspensões'), grau: t('Tipo de Julgamento') }, ST.d.expediente);
  var corpo = c.falta ? '<p>Informe a intimação ou publicação, o protocolo do recurso e o prazo (Triagem › Admissibilidade) para calcular.</p>' :
    '<div class="fx-g3"><div class="fx-f"><span class="fx-lab">Data-limite</span><span class="fx-calc">' + E(brD(c.limite)) + '</span></div><div class="fx-f"><span class="fx-lab">Prazo</span><span class="fx-v">' + c.total + ' dias úteis' + (c.dobro === 2 ? ' (em dobro)' : '') + '</span></div>' +
    '<div class="fx-f"><span class="fx-lab">Resultado</span><span class="fx-calc ' + (c.ok === false ? 'is-warn' : '') + '">' + (c.ok == null ? 'informe o protocolo' : c.ok ? '✓ Tempestivo' : '✕ Intempestivo') + (c.ok != null && t('Tempestividade') && (c.ok ? 'Tempestivo' : 'Intempestivo') !== t('Tempestividade') ? ' · difere do registrado (' + E(t('Tempestividade')) + ')' : '') + '</span></div></div>' +
    (c.pulados.length ? '<p class="fx-note">Dias não contados: ' + E(c.pulados.map(function (x) { return brD(x[0]) + ' (' + x[1] + ')'; }).join(' · ')) + '</p>' : '') +
    (Fr.quadro ? Fr.quadro(c) : '');
  return (interno?fxSubcard:card)('Tempestividade calculada', corpo + '<p class="fx-note">' + E(Fr.NOTA) + '</p>', { nota: 'calendário forense do gabinete' });
}
var CE_INC = { urgencia: ['Registrar urgência', null], monocratica: ['Registrar monocrática', ['producao.Destino', 'Monocrática']], sensivel: ['Incluir em casos sensíveis', ['controles.Sensível - Incluído', 'Sim']], meta: ['Incluir em meta', null], sobrestamento: ['Registrar sobrestamento', null] };
function infoCE(g) {
  var L = naLista(), x;
  if (g === 'meta' && (x = L.metas)) return ['Pelo acervo: ' + (x.metas || []).map(function (m) { return 'Meta ' + m; }).join(', '), x.fase].filter(Boolean).join(' · ');
  if (g === 'sobrestamento' && (x = L.sobrestados)) return ['Pelo acervo: ' + (x.motivoAuto || 'motivo não identificado'), (x.temasAuto || []).join(', ')].filter(Boolean).join(' · ');
  if (g === 'sensivel' && (x = L.sensiveis)) return 'Pelo acervo: ' + x.catAuto;
  if (g === 'urgencia' && (x = L.urgAuto)) return 'Etiqueta do PJe: ' + x;
  return '';
}
function abaControles(A, si) {
  var n = 0;
  return (si ? '' : '<p class="fx-info-p">' + svg('shield') + '<span>Grupos oficiais de acompanhamento. Cada um vale para o processo pela sua regra; os campos ficam no registro do processo (operacional) e são os mesmos das páginas de controle.</span></p>') +
    (A.grupos || []).map(function (g) {
      var id = g.controle, v = vale(id), ab = v || ST.mostra[id], inf = infoCE(id), inc = CE_INC[id];
      var chip = '<span class="fx-chip ' + (v ? 't-ok' : 't-neutro') + '" style="margin-left:6px">' + (v ? 'vale para este processo' : 'não se aplica') + '</span>';
      var acoes = (!ab && inc ? '<button type="button" class="fx-pill fx-mini" data-fx-inc="' + id + '">' + svg('plus') + E(inc[0]) + '</button>' : '') + (ST.ad.irPara ? '<button type="button" class="fx-pill fx-mini" data-fx-ir="' + id + '">Abrir a página ›</button>' : '');
      return card(g.grupo, (inf ? '<p class="fx-note">' + E(inf) + '</p>' : '') + (ab ? grade(g.campos) : '<p class="fx-dim">Regra: ' + E(g.inclusao || '') + '.</p>'), { n: ('0' + (++n)).slice(-2), cls: 'fx-ce ce-' + id + (v ? ' is-on' : ''), chip: chip, acoes: acoes });
    }).join('');
}
function fx2DecisaoMinuta() {
  var p = function (k) { return val('producao', k); };
  var assinado = sim(p('Assinado')) || !!iso(p('Data da Assinatura'));
  var publicado = sim(p('Publicado')) || !!iso(p('Mono - Data da publicação'));
  var enviado = !!iso(p('Data da Liberação'));
  var noPje = sim(p('Minuta no PJe'));
  var status = publicado ? 'Publicada' : assinado ? 'Assinada' : enviado ? 'Enviada para assinatura' : noPje ? 'Minuta incluída no PJe' : p('MINUTADO') ? 'Minuta elaborada' : 'Sem registro de produção';
  var item = function (rotulo, valor, amplo) {
    return '<div class="fx2-dm-item' + (amplo ? ' is-wide' : '') + '"><span>' + E(rotulo) + '</span><b' + (S(valor) ? '' : ' class="is-empty"') + '>' + E(S(valor) || 'Não informado') + '</b></div>';
  };
  var corpo = '<div class="fx2-dm-status"><span>Situação da decisão</span><b>' + E(status) + '</b><button type="button" data-fx-tab="Produção" title="Abrir os campos completos de Produção">Abrir Produção ›</button></div>' +
    '<div class="fx2-dm-grid">' +
    item('Tipo de decisão proposto', val('triagem', 'Próximo pronunciamento')) +
    item('Pronunciamento', p('Mono - Tipo de ato')) +
    item('Resultado', p('Voto - Resultado')) +
    item('ID da decisão no PJe', p('Decisão - ID')) +
    item('Minuta incluída no PJe', p('Minuta no PJe')) +
    item('Data de inclusão no PJe', iso(p('Minuta no PJe - Data')) ? brD(iso(p('Minuta no PJe - Data'))) : p('Minuta no PJe - Data')) +
    item('Responsável pela minuta', p('SERVIDOR')) +
    item('Minuta elaborada em', iso(p('MINUTADO')) ? brD(iso(p('MINUTADO'))) : p('MINUTADO')) +
    item('Revisor', p('CORRETOR')) +
    item('Revisada em', iso(p('Data da Revisão')) ? brD(iso(p('Data da Revisão'))) : p('Data da Revisão')) +
    item('Enviada para assinatura', enviado ? brD(iso(p('Data da Liberação'))) : '') +
    item('Assinada', assinado ? 'Sim' : (p('Assinado') || 'Não informado')) +
    item('Data da assinatura', iso(p('Data da Assinatura')) ? brD(iso(p('Data da Assinatura'))) : p('Data da Assinatura')) +
    item('Publicada', publicado ? 'Sim' : (p('Publicado') || 'Não informado')) +
    item('Data da publicação', iso(p('Mono - Data da publicação')) ? brD(iso(p('Mono - Data da publicação'))) : p('Mono - Data da publicação')) +
    item('Fundamento / precedente', p('Mono - Fundamento'), true) +
    item('Fundamentação da decisão', p('Voto - Descrição'), true) +
    item('Dispositivo', p('Dispositivo do pronunciamento'), true) +
    '</div>';
  return card('Decisão e minuta', corpo, { cls: 'fx2-decisao-minuta', nota: status });
}
function abaResumo() {
  var FL = fluxo(), cur = FL.filter(function (s) { return s.atual; })[0], feitas = FL.filter(function (s) { return s.feito; }).length, f = fo(), P = pendencias(), mono = destino() === 'monocratica';
  var ss = sessoes()[0] || {}, sd = iso(ss.sessao || ss.data || val('pauta', 'Nova sessão de destino'));
  var defd = destinoDef(), destTxt = !defd ? 'A definir na triagem' : defd === 'outro' ? 'Outro destino' + (val('producao', 'Destino - Outro') ? ': ' + val('producao', 'Destino - Outro') : '') : (mono ? 'Decisão monocrática' : 'Sessão ' + (brD(sd) || 'a definir')) + (val('producao', 'Destino - Situação') ? ' · ' + val('producao', 'Destino - Situação').toLowerCase() : ''), destSub = mono ? (val('producao', 'Decisão - ID') ? 'ID ' + val('producao', 'Decisão - ID') : val('producao', 'Mono - Tipo de ato') || 'sem pauta') : [ss.item ? 'item ' + ss.item : 'sem item', val('pauta', 'Status de Julgamento').toLowerCase()].filter(Boolean).join(' · ');
  var top = '<div class="rs-top"><div class="rs-hero"><div class="rs-step"><span>Próximo passo</span><b>' + E(cur ? ACAO[cur.etapa] || cur.etapa : 'Concluído') + '</b><small>' + E(cur ? [cur.quem, cur.quando].filter(Boolean).join(' · ') : 'todas as etapas feitas') + '</small></div>' +
    '<div class="rs-arrow" aria-hidden="true">»</div><div class="rs-step rs-fim"><span>Destino final</span><b>' + E(destTxt) + '</b><small>' + E(destSub) + '</small></div><div class="rs-prog" title="' + feitas + ' de ' + FL.length + ' etapas"><i style="width:' + Math.round(feitas / FL.length * 100) + '%"></i></div></div>' +
    '<div class="rs-box rs-a3"><span><i class="rs-ic">' + svg('ficha') + '</i>Tarefa do PJe</span><b>' + E(S(f.tarefa_atual) || '—') + '</b><small>' + (iso(f.data_entrada_tarefa) ? 'desde ' + E(brD(iso(f.data_entrada_tarefa))) : 'data de entrada não informada') + '</small></div>' +
    '<div class="rs-box rs-a4"><span><i class="rs-ic">' + svg('rule') + '</i>Matéria</span><b>' + E(S(f.Assunto || f.Assunto_Principal) || '—') + '</b><small>' + E([val('triagem', 'Tipo de Julgamento'), val('triagem', 'META')].filter(Boolean).join(' · ') || 'sem tipo de julgamento') + '</small></div></div>';
  var pend = P.length ? '<div class="rs-pend">' + svg('warn') + '<b>' + P.length + (P.length > 1 ? ' pendências' : ' pendência') + '</b>' + P.map(function (p) { return '<button type="button" class="fx-pend" data-fx-tab="' + E(p[1]) + '"><span>' + E(p[0]) + '</span></button>'; }).join('<i>·</i>') + '</div>' : '<div class="rs-pend is-ok">' + svg('ok') + '<b>Sem pendências registradas</b></div>';
  var kv = function (L) { var ch = L.filter(function (x) { return S(x[1]); }), vz = L.filter(function (x) { return !S(x[1]); }); return '<div class="rs-tiles">' + ch.map(function (x) { return '<div class="rs-t ' + (x[2] || '') + '"><span>' + E(x[0]) + '</span><b>' + E(x[1]) + '</b></div>'; }).join('') + '</div>' + (vz.length ? '<p class="rs-empty">Sem registro: ' + E(vz.map(function (x) { return x[0]; }).join(' · ')) + '</p>' : ''); };
  var nv = function (v) { return !S(v) || N(v) === 'nao verificado'; }, t = function (k) { return val('triagem', k); }, p = function (k) { return val('producao', k); };
  var col = function (tit, aba, cls, corpo) { return '<section class="rs-col rs-c-' + cls + '"><h4><span class="rs-ic">' + svg(cls === 'tri' ? 'rule' : cls === 'pro' ? 'edit' : cls === 'ce' ? 'shield' : 'ficha') + '</span><span>' + E(tit) + '</span><button type="button" data-fx-tab="' + E(aba) + '" title="Abrir a aba">Abrir ›</button></h4>' + corpo + '</section>'; };
  var tri = kv([['Tempestividade', nv(t('Tempestividade')) ? 'Não verificado' : t('Tempestividade'), nv(t('Tempestividade')) ? 'is-warn' : ''], ['Preparo', nv(t('Preparo')) ? 'Não verificado' : t('Preparo'), nv(t('Preparo')) ? 'is-warn' : ''], ['Representação', nv(t('Representação')) ? 'Não verificado' : t('Representação'), nv(t('Representação')) ? 'is-warn' : ''],
    ['MPF', [t('MPF'), t('Parecer - Sentido')].filter(Boolean).join(' · ')], ['Mídias', t('Mídias')], ['AJG · DPU', [sim(t('AJG')) ? 'AJG' : '', sim(t('DPU (controle)')) ? 'DPU' : ''].filter(Boolean).join(' · ')], ['Tipo de julgamento', t('Tipo de Julgamento')], ['Complexidade', t('COMPLEXIDADE')]]);
  if (ST.v2) tri = '<div class="fx2-dsr' + (defd ? '' : ' is-warn') + '"><span>Destino do julgamento</span><b>' + E(destTxt) + '</b><button type="button" data-fx-tab="Triagem" title="Alterar na aba Triagem">Alterar ›</button></div>' + tri;
  var pro = kv(mono ? [['Servidor', p('SERVIDOR')], ['Minutado em', brD(iso(p('MINUTADO')))], ['Corretor', p('CORRETOR')], ['Revisado em', brD(iso(p('Data da Revisão')))], ['Tipo de ato', p('Mono - Tipo de ato')], ['Resultado', p('Voto - Resultado')], ['Enviada para assinatura', brD(iso(p('Data da Liberação')))], ['Assinada', sim(p('Assinado')) ? 'Sim' : '']]
    : [['Servidor', p('SERVIDOR')], ['Minutado em', brD(iso(p('MINUTADO')))], ['Corretor', p('CORRETOR')], ['Corrigido', sim(p('CORRIGIDO')) ? 'Sim' : brD(iso(p('Data da Revisão')))], ['Liberado', sim(p('LIBERADO')) ? 'Sim' : brD(iso(p('Data da Liberação')))], ['Resultado do voto', p('Voto - Resultado')], ['Tópico-síntese', p('Tópico-síntese')]]);
  var SS = sessoes(), pau = mono ? '<p class="rs-empty">Decisão monocrática: não vai à pauta.</p>' : kv([['Status', val('pauta', 'Status de Julgamento')], ['Sessão original', brD(iso(val('pauta', 'Sessão original')))], ['Sessão de destino', brD(iso(val('pauta', 'Nova sessão de destino')))], ['Seleção', val('pauta', 'JULGAMENTO')]]) +
    (SS.length ? '<ol class="rs-tl">' + SS.slice(0, 6).map(function (s) { return '<li><b class="fx-mono">' + E(brD(iso(s.sessao || s.data)) || s.sessao) + '</b> ' + E([s.item ? 'item ' + s.item : '', s.resultado || ''].filter(Boolean).join(' · ')) + '</li>'; }).join('') + '</ol>' : '');
  var A = ativos().filter(function (g) { return !ST.v2 || g !== 'monocratica'; }), ce = A.length ? '<div class="rs-tiles">' + A.map(function (g) {
    var v = g === 'urgencia' ? [t('Urgência'), t('Urgência - Apreciação')].filter(Boolean).join(' · ') : g === 'monocratica' ? p('Mono - Tipo de ato') || 'registrada' : g === 'meta' ? val('controles', 'Meta - Situação') || ((naLista().metas || {}).metas || []).map(function (m) { return 'Meta ' + m; }).join(', ') || t('META')
      : g === 'sobrestamento' ? [val('controles', 'Sobrestamento - Motivo') || (naLista().sobrestados || {}).motivoAuto, val('controles', 'Sobrestamento - Tema')].filter(Boolean).join(' · ') : val('controles', 'Sensível - Categoria') || (naLista().sensiveis || {}).catAuto;
    return '<div class="rs-t ' + (g === 'urgencia' && !/^Apreciada/.test(t('Urgência - Apreciação')) ? 'is-warn' : '') + '"><span>' + E({ urgencia: 'Urgência', monocratica: 'Monocrática', meta: 'Meta', sobrestamento: 'Sobrestamento', sensivel: 'Caso sensível' }[g]) + '</span><b>' + E(v || 'sim') + '</b></div>';
  }).join('') + '</div>' : '<p class="rs-empty">Nenhum controle especial vale para este processo.</p>';
  var pr = kv([['Partes', [S(f.polo_ativo || f.Polo_Ativo), S(f.polo_passivo || f.Polo_Passivo)].filter(Boolean).join(' × ')], ['Seção', S(f['Seção Competente'])], ['Distribuição', brD(iso(f['data_distribuição'] || f['Data_Distribuição']))], ['Última movimentação', [S(f.ultimo_movimento || f['Última_Movimentação']), brD(iso(f['Data Último Movimento'] || f['Data_Última_Movimentação']) || S(f['Data Último Movimento']))].filter(Boolean).join(' · ')], ['Sentença', [val('origem', 'Sentença - Decisão'), val('origem', 'Sentença - ID') ? 'ID ' + val('origem', 'Sentença - ID') : ''].filter(Boolean).join(' · ')], ['Responsável', val('origem', 'Responsável')], ['Próxima ação', val('origem', 'Próxima ação')]]);
  return top + (ST.v2 ? '' : pend) + (ST.v2 ? fx2Acomp() : resumoObs()) + '<div class="rs-grid"><div class="rs-stack">' + col('Triagem', 'Triagem', 'tri', tri) + col(ST.v2 ? ROT_CE : CE, CE, 'ce', ce) + '</div><div class="rs-stack">' + (ST.v2 ? col('Processo', 'Processo', 'processo', pr + fx2RodProc(mono, pau, t)) + (mono ? fx2DecisaoMinuta() : '') : col(mono ? 'Pauta' : 'Pauta', 'Pauta', 'jul', pau) + col('Processo', 'Processo', 'processo', pr)) + (ST.v2 ? '' : '</div><div class="rs-stack">' + col('Produção · ' + (mono ? 'monocrática' : 'acórdão'), 'Produção', 'pro', pro)) + '</div></div>';
}

/* Observações no Resumo: o texto formatado à vista; "Colar resumo" abre o campo ali mesmo (colar já padroniza) e grava só ele */
function resumoObs() {
  var v = val('origem', 'Observações'), ro = ST.ad.leitura, ed = !ro && ST.obsEd;
  var acoes = ro ? '' : ed ? '' : '<button type="button" data-fx="obs-ed" title="Escrever ou colar o resumo do processo; ao colar, o texto já sai padronizado">' + (S(v) ? 'Editar' : 'Colar resumo') + ' ›</button>';
  var corpo = ed ? '<textarea class="rs-obs-ta" data-fx-obs data-fx-postit rows="' + Math.min(14, Math.max(6, S(ST.obsTx).split('\n').length + 1)) + '" aria-label="Observações" placeholder="Cole aqui o resumo do processo (Próximo ato, Prazos e alertas, Partes e andamento, Post-its…)">' + E(ST.obsTx) + '</textarea>' +
      '<small class="fx-pi-h">Ao colar, “## Seção”, “- item”, “Rótulo: valor” e “• Nota/Atenção/Pendência: texto — Peça · id N” já ficam no padrão.</small>' +
      '<div class="rs-obs-ac"><button type="button" class="fx-pill is-on" data-fx="obs-salvar"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Gravando…' : 'Gravar observações') + '</button><button type="button" class="fx-pill" data-fx="obs-x">Cancelar</button></div>'
    : S(v) ? (temFormato(v) ? obsHtml(v) : '<p class="fx-obs-p" style="white-space:pre-wrap">' + E(v) + '</p>')
    : '<p class="rs-empty">Sem observações.' + (ro ? '' : ' Use “Colar resumo” para registrar o resumo do processo já formatado.') + '</p>';
  return '<section class="rs-col rs-c-obs rs-obs"><h4><span class="rs-ic">' + svg('edit') + '</span><span>Observações</span>' + acoes + '</h4>' + corpo + '</section>';
}

/* ───── ficha completa (leitura, impressão) ───── */
function docHTML() {
  var f = fo(), R = regras(), FL = fluxo(), dn = destino(), n = 0;
  var linha = function (c) { if (c.tipo === 'tabela') { var L = linhas(c.secao, c.chave); return L.length ? '<dt>' + E(c.rotulo) + '</dt><dd>' + L.map(function (l) { return E((c.colunas || []).map(function (k) { return S(l[k.chave]) ? k.rotulo + ': ' + S(l[k.chave]) : ''; }).filter(Boolean).join(' · ')); }).join('<br>') + '</dd>' : ''; } var v = valorCampo(c); if (c.tipo === 'simnao') v = sim(v) ? 'Sim' : v; if (c.tipo === 'data') v = brD(iso(v) || v); else v = mostra(v); return S(v) ? '<dt>' + E(c.rotulo) + '</dt><dd>' + E(v).replace(/\n/g, '<br>') + '</dd>' : ''; };
  var bloco = function (t, campos) { var h = campos.map(linha).join(''); return h ? '<div class="blk"><h3>' + E(t) + '</h3><dl>' + h + '</dl></div>' : ''; };
  var sec = function (t, corpo) { return corpo ? '<section><h2><span>' + ('0' + (++n)).slice(-2) + '</span>' + E(t) + '</h2>' + corpo + '</section>' : ''; };
  var partes = [S(f.polo_ativo || f.Polo_Ativo), S(f.polo_passivo || f.Polo_Passivo)].filter(Boolean).join(' × ');
  return '<article class="fx-paper"><header><span class="org">Gabinete CMT · Turma Regional de MS</span><h1>Ficha do processo</h1><div class="num">' + E(ST.cnj) + '</div>' +
    '<div class="ttl">' + E([S(f.classe_judicial || f.Classe), S(f.Assunto)].filter(Boolean).join(' · ')) + (partes ? '<br>' + E(partes) : '') + '</div><div class="selos">' + R.map(function (r) { return '<span class="t-' + r[2] + '">' + E(r[0]) + ' · ' + E(r[1]) + '</span>'; }).join('') + '</div></header>' +
    sec('Situação no gabinete', '<div class="blk"><h3>Fluxo · ' + (dn === 'monocratica' ? 'decisão monocrática' : 'sessão (acórdão)') + '</h3><dl>' + FL.map(function (s) { return '<dt>' + E(s.etapa) + '</dt><dd>' + (s.feito ? 'Feito' : s.atual ? 'Em curso' : 'Pendente') + (S([s.quem, s.quando].filter(Boolean).join(' · ')) ? ' · ' + E([s.quem, s.quando].filter(Boolean).join(' · ')) : '') + '</dd>'; }).join('') + '</dl></div>' +
      (pendencias().length ? '<div class="blk"><h3>Pendências</h3><dl>' + pendencias().map(function (p) { return '<dt>' + E(p[1]) + '</dt><dd class="is-warn">' + E(p[0]) + '</dd>'; }).join('') + '</dl></div>' : '')) +
    (F().abas || []).map(function (a) {
      if (a.destino && a.destino !== dn) return '';
      return sec(a.aba, a.grupos.filter(function (g) { return (!g.destino || g.destino === dn) && (!g.controle || vale(g.controle)) && grupoVisivel(g); }).map(function (g) { return bloco(g.grupo, g.campos); }).join(''));
    }).join('') +
    '<footer>Ficha gerada em ' + agora() + ' pelo Gabinete CMT, com os dados do acervo (procs-muta · fonte) e do registro do gabinete (operacional). Documento para uso interno do gabinete.</footer></article>';
}
function docView() {
  return '<section class="fx-dlg fx-docdlg" role="dialog" aria-modal="true" aria-label="Ficha completa de ' + E(ST.cnj) + '" tabindex="-1"><header class="fx-dochead"><button type="button" class="fx-pill" data-fx="doc-voltar">' + svg('back') + 'Voltar à ficha</button>' +
    '<span class="fx-tt"><span>Ficha completa</span><b>Gerada em ' + agora() + ' com todos os dados do processo</b></span><span class="fx-grow"></span>' +
    '<button type="button" class="fx-pill" data-fx="doc-copiar">' + svg('copy') + 'Copiar texto</button><button type="button" class="fx-pill" data-fx="doc-json">' + svg('json') + 'Exportar JSON</button>' +
    '<button type="button" class="fx-pill is-on" data-fx="doc-imprimir">' + svg('print') + 'Imprimir ou salvar PDF</button><button type="button" class="fx-sq fx-x" data-fx="fechar" aria-label="Fechar">' + svg('x') + '</button></header>' +
    '<div class="fx-docwrap">' + docHTML() + '</div></section>';
}
var PRINT_CSS = '@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box}body{margin:0;font:10pt/1.45 Figtree,"Segoe UI",system-ui,sans-serif;color:#123440;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
  '.fx-paper header{display:flex;flex-direction:column;gap:5pt;padding-bottom:10pt;border-bottom:1.5pt solid #0f4a5c;margin-bottom:12pt}.org{font-size:7.5pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#4b6670}' +
  'h1{margin:0;font-size:17pt;font-weight:800}.num{font:600 13pt "JetBrains Mono",Consolas,monospace}.ttl{font-size:10pt}.selos{display:flex;flex-wrap:wrap;gap:4pt}.selos span{padding:1.5pt 7pt;border-radius:99pt;font-size:8pt;font-weight:700;background:#eef3f5;color:#1b4050}' +
  '.selos .t-ok{background:#e4f2ea;color:#23704f}.selos .t-ouro{background:#f8eed5;color:#7a5a14}.selos .t-ruim{background:#fbe9e6;color:#a8322a}.selos .t-warn{background:#fbefe2;color:#8f4d0e}' +
  'section{margin:0 0 12pt}h2{margin:0 0 5pt;font-size:11.5pt;font-weight:800;display:flex;gap:7pt;align-items:baseline;break-after:avoid}h2 span{font:600 9pt "JetBrains Mono",Consolas,monospace;color:#7a5a14}' +
  'h3{margin:6pt 0 2pt;font-size:7.5pt;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#4b6670;break-after:avoid}.blk{break-inside:avoid}' +
  'dl{margin:0;display:grid;grid-template-columns:44mm minmax(0,1fr);column-gap:10pt}dt,dd{padding:3pt 0;border-bottom:.5pt solid #e3eaed}dt{color:#4b6670;font-weight:600}dd{margin:0;overflow-wrap:anywhere}dd.is-warn{color:#a8322a}' +
  'footer{margin-top:10pt;padding-top:7pt;border-top:.5pt solid #d5e0e5;font-size:8pt;color:#4b6670}';
function imprimir() {
  var fr = doc.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'; doc.body.appendChild(fr);
  var d = fr.contentDocument; d.open(); d.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha ' + E(ST.cnj) + '</title><style>' + PRINT_CSS + '</style></head><body>' + docHTML() + '</body></html>'); d.close();
  setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { avisar('Não foi possível abrir a impressão.', 'err'); } setTimeout(function () { fr.remove(); }, 1500); }, 250);
}

/* ───── inteiro teor (.txt do PJe ou .md da TecJustiça): painel lateral, leitura por padrao/inteiro-teor.js ───── */
var TX = function () { return window.CMTInteiroTeor || {}; };
/* chave sugerida → campo da ficha (seção.chave), pelo modelo; campos do acervo (PJe) e sem lugar no modelo não são gravados */
function alvoDe(chave) {
  var achou = null; (F().abas || []).forEach(function (a) { a.grupos.forEach(function (g) { g.campos.forEach(function (c) { if (!achou && c.chave === chave && editavel(c)) achou = c; }); }); });
  return achou;
}
function valorPara(c, v) { v = S(v); if (c.mapa && c.mapa[v]) return c.mapa[v]; if (c.tipo === 'lista') { var o = (c.opcoes || []).filter(function (x) { return N(x) === N(v); })[0]; if (o) return o; } if (c.tipo === 'simnao') return /^(2|sim|s|true)$/i.test(v) ? 'Sim' : /^(1|n[aã]o)$/i.test(v) ? '' : v; if (c.tipo === 'data') return iso(v) || v; return v; }
function linhaAntiga() { var o = op(), r = Object.assign({ Processo: ST.cnj }, fo()); ['origem', 'triagem', 'producao', 'pauta', 'controles'].forEach(function (s) { Object.assign(r, o[s] || {}); }); delete r.sessoes; return r; }
function itensTeor(P) {
  var L = TX().buildSuggestions(P, linhaAntiga(), null) || [], out = [], contra = [], proc = [], TB = { rec: [], contra: [], proc: [], ocorr: [], docs: { rec: [], contra: [], proc: [], ocorr: [] } };
  L.forEach(function (it) {
    if (it.kind === 'contra') { if (it.key === 'ids') contra.push(it.value); (TB.contra[it.idx || 0] = TB.contra[it.idx || 0] || {})[it.key] = it.key === 'data' ? (iso(it.value) || it.value) : it.value; TB.docs.contra.push(it.doc); return; }
    if (it.kind === 'rec') { (TB.rec[it.idx || 0] = TB.rec[it.idx || 0] || {})[it.key] = it.key === 'data' ? (iso(it.value) || it.value) : it.value; TB.docs.rec.push(it.doc); return; }
    if (it.kind === 'proc') { proc.push(it); var q = it.proc || {}; TB.proc.push({ id: S(q.id) || S(it.doc), data: iso(q.data) || S(q.data), validade: S(q.validade), advogados: S(q.advogados) }); TB.docs.proc.push(it.doc); return; }
    if (it.kind === 'ocorr') { TB.ocorr.push({ tipo: S(it.value), ids: S(it.ids || it.doc), data: '' }); TB.docs.ocorr.push(it.doc); return; }
    var c = alvoDe(it.key);
    if (!c) { it.alvo = null; it.motivo = (fonteVal({ fonte: [it.key] }) || /^(Assunto|classe_judicial|Partes|Polo )/.test(it.key)) ? 'dado do acervo (PJe), só leitura' : 'sem campo na ficha'; it.apply = false; out.push(it); return; }
    it.alvo = c.secao + '.' + c.chave; it.campo = c; it.value = valorPara(c, it.value); var atual = gravado(c.secao, c.chave);
    it.current = atual; it.status = !S(atual) ? 'novo' : N(atual) === N(it.value) ? 'igual' : 'conflito'; it.apply = it.status === 'novo'; out.push(it);
  });
  /* contrarrazões e procuração: o que cabe nos campos da ficha */
  var c1 = alvoDe('Contrarrazões - Situação');
  if (contra.length && c1) { var a1 = gravado(c1.secao, c1.chave); out.push({ sec: 'Recursos e contrarrazões', key: c1.chave, label: 'Contrarrazões', value: 'apresentadas', doc: contra.join(', '), kind: 'field', alvo: c1.secao + '.' + c1.chave, campo: c1, current: a1, status: !a1 ? 'novo' : N(a1) === 'apresentadas' ? 'igual' : 'conflito', apply: !a1 }); }
  var c2 = alvoDe('ID da Procuração');
  if (proc.length && c2) { var pr = proc[proc.length - 1], a2 = gravado(c2.secao, c2.chave), v2 = S(pr.proc && pr.proc.id) || S(pr.doc); out.push({ sec: 'Representação', key: c2.chave, label: 'ID da procuração', value: v2, doc: pr.doc, kind: 'field', alvo: c2.secao + '.' + c2.chave, campo: c2, current: a2, status: !a2 ? 'novo' : N(a2) === N(v2) ? 'igual' : 'conflito', apply: !a2, note: pr.proc ? [pr.proc.data ? 'de ' + brD(iso(pr.proc.data) || pr.proc.data) : '', pr.proc.advogados].filter(Boolean).join(' · ') : '' }); }
  /* tabelas: recursos e contrarrazões por posição; procurações por ID; outras peças por IDs (o que já está na ficha é mantido) */
  var tab = function (chave, sec, rotulo, novas, porChave, docs) {
    var c = alvoDe(chave); novas = novas.filter(function (x) { return x && Object.keys(x).some(function (k) { return S(x[k]); }); }); if (!c || !novas.length) return;
    var atual = linhasGravadas(c.secao, c.chave), res = atual.map(function (x) { return Object.assign({}, x); });
    novas.forEach(function (n, i) { var k = porChave ? res.map(function (x) { return S(x[porChave]); }).indexOf(S(n[porChave])) : i; if (k < 0 || k >= res.length) res.push(n); else Object.keys(n).forEach(function (f) { if (S(n[f])) res[k][f] = n[f]; }); });
    var igual = JSON.stringify(atual) === JSON.stringify(res);
    out.push({ sec: sec, key: chave, label: rotulo, value: res, doc: docs.filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', '), kind: 'tabela', alvo: c.secao + '.' + c.chave, campo: c, current: atual,
      status: !atual.length ? 'novo' : igual ? 'igual' : 'conflito', apply: !atual.length, note: res.length + (res.length === 1 ? ' linha' : ' linhas') + (atual.length ? ' (hoje: ' + atual.length + ')' : '') });
  };
  tab('Recursos', 'Recursos e contrarrazões', 'Recursos', TB.rec, null, TB.docs.rec);
  tab('Contrarrazões', 'Recursos e contrarrazões', 'Contrarrazões (peças)', TB.contra, null, TB.docs.contra);
  tab('Procurações', 'Representação', 'Procurações', TB.proc, 'id', TB.docs.proc);
  tab('Outras peças', 'Outras peças e ocorrências', 'Outras peças', TB.ocorr, 'ids', TB.docs.ocorr);
  return out;
}
function descartarTeor() { if (ST.teor && ST.teor.parsed && ST.teor.parsed.docs) ST.teor.parsed.docs.forEach(function (d) { d.text = ''; }); ST.teor = null; }
function fecharTeor() { descartarTeor(); render(); }
/* inteiro teor extraído do PJe (acervo/autos/<CNJ>.json.gz, gravado pela extração dos autos): baixa como .json pela ponte da Ex Officio (sessão de nome e senha) */
function cnjFmt(v) { var d = dg(v); return d.length === 20 ? d.slice(0, 7) + '-' + d.slice(7, 9) + '.' + d.slice(9, 13) + '.' + d.slice(13, 14) + '.' + d.slice(14, 16) + '.' + d.slice(16) : S(v); }
function docArray(v){if(Array.isArray(v))return v;try{var j=JSON.parse(v||'[]');return Array.isArray(j)?j:[];}catch(e){return [];}}
function cardDocumental(n,extras){
 var M=new Map(),a=ST.documental,semId=[],historico=linhas('triagem','Registro - Peças'),meta=linhas('origem','Classificação documental');
 function add(id,fields){id=S(id).trim();if(!/^\d+$/.test(id))return;var r=M.get(id)||{id:id};Object.keys(fields).forEach(function(k){if(fields[k]!==''&&fields[k]!=null)r[k]=fields[k];});M.set(id,r);}
 linhas('origem','Autos - Documentos').forEach(function(r){add(r.id,{tipo:r.documento,data:r.data,formato:r.formato});});
 linhas('origem','Outras peças').forEach(function(r){var ids=S(r.ids).split(/[,;\s]+/).filter(function(id){return /^\d+$/.test(id);});if(!ids.length){semId.push({peca:r.tipo,data:r.data,nota:r.texto});return;}ids.forEach(function(id){add(id,{tipo:r.tipo,data:r.data,nota:r.texto});});});
 historico.forEach(function(r){var id=S(r.id).trim();if(!/^\d+$/.test(id)){semId.push(r);return;}add(id,{tipo:r.peca,data:r.data});var d=M.get(id);(d.historico||(d.historico=[])).push(r);});
 linhas('origem','Classificação documental').forEach(function(r){add(r.id,{tipo:r.tipo,data:r.data,classes:r.classes,sintese:r.sintese,fato:r.fato,questoes:r.questoes,trecho:r.trecho,paginas:r.paginas,destinacao:r.destinacao,citar:r.citar,confirmada:r.confirmada});});
 if(a&&a.data){docArray(a.data.lista).forEach(function(r){add(r[0],{tipo:r[1],descricao:r[2],data:r[4]});});docArray(a.data.docs).forEach(function(r){add(r.id,{tipo:r.tipo,descricao:r.descricao,data:r.juntado_em,formato:r.formato,detalhe:r.detalhamento});});Object.keys(a.textos||{}).forEach(function(id){add(id,{inteiro:a.textos[id]});});}

 function addIds(ids,fields){S(ids).split(/[,;\s]+/).forEach(function(id){if(/^\d+$/.test(id))add(id,fields);});}
 fxSucPronMap().forEach(function(x){if(x.id)add(x.id,{tipo:x.nome,categoria:FX_DOC_CATS[0]});});
 linhas('origem','Recursos').forEach(function(x){addIds(x.ids,{categoria:FX_DOC_CATS[1],data:x.data});});
 linhas('origem','Contrarrazões').forEach(function(x){addIds(x.ids,{tipo:'Contrarrazões',data:x.data,categoria:FX_DOC_CATS[1]});});
 linhas('triagem','Procurações').forEach(function(x){add(x.id,{tipo:'Procuração',data:x.data,categoria:FX_DOC_CATS[3]});});
 addIds(val('triagem','ID da Procuração'),{tipo:'Procuração',categoria:FX_DOC_CATS[3]});
 addIds(val('triagem','ID do Parecer MPF'),{tipo:'Parecer MPF',data:val('triagem','MPF - Data'),categoria:FX_DOC_CATS[2]});
 meta.forEach(function(r,i){if(/^\d+$/.test(S(r.id).trim())){add(r.id,{titulo:r.titulo,detalhamento:r.detalhamento,categoria:r.categoria,instancia:r.instancia,cnj_referencia:r.cnj_referencia,pertinencia_atual:r.pertinencia_atual});M.get(S(r.id).trim()).metaI=i;}});
 var ac='<button type="button" class="fx-pill" data-fx="doc-autos-load"'+(a&&a.loading?' disabled':'')+'>'+(a&&a.loading?'Carregando…':a&&a.data?'Atualizar documentos':'Consultar inteiro teor')+'</button>';
 var h='<p class="fx-note">Documentos e classificações registrados na HERO e na ficha, reunidos pelo ID. O conteúdo integral permanece no acervo de autos.</p>';
 var resumo=val('triagem','Registro - Teor dos autos');if(S(resumo).trim())h+='<details open><summary><b>Síntese geral dos autos · registro histórico</b></summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+E(resumo)+'</p></details>';
 if(a&&a.erro)h+='<p class="fx-alert-p">'+E(a.erro)+'</p>';
 if(!M.size)h+='<p class="fx-dim">Ainda não há documentos registrados nesta visão. Consulte o inteiro teor gravado, quando disponível.</p>';
 var L=Array.from(M.values()),modo=ST.docModo||'categoria',ord=ST.docOrdem||'asc';if(modo==='cronologico')L.sort(function(a,b){var x=iso(a.data),y=iso(b.data);return !x&&!y?0:!x?1:!y?-1:(ord==='desc'?-1:1)*x.localeCompare(y);});else L.sort(function(a,b){return FX_DOC_CATS.indexOf(fxDocCat(a))-FX_DOC_CATS.indexOf(fxDocCat(b));});h+='<div class="fx-acts" style="margin:8px 0"><select aria-label="Visualização dos autos" data-fx-doc-view>'+fxOpt(['categoria','cronologico'],modo).replace('>categoria</option>','>Por categoria</option>').replace('>cronologico</option>','>Cronológico</option>')+'</select>'+(modo==='cronologico'?'<select aria-label="Ordem cronológica" data-fx-doc-order>'+fxOpt(['asc','desc'],ord).replace('>asc</option>','>Mais antigos primeiro</option>').replace('>desc</option>','>Mais recentes primeiro</option>')+'</select>':'')+(ST.edit&&!ST.ad.leitura?'<button type="button" class="fx-pill" data-fx="doc-meta-add">+ Peça</button>':'')+'</div><div class="fx-doc-native">'+L.map(function(r,idx){var p=function(k,v){return S(v).trim()?'<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>'+E(k)+':</b> '+E(v)+'</p>':'';};
 return (modo==='categoria'&&(idx===0||fxDocCat(L[idx-1])!==fxDocCat(r))?'<h4 style="margin:12px 0 4px">'+E(fxDocCat(r))+'</h4>':'')+'<details style="border-top:1px solid #dce4df;padding:9px 0"'+(ST.edit&&r.metaI!=null?' open':'')+'><summary style="cursor:pointer"><b>'+E(r.titulo||r.tipo||'Documento')+'</b> · ID '+E(r.id)+(r.data?' · '+E(r.data):'')+(r.classes?' · '+E(r.classes):'')+(r.inteiro?' · texto disponível':'')+'</summary><div style="padding:8px 12px">'+fxDocMeta(r,r.metaI==null?-1:r.metaI)+p('Categoria',fxDocCat(r))+p('Descrição',r.descricao)+p('Detalhamento',r.detalhamento)+p('Classificação',r.classes)+p('Síntese',r.sintese)+p('Fato / requisito comprovado',r.fato)+p('Questões vinculadas',r.questoes)+p('Trecho relevante',r.trecho)+p('Páginas',r.paginas)+p('Destinação',r.destinacao)+p('Mencionar ID',r.citar)+p('Confirmada',r.confirmada)+p('Nota na ficha',r.nota)+p('Detalhamento da HERO',r.detalhe)+p('Nota histórica do lote',r.notaLote)+p('Trecho histórico do lote',r.trechoLote)+(r.historico||[]).map(function(x){return '<div style="border-top:1px solid #dce4df;margin-top:8px">'+p('Peça histórica',x.peca)+p('Data histórica',x.data)+p('Referência PJe',x.pje)+p('Nota histórica do lote',x.nota)+p('Trecho histórico do lote',x.trecho)+'</div>';}).join('')+(r.inteiro?'<details><summary>Inteiro teor da peça</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:340px;overflow:auto;font:inherit">'+E(r.inteiro)+'</pre></details>':'')+'</div></details>';}).join('')+'</div>';
 meta.forEach(function(r,i){if(!/^\d+$/.test(S(r.id).trim()))h+='<details class="fx-subgrupo"'+(ST.edit?' open':'')+'><summary>'+E(r.titulo||r.tipo||'Nova peça sem ID')+'</summary>'+fxDocMeta(r,i)+'</details>';});
 if(semId.length)h+='<details open><summary><b>Peças históricas sem ID individual ('+semId.length+')</b></summary>'+semId.map(function(r){return '<div style="white-space:pre-wrap;overflow-wrap:anywhere;border-top:1px solid #dce4df;padding:8px">'+['data','id','peca','pje','nota','trecho'].map(function(k){return S(r[k])?'<p><b>'+E(k)+':</b> '+E(r[k])+'</p>':'';}).join('')+'</div>';}).join('')+'</details>';
 /* 12/12/2026 (pedido do gestor): o registro de movimentações e de expedientes da linha do tempo do PJe, gravado com o inteiro teor */
 if(a&&a.mov&&a.mov.length){var EXP=/EXPEDI|INTIMA|CITA[ÇC]|DECORRID|PUBLICAD|DISPONIBILIZAD|CI[ÊE]NCIA|PRAZO|CARTA|MANDADO|OF[ÍI]CIO|NOTIFICA/i,ex=a.mov.filter(function(l){return EXP.test(l);}),li=function(x){return '<li style="padding:2px 0;border-top:1px dotted #dce4df">'+E(x)+'</li>';};
   h+='<details style="margin-top:10px"><summary><b>Expedientes ('+ex.length+')</b> · intimações, citações, publicações e prazos</summary>'+(ex.length?'<ol style="margin:6px 0;padding-left:18px">'+ex.map(li).join('')+'</ol>':'<p class="fx-dim">Nenhum expediente na linha do tempo gravada.</p>')+'</details>'+
     '<details><summary><b>Movimentações ('+a.mov.length+')</b> · linha do tempo do PJe, mais recente primeiro</summary><ol style="margin:6px 0;padding-left:18px">'+a.mov.map(li).join('')+'</ol></details>';}
 return card('Teor dos autos · Documentos e peças',h+(extras||''),{n:n,nota:L.length+' documentos identificados',acoes:ac});
}
function carregarAutosFicha(){
 var c=cnjFmt(ST.cnj),alvo=ST.cnj,ad=ST.ad;if(dg(c).length!==20||!window.DecompressionStream)return avisar('Navegador ou número de processo incompatível.','warn');
 var st=ST.documental={loading:true};render();
 var abre=function(buf){var b=new Uint8Array(buf);return b.length>2&&b[0]===31&&b[1]===139?new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(abre):buf;};
 fetch('/api/acesso?gh=1&p='+encodeURIComponent('contents/acervo/autos/'+c+'.json.gz?ref=main'),{headers:{'X-Ponte-Accept':'application/vnd.github.raw+json'},cache:'no-store',credentials:'same-origin'}).then(function(r){if(!r.ok)throw Error(r.status===404?'Ainda não existe inteiro teor gravado para este processo.':r.status===401||r.status===403?'Sem autorização para consultar o inteiro teor.':'HTTP '+r.status);return r.arrayBuffer();}).then(abre).then(function(buf){if(ST.cnj!==alvo||ST.ad!==ad||ST.documental!==st)return;var j=JSON.parse(new TextDecoder('utf-8').decode(buf)),T=Object.create(null),cur='',arr=[];function fechar(){if(cur)T[cur]=arr.slice(1).join('\n').trim();}
 var mov=[],emMov=false;String(j.texto||'').split('\n').forEach(function(l){var m=/^===== ID (\d+) \|/.exec(l);if(m||/^===== MOVIMENTA/.test(l)){fechar();cur=m?m[1]:'';arr=[l];emMov=!m;}else if(cur)arr.push(l);else if(emMov&&S(l).trim()&&!/^=====/.test(l))mov.push(S(l).trim());});fechar();st.data=j;st.textos=T;st.mov=mov;st.loading=false;render();}).catch(function(e){if(ST.documental!==st)return;st.loading=false;st.erro=e.message;render();});
}
function baixarTeorJson() {
  var c = cnjFmt(ST.cnj); if (dg(c).length !== 20) return avisar('Número do processo inválido para baixar o inteiro teor.', 'err');
  if (!window.DecompressionStream) return avisar('Este navegador não abre o arquivo compactado; use o Chrome atualizado.', 'err');
  avisar('Baixando o inteiro teor de ' + c + '…');
  var abre = function (buf) { var b = new Uint8Array(buf); return b.length > 2 && b[0] === 0x1f && b[1] === 0x8b ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(abre) : buf; };
  fetch('/api/acesso?gh=1&p=' + encodeURIComponent('contents/acervo/autos/' + c + '.json.gz?ref=main'), { headers: { 'X-Ponte-Accept': 'application/vnd.github.raw+json' }, cache: 'no-store', credentials: 'same-origin' })
    .then(function (r) {
      if (r.status === 404) throw new Error('o inteiro teor deste processo ainda não foi extraído do PJe');
      if (r.status === 401) throw new Error('entre na Ex Officio (nome e senha) e tente de novo');
      if (r.status === 403) throw new Error('sem permissão para o acervo do gabinete');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(abre).then(function (buf) {
      var o = JSON.parse(new TextDecoder('utf-8').decode(buf)), a = document.createElement('a'), n = (String(o.texto || '').match(/===== ID /g) || []).length;
      a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })); a.download = c + '.json'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      avisar('Inteiro teor baixado: ' + c + '.json' + (n ? ' · ' + n + ' peças com texto' : '') + (o.extraido_em ? ' · extraído em ' + brD(String(o.extraido_em).slice(0, 10)) : ''), 'ok');
    }).catch(function (e) { avisar('Não foi possível baixar o inteiro teor: ' + ((e && e.message) || e), 'err'); });
}
function lerTxt(file) {
  var T = TX(); if (!T.parseTxt) return;
  if (!/\.(txt|md|markdown)$/i.test(file.name) && file.type && !/^text\/(plain|markdown|x-markdown)$/.test(file.type)) { ST.teor = { step: 0, err: 'Envie o .txt do inteiro teor exportado pelo PJe ou o .md da extensão TecJustiça.' }; render(); return; }
  if (file.size > 25 * 1024 * 1024) { ST.teor = { step: 0, err: 'Arquivo muito grande para leitura no navegador (limite de 25 MB).' }; render(); return; }
  var rd = new FileReader();
  rd.onload = function () { var txt = String(rd.result || ''); try {
    var P = T.parseTxt(txt); txt = '';
    if (!P.docs.length) { ST.teor = { step: 0, err: 'Nenhum documento identificado no arquivo (esperado “Documento: ID - Tipo” no .txt ou “# ID - Tipo” no .md).' }; render(); return; }
    T.preselect(P); try { P.kind = T.especie(P); T.preselectKind(P); } catch (e) { console.warn('[ficha] inteiro teor · espécie', e); }
    ST.teor = { step: 1, parsed: P, file: file.name, items: null }; render();
  } catch (e) { ST.teor = { step: 0, err: 'Não foi possível ler o arquivo: ' + ((e && e.message) || e) }; render(); } };
  rd.onerror = function () { ST.teor = { step: 0, err: 'Falha na leitura do arquivo.' }; render(); };
  rd.readAsText(file, 'utf-8');
}
function teorPanel() {
  var D = ST.teor, P = D.parsed, T = TX(), steps = ['Arquivo', 'Documentos', 'Conferência'], body = '', foot = '';
  var head = '<header class="fx-teor-h"><div><span>Importar inteiro teor · ' + (P && P.formato === 'md' ? '.md da TecJustiça' : '.txt do PJe ou .md da TecJustiça') + '</span><h3>' + (P ? E(D.file) + ' · ' + P.docs.length + ' documentos' : 'Escolha o arquivo') + '</h3></div><button type="button" class="fx-sq" data-fx="teor-fechar" aria-label="Fechar importação" title="Fechar importação">' + svg('x') + '</button></header>' +
    '<ol class="fx-steps">' + steps.map(function (st, k) { return '<li class="' + (k < D.step ? 'is-done' : k === D.step ? 'is-cur' : '') + '">' + (k < D.step ? svg('ok') : '') + (k + 1) + ' · ' + st + '</li>'; }).join('') + '</ol>';
  if (D.step === 0) {
    body = '<label class="fx-drop"><input type="file" accept=".txt,.md,text/plain,text/markdown" data-fx-file>' + svg('txt') + '<b>Arraste o .txt do PJe ou o .md da TecJustiça para a ficha</b><span>ou clique para escolher o arquivo</span></label>' + (D.err ? '<p class="fx-alert-p">' + E(D.err) + '</p>' : '') +
      '<p class="fx-help">Cada peça (“Documento: ID - tipo” no .txt, “# ID - tipo” no .md) vira uma linha, com o destino sugerido pelo tipo. No .md, as linhas “- Juntado em/Juntado por/Assinado por/Situação” de cada peça e “- Classe/Assunto/Polo ativo/Polo passivo” do processo são aproveitadas quando vierem. Depois, os campos sugeridos são conferidos com os valores da ficha; só o que for marcado é gravado.</p>' +
      '<p class="fx-help">O arquivo é lido só no navegador e não é guardado; ficam os campos confirmados, e o commit registra os IDs dos documentos.</p>';
    foot = '<button type="button" class="fx-b" data-fx="teor-fechar">Cancelar</button>';
  } else if (D.step === 1) {
    var outro = P.main && dg(ST.cnj) !== P.main, TG = T.TARGETS || [['', 'Não usar']];
    body = (outro ? '<p class="fx-alert-p">' + svg('warn') + '<span>O arquivo é do processo <b>' + E(P.processo) + '</b>, diferente desta ficha (' + E(ST.cnj) + '). Confira antes de continuar.</span></p>' : '') +
      (P.kind && T.KIND_TXT ? '<p class="fx-info-p">' + E(T.KIND_TXT[P.kind] || '') + ': pré-seleção própria da espécie.</p>' : '') +
      (P.formato === 'md' && (P.semData || P.semTexto) ? '<p class="fx-info-p">.md da TecJustiça: ' + [P.semData ? (P.semData === P.docs.length ? 'sem data de juntada nas peças (a ordem segue o ID)' : P.semData + ' peça(s) sem data de juntada') : '', P.semTexto ? P.semTexto + ' página(s) digitalizada(s) sem texto — confira no PJe' : ''].filter(Boolean).join('; ') + '.</p>' : '') +
      '<p class="fx-help">O destino já vem sugerido pelo tipo e pode ser trocado. “Não usar” deixa o documento de fora.</p>' +
      P.docs.map(function (d, k) { return '<div class="fx-doc ' + (d.target ? 'is-on' : '') + ' ' + (d.outro ? 'is-ext' : '') + '"><div class="fx-doc-h"><span class="fx-mono">' + E(d.id) + '</span><b>' + E(d.tipo) + '</b><span class="fx-grow"></span><small>' + E(brD(d.date) || '—') + '</small></div>' +
        (d.descricao || d.por || d.outro ? '<small class="fx-doc-s">' + E([d.descricao, d.por, d.outro ? 'outro processo · ' + d.outro : '', d.empty ? 'sem texto' : ''].filter(Boolean).join(' · ')) + '</small>' : '') +
        '<label class="fx-dest"><span>Destino</span><select data-fx-dest="' + k + '">' + TG.map(function (t) { return '<option value="' + E(t[0]) + '"' + (S(d.target) === t[0] ? ' selected' : '') + '>' + E(t[1]) + '</option>'; }).join('') + '</select></label></div>'; }).join('');
    var n = P.docs.filter(function (d) { return d.target; }).length;
    foot = '<span class="fx-note">' + n + ' documento(s) selecionado(s)</span><button type="button" class="fx-b" data-fx="teor-fechar">Cancelar</button><button type="button" class="fx-b pri" data-fx="teor-extrair"' + (n ? '' : ' disabled') + '>Extrair e conferir →</button>';
  } else {
    var I = D.items || [], cnt = function (k) { return I.filter(function (i) { return i.alvo && i.status === k; }).length; }, marc = I.filter(function (i) { return i.apply && i.alvo && i.status !== 'igual'; }).length, G = {}, ordem = [];
    I.forEach(function (it, k) { if (!G[it.sec]) { G[it.sec] = []; ordem.push(it.sec); } G[it.sec].push([it, k]); });
    var sem = I.filter(function (i) { return !i.alvo; }).length;
    body = '<div class="fx-sum"><span class="fx-chip t-ok">' + cnt('novo') + ' novos</span><span class="fx-chip t-neutro">' + cnt('igual') + ' iguais</span><span class="fx-chip t-warn">' + cnt('conflito') + ' conflito' + (cnt('conflito') === 1 ? '' : 's') + '</span>' + (sem ? '<span class="fx-chip o-registro">' + sem + ' sem campo na ficha</span>' : '') + '</div>' +
      (I.length ? ordem.map(function (sec) { return '<section class="fx-csec"><h5>' + E(sec) + '</h5>' + G[sec].map(function (x) {
        var it = x[0], k = x[1], c = it.campo, opts = c && c.tipo === 'lista' ? (c.opcoes || []) : it.kind === 'select' && !c ? (it.options || []) : null, val;
        if (it.kind === 'tabela') val = '<span class="fx-v">' + it.value.map(function (l) { return E((c.colunas || []).map(function (k) { return S(l[k.chave]) ? k.rotulo + ': ' + S(l[k.chave]).slice(0, 120) : ''; }).filter(Boolean).join(' · ')); }).join('<br>') + '</span>';
        else if (!it.alvo) val = '<span class="fx-v">' + E(it.value) + '</span>';
        else if (opts) val = '<select data-fx-val="' + k + '">' + (opts.indexOf(it.value) < 0 ? ['', it.value].concat(opts) : [''].concat(opts)).filter(function (o, i, a) { return a.indexOf(o) === i; }).map(function (o) { return '<option' + (o === it.value ? ' selected' : '') + '>' + E(o) + '</option>'; }).join('') + '</select>';
        else if (c && c.tipo === 'simnao') val = '<select data-fx-val="' + k + '"><option value=""' + (it.value ? '' : ' selected') + '>—</option><option' + (it.value === 'Sim' ? ' selected' : '') + '>Sim</option></select>';
        else if (c && c.tipo === 'data') val = '<input type="date" data-fx-val="' + k + '" value="' + E(iso(it.value)) + '">';
        else if (it.kind === 'area' || (c && c.tipo === 'texto-longo') || S(it.value).length > 70) val = '<textarea rows="' + Math.min(5, Math.max(2, S(it.value).split('\n').length)) + '" data-fx-val="' + k + '">' + E(it.value) + '</textarea>';
        else val = '<input data-fx-val="' + k + '" value="' + E(it.value) + '">';
        var st = !it.alvo ? '<span class="fx-chip o-registro">' + E(it.motivo) + '</span>' : '<span class="fx-chip t-' + (it.status === 'novo' ? 'ok' : it.status === 'conflito' ? 'warn' : 'neutro') + '">' + E(it.status) + '</span>';
        return '<div class="fx-cf is-' + (it.alvo ? it.status : 'igual') + '"><label class="fx-cb"><input type="checkbox" data-fx-apply="' + k + '"' + (it.apply && it.alvo ? ' checked' : '') + (!it.alvo || it.status === 'igual' ? ' disabled' : '') + ' aria-label="Aplicar ' + E(it.label) + '"></label>' +
          '<div class="fx-cf-b"><div class="fx-cf-h"><b>' + E(it.label) + '</b>' + st + '<small class="fx-mono">ID ' + E(it.doc) + '</small></div>' + val +
          (it.alvo && it.status === 'conflito' && it.kind !== 'tabela' ? '<small class="fx-cur">Atual na ficha: ' + E(it.current) + '</small>' : '') + (it.note ? '<small class="fx-cur">' + E(it.note) + '</small>' : '') + '</div></div>';
      }).join('') + '</section>'; }).join('') : '<p class="fx-info-p">Nenhuma informação aproveitável foi identificada nos documentos selecionados.</p>') +
      (cnt('conflito') ? '<p class="fx-warn-p">Valores em conflito só substituem o que está na ficha se a caixa for marcada.</p>' : '');
    foot = '<button type="button" class="fx-b" data-fx="teor-voltar"' + (ST.busy ? ' disabled' : '') + '>← Documentos</button><button type="button" class="fx-b pri" data-fx="teor-gravar"' + (marc && !ST.busy ? '' : ' disabled') + '>' + (ST.busy ? 'Gravando…' : 'Gravar ' + marc + ' campo' + (marc === 1 ? '' : 's') + ' na ficha') + '</button>';
  }
  return '<aside class="fx-teor" aria-label="Importar inteiro teor">' + head + '<div class="fx-teor-b">' + body + '</div><footer class="fx-teor-f">' + foot + '</footer></aside>';
}
function gravarTeor() {
  var D = ST.teor; if (!D || !D.items) return;
  var C = {}, ids = [];
  D.items.forEach(function (i) { if (i.apply && i.alvo && i.status !== 'igual' && (i.kind === 'tabela' || S(i.value) !== S(i.current))) { C[i.alvo] = i.value; S(i.doc).split(/[,;\s]+/).forEach(function (x) { if (/^\d{5,}$/.test(x) && ids.indexOf(x) < 0) ids.push(x); }); } });
  if (!Object.keys(C).length) return;
  gravar(C, Object.keys(C).length + ' campo(s) gravado(s) a partir do inteiro teor' + (ids.length ? ' (IDs ' + ids.join(', ') + ')' : '') + '. O arquivo não foi guardado.').then(function (ok) { if (!ok) return; descartarTeor(); ST.tab = 'Triagem'; render(); });
}

/* ───── gravação ───── */
function gravar(campos, msgOk) {
  if (ST.busy || (ST.ad.leitura && !(ST.ad.teor && ST.teor))) return Promise.resolve(false);
  ST.busy = true; render();
  return Promise.resolve().then(function () { return ST.ad.gravar(ST.cnj, campos); }).then(function (j) {
    j = j || {}; if (j.operacional) ST.d.operacional = j.operacional;
    Object.keys(campos).forEach(function (k) { delete ST.draft[k]; });
    var rec = (j.recusados || []); avisar(rec.length ? 'Gravado, exceto (sem permissão): ' + rec.join(', ') : msgOk || 'Ficha gravada.', rec.length ? 'warn' : 'ok');
    try { doc.dispatchEvent(new CustomEvent('cmt:ficha-gravada', { detail: { cnj: ST.cnj, campos: campos } })); } catch (e) {}
  }).catch(function (e) { avisar('Não gravou: ' + ((e && e.message) || e), 'err'); throw e; })
    .then(function () { ST.busy = false; if (!Object.keys(ST.draft).length) ST.edit = false; render(); return true; }, function () { ST.busy = false; render(); return false; });
}
function onClick(ev) {
  if (ev.target === host) return; /* clique fora não fecha (evita perder a edição) */
  var t = ev.target.closest('[data-fx],[data-fx-tab],[data-fx-vz],[data-fx-inc],[data-fx-ir],[data-fx-tba],[data-fx-tbx],[data-fx-confdest]'); if (!t) return;
  if (t.hasAttribute('data-fx-confdest')) { var dv = t.getAttribute('data-fx-confdest'); if (ST.edit) { ST.draft['producao.Destino'] = dv; render(); } else gravar({ 'producao.Destino': dv }, dv === 'Monocrática' ? 'Destino confirmado: decisão monocrática.' : dv === 'Sessão' ? 'Destino confirmado: sessão.' : 'Destino desfeito: volta a definir na triagem.').catch(function () {}); return; }
  if (t.hasAttribute('data-fx-vz')) { var gz = t.getAttribute('data-fx-vz'); if (gz === '*') ST.vzTodos = !ST.vzTodos; else ST.vz[gz] = !ST.vz[gz]; render(); return; }
  if (t.hasAttribute('data-fx-tab')) { ST.tab = tabNorm(t.getAttribute('data-fx-tab')); render(); var m = host.querySelector('.fx-main'); if (m) m.scrollTop = 0; return; }
  if (t.hasAttribute('data-fx-inc')) { var g = t.getAttribute('data-fx-inc'), x = CE_INC[g][1]; ST.mostra[g] = true; ST.edit = true; if (x) ST.draft[x[0]] = x[1]; render(); return; }
  if (t.hasAttribute('data-fx-ir')) { var c = t.getAttribute('data-fx-ir'); fechar(); if (!host.classList.contains('on') && ST.ad.irPara) ST.ad.irPara(c); return; }
  var a = t.getAttribute('data-fx');
  if(fxAcompAction(a,t))return;
  if (a === 'fechar') return fechar();
  if (a === 'ant') return passo(-1);
  if (a === 'prox') return passo(1);
  if (a === 'copiar-num') { if (navigator.clipboard) navigator.clipboard.writeText(ST.cnj).then(function () { avisar('Número copiado.', 'ok'); }, function () {}); return; }
  if (a === 'editar' && ST.ad.leitura) return;
  if (a === 'editar') { if (ST.edit && Object.keys(ST.draft).length && !window.confirm('Descartar as alterações não salvas?')) return; ST.edit = !ST.edit; ST.draft = {}; if (ST.edit && ST.tab === 'resumo') ST.tab = 'Triagem'; render(); return; }
  if (a === 'descartar') { ST.draft = {}; ST.edit = false; ST.mostra = {}; render(); return; }
  if (a === 'salvar') { var valid=fxAcompValid();if(valid){avisar(valid,'warn');return;}var K = Object.keys(ST.draft); if (!K.length) { ST.edit = false; render(); return; } var C = {}; K.forEach(function (k) { C[k] = ST.draft[k]; }); gravar(C, K.length + ' campo(s) da ficha gravado(s).').catch(function () {}); return; }
  if (t.hasAttribute('data-fx-tba') || t.hasAttribute('data-fx-tbx')) {
    var id = t.getAttribute('data-fx-tba') || t.getAttribute('data-fx-tbx'), i = id.indexOf('.'), L = linhas(id.slice(0, i), id.slice(i + 1)).map(function (x) { return Object.assign({}, x); });
    if (t.hasAttribute('data-fx-tba')) L.push(t.hasAttribute('data-fx-suc-pron')?{pronunciamento:t.getAttribute('data-fx-suc-pron'),id_decisao:t.getAttribute('data-fx-suc-id')}:{}); else L.splice(+t.getAttribute('data-fx-i'), 1);
    ST.draft[id] = L; render(); return;
  }
  if (a === 'obs-ed') { if (ST.ad.leitura) return; ST.obsEd = true; ST.obsTx = val('origem', 'Observações'); render(); var ta = host.querySelector('[data-fx-obs]'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } return; }
  if (a === 'obs-x') { ST.obsEd = false; ST.obsTx = ''; render(); return; }
  if (a === 'obs-salvar') { var ot = host.querySelector('[data-fx-obs]'), ov = ot ? ot.value.replace(/\s+$/, '') : ST.obsTx; ST.obsTx = ov;
    if (S(ov) === S(val('origem', 'Observações'))) { ST.obsEd = false; render(); return; }
    gravar({ 'origem.Observações': ov }, 'Observações gravadas.').then(function (ok) { if (ok) { ST.obsEd = false; ST.obsTx = ''; render(); } }).catch(function () {}); return; }
  if (a === 'teor') { if (ST.teor) fecharTeor(); else { ST.teor = { step: 0 }; render(); } return; }
  if (a === 'teor-fechar') return fecharTeor();
  if (a === 'doc-autos-load') return carregarAutosFicha();
  if (a === 'doc-meta-add') return fxDocMetaAdd(t);
  if (a === 'teor-json') return baixarTeorJson();
  if (a === 'teor-voltar') { ST.teor.step = 1; render(); return; }
  if (a === 'teor-extrair') { try { ST.teor.items = itensTeor(ST.teor.parsed); ST.teor.step = 2; } catch (e) { console.error('[ficha] inteiro teor · sugestões', e); avisar('Não foi possível extrair os campos: ' + ((e && e.message) || e), 'err'); } render(); return; }
  if (a === 'teor-gravar') return gravarTeor();
  if (a === 'doc') { ST.view = 'doc'; render(); return; }
  if (a === 'doc-voltar') { ST.view = 'ficha'; render(); return; }
  if (a === 'doc-imprimir') return imprimir();
  if (a === 'doc-copiar') { var tx = (host.querySelector('.fx-paper') || {}).innerText || ''; if (navigator.clipboard) navigator.clipboard.writeText(tx).then(function () { avisar('Texto da ficha copiado.', 'ok'); }, function () {}); return; }
  if (a === 'doc-json') { var b = new Blob([JSON.stringify({ processo: ST.cnj, operacional: op(), fonte: fo() }, null, 2)], { type: 'application/json;charset=utf-8' }), u = URL.createObjectURL(b), l = doc.createElement('a'); l.href = u; l.download = 'Ficha_' + dg(ST.cnj) + '.json'; doc.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 3000); return; }
}
function onChange(ev) {
  var t = ev.target;
  if(t.hasAttribute('data-fx-doc-view')){ST.docModo=t.value;render();return;}
  if(t.hasAttribute('data-fx-doc-order')){ST.docOrdem=t.value;render();return;}
  if(fxAcompChange(t))return;if(fxAcompInput(t))return;
  if (t.hasAttribute('data-fx-destino')) { if (t.value === destSel()) return; var dp = t.value.split('|'), dm = { 'producao.Destino': dp[0] || '', 'producao.Destino - Situação': dp[1] || '' }; if (ST.edit) { Object.assign(ST.draft, dm); render(); } else gravar(dm, dp[0] === 'Monocrática' ? 'Destino: decisão monocrática' + (dp[1] ? ' · ' + dp[1].toLowerCase() : '') + '.' : dp[0] === 'Sessão' ? 'Destino: colegiado' + (dp[1] ? ' · ' + dp[1].toLowerCase() : '') + '.' : dp[0] ? 'Destino: outro destino.' : 'Destino a definir na triagem.').catch(function () {}); return; }
  if (t.hasAttribute('data-fx-file')) { var f = t.files && t.files[0]; if (f) lerTxt(f); t.value = ''; return; }
  if (t.hasAttribute('data-fx-dest')) { ST.teor.parsed.docs[+t.getAttribute('data-fx-dest')].target = t.value; render(); return; }
  if (t.hasAttribute('data-fx-apply')) { ST.teor.items[+t.getAttribute('data-fx-apply')].apply = t.checked; render(); return; }
  if (t.hasAttribute('data-fx-val')) { onInput(ev); return; }
  if (t.hasAttribute('data-fx-k')) { onInput(ev); if (t.type === 'checkbox' || t.tagName === 'SELECT') render(); }
}
function onPastePostit(ev) {
  var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-fx-postit')) return;
  var txt = ev.clipboardData && ev.clipboardData.getData('text/plain'), n = txt && obsNormaliza(txt); if (!n) return;
  ev.preventDefault(); var a = t.selectionStart, b = t.selectionEnd, antes = t.value.slice(0, a), ins = (antes && !/\n$/.test(antes) ? '\n' : '') + n;
  t.setRangeText(ins, a, b, 'end'); t.rows = Math.min(12, Math.max(2, t.value.split('\n').length)); t.dispatchEvent(new Event('input', { bubbles: true }));
}
function onInput(ev) {
  var t = ev.target; if (!t.hasAttribute) return;
  if(fxAcompInput(t))return;
  if (t.hasAttribute('data-fx-obs')) { ST.obsTx = t.value; return; }
  if (t.hasAttribute('data-fx-val')) { var it = ST.teor && ST.teor.items && ST.teor.items[+t.getAttribute('data-fx-val')]; if (it) { it.value = t.value; it.status = !S(it.current) ? 'novo' : N(it.current) === N(it.value) ? 'igual' : 'conflito'; } return; }
  if (t.hasAttribute('data-fx-tb')) { var tid = t.getAttribute('data-fx-tb'), ti = tid.indexOf('.'), TL = linhas(tid.slice(0, ti), tid.slice(ti + 1)).map(function (x) { return Object.assign({}, x); }), li = +t.getAttribute('data-fx-i');
    TL[li] = TL[li] || {}; TL[li][t.getAttribute('data-fx-c')] = t.value; ST.draft[tid] = TL; var fb = t.closest('.fx-f'); if (fb) fb.classList.add('is-dirty');
    var sb = host.querySelector('[data-fx="salvar"]'); if (sb && !ST.busy) sb.textContent = 'Salvar alterações (' + Object.keys(ST.draft).length + ')'; return; }
  if (!t.hasAttribute('data-fx-k')) return;
  var k = t.getAttribute('data-fx-k'), i = k.indexOf('.'), v = t.type === 'checkbox' ? (t.checked ? 'Sim' : '') : t.value, orig = gravado(k.slice(0, i), k.slice(i + 1));
  if (S(v) === S(orig) || (t.type === 'date' && iso(orig) === v)) delete ST.draft[k]; else ST.draft[k] = v;
  var fx = t.closest('.fx-f'); if (fx) fx.classList.toggle('is-dirty', Object.prototype.hasOwnProperty.call(ST.draft, k));
  var b = host.querySelector('[data-fx="salvar"]'); if (b && !ST.busy) { var n = Object.keys(ST.draft).length; b.textContent = 'Salvar alterações' + (n ? ' (' + n + ')' : ''); }
}

/* regras de gravação dos Controles especiais, iguais às do servidor (api/_ficha.js · aplica e regras): para quem grava direto na base (Ab Initio) */
function aplicar(r, campos, usuario) {
  var out = [], hj = hoje();
  ['origem', 'triagem', 'producao', 'pauta', 'controles'].forEach(function (s) { if (!r[s] || typeof r[s] !== 'object') r[s] = s === 'pauta' ? { sessoes: [] } : {}; });
  Object.keys(campos).forEach(function (k) { var i = k.indexOf('.'), s = k.slice(0, i), c = k.slice(i + 1), raw = campos[k], v = Array.isArray(raw) ? raw : S(raw); if (!r[s]) return;
    var antes = r[s][c], mudou = Array.isArray(v) || (antes && typeof antes === 'object') ? JSON.stringify(antes || []) !== JSON.stringify(v || []) : S(antes) !== v; if (mudou) { r[s][c] = v; out.push(k); } });
  if (!out.length) return out;
  var t = r.triagem, p = r.producao, c = r.controles, has = function (k) { return out.indexOf(k) >= 0; };
  if (has('producao.Destino') && p.Destino === 'Monocrática' && !c['Monocrática - Registrada em']) { c['Monocrática - Registrada em'] = hj; out.push('controles.Monocrática - Registrada em'); }
  /* destino confirmado (Sessão ou Monocrática): data e autor da confirmação; vazio volta a "a definir na triagem" */
  if (has('producao.Destino')) { var cf = p.Destino === 'Sessão' || p.Destino === 'Monocrática'; t['Destino - Confirmado em'] = cf ? hj : ''; t['Destino - Confirmado por'] = cf ? (usuario || '') : ''; out.push('triagem.Destino - Confirmado em', 'triagem.Destino - Confirmado por'); }
  if (has('triagem.Urgência') && t['Urgência']) { if (!t['Urgência - Data']) { t['Urgência - Data'] = hj; out.push('triagem.Urgência - Data'); } if (!t['Urgência - Apreciação']) { t['Urgência - Apreciação'] = 'Pendente · não apreciada'; out.push('triagem.Urgência - Apreciação'); } }
  var G = {}; out.forEach(function (k) { var m = /^controles\.(Monocrática|Meta|Sobrestamento|Sensível) - /.exec(k); if (m) G[m[1]] = 1; }); if (has('producao.Destino')) G['Monocrática'] = 1;
  if (usuario) Object.keys(G).forEach(function (g) { c[g + ' - Atualizado por'] = usuario; c[g + ' - Atualizado em'] = hj; });
  r.origem.atualizado_em = new Date().toISOString();
  return out;
}

window.CMTFicha = { versao: 1, abrir: abrir, fechar: function () { fechar(true); }, aberta: function () { return !!(host && host.classList.contains('on')); }, controlesDe: controlesDe, aplicar: aplicar, numerosMeta: numerosMeta };
})();

