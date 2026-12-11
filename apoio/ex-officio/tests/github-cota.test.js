/* Cota da API do GitHub esgotada (11/12/2026): leitura devolve a última cópia guardada; sem cópia, 503 com a hora;
   até a renovação, nenhuma chamada nova ao GitHub. */
const test = require('node:test'), assert = require('node:assert');
const path = require('path');
process.env.GH_TOKEN = process.env.GH_TOKEN || 'teste';

function carregar() { delete require.cache[require.resolve(path.join(__dirname, '../api/_lib.js'))]; return require('../api/_lib.js'); }
function resp(status, corpo, h = {}) {
  return { status, ok: status >= 200 && status < 300, headers: { get: k => (h[k.toLowerCase()] != null ? String(h[k.toLowerCase()]) : null) },
    arrayBuffer: async () => Buffer.from(typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) };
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
