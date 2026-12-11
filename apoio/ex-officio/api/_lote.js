/* Coleções (acervo/lotes/*.json): a base que a triagem do Caput e do Cognitio organiza.
   O Cortex (páginas /amicus/cortex/ de correção e comparação de minutas) foi desativado em 11/12/2026, a pedido do gestor:
   minutas, versões, marca do PJe, troca de trechos, matriz construível e a gestão de lotes por sessão saíram, com acervo/minutas.
   Quem ainda pedir essas operações (extensão ou página antiga em cache) recebe 410 com o motivo.
   Servido pelo /api/painel?lote=1 (a Vercel no plano Hobby aceita no máximo 12 funções; este arquivo, com _, não conta como função).
   Acesso: login do Ex Officio (cookie cmt_eq), o link próprio do relator (chave em x-cmt-chave ou ?k=, conferida com CMT_CHAVE) ou o
   link de consulta do Cognitio (cookie cmt_cons, só leitura).
   Leitura:
   GET  ?lote=1                    coleções visíveis e, para o gestor, o calendário das sessões (&modo=cg: todas, com as arquivadas)
   GET  ?lote=1&id=<lote>          a coleção, com o cartão do prontuário de cada processo tirado, na hora, da sessão
                                   (acervo/sessoes/AAAA-MM-DD.json); pauta-AAAA-MM-DD é a pauta da sessão, montada na leitura
   GET  ?lote=1&processo=<CNJ>     as coleções de triagem em que o processo está, com grupo e campos da triagem (indexação)
   O relator (link próprio ou perfil desembargador) só recebe os processos prontos (Corrigida ou Liberada); it.visivel ajusta por processo.
   Gravação (gestor com login):
   POST {acao:'triagem-grupo' | 'triagem-serie-incluir', id, processos, …}   grupo nativo e série transversal na coleção de triagem
   POST {acao:'triagem-coluna' | 'triagem-celula', id, …}                    colunas de análise da triagem e o valor de cada processo
   POST {acao:'criar-lista', id, titulo, descricao, origem, itens}           cria a coleção (até 600 processos)
   POST {acao:'itens', id, itens}                                            acrescenta ou atualiza processos de uma coleção
   POST {acao:'autos', id, autos}                                            inteiro teor dos processos da coleção (acervo/autos) */
const L = require('./_lib');
const ID = /^[a-z0-9-]{1,40}$/i, DATA = /^\d{4}-\d{2}-\d{2}$/;
const nada = e => { if (e.status === 404) return { dados: null }; throw e; };
/* lotes podem passar de 1 MB (teor dos processos): leitura pelo texto cru */
const gravarLote = (rel, dados, sha, msg) => sha && L.commitArquivos ? L.commitArquivos([{ path: rel, txt: JSON.stringify(dados, null, 1) + '\n', sha }], msg) : L.gravarJson(rel, dados, sha, msg);
const lerLote = async rel => { if (!L.lerGrande) return L.lerJson(rel); const { txt, sha } = await L.lerGrande(rel); return { dados: JSON.parse(txt), sha }; };
const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CORES = ['#2f6db5', '#7a5cc2', '#1f8a70', '#c07a12', '#b8562f', '#3a4a5c', '#8a5a9e', '#4f7f3a'];
const ENT = /UNI[ÃA]O|INSS|INSTITUTO NACIONAL|BANCO CENTRAL|FUNDA[CÇ][AÃ]O|CAIXA ECON|EMPRESA BRASILEIRA|CONSELHO|AG[ÊE]NCIA|UNIVERSIDADE|FAZENDA/i;
/* M: memória de uma requisição (cada sessão e o calendário são lidos uma vez só, mesmo com vários lotes) */
const memoria = () => ({ sessoes: new Map(), cal: null });
/* O PDF da pauta repete, no alto de cada página, "Sessão de Julgamento ORDINÁRIA … de AAAA às HH:MM"; quando a quebra de página
   cai no meio de um processo, esse cabeçalho grudava no assunto, nas partes ou na classe (e a matriz ganhava grupos-fantasma).
   limpaPauta tira o cabeçalho e corrige "LL 8.622" (Lei) na leitura, sem alterar os arquivos da sessão. */
const CAB_SESSAO = /\s*Sess[aã]o de Julgamento\s+(?:ORDIN|EXTRAORDIN|VIRTUAL|PRESENCIAL|TELEPRESENCIAL)[\s\S]{0,220}?\d{4}\s+[àa]s\s+\d{1,2}[:h]\d{2}/gi;
const limpaPauta = t => String(t || '').replace(CAB_SESSAO, ' ').replace(/\bLL\s+(?=\d)/g, 'Lei ').replace(/\s+/g, ' ').trim();
const limpaItemPauta = x => x && typeof x === 'object' ? Object.assign({}, x, { assunto: limpaPauta(x.assunto), partes: limpaPauta(x.partes), classe: limpaPauta(x.classe) }) : x;
function limpaLote(lote) {
  (lote.itens || []).forEach(it => { for (const k of ['assunto', 'assunto_detalhado', 'tipo_caso', 'partes', 'exequente', 'executado', 'recurso']) if (typeof it[k] === 'string') it[k] = limpaPauta(it[k]); });
  (lote.grupos || []).forEach(g => { if (typeof g.rotulo === 'string') g.rotulo = limpaPauta(g.rotulo); });
  return lote;
}
async function itensSessao(s, M) {
  if (!DATA.test(s)) return [];
  if (M && M.sessoes.has(s)) return M.sessoes.get(s);
  const p = L.lerJson('acervo/sessoes/' + s + '.json').catch(nada)
    .then(({ dados }) => dados ? (Array.isArray(dados) ? dados : (dados.itens || dados.processos || [])) : [])
    .then(lista => lista.map(limpaItemPauta));
  if (M) M.sessoes.set(s, p);
  return p;
}
/* trecho → expressão regular: espaços quaisquer entre as palavras, aspas e travessões de qualquer tipo (o mesmo da página) */
function situacao(x) { return x.dataLiberacao ? 'Liberada' : x.dataCorrecao ? 'Corrigida' : x.dataMinuta ? 'Minutada' : 'A minutar'; }
const ORDEM = { 'A minutar': 1, 'Minutada': 2, 'Corrigida': 3, 'Liberada': 4 };
/* Designação (minutante e corretor): a fonte única é a pauta (acervo/sessoes/AAAA-MM-DD.json), gravada pelo Ex Officio e
   pela mesa de designação. O lote guarda só a cópia feita quando foi criado; em toda leitura ela é trocada pela da pauta.
   Ordem de busca: a sessão do próprio item; as demais sessões do lote; para lotes sem sessão (triagem, avulsos), a pauta
   ainda não realizada mais próxima em que o processo está. Pauta já realizada não designa processo de outro lote. */
const nomeEq = v => { const s = String(v || '').trim(); return s === '—' || s === '-' ? '' : s; };
const hojeLocal = () => new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
function designacaoDe(s, x) {
  const h = ((x.ctl || {}).historicoDesignacoes || []).slice(-3).map(r => ({ em: r.em || '', por: r.por || '', alteracoes: r.alteracoes || [] }));
  return { sessao: s, item: x.item, minuta: nomeEq(x.servidor), correcao: nomeEq(x.corretor), historico: h };
}
function designar(e, d) {
  const ant = { minuta: nomeEq(e.minuta), correcao: nomeEq(e.correcao) };
  e.minuta = d.minuta; e.correcao = d.correcao;
  e.fonte = { sessao: d.sessao, item: d.item };
  if (d.historico.length) e.historico = d.historico; else delete e.historico;
  if ((ant.minuta && sem(ant.minuta) !== sem(d.minuta)) || (ant.correcao && sem(ant.correcao) !== sem(d.correcao))) e.copia_lote = ant;
  else delete e.copia_lote;
}
/* situação de cada processo: a mais adiantada entre a do lote e a do Ex Officio; marca "pronto" (corrigido ou liberado);
   aplica a designação da pauta e devolve os cartões do prontuário lidos das sessões do lote */
async function anotar(lote, M) {
  M = M || memoria();
  const cartoes = {}, vivo = {}, porSessao = {}, futura = {}, datas = {};
  const proprias = lote.sessoes || [], hoje = hojeLocal();
  const outras = (await calendarioM(M)).filter(z => z.processos && z.date >= hoje && !proprias.includes(z.date)).map(z => z.date).sort();
  await Promise.all(proprias.map(async s => (await itensSessao(s, M)).forEach(x => {
    vivo[x.cnj] = situacao(x);
    /* datas da produção (Ex Officio): a liberação vem da pauta ou da página do Desembargador, que gravam o mesmo campo */
    if (x.dataMinuta || x.dataCorrecao || x.dataLiberacao) datas[x.cnj] = { minuta: x.dataMinuta || '', correcao: x.dataCorrecao || '', liberacao: x.dataLiberacao || '' };
    porSessao[s + '|' + x.cnj] = porSessao[x.cnj] = porSessao[x.cnj] || designacaoDe(s, x);
    const c = x && x.ctl; if (!c || !c.cartao) return;
    cartoes[x.cnj] = { cartao: c.cartao, editadoPor: c.editadoPor || '', editadoEm: c.editadoEm || '' };
  })));
  const fora = (lote.itens || []).filter(it => !porSessao[it.processo]);
  if (fora.length && outras.length) {
    const lidas = await Promise.all(outras.map(s => itensSessao(s, M)));
    outras.forEach((s, k) => lidas[k].forEach(x => { if (!futura[x.cnj]) futura[x.cnj] = designacaoDe(s, x); }));
  }
  (lote.itens || []).forEach(it => {
    const e = it.equipe = it.equipe || {}, sv = vivo[it.processo];
    const d = (it.sessao && porSessao[it.sessao + '|' + it.processo]) || porSessao[it.processo] || futura[it.processo];
    if (d) designar(e, d);
    if (sv && (ORDEM[sv] || 0) > (ORDEM[e.situacao] || 0)) e.situacao = sv;
    if (datas[it.processo]) e.datas = datas[it.processo]; else delete e.datas;
    it.pronto = (ORDEM[e.situacao] || 0) >= 3;
    const v = it.visivel || {};
    it.verEquipe = v.equipe !== false;
    it.verRelator = v.relator === true || (v.relator !== false && it.pronto);
  });
  return cartoes;
}
function novoItem(s, x) {
  const p = String(x.partes || '').split(/\s+x\s+/i), ex = p.find(n => !ENT.test(n)) || p[0] || '', en = p.find(n => n !== ex) || '';
  const c = (x.ctl || {});
  return {
    sessao: s, item: Number(x.item) || x.item, processo: x.cnj, recurso: String(x.classe || '').replace(/^\w+ - /, '') || 'Apelação',
    partes: x.partes || '', exequente: ex, executado: en, assunto: x.assunto || '', assunto_detalhado: (c.cartao && c.cartao.assuntoDet) || '', grupo: null, tipo_caso: (c.cartao && c.cartao.subassuntos) || '',
    resultado: x.resultado || c.resJulg || '', modelo: '', variacoes: [], observacao: x.obs || '', peculiaridades: '', peculiaridades_relator: '',
    orientacao: '', equipe: { minuta: x.servidor || '', correcao: x.corretor || '', situacao: situacao(x) }, pecas: [], mpf: '', triagem: {},
    ajustes: [], pendencias: [], minuta: false
  };
}
/* lote novo: os assuntos viram os grupos da matriz quando são poucos (até 8); com mais, tudo fica num grupo só */

/* Índices de pauta: projeção da sessão, sem copiar ou modificar os processos.
   Grupos por assunto são o agrupamento inicial para casos/modelos correlatos. */
function tipoLote(l) { if (l.tipo === 'triagem') return 'triagem'; if (l.tipo === 'selecao') return 'selecao'; if (['monocratica', 'interlocutoria', 'despacho'].includes(l.tipo)) return l.tipo; return l.tipo === 'pauta' && (l.sessoes || []).length === 1 ? 'pauta' : 'avulso'; }
function idPauta(s) { return 'pauta-' + s; }
function rotuloAssunto(x) {
  return String(x.assunto || x.classe || 'Sem assunto informado').trim().replace(/\s+/g,' ').slice(0,130);
}
async function indicePauta(s) {
  const base=await itensSessao(s), itens=base.map(x=>novoItem(s,x));
  const lot={schema:'gabcmt.lote',versao:1,tipo:'pauta',virtual:true,id:idPauta(s),
    titulo:'Matriz geral da sessão · '+s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4),
    descricao:'Indexação inicial da pauta por assunto e casos/modelos correlatos.',
    sessoes:[s],filtro:{},colunas:[],grupos:[],
    grupo_outros:{rotulo:'Outros',cor:'#5d6b72'},itens};
  const assuntoMap=new Map(), grouped=new Map();
  for (const it of itens) {
    const assunto=rotuloAssunto(it);const chave=sem(assunto);
    if(!grouped.has(chave))grouped.set(chave,{nome:assunto,itens:[]});
    grouped.get(chave).itens.push(it);
  }
  const grupos=[...grouped.values()].sort((a,b)=>b.itens.length-a.itens.length||a.nome.localeCompare(b.nome,'pt-BR'));
  grupos.forEach((g,k)=>{const id='assunto-'+(k+1);lot.grupos.push({id,rotulo:g.nome,cor:CORES[k%CORES.length],resultado:'',modelo:''});g.itens.forEach(it=>{it.grupo=id;if(!it.tipo_caso)it.tipo_caso=g.nome;});});
  return lot;
}

/* Na Coleção de Pauta, uma sessão é fonte de processos, nunca uma coleção individual. */
async function calendario() {
  const { dados } = await L.lerJson('acervo/sessoes/calendario.json').catch(nada);
  return ((dados && dados.sessoes) || []).map(s => ({ date: s.date, nome: s.nome, processos: s.processos || 0, publicada: !!s.publicada }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
function calendarioM(M) { if (!M.cal) M.cal = calendario(); return M.cal; }
/* ações do Cortex, desativado: respondem 410 (ver gravar) */
const CORTEX_ACOES = new Set(['minuta-pje', 'minuta-versao', 'minuta-vigente', 'minuta-criar', 'substituir', 'matriz', 'criar-selecao',
  'criar', 'sessoes', 'editar', 'visivel', 'lote-visivel', 'visibilidade-lote']);
/* matriz já gravada da pauta da sessão (pauta-AAAA-MM-DD, montada na leitura): grupos, colunas e marcas por processo.
   Não se grava mais (era o editor do Cortex); as que existem em acervo/matrizes/ continuam valendo na leitura. */
const caminhoMatriz = id => 'acervo/matrizes/' + id + '.json';
/* matrizes das coleções de decisões (monocrática, interlocutória, despacho), lidas antes pelo Cortex: hoje respondem 410 */
const DECISOES = /^(monocratica|interlocutoria|despacho)$/;
function aplicaMatriz(lote, mx) {
  if (!mx) return;
  if ((mx.grupos || []).length) { lote.grupos = mx.grupos; (lote.itens || []).forEach(it => { it.grupo = null; }); }
  lote.colunas = mx.colunas || [];
  const m = mx.itens || {};
  (lote.itens || []).forEach(it => { const x = m[it.processo]; if (!x) return; it.grupo = x.grupo || null; it.variacoes = x.variacoes || []; if (x.observacao) it.observacao = x.observacao; });
  lote.matriz = { em: mx.atualizado_em || '', por: mx.por || '' };
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const CMT = require('./_cmt');
  const q = req.query || {};
  const login = L.quem(req);
  /* A rota escolhe a visão, mas não concede acesso. Link do relator usa CMT_CHAVE como credencial. */
  const chave = !login && CMT.porChave(req);
  /* link de consulta do Cognitio (cookie cmt_cons): só leitura, na visão da equipe */
  const consulta = !login && !chave && L.quemConsulta ? await L.quemConsulta(req).catch(() => null) : null;
  const u = login || (chave ? (process.env.CMT_RELATOR || 'CM') : consulta ? consulta.usuario : null);
  if (!u) return res.status(401).json({ erro: 'Entre com o seu nome e a sua senha.' });
  const gestor = !!(login && L.gestor(login)), M = memoria();
  try {
    if (consulta && req.method !== 'GET') return res.status(403).json({ erro: 'O link de consulta é só leitura.' });
    if (req.method === 'POST') return await gravar(req, res, login, gestor);
    if (req.method !== 'GET') return res.status(405).json({ erro: 'método não aceito' });
    const id = String(q.id || '');
    const perfilRel = !gestor && !consulta && (!login || (await L.acessos(login)).perfil === 'desembargador');
    const modo = q.rel || perfilRel ? 'rel' : q.modo === 'cg' ? 'cg' : 'eq', relator = modo === 'rel';
    if (modo === 'cg' && !gestor) return res.status(403).json({ erro: 'Esta página é só do gestor.' });
    const loteVe = l => { const v = (l && l.visivel) || {}; return modo === 'cg' || (modo === 'rel' ? v.relator !== false : v.equipe !== false); };
    const ve = it => modo === 'rel' ? it.verRelator : modo === 'eq' ? it.verEquipe : true;
    /* Minutas, versões, comparação, prévia de lote por sessão, matriz das decisões e correspondência eram do Cortex, desativado:
       quem ainda pedir (extensão ou página antiga em cache) recebe 410 com o motivo. */
    if (q.minutas || q.minuta || q.versoes || q.versao || q.previa || q.correspondencias || DECISOES.test(String(q.matriz || '')))
      return res.status(410).json({ erro: 'O Cortex foi desativado: minutas, versões e comparações saíram do sistema.' });
    if (!id && q.processo) {
      const proc=String(q.processo).replace(/\D/g,'');
      if(proc.length!==20)return res.status(400).json({erro:'CNJ inválido'});
      const lista=await L.gh('/contents/acervo/lotes?ref=main').catch(e=>e.status===404?[]:Promise.reject(e));
      const registros=[];
      for(const f of (Array.isArray(lista)?lista:[]).filter(f=>/^[a-z0-9-]+\.json$/i.test(f.name))){
        const {dados:l}=await lerLote('acervo/lotes/'+f.name).catch(nada);
        if(!l||l.tipo!=='triagem'||!loteVe(l)||(l.arquivado&&modo!=='cg'))continue;
        const it=(l.itens||[]).find(x=>String(x.processo||'').replace(/\D/g,'')===proc);
        if(!it)continue;
        if(modo!=='cg'){await anotar(l,M);if(!ve(it))continue;}
        const g=(l.grupos||[]).find(x=>x.id===it.grupo);
        registros.push({id:l.id,titulo:l.titulo,grupo:g?g.nome||g.titulo||g.id:it.grupo||'',arquivado:!!l.arquivado,proposta:it.proposta||'',modelo:it.modelo||'',variacoes:it.variacoes||'',resultado:it.resultado||'',campos:(l.colunas_triagem||[]).map(c=>({id:c.id,nome:c.nome,tipo:c.tipo,opcoes:c.opcoes||[],valor:(it.valores_triagem||{})[c.id]??''}))});
      }
      return res.status(200).json({registros,gestor});
    }
    if (!id) {
      const lista = await L.gh('/contents/acervo/lotes?ref=main').catch(e => (e.status === 404 ? [] : Promise.reject(e)));
      const lotes = [];
      for (const f of (Array.isArray(lista) ? lista : []).filter(f => /^[a-z0-9-]+\.json$/i.test(f.name))) {
        const { dados } = await lerLote('acervo/lotes/' + f.name).catch(nada);
        if (!dados || (dados.schema && dados.schema !== 'gabcmt.lote') || !loteVe(dados)) continue; /* colecoes.json é o índice, não lote */
        if (dados.arquivado && modo !== 'cg') continue; /* seleção prévia arquivada: a sessão já tem pauta oficial */
        if (modo !== 'cg') await anotar(dados, M);
        lotes.push({ id: dados.id, titulo: dados.titulo, descricao: dados.descricao, tipo:tipoLote(dados), sessao:['pauta','selecao'].includes(tipoLote(dados))?dados.sessoes[0]:null,
          sessoes: dados.sessoes, tarefa: dados.tarefa || null, cor: dados.cor || '', subtitulo: dados.subtitulo || '', escaninho: dados.colecao === 'avulsos', arquivado: !!dados.arquivado, filtro: dados.filtro || null, visivel: modo === 'cg' ? (dados.visivel || {}) : undefined, total: (dados.itens || []).filter(ve).length });
      }
      const agenda = await calendario();
      const sessoes = agenda.filter(s => gestor || s.publicada);
      /* Lotes são os registros salvos; sessões não são inseridas na lista de coleções. */
      lotes.sort((a,b)=>(a.tipo==='pauta'?0:1)-(b.tipo==='pauta'?0:1)||
        String(b.sessao||'').localeCompare(String(a.sessao||''))||
        String(a.titulo).localeCompare(String(b.titulo),'pt-BR'));
      return res.status(200).json({ usuario:u, gestor, relator, modo,
        lotes, sessoes, calendario:modo==='cg'?agenda:[],
        colecoes:{avulsas:lotes.filter(l=>l.tipo==='avulso'),pauta:{sessoes,lotes:lotes.filter(l=>l.tipo==='pauta')},triagem:lotes.filter(l=>l.tipo==='triagem'),decisoes:lotes.filter(l=>['monocratica','interlocutoria','despacho'].includes(l.tipo)),selecao:lotes.filter(l=>l.tipo==='selecao'&&!l.arquivado)} });
    }
    if (!ID.test(id)) return res.status(400).json({ erro: 'lote inválido' });
    const sessaoVirtual=/^pauta-(\d{4}-\d{2}-\d{2})$/.exec(id);
    const { dados: persistido } = await lerLote('acervo/lotes/' + id + '.json').catch(nada);
    const lote = persistido || (sessaoVirtual && (await calendario()).some(z=>z.date===sessaoVirtual[1]&&(gestor||z.publicada)) ? await indicePauta(sessaoVirtual[1]) : null);
    if (!lote || !loteVe(lote)) return res.status(404).json({ erro: 'Lote não encontrado.' });
    if (!persistido && sessaoVirtual) aplicaMatriz(lote, (await L.lerJson(caminhoMatriz(id)).catch(nada)).dados);
    /* cartão do prontuário (Ex Officio) e situação, lidos das sessões do lote no momento da consulta */
    const cartoes = await anotar(lote, M);
    (lote.itens || []).forEach(it => { if (cartoes[it.processo]) it.prontuario = cartoes[it.processo]; });
    lote.itens = (lote.itens || []).filter(ve);
    if (modo !== 'cg') delete lote.retirados;
    limpaLote(lote);
    res.status(200).json({ usuario: u, gestor, relator, modo, lote: limpaLote(lote) });
  } catch (e) { res.status(e.status === 404 ? 404 : 500).json({ erro: e.message }); }
};
async function gravar(req, res, u, gestor) {
  /* Ações do Cortex (desativado): minutas, versões, marca do PJe, troca de trechos, matriz e a gestão de lotes por sessão.
     Ficam só as que a triagem usa (triagem-*, criar-lista, itens, autos). */
  if (CORTEX_ACOES.has(String((req.body || {}).acao || '')))
    return res.status(410).json({ erro: 'O Cortex foi desativado: minutas, versões e comparações saíram do sistema.' });
  if (!gestor) return res.status(403).json({ erro: 'Só o gestor cria lotes e associa sessões.' });
  const b = req.body || {}, id = String(b.id || '').toLowerCase();
  if (!ID.test(id)) return res.status(400).json({ erro: 'Identificador inválido: use letras, números e hífen (até 40).' });
  const ss = [...new Set((Array.isArray(b.sessoes) ? b.sessoes : []).filter(s => DATA.test(s)))].sort();
  const rel = 'acervo/lotes/' + id + '.json';
  /* Colunas de análise da triagem: dados próprios do lote, não substituem campos da ficha.
     Alterações pontuais, sob o mesmo controle de concorrência das coleções. */
  /* Grupos nativos e séries transversais: atualizações pontuais, sem sobrescrever a análise existente. */
  if (b.acao === 'triagem-grupo' || b.acao === 'triagem-serie-incluir') {
    const CNJ=/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
    const ps=[...new Set((Array.isArray(b.processos)?b.processos:[]).map(String))];
    if(!ps.length||ps.length>600||ps.some(p=>!CNJ.test(p)))return res.status(400).json({erro:'Selecione de 1 a 600 processos válidos.'});
    for(let t=0;t<4;t++){
      const {dados:lote,sha}=await lerLote(rel).catch(nada);
      if(!lote||lote.tipo!=='triagem')return res.status(404).json({erro:'Lote de triagem não encontrado.'});
      const itens=lote.itens||[],mapa=new Map(itens.map(it=>[it.processo,it]));
      if(b.acao==='triagem-grupo'){
        if(ps.some(p=>!mapa.has(p)))return res.status(400).json({erro:'Há processos fora do lote.'});
        const grupos=lote.grupos||[],nome=String(b.nome||'').trim().slice(0,200);
        let g=String(b.grupo||'');
        if(nome){if(grupos.length>=60||grupos.some(x=>String(x.rotulo).toLowerCase()===nome.toLowerCase()))return res.status(409).json({erro:'Grupo existente ou limite de grupos atingido.'});
          g='g-'+require('crypto').randomBytes(5).toString('hex');grupos.push({id:g,rotulo:nome,cor:'#527c6b',resultado:'',modelo:''});lote.grupos=grupos;
        }else if(g&&!grupos.some(x=>x.id===g))return res.status(400).json({erro:'Grupo inválido.'});
        ps.forEach(p=>{mapa.get(p).grupo=g||null;});
      }else{
        if(!/^adp-serie-/.test(id)&&!lote.serie)return res.status(400).json({erro:'O destino não é uma série.'});
        const novos=ps.filter(p=>!mapa.has(p));if(itens.length+novos.length>600)return res.status(400).json({erro:'A série excederia 600 processos.'});
        const dados=new Map((Array.isArray(b.itens)?b.itens:[]).filter(x=>x&&CNJ.test(String(x.processo))).map(x=>[x.processo,x]));
        novos.forEach(p=>{const x=dados.get(p)||{};itens.push({processo:p,item:itens.length+1,sessao:'',grupo:null,recurso:String(x.recurso||'').slice(0,200),assunto:String(x.assunto||'').slice(0,2000),tipo_caso:String(x.tipo_caso||'').slice(0,2000),tarefa:String(x.tarefa||'').slice(0,200),variacoes:[],pecas:[],triagem:{},pendencias:[],equipe:{minuta:'',correcao:'',situacao:'A minutar'},minuta:false});});
        lote.itens=itens;
      }
      lote.atualizado_em=new Date().toISOString().slice(0,10);
      try{await gravarLote(rel,lote,sha,'Coleções ('+u+'): organização da triagem '+id);return res.status(200).json({ok:true,id,total:itens.length,grupos:lote.grupos||[]});}
      catch(e){if(e.status!==409&&e.status!==422)throw e;}
    }
    return res.status(409).json({erro:'O lote mudou; tente novamente.'});
  }
  if (b.acao === 'triagem-coluna' || b.acao === 'triagem-celula') {
    for (let t=0;t<4;t++) {
      const {dados:lote,sha}=await lerLote(rel).catch(nada);
      if (!lote || lote.tipo!=='triagem') return res.status(404).json({erro:'Lote de triagem não encontrado.'});
      const C=Array.isArray(lote.colunas_triagem)?lote.colunas_triagem:[];
      const col=String(b.coluna||'');
      if (b.acao==='triagem-coluna') {
        const nome=String(b.nome||'').trim().slice(0,80),tipo=String(b.tipo||'texto');
        if (!nome||!['texto','longo','lista','simnao','numero','data','id'].includes(tipo)||C.length>=30) return res.status(400).json({erro:'Coluna inválida ou limite de 30 colunas atingido.'});
        if (C.some(c=>c.nome.toLowerCase()===nome.toLowerCase())) return res.status(409).json({erro:'Já existe uma coluna com esse nome.'});
        const opcoes=tipo==='lista'?[...new Set((Array.isArray(b.opcoes)?b.opcoes:[]).map(x=>String(x).trim().slice(0,120)).filter(Boolean))].slice(0,40):tipo==='simnao'?['Sim','Não','A verificar','Não se aplica']:[];
        if(tipo==='lista'&&!opcoes.length)return res.status(400).json({erro:'Informe as opções da lista.'});
        C.push({id:'c-'+require('crypto').randomBytes(6).toString('hex'),nome,tipo,opcoes});lote.colunas_triagem=C;
      } else {
        const c=C.find(x=>x.id===col);if(!c)return res.status(400).json({erro:'Coluna não encontrada.'});
        const valor=String(b.valor??'').slice(0,c.tipo==='longo'?10000:1000);
        if(valor&&((['lista','simnao'].includes(c.tipo)&&!c.opcoes.includes(valor))||(c.tipo==='numero'&&!Number.isFinite(Number(valor)))||(c.tipo==='data'&&!DATA.test(valor))||(c.tipo==='id'&&!/^\d+$/.test(valor))))return res.status(400).json({erro:'Valor incompatível com o tipo de coluna.'});
        const ps=new Set((Array.isArray(b.processos)?b.processos:[b.processo]).map(String));const I=(lote.itens||[]).filter(it=>ps.has(it.processo));
        if(!I.length||I.length!==ps.size)return res.status(400).json({erro:'Há processos fora deste lote.'});
        for(const it of I){it.valores_triagem=Object.assign({},it.valores_triagem||{}, {[col]:valor});}
      }
      lote.atualizado_em=new Date().toISOString().slice(0,10);
      try {await gravarLote(rel,lote,sha,'Coleções ('+u+'): análise personalizada do lote '+id);return res.status(200).json({ok:true,id,colunas_triagem:C});}
      catch(e){if(e.status!==409&&e.status!==422)throw e;}
    }
    return res.status(409).json({erro:'O lote mudou; tente novamente.'});
  }
  if (b.acao === 'autos') {
    const zlib = require('zlib'), CNJA = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
    const lista = (Array.isArray(b.autos) ? b.autos : []).filter(a => a && CNJA.test(String(a.cnj || ''))).slice(0, 40);
    if (!lista.length) return res.status(400).json({ erro: 'Nenhum autos válido.' });
    const arqs = lista.map(a => {
      const dados = { cnj: a.cnj, extraido_em: String(a.extraido_em || ''), lista: typeof a.lista === 'string' ? a.lista : JSON.stringify(a.lista || []),
        docs: typeof a.docs === 'string' ? a.docs : JSON.stringify(a.docs || []), faltam: Array.isArray(a.faltam) ? a.faltam : [], texto: String(a.texto || '') };
      return { caminho: 'acervo/autos/' + a.cnj + '.json.gz', conteudo: zlib.gzipSync(Buffer.from(JSON.stringify(dados))) };
    });
    const ref = await L.gh('/git/ref/heads/main'), base = await L.gh('/git/commits/' + ref.object.sha);
    const tree = [];
    for (const f of arqs) { const blob = await L.gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: f.conteudo.toString('base64'), encoding: 'base64' }) }); tree.push({ path: f.caminho, mode: '100644', type: 'blob', sha: blob.sha }); }
    const t = await L.gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree }) });
    const c = await L.gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: 'Autos (' + u + '): inteiro teor de ' + arqs.length + ' processo(s) do lote ' + id, tree: t.sha, parents: [ref.object.sha] }) });
    try { await L.gh('/git/refs/heads/main', { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) }); }
    catch (e) { if (e.status === 422 || e.status === 409) return res.status(409).json({ erro: 'O repositório mudou; tente de novo.' }); throw e; }
    return res.status(200).json({ ok: true, gravados: arqs.length, commit: c.sha });
  }
  if (b.acao === 'criar-lista' || b.acao === 'itens') {
    const CNJ = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
    const TXT = ['recurso', 'partes', 'exequente', 'executado', 'assunto', 'assunto_detalhado', 'tipo_caso', 'especificidades', 'resultado', 'modelo', 'observacao', 'peculiaridades', 'mpf', 'grupo', 'classe', 'tarefa', 'etiquetas', 'chegada', 'bloco'];
    const OBJ = ['triagem', 'situacao_atual', 'extracao', 'teor', 'prontuario_triagem'];
    const LST = ['variacoes', 'pendencias', 'pecas'];
    const limpo = (x, it) => {
      /* "subassunto" deixou de existir: o mesmo conteúdo agora é o tipo de caso */
      if (x.subassunto !== undefined && x.tipo_caso === undefined) x = Object.assign({}, x, { tipo_caso: x.subassunto });
      delete it.subassunto;
      for (const k of TXT) if (x[k] !== undefined) it[k] = x[k] === null ? null : String(x[k]).slice(0, 2000);
      for (const k of OBJ) if (x[k] && typeof x[k] === 'object' && !Array.isArray(x[k])) it[k] = Object.assign({}, it[k] || {}, JSON.parse(JSON.stringify(x[k]).length > 30000 ? '{}' : JSON.stringify(x[k])));
      for (const k of LST) if (Array.isArray(x[k])) it[k] = JSON.parse(JSON.stringify(x[k].slice(0, 80)));
      return it;
    };
    const base = (n, cnj) => ({ sessao: '', item: n, processo: cnj, recurso: '', partes: '', exequente: '', executado: '', assunto: '', assunto_detalhado: '', grupo: null,
      tipo_caso: '', resultado: '', modelo: '', variacoes: [], observacao: '', peculiaridades: '', peculiaridades_relator: '', orientacao: '',
      equipe: { minuta: '', correcao: '', situacao: 'A minutar' }, pecas: [], mpf: '', triagem: {}, ajustes: [], pendencias: [], minuta: false });
    const lista = (Array.isArray(b.itens) ? b.itens : []).filter(x => x && CNJ.test(String(x.processo || '')));
    if ((!lista.length && !b.colecao) || lista.length > 600) return res.status(400).json({ erro: 'Informe de 1 a 600 processos com número CNJ completo.' });
    if (b.acao === 'criar-lista') {
      if (/^pauta-/.test(id) || DECISOES.test(id)) return res.status(400).json({ erro: 'Identificador reservado à matriz geral.' });
      const titulo = String(b.titulo || '').trim().slice(0, 80);
      if (!titulo) return res.status(400).json({ erro: 'Informe o título do lote.' });
      if ((await lerLote(rel).catch(nada)).dados) return res.status(409).json({ erro: 'Já existe um lote com esse identificador.' });
      const vistos = new Set(), itens = [];
      for (const x of lista) { if (vistos.has(x.processo)) continue; vistos.add(x.processo); itens.push(limpo(x, base(itens.length + 1, x.processo))); }
      const lote = { schema: 'gabcmt.lote', versao: 1, tipo: b.tipo === 'triagem' ? 'triagem' : 'avulso', tarefa: String(b.tarefa || '').slice(0, 120) || undefined, origem: String(b.origem || 'lista').slice(0, 80), id, titulo,
        descricao: String(b.descricao || '').trim().slice(0, 300), sessoes: [], filtro: {}, criado_por: u, atualizado_em: new Date().toISOString().slice(0, 10),
        colunas: Array.isArray(b.colunas) ? b.colunas.slice(0, 20) : [], grupos: Array.isArray(b.grupos) ? b.grupos.slice(0, 12) : [],
        grupo_outros: { rotulo: 'A triar', cor: '#9aa0a8' }, itens };
      await L.gravarJson(rel, lote, undefined, 'Coleções (' + u + '): lote ' + id + ' com ' + itens.length + ' processos (' + lote.origem + ')');
      return res.status(200).json({ ok: true, id, total: itens.length });
    }
    for (let t = 0; t < 4; t++) {
      const { dados: lote, sha } = await lerLote(rel).catch(nada);
      if (!lote) return res.status(404).json({ erro: 'Lote não encontrado.' });
      const mapa = new Map((lote.itens || []).map(i => [i.processo, i]));
      let alt = 0, novos = 0;
      for (const x of lista) {
        let it = mapa.get(x.processo);
        if (!it) { it = base((lote.itens || []).length + 1, x.processo); lote.itens.push(it); mapa.set(x.processo, it); novos++; }
        limpo(x, it); alt++;
      }
      if (Array.isArray(b.grupos)) lote.grupos = b.grupos.slice(0, 12);
      if (Array.isArray(b.colunas)) lote.colunas = b.colunas.slice(0, 20);
      if (b.colecao === 'triagem' || b.colecao === 'avulso') lote.tipo = b.colecao;
      if (b.tarefa) lote.tarefa = String(b.tarefa).slice(0, 120);
      lote.atualizado_em = new Date().toISOString().slice(0, 10);
      try { await gravarLote(rel, lote, sha, 'Coleções (' + u + '): ' + alt + ' processo(s) atualizados no lote ' + id + (novos ? ' (' + novos + ' novos)' : '')); return res.status(200).json({ ok: true, id, alterados: alt, novos }); }
      catch (e) { if (e.status !== 409 && e.status !== 422) throw e; }
    }
    return res.status(409).json({ erro: 'O lote mudou várias vezes seguidas; tente de novo.' });
  }
  return res.status(400).json({ erro: 'ação inválida' });
}
/* para os testes: projeção da designação */
module.exports.anotar = anotar;
