'use strict';
/* criar-lista: lista de trabalho aberta a quem tem login do Office, sem designação e sem pauta oficial.
   Todo o resto da gestão de lotes continua só com o gestor; sem login do Office não grava. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../api/_lib');
const CMT = require('../api/_cmt');
const API = require('../api/_lote');

const PROC = '5001206-92.2025.4.03.6005';

function resposta() {
  return { code: 0, body: null, cab: {}, setHeader(k, v) { this.cab[k] = v; },
    status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } };
}

/* login: nome do usuário do Office, ou null; gestor: se esse login é gestor */
function ambiente({ login = null, gestor = false, chave = false, existe = false } = {}) {
  const orig = { quem: L.quem, gestor: L.gestor, lerJson: L.lerJson, lerGrande: L.lerGrande,
    gravarJson: L.gravarJson, quemConsulta: L.quemConsulta, porChave: CMT.porChave };
  const gravado = [];
  L.quem = () => login;
  L.gestor = n => gestor && n === login;
  L.quemConsulta = async () => null;
  L.lerGrande = undefined;
  L.lerJson = async () => { if (existe) return { dados: { schema: 'gabcmt.lote', id: 'x' }, sha: 'abc' };
    const e = new Error('404'); e.status = 404; throw e; };
  L.gravarJson = async (rel, doc, sha, msg) => { gravado.push({ rel, doc, sha, msg }); };
  CMT.porChave = () => chave;
  return { gravado, volta() { Object.assign(L, { quem: orig.quem, gestor: orig.gestor, lerJson: orig.lerJson,
    lerGrande: orig.lerGrande, gravarJson: orig.gravarJson, quemConsulta: orig.quemConsulta });
    CMT.porChave = orig.porChave; } };
}

const pedido = corpo => ({ method: 'POST', query: { lote: '1' }, headers: {}, body: corpo });

test('criar-lista: quem tem login do Office cria a lista, sem pauta oficial e sem designação', async () => {
  const amb = ambiente({ login: 'Vanilda', gestor: false });
  try {
    const res = resposta();
    await API(pedido({ acao: 'criar-lista', id: 'conferir-tempestividade', titulo: 'Conferir tempestividade',
      origem: 'cognitio', tipo: 'avulso', itens: [{ processo: PROC, assunto: 'Previdenciário' }] }), res);
    assert.equal(res.code, 200, 'o login da equipe deve poder criar a lista');
    assert.equal(res.body.id, 'conferir-tempestividade');
    assert.equal(res.body.total, 1);
    assert.equal(amb.gravado.length, 1);
    const { rel, doc } = amb.gravado[0];
    /* grava em acervo/lotes/, nunca em acervo/sessoes/ */
    assert.equal(rel, 'acervo/lotes/conferir-tempestividade.json');
    assert.equal(doc.criado_por, 'Vanilda');
    assert.deepEqual(doc.sessoes, [], 'não associa sessão');
    assert.deepEqual(doc.filtro, {}, 'não herda filtro de pauta');
    /* a designação fica em branco: equipe está fora da whitelist de campos */
    assert.deepEqual(doc.itens[0].equipe, { minuta: '', correcao: '', situacao: 'A minutar' });
    assert.equal(doc.itens[0].assunto, 'Previdenciário', 'os campos próprios da lista entram');
  } finally { amb.volta(); }
});

test('criar-lista: designação enviada pelo cliente é descartada', async () => {
  const amb = ambiente({ login: 'Vanilda', gestor: false });
  try {
    const res = resposta();
    await API(pedido({ acao: 'criar-lista', id: 'lista-x', titulo: 'Lista X',
      itens: [{ processo: PROC, equipe: { minuta: 'Renato', correcao: 'Salah', situacao: 'Liberada' } }] }), res);
    assert.equal(res.code, 200);
    assert.deepEqual(amb.gravado[0].doc.itens[0].equipe, { minuta: '', correcao: '', situacao: 'A minutar' },
      'ninguém designa servidor nem corretor por esta via');
  } finally { amb.volta(); }
});

test('criar-lista: identificador reservado à pauta oficial é recusado', async () => {
  const amb = ambiente({ login: 'Vanilda', gestor: false });
  try {
    for (const id of ['pauta-2026-12-15', 'monocratica', 'despacho']) {
      const res = resposta();
      await API(pedido({ acao: 'criar-lista', id, titulo: 'T', itens: [{ processo: PROC }] }), res);
      assert.equal(res.code, 400, 'identificador reservado: ' + id);
      assert.equal(amb.gravado.length, 0);
    }
  } finally { amb.volta(); }
});

test('criar-lista: não sobrescreve lista existente', async () => {
  const amb = ambiente({ login: 'Vanilda', gestor: false, existe: true });
  try {
    const res = resposta();
    await API(pedido({ acao: 'criar-lista', id: 'lista-x', titulo: 'Lista X', itens: [{ processo: PROC }] }), res);
    assert.equal(res.code, 409);
    assert.equal(amb.gravado.length, 0);
  } finally { amb.volta(); }
});

test('as demais ações da gestão de lotes seguem só com o gestor', async () => {
  const amb = ambiente({ login: 'Vanilda', gestor: false });
  try {
    for (const acao of ['criar', 'editar', 'sessoes', 'visivel', 'itens', 'matriz']) {
      const res = resposta();
      await API(pedido({ acao, id: 'lista-x', titulo: 'T', itens: [{ processo: PROC }] }), res);
      assert.equal(res.code, 403, 'ação ' + acao + ' não é da equipe');
      assert.equal(amb.gravado.length, 0);
    }
  } finally { amb.volta(); }
});

test('o gestor continua criando listas e fazendo o resto', async () => {
  const amb = ambiente({ login: 'Bruno', gestor: true });
  try {
    const res = resposta();
    await API(pedido({ acao: 'criar-lista', id: 'lista-do-gestor', titulo: 'Lista', itens: [{ processo: PROC }] }), res);
    assert.equal(res.code, 200);
    assert.equal(amb.gravado[0].doc.criado_por, 'Bruno');
  } finally { amb.volta(); }
});

test('sem login do Office não grava: link do relator pela chave não cria lista', async () => {
  const amb = ambiente({ login: null, gestor: false, chave: true });
  try {
    const res = resposta();
    await API(pedido({ acao: 'criar-lista', id: 'lista-x', titulo: 'Lista X', itens: [{ processo: PROC }] }), res);
    assert.equal(res.code, 403, 'a chave do relator abre a leitura, não a gravação');
    assert.equal(amb.gravado.length, 0);
  } finally { amb.volta(); }
});

test('sem credencial nenhuma, a API recusa antes de qualquer gravação', async () => {
  const amb = ambiente({ login: null, gestor: false, chave: false });
  try {
    const res = resposta();
    await API(pedido({ acao: 'criar-lista', id: 'lista-x', titulo: 'Lista X', itens: [{ processo: PROC }] }), res);
    assert.equal(res.code, 401);
    assert.equal(amb.gravado.length, 0);
  } finally { amb.volta(); }
});
