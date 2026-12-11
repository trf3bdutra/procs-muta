/* Cota da API do GitHub esgotada (11/12/2026): leitura devolve a última cópia guardada; sem cópia, 503 com a hora;
   até a renovação, nenhuma chamada nova ao GitHub. */
const test = require('node:test'), assert = require('node:assert');
const path = require('path');
process.env.GH_TOKEN = process.env.GH_TOKEN || 'teste';

function carregar() { delete require.cache[require.resolve(path.join(__dirname, '../api/_lib.js'))]; return require('../api/_lib.js'); }
function resp(status, corpo, h = {}) {
  return { status, ok: status >= 200 && status < 300, headers: { get: k => (h[k.toLowerCase()] != null ? String(h[k.toLowerCase()]) : null) },
    arrayBuffer: async () => Buffer.from(typeof corpo === 'string' ? corpo : JSON.stringify(corpo)),
    json: async () => (typeof corpo === 'string' ? JSON.parse(corpo) : corpo) };
}

test('cota esgotada: serve a cópia guardada e não chama mais o GitHub até a renovação', async () => {
  const L = carregar(), url = 'https://api.github.com/repos/x/y/contents/a.json', chamadas = [];
  const reset = Math.floor(Date.now() / 1000) + 1800;
  const fila = [
    resp(200, { content: 'e30=' }, { etag: '"1"', 'x-ratelimit-remaining': '4000' }),
    resp(403, { message: 'API rate limit exceeded for user ID 1.' }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset })
  ];
  const orig = global.fetch; global.fetch = async (u, i) => { chamadas.push(u); return fila.shift(); };
  try {
    const a = await L.ghFetch(url); assert.equal(a.status, 200);
    const b = await L.ghFetch(url); assert.equal(b.status, 200); assert.equal(b.atrasada, true);
    assert.equal(chamadas.length, 2);
    const c = await L.ghFetch(url); assert.equal(c.status, 200); assert.equal(chamadas.length, 2, 'não chama o GitHub durante a espera');
    const d = await L.ghFetch(url + '?outro'); assert.equal(d.status, 503); assert.match(d.buf.toString(), /volta às \d\d:\d\d/);
    await assert.rejects(L.gh('/contents/b.json'), e => e.status === 503 && /cota da API do GitHub esgotada/.test(e.message));
    const w = await L.ghFetch(url, { method: 'PUT', body: '{}' }); assert.equal(w.ok, false); assert.equal(chamadas.length, 2);
  } finally { global.fetch = orig; }
});

test('403 que não é de cota segue como erro comum', async () => {
  const L = carregar(), chamadas = [];
  const orig = global.fetch; global.fetch = async u => { chamadas.push(u); return resp(403, { message: 'Resource not accessible by integration' }, { 'x-ratelimit-remaining': '3000' }); };
  try {
    const a = await L.ghFetch('https://api.github.com/repos/x/y/contents/c.json'); assert.equal(a.status, 403);
    const b = await L.ghFetch('https://api.github.com/repos/x/y/contents/c.json'); assert.equal(b.status, 403);
    assert.equal(chamadas.length, 2);
  } finally { global.fetch = orig; }
});

test('GitHub App: token da instalação pelo JWT, guardado até vencer; falha volta ao token pessoal', async () => {
  const crypto = require('crypto'), { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs1', format: 'pem' });
  process.env.GH_APP_ID = '123'; process.env.GH_APP_KEY = Buffer.from(pem).toString('base64'); delete process.env.GH_APP_INSTALL;
  const L = carregar(), chamadas = [];
  const orig = global.fetch;
  global.fetch = async (u, i) => {
    chamadas.push(u); const jwt = String(i.headers.Authorization).slice(7).split('.');
    assert.equal(JSON.parse(Buffer.from(jwt[1], 'base64url')).iss, '123');
    assert.ok(crypto.verify('RSA-SHA256', Buffer.from(jwt[0] + '.' + jwt[1]), publicKey, Buffer.from(jwt[2], 'base64url')));
    if (/\/installation$/.test(u)) return resp(200, { id: 77 });
    if (/\/app\/installations\/77\/access_tokens$/.test(u)) return resp(201, { token: 'ghs_abc', expires_at: new Date(Date.now() + 3600e3).toISOString() });
    return resp(404, {});
  };
  try {
    assert.equal(await L.token(), 'ghs_abc');
    assert.equal(await L.token(), 'ghs_abc');
    assert.equal(chamadas.length, 2, 'token guardado: não pede de novo');
    const L2 = carregar(); global.fetch = async () => resp(401, { message: 'A JSON web token could not be decoded' });
    assert.equal(await L2.token(), process.env.GH_TOKEN, 'falha do app usa o token pessoal');
  } finally { global.fetch = orig; delete process.env.GH_APP_ID; delete process.env.GH_APP_KEY; }
});

test('cota do app e cota pessoal são separadas', async () => {
  const L = carregar(), reset = Math.floor(Date.now() / 1000) + 1800, chamadas = [];
  const orig = global.fetch;
  global.fetch = async (u, i) => { chamadas.push(i.headers.Authorization);
    return /ghp_/.test(i.headers.Authorization) ? resp(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }) : resp(200, {}, {}); };
  try {
    const a = await L.ghFetch('https://api.github.com/x', { headers: { Authorization: 'Bearer ghp_pessoal' } }); assert.equal(a.status, 503);
    const b = await L.ghFetch('https://api.github.com/x', { headers: { Authorization: 'Bearer ghs_app' } }); assert.equal(b.status, 200);
    assert.equal(chamadas.length, 2);
  } finally { global.fetch = orig; }
});

test('GitHub App: a chave colada numa linha só, com \\n, entre aspas ou em base64 é aceita', async () => {
  const crypto = require('crypto'), { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs1', format: 'pem' });
  const formas = [pem, pem.replace(/\n/g, ' '), pem.replace(/\n/g, '\\n'), '"' + pem.trim() + '"', pem.replace(/\n/g, '\r\n'), Buffer.from(pem).toString('base64')];
  const orig = global.fetch;
  try {
    for (const f of formas) {
      process.env.GH_APP_ID = '1'; process.env.GH_APP_KEY = f; process.env.GH_APP_INSTALL = '9';
      const L = carregar();
      global.fetch = async () => resp(201, { token: 'ghs_ok', expires_at: new Date(Date.now() + 3600e3).toISOString() });
      assert.equal(await L.token(), 'ghs_ok', JSON.stringify(f.slice(0, 40)));
    }
  } finally { global.fetch = orig; delete process.env.GH_APP_ID; delete process.env.GH_APP_KEY; delete process.env.GH_APP_INSTALL; }
});

test('404 guardado por 2 minutos; gravação limpa', async () => {
  const L = carregar(), chamadas = [];
  const orig = global.fetch; global.fetch = async (u, i) => { chamadas.push((i && i.method) || 'GET'); return (i && i.method === 'PUT') ? resp(201, {}) : resp(404, { message: 'Not Found' }, { 'x-ratelimit-remaining': '4000' }); };
  try {
    const u = 'https://api.github.com/repos/x/y/contents/acervo/sessoes/2027-01-01.json', h = { headers: { Authorization: 'Bearer ghp_x' } };
    assert.equal((await L.ghFetch(u, h)).status, 404);
    assert.equal((await L.ghFetch(u, h)).status, 404);
    assert.equal(chamadas.length, 1, 'o segundo 404 vem do cache');
    await L.ghFetch(u, { method: 'PUT', headers: h.headers, body: '{}' });
    await L.ghFetch(u, h);
    assert.equal(chamadas.length, 3, 'depois de gravar, pergunta de novo');
  } finally { global.fetch = orig; }
});
