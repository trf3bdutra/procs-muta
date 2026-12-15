/* Controles especiais · monocráticas e urgências, no registro do processo em acervo/operacional.json (ficha única, padrao/ficha.json):
   - monocrática = producao.Destino "Monocrática" (registrada quando a minuta é feita ou possível), com controles "Monocrática - *";
   - urgência = triagem "Urgência" (medida) preenchida, com nível, pedido em, apreciação, apreciada em, observação;
   - qualquer uma pode nascer primeiro: a urgência pode virar monocrática e a monocrática pode receber a urgência.
   Os dados do processo (classe, assunto, partes, tarefa no PJe) vêm do acervo (acervo/fonte.json).
   Servido por /api/pauta?mono=1 (o plano Hobby da Vercel aceita no máximo 12 funções; arquivos com _ não contam).
   GET  /api/pauta?mono=1                      registros, sugestões de urgência pelas etiquetas do PJe
   POST /api/pauta?mono=1 {cnj, campos}        cria ou altera o registro (designação só pelo gestor) */
const L = require('./_lib');
const FICHA = require('./_ficha');
const GESTOR = ['servidor', 'corretor'];
/* campos sem lugar próprio na ficha (cartão completo, consectários): guardados juntos, no mesmo registro */
const EXTRA = '_monoExtra', SEM_FICHA = ['cartao', 'intercorOk', 'intercorTipo', 'intercorChamado', 'retidoOk']; /* título e consectários foram para a ficha (Mono - Título, Consectários no julgamento); o registro extra antigo ainda é lido */
/* sugestões: etiquetas do PJe que indicam pedido urgente, em processo que ainda está no gabinete */
const URG = /urgen|tutela de urg|tutela antecip|tutela provis|efeito suspensivo|liminar(?! indeferida)|cirurgia|medicamento/i;
const FORA = /^\[Sess|Baixad|Arquivo|prazo em curso|Sobrestad/i;
const URG_CAMPOS = ['Urgência', 'Urgência - Nível', 'Urgência - Data', 'Urgência - Apreciação', 'Urgência - Apreciada em', 'Urgência - Observação', 'Urgência - Painel'];
const dg = s => String(s || '').replace(/\D/g, '');
/* a data de entrada na tarefa vem ora em AAAA-MM-DD, ora em DD/MM/AAAA */
const iso = v => { const s = String(v || '').trim(), m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s); return m ? m[3] + '-' + m[2] + '-' + m[1] : /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''; };
let BASE = null, SUG = null, BASE_T = 0;
/* sigilo pelo acervo: nível informado (ex.: Segredo De Justiça) ou presença na planilha de sigilosos */
const sigiloDe = r => String(r['Nível_Sigilo'] || '').trim() || (/^(sim|true|s)$/i.test(String(r.Sigiloso || '').trim()) || String(r.Consta_Acervo_Sigiloso || '').trim() === 'Sim' ? 'Sigiloso' : '');
async function acervo() {
  if (!BASE || Date.now() - BASE_T > 300e3) {
    const { txt } = await L.lerGrande('acervo/fonte.json'), d = JSON.parse(txt);
    BASE = {}; SUG = [];
    (d.registros || []).forEach(r => {
      const cnj = r.processo || r.Processo; if (!cnj) return;
      const et = String(r.Etiquetas || r.etiquetas || ''), u = et.split(/[;,|]/).map(s => s.trim()).filter(s => URG.test(s))[0] || '';
      const b = { cnj, assunto: r.Assunto || r.Assunto_Principal || r.assunto_judicial || '', classe: r.classe_judicial || r.Classe || '',
        partes: [r.polo_ativo || r.Polo_Ativo, r.polo_passivo || r.Polo_Passivo].filter(Boolean).join(' x '), tarefa: r.tarefa_atual || '',
        desde: iso(r.data_entrada_tarefa), prioridade: r.prioridade || '', urgAuto: u, sigilo: sigiloDe(r), etiquetas: et };
      BASE[dg(cnj)] = b;
      if (u && b.tarefa && !FORA.test(b.tarefa)) SUG.push(b);
    });
    BASE_T = Date.now();
  }
  return { base: BASE, sug: SUG };
}
const extra = r => { try { return JSON.parse((r.controles || {})[EXTRA] || '{}'); } catch (e) { return {}; } };
/* registro do operacional → item da página Monocráticas */
function item(r) {
  const p = r.producao || {}, c = r.controles || {}, x = extra(r), ctl = Object.assign({}, x, FICHA.paraCtl(r));
  if (ctl.urgTipo) { ctl.urgEm = ctl.urgPedido || ''; }
  const cart = FICHA.cartaoDaFicha(r, x.cartao); if (Object.keys(cart).length) ctl.cartao = cart;
  ctl.notaEnq = (r.triagem || {})['Art. 932 - Nota de enquadramento'] || ''; /* só leitura: a trava da Linha do gabinete aceita o paradigma na nota (15/12/2026) */
  ctl.editadoPor = c['Monocrática - Atualizado por'] || ''; ctl.editadoEm = c['Monocrática - Atualizado em'] || '';
  return { cnj: r.processo, mono: p.Destino === 'Monocrática', monoEm: c['Monocrática - Registrada em'] || '', obs: c['Monocrática - Observação'] || '',
    servidor: p.SERVIDOR || '', corretor: p.CORRETOR || '', dataMinuta: p.MINUTADO || '', dataCorrecao: p['Data da Revisão'] || '', dataLiberacao: p['Data da Liberação'] || '',
    assinado: p.Assinado === 'Sim' || !!p['Data da Assinatura'], dataAssinatura: p['Data da Assinatura'] || '', publicado: p.Publicado === 'Sim' || !!p['Mono - Data da publicação'],
    decisaoId: p['Decisão - ID'] || '', dataPublicacao: p['Mono - Data da publicação'] || '', prazo: c['Monocrática - Prazo'] || '',
    origemIndicacao: c['Monocrática - Origem da indicação'] || (p.Destino === 'Monocrática' || c['Monocrática - Registrada em'] ? 'Ex Officio' : ''),
    destinoAnterior: c['Monocrática - Destino anterior'] || '', retiradaEm: c['Monocrática - Retirada em'] || '', retiradaPor: c['Monocrática - Retirada por'] || '',
    ctl };
}
/* Marca a proveniência e a retirada sem apagar a história nem confundir urgência com indicação monocrática. */
function registrarRastro(r, C, out, antes, u, now) {
  const p = r.producao || {}, c = r.controles = r.controles || {}, ant = (antes && antes.producao) || {};
  const set = (k, v) => { if (String(c[k] == null ? '' : c[k]) !== String(v == null ? '' : v)) { c[k] = v; out.push('controles.' + k); } };
  const del = k => { if (Object.prototype.hasOwnProperty.call(c, k)) { delete c[k]; out.push('controles.' + k); } };
  if (!Object.prototype.hasOwnProperty.call(C || {}, 'mono')) return;
  const ativa = C.mono === true || /^(1|true|sim)$/i.test(String(C.mono || ''));
  if (ativa && p.Destino === 'Monocrática') {
    set('Monocrática - Origem da indicação', c['Monocrática - Origem da indicação'] || 'Ex Officio');
    if (!Object.prototype.hasOwnProperty.call(c, 'Monocrática - Destino anterior'))
      set('Monocrática - Destino anterior', ant.Destino === 'Monocrática' ? '' : String(ant.Destino || ''));
    set('Monocrática - Registrada em', c['Monocrática - Registrada em'] || String(now || '').slice(0, 10));
    del('Monocrática - Retirada em'); del('Monocrática - Retirada por');
  } else if (!ativa && ant.Destino === 'Monocrática' && p.Destino !== 'Monocrática') {
    set('Monocrática - Origem da indicação', c['Monocrática - Origem da indicação'] || 'Ex Officio');
    set('Monocrática - Retirada em', String(now || '').slice(0, 10));
    set('Monocrática - Retirada por', u || '');
  }
}
/* Projeção mínima: não entrega cartões, observações ou prontuários do Ex Officio ao Cognitio. */
function itemIntegracao(r, base) {
  const p = r.producao || {}, c = r.controles || {}, ativo = p.Destino === 'Monocrática';
  const registroAnterior = !!c['Monocrática - Registrada em'] && !ativo;
  return {
    cnj: r.processo, mono: ativo, assunto: base && base.assunto || '', classe: base && base.classe || '',
    partes: base && base.partes || '', tarefa: base && base.tarefa || '', desde: base && base.desde || '',
    monoEm: c['Monocrática - Registrada em'] || '',
    origemIndicacao: c['Monocrática - Origem da indicação'] || (ativo || registroAnterior ? 'Ex Officio' : ''),
    destinoAnterior: c['Monocrática - Destino anterior'] || (registroAnterior ? p.Destino || '' : ''),
    retiradaEm: c['Monocrática - Retirada em'] || '', retiradaPor: c['Monocrática - Retirada por'] || '',
    servidor: p.SERVIDOR || '', corretor: p.CORRETOR || '', dataMinuta: p.MINUTADO || '',
    dataCorrecao: p['Data da Revisão'] || '', dataLiberacao: p['Data da Liberação'] || '',
    assinado: p.Assinado === 'Sim' || !!p['Data da Assinatura'], dataAssinatura: p['Data da Assinatura'] || '',
    publicado: p.Publicado === 'Sim' || !!p['Mono - Data da publicação'],
    decisaoId: p['Decisão - ID'] || '', dataPublicacao: p['Mono - Data da publicação'] || '',
    tipoAto: p['Mono - Tipo de ato'] || '',
    atualizadoPor: c['Monocrática - Atualizado por'] || '', atualizadoEm: c['Monocrática - Atualizado em'] || ''
  };
}
const vale = r => (r.producao || {}).Destino === 'Monocrática' || !!(r.triagem || {})['Urgência'];
module.exports = async (req, res, u) => {
  try {
    if (req.method === 'GET') {
      const [A, { doc }, urgAnt] = await Promise.all([acervo(), FICHA.lerOpLeitura(), require('./_urgbase').anteriores().catch(() => new Set())]);
      const registros = doc.registros || [];
      if (req.query.percurso) return res.status(200).json({ mono: true, percurso: require('./_painelmono').percursoLista(A.base) }); /* lista do percurso guiado, pedida só quando a aba Processos abre */
      if (req.query.integracao) {
        const itens = registros.filter(r => (r.producao || {}).Destino === 'Monocrática')
          .map(r => itemIntegracao(r, A.base[dg(r.processo)] || {}));
        const retiradas = registros.filter(r => {
          const c = r.controles || {}, p = r.producao || {};
          return p.Destino !== 'Monocrática' && (!!c['Monocrática - Retirada em'] || !!c['Monocrática - Registrada em']);
        }).map(r => itemIntegracao(r, A.base[dg(r.processo)] || {}));
        return res.status(200).json({ mono: true, itens, retiradas, atualizadoEm: doc.atualizado_em || '' });
      }
      const itens = registros.filter(vale).map(r => { const k = dg(r.processo); return Object.assign({}, A.base[k] || { cnj: r.processo, tarefa: 'fora do acervo' }, item(r), { noAcervo: !!A.base[k], urgNova: !urgAnt.has(k) }); });
      const tem = {}; itens.forEach(i => { if (i.ctl.urgTipo) tem[dg(i.cnj)] = 1; });
      const painel = await require('./_painelmono').ler(L, registros, A.base).catch(() => null);
      return res.status(200).json({ mono: true, itens, sugestoes: A.sug.filter(b => !tem[dg(b.cnj)]), previa: [], painel, atualizadoEm: doc.atualizado_em || '' });
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'método não aceito' });
    const b = req.body || {}, cnj = String(b.cnj || '');
    if (dg(cnj).length !== 20) return res.status(400).json({ erro: 'Número do processo inválido: informe os 20 dígitos do CNJ.' });
    const salvo = await gravarMono(cnj, b.campos, u, L.gestor(u));
    if (salvo.novaUrgencia) {
      let codigo;
      await require('./_comunicar')({
        method: 'POST', query: {}, body: {
          titulo: 'URGÊNCIA · PARA CIÊNCIA', cnjs: [cnj],
          texto: [cnj, salvo.item.ctl.urgTipo, salvo.item.ctl.urgNivel, salvo.item.ctl.urgEm].filter(Boolean).join(' · '),
        },
      }, { setHeader() {}, status(n) { codigo = n; return this; }, json(dados) { salvo.whatsapp = dados.whatsapp; } }, u);
      salvo.avisoUrgencia = codigo === 200 ? 'registrado' : 'falhou';
    }
    if (salvo.paraAssinatura && !salvo.item.ctl.urgTipo) {
      const id = require('node:crypto').createHash('sha256').update(cnj+':'+salvo.item.dataLiberacao).digest('hex');
      salvo.whatsappAssinatura = await require('./_alerta-wa').assinatura(id);
    }
    return res.status(200).json(salvo);
  } catch (e) { res.status(e.status === 404 ? 404 : e.status === 409 ? 409 : 500).json({ erro: e.message }); }
};
/* grava o registro de monocrática/urgência; gestorOk: pode designar */
async function gravarMono(cnj, campos, u, gestorOk) {
    const C = Object.assign({}, campos || {});
    /* 0.81 · registro da minuta feita (Monocráticas = controle de produtividade): vincula ao processo triado para monocrática
       ou, se o destino era outro, move o processo para monocrática e guarda o destino anterior; quem registra é o minutante,
       salvo designação do gestor */
    const regMin = !!C.registroMinuta; delete C.registroMinuta;
    if (regMin) { C.mono = true; if (!C.dataMinuta) C.dataMinuta = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); if (!gestorOk || !C.servidor) C.servidor = C.servidor && gestorOk ? C.servidor : u; }
    if (!gestorOk) GESTOR.forEach(k => { if (!(regMin && k === 'servidor')) delete C[k]; });
    let antesDestino = '';
    /* campos do cartão → ficha (mesmo mapa da pauta); destino e observação da monocrática; urgência retirada limpa o grupo inteiro */
    const baseMud = FICHA.doCartao(C, C.cartao);
    if ('obs' in C) (baseMud.controles = baseMud.controles || {})['Monocrática - Observação'] = String(C.obs || '');
    if ('prazo' in C) (baseMud.controles = baseMud.controles || {})['Monocrática - Prazo'] = String(C.prazo || '');
    if ('urgTipo' in C && !C.urgTipo) { baseMud.triagem = baseMud.triagem || {}; URG_CAMPOS.forEach(k => { baseMud.triagem[k] = ''; }); }
    /* O patch é calculado sobre a ficha mais recente: retirar a monocrática restaura o destino anterior,
       e a exclusão de uma urgência não apaga uma destinação de Sessão. */
    const mud = atual => {
      const M = JSON.parse(JSON.stringify(baseMud)); antesDestino = (atual.producao || {}).Destino || '';
      if (regMin && (atual.producao || {}).SERVIDOR && !gestorOk) delete (M.producao || {}).SERVIDOR; /* não troca o minutante já designado */
      if (regMin && antesDestino !== 'Monocrática') (M.controles = M.controles || {})['Monocrática - Origem da indicação'] = 'Registro de minuta';
      if ('mono' in C) {
        const destino = (atual.producao || {}).Destino || '';
        if (C.mono === true || /^(1|true|sim)$/i.test(String(C.mono || ''))) {
          (M.producao = M.producao || {}).Destino = 'Monocrática';
        } else if (destino === 'Monocrática') {
          (M.producao = M.producao || {}).Destino = (atual.controles || {})['Monocrática - Destino anterior'] || '';
        } else if (M.producao) {
          delete M.producao.Destino;
          if (!Object.keys(M.producao).length) delete M.producao;
        }
      }
      return M;
    };
    const { r, out } = await FICHA.gravar(cnj, mud, 'Monocráticas e urgências (' + u + '): ' + cnj, (r, out, antes) => {
      const c = r.controles = r.controles || {};
      const x = extra(r); let mx = false;
      SEM_FICHA.forEach(k => { if (!(k in C)) return;
        if (k === 'cartao' && C.cartao && typeof C.cartao === 'object') { x.cartao = Object.assign(x.cartao || {}, C.cartao); mx = true; }
        else if (k !== 'cartao' && (x[k] || '') !== String(C[k] || '')) { x[k] = String(C[k] || ''); mx = true; } });
      if (mx) { c[EXTRA] = JSON.stringify(x); out.push('controles.Monocrática - ' + EXTRA); }
      if ('mono' in C) registrarRastro(r, C, out, antes, u, new Date().toISOString());
    }, u);
    return { ok: true, item: item(r), semMudanca: !out.length, vinculo: regMin ? (antesDestino === 'Monocrática' ? 'triado' : 'movido') : '', destinoAntes: regMin ? antesDestino : '', novaUrgencia: !!C.urgTipo && out.includes('triagem.Urgência'),
      /* só a decisão cujo teor o minutante registrou (minuta registrada com o tipo de ato) avisa a assinatura (regra do gestor, 11/12/2026) */
      paraAssinatura: !!C.dataLiberacao && out.includes('producao.Data da Liberação') && item(r).mono && !item(r).assinado && !!item(r).dataMinuta && !!String((r.producao || {})['Mono - Tipo de ato'] || '').trim() };
}
module.exports.gravarMono = gravarMono;
module.exports.item = item;
module.exports.acervo = acervo;
module.exports.registrarRastro = registrarRastro;
module.exports.itemIntegracao = itemIntegracao;
