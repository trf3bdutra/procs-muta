/* Painel único das monocráticas (Controle de decisões, #mono; pedido do gestor de 14/12/2026): junta numa lista só
   (1) a fila monocrática oficial (acervo/lotes/monocraticas-planilha.json, a matriz por grau de certeza),
   (2) os processos com destino Monocrática na ficha (acervo/operacional.json) e
   (3) as indicações de monocrática da última leitura da Triagem de Gabinete (acervo/triagem-gabinete/<data>.json),
   com a tarefa atual no PJe (acervo/fonte.json). A etapa vem da ficha (minutado, revisado, para assinatura, assinado),
   a mesma que a HERO e o prontuário leem e gravam. Toda decisão se faz na tarefa Minutar ato judicial: o que está em
   outra tarefa de entrada (Triagem de Gabinete, Analisar tipo de decisão) fica na aba Triagem, como "levar a Minutar".
   Só leitura; servido em GET /api/pauta?mono=1 (campo painel). */
const FILA = 'acervo/lotes/monocraticas-planilha.json', TG_DIR = 'acervo/triagem-gabinete';
const MINUTAR = ['Minutar ato judicial', '[ED] Minutar ato judicial'];
const ENTRADA = /^(Triagem de Gabinete|Analisar tipo de decis|Recebidos)/;
const dg = s => String(s || '').replace(/\D/g, '');
const limpa = s => String(s == null ? '' : s).replace(/\[VALIDAR:?\s*([^\]]*)\]/g, (m, t) => '(conferir: ' + t.trim() + ')').replace(/\s+/g, ' ').trim();
const certeza = s => { const t = String(s || ''); return /alta/i.test(t) ? 'Alta' : /m[ée]dia/i.test(t) ? 'Média' : /baixa/i.test(t) ? 'Baixa' : ''; };
const ehAgravo = c => /agravo|peti[çc][ãa]o/i.test(String(c || '')) && !/interno/i.test(String(c || ''));

function etapa(p) {
  if (p.Assinado === 'Sim' || p['Data da Assinatura']) return 'Assinada';
  if (!p.MINUTADO) return 'A minutar';
  if (p['Data da Liberação']) return 'Para assinatura';
  if (p['Data da Revisão']) return 'Revisada';
  return 'Minutada';
}
function aba(classe, tarefa) {
  if (ENTRADA.test(tarefa || '')) return 'triagem';
  return ehAgravo(classe) ? 'agravo' : 'apelacao';
}

/* monta a lista; fila = itens da planilha, registros = ficha, base = acervo (por dígitos), tg = análises da Triagem de Gabinete */
function montar({ fila, registros, base, tg }) {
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
  const itens = [];
  M.forEach((x, k) => {
    const r = R[k] || {}, p = r.producao || {}, t = r.triagem || {}, b = (base || {})[k] || {};
    const classe = b.classe || x.classeFila || '';
    const tarefa = b.tarefa || '';
    itens.push({
      cnj: x.cnj, origens: x.origens, classe, partes: b.partes || '', sigilo: b.sigilo || '',
      materia: x.materia || limpa(t['Detalhamento do caso'] || b.assunto), assunto: b.assunto || '',
      proposta: x.proposta || limpa(p['Mono - Fundamento'] || t['Proposta de julgamento']),
      art932: x.art932 || limpa(t['Hipóteses Monocrática']), precedente: x.precedente || '',
      certeza: x.certeza || '', bloco: x.bloco || (x.origens.indexOf('Triagem de Gabinete') >= 0 ? 'Triagem de Gabinete (12/12)' : (p['Lote - Tipo de caso'] || b.assunto || 'Sem bloco')),
      conferencia: x.conferencia || '', tarefa, desde: b.desde || '', naMinutar: MINUTAR.indexOf(tarefa) >= 0,
      aba: aba(classe, tarefa), etapa: etapa(p), destino: p.Destino || '',
      servidor: p.SERVIDOR || '', corretor: p.CORRETOR || '', dataMinuta: p.MINUTADO || '', tipoAto: p['Mono - Tipo de ato'] || '',
      urgencia: t['Urgência'] || '', pjeFila: x.pjeFila || ''
    });
  });
  return { itens, fontes: { fila: (fila || []).length, triagem: Object.keys(tg || {}).length } };
}

async function ler(L, registros, base) {
  const fila = await L.lerGrande(FILA).then(o => (JSON.parse(o.txt).itens || [])).catch(() => []);
  let tg = {};
  try {
    const lst = await L.gh('/contents/' + TG_DIR);
    const ult = (Array.isArray(lst) ? lst : []).map(f => f.name).filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().pop();
    if (ult) tg = JSON.parse((await L.lerGrande(TG_DIR + '/' + ult)).txt).analises || {};
  } catch (e) { tg = {}; }
  return montar({ fila, registros, base, tg });
}
module.exports = { ler, montar, etapa, aba, certeza };
