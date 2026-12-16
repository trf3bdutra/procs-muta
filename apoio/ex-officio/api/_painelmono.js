/* Painel único das monocráticas (Controle de decisões, #mono; pedido do gestor de 14/12/2026): junta numa lista só
   (1) a fila monocrática oficial (acervo/lotes/monocraticas-planilha.json, a matriz por grau de certeza),
   (2) os processos com destino Monocrática na ficha (acervo/operacional.json) e
   (3) as indicações de monocrática da última leitura da Triagem de Gabinete (acervo/triagem-gabinete/<data>.json),
   com a tarefa atual no PJe (acervo/fonte.json). A etapa vem da ficha (minutado, revisado, para assinatura, assinado),
   a mesma que a HERO e o prontuário leem e gravam. Toda decisão se faz na tarefa Minutar ato judicial: o que está em
   outra tarefa de entrada (Triagem de Gabinete, Analisar tipo de decisão) fica na aba Triagem, como "levar a Minutar".
   Só leitura; servido em GET /api/pauta?mono=1 (campo painel). */
const FILA = 'acervo/lotes/monocraticas-planilha.json', TG_DIR = 'acervo/triagem-gabinete', CONS = 'acervo/lotes/conselhos-caput-1911.json',
  PREF = 'acervo/lotes/conselhos-triagem-mono.json'; /* triagem de monocrática dos conselhos profissionais feita pela equipe: casos preferenciais (gestor, 14/12/2026) */
const MINUTAR = ['Minutar ato judicial', '[ED] Minutar ato judicial'];
const ENTRADA = /^(Triagem de Gabinete|Analisar tipo de decis|Recebidos)/;
const dg = s => String(s || '').replace(/\D/g, '');
const limpa = s => String(s == null ? '' : s).replace(/\[VALIDAR:?\s*([^\]]*)\]/g, (m, t) => '(conferir: ' + t.trim() + ')').replace(/\s+/g, ' ').trim();
const certeza = s => { const t = String(s || ''); return /alta/i.test(t) ? 'Alta' : /m[ée]dia/i.test(t) ? 'Média' : /baixa/i.test(t) ? 'Baixa' : ''; };
const ehAgravo = c => /agravo|peti[çc][ãa]o/i.test(String(c || '')) && !/interno/i.test(String(c || ''));

/* "Linha do gabinete" sem inciso ou paradigma (a mesma regra de _ficha.js › linhaFalta; há teste que confere as duas) */
const LINHA_INC=/(?:^|[^A-Za-z])(?:III|IV|V)(?:\s*,\s*[abc])?(?![A-Za-z])/, LINHA_PAR=/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}|\b(?:Tema|S[úu]mula|IRDR|IAC|ADI|ADC|ADPF|RE|REsp|AgInt|AI|ApCiv|ApelRemNec|RemNecCiv|CC|MS)\b[^\d\n]{0,14}\d/i;
function linhaFalta(hip,fund){if(!/^Linha do gabinete/.test(String(hip||'')))return '';const f=String(fund||'');const a=[];if(!LINHA_INC.test(f))a.push('o inciso do art. 932');if(!LINHA_PAR.test(f))a.push('o número do paradigma');return a.join(' e ');}
function etapa(p) {
  if (p.Assinado === 'Sim' || p['Data da Assinatura']) return 'Assinada';
  if (!p.MINUTADO) return 'A minutar';
  if (p['Data da Liberação']) return 'Para assinatura';
  if (p['Data da Revisão']) return 'Revisada';
  return 'Minutada';
}
/* hipótese do padrão Muta (guia "Monocráticas · padrão Muta", 28/11/2026, 832 monocráticas de 2026):
   1 não conhecer · 2 prejudicado · 3 negar provimento · 4 dar provimento · 5 desistência ou acordo · 6 competência · 7 efeito suspensivo */
function hipotese(art932, proposta) {
  const a = String(art932 || ''), p = String(proposta || ''), t = (a + ' ' + p).toLowerCase();
  if (/homolog|desist|acordo|transa[çc][ãa]o|ren[úu]ncia/.test(t)) return 5;
  if (/incompet|redistribu|declinar|decl[íi]nio/.test(t)) return 6;
  if (/julg(o|ar) prejudicad|prejudicad[oa]s? (o|a|os|as) (agravo|recurso|apela|remessa)|(agravo|recurso|apela[çc][ãa]o) (de instrumento )?prejudicad|perda (superveniente )?(do|de) objeto/.test(t)) return 2;
  if (/^\s*III\b/.test(a) || /n[ãa]o conhec|deser[çc]|intempest|dialetic/.test(t)) return 1;
  if (/^\s*V\b/.test(a) || /\bd(ar|ou)( parcial)? provimento|provimento (da|à|ao) (apela|remessa|agravo)/.test(t.replace(/negar provimento|nego provimento|desprovimento/g, ''))) return 4;
  if (/efeito suspensivo|tutela recursal/.test(t) && !/nega|desprov/.test(t)) return 7;
  return 3;
}
function aba(classe, tarefa) {
  if (ENTRADA.test(tarefa || '')) return 'triagem';
  return ehAgravo(classe) ? 'agravo' : 'apelacao';
}

/* monta a lista; fila = itens da planilha, registros = ficha, base = acervo (por dígitos), tg = análises da Triagem de Gabinete */
function montar({ fila, registros, base, tg, conselhos, preferenciais }) {
  const R = {}; (registros || []).forEach(r => { R[dg(r.processo)] = r; });
  const M = new Map();
  const pega = cnj => { const k = dg(cnj); if (!M.has(k)) M.set(k, { cnj, origens: [] }); return M.get(k); };
  (fila || []).forEach(f => {
    const x = pega(f.processo); x.origens.push('Fila');
    Object.assign(x, { certeza: certeza(f.certeza), bloco: f.bloco || '', materia: limpa(f.materia || f.assunto), proposta: limpa(f.proposta),
      conferencia: limpa(f.conferencia), classeFila: f.classe || '', pjeFila: f.incluido_no_pje || '' });
  });
  (registros || []).forEach(r => {
    const p = r.producao || {}; if (p.Destino !== 'Monocrática') return;
    const x = pega(r.processo); x.origens.push('Ficha');
  });
  Object.keys(tg || {}).forEach(k => {
    const a = tg[k], t3 = a.terceira_leitura || {}, dest = t3.destino_3a || a.destino_proposto || '';
    if (!/^Monocr/i.test(dest)) return;
    const reg = R[dg(k)]; if (reg && (reg.producao || {}).Destino && (reg.producao || {}).Destino !== 'Monocrática') return; /* a ficha já decidiu outro destino */
    const x = pega(k); x.origens.push('Triagem de Gabinete');
    if (!x.certeza) x.certeza = certeza(a.certeza);
    if (!x.materia) x.materia = limpa(a.assunto_detalhado);
    if (!x.proposta) x.proposta = limpa(t3.resultado_3a || a.resultado_provavel);
    x.art932 = limpa(t3.hipotese_932_3a || a.hipotese_932);
    x.precedente = limpa((t3.precedentes_3a || [])[0] || (a.sinais || {}).linha_relator || '');
  });
  const CS = {}; (conselhos || []).forEach(c => { CS[dg(c.processo)] = c; });
  Object.keys(CS).forEach(k => {
    const c = CS[k], reg = R[k], d = reg && (reg.producao || {}).Destino;
    if (d && d !== 'Monocrática') return; /* a ficha já decidiu outro destino */
    const x = pega(c.processo); x.origens.push('Conselhos (Caput)');
    if (!x.materia) x.materia = c.linha ? 'Conselho profissional · ' + c.linha : '';
    if (!x.proposta) x.proposta = c.resultado || '';
    if (!x.precedente) x.precedente = c.base || '';
  });
  /* casos preferenciais: entram sempre (a triagem da equipe já os indicou para monocrática) e vêm em destaque no topo */
  const PF = {}; (preferenciais || []).forEach(c => { if (dg(c.processo)) PF[dg(c.processo)] = c; });
  Object.keys(PF).forEach(k => {
    const c = PF[k], x = pega(c.processo); x.origens.push('Preferencial');
    if (!x.materia) x.materia = limpa(c.assunto);
    if (!x.classeFila && /^AI\b/i.test(c.assunto || '')) x.classeFila = 'Agravo de Instrumento';
    if (!x.proposta && /deser/i.test(c.apto || '')) x.proposta = 'Não conhecer: deserção';
  });
  const itens = [];
  M.forEach((x, k) => {
    const r = R[k] || {}, p = r.producao || {}, t = r.triagem || {}, c = r.controles || {}, b = (base || {})[k] || {};
    const classe = b.classe || x.classeFila || '';
    const tarefa = b.tarefa || '';
    itens.push({
      cnj: x.cnj, origens: x.origens, classe, partes: b.partes || '', sigilo: b.sigilo || '',
      materia: x.materia || limpa(t['Detalhamento do caso'] || b.assunto), assunto: b.assunto || '',
      proposta: x.proposta || limpa(p['Mono - Fundamento'] || t['Proposta de julgamento']),
      art932: x.art932 || limpa(t['Hipóteses Monocrática']), precedente: x.precedente || '',
      certeza: c['Monocrática - Certeza'] || x.certeza || '', etapaFicha: c['Monocrática - Etapa'] || '', pontoIncerto: limpa(c['Monocrática - Ponto incerto']),
      minutaLink: c['Monocrática - Minuta (link)'] || '', linhaFalta: linhaFalta(t['Hipóteses Monocrática'], (p['Mono - Fundamento'] || '') + ' ' + (t['Art. 932 - Nota de enquadramento'] || '')), bloco: x.bloco || (x.origens.indexOf('Triagem de Gabinete') >= 0 ? 'Triagem de Gabinete (12/12)' : (p['Lote - Tipo de caso'] || b.assunto || 'Sem bloco')),
      conferencia: x.conferencia || '', tarefa, desde: b.desde || '', naMinutar: MINUTAR.indexOf(tarefa) >= 0,
      aba: aba(classe, tarefa), etapa: etapa(p), destino: p.Destino || '',
      servidor: p.SERVIDOR || '', corretor: p.CORRETOR || '', dataMinuta: p.MINUTADO || '', tipoAto: p['Mono - Tipo de ato'] || '',
      urgencia: t['Urgência'] || '', pjeFila: x.pjeFila || '',
      preferencial: PF[k] ? { assunto: limpa(PF[k].assunto), apto: PF[k].apto || '', obs: limpa(PF[k].observacao), data: PF[k].data || '' } : null,
      detalhe: CS[k] ? { sentenca: CS[k].sentenca, fundamento: CS[k].fundamento, recurso: CS[k].recurso, preparo: CS[k].preparo, contrarrazoes: CS[k].contrarrazoes, pendencias: CS[k].pendencias, fonte: 'Triagem de conselhos (Caput), autos de 19/11' } : null
    });
    const y = itens[itens.length - 1]; y.hip = hipotese(y.art932, y.proposta);
  });
  return { itens, fontes: { fila: (fila || []).length, triagem: Object.keys(tg || {}).length, preferenciais: Object.keys(PF).length } };
}

async function ler(L, registros, base) {
  const fila = await L.lerGrande(FILA).then(o => (JSON.parse(o.txt).itens || [])).catch(() => []);
  let tg = {};
  try {
    const lst = await L.gh('/contents/' + TG_DIR);
    const ult = (Array.isArray(lst) ? lst : []).map(f => f.name).filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().pop();
    if (ult) tg = JSON.parse((await L.lerGrande(TG_DIR + '/' + ult)).txt).analises || {};
  } catch (e) { tg = {}; }
  const conselhos = await L.lerGrande(CONS).then(o => (JSON.parse(o.txt).itens || [])).catch(() => []);
  const preferenciais = await L.lerGrande(PREF).then(o => (JSON.parse(o.txt).itens || [])).catch(() => []);
  const escopo = await L.lerGrande('apoio/regras/escopo-triagem.json').then(o => (JSON.parse(o.txt).triar || []).map(x => x.tarefa || x[0] || '')).catch(() => []);
  return Object.assign(montar({ fila, registros, base, tg, conselhos, preferenciais }), { percurso: percurso(base, escopo) });
}
/* Percurso guiado · Via monocrática (o mesmo do Mapa e regras do Caput, apoio/enciclopedia.json › mapaFluxos):
   Recebidos da unidade → Triagem de Gabinete → Analisar tipo de decisão → Minutar → Revisar → Assinar, com a contagem do acervo
   (acervo/fonte.json, tarefa atual) e o selo T nas tarefas do escopo da triagem (apoio/regras/escopo-triagem.json). */
const VIA = [['rec_unid', 'Recebidos da unidade', /^recebidos da unidade/], ['triagem', 'Triagem de Gabinete', /^triagem de gabinete/], ['analisar', 'Analisar tipo de decisão', /^analisar tipo de decis/],
  ['minutar', 'Minutar ato judicial', /^minutar ato judicial$/], ['revisar', 'Revisar ato judicial', /^revisar ato judicial$/], ['assinar', 'Assinar ato judicial', /^assinar ato judicial$/]];
const estDe = t => { const n = String(t || '').trim().toLowerCase(); const v = VIA.find(x => x[2].test(n)); return v ? v[0] : ''; };
function percurso(base, escopo) {
  const c = {}; Object.values(base || {}).forEach(b => { const e = estDe(b.tarefa); if (e) c[e] = (c[e] || 0) + 1; });
  const tri = (escopo || []).map(estDe).filter(Boolean);
  const est = VIA.map(v => ({ id: v[0], nome: v[1], n: c[v[0]] || 0, t: tri.indexOf(v[0]) >= 0 }));
  return { est, total: est.reduce((a, x) => a + x.n, 0) };
}
function percursoLista(base) {
  return Object.values(base || {}).map(b => ({ b, e: estDe(b.tarefa) })).filter(x => x.e).map(({ b, e }) => ({ cnj: b.cnj, classe: b.classe || '', assunto: b.assunto || '', tarefa: b.tarefa, est: e,
    desde: b.desde || '', etq: String(b.etiquetas || '').split(/\s*[,;|]\s*/).filter(Boolean), sigilo: b.sigilo || '', prior: /^(sim|s)$/i.test(String(b.prioridade || '')) }));
}
module.exports = { ler, montar, linhaFalta, etapa, aba, certeza, hipotese, percurso, percursoLista, estDe };
