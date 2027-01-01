/* Ex Officio · funções do servidor (Vercel). O token do GitHub e as senhas ficam só nas variáveis de ambiente da Vercel:
   GH_APP_ID           número do GitHub App do gabinete (cota própria, separada da do usuário trf3bdutra)
   GH_APP_KEY          chave privada do app (.pem inteiro, com quebras de linha reais, com \n ou em base64)
   GH_APP_INSTALL      número da instalação do app (opcional: sem ele, é buscado no repositório)
   GH_TOKEN            token pessoal com permissão Contents (leitura e gravação) no trf3bdutra/procs-muta;
                       reserva: só é usado sem o app configurado ou quando o app falha
   CMT_USERS_JSON      {"BRUNO":"senha","VICTOR":"outra",...}  (nome de login = nome do servidor na pauta)
   TEAM_LOGIN_PASSWORD senha comum, opcional, para quem não estiver em CMT_USERS_JSON (só nomes de CMT_EQUIPE)
   CMT_EQUIPE          lista de nomes separados por vírgula, opcional (aparece na tela de entrada)
   CMT_SESSION_SECRET  segredo longo e aleatório para assinar o cookie de sessão
   CMT_GESTOR          senha exclusiva do gestor (1/1/2027, pedido do gestor): com ela definida, o gestor entra só com essa senha
   CMT_GESTOR_NOMES    nomes com acesso restrito de gestão (avisos e notificações), separados por vírgula; padrão: Bruno
   CMT_SENHA_DESEMBARGADOR  senha exclusiva do Desembargador ("Dr. Carlos Muta" na tela de entrada) */
const crypto = require('crypto');
const REPO = 'trf3bdutra/procs-muta', RAMO = 'main', HORAS = 12;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
function usuarios() { let u = {}; try { u = JSON.parse(process.env.CMT_USERS_JSON || '{}'); } catch (e) {} const o = {}; Object.keys(u).forEach(k => { o[norm(k)] = { nome: k, senha: String(u[k]) }; }); return o; }
function equipe() {
  const U = usuarios(), extra = String(process.env.CMT_EQUIPE || '').split(',').map(s => s.trim()).filter(Boolean), out = {};
  Object.values(U).forEach(x => { out[norm(x.nome)] = x.nome; }); extra.forEach(n => { if (!out[norm(n)]) out[norm(n)] = n; });
  if (process.env.CMT_GESTOR) String(process.env.CMT_GESTOR_NOMES || 'Bruno').split(',').map(n => n.trim()).filter(Boolean).forEach(n => { if (!out[norm(n)]) out[norm(n)] = n; });
  return Object.values(out).sort((a, b) => a.localeCompare(b, 'pt'));
}
/* 1/1/2027 (pedido do gestor): login próprio do Desembargador — "Dr. Carlos Muta", no topo da tela de entrada, com senha exclusiva
   (variável CMT_SENHA_DESEMBARGADOR na Vercel; sem ela, a opção não aparece). A sessão é a do perfil dele no cadastro (CMT_CONTA_DESEMBARGADOR, padrão "CM"),
   e quem entra por ela vai ao Painel do Desembargador (/cmt/). */
const DES_LOGIN = 'Dr. Carlos Muta';
const desConta = () => String(process.env.CMT_CONTA_DESEMBARGADOR || 'CM').trim() || 'CM';
const desSenha = () => String(process.env.CMT_SENHA_DESEMBARGADOR || '');
/* nomes da tela de entrada: o Desembargador primeiro (quando a senha dele está configurada), sem repetir a conta dele, e depois a equipe */
function entrada() { const E = equipe(); if (!desSenha()) return E; return [DES_LOGIN].concat(E.filter(n => norm(n) !== norm(desConta()))); }
function igual(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function conferir(usuario, senha) {
  const k = norm(usuario), U = usuarios();
  if (k === norm(DES_LOGIN)) return desSenha() && igual(desSenha(), senha) ? desConta() : null;
  const gSenha = String(process.env.CMT_GESTOR || ''), gNome = gSenha && gestores().find(n => norm(n) === k);
  if (gNome) return igual(gSenha, senha) ? gNome : null;
  if (U[k]) return igual(U[k].senha, senha) ? U[k].nome : null;
  const time = process.env.TEAM_LOGIN_PASSWORD, nomes = equipe();
  const n = nomes.find(x => norm(x) === k);
  return time && n && igual(time, senha) ? n : null;
}
function segredo() { const s = process.env.CMT_SESSION_SECRET; if (!s || s.length < 24) throw new Error('CMT_SESSION_SECRET ausente ou curto'); return s; }
function assinar(v) { return crypto.createHmac('sha256', segredo()).update(v).digest('base64url'); }
/* login diário: a sessão vale até a meia-noite do dia em que foi aberta, no horário de Mato Grosso do Sul (UTC-4, sem horário de verão) */
const FUSO = 4 * 3600e3;
function diaLocal(t) { return new Date(t - FUSO).toISOString().slice(0, 10); }
function fimDoDia(t) { return Math.floor((t - FUSO) / 864e5) * 864e5 + 864e5 + FUSO; }
/* Teams (14/12/2026): o site abre como guia "Site" do Teams, dentro de um iframe de teams.microsoft.com. Lá o cookie
   SameSite=Lax não vai nas chamadas da página e o login não ficava. Por isso o cookie da sessão é SameSite=None, Secure e
   Partitioned (CHIPS: guardado à parte para cada site que incorpora a página). Como o None deixaria o cookie ir também em
   pedidos de outros sites, quem() recusa gravação (POST, PUT, DELETE) com Origin de outro site: o mesmo efeito que o Lax tinha. */
const SESS_ATTR = 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned';
function origemOk(req) {
  const m = String(req.method || 'GET').toUpperCase(); if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return true;
  const o = (req.headers || {}).origin; if (!o || o === 'null') return true;
  if (/^(chrome|moz|safari-web)-extension:\/\//.test(o)) return true;
  let h; try { h = new URL(o).host; } catch (e) { return false; }
  const host = String((req.headers || {})['x-forwarded-host'] || (req.headers || {}).host || '').split(',')[0].trim();
  return !!host && h === host;
}
function emitir(res, nome) {
  const agora = Date.now(), exp = Math.min(fimDoDia(agora), agora + HORAS * 3600e3), v = Buffer.from(JSON.stringify({ u: nome, e: exp, d: diaLocal(agora) })).toString('base64url');
  res.setHeader('Set-Cookie', `cmt_eq=${v}.${assinar(v)}; ${SESS_ATTR}; Max-Age=${Math.max(1, Math.ceil((exp - agora) / 1000))}`);
}
function sair(res) { res.setHeader('Set-Cookie', ['cmt_eq=; ' + SESS_ATTR + '; Max-Age=0', 'cmt_eq=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0']); }
function quem(req) {
  if (!origemOk(req)) return null;
  const m = /(?:^|;\s*)cmt_eq=([^;]+)/.exec(req.headers.cookie || ''); if (!m) return null;
  const [v, s] = m[1].split('.'); if (!v || !s) return null;
  try { if (!igual(assinar(v), s)) return null; const o = JSON.parse(Buffer.from(v, 'base64url').toString()), t = Date.now(); return o.e > t && o.d === diaLocal(t) ? o.u : null; } catch (e) { return null; }
}
function exigir(req, res) { const u = quem(req); if (!u) { res.status(401).json({ erro: 'Entre com o seu nome e a sua senha.' }); return null; } return u; }
/* Leituras condicionais ao GitHub (ETag): cada instância da função guarda a última resposta de cada GET e pergunta
   "mudou?" com If-None-Match. A resposta 304 (não mudou) não conta na cota de 5.000 chamadas por hora e é mais rápida.
   Qualquer gravação feita por esta instância limpa o cache, para a próxima leitura vir sempre do GitHub. */
const ETAG = new Map(); let ETAG_BYTES = 0; const ETAG_MAX = 80e6;
function etagGuardar(k, v) { const a = ETAG.get(k); if (a) { ETAG_BYTES -= a.buf.length; ETAG.delete(k); }
  ETAG.set(k, v); ETAG_BYTES += v.buf.length;
  for (const [kk, vv] of ETAG) { if (ETAG_BYTES <= ETAG_MAX || kk === k) break; ETAG.delete(kk); ETAG_BYTES -= vv.buf.length; } }
function etagLimpar() { ETAG.clear(); ETAG_BYTES = 0; NEG.clear(); }
/* 404 guardado por 2 minutos (11/12/2026): o GitHub não manda ETag no 404, e arquivos que ainda não existem (pautas futuras do
   calendário, equipe-solicitacoes.json, chegadas.json…) eram pedidos de novo a cada acesso, gastando a cota. Qualquer gravação
   desta instância limpa este cache junto com o das ETags. */
const NEG = new Map(), NEG_MS = 120e3;
/* Cota esgotada (11/12/2026): a cota de 5.000 chamadas por hora é do usuário trf3bdutra, somando todos os tokens dele
   (Vercel, Ab Initio, planilhas, scripts). Quando o GitHub responde "rate limit" (403/429), esta instância:
   - para de chamar o GitHub até o horário de renovação informado (x-ratelimit-reset ou retry-after), sem gastar mais;
   - nas leituras, devolve a última cópia guardada do arquivo (pode estar alguns minutos atrasada), com cabeçalho de aviso;
   - sem cópia, responde 503 com a hora em que a cota volta.
   Gravações não usam cópia: falham com a mesma mensagem e nada se perde no repositório. */
let COTA_ATE = { app: 0, pat: 0 }, COTA_AVISO = 0;
/* qual cota o pedido gasta: a do GitHub App (token ghs_…) ou a do usuário (token pessoal) */
const cotaDe = h => /^Bearer ghs_/.test(String(h.Authorization || h.authorization || '')) ? 'app' : 'pat';
const horaMS = t => new Date(t - FUSO).toISOString().slice(11, 16);
function cotaErro(c, q) {
  const buf = Buffer.from(JSON.stringify({ message: 'cota da API do GitHub esgotada; volta às ' + horaMS(COTA_ATE[q]) + ' (horário de MS)' }));
  if (c) return { status: 200, ok: true, tipo: c.tipo, buf: c.buf, cache: true, atrasada: true };
  return { status: 503, ok: false, tipo: 'application/json', buf, cota: true };
}
function cotaLer(r, txt, q) {
  if (r.status !== 403 && r.status !== 429) return false;
  const resta = r.headers.get('x-ratelimit-remaining'), depois = Number(r.headers.get('retry-after') || 0);
  if (resta !== '0' && !depois && !/rate limit/i.test(txt)) return false;
  const reset = Number(r.headers.get('x-ratelimit-reset') || 0) * 1000;
  COTA_ATE[q] = Math.max(COTA_ATE[q], depois ? Date.now() + depois * 1000 : reset > Date.now() ? reset : Date.now() + 60e3);
  console.warn('[github] cota ' + (q === 'app' ? 'do GitHub App' : 'do token pessoal') + ' esgotada até ' + new Date(COTA_ATE[q]).toISOString());
  return true;
}
/* registra no log da Vercel a cota que resta, para achar quem gasta (no máximo um aviso a cada 5 minutos, só abaixo de 1.500) */
function cotaRegistrar(r, q) {
  const cab = r.headers.get('x-ratelimit-remaining'), resta = Number(cab), lim = r.headers.get('x-ratelimit-limit');
  if (cab != null && !isNaN(resta) && resta < 1500 && Date.now() - COTA_AVISO > 300e3) { COTA_AVISO = Date.now(); console.warn('[github] cota restante (' + q + ') ' + resta + '/' + lim); }
}
/* fetch para a API do GitHub com o cache acima; devolve {status, ok, tipo, buf} (buf: Buffer) */
async function ghFetch(url, init = {}) {
  const metodo = String(init.method || 'GET').toUpperCase(), le = metodo === 'GET', h = Object.assign({}, init.headers || {});
  const k = url + '|' + (h.Accept || h.accept || ''), c = le ? ETAG.get(k) : null;
  const q = cotaDe(h);
  if (Date.now() < COTA_ATE[q]) return cotaErro(c, q);
  if (le) { const n = NEG.get(k); if (n && Date.now() - n.t < NEG_MS) return { status: 404, ok: false, tipo: n.tipo, buf: n.buf, cache: true }; }
  if (c && c.etag) h['If-None-Match'] = c.etag;
  const r = await fetch(url, Object.assign({}, init, { headers: h }));
  if (le && r.status === 304 && c) { ETAG.delete(k); ETAG.set(k, c); return { status: 200, ok: true, tipo: c.tipo, buf: c.buf, cache: true }; }
  const buf = Buffer.from(await r.arrayBuffer()), tipo = r.headers.get('content-type') || '';
  if (cotaLer(r, buf.toString('utf8', 0, 400), q)) return cotaErro(c, q);
  cotaRegistrar(r, q);
  /* diagnóstico temporário (11/12/2026): cada chamada que gasta cota, com o que resta, para achar quem consome a cota */
  if (r.status !== 304) console.log('[github-uso] ' + q + ' resta=' + r.headers.get('x-ratelimit-remaining') + ' ' + metodo + ' ' + r.status + ' ' + String(url).replace('https://api.github.com/repos/', '').split('?')[0].slice(0, 120));
  if (!le) etagLimpar();
  else if (r.ok && r.headers.get('etag')) etagGuardar(k, { etag: r.headers.get('etag'), buf, tipo });
  else if (r.status === 404) { NEG.set(k, { t: Date.now(), buf, tipo }); if (NEG.size > 2000) NEG.delete(NEG.keys().next().value); }
  return { status: r.status, ok: r.ok, tipo, buf };
}
/* Token do GitHub (11/12/2026): o do GitHub App do gabinete, que tem cota própria; o token pessoal GH_TOKEN fica de reserva.
   O token do app vale 1 hora: é pedido com um JWT assinado pela chave do app e guardado até 5 minutos antes de vencer.
   Pedir o token não gasta a cota de ninguém. Se o app falhar (chave errada, app sem acesso), usa GH_TOKEN e tenta o app de novo em 1 minuto. */
let APP = { tok: '', ate: 0, voo: null, falha: 0 };
/* chave do app: aceita o .pem colado de qualquer jeito (com quebras de linha reais, com \n, numa linha só com espaços,
   entre aspas, com \r) ou o .pem inteiro em base64; remonta o PEM com linhas de 64 caracteres */
function chaveApp() {
  let k = String(process.env.GH_APP_KEY || '').trim().replace(/^["']+|["']+$/g, '').replace(/\\r/g, '').replace(/\\n/g, '\n');
  if (!/-----BEGIN/.test(k)) k = Buffer.from(k.replace(/\s+/g, ''), 'base64').toString('utf8');
  const m = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/.exec(k);
  if (!m) throw new Error('GH_APP_KEY não parece uma chave .pem (falta a linha -----BEGIN … PRIVATE KEY-----)');
  const corpo = m[2].replace(/[^A-Za-z0-9+/=]/g, '');
  return crypto.createPrivateKey('-----BEGIN ' + m[1] + '-----\n' + corpo.replace(/(.{64})/g, '$1\n').replace(/\n$/, '') + '\n-----END ' + m[1] + '-----\n');
}
function jwtApp() {
  const t = Math.floor(Date.now() / 1000), b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const corpo = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iat: t - 60, exp: t + 540, iss: String(process.env.GH_APP_ID).trim() });
  return corpo + '.' + crypto.createSign('RSA-SHA256').update(corpo).sign(chaveApp(), 'base64url');
}
async function tokenApp() {
  if (APP.tok && Date.now() < APP.ate) return APP.tok;
  if (APP.voo) return APP.voo;
  APP.voo = (async () => {
    const h = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + jwtApp(), 'X-GitHub-Api-Version': '2022-11-28' };
    let inst = String(process.env.GH_APP_INSTALL || '').trim();
    if (!inst) {
      const r = await fetch('https://api.github.com/repos/' + REPO + '/installation', { headers: h }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('GitHub App sem instalação em ' + REPO + ' (HTTP ' + r.status + (j.message ? ' · ' + j.message : '') + ')');
      inst = j.id;
    }
    const r = await fetch('https://api.github.com/app/installations/' + inst + '/access_tokens', { method: 'POST', headers: h }), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) throw new Error('GitHub App: token recusado (HTTP ' + r.status + (j.message ? ' · ' + j.message : '') + ')');
    APP.tok = j.token; APP.ate = (Date.parse(j.expires_at) || Date.now() + 3600e3) - 5 * 60e3;
    return APP.tok;
  })();
  try { return await APP.voo; } finally { APP.voo = null; }
}
async function token() {
  if (process.env.GH_APP_ID && process.env.GH_APP_KEY && Date.now() > APP.falha) {
    try { return await tokenApp(); }
    catch (e) { APP.falha = Date.now() + 60e3; console.error('[github] ' + e.message + (process.env.GH_TOKEN ? '; usando o token pessoal' : '')); if (!process.env.GH_TOKEN) throw e; }
  }
  const t = process.env.GH_TOKEN; if (!t) throw new Error('GH_TOKEN ausente na Vercel (e GitHub App não configurado)');
  return t;
}
async function gh(caminho, op = {}) {
  const t = await token();
  const r = await ghFetch('https://api.github.com/repos/' + REPO + caminho, { ...op, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + t, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', ...(op.headers || {}) } });
  if (!r.ok) { let m = ''; try { m = JSON.parse(r.buf.toString('utf8')).message || ''; } catch (e) {} const er = new Error('GitHub HTTP ' + r.status + (m ? ' · ' + m : '')); er.status = r.status; throw er; }
  return JSON.parse(r.buf.toString('utf8'));
}
/* planilhas do Google: avisa o Apps Script (implantação App da Web) que o repositório mudou, para atualizar na hora.
   Não espera a sincronização terminar (corta em 1,5 s); gravação vinda da própria planilha não avisa. */
async function avisarPlanilha(msg) {
  const url = process.env.CMT_PLANILHA_WEBHOOK, tok = process.env.CMT_PLANILHA_TOKEN;
  if (!url || !tok || /\(Planilha Google\)/.test(String(msg || ''))) return;
  const c = new AbortController(), t = setTimeout(() => c.abort(), 1500);
  try { await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: tok }), redirect: 'manual', signal: c.signal }); } catch (e) {} finally { clearTimeout(t); }
}
async function lerJson(rel) {
  const o = await gh('/contents/' + rel + '?ref=' + RAMO);
  const txt = Buffer.from(o.content, 'base64').toString('utf8');
  return { dados: JSON.parse(txt), sha: o.sha };
}
async function gravarJson(rel, dados, sha, msg) {
  const r = await gh('/contents/' + rel, { method: 'PUT', body: JSON.stringify({ message: msg, content: Buffer.from(JSON.stringify(dados, null, 1) + '\n').toString('base64'), sha, branch: RAMO }) });
  await avisarPlanilha(msg); return r;
}
/* 1/1/2027 (pedido do gestor): CMT_GESTOR passou a ser a senha exclusiva do gestor; os nomes ficam em CMT_GESTOR_NOMES (padrão: Bruno) */
const gestores = () => String(process.env.CMT_GESTOR_NOMES || 'Bruno').split(',').map(s => s.trim()).filter(Boolean);
const gestor = u => gestores().map(norm).includes(norm(u));
const dataOk = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
/* perfil no Modus Operandi (apoio/acessos.json): equipe (padrão) < avancado < editor < desembargador; cada perfil inclui o anterior; vale o nome do login ou um apelido do cadastro da equipe */
let ACC = null, ACC_T = 0;
async function acessos(usuario) {
  if (!ACC || Date.now() - ACC_T > 60e3) {
    const [a, e] = await Promise.all([lerJson('apoio/acessos.json'), lerJson('apoio/equipe.json').catch(() => ({ dados: { registros: [] } }))]);
    ACC = { a: a.dados, eq: e.dados.registros || [] }; ACC_T = Date.now();
  }
  const u = norm(usuario), reg = ACC.eq.find(r => [r.nome].concat(r.aliases || []).some(n => norm(n) === u));
  const nomes = new Set([u].concat(reg ? [reg.nome].concat(reg.aliases || []).map(norm) : []));
  const tem = lista => (lista || []).some(n => n === '*' || nomes.has(norm(n)));
  const P = ACC.a.perfis || { avancado: ACC.a.compendioAvancado, editor: ACC.a.editor };
  /* 0.81 · perfis da HERO pelo cadastro da equipe (apoio/equipe.json, o da Coordenação › Equipe): papel Assessoria/Equipe,
     cargo Desembargador, "corrige", e as marcas heroSimples (versão simples) e monitora (Monitoramento); as listas antigas de acessos.json ainda valem */
  const desembargador = tem(P.desembargador) || !!(reg && /^desembargador/i.test(String(reg.cargo || ''))), editor = desembargador || tem(P.editor) || !!(reg && reg.edita === true), avancado = editor || tem(P.avancado);
  return { perfil: desembargador ? 'desembargador' : editor ? 'editor' : avancado ? 'avancado' : 'equipe', avancado, editor, desembargador, assessoria: !!(reg && reg.papel === 'assessoria'), monitoramento: tem(P.monitoramento) || !!(reg && reg.monitora === true), versaoSimples: tem(P.versaoSimples) || !!(reg && reg.heroSimples === true),
    papel: reg ? (reg.papel === 'assessoria' ? 'Assessoria' : 'Equipe') : '', tria: !!(reg && reg.tria === true), edita: !!(reg && reg.edita === true), cargo: reg ? String(reg.cargo || '') : '', corrige: !!(reg && (reg.correcao != null ? reg.correcao : reg.papel === 'assessoria')), minuta: !!(reg && (reg.minuta != null ? reg.minuta : reg.papel === 'equipe')),
    /* 1/1/2027 (pedido do gestor): servidores só com o Compendium e a HERO — apoio/acessos.json › soCompendio (o gestor nunca) */
    soCompendio: !!(ACC.a.soCompendio && ACC.a.soCompendio.ativo !== false && ACC.a.soCompendio.ativo) && !gestor(usuario) && !tem(ACC.a.soCompendio.exceto) };
}
/* arquivos grandes (mais de 1 MB) vêm pelo blob. O texto fica guardado nesta instância do servidor e só é baixado
   de novo quando o arquivo muda no GitHub (a conferência do sha é uma consulta leve). */
const GRANDE = new Map(), VOO = new Map();
async function lerGrande(rel) {
  /* leituras simultâneas do mesmo arquivo (pauta, monocráticas, metas na mesma instância) compartilham uma só ida ao GitHub */
  if (VOO.has(rel)) return VOO.get(rel);
  const p = (async () => {
    const o = await gh('/contents/' + rel + '?ref=' + RAMO), c = GRANDE.get(rel);
    if (c && c.sha === o.sha) return { txt: c.txt, sha: o.sha };
    let txt;
    if (o.content && o.encoding === 'base64') txt = Buffer.from(o.content, 'base64').toString('utf8');
    else {
      /* arquivo grande: texto cru (sem base64), mais leve que o blob */
      const t = await token(), r = await ghFetch('https://api.github.com/repos/' + REPO + '/contents/' + rel + '?ref=' + RAMO, { headers: { Accept: 'application/vnd.github.raw+json', Authorization: 'Bearer ' + t, 'X-GitHub-Api-Version': '2022-11-28' } });
      if (r.ok) txt = r.buf.toString('utf8'); else txt = Buffer.from((await gh('/git/blobs/' + o.sha)).content, 'base64').toString('utf8');
    }
    GRANDE.set(rel, { sha: o.sha, txt });
    return { txt, sha: o.sha };
  })();
  VOO.set(rel, p); p.finally(() => VOO.delete(rel)).catch(() => {});
  return p;
}
/* um commit com vários arquivos (Git Data API) */
/* commit de vários arquivos; se um arquivo traz "sha" (o lido antes), confere que ainda é o mesmo no commit de base: se mudou, erro 409 para nova tentativa.
   A atualização do ramo não é forçada: se outro commit entrar no meio, o GitHub recusa (422). */
async function commitArquivos(arqs, msg) {
  const ref = await gh('/git/ref/heads/' + RAMO), base = await gh('/git/commits/' + ref.object.sha);
  for (const f of arqs) {
    if (!f.sha) continue;
    let atual = null; try { atual = (await gh('/contents/' + f.path + '?ref=' + ref.object.sha)).sha; } catch (e) { if (e.status !== 404) throw e; }
    if (atual !== f.sha) { const e = new Error('arquivo mudou no GitHub: ' + f.path); e.status = 409; throw e; }
  }
  const tree = await Promise.all(arqs.map(async f => ({ path: f.path, mode: '100644', type: 'blob', sha: (await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: f.txt, encoding: 'utf-8' }) })).sha })));
  const t = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree }) });
  const c = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: msg, tree: t.sha, parents: [ref.object.sha] }) });
  await gh('/git/refs/heads/' + RAMO, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
  await avisarPlanilha(msg);
  return c;
}
/* Link da Triagem para colaboradores (só a aba Triagem do Caput; sem Chefia, Pautas, Coordenação e Comunicação).
   A chave do link deriva do CMT_SESSION_SECRET e da versão em apoio/acessos.json › linkTriagem {versao, ativo}:
   trocar a versão (ou ativo: false) invalida o link e todos os acessos já abertos com ele.
   Quem abre o link recebe o cookie cmt_tri (30 dias), separado da sessão da Ex Officio: só a ponte do acervo o aceita, com restrições. */
let TRI = null, TRI_T = 0;
async function cfgTriagem() {
  if (!TRI || Date.now() - TRI_T > 60e3) { const a = (await (module.exports.lerJson || lerJson)('apoio/acessos.json')).dados || {}; TRI = Object.assign({ versao: 1, ativo: true }, a.linkTriagem || {}); TRI_T = Date.now(); }
  return TRI;
}
function chaveTriagem(versao) { return crypto.createHmac('sha256', segredo()).update('triagem-link:' + versao).digest('base64url').slice(0, 32); }
function confereChaveTriagem(chave, versao) { return igual(String(chave || ''), chaveTriagem(versao)); }
function emitirTriagem(res, nome, versao) {
  const dias = 30, v = Buffer.from(JSON.stringify({ t: 'tri', n: String(nome || '').trim().slice(0, 40), v: versao, e: Date.now() + dias * 864e5 })).toString('base64url');
  res.setHeader('Set-Cookie', `cmt_tri=${v}.${assinar(v)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${dias * 86400}`);
}
function sairTriagem(res) { res.setHeader('Set-Cookie', 'cmt_tri=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'); }
async function quemTriagem(req) {
  const m = /(?:^|;\s*)cmt_tri=([^;]+)/.exec((req.headers && req.headers.cookie) || ''); if (!m) return null;
  const [v, s] = m[1].split('.'); if (!v || !s) return null;
  try {
    if (!igual(assinar(v), s)) return null;
    const o = JSON.parse(Buffer.from(v, 'base64url').toString());
    if (o.t !== 'tri' || !(o.e > Date.now())) return null;
    const c = await cfgTriagem(); if (c.ativo === false || Number(o.v) !== Number(c.versao)) return null;
    return { nome: o.n || 'colaborador', versao: o.v };
  } catch (e) { return null; }
}
/* Link de consulta do Cognitio (só leitura: Triagem, Seleção Prévia e Monocráticas), para quem é de fora do Office.
   Mesmo desenho do link da Triagem: a chave deriva do CMT_SESSION_SECRET e da versão em apoio/acessos.json › linkConsulta
   {versao, ativo, dias}; trocar a versão (ou ativo: false) invalida o link e todos os acessos já abertos com ele.
   Quem abre o link informa o nome e recebe o cookie cmt_cons (padrão: 30 dias). A ponte do acervo e as rotas de leitura
   aceitam esse cookie só para leitura; nenhuma gravação passa. */
let CONS = null, CONS_T = 0;
async function cfgConsulta() {
  if (!CONS || Date.now() - CONS_T > 60e3) { const a = (await (module.exports.lerJson || lerJson)('apoio/acessos.json')).dados || {}; CONS = Object.assign({ versao: 1, ativo: true, dias: 30 }, a.linkConsulta || {}); CONS_T = Date.now(); }
  return CONS;
}
function chaveConsulta(versao) { return crypto.createHmac('sha256', segredo()).update('consulta-link:' + versao).digest('base64url').slice(0, 32); }
function confereChaveConsulta(chave, versao) { return igual(String(chave || ''), chaveConsulta(versao)); }
function emitirConsulta(res, nome, versao, dias) {
  dias = Math.max(1, Math.min(90, Number(dias) || 30));
  const v = Buffer.from(JSON.stringify({ t: 'cons', n: String(nome || '').trim().slice(0, 40), v: versao, e: Date.now() + dias * 864e5 })).toString('base64url');
  res.setHeader('Set-Cookie', `cmt_cons=${v}.${assinar(v)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${dias * 86400}`);
}
function sairConsulta(res) { res.setHeader('Set-Cookie', 'cmt_cons=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'); }
async function quemConsulta(req) {
  const m = /(?:^|;\s*)cmt_cons=([^;]+)/.exec((req.headers && req.headers.cookie) || ''); if (!m) return null;
  const [v, s] = m[1].split('.'); if (!v || !s) return null;
  try {
    if (!igual(assinar(v), s)) return null;
    const o = JSON.parse(Buffer.from(v, 'base64url').toString());
    if (o.t !== 'cons' || !(o.e > Date.now())) return null;
    const c = await cfgConsulta(); if (c.ativo === false || Number(o.v) !== Number(c.versao)) return null;
    return { nome: o.n || 'consulta', versao: o.v, usuario: 'Consulta · ' + (o.n || 'sem nome') };
  } catch (e) { return null; }
}
module.exports = { origemOk, diaLocal, fimDoDia, ghFetch, gh, token, gestor, gestores, norm, equipe, entrada, DES_LOGIN, conferir, emitir, sair, quem, exigir, lerJson, gravarJson, dataOk, acessos, lerGrande, commitArquivos,
  cfgTriagem, chaveTriagem, confereChaveTriagem, emitirTriagem, sairTriagem, quemTriagem,
  cfgConsulta, chaveConsulta, confereChaveConsulta, emitirConsulta, sairConsulta, quemConsulta };
