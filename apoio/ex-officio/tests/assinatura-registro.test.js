const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('11/12/2026 · só vira aviso de assinatura a decisão cujo teor o minutante registrou (minuta e tipo de ato)', () => {
  const c = ler('api/_cmt.js'), m = ler('api/_mono.js');
  assert.match(c, /const teorRegistrado = \(i, pr\) => !!\(i\.dataMinuta && String\(\(pr \|\| \{\}\)\['Mono - Tipo de ato'\]/);
  assert.match(c, /registrado: teorRegistrado\(i, pr\)/);
  assert.match(c, /assinar\.assinatura\.filter\(a => a\.registrado\)\.map\(a => \(\{ id: 'as-'/);
  assert.match(m, /paraAssinatura: [^\n]*!!item\(r\)\.dataMinuta && !!String\(\(r\.producao \|\| \{\}\)\['Mono - Tipo de ato'\]/);
});
