/* CMT · Calendário forense do gabinete: feriados, recesso e datas sem expediente, e a contagem de prazos processuais.
   Regras do calendário do Controle de Pauta (app Gabinete CMT): feriados nacionais e da Justiça Federal (Lei 5.010/66, art. 62),
   de MS, Carnaval, Semana Santa e Corpus Christi; recesso de 20/12 a 20/01 na contagem de prazos (CPC, art. 220);
   datas do calendário do gabinete marcadas “não conta para prazo”; suspensões informadas no processo; indisponibilidades do PJe
   no TRF3 (window.CMTIndispTRF3, de padrao/indisponibilidades-trf3.js): certidão de suspensão tira o dia da contagem e a queda
   no primeiro ou no último dia prorroga o prazo (Lei 11.419/2006, art. 10, § 2º; CPC, art. 224, § 1º; Res. CNJ 185/2013, art. 11).
   O expediente do gabinete fica em acervo/sessoes/calendario.json (expediente: diasSemana, semExpediente, nomes, tipos, semPrazo, recesso).
   Um só módulo para o Caput e a Ex Officio (scripts/ficha/embutir.py). */
(function () {
'use strict';
if (window.CMTForense && window.CMTForense.versao >= 2) return;
var p2 = function (n) { return ('0' + n).slice(-2); };
var iso = function (y, m, d) { return y + '-' + p2(m) + '-' + p2(d); };
var addD = function (s, n) { var d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
var dow = function (s) { return new Date(s + 'T12:00:00Z').getUTCDay(); };
var isoDe = function (v) { var s = String(v == null ? '' : v).trim(), m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return s.slice(0, 10); m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); return m ? m[3] + '-' + p2(m[2]) + '-' + p2(m[1]) : ''; };
function pascoa(y) {
  var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, mo, da);
}
var TIPOS = ['Feriado nacional', 'Feriado da Justiça Federal', 'Recesso forense', 'Feriado estadual', 'Feriado municipal', 'Ponto facultativo', 'Suspensão de expediente', 'Outro'];
/* tipos que, por padrão, não contam para prazo processual */
var SEM_PRAZO = { 'Feriado nacional': 1, 'Feriado da Justiça Federal': 1, 'Recesso forense': 1, 'Feriado estadual': 1, 'Feriado municipal': 1, 'Suspensão de expediente': 1 };
/* sugestão de datas sem expediente do ano (Justiça Federal em MS): a mesma do Controle de Pauta; “on” = marcada por padrão */
function sugestoes(y) {
  var e = pascoa(y), L = [], add = function (d, label, type, on) { L.push({ date: d, label: label, type: type, on: on !== false, semPrazo: !!SEM_PRAZO[type] }); };
  add(iso(y, 1, 1), 'Confraternização Universal', 'Feriado nacional');
  for (var d = iso(y, 1, 2); d <= iso(y, 1, 6); d = addD(d, 1)) add(d, 'Recesso forense (20/12 a 06/01)', 'Recesso forense');
  add(addD(e, -48), 'Carnaval (segunda-feira)', 'Feriado da Justiça Federal'); add(addD(e, -47), 'Carnaval (terça-feira)', 'Feriado da Justiça Federal'); add(addD(e, -46), 'Quarta-feira de Cinzas (até 14h)', 'Ponto facultativo', false);
  add(addD(e, -4), 'Semana Santa (quarta-feira)', 'Feriado da Justiça Federal'); add(addD(e, -3), 'Semana Santa (quinta-feira)', 'Feriado da Justiça Federal'); add(addD(e, -2), 'Sexta-feira da Paixão', 'Feriado nacional');
  add(iso(y, 4, 21), 'Tiradentes', 'Feriado nacional'); add(iso(y, 5, 1), 'Dia do Trabalho', 'Feriado nacional'); add(addD(e, 60), 'Corpus Christi', 'Ponto facultativo', false);
  add(iso(y, 8, 11), 'Dia da Justiça / criação dos cursos jurídicos', 'Feriado da Justiça Federal'); add(iso(y, 9, 7), 'Independência do Brasil', 'Feriado nacional');
  add(iso(y, 10, 11), 'Criação do Estado de Mato Grosso do Sul', 'Feriado estadual'); add(iso(y, 10, 12), 'Nossa Senhora Aparecida', 'Feriado nacional'); add(iso(y, 10, 28), 'Dia do Servidor Público', 'Ponto facultativo', false);
  add(iso(y, 11, 1), 'Dia de Todos os Santos', 'Feriado da Justiça Federal'); add(iso(y, 11, 2), 'Finados', 'Feriado nacional'); add(iso(y, 11, 15), 'Proclamação da República', 'Feriado nacional');
  add(iso(y, 11, 20), 'Dia Nacional de Zumbi e da Consciência Negra', 'Feriado nacional'); add(iso(y, 12, 8), 'Dia da Justiça', 'Feriado da Justiça Federal');
  for (var d2 = iso(y, 12, 20); d2 <= iso(y, 12, 31); d2 = addD(d2, 1)) add(d2, d2 === iso(y, 12, 25) ? 'Natal (recesso forense)' : 'Recesso forense (20/12 a 06/01)', d2 === iso(y, 12, 25) ? 'Feriado nacional' : 'Recesso forense');
  return L.sort(function (a, b) { return a.date.localeCompare(b.date); });
}
/* feriados que não contam para prazo, mesmo fora do calendário do gabinete (tempHolidays do Controle de Pauta) */
var CACHE = {};
function feriadosPrazo(y) {
  if (CACHE[y]) return CACHE[y];
  var H = {};
  [[1, 1, 'Confraternização Universal'], [4, 21, 'Tiradentes'], [5, 1, 'Dia do Trabalho'], [8, 11, 'Fundação dos cursos jurídicos (Lei 5.010/66)'], [9, 7, 'Independência'],
   [10, 11, 'Criação do Estado de Mato Grosso do Sul (sem expediente na JFMS)'], [10, 12, 'Nossa Senhora Aparecida'], [11, 1, 'Todos os Santos (Lei 5.010/66)'], [11, 2, 'Finados'],
   [11, 15, 'Proclamação da República'], [11, 20, 'Consciência Negra'], [12, 8, 'Dia da Justiça (Lei 5.010/66)'], [12, 25, 'Natal']].forEach(function (x) { H[iso(y, x[0], x[1])] = x[2]; });
  var e = pascoa(y); [[-48, 'Carnaval'], [-47, 'Carnaval'], [-4, 'Semana Santa (Lei 5.010/66)'], [-3, 'Semana Santa (Lei 5.010/66)'], [-2, 'Sexta-feira Santa'], [60, 'Corpus Christi']].forEach(function (x) { H[addD(e, x[0])] = x[1]; });
  return (CACHE[y] = H);
}
/* expediente do gabinete normalizado */
function exp(E) {
  E = E || {}; var sp = {}; (E.semPrazo || []).forEach(function (d) { sp[d] = 1; });
  return { semExpediente: E.semExpediente || [], nomes: E.nomes || {}, tipos: E.tipos || {}, semPrazo: sp, recesso: E.recesso || [] };
}
/* por que o dia não conta para prazo: null = fim de semana; '' = dia útil; texto = motivo */
function motivo(t, E, extra) {
  var x = exp(E), md = t.slice(5), w = dow(t);
  if (w === 0 || w === 6) return null;
  if (md >= '12-20' || md <= '01-20') return 'Recesso forense (20/12 a 20/01)';
  var f = feriadosPrazo(+t.slice(0, 4))[t]; if (f) return f;
  if (x.semPrazo[t]) return (x.nomes[t] || x.tipos[t] || 'Data sem expediente') + ' (calendário do gabinete)';
  if (extra && extra[t]) return extra[t];
  return '';
}
/* ───── indisponibilidades do PJe no TRF3 (padrao/indisponibilidades-trf3.js → window.CMTIndispTRF3) ───── */
var GRAU_NOME = { '1G': '1º grau', '2G': '2º grau' };
function base() { var b = window.CMTIndispTRF3; return b && Array.isArray(b.registros) ? b : { registros: [], certidoes: [] }; }
/* grau do protocolo: apelação e recurso ordinário são interpostos no 1º grau; agravo de instrumento, agravo interno e embargos no tribunal */
function grauDe(v) {
  var t = String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/^1g$|1o grau|primeiro grau/.test(t)) return '1G'; if (/^2g$|2o grau|segundo grau|tribunal/.test(t)) return '2G';
  var dois = /agravo de instrumento|\bai\b|agravo interno|agint|embargos de declaracao|\bed\b|agravo regimental/.test(t), um = /apelac|\bap\b|apciv|recurso ordinario|recurso inominado/.test(t);
  /* mais de um tipo (ex.: "Apelação / Embargos de declaração"): grau indefinido, só entra o que alcança os dois graus */
  return dois && um ? '' : dois ? '2G' : um ? '1G' : '';
}
function mins(h) { var m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? (+m[1]) * 60 + (+m[2]) : 0; }
function cobre(gs, grau) { gs = gs || []; return grau ? gs.indexOf(grau) >= 0 : gs.indexOf('1G') >= 0 && gs.indexOf('2G') >= 0; }
/* certidão (ou portaria) de suspensão de prazos que alcança o dia: { aplica, c } — restrita a uma subseção ou de outro grau só avisa */
function certidaoDia(t, grau) {
  var L = base().certidoes || [], r = null;
  for (var i = 0; i < L.length; i++) { var c = L[i]; if (!(c.de <= t && t <= (c.ate || c.de))) continue;
    var ap = !c.restrita && cobre(c.graus, grau); if (ap) return { aplica: true, c: c, excecao: c.excecao || '' }; if (!r) r = { aplica: false, c: c }; }
  return r;
}
/* quedas registradas no dia: minutos entre 6h e 23h, queda entre 23h e 24h e se prorroga (Res. CNJ 185/2013, art. 11) */
function quedasDia(t, grau) {
  var L = (base().registros || []).filter(function (r) { return r.data === t; }), doGrau = L.filter(function (r) { return cobre(r.graus, grau); });
  var util = 0, noite = false, duvida = '';
  doGrau.forEach(function (r) { var a = mins(r.inicio), b = r.fim === '24:00' ? 1440 : mins(r.fim); util += Math.max(0, Math.min(b, 1380) - Math.max(a, 360)); if (b > 1380) noite = true; if (r.duvida) duvida = r.duvida; });
  return { lista: L, doGrau: doGrau, outros: L.filter(function (r) { return doGrau.indexOf(r) < 0; }), minutos: util, noite: noite, prorroga: util > 60 || noite, duvida: duvida };
}
function rotQueda(r) { return (r.inicio || '') + '–' + (r.fim || '') + ' (' + (r.graus || []).map(function (g) { return GRAU_NOME[g] || g; }).join(' e ') + ')'; }
function rotCert(c) { return c.tipo + ' de suspensão de prazos do TRF3 (' + (c.graus || []).map(function (g) { return GRAU_NOME[g] || g; }).join(' e ') + (c.abrangencia ? '; ' + c.abrangencia : '') + ')'; }
/* próximo dia útil para prazo, depois de t */
function proxUtil(t, E, extra) { var d = addD(t, 1), g = 0; while (g++ < 60 && motivo(d, E, extra) !== '') d = addD(d, 1); return d; }
/* dia com expediente forense, para publicar no DJEN ou considerar a ciência no portal: de 7 a 20/01 os prazos ficam suspensos (CPC, art. 220),
   mas há expediente e a publicação ocorre; só o recesso de 20/12 a 6/01 (Lei 5.010/66, art. 62, I), feriados e dias sem expediente adiam */
function semExpediente(t, E) {
  var x = exp(E), md = t.slice(5), w = dow(t);
  if (w === 0 || w === 6) return true;
  if (md >= '12-20' || md <= '01-06') return true;
  if (feriadosPrazo(+t.slice(0, 4))[t]) return true;
  return !!x.semPrazo[t];
}
function proxExpediente(t, E) { var d = addD(t, 1), g = 0; while (g++ < 60 && semExpediente(d, E)) d = addD(d, 1); return d; }
/* termo inicial pela forma de intimação: publicação no DJEN (1º dia útil após a disponibilização, CPC 224, § 2º; Lei 11.419, art. 4º, § 3º)
   ou portal (ciência efetiva ou tácita no 10º dia corrido do envio, Lei 11.419, art. 5º, § 3º; dia não útil: o seguinte) */
function termoInicial(o, E) {
  var pub = isoDe(o.publicacao), disp = isoDe(o.disponibilizacao), exp = isoDe(o.expedicao), ci = isoDe(o.ciencia);
  if (pub) return { publicacao: pub, como: 'publicação ou intimação informada' };
  if (ci && !exp) return { publicacao: ci, como: 'ciência registrada no expediente do PJe em ' + br(ci) };
  if (disp) { var p = proxExpediente(disp, E); return { publicacao: p, como: 'disponibilizado no DJEN em ' + br(disp) + ', publicado em ' + br(p) + ' (CPC, art. 224, § 2º)' }; }
  if (exp) { var tac = addD(exp, 10); if (semExpediente(tac, E)) tac = proxExpediente(tac, E);
    if (ci && ci < tac) { var cu = semExpediente(ci, E) ? proxExpediente(ci, E) : ci; /* consulta em dia não útil: considera-se feita no 1º dia útil seguinte (Lei 11.419, art. 5º, § 2º) */
      return { publicacao: cu, como: 'ciência no portal em ' + br(ci) + (cu !== ci ? ', considerada em ' + br(cu) + ' (Lei 11.419, art. 5º, § 2º)' : '') + ' (enviada em ' + br(exp) + ')' }; }
    return { publicacao: tac, como: 'ciência tácita em ' + br(tac) + ', 10 dias corridos após o envio pelo portal em ' + br(exp) + ' (Lei 11.419, art. 5º, § 3º)' }; }
  return { publicacao: '', como: '' };
}
var br = function (t) { return t ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) : ''; };
/* o que a calculadora não decide sozinha: fica como lista de conferência */
var CONFERIR = [
  'Prazo em dobro: Fazenda Pública e autarquias (CPC, art. 183), MPF (art. 180), Defensoria (art. 186) e núcleos de prática jurídica (art. 186, § 3º). Litisconsortes com procuradores diferentes não têm dobro em autos eletrônicos (art. 229, § 2º).',
  'Termo inicial: no DJEN, publicação no 1º dia útil após a disponibilização (art. 224, §§ 2º e 3º); no portal, ciência efetiva ou tácita em 10 dias corridos do envio (Lei 11.419, art. 5º, § 3º); prevalece a primeira intimação válida.',
  'Embargos de declaração interrompem o prazo (art. 1.026): o marco passa a ser a intimação da decisão dos embargos.',
  'Feriados locais e portarias da subseção de origem que suspendam prazos ou o expediente: informe-os em Suspensões (o calendário cobre feriados nacionais, da Justiça Federal, de MS e o recesso de 20/12 a 20/01).',
  'Hora do protocolo: vale o protocolo até 23h59 do último dia (art. 213; Lei 11.419, art. 3º, parágrafo único), não a data da juntada.'
];
/* prazo processual em dias úteis, contado do dia seguinte à publicação:
   { publicacao | ciencia | disponibilizacao | expedicao + ciencia, protocolo, protocoloHora, limitePJe, prazo, dobro, suspensoes, grau ('1G'/'2G' ou tipo do recurso) } */
function prazo(o, E) {
  var ti = termoInicial(o, E), pub = ti.publicacao, prot = isoDe(o.protocolo), legal = parseInt(o.prazo, 10) || 15, dobro = /^(2|sim|true)$/i.test(String(o.dobro || '')) ? 2 : 1, total = legal * dobro;
  var grau = grauDe(o.grau), avisos = [], limPJe = isoDe(o.limitePJe), hm = /(\d{1,2})\s*[:h]\s*(\d{2})/.exec(String(o.protocoloHora || '')), hora = hm ? ('0' + hm[1]).slice(-2) + ':' + hm[2] : '';
  if (!pub) return { legal: legal, dobro: dobro, total: total, falta: true, conferir: CONFERIR };
  var extra = {}; String(o.suspensoes || '').split(/[\n,;]+/).map(isoDe).filter(Boolean).forEach(function (d) { extra[d] = 'Suspensão informada no processo'; });
  var avisadas = {};
  function avisaCert(t, x) { if (avisadas[t]) return; avisadas[t] = 1; avisos.push(br(t) + ': ' + rotCert(x.c) + ' que não se aplica automaticamente' + (x.c.restrita ? ' (abrangência restrita)' : grau ? ' (outro grau)' : ' (informe o grau do protocolo)') + '. Se alcançar o processo, informe o dia em Suspensões.'); }
  /* dia sem contagem por certidão de suspensão do TRF3 (entra como motivo, no mesmo lugar dos feriados) */
  function motivoT(t) { var r = motivo(t, E, extra); if (r !== '') return r; var c = certidaoDia(t, grau);
    if (c && c.aplica) { if (c.excecao && !avisadas['x' + c.c.de]) { avisadas['x' + c.c.de] = 1; avisos.push(rotCert(c.c) + ' aplicada a ' + br(c.c.de) + (c.c.ate && c.c.ate !== c.c.de ? '–' + br(c.c.ate) : '') + ', com ressalva: ' + c.excecao + '. Se o processo estiver na ressalva, retire esses dias.'); } return rotCert(c.c); }
    if (c) avisaCert(t, c); return ''; }
  var d = addD(pub, 1), n = 0, guarda = 0, pulados = [], prorrog = [], primeiro = '';
  while (guarda++ < 900) {
    var r = motivoT(d);
    if (r === '' && n === 0) { var q0 = quedasDia(d, grau); if (q0.prorroga) { r = 'Indisponibilidade do PJe no 1º dia do prazo: ' + q0.doGrau.map(rotQueda).join(', ') + ' (CPC, art. 224, § 1º)'; prorrog.push({ de: d, motivo: r }); } }
    if (r === '') { n++; if (!primeiro) primeiro = d; if (n >= total) break; } else if (r) pulados.push([d, r]);
    d = addD(d, 1);
  }
  var limiteOriginal = d, g2 = 0;
  /* queda no último dia: prorroga para o 1º dia útil seguinte, quantas vezes for preciso */
  while (g2++ < 30) { var q = quedasDia(d, grau); if (!q.prorroga) break;
    var para = addD(d, 1), g3 = 0; while (g3++ < 60 && motivoT(para) !== '') para = addD(para, 1);
    prorrog.push({ de: d, para: para, motivo: 'Indisponibilidade do PJe no último dia: ' + q.doGrau.map(rotQueda).join(', ') + ' — ' + (q.noite ? 'queda entre 23h e 24h' : q.minutos + ' minutos entre 6h e 23h') + (q.duvida ? ' [' + q.duvida + ']' : '') + ' (Lei 11.419, art. 10, § 2º; Res. CNJ 185/2013, art. 11)' });
    d = para; }
  var limite = d, ql = quedasDia(limite, grau);
  if (ql.doGrau.length && !ql.prorroga) avisos.push('No último dia (' + br(limite) + ') houve queda registrada de ' + ql.minutos + ' minutos (' + ql.doGrau.map(rotQueda).join(', ') + '), abaixo do limite de 60 minutos da Res. CNJ 185/2013, art. 11: não prorroga.');
  if (ql.outros.length && (!grau || !ql.doGrau.length)) avisos.push('No último dia (' + br(limite) + ') houve queda registrada ' + (grau ? 'em outro grau' : 'em um só grau') + ': ' + ql.outros.map(rotQueda).join(', ') + (grau ? '.' : '. Informe o grau do protocolo para a calculadora decidir.'));
  var ok = prot ? prot <= limite : null;
  if (ok === false) {
    var seguinte = addD(limite, 1), g4 = 0; while (g4++ < 60 && motivoT(seguinte) !== '') seguinte = addD(seguinte, 1);
    if (prot === seguinte) avisos.unshift(hora ? 'Protocolo em ' + br(prot) + ' às ' + hora + ', depois das 23h59 de ' + br(limite) + ': intempestividade confirmada pela hora informada.' : 'O protocolo informado é do dia útil seguinte ao limite. Confira no PJe a hora exata do protocolo: até 23h59 de ' + br(limite) + ' o recurso é tempestivo (CPC, art. 213), e a data da juntada pode ser posterior à do protocolo.');
    var qp = quedasDia(prot, grau); if (qp.lista.length) avisos.push('No dia do protocolo (' + br(prot) + ') há queda registrada: ' + qp.lista.map(rotQueda).join(', ') + '. Ela não reabre prazo já vencido.');
  }
  if (limPJe && limPJe !== limite) avisos.push('O PJe previu o limite em ' + br(limPJe) + ' e a calculadora chegou a ' + br(limite) + '. Confira a diferença (feriado local, portaria, certidão posterior ao expediente ou prorrogação por queda).');
  else if (limPJe) avisos.push('Limite igual ao previsto pelo PJe (' + br(limPJe) + ').');
  if (!grau) avisos.push('Grau do protocolo não informado: certidões e quedas só de um grau não entram na conta.');
  var periodo = (base().registros || []).filter(function (r) { return r.data > pub && r.data <= limite && cobre(r.graus, grau); });
  return { publicacao: pub, termo: ti.como, protocolo: prot, legal: legal, dobro: dobro, total: total, limite: limite, limiteSemProrrogacao: limiteOriginal, pulados: pulados,
    prorrogacoes: prorrog, quedasNoPeriodo: periodo, avisos: avisos, conferir: CONFERIR, grau: grau, base: { atualizado: base().atualizado || '', registros: (base().registros || []).length, certidoes: (base().certidoes || []).length }, ok: ok };
}
/* os campos da ficha (triagem) no formato de prazo(): v(chave) devolve o valor gravado */
function daFicha(v) {
  var meio = String(v('Tempest - Meio') || ''), portal = /portal|expediente/i.test(meio), djen = /djen|di[aá]rio/i.test(meio);
  return { publicacao: v('Tempest - Publicação'), ciencia: v('Tempest - Ciência'), disponibilizacao: djen || !portal ? v('Tempest - Disponibilização') : '', expedicao: portal ? v('Tempest - Envio') : '',
    protocolo: v('Tempest - Protocolo'), protocoloHora: v('Tempest - Hora protocolo'), limitePJe: v('Tempest - Limite PJe'), prazo: v('Tempest - Prazo legal'),
    dobro: /^(2|sim|true)$/i.test(String(v('Tempest - Dobro') || '')) ? 2 : 1, suspensoes: v('Tempest - Suspensões'), grau: v('Tipo de Julgamento') };
}
var NOTA = 'Conta dias úteis a partir do dia seguinte à publicação, sem fins de semana, recesso de 20/12 a 20/01 (CPC, art. 220), feriados nacionais e da Justiça Federal (Lei 5.010/66), feriados de MS, Carnaval, Semana Santa e Corpus Christi, as datas do calendário do gabinete marcadas como “não conta para prazo”, as suspensões informadas no processo e as certidões de suspensão de prazos do PJe no TRF3; queda do PJe registrada pelo TRF3 no primeiro ou no último dia, acima de 60 minutos entre 6h e 23h ou entre 23h e 24h, prorroga o prazo para o dia útil seguinte (Lei 11.419, art. 10, § 2º; CPC, art. 224, § 1º; Res. CNJ 185/2013, art. 11).';
/* quadro de conferência em HTML (mesmo desenho na ficha, na HERO e no Caput): c = prazo(...) */
function quadro(c) {
  if (!c || c.falta) return '';
  var e = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }); }, h = '';
  if (c.termo && c.termo !== 'publicação ou intimação informada') h += '<p class="fx-note">Termo inicial: ' + e(c.termo) + '.</p>';
  if (c.prorrogacoes.length) h += '<p class="fx-note"><b>Prorrogação:</b> ' + e(c.prorrogacoes.map(function (p) { return br(p.de) + (p.para ? ' → ' + br(p.para) : '') + ' · ' + p.motivo; }).join(' · ')) + '</p>';
  if (c.avisos.length) h += '<ul class="fx-note cf-avisos">' + c.avisos.map(function (a) { return '<li>⚠ ' + e(a) + '</li>'; }).join('') + '</ul>';
  var q = c.quedasNoPeriodo.length ? c.quedasNoPeriodo.length + ' queda(s) do PJe registradas no período, nenhuma no limite que prorrogue' : 'sem queda do PJe registrada no período';
  h += '<p class="fx-note">Indisponibilidades do TRF3: ' + e(c.prorrogacoes.length ? 'consideradas acima' : q) + (c.grau ? ' (' + GRAU_NOME[c.grau] + ')' : '') + (c.base.atualizado ? ' · base de ' + br(c.base.atualizado.slice(0, 10)) : '') + '.</p>';
  h += '<details class="cf-conferir"><summary>Conferir também</summary><ul>' + c.conferir.map(function (a) { return '<li>' + e(a) + '</li>'; }).join('') + '</ul></details>';
  return h;
}
window.CMTForense = { versao: 2, TIPOS: TIPOS, SEM_PRAZO: SEM_PRAZO, sugestoes: sugestoes, feriadosPrazo: feriadosPrazo, motivo: motivo, prazo: prazo, pascoa: pascoa, NOTA: NOTA, iso: isoDe, atual: null,
  termoInicial: termoInicial, daFicha: daFicha, grauDe: grauDe, quedasDia: quedasDia, certidaoDia: certidaoDia, quadro: quadro, CONFERIR: CONFERIR };
})();
