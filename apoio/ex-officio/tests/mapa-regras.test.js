'use strict';
/* Caput › Acervo fonte e regras › Mapa e regras (12/12/2026, pedido do gestor): as regras pertinentes integradas ao painel da seleção, acima do mapa */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../../..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8');
test('Mapa e regras: painel da seleção acima do mapa, com as regras e os processos em abas', () => {
  const h = ler('caput/triagem/index.html'), rg = ler('caput/assets/js/regras-gerais.js');
  assert.ok(h.includes("vias + sel + '<div class=\"iam-palco\""), 'faixa dos percursos, painel da seleção e só depois o mapa');
  assert.ok(/function iamAbas\(\)[\s\S]*'escopo', 'destino', 'art932', 'etiquetas', 'procs'[\s\S]*'destino', 'art932', 'pronunciamento', 'procs'[\s\S]*'acervo', 'pronunciamento'/.test(h), 'regras por tarefa, por via e da visão geral');
  assert.ok(h.includes('integrada: true') && h.includes('abas: [aba]'), 'as Regras gerais embutidas no painel, uma aba por vez');
  assert.ok(!h.includes('id="ia-rg-h"'), 'sem o bloco de regras separado abaixo do mapa');
  assert.ok(rg.includes('ST.ctx.integrada') && rg.includes('.rg.embutida.integrada{') && rg.includes('pendente: function'), 'modo integrado das Regras gerais (sem menu, título nem rolagem própria)');
  assert.ok(!rg.includes('aba Mapa do acervo'));
});
