/* DJEN pelo navegador (15/12/2026, pedido do gestor): o botão "Rodar agora" do diálogo Acervo fonte e regras lê o DJEN do
   Gab. A e grava um lote no formato de scripts/jurisprudencia/djen.py › bruto, que o djen-fonte.yml junta. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const raiz = path.resolve(__dirname, '../../..');
test('DJEN pelo navegador: lote no formato do djen.py › bruto e gravação binária no ProcsMuta', () => {
  const h = fs.readFileSync(path.join(raiz, 'caput/triagem/index.html'), 'utf8');
  const a = h.indexOf('const DJ_API'), b = h.indexOf('async function djGz64');
  assert.ok(a > 0 && b > a);
  assert.match(h, /data-ia="djen"/); assert.match(h, /k === 'djen'\) rodarDjen\(\)/);
  assert.match(h, /acervo\/djen\/entrada\/'[^;]*-navegador\.json\.gz'/);
  const { djBruto } = new Function(h.slice(a, b) + ';return {djBruto};')();
  const x = djBruto({ id: 7, idOrgao: 101584, nomeOrgao: ' Gab.  A ', numeroprocessocommascara: '5001234-11.2026.4.03.0000', tipoDocumento: 'Acórdão', data_disponibilizacao: '2026-12-14',
    link: 'https://x/?x=26121012345', destinatarios: [{ nome: 'F', polo: 'A' }, { nome: '' }], destinatarioadvogados: [{ advogado: { nome: 'ADV', numero_oab: '1', uf_oab: 'MS' } }],
    texto: 'RELATOR: Gab. A - DES. FED. CARLOS MUTA AGRAVANTE: X 123.456.789-00' });
  const py = fs.readFileSync(path.join(raiz, 'scripts/jurisprudencia/djen.py'), 'utf8').split('def bruto')[1].split('def ler')[0];
  for (const k of ['id', 'g', 'o', 'p', 't', 'tc', 'd', 'a', 'c', 'cc', 'l', 'nc', 'h', 'm', 'st', 'dest', 'adv', 'rel', 'n', 'ini']) { assert.ok(k in x, k); assert.match(py, new RegExp('"' + k + '":'), 'djen.py › bruto tem ' + k); }
  assert.equal(x.o, 'Gab. A'); assert.equal(x.a, '2026-12-10'); assert.equal(x.dest.length, 1); assert.equal(x.adv[0].oab, '1');
  assert.equal(x.rel, 'Gab. A - DES. FED. CARLOS MUTA'); assert.match(x.ini, /\[CPF\]/);
  const pm = fs.readFileSync(path.join(raiz, 'caput/motor/assets/js/16-procs-muta-acesso.js'), 'utf8');
  assert.match(pm, /v\.base64!=null\?\{content:v\.base64,encoding:'base64'\}/);
});
