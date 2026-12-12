#!/usr/bin/env node
'use strict';
/* Data da publicação a partir da disponibilização no DJEN, pelo calendário forense do gabinete
   (padrao/calendario-forense.js + padrao/indisponibilidades-trf3.js): primeiro dia com expediente depois da
   disponibilização (Lei 11.419/2006, art. 4º, § 3º; CPC, art. 224, § 2º).
   Uso: echo '["2026-12-10","2026-12-18"]' | node scripts/djen/publicacao.js   →   {"2026-12-10":"2026-12-11",...} */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '../..'), ler = p => fs.readFileSync(path.join(root, p), 'utf8');
const ctx = { window: {} };
vm.createContext(ctx);
try { vm.runInContext(ler('padrao/indisponibilidades-trf3.js'), ctx); } catch (e) { /* sem a base, só o calendário */ }
vm.runInContext(ler('padrao/calendario-forense.js'), ctx);
const F = ctx.window.CMTForense;
const datas = JSON.parse(fs.readFileSync(0, 'utf8') || '[]');
const out = {};
for (const d of datas) {
  try { out[d] = F.prazo({ disponibilizacao: d, prazo: 15, grau: '2G' }).publicacao || ''; } catch (e) { out[d] = ''; }
}
process.stdout.write(JSON.stringify(out));
