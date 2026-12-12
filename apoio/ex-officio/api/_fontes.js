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

async function handler(req, res, u) {
  res.setHeader('Cache-Control', 'no-store');
  try {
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
