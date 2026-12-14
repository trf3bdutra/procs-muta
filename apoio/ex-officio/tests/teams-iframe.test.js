const test = require('node:test'), assert = require('node:assert');
const L = require('../api/_lib');
test('Teams: cookie da sessão vale dentro do iframe e gravação de outro site é recusada', () => {
  process.env.CMT_SESSION_SECRET = process.env.CMT_SESSION_SECRET || 'x'.repeat(32);
  const H = {}; const res = { setHeader: (k, v) => { H[k] = v; } };
  L.emitir(res, 'Bruno');
  assert.match(H['Set-Cookie'], /SameSite=None; Partitioned/);
  const ck = H['Set-Cookie'].split(';')[0];
  const req = (method, origin) => ({ method, headers: { cookie: ck, host: 'www.gabinete-cmt.com', ...(origin ? { origin } : {}) } });
  assert.equal(L.quem(req('GET', 'https://evil.example')), 'Bruno');
  assert.equal(L.quem(req('POST', 'https://www.gabinete-cmt.com')), 'Bruno');
  assert.equal(L.quem(req('POST')), 'Bruno');
  assert.equal(L.quem(req('POST', 'chrome-extension://abc')), 'Bruno');
  assert.equal(L.quem(req('POST', 'https://evil.example')), null);
  assert.equal(L.quem(req('POST', 'https://teams.microsoft.com')), null);
});
