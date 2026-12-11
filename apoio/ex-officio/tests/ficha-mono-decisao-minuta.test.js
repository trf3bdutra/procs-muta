'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.resolve(__dirname, '../../../padrao/ficha-dialogo.js'), 'utf8');

test('ficha monocrática: resumo reúne proposta, decisão, PJe e publicação', () => {
  assert.match(source, /function fx2DecisaoMinuta\(\)/);
  for (const field of [
    "val('triagem', 'Próximo pronunciamento')",
    "p('Mono - Tipo de ato')",
    "p('Voto - Resultado')",
    "p('Voto - Descrição')",
    "p('Dispositivo do pronunciamento')",
    "p('Decisão - ID')",
    "p('Minuta no PJe')",
    "p('Minuta no PJe - Data')",
    "p('Data da Assinatura')",
    "p('Mono - Data da publicação')"
  ]) assert.ok(source.includes(field), field);
  assert.match(source, /item\('Fundamentação da decisão', p\('Voto - Descrição'\), true\)/);
  assert.match(source, /item\('Dispositivo', p\('Dispositivo do pronunciamento'\), true\)/);
});

test('ficha monocrática: painel completo aparece no Resumo apenas para destino monocrático', () => {
  assert.match(source, /col\('Processo', 'Processo', 'processo', pr \+ fx2RodProc\(mono, pau, t\)\) \+ \(mono \? fx2DecisaoMinuta\(\) : ''\)/);
});

test('ficha sem o cartão de minutas do Cortex (desativado em 11/12/2026): nem busca, nem versões, nem comparação', () => {
  assert.doesNotMatch(source, /function minutasFicha/);
  assert.doesNotMatch(source, /data-fx-minuta-/);
  assert.doesNotMatch(source, /Comparação de versões/);
  assert.doesNotMatch(source, /Minuta localizada no Cortex/);
  assert.doesNotMatch(source, /&minuta=/);
});

test('Produção: grupos da aba e, na monocrática, o bloco Monocrática; sem bloco de minutas do Cortex', () => {
  assert.match(source, /abaGruposCorpo\(A\) \+ \(mono \? '<h3 class="fx-sub">Monocrática<\/h3>' \+ fx2Mono\(\)/);
  assert.doesNotMatch(source, /<h3 class="fx-sub">Minutas<\/h3>/);
});

test('ficha-dialogo.js permanece sintaticamente válido', () => {
  assert.doesNotThrow(() => new Function(source));
});
