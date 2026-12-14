/* Força-tarefa de monocráticas (15 a 18/12/2026, pedido do gestor de 14/12/2026): a distribuição fica em
   acervo/forca-tarefa/<AAAA-MM>.json (frente, bloco, responsável, proposta, precedente) e a situação de cada processo
   é lida na hora da ficha (acervo/operacional.json) e da tarefa no PJe (acervo/fonte.json). Nada se grava aqui:
   a minuta se registra pelo Controle de decisões (POST /api/pauta?mono=1 com registroMinuta), que já põe o
   processo em monocrática e grava quem minutou. Servido junto com GET /api/pauta?mono=1 (campo ft). */
const ARQ = 'acervo/forca-tarefa/2026-12.json';
const dg = s => String(s || '').replace(/\D/g, '');
const nq = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/* situação de um processo da força-tarefa, pela frente de trabalho; toda decisão se faz na tarefa Minutar ato judicial
   (regra do gestor, 14/12/2026): o que estiver na Triagem de Gabinete ou em Analisar tipo de decisão precisa ir para lá antes */
const MINUTAR = ['Minutar ato judicial', '[ED] Minutar ato judicial'];
const LEVAR = /^(Triagem de Gabinete|Analisar tipo de decis|Recebidos)/;
function situacao(x, reg, base, tarefas) {
  const p = (reg && reg.producao) || {}, t = (reg && reg.triagem) || {};
  const tarefa = (base && base.tarefa) || '', naTarefa = !tarefa || tarefas.indexOf(tarefa) >= 0;
  const assinado = p.Assinado === 'Sim' || !!p['Data da Assinatura'];
  if (x.frente === 'sessao') return naTarefa ? 'A mover' : 'Movido';
  if (x.frente === 'triagem') return (t['Status da triagem'] === 'Triado' || !!p.Destino) ? 'Triado' : (naTarefa ? 'A triar' : 'Fora da tarefa');
  if (assinado) return 'Assinada';
  if (p['Data da Liberação'] && p.MINUTADO) return 'Para assinatura';
  if (p.MINUTADO) return 'Minutada';
  if (MINUTAR.indexOf(tarefa) >= 0) return 'A fazer';
  if (!tarefa || LEVAR.test(tarefa)) return 'Levar a Minutar';
  return 'Fora da tarefa';
}
const FEITO = { Assinada: 1, 'Para assinatura': 1, Minutada: 1, Movido: 1, Triado: 1, 'Fora da tarefa': 1 };

/* monta a força-tarefa com a situação atual; doc = arquivo da distribuição, registros = ficha, base = acervo por dígitos */
function montar(doc, registros, base) {
  if (!doc || !Array.isArray(doc.itens)) return null;
  const R = {}; (registros || []).forEach(r => { R[dg(r.processo)] = r; });
  const tarefas = doc.tarefas || [];
  const itens = doc.itens.map(x => {
    const k = dg(x.cnj), reg = R[k], b = (base || {})[k] || {}, p = (reg && reg.producao) || {};
    const sit = situacao(x, reg, b, tarefas);
    /* quem minutou ou foi designado na ficha prevalece sobre a distribuição inicial */
    const resp = (x.frente === 'mono' || x.frente === 'outro' || x.frente === 'previo' || x.frente === 'tutela') && p.SERVIDOR ? p.SERVIDOR : x.resp;
    return Object.assign({}, x, { resp, respInicial: x.resp, situacao: sit, feito: !!FEITO[sit],
      tarefa: b.tarefa || '', desde: b.desde || '', classe: b.classe || '', partes: b.partes || '', sigilo: b.sigilo || '',
      dataMinuta: p.MINUTADO || '', dataLiberacao: p['Data da Liberação'] || '', destino: p.Destino || '' });
  });
  return { titulo: doc.titulo || 'Força-tarefa', periodo: doc.periodo || {}, equipe: doc.equipe || [], blocos: doc.blocos || [], abas: doc.abas || [], frentes: doc.frentes || {},
    fluxo: doc.fluxo || [], tarefas, itens };
}

async function ler(L, registros, base) {
  try { const { txt } = await L.lerGrande(ARQ); return montar(JSON.parse(txt), registros, base); }
  catch (e) { return null; } /* sem arquivo (ou fora do período), a página segue sem a faixa */
}

module.exports = { ler, montar, situacao, ARQ, nq };
