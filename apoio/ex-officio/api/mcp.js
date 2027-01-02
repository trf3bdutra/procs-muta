/* Conector do Gabinete CMT para o Claude (MCP por HTTP), usado pelos widgets do Desembargador no iPhone.
   Só entram o Desembargador (perfil de apoio/acessos.json) e o gestor. Nada novo é decidido aqui: as leituras usam as
   mesmas regras do painel (/cmt) e as gravações passam pela mesma função do painel (_cmt.js), com o mesmo registro de atividades.
   "Informar liberação" grava a data no Gabinete CMT; não libera o voto no PJe.

   Endereços (rewrites no vercel-caput.yml):
     POST /api/mcp                                        chamadas do Claude, com Authorization: Bearer
     GET  /.well-known/oauth-protected-resource[/api/mcp] e /.well-known/oauth-authorization-server
     POST /api/mcp?rota=registrar · GET|POST ?rota=autorizar · POST ?rota=token

   Acesso (OAuth 2.1 com PKCE): a pessoa entra com o nome e a senha do Ex Officio. Códigos e tokens são assinados com uma
   chave derivada de CMT_SESSION_SECRET e não ficam gravados em lugar nenhum. Trocar a senha da pessoa (ou o segredo)
   derruba os acessos dela. Só os endereços de retorno do próprio Claude são aceitos. */
const crypto = require('crypto');
const L = require('./_lib');

const RETORNOS = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
const CLIENTE = 'claude-gabinete-cmt';
const VALE = { codigo: 60e3, acesso: 3600e3, renovar: 30 * 864e5 };
const ETAPAS = ['pendente', 'minutado', 'corrigido', 'liberado'];
const MOTIVOS = ['Rever o dispositivo', 'Rever a fundamentação', 'Rever a ementa', 'Conferir IDs e dados', 'Falar comigo antes de concluir'];
const dg = s => String(s || '').replace(/\D/g, '');
const hoje = () => L.diaLocal(Date.now());
const dias = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const erro = (status, msg) => Object.assign(new Error(msg), { status });

/* ---------- tokens ---------- */
function chave() {
  const s = process.env.CMT_SESSION_SECRET;
  if (!s || s.length < 24) throw new Error('CMT_SESSION_SECRET ausente ou curto');
  return crypto.createHmac('sha256', s).update('conector-claude').digest();
}
const mac = v => crypto.createHmac('sha256', chave()).update(v).digest('base64url');
const mesmo = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
/* marca da senha em vigor: muda quando a senha muda, e com isso os tokens antigos deixam de valer */
function marca(nome) {
  let u = {}; try { u = JSON.parse(process.env.CMT_USERS_JSON || '{}'); } catch (e) {}
  const k = Object.keys(u).find(x => L.norm(x) === L.norm(nome)), s = k ? String(u[k]) : String(process.env.TEAM_LOGIN_PASSWORD || '');
  /* a conta do Desembargador tem também a senha própria da entrada "Dr. Carlos Muta" (_lib.js › DES_LOGIN): mudou uma ou outra, os acessos dele caem */
  const des = L.norm(nome) === L.norm(process.env.CMT_CONTA_DESEMBARGADOR || 'CM') ? '|' + String(process.env.CMT_SENHA_DESEMBARGADOR || '') : '';
  return mac('senha|' + L.norm(nome) + '|' + s + des).slice(0, 16);
}
function emitir(tipo, nome, mais) {
  const v = Buffer.from(JSON.stringify(Object.assign({ t: tipo, u: nome, m: marca(nome), e: Date.now() + VALE[tipo] }, mais))).toString('base64url');
  return v + '.' + mac(v);
}
function ler(tipo, tok) {
  const [v, s] = String(tok || '').split('.');
  if (!v || !s || !mesmo(mac(v), s)) return null;
  let o; try { o = JSON.parse(Buffer.from(v, 'base64url').toString()); } catch (e) { return null; }
  return o.t === tipo && o.e > Date.now() && mesmo(o.m, marca(o.u)) ? o : null;
}
async function permitido(nome) { return L.gestor(nome) || !!(await L.acessos(nome)).desembargador; }

/* ---------- OAuth ---------- */
const base = req => 'https://' + String(req.headers['x-forwarded-host'] || req.headers.host || 'www.gabinete-cmt.com').split(',')[0].trim();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function pagina(res, status, q, aviso) {
  const campos = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'response_type', 'resource', 'scope']
    .map(k => '<input type="hidden" name="' + k + '" value="' + esc((q || {})[k]) + '">').join('');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.status(status).send('<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gabinete CMT · acesso do Claude</title><style>' +
    'body{margin:0;background:#fbfaf5;color:#1c3344;font:16px/1.5 Inter,system-ui,sans-serif}main{max-width:380px;margin:8vh auto;padding:0 20px}h1{font:400 28px/1.2 Georgia,serif;border-top:2px solid #1b5878;padding-top:14px}' +
    'label{display:block;margin:14px 0 4px}input{box-sizing:border-box;width:100%;padding:11px;border:1px solid #c8c3b6;border-radius:0;font:inherit;background:#fff;color:inherit}button{margin-top:18px;width:100%;padding:12px;border:0;background:#1b5878;color:#fff;font:inherit}.a{color:#a7433d}</style>' +
    '<main><h1>Gabinete CMT</h1>' + (q === null ? '' : '<p>O Claude pede acesso para ler a pauta, as urgências e as diligências e para registrar, em seu nome, liberações, etapas, assinaturas, designações e devolutivas.</p>') +
    (aviso ? '<p class="a" role="alert">' + esc(aviso) + '</p>' : '') +
    (q === null ? '' : '<form method="post" action="/api/mcp?rota=autorizar">' + campos + '<label for="u">Nome, como na entrada do Ex Officio</label><input id="u" name="usuario" autocomplete="username" required><label for="s">Senha do Ex Officio</label><input id="s" name="senha" type="password" autocomplete="current-password" required><button>Permitir</button></form>') + '</main></html>');
}
function corpo(req) {
  const b = req.body;
  if (b && typeof b === 'object' && !Buffer.isBuffer(b)) return b;
  const t = String(b || ''); try { return JSON.parse(t); } catch (e) { return Object.fromEntries(new URLSearchParams(t)); }
}
async function autorizar(req, res) {
  const q = req.method === 'POST' ? corpo(req) : req.query || {};
  /* pedido que não veio do Claude: nunca redireciona */
  if (q.client_id !== CLIENTE || !RETORNOS.includes(q.redirect_uri)) return pagina(res, 400, null, 'Pedido de acesso inválido.');
  if (q.response_type !== 'code' || q.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(String(q.code_challenge || ''))) return pagina(res, 400, null, 'Pedido de acesso incompleto.');
  if (q.resource && q.resource !== base(req) + '/api/mcp') return pagina(res, 400, null, 'Pedido de acesso para outro serviço.');
  if (req.method !== 'POST') return pagina(res, 200, q, '');
  const LOGIN = require('./login'), anota = (n, f) => Promise.race([Promise.resolve(LOGIN.registrarEntrada(n, 'Conector do Claude', f)).catch(() => {}), new Promise(r => setTimeout(r, 2000))]);
  const nome = L.conferir(q.usuario, q.senha);
  if (!nome) {
    await anota(L.equipe().find(x => L.norm(x) === L.norm(q.usuario)) || 'nome não cadastrado', true);
    await new Promise(r => setTimeout(r, 300));
    return pagina(res, 401, q, 'Nome ou senha não conferem.');
  }
  if (!(await permitido(nome))) return pagina(res, 403, q, 'Este acesso é só do Desembargador e do gestor.');
  await anota(nome);
  const u = new URL(q.redirect_uri);
  u.searchParams.set('code', emitir('codigo', nome, { r: q.redirect_uri, d: q.code_challenge }));
  if (q.state) u.searchParams.set('state', q.state);
  res.setHeader('Location', u.toString()); return res.status(302).end();
}
async function token(req, res) {
  const b = corpo(req), nega = () => res.status(400).json({ error: 'invalid_grant' });
  let o;
  if (b.grant_type === 'authorization_code') {
    o = ler('codigo', b.code);
    if (!o || o.r !== b.redirect_uri || (b.client_id && b.client_id !== CLIENTE)) return nega();
    if (!mesmo(crypto.createHash('sha256').update(String(b.code_verifier || '')).digest('base64url'), o.d)) return nega();
  } else if (b.grant_type === 'refresh_token') { o = ler('renovar', b.refresh_token); if (!o) return nega(); }
  else return res.status(400).json({ error: 'unsupported_grant_type' });
  if (!(await permitido(o.u))) return nega();
  return res.status(200).json({ access_token: emitir('acesso', o.u), token_type: 'Bearer', expires_in: VALE.acesso / 1000, refresh_token: emitir('renovar', o.u), scope: 'gabinete' });
}

/* ---------- leituras ---------- */
const etapaDe = i => i.dataLiberacao ? 'liberado' : i.dataCorrecao ? 'corrigido' : i.dataMinuta ? 'minutado' : 'pendente';
const opc = async (rel, vazio) => { try { return (await L.lerJson(rel)).dados; } catch (e) { if (e.status === 404) return vazio; throw e; } };
const MARCOS = { pautarAte: 'Pautar até', inicioPreparacao: 'Início da preparação', entregaMinutas: 'Entrega das minutas', liberacao: 'Liberação' };

async function verPauta(a) {
  const cal = await opc('acervo/sessoes/calendario.json', {}), hj = hoje();
  const visiveis = (cal.sessoes || []).filter(s => s.publicada || s.marcosPublicados).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  const pubs = visiveis.filter(s => s.publicada);
  const alvo = L.dataOk(a.sessao) ? a.sessao : ((pubs.find(s => s.date >= hj) || pubs[pubs.length - 1] || {}).date || '');
  const s = pubs.find(x => x.date === alvo);
  if (!s) throw erro(404, alvo ? 'A pauta de ' + alvo + ' não está publicada.' : 'Nenhuma pauta publicada.');
  const d = await opc('acervo/sessoes/' + alvo + '.json', {}), previa = !(d.itens || []).length, lista = previa ? d.previa || [] : d.itens;
  const totais = { processos: lista.length }, serv = {};
  ETAPAS.forEach(e => { totais[e] = lista.filter(i => etapaDe(i) === e).length; });
  lista.forEach(i => { const n = i.servidor || 'Sem designação', x = serv[n] = serv[n] || { nome: n, total: 0, pendente: 0, minutado: 0, corrigido: 0, liberado: 0 }; x.total++; x[etapaDe(i)]++; });
  const limite = Math.min(Math.max(1, Number(a.limite) || 20), 60);
  const filtro = lista.filter(i => (!a.etapa || etapaDe(i) === a.etapa) && (!a.servidor || L.norm(i.servidor) === L.norm(a.servidor)));
  /* primeiro o que depende do Desembargador: corrigido e ainda não liberado */
  const peso = i => ({ corrigido: 0, minutado: 1, pendente: 2, liberado: 3 })[etapaDe(i)];
  const itens = filtro.map((i, n) => [i, n]).sort((x, y) => peso(x[0]) - peso(y[0]) || x[1] - y[1]).slice(0, limite).map(([i]) => ({
    cnj: i.cnj, item: String(i.item || ''), classe: String(i.classe || '').split(' - ')[0], assunto: String(i.assunto || '').slice(0, 90), servidor: i.servidor || '', corretor: i.corretor || '',
    etapa: etapaDe(i), resultado: /^(Retirado|Adiado)$/i.test(i.resultado || '') ? i.resultado : '', meta: String((i.ctl || {}).meta || ''), intercorrencia: !!((i.ctl || {}).intercor && !(i.ctl || {}).intercorOk) }));
  /* últimos andamentos da pauta: a etapa mais avançada de cada processo, da data mais nova para a mais antiga */
  const passo = { liberado: 'dataLiberacao', corrigido: 'dataCorrecao', minutado: 'dataMinuta' }, pesoM = { liberado: 0, corrigido: 1, minutado: 2 };
  const andamentos = lista.filter(i => passo[etapaDe(i)]).map(i => ({ cnj: i.cnj, item: String(i.item || ''), etapa: etapaDe(i), em: String(i[passo[etapaDe(i)]] || '').slice(0, 10), servidor: i.servidor || '', corretor: i.corretor || '' }))
    .filter(x => L.dataOk(x.em)).sort((x, y) => y.em.localeCompare(x.em) || pesoM[x.etapa] - pesoM[y.etapa]);
  const prazos = visiveis.flatMap(x => Object.keys(MARCOS).filter(k => L.dataOk((x.marcos || {})[k])).map(k => ({ sessao: x.date, marco: MARCOS[k], data: x.marcos[k] })))
    .filter(p => p.data >= hj).sort((x, y) => x.data.localeCompare(y.data)).slice(0, 8);
  return { hoje: hj, sessao: { data: alvo, hora: s.hora || '', dias: dias(alvo, hj), previa }, totais, encontrados: filtro.length, itens, andamentos: andamentos.slice(0, 20), andamentosHoje: andamentos.filter(x => x.em === hj).length,
    servidores: Object.values(serv).sort((x, y) => y.total - x.total).slice(0, 20), prazos, sessoes: pubs.filter(x => x.date >= hj).slice(0, 6).map(x => x.date) };
}

async function verGabinete(a, u) {
  const FICHA = require('./_ficha'), MONO = require('./_mono'), CH = require('./_chegadas'), hj = hoje();
  const [{ doc }, novas, chd, pen, equ] = await Promise.all([FICHA.lerOpLeitura(), require('./_urgbase').filtro(), opc('apoio/chegadas.json', {}), opc('apoio/equipe-pendencias.json', {}), opc('apoio/equipe.json', {})]);
  const urg = [], assinar = [], tipos = {}; let historicas = 0;
  (doc.registros || []).forEach(r => {
    const mono = (r.producao || {}).Destino === 'Monocrática', temUrg = !!(r.triagem || {})['Urgência'];
    if (!mono && !temUrg) return;
    const i = MONO.item(r), c = i.ctl || {};
    if (i.mono && i.dataLiberacao && !i.assinado) assinar.push({ cnj: i.cnj, ato: String((r.producao || {})['Mono - Tipo de ato'] || ''), servidor: i.servidor, desde: String(i.dataLiberacao).slice(0, 10), urgente: !!c.urgTipo && !/^(Apreciada|Afastada)/.test(String(c.urgSit || '')) });
    /* só a pendência declarada na ficha; "Não verificado" não conta como pedido à espera */
    if (!c.urgTipo || !/^Pendente/.test(String(c.urgSit || ''))) return;
    tipos[c.urgTipo] = (tipos[c.urgTipo] || 0) + 1;
    const em = L.dataOk(String(c.urgEm || '').slice(0, 10)) ? String(c.urgEm).slice(0, 10) : '', nova = novas(i.cnj);
    if (!nova) historicas++;
    urg.push({ cnj: i.cnj, tipo: c.urgTipo, nivel: c.urgNivel || '', desde: em, espera: em ? dias(hj, em) : null, servidor: i.servidor, etapa: etapaDe(i), nova });
  });
  urg.sort((x, y) => (y.nova - x.nova) || ((y.espera == null ? -1 : y.espera) - (x.espera == null ? -1 : x.espera)));
  assinar.sort((x, y) => (y.urgente - x.urgente) || x.desde.localeCompare(y.desde));
  const ch = (chd.registros || []).filter(CH.deEntrada).sort((x, y) => String(y.em).localeCompare(String(x.em)));
  const ETP = { todo: 'A fazer', doing: 'Em andamento', review: 'Em revisão' }, abertas = (pen.registros || []).filter(t => !t.excluida && ETP[t.stage])
    .map(t => ({ titulo: String(t.title || '').slice(0, 90), responsavel: t.assignee || '', de: t.creator || '', etapa: ETP[t.stage], prioridade: t.urgency || '', prazo: L.dataOk(t.dueDate) ? t.dueDate : '', vencida: L.dataOk(t.dueDate) && t.dueDate < hj, cnj: t.numero || '' }))
    .sort((x, y) => (y.vencida - x.vencida) || (L.norm(y.de) === L.norm(u)) - (L.norm(x.de) === L.norm(u)) || (x.prazo || '9').localeCompare(y.prazo || '9'));
  const pessoas = (equ.registros || []).filter(r => r.nome && r.ativo !== false);
  return { hoje: hj,
    urgencias: { pendentes: urg.length, novas: urg.length - historicas, historicas, semData: urg.filter(x => !x.desde).length, tipos: Object.entries(tipos).sort((x, y) => y[1] - x[1]).map(([tipo, n]) => ({ tipo, n })), itens: urg.slice(0, 20) },
    chegadas: { hoje: ch.filter(x => x.dia === hj).length, urgentesHoje: ch.filter(x => x.dia === hj && x.urg).length, ultimoDia: (ch[0] || {}).dia || '', itens: ch.slice(0, 12).map(x => ({ cnj: x.cnj, dia: x.dia, urgente: !!x.urg, motivos: (x.motivos || []).slice(0, 3), tarefa: x.tarefa || '' })) },
    diligencias: { abertas: abertas.length, vencidas: abertas.filter(x => x.vencida).length, itens: abertas.slice(0, 20) },
    assinatura: { total: assinar.length, itens: assinar.slice(0, 20) },
    equipe: { minutantes: pessoas.filter(r => r.minuta === true).map(r => r.nome), corretores: pessoas.filter(r => r.papel === 'assessoria' && !['RENATO', 'CM'].includes(L.norm(r.nome))).map(r => r.nome) },
    motivosDevolutiva: MOTIVOS };
}

/* ficha resumida, em blocos de leitura para a tela pequena: só o que está preenchido; processo sigiloso não traz partes nem textos */
const limpo = (v, n) => { const x = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); if (x.length <= n) return x; const c = x.slice(0, n - 1), i = c.lastIndexOf(' '); return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[ ,;:(]+$/, '') + '…'; };
/* a tela pequena mostra um trecho inteiro por vez: até 300 letras, cortado no fim da frase, no ponto e vírgula ou, sem isso, na palavra */
function trechos(x, n = 300) {
  const out = []; let r = x;
  while (r.length > n) { const c = r.slice(0, n), i = [/^.*[.!?](?= )/s, /^.*;(?= )/s, /^.*,(?= )/s, /^.*(?= )/s].map(q => (q.exec(c) || [''])[0].length).find(k => k > n * 0.4) || n; out.push(r.slice(0, i).trim()); r = r.slice(i).trim(); }
  return out.concat(r || []);
}
const VAZIO = /^(não verificado|não se aplica|none)?$/i;
async function verFicha(a) {
  const F = require('./_ficha'), k = dg(a.cnj), hj = hoje();
  const [{ doc }, fonte, cal] = await Promise.all([F.lerOpLeitura(), F.fonteDe(a.cnj), opc('acervo/sessoes/calendario.json', {})]);
  const r = (doc.registros || []).find(x => dg(x.processo) === k);
  let ses = '', it = null;
  for (const x of (cal.sessoes || []).filter(y => y.publicada && y.date >= hj).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 4)) {
    it = ((await opc('acervo/sessoes/' + x.date + '.json', {})).itens || []).find(i => dg(i.cnj) === k) || null;
    if (it) { ses = x.date; break; }
  }
  if (!r && !fonte && !it) throw erro(404, 'Processo sem ficha.');
  const t = (r || {}).triagem || {}, p = (r || {}).producao || {}, o = (r || {}).origem || {}, f = fonte || {}, m = r ? require('./_mono').item(r) : {}, q = it || m;
  const sigiloso = !!require('./_sigilo').sigiloDe(fonte);
  const out = { cnj: (r || it || f).processo || (it || {}).cnj || a.cnj, sigiloso, classe: limpo(f['DataJud · Classe'] || f.classe_judicial || (it || {}).classe, 60), assunto: sigiloso ? '' : limpo((it || {}).assunto || f.Assunto, 90),
    tarefa: limpo(f.tarefa_atual, 70), sessao: ses, item: it ? String(it.item || '') : '', destino: String(p.Destino || ''), etapa: etapaDe(q), servidor: q.servidor || '', corretor: q.corretor || '', blocos: [] };
  if (sigiloso) return out;
  const B = (titulo, texto, n) => { const x = limpo(texto, n || 900); if (x && !VAZIO.test(x)) trechos(x).forEach((y, i) => out.blocos.push({ titulo: titulo + (i ? ' (' + (i + 1) + ')' : ''), texto: y })); };
  const par = (rot, v) => { const x = limpo(v, 90); return x && !VAZIO.test(x) ? rot + ': ' + x : ''; };
  const caso = limpo(t['Detalhamento do caso'] || t.Tema, 400);
  B('Urgência', [t['Urgência'], t['Urgência - Nível'], t['Urgência - Apreciação'], t['Urgência - Observação']].map(v => limpo(v, 300)).filter(v => !VAZIO.test(v)).join(' · '), 500);
  B('Caso', caso, 400);
  B('Partes', [f.polo_ativo, f.polo_passivo].map(v => limpo(v, 120)).filter(Boolean).join(' × ') || (it || {}).partes, 260);
  B('Síntese fática', t['Síntese Fática']);
  B('Síntese processual', t['Síntese Processual']);
  B('Questões', t['Alegações']);
  B('Sentença', o['Sentença - Decisão'] || o['Sentença - Resultado']);
  B('Admissibilidade', [par('Tempestividade', t.Tempestividade), par('Preparo', t.Preparo), par('Representação', t['Representação']), par('Cabimento', t['Cabimento recursal']), par('Dialeticidade', t.Dialeticidade), par('Inovação', t['Inovação recursal'])].filter(Boolean).join('. '), 500);
  B('Proposta', p['Mono - Título'] || t['Proposta de julgamento'], 500);
  B('Próxima ação', o['Próxima ação'], 300);
  return out;
}

/* notificações do Desembargador: dúvida dirigida a ele, pedido de retirada ou de adiamento, pedido de sustentação oral ou de
   preferência, urgência que chegou, decisão urgente para assinar e o que ficou minutado e corrigido. Dúvida, pedido e assinatura ficam
   enquanto pendentes; os demais, sete dias. Com elas vem o resumo do dia */
const PEDIDO = /^Pedido de (retirada|adiamento)\b/i;
const diaDe = v => { const x = String(v || ''); return /T\d/.test(x) && Number.isFinite(Date.parse(x)) ? L.diaLocal(Date.parse(x)) : x.slice(0, 10); };
const horaDe = v => (/T\d/.test(String(v || '')) && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleTimeString('pt-BR', { timeZone: 'America/Cuiaba', hour: '2-digit', minute: '2-digit' }) : '');
async function verAvisos(a, u) {
  const F = require('./_ficha'), MONO = require('./_mono'), CH = require('./_chegadas'), hj = hoje(), out = [];
  const recente = d => { const x = String(d || '').slice(0, 10); return L.dataOk(x) && x <= hj && dias(hj, x) < 7; };
  const [{ doc }, cal, chd, pen, sus, arq] = await Promise.all([F.lerOpLeitura(), opc('acervo/sessoes/calendario.json', {}), opc('apoio/chegadas.json', {}), opc('apoio/equipe-pendencias.json', {}), opc('apoio/sustentacoes.json', {}),
    L.lerGrande('acervo/operacional-arquivo.json').then(x => JSON.parse(x.txt)).catch(() => ({}))]);
  const novo = (tipo, x) => out.push(Object.assign({ tipo, id: '', cnj: '', em: '', hora: '', texto: '', detalhe: '', servidor: '', corretor: '', sessao: '' }, x)), visto = new Set();
  const R = { entradas: 0, entradasUrgentes: 0, saidas: 0, minutas: 0, corrigidas: 0, liberadas: 0, decisoes: 0, prontas: 0 }, sai = new Set(), deHoje = v => String(v || '').slice(0, 10) === hj;
  for (const s of (cal.sessoes || []).filter(y => y.publicada && y.date >= hj).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 4))
    ((await opc('acervo/sessoes/' + s.date + '.json', {})).itens || []).forEach(i => {
      visto.add(dg(i.cnj)); R.minutas += deHoje(i.dataMinuta); R.corrigidas += deHoje(i.dataCorrecao); R.liberadas += deHoje(i.dataLiberacao);
      if (deHoje(i.dataLiberacao)) sai.add(dg(i.cnj));
      if (!i.dataMinuta || !i.dataCorrecao || i.dataLiberacao) return;
      R.prontas++;
      if (recente(i.dataCorrecao)) novo('corrigido', { cnj: i.cnj, em: String(i.dataCorrecao).slice(0, 10), texto: 'Voto minutado e corrigido', servidor: i.servidor || '', corretor: i.corretor || '', sessao: s.date }); });
  (doc.registros || []).forEach(r => {
    const p = r.producao || {}, k = dg(r.processo);
    if (['Data da Liberação', 'Data da Assinatura', 'Acórdão - Assinado', 'Mono - Data da publicação', 'Acórdão - Data da publicação'].some(c => deHoje(p[c]))) sai.add(k);
    if (p.Destino !== 'Monocrática') return;
    const i = MONO.item(r), c = i.ctl || {}; if (!i.mono) return;
    R.decisoes += deHoje(p['Data da Assinatura']);
    if (!visto.has(k)) { R.minutas += deHoje(i.dataMinuta); R.corrigidas += deHoje(i.dataCorrecao); R.liberadas += deHoje(i.dataLiberacao); }
    if (i.assinado) return;
    const urg = !!c.urgTipo && !/^(Apreciada|Afastada)/.test(String(c.urgSit || ''));
    if (i.dataLiberacao && urg) novo('assinar', { cnj: i.cnj, em: String(i.dataLiberacao).slice(0, 10), texto: 'Decisão urgente para assinar', servidor: i.servidor || '', corretor: i.corretor || '' });
    else if (!i.dataLiberacao && i.dataMinuta && i.dataCorrecao && !visto.has(k)) { R.prontas++; if (recente(i.dataCorrecao)) novo('corrigido', { cnj: i.cnj, em: String(i.dataCorrecao).slice(0, 10), texto: 'Decisão minutada e corrigida', servidor: i.servidor || '', corretor: i.corretor || '' }); }
  });
  (arq.registros || []).forEach(r => { if (deHoje((r.origem || {}).saiu_do_gabinete)) sai.add(dg(r.processo)); });
  const ent = (chd.registros || []).filter(CH.deEntrada);
  R.entradas = ent.filter(x => x.dia === hj).length; R.entradasUrgentes = ent.filter(x => x.dia === hj && x.urg).length; R.saidas = sai.size;
  ent.filter(x => x.urg && recente(x.dia)).forEach(x => novo('urgencia', { cnj: x.cnj, em: x.dia, hora: horaDe(x.em), texto: limpo('Urgência' + ((x.motivos || []).length ? ': ' + x.motivos[0] : ' na chegada'), 40) }));
  const dele = [L.norm(u), L.norm(process.env.CMT_CONTA_DESEMBARGADOR || 'CM')];
  (pen.registros || []).filter(t => !t.excluida && t.stage !== 'done').forEach(t => {
    const ped = PEDIDO.exec(String(t.title || ''));
    if (!ped && !dele.includes(L.norm(t.assignee))) return;
    const em = t.criadoEm || t.atualizadoEm || '';
    novo(ped ? 'pedido' : 'duvida', { id: String(t.id || ''), cnj: t.numero || '', em: diaDe(em), hora: horaDe(em), texto: ped ? 'Pedido de ' + ped[1].toLowerCase() : limpo(String(t.title || '').replace(/^Dúvida\s*·\s*[\d.\-]{20,25}\s*·?\s*/i, ''), 60) || 'Dúvida', detalhe: limpo([t.razao, t.description].filter(Boolean).join(' · '), 300), servidor: t.creator || '', sessao: t.sessao || '' });
  });
  (sus.registros || []).filter(p => p.cnj && (!p.data || p.data >= hj) && recente(diaDe(p.vinculadoEm || p.recebidoEm))).forEach(p => { const em = p.vinculadoEm || p.recebidoEm;
    novo(p.tipo === 'Preferência' ? 'preferencia' : 'sustentacao', { cnj: p.cnj, em: diaDe(em), hora: horaDe(em), texto: p.tipo === 'Preferência' ? 'Preferência' : p.tipo === 'Presencial' ? 'Sustentação presencial' : 'Sustentação por vídeo', servidor: limpo(p.advogado, 40), sessao: (p.vinculo || {}).sessao || p.data || '' }); });
  const peso = { assinar: 0, urgencia: 1, pedido: 2, duvida: 3, sustentacao: 4, preferencia: 5, corrigido: 6 };
  out.sort((x, y) => y.em.localeCompare(x.em) || peso[x.tipo] - peso[y.tipo] || y.hora.localeCompare(x.hora));
  return { hoje: hj, total: out.length, deHoje: out.filter(x => x.em === hj).length, responder: out.filter(x => x.id).length, dia: R, itens: out.slice(0, 30) };
}
/* resposta pronta a uma dúvida ou decisão sobre um pedido, como no painel (/cmt): deferir grava também a retirada ou o adiamento na pauta */
const RESPOSTAS = ['De acordo', 'Não autorizo', 'Falar comigo', 'Deferir', 'Indeferir'];
async function responderDeliberacao(a, u) {
  const t = ((await opc('apoio/equipe-pendencias.json', {})).registros || []).find(x => x.id === a.id && !x.excluida);
  if (!t) throw erro(404, 'Pedido ou dúvida não encontrado.');
  if (t.stage === 'done') throw erro(409, 'Já respondido.');
  const ped = PEDIDO.exec(String(t.title || '')), def = /^(Def|Indef)erir$/.test(a.resposta);
  if (!!ped !== def) throw erro(400, ped ? 'Pedido se defere ou se indefere.' : 'Dúvida se responde, não se defere.');
  let texto = a.resposta + '.';
  if (ped) {
    const ret = /retirada/i.test(ped[1]), ok = a.resposta === 'Deferir';
    texto = ok ? (ret ? 'Retirada deferida.' : 'Adiamento deferido.') : ret ? 'Retirada indeferida.' : 'Adiamento indeferido.';
    if (ok) {
      if (!L.dataOk(t.sessao)) throw erro(409, 'O pedido não diz a sessão. Decida no painel.');
      const i = await itemDaPauta(t.sessao, t.numero), nota = (ret ? 'Retirado de pauta' : 'Adiado') + ' em ' + hoje().split('-').reverse().join('/') + ' por decisão do relator' + (t.creator ? ', a pedido de ' + t.creator : '') + '.', o = String(i.obs || '').trim();
      await painel(u, { acao: 'situacao', sessao: t.sessao, cnj: i.cnj, valor: ret ? 'Retirado' : 'Adiado', obs: !o ? nota : o.includes(nota) ? o : o + ' · ' + nota });
    }
  }
  await painel(u, { acao: 'responder', id: a.id, texto });
  return { ok: true, id: a.id, resposta: texto, para: t.creator || '' };
}

/* ementário recente da Turma (scripts/jurisprudencia/recentes.py, gerado na publicação): Gab. A, o Relator; Gabs. B e C.
   Cada filtro traz as suas opções com a contagem feita sob os demais filtros, como no Ementário do site. O precedente inteiro abre
   no Compendium (Relator) ou no Amicus (demais gabinetes), já aberto: #v=ement&proc=<número>&abre=<A|M>-<data> */
const EMENTARIO = () => { try { return require('./_ementario.json').itens || []; } catch (e) { throw erro(503, 'Ementário fora do ar.'); } };
const MATERIAS = ['Previdenciário', 'Administrativo', 'Tributário', 'Civil', 'Saúde', 'Processual'];
const RESULTADOS = ['Provido', 'Parcialmente provido', 'Desprovido', 'Não conhecido', 'Prejudicado', 'Embargos acolhidos', 'Embargos rejeitados'];
const NOMES = s => String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, x, y) => x + y.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das)\b/g, x => x.toLowerCase());
async function verEmentario(a) {
  const g = a.gabinete || 'A', hj = hoje(), base = EMENTARIO().filter(x => x.g === g);
  const F = { tipo: x => x.t === (a.tipo === 'acordao' ? 'A' : 'M'), materia: x => x.m === a.materia, resultado: x => x.k === a.resultado, assunto: x => x.a === a.assunto, dias: x => dias(hj, x.d) <= a.dias };
  const com = menos => base.filter(x => Object.keys(F).every(k => k === menos || a[k] == null || F[k](x)));
  const conta = (k, campo, ordem) => { const n = {}; com(k).forEach(x => { if (x[campo] && (k !== 'assunto' || x.t === 'A')) n[x[campo]] = (n[x[campo]] || 0) + 1; }); return (ordem ? ordem.filter(v => n[v]) : Object.keys(n).sort((x, y) => n[y] - n[x]).slice(0, 8)).map(v => ({ valor: v, n: n[v] })); };
  const L1 = com(), semTipo = com('tipo'), semDias = com('dias');
  return { gabinete: g, total: L1.length, ate: (base[0] || {}).d || '', de: (base[base.length - 1] || {}).d || '',
    filtros: { tipo: [['acordao', 'A'], ['monocratica', 'M']].map(([valor, t]) => ({ valor, n: semTipo.filter(x => x.t === t).length })), resultado: conta('resultado', 'k', RESULTADOS), materia: conta('materia', 'm', MATERIAS),
      assunto: conta('assunto', 'a').filter(x => x.n > 1), dias: [60, 120].map(n => ({ valor: n, n: semDias.filter(x => dias(hj, x.d) <= n).length })) },
    itens: L1.slice(0, Math.min(Number(a.limite) || 20, 40)).map(x => ({ id: x.id, tipo: x.t === 'A' ? 'acordao' : 'monocratica', cnj: x.n, classe: x.c, data: x.d, relator: NOMES(x.rl), materia: x.m, assunto: x.a, detalhe: x.x, classeResultado: x.k, resultado: x.r, tese: x.s, ementa: x.e,
      link: 'https://www.gabinete-cmt.com/' + (g === 'A' ? 'compendio' : 'amicus') + '/#v=ement&proc=' + x.n + '&abre=' + x.t + '-' + x.d })) };
}

/* calendário do gabinete, como no painel (/cmt): marcos (P I E L) e sessões (S) por dia, produção lançada e as próximas três sessões.
   A cor do marco segue a ordem da sessão (1ª, 2ª e 3ª próximas). Vem com as semanas inteiras do mês, de domingo a sábado */
async function verCalendario(a) {
  const F = require('./_ficha'), MONO = require('./_mono'), hj = hoje(), mes = a.mes || hj.slice(0, 7), LETRA = { pautarAte: 'P', inicioPreparacao: 'I', entregaMinutas: 'E', liberacao: 'L' };
  const ini = new Date(mes + '-01T12:00:00Z'), iso = d => d.toISOString().slice(0, 10), soma = (d, n) => new Date(d.getTime() + n * 864e5);
  const fimMes = new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + 1, 0, 12)), de = soma(ini, -ini.getUTCDay()), total = Math.ceil((ini.getUTCDay() + fimMes.getUTCDate()) / 7) * 7;
  const [{ doc }, cal] = await Promise.all([F.lerOpLeitura(), opc('acervo/sessoes/calendario.json', {})]);
  const vis = (cal.sessoes || []).filter(s => s.publicada || s.marcosPublicados).sort((x, y) => String(x.date).localeCompare(String(y.date))), prox = vis.filter(s => s.date >= hj).slice(0, 3);
  const D = {}, dia = d => (D[d] = D[d] || { marcos: [], voto: 0, mono: 0 }), n = {};
  vis.forEach(s => { const cor = prox.indexOf(s) + 1;
    Object.keys(LETRA).forEach(k => { const d = (s.marcos || {})[k]; if (L.dataOk(d)) dia(d).marcos.push({ letra: LETRA[k], ordem: cor, sessao: s.date }); });
    dia(s.date).marcos.push({ letra: 'S', ordem: cor, sessao: s.date }); });
  const lanca = (d, k) => { const x = String(d || '').slice(0, 10); if (L.dataOk(x)) dia(x)[k]++; };
  (doc.registros || []).forEach(r => { if ((r.producao || {}).Destino !== 'Monocrática') return; const i = MONO.item(r); if (i.mono) lanca(i.dataMinuta, 'mono'); });
  const pubs = vis.filter(s => s.publicada), docs = await Promise.all(pubs.map(s => opc('acervo/sessoes/' + s.date + '.json', {})));
  docs.forEach((d, k) => { const lst = (d.itens || []).length ? d.itens : d.previa || []; n[pubs[k].date] = lst.length; lst.forEach(i => lanca(i.dataMinuta, 'voto')); });
  const dias_ = Array.from({ length: total }, (_, k) => { const d = iso(soma(de, k)), x = D[d] || { marcos: [], voto: 0, mono: 0 }; return { data: d, fora: d.slice(0, 7) !== mes, marcos: x.marcos.slice(0, 3), voto: x.voto, mono: x.mono }; }), dentro = dias_.filter(x => !x.fora);
  return { hoje: hj, mes, dias: dias_, votos: dentro.reduce((t, x) => t + x.voto, 0), monocraticas: dentro.reduce((t, x) => t + x.mono, 0),
    sessoes: prox.map((s, k) => ({ data: s.date, hora: s.hora || '', dias: dias(s.date, hj), ordem: k + 1, processos: n[s.date] || 0, marcos: Object.keys(LETRA).map(m => ({ letra: LETRA[m], nome: MARCOS[m], data: L.dataOk((s.marcos || {})[m]) ? s.marcos[m] : '' })) })) };
}

/* ---------- gravações: a mesma porta do painel do Desembargador ---------- */
function painel(u, body) {
  return new Promise((ok, no) => {
    let st = 200;
    const res = { headersSent: false, setHeader() {}, status(n) { st = n; return res; }, json(x) { res.headersSent = true; st >= 400 ? no(erro(st, (x || {}).erro || 'O Gabinete CMT recusou a gravação.')) : ok(x); return res; } };
    Promise.resolve(require('./_cmt')({ method: 'POST', query: { cmt: '1' }, headers: {}, body }, res, u)).catch(no);
  });
}
async function itemDaPauta(sessao, cnj) {
  const d = await opc('acervo/sessoes/' + sessao + '.json', {}), i = (d.itens || []).find(x => dg(x.cnj) === dg(cnj));
  if (!i) throw erro(404, 'Processo fora da pauta de ' + sessao + '.');
  return i;
}
async function informarLiberacao(a, u) {
  /* como no painel, a liberação avulsa vale em qualquer etapa; a resposta diz a etapa de antes, e o lote só leva os corrigidos */
  const antes = etapaDe(await itemDaPauta(a.sessao, a.cnj));
  const r = await painel(u, { acao: 'liberar', sessao: a.sessao, cnj: a.cnj, desfazer: !!a.desfazer });
  return { ok: true, cnj: a.cnj, antes, dataLiberacao: r.dataLiberacao };
}
/* uma gravação por processo, como no painel; para de começar novas aos 9 s, porque o iPhone encerra a chamada aos 15 */
async function informarLiberacaoLote(a, u) {
  const t0 = Date.now(), d = await opc('acervo/sessoes/' + a.sessao + '.json', {}), quer = new Set(a.cnjs.map(dg));
  const fila = (d.itens || []).filter(i => quer.has(dg(i.cnj)) && etapaDe(i) === 'corrigido' && !((i.ctl || {}).intercor && !(i.ctl || {}).intercorOk)).map(i => i.cnj), liberados = [];
  let parou = '';
  for (const cnj of fila) {
    if (liberados.length && Date.now() - t0 > 9000) break;
    try { await painel(u, { acao: 'liberar', sessao: a.sessao, cnj }); liberados.push(cnj); } catch (e) { parou = e.message; break; }
  }
  return { ok: !parou, liberados, restantes: fila.length - liberados.length, recusados: quer.size - fila.length, erro: parou };
}
async function marcarEtapa(a, u) {
  const campo = a.etapa === 'minutado' ? 'dataMinuta' : 'dataCorrecao';
  await painel(u, { acao: 'etapa', sessao: a.sessao, cnj: a.cnj, campo, desfazer: !!a.desfazer });
  return { ok: true, cnj: a.cnj, etapa: etapaDe(await itemDaPauta(a.sessao, a.cnj)) };
}
const marcarSituacao = async (a, u) => { const r = await painel(u, { acao: 'situacao', sessao: a.sessao, cnj: a.cnj, valor: a.situacao === 'Em pauta' ? '' : a.situacao }); return { ok: true, cnj: a.cnj, resultado: r.resultado }; };
const registrarAssinatura = async (a, u) => { const r = await painel(u, { acao: 'assinar', cnj: a.cnj, desfazer: !!a.desfazer }); return { ok: true, cnj: a.cnj, dataAssinatura: r.dataAssinatura }; };
async function designar(a, u) {
  const E = L.equipe(), acha = n => { const x = E.find(y => L.norm(y) === L.norm(n)); if (!x) throw erro(400, 'Nome fora da equipe: ' + n + '.'); return x; };
  if (!a.servidor && !a.corretor) throw erro(400, 'Informe quem minuta ou quem corrige.');
  /* o painel grava os dois nomes: o que não foi informado fica como está */
  const { doc } = await require('./_ficha').lerOpLeitura(), r0 = (doc.registros || []).find(r => dg(r.processo) === dg(a.cnj));
  if (!r0) throw erro(404, 'Processo sem ficha.');
  const ant = require('./_mono').item(r0);
  const r = await painel(u, { acao: 'designar', cnj: r0.processo, servidor: a.servidor ? acha(a.servidor) : ant.servidor, corretor: a.corretor ? acha(a.corretor) : ant.corretor });
  return { ok: true, cnj: r.cnj, servidor: r.servidor, corretor: r.corretor };
}
async function devolver(a, u) {
  const i = await itemDaPauta(a.sessao, a.cnj);
  const r = await painel(u, { acao: 'devolver', cnj: a.cnj, sessao: a.sessao, texto: a.motivo, para: i.servidor || '' });
  return { ok: true, cnj: a.cnj, para: i.servidor || '', diligencia: (r.task || {}).id || '' };
}

/* ---------- ferramentas ---------- */
const S = (d, x) => Object.assign({ type: 'string', description: d }, x), CNJ = S('Número do processo (CNJ)', { pattern: '^[0-9.\\-]{20,25}$' }), SES = S('Data da sessão, AAAA-MM-DD', { pattern: '^\\d{4}-\\d{2}-\\d{2}$' }), DESF = { type: 'boolean', description: 'true desfaz o registro' };
const T = (name, title, description, props, required, fn, le) => ({ name, title, description, fn,
  inputSchema: { type: 'object', properties: props, required, additionalProperties: false },
  annotations: { title, readOnlyHint: !!le, destructiveHint: false, idempotentHint: true, openWorldHint: false } });
const FERR = [
  T('ver_pauta', 'Ver a pauta', 'Pauta da próxima sessão (ou da sessão pedida): totais por etapa (pendente, minutado, corrigido, liberado), por servidor, itens e prazos.', { sessao: SES, etapa: S('Filtra por etapa', { enum: ETAPAS }), servidor: S('Filtra pelo nome do servidor'), limite: { type: 'integer', minimum: 1, maximum: 60 } }, [], verPauta, true),
  T('ver_gabinete', 'Ver urgências, chegadas e diligências', 'Urgências pendentes de apreciação, chegadas, diligências abertas e decisões à espera de assinatura.', {}, [], verGabinete, true),
  T('ver_ficha', 'Ver a ficha do processo', 'Resumo da ficha de um processo: fase, quem minuta e quem corrige, caso, sínteses, questões, sentença, admissibilidade e próxima ação. Processo sigiloso vem sem partes nem textos.', { cnj: CNJ }, ['cnj'], verFicha, true),
  T('ver_avisos', 'Ver as notificações', 'Notificações do Desembargador (dúvidas, pedidos de retirada e adiamento, sustentação oral, preferência, urgências que chegaram, decisões urgentes para assinar, votos e decisões prontos) e o resumo do dia: entradas, saídas, minutas, correções e decisões.', {}, [], verAvisos, true),
  T('ver_calendario', 'Ver o calendário', 'Calendário do gabinete no mês: marcos das sessões, sessões, minutas lançadas por dia e as três próximas sessões.', { mes: S('Mês, AAAA-MM; sem ele, o atual', { pattern: '^20\\d{2}-(0[1-9]|1[0-2])$' }) }, [], verCalendario, true),
  T('ver_ementario', 'Ver o ementário', 'Julgados recentes da Turma Regional de MS, por gabinete (A, o Relator Carlos Muta; B e C, os demais), do mais novo para o mais antigo, com assunto, resultado, tese, início da ementa e o endereço do precedente; filtra por espécie, resultado, matéria, assunto e período.', { gabinete: S('Gabinete', { enum: ['A', 'B', 'C'] }), tipo: S('Espécie', { enum: ['acordao', 'monocratica'] }), resultado: S('Resultado', { enum: RESULTADOS }), materia: S('Matéria', { enum: MATERIAS }), assunto: S('Assunto, como veio nos filtros'), dias: { type: 'integer', minimum: 1, maximum: 400 }, limite: { type: 'integer', minimum: 1, maximum: 40 } }, [], verEmentario, true),
  T('responder_deliberacao', 'Responder dúvida ou pedido', 'Responde uma dúvida dirigida ao Desembargador ou defere ou indefere pedido de retirada ou adiamento. Deferir registra também a situação na pauta. Conclui a diligência.', { id: S('Id da dúvida ou do pedido'), resposta: S('Resposta', { enum: RESPOSTAS }) }, ['id', 'resposta'], responderDeliberacao),
  T('informar_liberacao', 'Informar liberação', 'Registra no Gabinete CMT que o voto foi liberado, ou desfaz. Não libera o voto no PJe.', { sessao: SES, cnj: CNJ, desfazer: DESF }, ['sessao', 'cnj'], informarLiberacao),
  T('informar_liberacao_lote', 'Informar liberação em lote', 'Registra a liberação dos votos já corrigidos da lista. Não libera no PJe. Devolve quantos restam.', { sessao: SES, cnjs: { type: 'array', items: CNJ, minItems: 1, maxItems: 40 } }, ['sessao', 'cnjs'], informarLiberacaoLote),
  T('marcar_etapa', 'Marcar minutado ou corrigido', 'Marca ou desfaz a etapa do processo na pauta.', { sessao: SES, cnj: CNJ, etapa: S('Etapa', { enum: ['minutado', 'corrigido'] }), desfazer: DESF }, ['sessao', 'cnj', 'etapa'], marcarEtapa),
  T('marcar_situacao', 'Marcar retirado ou adiado', 'Registra o processo como retirado ou adiado, ou o devolve à pauta.', { sessao: SES, cnj: CNJ, situacao: S('Situação', { enum: ['Retirado', 'Adiado', 'Em pauta'] }) }, ['sessao', 'cnj', 'situacao'], marcarSituacao),
  T('registrar_assinatura', 'Registrar assinatura', 'Registra que a decisão monocrática foi assinada, ou desfaz. Não assina no PJe.', { cnj: CNJ, desfazer: DESF }, ['cnj'], registrarAssinatura),
  T('designar', 'Designar', 'Define quem minuta e quem corrige a decisão. A pessoa designada recebe aviso no app.', { cnj: CNJ, servidor: S('Quem minuta'), corretor: S('Quem corrige') }, ['cnj'], designar),
  T('devolver_minuta', 'Devolver minuta', 'Devolve o voto ao servidor do processo com um motivo pronto; abre uma diligência.', { sessao: SES, cnj: CNJ, motivo: S('Motivo', { enum: MOTIVOS }) }, ['sessao', 'cnj', 'motivo'], devolver),
];
FERR.find(f => f.name === 'devolver_minuta').annotations.idempotentHint = false;
/* confere a entrada pelo próprio esquema (só os tipos usados acima) */
function confere(esq, v, onde) {
  const ruim = m => { throw erro(400, (onde || 'Entrada') + ': ' + m); };
  if (esq.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) ruim('formato inválido.');
    (esq.required || []).forEach(k => { if (v[k] == null || v[k] === '') ruim('falta ' + k + '.'); });
    Object.keys(v).forEach(k => { if (!Object.prototype.hasOwnProperty.call(esq.properties, k)) ruim('campo desconhecido ' + k + '.'); if (v[k] != null) confere(esq.properties[k], v[k], k); });
  } else if (esq.type === 'array') { if (!Array.isArray(v) || v.length < esq.minItems || v.length > esq.maxItems) ruim('lista inválida.'); v.forEach(x => confere(esq.items, x, onde)); }
  else if (esq.type === 'integer') { if (!Number.isInteger(v) || v < esq.minimum || v > esq.maximum) ruim('número inválido.'); }
  else if (typeof v !== esq.type) ruim('tipo inválido.');
  else if (esq.enum && !esq.enum.includes(v)) ruim('valor fora das opções.');
  else if (esq.pattern && !new RegExp(esq.pattern).test(v)) ruim('formato inválido.');
}
async function chamada(m, u) {
  const p = m.params || {};
  if (m.method === 'initialize') return { protocolVersion: ['2025-03-26', '2025-06-18', '2025-11-25'].includes(p.protocolVersion) ? p.protocolVersion : '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'gabinete-cmt', title: 'Gabinete CMT', version: '1.0.0' } };
  if (m.method === 'ping') return {};
  if (m.method === 'tools/list') return { tools: FERR.map(({ fn, ...f }) => f) };
  if (m.method !== 'tools/call') throw Object.assign(new Error('Método desconhecido'), { rpc: -32601 });
  const f = FERR.find(x => x.name === p.name); if (!f) throw Object.assign(new Error('Ferramenta desconhecida'), { rpc: -32602 });
  try {
    confere(f.inputSchema, p.arguments || {});
    const r = await f.fn(p.arguments || {}, u);
    return { content: [{ type: 'text', text: JSON.stringify(r) }], structuredContent: r };
  } catch (e) {
    if (!e.status || e.status >= 500) console.error('[conector] ' + p.name + ': ' + e.message);
    return { isError: true, content: [{ type: 'text', text: e.status && e.status < 500 ? e.message : 'O Gabinete CMT não respondeu. Tente de novo.' }] };
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rota = String((req.query || {}).rota || ''), B = base(req), R = B + '/api/mcp';
  try {
    if (rota === 'recurso') return res.status(200).json({ resource: R, authorization_servers: [B], scopes_supported: ['gabinete'], bearer_methods_supported: ['header'], resource_name: 'Gabinete CMT' });
    if (rota === 'servidor') return res.status(200).json({ issuer: B, authorization_endpoint: R + '?rota=autorizar', token_endpoint: R + '?rota=token', registration_endpoint: R + '?rota=registrar',
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['gabinete'] });
    if (rota === 'autorizar') return await autorizar(req, res);
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ erro: 'método não aceito' }); }
    if (rota === 'registrar') {
      const uris = corpo(req).redirect_uris;
      if (!Array.isArray(uris) || !uris.length || uris.some(u => !RETORNOS.includes(u))) return res.status(400).json({ error: 'invalid_redirect_uri' });
      return res.status(201).json({ client_id: CLIENTE, client_name: 'Claude', redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
    }
    if (rota === 'token') return await token(req, res);
    if (rota) return res.status(404).json({ erro: 'rota desconhecida' });
    const o = ler('acesso', (/^Bearer (.+)$/.exec(String(req.headers.authorization || '')) || [])[1]);
    if (!o || !(await permitido(o.u))) {
      res.setHeader('WWW-Authenticate', 'Bearer resource_metadata="' + B + '/.well-known/oauth-protected-resource/api/mcp"');
      return res.status(401).json({ erro: 'Conecte o Gabinete CMT no Claude.' });
    }
    const m = corpo(req);
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Pedido inválido' } });
    if (m.id === undefined) return res.status(202).end();
    try { return res.status(200).json({ jsonrpc: '2.0', id: m.id, result: await chamada(m, o.u) }); }
    catch (e) { return res.status(200).json({ jsonrpc: '2.0', id: m.id, error: { code: e.rpc || -32603, message: e.rpc ? e.message : 'Erro interno' } }); }
  } catch (e) { console.error('[conector] ' + e.message); if (!res.headersSent) res.status(500).json({ erro: 'Erro no conector.' }); }
};
