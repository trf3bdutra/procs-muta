/* HERO · Monitoramento › Fontes (0.88.34, pedido do gestor de 12/12/2026).
   O Monitoramento rastreia o que vem do PJe e dos complementos do acervo. Esta rota dá o estado de cada fonte e recebe,
   da leitura automática (ou sob pedido) das tarefas do PJe feita pela HERO, a carga que atualiza o acervo fonte.

   GET  /api/pauta?fontes=1
        { fonte:{em,n?}, djen:{em, documentos_novos, atualizados, registrados}, datajud:{em, prox}, pje:{ultimo, historico[]} }
   POST /api/pauta?fontes=1&carga=1  { linhas:[{colunas do Painel gerencial}], tarefas:{nome:n}, lidoEm, origem, incompleto }
        Só o gestor. Grava acervo/entrada/<data-hora>.json no formato da carga do Caput (padrao/acervo-fonte.js › montarCarga),
        com papel "tarefa" (lista de tarefa: atualiza o paradeiro e acrescenta quem faltava; ninguém sai da fonte) — o Action
        "Acervo fonte · atualizar" aplica. Trava, como no botão Buscar no PJe do Caput: não grava leitura incompleta nem a que
        trouxer menos de 80% dos processos da fonte (409, com o motivo). Registra o envio em apoio/fontes-pje.json. */
const L = require('./_lib');
const dg = s => String(s || '').replace(/\D/g, '');
const ARQ = 'apoio/fontes-pje.json', PASTA = 'acervo/entrada/';

async function ultimoCommit(rel) {
  try { const j = await L.gh('/commits?path=' + encodeURIComponent(rel) + '&per_page=1'); return j && j[0] ? j[0].commit.committer.date : ''; } catch (e) { return ''; }
}
/* DataJud: 0h13, 6h13, 12h13 e 18h13 UTC (acervo-fonte.yml › schedule) */
function proxDatajud(agora) {
  const a = new Date(agora || Date.now());
  for (let k = 0; k < 6; k++) { const d = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate(), 6 * k, 13)); if (d > a) return d.toISOString(); }
  return '';
}
async function lerRegistro() {
  try { const { dados, sha } = await L.lerJson(ARQ); return { dados: dados && typeof dados === 'object' ? dados : {}, sha }; }
  catch (e) { if (e.status === 404) return { dados: {}, sha: undefined }; throw e; }
}
async function nFonte() {
  try { const { txt } = await L.lerGrande('acervo/fonte.json'); const j = JSON.parse(txt); return Array.isArray(j.registros) ? j.registros.length : 0; } catch (e) { return 0; }
}
function nomeCarga(t) {
  const d = new Date(t - 4 * 3600e3), p = n => ('0' + n).slice(-2);
  return PASTA + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + '-' + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + '-hero.json';
}
const COLS = ['Número do Processo', 'Classe', 'Assunto', 'Tarefa', 'Etiquetas', 'Prioridade', 'Data de Chegada', 'Polo Ativo', 'Polo Passivo',
  'Órgão Julgador', 'Colegiado', 'Sigiloso', 'Liminar Pendente', 'Cargo Judicial', 'Peso Prioridade', 'Data Último Movimento'];

/* 0.88.35 (pedido do gestor): o Monitoramento separado pelo objeto — Saídas do gabinete (votos liberados, decisões e acórdãos
   assinados, publicações e quem saiu do gabinete) no período, e os processos não triados (urgência ativa primeiro, depois os
   mais antigos na tarefa). Lê a fonte, a ficha (operacional) e o arquivo; só leitura. */
const DT = v => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v || '')); return m ? m[1] : ''; };
const S = v => (v == null ? '' : String(v)).trim();
async function objetos(dias, per) {
  dias = Math.max(1, Math.min(60, dias || 7));
  let hoje = L.diaLocal ? L.diaLocal(Date.now()) : new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
  let corte = new Date(Date.parse(hoje + 'T12:00:00Z') - (dias - 1) * 864e5).toISOString().slice(0, 10);
  /* 0.88.38: período escolhido nos relatórios (de/ate, até 62 dias) */
  const ok = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  if (per && ok(per.de) && ok(per.ate) && per.de <= per.ate && (Date.parse(per.ate) - Date.parse(per.de)) / 864e5 <= 62) { corte = per.de; hoje = per.ate; dias = Math.round((Date.parse(per.ate) - Date.parse(per.de)) / 864e5) + 1; }
  const [esc, chg, fo, op, ar] = await Promise.all([L.lerJson('apoio/regras/escopo-triagem.json').then(r => r.dados).catch(() => null), L.lerJson('apoio/chegadas.json').then(r => r.dados).catch(() => null), L.lerGrande('acervo/fonte.json'), L.lerGrande('acervo/operacional.json').catch(() => ({ txt: '{}' })), L.lerGrande('acervo/operacional-arquivo.json').catch(() => ({ txt: '{}' }))]);
  const F = JSON.parse(fo.txt).registros || [], O = {}, FX = {};
  (JSON.parse(op.txt).registros || []).forEach(r => { O[dg(r.processo)] = r; });
  F.forEach(r => { FX[dg(r.processo || r.Processo)] = r; });
  const caso = (k, r) => { const f = FX[k] || {}; return { classe: S(f.classe_judicial || f.Classe), assunto: S(f.Assunto || f.assunto_judicial || f.Assunto_Principal), tarefa: S(f.tarefa_atual) }; };
  /* saídas no período */
  const said = [], noP = d => d && d >= corte && d <= hoje;
  Object.keys(O).forEach(k => { const r = O[k], p = r.producao || {}, c = caso(k, r), dest = S(p.Destino);
    const add = (tipo, d) => { if (noP(d)) said.push(Object.assign({ cnj: r.processo, tipo, data: d, destino: dest, ato: S(p['Mono - Tipo de ato']) }, c)); }; /* ato: 1/1/2027, para contar as decisões terminativas */
    add('liberacao', DT(p['Data da Liberação']));
    add('assinatura', DT(p['Data da Assinatura']));
    add('acordao', DT(p['Acórdão - Assinado']));
    add('publicacao', DT(p['Mono - Data da publicação']) || '');
    add('publicacao', DT(p['Acórdão - Data da publicação']));
  });
  (JSON.parse(ar.txt).registros || []).forEach(r => { const d = DT((r.origem || {}).saiu_do_gabinete); if (noP(d)) said.push({ cnj: r.processo, tipo: 'saiu', data: d, destino: S((r.producao || {}).Destino), classe: S((r.origem || {}).classe_anterior || ''), assunto: '', tarefa: S((r.origem || {}).tarefa_anterior || '') }); });
  said.sort((a, b) => b.data.localeCompare(a.data) || a.tipo.localeCompare(b.tipo));
  const cont = {}; said.forEach(x => { cont[x.tipo] = (cont[x.tipo] || 0) + 1; });
  /* 0.88.39 (pedido do gestor): a triagem com o funil da Triagem do Ex Officio (as mesmas regras do Cognitio, padrao/triagem-funil.js):
     nas tarefas do escopo da triagem (apoio/regras/escopo-triagem.json › triar), Não triados · Com pendência · Prontos · monocrática ·
     Prontos · sessão; "nt" (Não triados) segue como antes para o painel e os relatórios */
  const FUN = require('../../../padrao/triagem-funil.js'), noEscopo = FUN.escopo(esc), U = [], porT = {};
  F.forEach(f => { const cnj = f.processo || f.Processo, k = dg(cnj); if (!cnj || !noEscopo(f.tarefa_atual || '')) return;
    const o0 = O[k] || {}, row = Object.assign({}, o0.origem || {}, o0.triagem || {}, o0.pauta || {}, o0.producao || {}), t = o0.triagem || {}, o = FUN.proc(f, row);
    o.urg = !!S(t['Urgência']) && !/^(Apreciada|Afastada)/.test(S(t['Urgência - Apreciação'])); o.urgencia = o.urg ? S(t['Urgência']) : '';
    o.responsavel = S((o0.origem || {})['Responsável']); o.status = S(t['Status da triagem']) || 'A triar'; o.inteiroTeor = S((o0.origem || {})['Autos - Inteiro teor']);
    U.push(o); });
  const FN = FUN.funil(U), ord = (a, b) => (b.urg - a.urg) || String(a.desde || '9').localeCompare(String(b.desde || '9'));
  const enx = o => ({ cnj: o.cnj, urg: o.urg, urgencia: o.urgencia, classe: o.classe, cl: o.cl, assunto: o.assunto, tarefa: o.tarefa, desde: o.desde, responsavel: o.responsavel, status: o.status, inteiroTeor: o.inteiroTeor, dest: o.dest.t, pend: o.pend, cand: o.candT || '', apto: o.apto });
  const triagem = {}; ['nao', 'pend', 'mono', 'ses'].forEach(c => { const L = FN[c].sort(ord); triagem[c] = { n: L.length, urg: L.filter(x => x.urg).length, itens: L.slice(0, 500).map(enx) }; });
  const nt = FN.nao.slice().sort(ord).map(enx); nt.forEach(x => { porT[x.tarefa || '—'] = (porT[x.tarefa || '—'] || 0) + 1; });
  /* entradas no período: as chegadas registradas pela HERO (apoio/chegadas.json), só as das tarefas de entrada (como _chegadas.js › deEntrada) */
  const ENT = /^\s*(recebidos da unidade|recebidos com (ed|embargos)|triagem de gabinete|analisar tipo de decis)/i, ent = [];
  ((chg && chg.registros) || []).forEach(r => { const d = DT(r.dia || r.em); if (!noP(d) || (r.tarefa && !ENT.test(r.tarefa))) return; ent.push(Object.assign({ cnj: r.cnj || r.k, data: d, urg: !!r.urg, motivos: r.motivos || [] }, caso(dg(r.cnj || r.k)), { tarefa: S(r.tarefa) })); /* classe e assunto: 1/1/2027, perfil de entrada */ });
  ent.sort((a, b) => b.data.localeCompare(a.data) || (b.urg - a.urg));
  /* atualizações projetadas pelo DJEN (última disponibilização no período) e pelo DataJud (último movimento no período), por processo da fonte */
  const dje = [], dju = [];
  F.forEach(f => { const cnj = f.processo || f.Processo; if (!cnj) return; const c = { classe: S(f.classe_judicial || f.Classe), assunto: S(f.Assunto || f.assunto_judicial || f.Assunto_Principal), tarefa: S(f.tarefa_atual) };
    const d1 = DT(f['DJEN · Última disponibilização']); if (noP(d1)) dje.push(Object.assign({ cnj, data: d1, doc: S(f['DJEN · Último documento']), com: S(f['DJEN · Última comunicação']), link: /^https:\/\/pje2g\.trf3\.jus\.br/.test(S(f['DJEN · Último link'])) ? S(f['DJEN · Último link']) : '' }, c));
    const d2 = DT(f['DataJud · Data movimento']); if (noP(d2)) dju.push(Object.assign({ cnj, data: d2, mov: S(f['DataJud · Último movimento']) }, c)); });
  dje.sort((a, b) => b.data.localeCompare(a.data)); dju.sort((a, b) => b.data.localeCompare(a.data));
  return { hoje, dias, de: corte, entradas: { n: ent.length, urg: ent.filter(x => x.urg).length, itens: ent.slice(0, 1500) }, saidas: { cont, itens: said.slice(0, 1500) }, atualizacoes: { djen: { n: dje.length, itens: dje.slice(0, 400) }, datajud: { n: dju.length, itens: dju.slice(0, 400) } }, naoTriados: { n: nt.length, urg: nt.filter(x => x.urg).length, porTarefa: porT, itens: nt.slice(0, 600) }, triagem };
}
async function handler(req, res, u) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.objetos) {
      const ac = L.gestor(u) ? {} : await L.acessos(u).catch(() => ({}));
      if (!L.gestor(u) && !ac.monitoramento && !ac.desembargador) return res.status(403).json({ erro: 'O Monitoramento é do gestor, do Desembargador e de quem o gestor designar.' }); /* 0.88.36: o Desembargador vê as entradas e saídas do dia no Calendário */
      return res.status(200).json(await objetos(Number((req.query || {}).dias) || 7, { de: (req.query || {}).de, ate: (req.query || {}).ate }));
    }
    if (req.method === 'GET') {
      const [fonteEm, djen, djuEm, reg] = await Promise.all([ultimoCommit('acervo/fonte.json'),
        L.lerJson('acervo/djen/ultimo-relatorio.json').then(r => r.dados).catch(() => null), ultimoCommit('acervo/datajud/ultimo-relatorio.json'), lerRegistro().catch(() => ({ dados: {} }))]);
      const fo = (djen && djen.fonte) || {}, fi = (djen && djen.ficha) || {};
      return res.status(200).json({
        fonte: { em: fonteEm },
        djen: djen ? { em: djen.em || djen.gerado_em || '', documentos_novos: djen.documentos_novos || 0, atualizados: (fo.com_djen_novos || 0) + (fo.atualizados || 0), registrados: fi.registrados || 0, horario: '6h40' } : { falhou: true, horario: '6h40' },
        datajud: { em: djuEm, prox: proxDatajud() },
        pje: { ultimo: reg.dados.ultimo || null, historico: (reg.dados.historico || []).slice(-20) }
      });
    }
    if (req.method === 'POST' && req.query.carga) {
      if (!L.gestor(u)) return res.status(403).json({ erro: 'Atualizar o acervo fonte pela leitura do PJe é só do gestor.' });
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      if (b.incompleto) return res.status(409).json({ erro: 'Leitura incompleta do PJe: não enviei. Confira no Caput › Atualizar o acervo.', trava: 'incompleta' });
      const linhas = (Array.isArray(b.linhas) ? b.linhas : []).filter(l => l && dg(l['Número do Processo']).length === 20)
        .map(l => { const o = {}; COLS.forEach(c => { o[c] = l[c] == null || l[c] === '' ? null : String(l[c]).slice(0, 400); }); return o; });
      if (!linhas.length) return res.status(400).json({ erro: 'A leitura não trouxe processos.' });
      const n = await nFonte();
      if (n && linhas.length < 0.8 * n) return res.status(409).json({ erro: 'A leitura trouxe ' + linhas.length + ' processos e a fonte tem ' + n + ' (menos de 80%): não enviei. Confira no Caput › Atualizar o acervo.', trava: '80', lidos: linhas.length, fonte: n });
      const agora = Date.now(), caminho = nomeCarga(agora), tarefas = {};
      linhas.forEach(l => { const t = l.Tarefa || ''; if (t) tarefas[t] = (tarefas[t] || 0) + 1; });
      const nomeArq = 'PJe · tarefas do gabinete (HERO, leitura ' + (b.origem === 'auto' ? 'automática' : 'sob pedido') + ')';
      const carga = { schema: 'gabA.acervo.carga', versao: 2, enviado_em: new Date(agora).toISOString(), origem: 'hero-monitoramento',
        arquivos: [{ nome: nomeArq, tipo: 'pje', papel: 'tarefa', linhas }] };
      const { dados } = await lerRegistro();
      const ultimo = { em: new Date(agora).toISOString(), lidoEm: String(b.lidoEm || ''), por: u, origem: b.origem === 'auto' ? 'auto' : 'pedido', processos: linhas.length, tarefas: Object.keys(tarefas).length, fonte: n, carga: caminho };
      const hist = (dados.historico || []).concat([ultimo]).slice(-60);
      await L.commitArquivos([{ path: caminho, txt: JSON.stringify(carga) }, { path: ARQ, txt: JSON.stringify({ schema: 'gabA.fontes-pje', ultimo, historico: hist }, null, 1) + '\n' }],
        'Acervo fonte: carga da leitura ' + (ultimo.origem === 'auto' ? 'automática' : 'sob pedido') + ' do PJe pela HERO (' + linhas.length + ' processos em ' + ultimo.tarefas + ' tarefas)');
      return res.status(200).json({ ok: true, ultimo });
    }
    return res.status(405).json({ erro: 'Método não aceito.' });
  } catch (e) { return res.status(e.status === 409 ? 409 : 500).json({ erro: (e && e.message) || String(e) }); }
}
module.exports = handler;
module.exports.proxDatajud = proxDatajud;
module.exports.nomeCarga = nomeCarga;
module.exports.objetos = objetos;
