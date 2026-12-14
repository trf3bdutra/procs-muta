/* Muta · autos digitais no Prontuário (0.11)
   Nos autos digitais do PJe, o painel lê a cronologia (painel esquerdo: documentos com ID, tipo, descrição, data e hora) e:
   - lista os documentos no Prontuário › Processo, com um campo de especificação (gravado em "Outras peças" da ficha) e os
     botões Inteiro teor (texto do documento, lido no painel; página digitalizada vai ao OCR), OCR (todas as páginas pelo
     OCR local, ocr.js) e ↗ (o PDF no próprio PJe, numa aba nova);
   - monta a Situação atual (última decisão, última peça, última informação e última movimentação);
   - com o texto das peças, roda o mesmo motor de leitura do inteiro teor do Caput e da Ex Officio (padrao/inteiro-teor.js,
     com o calendário forense): sugere os campos da ficha (sentença, origem, recursos e contrarrazões, outras peças,
     tempestividade, preparo, representação e procuração, MPF, gratuidade) e alerta o que a triagem precisa conferir
     (tipo de julgamento, órgão prolator, MPF no 2º grau, parte idosa, prazo em dobro, contrarrazões, remessa necessária, Pix).
   Tudo é sugestão: só vai à ficha o que a pessoa marcar. No PJe, só leitura: o download é o mesmo do botão do documento.
   O texto das peças fica só na memória do painel. */
(function () {
'use strict';
var br = window.MutaProntuarioBridge;
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function S(v) { return String(v == null ? '' : v).trim(); }
function N(v) { return S(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '); }
function iso(d) { var m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(S(d)); if (m) return m[3] + '-' + m[2] + '-' + m[1]; m = /^(\d{4})-(\d{2})-(\d{2})/.exec(S(d)); return m ? m[0] : ''; }
function brD(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(S(v)); return m ? m[3] + '/' + m[2] + '/' + m[1] : S(v); }
function GB() { return window.MutaGabinete || {}; }

var A = { sel: {}, gravados: {}, grav: null, mostrados: {}, auto: null, autoSig: {}, recusa: {}, tAuto: 0, cnj: '', itens: null, idp: '', host: '', em: 0, lendo: false, erro: '', docs: {}, msg: '', sug: null, sugMsg: '', abertos: {}, filtro: 'pecas', docAba:'docs', fila: 0, esp: {}, tEsp: null };

/* ---------- categorias pelo tipo do documento no PJe: [chave, padrão, rótulo, grupo] ---------- */
var CAT = [
  /* 0.87.4: volume do processo físico convertido ("Documento Digitalizado (Volume 01 parte A)"): é peça principal e lido por inteiro */
  ['digitalizado', /^documento digitalizado|^(autos|processo) f[íi]sicos? digitaliz|^volume\b/i, 'Autos digitalizados', 'Provas e documentos'],
  ['sentenca', /^senten[çc]a/i, 'Sentença', 'Decisões'],
  ['acordao', /^ac[óo]rd[ãa]o/i, 'Acórdão', 'Decisões'],
  ['decisao', /^decis[ãa]o/i, 'Decisão', 'Decisões'],
  ['despacho', /^despacho/i, 'Despacho', 'Decisões'],
  ['adesivo', /adesiv/i, 'Recurso adesivo', 'Recursos'],
  ['apelacao', /^(apela[çc][ãa]o|recurso de apela|raz[õo]es de apela)/i, 'Apelação', 'Recursos'],
  ['ed', /^embargos de declara/i, 'Embargos de declaração', 'Recursos'],
  ['agint', /^agravo interno/i, 'Agravo interno', 'Recursos'],
  ['agravo', /^agravo/i, 'Agravo', 'Recursos'],
  ['recurso', /^recurso (especial|extraordin|ordin|inominado)/i, 'Recurso', 'Recursos'],
  ['contrarrazoes', /^(contrarraz|contra-raz|contraminuta|resposta ao recurso)/i, 'Contrarrazões', 'Recursos'],
  ['parecer', /^parecer|^manifesta[çc][ãa]o do (mp|minist)|^cota do mp|^promo[çc][ãa]o/i, 'Parecer do MPF', 'MPF'],
  ['inicial', /^peti[çc][ãa]o inicial|^inicial/i, 'Petição inicial', 'Petições'],
  ['contestacao', /^contesta[çc]/i, 'Contestação', 'Petições'],
  ['replica', /^r[ée]plica|^impugna[çc][ãa]o [àa] contesta/i, 'Réplica', 'Petições'],
  ['peticao', /^peti[çc][ãa]o|^manifesta[çc]/i, 'Petição', 'Petições'],
  ['laudo', /^laudo/i, 'Laudo pericial', 'Provas e documentos'],
  ['procuracao', /^procura[çc]|substabelecimento/i, 'Procuração', 'Provas e documentos'],
  ['custas', /custas|recolhimento|\bguia\b|\bgru\b|comprovante de pagamento|preparo/i, 'Custas e preparo', 'Provas e documentos'],
  ['intimacao', /^intima[çc]|^certid[ãa]o de (intima|publica)|^ci[êe]ncia|^publica[çc]/i, 'Intimação', 'Andamento'],
  ['informacao', /^informa[çc]|^certid[ãa]o|^ato ordinat/i, 'Informação', 'Andamento'],
  ['transito', /tr[âa]nsito em julgado/i, 'Certidão de trânsito', 'Andamento']
];
/* peças cujo texto alimenta a leitura automática (as mesmas do extrator do Caput) */
var PRINC = { digitalizado: 1, sentenca: 1, acordao: 1, decisao: 1, apelacao: 1, adesivo: 1, ed: 1, agint: 1, agravo: 1, recurso: 1, contrarrazoes: 1, parecer: 1, procuracao: 1, custas: 1, inicial: 1, intimacao: 1 };
function categoria(tipo) {
  for (var i = 0; i < CAT.length; i++) if (CAT[i][1].test(tipo)) return { k: CAT[i][0], rot: CAT[i][2], g: CAT[i][3] };
  return { k: 'outro', rot: 'Documento', g: 'Outros' };
}
/* todos os documentos, do mais recente para o mais antigo (como no PJe) */
function lista() {
  var out = [];
  (A.itens || []).forEach(function (it) {
    (it.docs || []).forEach(function (d, j) {
      var c = categoria(d.tipo);
      out.push({ id: d.id, tipo: d.tipo, desc: d.desc, origem: d.origem, data: it.data, hora: it.hora, k: c.k, rot: c.rot, g: c.g, anexo: j > 0, movs: it.movs || [] });
    });
  });
  return out;
}
function movimentos() {
  var out = [];
  (A.itens || []).forEach(function (it) { (it.movs || []).forEach(function (m) { out.push({ t: m, data: it.data, hora: it.hora }); }); });
  return out;
}

/* ---------- leitura da cronologia ---------- */
function cnjAtual() { var k = br.chaveAtual(); return k && k !== 'avulso' ? Muta.formatarCnj(k) : ''; }
function redesenhar() { if (GB().render) GB().render(); }
/* 0.44: ler e reler sempre trazem a íntegra: a cronologia toda e o texto de todos os documentos */
function SG() { return window.MutaSigilo || null; }
/* 0.69: processo sigiloso sem liberação — a extensão não lê os autos */
function sigBloq() { var g = SG(); return !!(g && g.bloqueado()); }
function docBloq(d) { var g = SG(); return !!(g && d && g.docBloqueado(d)); }
function ler() {
  var tudo = true;
  if (!window.MutaPje || !window.MutaPje.lerAutos) return Promise.resolve();
  if (sigBloq()) { A.erro = 'Processo sigiloso: a leitura dos autos está bloqueada. Peça a liberação ao Desembargador ou ao gestor, ou use a senha no alto do cartão.'; redesenhar(); return Promise.resolve(); }
  A.lendo = tudo ? 'tudo' : true; A.erro = ''; A.msg = ''; redesenhar();
  return window.MutaPje.lerAutos(tudo).then(function (r) {
    if (r.numero && r.numero !== A.cnj) { A.docs = {}; A.sug = null; A.abertos = {}; A.gravados={}; A.sel={}; A.esp={}; A.docAba='docs'; }
    A.lendo = false; A.tudo = !!tudo; A.itens = r.itens || []; try { if (SG()) SG().docs(lista().filter(function (d) { return SG().docSigiloso(d); }).length); } catch (e) {} A.idp = r.idp || ''; A.host = r.host || ''; A.cnj = r.numero || ''; A.em = Date.now(); A.sug = null;
    redesenhar();
    try { document.dispatchEvent(new Event('muta:autos')); } catch (e) {}
    /* leitura automática: com os autos do processo aberto e nenhuma peça principal lida, lê as principais (o Roteiro se preenche ao fim) */
    if (lidoDoProcesso() && !A.fila) extrairIntegra();
  }, function (e) { A.lendo = false; A.erro = e.message; redesenhar(); });
}
function lidoDoProcesso() { var c = cnjAtual(); return !!(A.itens && A.cnj && c && Muta.chaveProcesso(A.cnj) === Muta.chaveProcesso(c)); }

/* ---------- texto dos documentos ---------- */
var PDF_PRONTO = false;
function pdfLib() {
  var L = window.pdfjsLib;
  if (!L) throw new Error('leitor de PDF indisponível');
  if (!PDF_PRONTO) { L.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; PDF_PRONTO = true; }
  return L;
}
function b64bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
/* texto do PDF: camada de texto de cada página; a página sem texto (digitalizada) vai ao OCR local (ocr.js).
   modo 'ocr' passa todas as páginas pelo OCR (camada de texto ruim ou ausente). */
var OCR_MAX = 30;
/* 0.87.4: a camada de texto (inclusive a de OCR que vem no PDF digitalizado, como a dos volumes convertidos) é lida em todas as páginas
   — antes, só as 25 primeiras (60 nas peças principais), e o volume de 150 páginas ficava sem o resto; o OCR local segue só nas páginas
   sem texto (até OCR_MAX na leitura automática; no botão OCR, até OCR_TODO) */
var PAG_MAX = 1500, OCR_TODO = 400;
/* só deixa passar <b>, <i>, <u> e <br> do HTML leve que o leitor do PJe monta */
function limpaH(h) { return String(h || '').replace(/<(?!\/?(b|i|u)>|br>)[^>]*>/g, ''); }
var SVGDL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg> ';
function semTexto(t) { return S(t).replace(/\s/g, '').length < 25; }
function textoPdf(b64, max, modo, aviso) {
  var L = pdfLib();
  return L.getDocument({ data: b64bytes(b64), isEvalSupported: false, disableFontFace: true }).promise.then(function (pdf) {
    var n = pdf.numPages, ate = Math.min(n, max || 40), partes = [], p = Promise.resolve();
    for (var i = 1; i <= ate; i++) (function (k) {
      p = p.then(function () { return pdf.getPage(k); }).then(function (pg) { return pg.getTextContent(); }).then(function (c) {
        partes[k - 1] = c.items.map(function (it) { return it.str + (it.hasEOL ? '\n' : ' '); }).join('').replace(/[ \t]+\n/g, '\n');
      });
    })(i);
    return p.then(function () {
      var alvo = [];
      for (var k = 1; k <= Math.min(ate, modo === 'ocr' ? OCR_TODO : ate); k++) if (modo === 'ocr' || semTexto(partes[k - 1])) alvo.push(k);
      if (modo !== 'ocr') alvo = alvo.slice(0, OCR_MAX);
      if (!alvo.length || !window.MutaOcr || !MutaOcr.disponivel()) return { ocr: 0 };
      return MutaOcr.paginas(pdf, alvo, aviso).then(function (o) {
        alvo.forEach(function (k) { if (!semTexto(o[k]) || semTexto(partes[k - 1])) partes[k - 1] = o[k]; });
        return { ocr: alvo.length };
      });
    }).then(function (x) {
      try { pdf.destroy(); } catch (e) {}
      return { texto: partes.join('\n'), pags: n, lidas: ate, ocr: x.ocr };
    }, function (e) { try { pdf.destroy(); } catch (e2) {} throw e; });
  });
}
/* modo 'ocr': lê de novo o documento passando todas as páginas pelo OCR */
function extrair(id, modo) {
  var origemLeitura=A.docs,cnjLeitura=A.cnj,d = A.docs[id], dl = lista().filter(function (x) { return x.id === id; })[0]; if(!lidoDoProcesso()||!dl)return Promise.resolve({estado:'erro',erro:'Documento não pertence aos autos abertos'});
  if (sigBloq() || docBloq(dl)) { A.docs[id] = { estado: 'sig' }; redesenhar(); return Promise.resolve(A.docs[id]); }
  if (d && (d.estado === 'lendo' || (d.estado === 'ok' && modo !== 'ocr') || (modo === 'ocr' && d.modo === 'ocr' && d.estado === 'ok'))) return Promise.resolve(d);
  var doc = lista().filter(function (x) { return x.id === id; })[0];
  A.docs[id] = { estado: 'lendo', modo: modo || '' }; redesenhar();
  var aviso = function (f, t) { if(A.docs!==origemLeitura||A.cnj!==cnjLeitura||!lidoDoProcesso())return; var x = A.docs[id]; if (x && x.estado === 'lendo') { x.prog = 'OCR ' + f + '/' + t; redesenhar(); } };
  return window.MutaPje.lerDocumento(A.idp, id).then(function (r) {
    if (r.fmt === 'pdf') return textoPdf(r.b64, PAG_MAX, modo, aviso).then(function (t) { return { fmt: 'pdf', texto: t.texto, pags: t.pags, lidas: t.lidas, ocr: t.ocr, url: r.url }; });
    return { fmt: 'html', texto: r.texto, html: r.html || null, pags: 0, url: r.url };
  }).then(function (x) {
    if(A.docs!==origemLeitura||A.cnj!==cnjLeitura||!lidoDoProcesso()||sigBloq()||docBloq(dl))return {estado:'erro',erro:'Leitura descartada: processo alterado ou acesso restrito'};
    var sem = S(x.texto).replace(/\s/g, '').length < 40;
    A.docs[id] = { estado: sem ? 'sem' : 'ok', modo: modo || '', texto: S(x.texto), html: x.html || null, fmt: x.fmt, pags: x.pags, lidas: x.lidas, ocr: x.ocr || 0, url: x.url };
    A.sug = null; redesenhar(); agendarAuto(); return A.docs[id];
  }, function (e) { if(A.docs!==origemLeitura||A.cnj!==cnjLeitura||!lidoDoProcesso())return {estado:'erro',erro:e.message}; A.docs[id] = { estado: 'erro', erro: e.message }; redesenhar(); return A.docs[id]; });
}
/* ---------- baixar em JSON: cada peça e o inteiro teor (formato de acervo/autos/<CNJ>.json.gz, o mesmo do Caput e da Ex Officio) ---------- */
function baixar(nome, obj) {
  var b = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
}
function cnjArq() { return String(A.cnj || cnjAtual() || 'processo').replace(/[^\d.-]/g, ''); }
function pecaJson(id) {
  var d = lista().filter(function (x) { return x.id === id; })[0] || { id: id }, t = A.docs[id] || {};
  return { cnj: A.cnj || cnjAtual(), id: id, tipo: d.tipo || '', descricao: d.desc || '', origem: d.origem || '', juntado_em: d.data || '', hora: d.hora || '', anexo: !!d.anexo,
    categoria: d.rot || '', movimentos: d.movs || [], detalhamento: S(A.esp[id] != null ? A.esp[id] : ''), formato: t.fmt || '', paginas: t.pags || 0, paginas_lidas: t.lidas || 0,
    paginas_ocr: t.ocr || 0, caracteres: S(t.texto).length, texto: S(t.texto), extraido_em: new Date().toISOString() };
}
function baixarPeca(id) { return extrair(id).then(function () { baixar(cnjArq() + '_ID' + id + '.json', pecaJson(id)); }); }
/* inteiro teor: lê o que falta (três de cada vez) e baixa tudo num arquivo */
function baixarTudo() {
  if (sigBloq()) { A.erro = 'Processo sigiloso: o inteiro teor não é baixado sem liberação.'; redesenhar(); return Promise.resolve(); }
  var L = lista(), falta = L.filter(function (d) { return !(A.docs[d.id] && /^(ok|sem)$/.test(A.docs[d.id].estado)); });
  A.todo = { feitos: 0, total: falta.length }; A.msg = ''; redesenhar();
  var i = 0;
  function trab() { if (i >= falta.length) return Promise.resolve(); var d = falta[i++]; return extrair(d.id).then(null, function () {}).then(function () { A.todo.feitos++; redesenhar(); }).then(trab); }
  return Promise.all([trab(), trab(), trab()]).then(function () {
    var mov = movimentos(), sec = ['===== MOVIMENTAÇÕES (linha do tempo do PJe, mais recente primeiro) =====', mov.map(function (m) { return m.data + (m.hora ? ' ' + m.hora : '') + ' · ' + m.t; }).join('\n'), ''];
    var docs = [], faltam = [];
    L.forEach(function (d) { var t = A.docs[d.id] || {};
      if (!t.texto) faltam.push(d.id);
      docs.push({ id: d.id, tipo: d.tipo, descricao: d.desc, juntado_por: '', juntado_em: d.data, formato: t.fmt || '', paginas: t.pags || 0, caracteres: S(t.texto).length, anexo: !!d.anexo, detalhamento: S(A.esp[d.id] || '') , paginas_ocr: t.ocr || 0 });
      sec.push('===== ID ' + d.id + ' | ' + d.tipo + ' | ' + (d.desc || d.tipo) + ' | juntado em ' + d.data + (t.fmt === 'pdf' ? ' | pdf ' + (t.pags || 0) + ' pág.' : t.fmt ? ' | ' + t.fmt : '') + (t.ocr ? ' | OCR ' + t.ocr + ' pág.' : '') + ' =====', S(t.texto), ''); });
    baixar(cnjArq() + '.json', { cnj: A.cnj || cnjAtual(), extraido_em: new Date().toISOString(), origem: 'Extensão HERO18810 (painel ao lado do PJe)',
      lista: JSON.stringify(L.map(function (d) { return [d.id, d.tipo, d.desc || d.tipo, '', d.data, d.hora || '', d.anexo ? 'anexo' : '']; })), docs: JSON.stringify(docs), faltam: faltam, texto: sec.join('\n') });
    A.todo = null; A.msg = 'Inteiro teor baixado: ' + L.length + ' documento(s)' + (faltam.length ? ', ' + faltam.length + ' sem texto' : '') + '.'; redesenhar();
  });
}
/* 0.90.3 (14/12/2026, pedido do dutra): baixar cada coisa ou tudo — peça em JSON, PDF (o arquivo do próprio PJe), texto ou OCR
   (abre noutra aba); listas de peças, expedientes e movimentações em CSV ou JSON; tudo em JSON, texto ou os PDFs um a um.
   Só lê no PJe; nada se grava. Sigiloso bloqueado como na leitura. */
function baixarBlob(nome, blob) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 8000); }
function docDe(id) { return lista().filter(function (x) { return x.id === id; })[0] || { id: id }; }
function nomeArq(id, ext) { var d = docDe(id); return cnjArq() + '_ID' + id + (d.tipo ? '_' + S(d.tipo).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) : '') + '.' + ext; }
function cabTxt(id) { var d = docDe(id), t = A.docs[id] || {}; return 'Processo ' + (A.cnj || cnjAtual()) + ' · ID ' + id + ' · ' + (d.tipo || '') + (d.desc && d.desc !== d.tipo ? ' (' + d.desc + ')' : '') + ' · juntado em ' + (d.data || '') + (d.hora ? ' ' + d.hora : '') + (t.fmt === 'pdf' ? ' · pdf ' + (t.pags || 0) + ' pág.' : '') + (t.ocr ? ' · OCR em ' + t.ocr + ' pág.' : ''); }
function bloqueio() { if (sigBloq()) return Promise.reject(new Error('Processo sigiloso: nada se baixa sem liberação.')); if (!lidoDoProcesso()) return Promise.reject(new Error('Leia os autos deste processo primeiro.')); return null; }
function aviso(m) { A.msg = m; redesenhar(); }
function baixarTexto(id) { var b = bloqueio(); if (b) return b; return extrair(id).then(function (t) { if (!t || !t.texto) throw new Error('Sem texto nesta peça: tente o OCR.'); baixarBlob(nomeArq(id, 'txt'), new Blob([cabTxt(id) + '\n\n' + t.texto], { type: 'text/plain;charset=utf-8' })); }); }
function baixarPdf(id) { var b = bloqueio(); if (b) return b; if (docBloq(docDe(id))) return Promise.reject(new Error('Documento sigiloso.'));
  return window.MutaPje.lerDocumento(A.idp, id).then(function (r) {
    if (r.fmt === 'pdf' && r.b64) { var bin = atob(r.b64), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); baixarBlob(nomeArq(id, 'pdf'), new Blob([u8], { type: 'application/pdf' })); return 'pdf'; }
    var h = r.html || ('<pre style="white-space:pre-wrap;font:14px Georgia,serif">' + esc(r.texto || '') + '</pre>');
    baixarBlob(nomeArq(id, 'html'), new Blob(['<!DOCTYPE html><meta charset="utf-8"><title>' + esc(cabTxt(id)) + '</title>' + h], { type: 'text/html;charset=utf-8' })); return 'html'; }); }
/* OCR: lê de novo todas as páginas pelo OCR e abre o texto numa aba nova (a janela abre já, para o navegador não barrar) */
function abrirOcr(id) { var b = bloqueio(); if (b) return b; if (!window.MutaOcr || !MutaOcr.disponivel()) return Promise.reject(new Error('OCR indisponível neste navegador.'));
  var w = window.open('', '_blank'); if (w) { try { w.document.write('<meta charset="utf-8"><title>OCR · ID ' + esc(id) + '</title><p style="font:14px system-ui;padding:24px">Passando as páginas pelo OCR… pode levar alguns minutos.</p>'); } catch (e) {} }
  return extrair(id, 'ocr').then(function (t) { var txt = S(t && t.texto);
    var html = '<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>OCR · ID ' + esc(id) + '</title><style>body{margin:0;background:#fbfaf5;color:#203b39;font:15px/1.6 Georgia,serif}header{position:sticky;top:0;background:#fff;border-bottom:1px solid #d8d3c6;padding:10px 24px;font:12px ui-monospace,monospace}main{max-width:820px;margin:0 auto;padding:24px;white-space:pre-wrap}</style><header>' + esc(cabTxt(id)) + '</header><main>' + (txt ? esc(txt) : '<i>O OCR não achou texto.</i>') + '</main></html>';
    var u = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    if (w && !w.closed) w.location.href = u; else if (window.MutaPje && MutaPje.abrir) MutaPje.abrir(u); else window.open(u, '_blank');
  }, function (e) { try { if (w) w.close(); } catch (e2) {} throw e; }); }
function csv(L, cols) { var q = function (v) { v = S(v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return '﻿' + cols.map(function (c) { return c[0]; }).join(';') + '\n' + L.map(function (x) { return cols.map(function (c) { return q(c[1](x)); }).join(';'); }).join('\n'); }
var EXP_RX = /EXPEDI|INTIMA|CITA[ÇC]|DECORRID|PUBLICAD|DISPONIBILIZAD|CI[ÊE]NCIA|PRAZO|CARTA|MANDADO|OF[ÍI]CIO|NOTIFICA/i;
function baixarLista(qual, fmt) { var b = bloqueio(); if (b) return b;
  var L, cols, nome;
  if (qual === 'pc') { L = lista(); nome = 'pecas'; cols = [['ID', function (d) { return d.id; }], ['Juntada', function (d) { return d.data + (d.hora ? ' ' + d.hora : ''); }], ['Tipo', function (d) { return d.tipo; }], ['Descrição', function (d) { return d.desc; }], ['Categoria', function (d) { return d.rot; }], ['Anexo', function (d) { return d.anexo ? 'sim' : ''; }], ['Texto lido', function (d) { var t = A.docs[d.id]; return t && t.estado === 'ok' ? 'sim' : ''; }], ['Páginas', function (d) { return (A.docs[d.id] || {}).pags || ''; }], ['OCR', function (d) { return (A.docs[d.id] || {}).ocr || ''; }]]; }
  else { var M = movimentos(); L = qual === 'ex' ? M.filter(function (m) { return EXP_RX.test(m.t); }) : M; nome = qual === 'ex' ? 'expedientes' : 'movimentacoes'; cols = [['Data', function (m) { return m.data; }], ['Hora', function (m) { return m.hora; }], ['Movimento', function (m) { return m.t; }]]; }
  if (fmt === 'json') baixar(cnjArq() + '_' + nome + '.json', { cnj: A.cnj || cnjAtual(), extraido_em: new Date().toISOString(), itens: L.map(function (x) { var o = {}; cols.forEach(function (c) { o[c[0]] = c[1](x); }); return o; }) });
  else baixarBlob(cnjArq() + '_' + nome + '.csv', new Blob([csv(L, cols)], { type: 'text/csv;charset=utf-8' }));
  return Promise.resolve(); }
/* tudo em texto: lê o que falta (três de cada vez) e junta num .txt, com as movimentações no começo */
function baixarTextoTudo() { var b = bloqueio(); if (b) return b; var L = lista(), i = 0, falta = L.filter(function (d) { return !(A.docs[d.id] && /^(ok|sem)$/.test(A.docs[d.id].estado)); });
  A.todo = { feitos: 0, total: falta.length }; redesenhar();
  function trab() { if (i >= falta.length) return Promise.resolve(); var d = falta[i++]; return extrair(d.id).then(null, function () {}).then(function () { A.todo.feitos++; redesenhar(); }).then(trab); }
  return Promise.all([trab(), trab(), trab()]).then(function () { A.todo = null;
    var out = ['INTEIRO TEOR · ' + (A.cnj || cnjAtual()) + ' · extraído em ' + new Date().toLocaleString('pt-BR'), '', '===== MOVIMENTAÇÕES (mais recente primeiro) =====', movimentos().map(function (m) { return m.data + (m.hora ? ' ' + m.hora : '') + ' · ' + m.t; }).join('\n'), ''];
    L.forEach(function (d) { out.push('===== ' + cabTxt(d.id) + ' =====', S((A.docs[d.id] || {}).texto) || '(sem texto)', ''); });
    baixarBlob(cnjArq() + '_inteiro-teor.txt', new Blob([out.join('\n')], { type: 'text/plain;charset=utf-8' })); aviso('Inteiro teor em texto baixado: ' + L.length + ' peça(s).'); }); }
/* todos os PDFs: um arquivo por peça, um de cada vez (o Chrome pode pedir licença para vários downloads) */
function baixarPdfsTudo() { var b = bloqueio(); if (b) return b; var L = lista().filter(function (d) { return !docBloq(d); }), i = 0, ok = 0, er = 0;
  A.todo = { feitos: 0, total: L.length }; redesenhar();
  function prox() { if (i >= L.length) return Promise.resolve(); var d = L[i++]; return baixarPdf(d.id).then(function () { ok++; }, function () { er++; }).then(function () { A.todo.feitos++; redesenhar(); return new Promise(function (r) { setTimeout(r, 350); }); }).then(prox); }
  return prox().then(function () { A.todo = null; aviso('Arquivos baixados: ' + ok + (er ? ' · ' + er + ' com erro' : '') + '.'); }); }
/* as peças principais, da mais recente para a mais antiga, três de cada vez (no máximo 30) */
function extrairPrincipais() {
  var L = lista().filter(function (d) { return PRINC[d.k] && !(A.docs[d.id] && /^(ok|sem)$/.test(A.docs[d.id].estado)); }).slice(0, 30);
  if (!L.length) { A.msg = 'As peças principais já foram lidas.'; redesenhar(); return Promise.resolve(); }
  A.fila = L.length; A.msg = ''; redesenhar();
  var i = 0;
  function trab() { if (i >= L.length) return Promise.resolve(); var d = L[i++]; return extrair(d.id).then(function () { A.fila--; }, function () { A.fila--; }).then(trab); }
  return Promise.all([trab(), trab(), trab()]).then(function () { A.fila = 0; A.msg = 'Peças principais lidas: ' + L.length + '.'; A.sug = null; redesenhar(); agendarAuto(); });
}
/* a íntegra: todos os documentos ainda sem texto, das peças principais para as demais, três de cada vez */
function extrairIntegra() {
  var L = lista().filter(function (d) { return !(A.docs[d.id] && /^(ok|sem|lendo)$/.test(A.docs[d.id].estado)); });
  L.sort(function (a, b) { return (PRINC[b.k] ? 1 : 0) - (PRINC[a.k] ? 1 : 0); });
  if (!L.length) { A.msg = ''; redesenhar(); agendarAuto(); return Promise.resolve(); }
  A.fila = L.length; A.integra = { feitos: 0, total: L.length }; A.msg = ''; redesenhar();
  var i = 0;
  function trab() { if (i >= L.length) return Promise.resolve(); var d = L[i++]; return extrair(d.id).then(null, function () {}).then(function () { A.fila--; A.integra.feitos++; }).then(trab); }
  return Promise.all([trab(), trab(), trab()]).then(function () { A.fila = 0; A.integra = null; A.sug = null; redesenhar(); agendarAuto(); try { document.dispatchEvent(new Event('muta:autos')); } catch (e) {} gravarSozinho(); });
}
/* versão simples (servidor e assessor): lidos os autos, grava sem perguntar o que ainda não está no acervo;
   a gravação junta por documento (api/_ficha.js › juntarAutos), então uma leitura nova só acrescenta o que mudou */
function gravarSozinho() {
  /* 0.82.4: no painel no padrão da Pauta o inteiro teor também é gravado sozinho (não há aba Autos) */
  if (!((window.MutaPerfil && MutaPerfil.simples()) || A.forcar || (window.MutaGabinete && MutaGabinete.hpAtivo && MutaGabinete.hpAtivo())) || !lidoDoProcesso() || sigBloq() || A.grav) return;
  /* só o que ainda não foi gravado nesta leitura; o já gravado fica desmarcado (0.81) */
  lista().forEach(function (d) { if (!docBloq(d)) A.sel[d.id] = !A.gravados[d.id]; });
  var fim = function () { if (!A.forcar) return; var k = Muta.chaveProcesso(A.cnj); A.forcar = false;
    try { chrome.storage.local.get('hero-lidos').then(function (o) { var L = o['hero-lidos'] || {}; L[k] = { em: new Date().toISOString(), msg: A.gravMsg || '' }; return chrome.storage.local.set({ 'hero-lidos': L }); }); chrome.storage.session.remove('hero-ler-ao-abrir'); } catch (e) {} };
  if (marcados().length) gravarMarcados().then(fim); else gravarMov().then(fim);
}
/* 12/12/2026 (pedido do gestor): sem peça nova, a linha do tempo (movimentações e expedientes) ainda vai ao inteiro teor do
   acervo; o servidor só faz commit se ela mudou (api/_ficha.js › gravarAutos › semMudanca) */
function gravarMov() {
  var g = GB(), cnj = A.cnj || cnjAtual(), M = movimentos(), sig = cnj + '|' + M.length + '|' + (M[0] ? M[0].data + M[0].t : '');
  if (!g.api || !M.length || sigBloq() || A.movGrav === sig) return Promise.resolve();
  A.movGrav = sig;
  var lis = lista().map(function (d) { return [d.id, d.tipo, d.desc || d.tipo, '', d.data, d.hora || '', d.anexo ? 'anexo' : '']; });
  var mov = '===== MOVIMENTAÇÕES (linha do tempo do PJe, mais recente primeiro) =====\n' + M.map(function (m) { return m.data + (m.hora ? ' ' + m.hora : '') + ' · ' + m.t; }).join('\n') + '\n';
  return g.api('/api/pauta?ficha=1', { method: 'POST', body: JSON.stringify({ cnj: cnj, sigilo: SG() ? SG().token() : '', autos: { lista: lis, mov: mov, docs: [], secoes: [] } }) }).then(null, function () { A.movGrav = ''; });
}
/* 0.80 · Monitoramento › "Ler e preencher": o service worker abre os autos do processo (ronda-fundo.js › abrirAutos) e marca
   em storage.session "hero-ler-ao-abrir"; quando o painel chega a esse processo, lê os autos inteiros (com novas tentativas
   enquanto a página carrega), o preenchimento automático põe nos campos vazios o que achou e tudo se grava no acervo. */
function lerAoAbrir(n) {
  if (!window.chrome || !chrome.storage || !chrome.storage.session) return;
  chrome.storage.session.get('hero-ler-ao-abrir').then(function (o) {
    var f = o['hero-ler-ao-abrir'], c = cnjAtual();
    if (!f || !c || f.chave !== Muta.chaveProcesso(c) || A.lendo || A.fila) return;
    A.forcar = true;
    ler().then(function () { if (!lidoDoProcesso() && (n || 0) < 8) setTimeout(function () { lerAoAbrir((n || 0) + 1); }, 2500); });
  }).catch(function () {});
}
document.addEventListener('muta:prontuario', function () { setTimeout(lerAoAbrir, 800); });
function abrirPdf(id) {
  if (!A.idp) return;
  var url = 'https://' + (A.host || 'pje2g.trf3.jus.br') + '/pje/seam/resource/rest/pje-legacy/documento/download/TRF3/2g/' + A.idp + '/' + id;
  window.MutaPje.abrir(url);
}

/* ---------- motor do inteiro teor (padrao/inteiro-teor.js) ---------- */
/* o texto no formato .md que o motor lê: cabeçalho do processo e uma seção por documento, em ordem cronológica */
function md() {
  var g = GB(), fo = g.fo ? g.fo() || {} : {}, cnj = A.cnj || cnjAtual();
  var L = lista().filter(function(d){return !docBloq(d)&&!(SG()&&SG().docSigiloso(d));}).sort(function (a, b) { return Number(a.id) - Number(b.id); });
  var out = ['# Processo ' + cnj];
  [['Classe', fo.classe_judicial || fo.Classe], ['Assunto', fo.Assunto], ['Polo ativo', fo.polo_ativo], ['Polo passivo', fo.polo_passivo]].forEach(function (x) { if (S(x[1])) out.push('- ' + x[0] + ': ' + String(x[1]).replace(/\n+/g, '; ')); });
  out.push('');
  L.forEach(function (d) {
    out.push('# ' + d.id + ' - ' + d.tipo + (d.desc && N(d.desc) !== N(d.tipo) ? ' (' + d.desc + ')' : ''));
    out.push('- Juntado em: ' + d.data + (d.hora ? ' ' + d.hora : ''));
    out.push('');
    var x=A.docs[d.id],t=x&&x.estado==='ok'&&x.texto;
    if (t) out.push(t);
    out.push('');
  });
  return out.join('\n');
}
function alvoDe(chave) {
  var F = GB().modelo ? GB().modelo() : null, achou = null;
  ((F && F.abas) || []).forEach(function (a) { (a.grupos || []).forEach(function (g) { (g.campos || []).forEach(function (c) { if (!achou && c.chave === chave && c.secao && c.editavel !== false && !c.calculado) achou = c; }); }); });
  return achou;
}
function valorPara(c, v) {
  v = S(v); if (c.mapa && c.mapa[v]) return c.mapa[v];
  if (c.tipo === 'lista') { var o = (c.opcoes || []).map(function (x) { return typeof x === 'string' ? x : x.valor; }).filter(function (x) { return N(x) === N(v); })[0]; if (o) return o; }
  if (c.tipo === 'simnao') return /^(2|sim|s|true)$/i.test(v) ? 'Sim' : /^(1|n[aã]o|false)$/i.test(v) ? 'Não' : v;
  if (c.tipo === 'data') return iso(v) || '';
  return v;
}
function linhaAntiga() {
  var g = GB(), op = (g.op && g.op()) || {}, r = Object.assign({ Processo: A.cnj || cnjAtual() }, (g.fo && g.fo()) || {});
  ['origem', 'triagem', 'producao', 'pauta', 'controles'].forEach(function (s) { Object.assign(r, op[s] || {}); });
  delete r.sessoes; return r;
}
function gravado(sec, k) { var g = GB(); return g.gravado ? g.gravado(sec, k) : ''; }
function linhasGravadas(sec, k) { var v = gravado(sec, k); return Array.isArray(v) ? v : []; }
/* as sugestões do motor, no formato da ficha (o mesmo da Ex Officio: padrao/ficha-dialogo.js · itensTeor) */
function mapear(L) {
  var out = [], contra = [], proc = [], TB = { rec: Object.create(null), contra: Object.create(null), proc: [], ocorr: [], docs: { rec: [], contra: [], proc: [], ocorr: [] } };
  L.forEach(function (it) {
    if(it.kind==='tempest-table'){
      var tc=alvoDe('Tempestividade por recurso');if(!tc)return;
      var old=linhasGravadas(tc.secao,tc.chave),value=old.map(function(r){return Object.assign({},r);}),rows=Array.isArray(it.rows)?it.rows:[];
      rows.forEach(function(r){if(!S(r.id_recurso))return;var matches=value.filter(function(x){return S(x.id_recurso)===S(r.id_recurso);});if(matches.length===1){var x=matches[0];if(N(x.confirmado)==='sim')return;['recorrente','protocolo','prazo','dobro'].forEach(function(k){if(!S(x[k])&&S(r[k]))x[k]=r[k];});}else if(!matches.length)value.push(r);});
      var igual=JSON.stringify(old)===JSON.stringify(value);
      out.push(Object.assign({},it,{kind:'tabela',alvo:tc.secao+'.'+tc.chave,campo:tc,value:value,current:old,status:igual?'igual':old.length?'conflito':'novo',apply:false,manual:true}));return;
    }
    if(it.kind==='prep-table'){var pc=alvoDe('Preparo por recurso');if(!pc)return;var old=linhasGravadas(pc.secao,pc.chave),value=it.rows||[],igual=JSON.stringify(old)===JSON.stringify(value);out.push(Object.assign({},it,{kind:'tabela',alvo:pc.secao+'.'+pc.chave,campo:pc,value:value,current:old,status:igual?'igual':old.length?'conflito':'novo',apply:false,manual:true}));return;}
    if (it.kind === 'contra') { if (it.key === 'ids') contra.push(it.value); (TB.contra[S(it.doc)||('idx:'+it.idx)] = TB.contra[S(it.doc)||('idx:'+it.idx)] || {})[it.key==='merito'?'teses':it.key] = it.key === 'data' ? (iso(it.value) || it.value) : it.value; TB.docs.contra.push(it.doc); return; }
    if (it.kind === 'rec') { (TB.rec[S(it.doc)||('idx:'+it.idx)] = TB.rec[S(it.doc)||('idx:'+it.idx)] || {})[it.key] = it.key === 'data' ? (iso(it.value) || it.value) : it.value; TB.docs.rec.push(it.doc); return; }
    if (it.kind === 'proc') { proc.push(it); var q = it.proc || {}; TB.proc.push({ id: S(q.id) || S(it.doc), data: iso(q.data) || S(q.data), validade: S(q.validade), advogados: S(q.advogados) }); TB.docs.proc.push(it.doc); return; }
    if (it.kind === 'ocorr') { TB.ocorr.push({ tipo: S(it.value), ids: S(it.ids || it.doc), data: '' }); TB.docs.ocorr.push(it.doc); return; }
    var c = alvoDe(it.key);
    if (!c) return; /* dado do acervo (só leitura) ou sem campo na ficha: fica de fora */
    it.alvo = c.secao + '.' + c.chave; it.campo = c; it.value = valorPara(c, it.value);if(!S(it.value))return;
    var atual = gravado(c.secao, c.chave); if (typeof atual === 'object') atual = '';
    it.current = atual; it.status = !S(atual) ? 'novo' : N(atual) === N(it.value) || (iso(atual) && iso(atual) === iso(it.value)) ? 'igual' : 'conflito'; it.manual = !!it.manual || c.secao==='producao' || !(/^(Sentença - (ID|Data)|ID do Parecer MPF|MPF - Data|Origem - (Juízo|Julgador|Valor da causa)|ID da Procuração)$/.test(c.chave)) || (c.chave==='Sentença - ID'&&(S(it.value).match(/\b\d{6,}\b/g)||[]).length!==1) || /texto-longo/.test(c.tipo) || /Sentença - (Decisão|Resultado|Honorários|Custas)|Impugnada - Síntese|Parecer - Sentido/.test(c.chave); it.apply = it.status === 'novo'&&!it.manual; out.push(it);
  });
  var c1 = alvoDe('Contrarrazões - Situação');
  if (contra.length && c1) { var a1 = gravado(c1.secao, c1.chave); out.push({ sec: 'Recursos e contrarrazões', key: c1.chave, label: 'Contrarrazões', value: 'apresentadas', doc: contra.join(', '), kind: 'field', alvo: c1.secao + '.' + c1.chave, campo: c1, current: a1, status: !a1 ? 'novo' : N(a1) === 'apresentadas' ? 'igual' : 'conflito', apply: !a1 }); }
  var c2 = alvoDe('ID da Procuração');
  if (proc.length && c2) { var pr = proc[proc.length - 1], a2 = gravado(c2.secao, c2.chave), v2 = S(pr.proc && pr.proc.id) || S(pr.doc);
    out.push({ sec: 'Representação', key: c2.chave, label: 'ID da procuração (a última juntada)', value: v2, doc: pr.doc, kind: 'field', alvo: c2.secao + '.' + c2.chave, campo: c2, current: a2, status: !a2 ? 'novo' : N(a2) === N(v2) ? 'igual' : 'conflito', apply: !a2,
      note: pr.proc ? [pr.proc.data ? 'de ' + brD(iso(pr.proc.data) || pr.proc.data) : '', pr.proc.advogados].filter(Boolean).join(' · ') : '' }); }
  function tab(chave, sec, rotulo, novas, porChave, docs) {
    var c = alvoDe(chave); novas = novas.filter(function (x) { return x && Object.keys(x).some(function (k) { return S(x[k]); }); }); if (!c || !novas.length) return;
    var atual = linhasGravadas(c.secao, c.chave), res = atual.map(function (x) { return Object.assign({}, x); });
    novas.forEach(function (n, i) { var nids=S(n[porChave]).match(/\b\d{6,}\b/g)||[],ks=res.map(function(x,i){var xi=S(x[porChave]).match(/\b\d{6,}\b/g)||[];return porChave&&nids.length&&xi.some(function(z){return nids.indexOf(z)>=0;})?i:-1;}).filter(function(i){return i>=0;});var k=ks.length===1?ks[0]:-1;if(ks.length>1)return; if (k < 0 || k >= res.length) res.push(n); else Object.keys(n).forEach(function (f) { if (S(n[f]) && !S(res[k][f])) res[k][f] = n[f]; }); });
    var igual = JSON.stringify(atual) === JSON.stringify(res);
    out.push({ sec: sec, key: chave, label: rotulo, value: res, doc: docs.filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', '), kind: 'tabela', alvo: c.secao + '.' + c.chave, campo: c, current: atual,
      status: !atual.length ? 'novo' : igual ? 'igual' : 'conflito', manual: /^(Recursos|Contrarrazões|Procurações)$/.test(chave), apply: !atual.length&&!/^(Recursos|Contrarrazões|Procurações)$/.test(chave), note: res.length + (res.length === 1 ? ' linha' : ' linhas') + (atual.length ? ' (hoje: ' + atual.length + ')' : '') });
  }
  tab('Recursos', 'Recursos e contrarrazões', 'Recursos', Object.values(TB.rec), 'ids', TB.docs.rec);
  tab('Contrarrazões', 'Recursos e contrarrazões', 'Contrarrazões (peças)', Object.values(TB.contra), 'ids', TB.docs.contra);
  tab('Procurações', 'Representação', 'Procurações', TB.proc, 'id', TB.docs.proc);
  tab('Outras peças', 'Outras peças e ocorrências', 'Outras peças', TB.ocorr, 'ids', TB.docs.ocorr);
  return out;
}
function sugerirAbertura(P,T){
 if(!T.comandosRelatorio||sigBloq()||(SG()&&SG().sigiloso()))return;
 var ids=S(gravado('origem','Sentença - ID')).split(/[,;\s]+/).filter(Boolean);
 var ds=P.docs.filter(function(d){return d.target==='sentenca'&&!d.edDe;});
 var d=ids.length===1?ds.find(function(d){return S(d.id)===ids[0];}):!ids.length&&ds.length===1?ds[0]:null;
 if(!d||docBloq(d)||(SG()&&SG().docSigiloso(d)))return;
 var rows=T.comandosRelatorio(d);if(!rows.length||rows.length>60||rows.some(function(r){return r.evidencia.length>4000||r.redacao.length>4000;}))return;
 function add(k,L){var c=alvoDe(k);if(!c||!L.length)return;var old=linhasGravadas(c.secao,c.chave);if(old.length)return;
 A.sug.push({sec:'Decisão recorrida / sentença',key:k,label:c.rotulo,kind:'tabela',alvo:c.secao+'.'+c.chave,campo:c,value:L,current:old,status:'novo',apply:false,manual:true,doc:S(d.id),note:'Conferir ID, capítulos, base literal e ressalvas. Comandos só alimentam o relatório depois de confirmados na ficha.'});}
 add('Sentença - Comandos',rows);add('Sucumbência da decisão recorrida',T.sucumbenciaRelatorio(rows));
}
function sugerirQuestoes(){
  var c=alvoDe('Questões jurídicas individualizadas');if(!c||sigBloq()||(SG()&&SG().sigiloso()))return;
  var rec=(A.sug||[]).find(function(x){return x.key==='Recursos';}),R=rec&&rec.value||[],rows=linhasGravadas(c.secao,c.chave).map(function(x){return Object.assign({},x);}),added=0;
  R.forEach(function(r){
    var ids=S(r.ids).match(/\b\d{6,}\b/g)||[];if(!ids.length)return;
    var D=lista().filter(function(d){return ids.indexOf(S(d.id))>=0;});
    if(!D.length||D.some(function(d){return docBloq(d)||!A.docs[d.id]||A.docs[d.id].estado!=='ok';}))return;
    [['preliminares','Preliminar'],['teses','Mérito'],['merito','Mérito']].forEach(function(p){
      S(r[p[0]]).split(/\n+|;\s*(?=\(?\d+\)|[A-Za-zÀ-ÿ])/).map(function(t){return S(t).replace(/^\s*(?:\(?\d+[).]|[-–•])\s*/,'');}).filter(Boolean).forEach(function(t){
        if(rows.some(function(q){return S(q.id_recurso)===ids[0]&&N(q.alegacao)===N(t);}))return;
        rows.push({ordem:String(rows.length+1),questao:'',natureza:p[1],id_recurso:ids[0],alegacao:t,documentos:ids.join(', '),confirmado:'Não'});added++;
      });
    });
  });
  if(added)A.sug.push({sec:'Caso, Conteúdo e Questões',key:c.chave,label:c.rotulo,kind:'tabela',alvo:c.secao+'.'+c.chave,campo:c,value:rows,current:linhasGravadas(c.secao,c.chave),status:linhasGravadas(c.secao,c.chave).length?'conflito':'novo',manual:true,apply:false,doc:rec.doc||'',note:'Alegações extraídas por ID; delimite e confirme cada questão. Não são conclusões judiciais.'});
}
function calcular() {
  var T = window.CMTInteiroTeor;
  if (!T || !T.parseTxt) { A.sugMsg = 'Motor de leitura indisponível.'; return; }
  if (!A.itens || !lidoDoProcesso() || sigBloq() || (SG()&&SG().sigiloso())) { A.sug = null; return; }
  try {
    var P = T.parseTxt(md());
    T.preselect(P); try { P.kind = T.especie(P); T.preselectKind(P); } catch (e) {}
    A.P = P; A.sug = mapear(T.buildSuggestions(P, linhaAntiga(), null) || []); A.sugMsg = ''; if(!sigBloq()&&!(SG()&&SG().sigiloso()))derivAutos().filter(function(x){return /^triagem\./.test(x.alvo);}).forEach(function(x){var key=x.alvo.split('.').slice(1).join('.'),c=alvoDe(key);if(c&&!(A.sug||[]).some(function(y){return y.alvo===x.alvo;}))A.sug.push({sec:'Caso, Conteúdo e Questões',key:key,label:x.rot,kind:'field',alvo:x.alvo,campo:c,value:x.v,current:valorFicha(x.alvo),status:vazioFicha(x.alvo)?'novo':'conflito',apply:false,manual:true,doc:x.doc});});
    sugerirQuestoes(); try { sugerirAbertura(P,T); } catch (e) { console.warn('[HERO] abertura estruturada',e); }
    agendarAuto();
  } catch (e) { A.sug = []; A.sugMsg = 'Não foi possível ler as peças: ' + ((e && e.message) || e); }
}

/* ---------- preenchimento automático (0.38) ----------
   Lidas as peças, o que a leitura achou vai sozinho para os campos VAZIOS da ficha (e daí para o Roteiro): nunca troca
   o que já está gravado nem o que diverge (esses ficam em "A conferir"). Do que os alertas sugerem, só o tipo de julgamento
   (sem divergência) e a remessa necessária. Desfazer limpa o que foi posto e não o repõe mais neste processo.
   Desliga em Autos › "Preencher sozinho" (localStorage hero18810:autoPreencher = '0'). */
var AUTO_K = 'hero18810:autoPreencher';
var AUTO_AL = /^(triagem\.Tipo de Julgamento|origem\.Sentença - Reexame)$/;
function autoLigado() { if (window.MutaPerfil && MutaPerfil.simples()) return true; /* 0.81: na versão simples o preenchimento automático fica sempre ligado */ try { return localStorage.getItem(AUTO_K) !== '0'; } catch (e) { return true; } }
function autoLigar(on) { try { localStorage.setItem(AUTO_K, on ? '1' : '0'); } catch (e) {} if (on) { A.autoSig = {}; agendarAuto(); } redesenhar(); }
/* 0.77.58: Perfil › Ajustes › Preencher a ficha sozinho */
document.addEventListener('hero:ajuste', function (e) { var d = e.detail || {}; if (d.k === 'autoPreencher') autoLigar(!!d.v); });
function chave() { return A.cnj ? Muta.chaveProcesso(A.cnj) : ''; }
function cheio(v) { return Array.isArray(v) ? v.length > 0 : !!S(v); }
function valorFicha(alvo) { var g = GB(), i = alvo.indexOf('.'); return g.V ? g.V(alvo.slice(0, i), alvo.slice(i + 1)) : ''; }
function vazioFicha(alvo) { return !cheio(valorFicha(alvo)); }
function assinatura() { return chave() + '|' + Object.keys(A.docs).filter(function (k) { return /^(ok|sem)$/.test(A.docs[k].estado); }).sort().join(','); }
function agendarAuto() { if (A.tAuto || !autoLigado()) return; A.tAuto = setTimeout(autoPreencher, 0); }
function autoPreencher() {
  A.tAuto = 0;
  if (!autoLigado() || !A.itens || !lidoDoProcesso() || A.fila || sigBloq() || (SG()&&SG().sigiloso())) return;
  if (!A.sug) calcular(); if (!A.sug || !A.sug.length && A.sugMsg) return;
  var g = GB(); if (!g.marcar || !g.gravar || !g.V) return;
  var sig = assinatura(); if (A.autoSig[sig]) return; A.autoSig[sig] = 1;
  var ck = chave(), rec = A.recusa[ck] || {}, L = [];
  A.sug.forEach(function (it) {
    if (!it.manual && !/^triagem\.Preparo(?:$| - Conferência STN$)/.test(it.alvo||'') && it.alvo && it.status === 'novo' && !rec[it.alvo] && cheio(it.value) && vazioFicha(it.alvo) && !L.some(function (x) { return x.alvo === it.alvo; }))
      L.push({ alvo: it.alvo, rot: it.label || it.key, v: it.value, doc: it.doc || '' });
  });
  try { alertas().forEach(function (a) {
    if (a.campo === 'triagem.Tipo de Julgamento' && AUTO_AL.test(a.campo) && a.nivel !== 'al' && S(a.valor) && !rec[a.campo] && vazioFicha(a.campo) && !L.some(function (x) { return x.alvo === a.campo; }))
      L.push({ alvo: a.campo, rot: a.campo.slice(a.campo.indexOf('.') + 1), v: a.valor, doc: a.doc || '' });
  }); } catch (e) {}
  /* 0.50: questões do processo (uma por tese dos recursos) e síntese do processo (sentença e recursos), só se vazios */
  /* Sínteses e proposta jurídica não são gravadas automaticamente; exigem conferência. */
  /* 12/12/2026 (pedido do gestor): recurso, contrarrazões e procuração lidos nos autos criam a linha sozinhos — só linhas
     novas (ID que ainda não está na tabela); o que já está gravado nunca é alterado (a divergência fica em "A conferir") */
  A.sug.forEach(function (it) {
    if (it.kind !== 'tabela' || !/^(Recursos|Contrarrazões|Procurações)$/.test(it.key) || rec[it.alvo] || !Array.isArray(it.value) || L.some(function (x) { return x.alvo === it.alvo; })) return;
    var pk = it.key === 'Procurações' ? 'id' : 'ids', ids = function (r) { return S(r && r[pk]).match(/\b\d{6,}\b/g) || []; };
    var atual = Array.isArray(it.current) ? it.current : [], tem = {}; atual.forEach(function (r) { ids(r).forEach(function (z) { tem[z] = 1; }); });
    var novas = it.value.filter(function (r) { var z = ids(r); return z.length && !z.some(function (k) { return tem[k]; }); });
    if (novas.length) L.push({ alvo: it.alvo, rot: it.label || it.key, v: atual.concat(novas), antes: atual, doc: it.doc || '', linhas: novas.length });
  });
  if (!L.length) return;
  L.forEach(function (x) { g.marcar(x.alvo, x.v); });
  var ant = A.auto && A.auto.ck === ck ? A.auto.itens : [];
  A.auto = { ck: ck, itens: ant.concat(L.filter(function (x) { return !ant.some(function (p) { return p.alvo === x.alvo; }); })), em: Date.now() };
  g.gravar().then(function () { A.sug = null; redesenhar(); }, function () { redesenhar(); });
}
function monoAutos() {
  var g = GB(); if (!g.V || N(g.V('producao', 'Destino')) !== 'monocratica') return [];
  var L = lista().filter(function (d) { return !d.anexo && /^decis[aã]o\b/i.test(S(d.tipo)) && !/interlocut|despacho/i.test(S(d.tipo) + ' ' + S(d.desc)) && iso(d.data); });
  if (!L.length) return [];
  L.sort(function (a, b) { return iso(b.data).localeCompare(iso(a.data)) || String(b.hora || '').localeCompare(String(a.hora || '')); });
  var d = L[0], dd = iso(d.data), out = [{ alvo: 'producao.Decisão - ID', rot: 'ID da decisão', v: S(d.id), doc: S(d.id) }, { alvo: 'producao.Data da Assinatura', rot: 'Data da assinatura', v: dd, doc: S(d.id) }, { alvo: 'producao.Assinado', rot: 'Assinado', v: 'Sim', doc: S(d.id) }];
  var pub = movimentos().filter(function (m) { var x = iso(m.data); return x && x >= dd && /publicad[oa]|disponibilizad[oa] no di[aá]rio|publica[cç][aã]o no di[aá]rio/i.test(S(m.t)); })
    .sort(function (a, b) { return iso(a.data).localeCompare(iso(b.data)); })[0];
  if (pub) out.push({ alvo: 'producao.Mono - Data da publicação', rot: 'Data da publicação', v: iso(pub.data), doc: '' }, { alvo: 'producao.Publicado', rot: 'Publicado', v: 'Sim', doc: '' });
  return out;
}
function derivAutos() {
  var it = function (k) { return (A.sug || []).filter(function (x) { return x.key === k; })[0]; };
  var val = function (k, sec) { var x = it(k); return S(x && !Array.isArray(x.value) ? x.value : '') || S(GB().V ? GB().V(sec || 'origem', k) : ''); };
  var recT = it('Recursos'), rows = recT && Array.isArray(recT.value) ? recT.value : [], out = [];
  var teses = [];
  rows.forEach(function (r) { String(r.teses || '').split(/\n+/).map(function (t) { return S(t).replace(/^\(?\d+[).]\s*|^[-–•]\s*/, ''); }).filter(function (t) { return t.length > 8; })
    .forEach(function (t) { if (!teses.some(function (u) { return N(u) === N(t); })) teses.push(t.slice(0, 300)); }); });
  if (teses.length) out.push({ alvo: 'triagem.Alegações', rot: 'Questões do processo', v: teses.slice(0, 8).join('\n'), doc: recT.doc || '' });
  var dec = val('Sentença - Decisão'), res = val('Sentença - Resultado'), sid = val('Sentença - ID') || S((it('Sentença - Decisão') || {}).doc).split(/,\s*/)[0], cl = GB().F ? S(GB().F('Classe')) : '';
  if (dec || rows.length) {
    var d = N(dec), frase = /extin/.test(d) ? 'extinguiu o processo' + (/sem/.test(d) ? ' sem resolução do mérito' : '') : dec ? 'julgou ' + dec.toLowerCase() + ' o pedido' : '';
    var t = (cl ? cl.charAt(0).toUpperCase() + cl.slice(1).toLowerCase() : 'Recurso') + (frase ? ' contra sentença' + (sid ? ' (ID ' + sid + ')' : '') + ' que ' + frase + (res ? ' (' + res.replace(/[.\s]+$/, '') + ')' : '') : '') + '.';
    rows.forEach(function (r) { var ped = String(r.pedidos || '').split(/\n+/).map(S).filter(Boolean).slice(0, 2).join('; ');
      if (r.parte || ped) t += ' Recorre ' + (S(r.parte) || 'a parte') + (ped ? ', pedindo ' + ped.replace(/[.\s]+$/, '').replace(/^./, function (c) { return c.toLowerCase(); }) : '') + '.'; });
    if (t.length > 20) out.push({ alvo: 'triagem.Síntese Processual', rot: 'Síntese do processo', v: t.slice(0, 1200), doc: sid });
  }
  /* 0.61: decisão monocrática — ID, assinatura (juntada da decisão) e publicação (movimento posterior) pela cronologia dos autos */
  try { monoAutos().forEach(function (x) { out.push(x); }); } catch (e) {}
  return out;
}
function autoItens() { return A.auto && A.auto.ck === chave() && lidoDoProcesso() ? A.auto.itens : []; }
/* desfaz só o que ainda está como a leitura pôs (o que a pessoa já mudou fica) */
function desfazerAuto() {
  var g = GB(), I = autoItens(); if (!I.length || !g.marcar) return;
  var ck = chave(); A.recusa[ck] = A.recusa[ck] || {};
  I.forEach(function (x) { A.recusa[ck][x.alvo] = 1; if (JSON.stringify(valorFicha(x.alvo)) === JSON.stringify(x.v)) g.marcar(x.alvo, x.antes ? x.antes : Array.isArray(x.v) ? [] : ''); }); /* linhas criadas numa tabela que já tinha linhas: volta às de antes */
  A.auto = null;
  g.gravar().then(function () { A.sug = null; redesenhar(); }, function () { redesenhar(); });
}
function preenchido(alvo) { return autoItens().some(function (x) { return x.alvo === alvo && JSON.stringify(valorFicha(alvo)) === JSON.stringify(x.v); }); }
/* o aviso do que foi posto: no topo da aba Autos e na barra do Roteiro */
function htmlAuto(curto) {
  var I = autoItens().filter(function (x) { return preenchido(x.alvo); });
  if (!I.length) return '';
  var val = function (v) { return Array.isArray(v) ? v.length + (v.length === 1 ? ' linha' : ' linhas') : dataBr(S(v)).slice(0, 80); };
  var tit = I.length + (I.length === 1 ? ' campo preenchido' : ' campos preenchidos') + ' pela leitura dos autos';
  if (curto) return '<div class="au-auto-av" role="status"><span><b>' + tit + '</b> · confira no Roteiro (marcados “autos”)</span><button type="button" class="lnk" data-au="desfazer" title="Limpa o que a leitura pôs e não o repõe neste processo">Desfazer</button></div>';
  /* em A conferir: recolhido; abre para ver o que foi posto */
  return '<details class="au-auto-av au-auto-d"' + (A.autoAb ? ' open' : '') + '><summary><b>' + tit + '</b><small>conferir</small></summary>' +
    '<ul>' + I.map(function (x) { return '<li><b>' + esc(x.rot) + '</b> ' + esc(val(x.v)) + (x.doc ? ' <small class="mono">ID ' + esc(String(x.doc).split(/,\s*/)[0]) + '</small>' : '') + '</li>'; }).join('') + '</ul>' +
    '<div class="bar"><button type="button" class="btn line sm" data-au="desfazer" title="Limpa o que a leitura pôs e não o repõe neste processo">Desfazer o preenchimento</button></div></details>';
}

/* ---------- alertas da triagem (conferências que a ficha não guarda num campo só) ---------- */
function alertas() {
  var out = [], L = lista(), fo = (GB().fo && GB().fo()) || {}, tarefa = window.MutaPje && window.MutaPje.tarefa ? window.MutaPje.tarefa() : '';
  var cl = N(fo.classe_judicial || fo.Classe || ''), etq = N(fo['Etiquetas Originais'] || fo._etq || fo.Etiquetas || '');
  var texto = function (d) { return d && A.docs[d.id] && A.docs[d.id].texto || ''; };
  var ult = function (k) { return L.filter(function (d) { return (Array.isArray(k) ? k.indexOf(d.k) >= 0 : d.k === k) && !d.anexo; })[0]; };
  function add(nivel, t, doc, campo, valor) { out.push({ nivel: nivel, t: t, doc: doc || '', campo: campo || '', valor: valor || '' }); }
  /* tipo de julgamento: embargos pela tarefa; os demais pelas etiquetas e confirmados pelo último recurso da cronologia */
  var tj = '', porQue = '';
  if (/embargos de declara/i.test(tarefa)) { tj = 'Embargos de Declaração'; porQue = 'tarefa “' + tarefa + '”'; }
  else if (/\b(agint|agravo interno)\b/.test(etq)) { tj = 'Agravo Interno'; porQue = 'etiqueta do PJe'; }
  else if (/\b(ed|embargos de declaracao)\b/.test(etq)) { tj = 'Embargos de Declaração'; porQue = 'etiqueta do PJe'; }
  else if (/retrata/.test(etq)) { tj = 'Juízo de Retratação'; porQue = 'etiqueta do PJe'; }
  else if (/agravo de instrumento/.test(cl)) { tj = 'Agravo de Instrumento'; porQue = 'classe'; }
  else if (/remessa necessaria/.test(cl) && !/apela/.test(cl)) { tj = 'Remessa Necessária'; porQue = 'classe'; }
  else if (/apela/.test(cl)) { tj = 'Apelação'; porQue = 'classe'; }
  var rec = ult(['ed', 'agint', 'apelacao', 'adesivo', 'agravo', 'recurso']);
  var recTj = rec ? ({ ed: 'Embargos de Declaração', agint: 'Agravo Interno', apelacao: 'Apelação', adesivo: 'Apelação', agravo: /interno/i.test(rec.tipo) ? 'Agravo Interno' : '' })[rec.k] || '' : '';
  var acordao = ult('acordao');
  if (rec && recTj === 'Embargos de Declaração' && !(acordao && Number(acordao.id) < Number(rec.id))) recTj = ''; /* embargos da origem não mudam o julgamento */
  var tjGrav = S(gravado('triagem', 'Tipo de Julgamento'));
  if (tj || recTj) {
    var v = recTj || tj, div = tj && recTj && tj !== recTj;
    add(div ? 'al' : 'in', 'Tipo de julgamento: ' + v + (porQue ? ' (' + porQue + (recTj ? '; último recurso: ' + rec.tipo + ' ID ' + rec.id : '') + ')' : '') + (div ? '. Divergência: a ' + porQue + ' indica ' + tj + '.' : '.'), rec ? rec.id : '', tjGrav !== v ? 'triagem.Tipo de Julgamento' : '', v);
  }
  /* órgão prolator (embargos e agravo interno): a decisão embargada ou agravada deve ser desta Turma */
  if (/embargos|agravo interno/i.test(tj + recTj)) {
    var imp = recTj === 'Agravo Interno' ? ult('decisao') : acordao;
    var t = texto(imp);
    if (imp && t) {
      var turma = /turma regional de mato grosso do sul|turma regional do mato grosso do sul|trgms/i.test(t) ? 'Turma Regional de MS' : (/(\d+)ª\s*turma/i.exec(t) || [])[0] || '';
      add(turma && !/regional/i.test(turma) ? 'al' : 'in', 'Órgão prolator da decisão impugnada: ' + (turma || 'não identificado no texto') + (turma && !/regional/i.test(turma) ? ' — conferir se o julgamento cabe a outro órgão (devolver ao órgão prolator).' : '.'), imp.id);
    } else if (imp) add('in', 'Órgão prolator: leia o texto da decisão impugnada (ID ' + imp.id + ') para conferir.', imp.id);
  }
  /* MPF no 2º grau: mandado de segurança, parte idosa, incapaz ou interesse público exigem vista nesta instância */
  var idoso = /idos/i.test(fo.prioridade || '') || /idos/.test(etq);
  var ms = /mandado de seguran/.test(cl);
  var parecer = ult('parecer'), mpfGrav = S(gravado('triagem', 'MPF'));
  if (idoso) add('al', 'Parte idosa (prioridade legal' + (fo.prioridade ? ': ' + S(fo.prioridade) : '') + '): conferir a prioridade na pauta e se cabe a intervenção do MPF.', '');
  if (ms || idoso) {
    var ultRec = rec && Number(rec.id), vista = parecer && (!ultRec || Number(parecer.id) > ultRec);
    add(vista ? 'ok' : 'al', (ms ? 'Mandado de segurança' : 'Parte idosa') + ': ' + (vista ? 'há manifestação do MPF depois do recurso (ID ' + parecer.id + ', ' + parecer.data + ').' : 'sem manifestação do MPF no 2º grau depois do recurso — conferir vista ou intimação antes de pautar.'), vista ? parecer.id : '', !vista && !mpfGrav ? 'triagem.MPF' : '', !vista && !mpfGrav ? 'Aguardando parecer' : '');
  }
  /* contrarrazões: juntadas? com preliminar? */
  var cr = L.filter(function (d) { return d.k === 'contrarrazoes' && !d.anexo; });
  if (rec && /apela|agravo de instrumento/i.test(recTj + tj)) {
    if (!cr.length) add('in', 'Sem contrarrazões na cronologia depois do recurso (confira a intimação para resposta).', rec.id);
    else cr.forEach(function (d) { var t2 = texto(d); add('in', 'Contrarrazões ID ' + d.id + ' (' + d.data + ')' + (t2 ? (/prelimin/i.test(t2) ? ': trazem preliminar — conferir.' : ': sem preliminar aparente.') : ': leia o texto para ver se há preliminar.'), d.id); });
  }
  /* remessa necessária: o que a sentença diz */
  var sen = ult('sentenca'), ts = texto(sen);
  if (sen && ts) {
    var rn = /n[ãa]o\s+(est[áa]\s+)?sujeit[ao]\s+(ao|à)\s+(reexame|remessa)|dispensad[ao]\s+(o|a)\s+(reexame|remessa)|art(igo|\.)\s*496,?\s*§\s*3/i.test(ts) ? 'Dispensada' : /sujeit[ao]\s+(ao|à)\s+(reexame|remessa)|reexame necess[áa]rio|remessa necess[áa]ria/i.test(ts) ? 'Sim' : '';
    if (rn) add('in', 'Remessa necessária: a sentença indica “' + rn + '”.', sen.id, S(gravado('origem', 'Sentença - Reexame')) ? '' : 'origem.Sentença - Reexame', rn);
  }
  /* Pix: o comprovante do banco não é a GRU paga ao Tesouro */
  L.filter(function (d) { return d.k === 'custas'; }).forEach(function (d) {
    var t3 = texto(d); if (!t3) return;
    if (/\bpix\b/i.test(t3) && !/tesouro nacional|stn|guia de recolhimento da uni[ãa]o|\bgru\b/i.test(t3)) add('al', 'Preparo ID ' + d.id + ': comprovante de Pix sem referência à GRU ou ao Tesouro — conferir se o recolhimento foi para a conta certa.', d.id);
  });
  /* intimação da decisão recorrida (para a tempestividade): primeira ciência, intimação ou publicação depois dela na cronologia */
  var impT = /embargos/i.test(recTj || tj) ? acordao : /agravo interno/i.test(recTj || tj) ? ult('decisao') : sen;
  if (impT && rec) {
    var dn = function (d) { var m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(d || ''); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
    var d0 = dn(impT.data), dr = dn(rec.data), RX = /intima[çc][ãa]o|ci[êe]ncia|publica[çc][ãa]o|publicad|disponibiliza|expedi[çc][ãa]o de (intima|comunica)/i;
    var cand = [];
    movimentos().forEach(function (m) { var d = dn(m.data); if (d && d >= d0 && (!dr || d <= dr) && RX.test(m.t)) cand.push({ d: d, t: m.t, data: m.data, id: '' }); });
    L.forEach(function (d) { var x = dn(d.data); if (x && x >= d0 && (!dr || x <= dr) && Number(d.id) > Number(impT.id) && RX.test(d.tipo + ' ' + (d.desc || ''))) cand.push({ d: x, t: d.tipo, data: d.data, id: d.id }); });
    cand.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    var c0 = cand[0], pubGrav = S(gravado('triagem', 'Tempest - Publicação'));
    if (c0) add('in', 'Intimação da decisão recorrida (ID ' + impT.id + '): primeira ciência ou publicação na cronologia em ' + c0.data + ' (“' + c0.t + '”' + (c0.id ? ', ID ' + c0.id : '') + '). Conferir a data efetiva e o início do prazo.', c0.id || impT.id, pubGrav ? '' : 'triagem.Tempest - Publicação', pubGrav ? '' : c0.d);
    else add('in', 'Intimação da decisão recorrida (ID ' + impT.id + '): nenhuma ciência ou publicação na cronologia lida até o recurso — leia a cronologia toda ou confira no PJe.', impT.id);
  }
  /* leitura da sentença: o que não saiu do texto fica avisado, para conferir e preencher à mão */
  try {
    var PP = A.P, ds = PP ? PP.docs.filter(function (d) { return d.target === 'sentenca'; }) : [], dm = ds.filter(function (d) { return !d.edDe; }).pop() || ds[ds.length - 1];
    if (dm) {
      var ed = ds.filter(function (d) { return d.edDe; })[0];
      if (ed) add('in', 'Embargos de declaração na origem: a decisão ID ' + ed.id + ' integra a sentença ID ' + dm.id + '; resultado e honorários são lidos da sentença.', ed.id);
      var est = A.docs[dm.id], lida = est && est.estado === 'ok', sg = A.sug || [];
      var CH = [['Sentença - Resultado', 'o resultado'], ['Sentença - Decisão', 'a decisão (procedente, improcedente…)'], ['Sentença - Honorários', 'os honorários'], ['Sentença - Custas', 'as custas']];
      var falta = CH.filter(function (c) { return !sg.some(function (x) { return x.key === c[0] && S(x.value); }) && !S(gravado('origem', c[0])); }).map(function (c) { return c[1]; });
      if (!est || est.estado === 'erro') add('al', 'Sentença ID ' + dm.id + ': o texto ainda não foi lido. Em Peças › Sentença, use "Extrair da peça" para trazer resultado, honorários e custas.', dm.id);
      else if (est.estado === 'sem') add('al', 'Sentença ID ' + dm.id + ': documento sem texto (digitalizado). Use "Ler com OCR e preencher"; se não der, preencha resultado e honorários à mão.', dm.id);
      else if (lida && falta.length) add('al', 'Sentença ID ' + dm.id + ': a leitura não identificou ' + falta.join(', ').replace(/, ([^,]*)$/, ' e $1') + '. Confira no documento e preencha à mão' + (est.ocr ? ' (texto por OCR: confira nomes, números e datas)' : '') + '.', dm.id);
    } else if (PP && PP.docs.some(function (d) { return d.target === 'recurso'; })) add('al', 'Decisão recorrida não localizada na cronologia lida (pode estar num volume digitalizado). Leia a cronologia toda ou informe o ID da sentença.', '');
  } catch (e) {}
  /* gratuidade: decisão que a deferiu e alcance ao recurso */
  var aj = L.filter(function (d) { var t4 = texto(d); return t4 && /(defiro|deferid[ao]s?|concedo|concedid[ao]s?)\s+(os benef[íi]cios d[ao]\s+)?(a\s+)?(gratuidade|justi[çc]a gratuita|assist[êe]ncia judici[áa]ria)/i.test(t4); })[0];
  if (aj) add('in', 'Gratuidade deferida no ID ' + aj.id + ' (' + aj.data + '): alcança o recurso, salvo revogação — o preparo fica dispensado para quem a obteve.', aj.id);
  return out;
}

/* ---------- desenho ---------- */
function hora() { return A.em ? new Date(A.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''; }
function botaoLer() {
  var tela = window.MutaPje && window.MutaPje.tela ? window.MutaPje.tela() : '', lendo = A.lendo || A.fila;
  return '<button type="button" class="btn ' + (A.itens ? 'line' : 'solid') + ' sm" data-au="ler"' + (lendo ? ' disabled' : '') + ' title="Lê a cronologia toda e o texto de todos os documentos">' +
    (A.lendo ? 'Lendo a cronologia…' : A.integra ? 'Lendo ' + A.integra.feitos + '/' + A.integra.total + '…' : A.itens ? 'Reler' : 'Ler os autos') + '</button>' +
    '';
}
/* Situação atual: última decisão, última peça, última informação e última movimentação (com ID e data) */
function htmlSituacao(registro) {
  var L = lista().filter(function (d) { return !d.anexo; }), M = movimentos();
  var linha = function (rot, d) { return d ? '<div class="sa-l"><span>' + esc(rot) + '</span><b>' + esc(d.tipo) + (d.desc && N(d.desc) !== N(d.tipo) ? ' <small>(' + esc(d.desc) + ')</small>' : '') + '</b><button type="button" class="mono lnk" data-copia="' + esc(d.id) + '" title="Copiar o ID">ID ' + esc(d.id) + '</button><em>' + esc(d.data) + (d.hora ? ' ' + esc(d.hora) : '') + '</em></div>' : ''; };
  var h = '';
  if (A.itens && lidoDoProcesso()) {
    var dec = L.filter(function (d) { return d.g === 'Decisões'; })[0], pec = L.filter(function (d) { return /Recursos|Petições|MPF/.test(d.g); })[0], inf = L.filter(function (d) { return d.g === 'Andamento'; })[0], mv = M[0];
    h = linha('Última decisão', dec) + linha('Última peça', pec) + linha('Última informação', inf) +
      (mv ? '<div class="sa-l"><span>Última movimentação</span><b>' + esc(mv.t) + '</b><em>' + esc(mv.data) + (mv.hora ? ' ' + esc(mv.hora) : '') + '</em></div>' : '');
  }
  var reg = S(registro);
  if (!h && reg) h = '<dl class="tr-dl">' + reg.split(/\n+/).map(function (l) { var i = l.indexOf(': '); return i > 0 && i < 40 ? '<dt>' + esc(l.slice(0, i)) + '</dt><dd>' + esc(l.slice(i + 2)) + '</dd>' : '<dd class="w">' + esc(l) + '</dd>'; }).join('') + '</dl>';
  return '<section class="card pc-sec" id="g-sa"><div class="pc-sh"><h3>Situação atual</h3><small class="muted">' + (A.itens && lidoDoProcesso() ? 'autos lidos às ' + hora() : reg ? 'conferida na triagem' : '') + '</small></div>' +
    (h || '<p class="muted">Abra os autos digitais no PJe.</p>') + '</section>';
}
function estadoDoc(id) {
  var d = A.docs[id], gv = (fichaGravada(id)?'<span class="au-st ok au-ficha-status">Na ficha</span>':'')+(A.gravados[id]?'<span class="au-st ok" title="Inteiro teor gravado no acervo (acervo/autos)">Teor gravado</span>':'');
  if (!d) return gv;
  return estadoDoc0(d) + gv;
}
function estadoDoc0(d) {
  if (d.estado === 'sig') return '<span class="au-st al" title="Documento ou processo sigiloso: não é lido nem gravado sem liberação">sigiloso</span>';
  if (d.estado === 'lendo') return '<span class="au-st">' + esc(d.prog || 'lendo…') + '</span>';
  if (d.estado === 'erro') return '<span class="au-st err" title="' + esc(d.erro) + '">erro</span>';
  if (d.estado === 'sem') return '<span class="au-st al" title="Nem a camada de texto nem o OCR trouxeram texto">sem texto</span>';
  return '<span class="au-st ok"' + (d.ocr ? ' title="' + d.ocr + ' página(s) lida(s) por OCR: confira nomes, números e datas"' : '') + '>' + (d.fmt === 'pdf' ? d.pags + ' pág.' + (d.ocr ? ' · OCR' : '') : 'texto') + '</span>';
}
/* lista de documentos, com especificação (gravada em "Outras peças") e os botões de cada um */
/* 0.38 · Gravar na ficha: cada documento tem a sua caixa (as peças principais começam marcadas); um só botão grava os
   marcados — o registro em "Outras peças e ocorrências" (tipo, ID, data e detalhamento; o que já está noutro campo da
   ficha não se repete) e o inteiro teor em acervo/autos/<CNJ>.json.gz (o mesmo arquivo do Caput e da Ex Officio). */
function marcado(d) { return !(A.gravados[d.id]&&fichaGravada(d.id)) && !docBloq(d) && (d.id in A.sel ? !!A.sel[d.id] : !!(PRINC[d.k] && d.k !== 'intimacao' && !d.anexo && !fichaGravada(d.id))); }
function marcados() { return lista().filter(marcado); }
function naFicha(id) { return linhasGravadas('origem', 'Outras peças').some(function (x) { return S(x.ids).split(/[,;\s]+/).indexOf(String(id)) >= 0; }); }
function idsNaFicha(persistido) {
  var g = GB(), F = g.modelo ? g.modelo() : null, out = {};
  ((F && F.abas) || []).forEach(function (a) { (a.grupos || []).forEach(function (gr) { (gr.campos || []).forEach(function (c) {
    if (!c.secao || !/(^|\s|-\s)ID(\s|$)|^ID\b|IDs?\b/.test(c.chave)) return;
    var v = persistido ? gravado(c.secao,c.chave) : g.V ? g.V(c.secao, c.chave) : ''; (Array.isArray(v) ? JSON.stringify(v) : S(v)).split(/[^\d]+/).forEach(function (x) { if (/^\d{6,}$/.test(x)) out[x] = 1; });
  }); }); });
  linhasGravadas('origem', 'Recursos').concat(linhasGravadas('origem', 'Contrarrazões'), linhasGravadas('origem', 'Procurações')).forEach(function (l) { JSON.stringify(l).split(/[^\d]+/).forEach(function (x) { if (/^\d{6,}$/.test(x)) out[x] = 1; }); });
  return out;
}
function fichaGravada(id){return !!(id&&!sigBloq()&&(naFicha(id)||idsNaFicha(true)[id]||linhasGravadas('triagem','Registro - Peças').some(function(r){return S(r.id)===S(id);})));}
function abrirTexto(id, on) {
  if (!!A.abertos[id] === !!on) return;
  A.abertos[id] = !!on;
  var d = A.docs[id];
  if (on && !(d && /^(ok|sem|lendo)$/.test(d.estado))) extrair(id); else redesenhar();
}
function selecionar(id, on) { A.sel[id] = !!on; redesenhar(); }
function selecionarTodos(modo) { lista().forEach(function (d) { A.sel[d.id] = !(A.gravados[d.id]&&fichaGravada(d.id))&&!docBloq(d)&&(modo === 'todos' ? true : modo === 'nenhum' ? false : !!(PRINC[d.k] && d.k !== 'intimacao' && !d.anexo)); }); redesenhar(); }
function secaoDoc(d) { var t = A.docs[d.id] || {}; return '===== ID ' + d.id + ' | ' + d.tipo + ' | ' + (d.desc || d.tipo) + ' | juntado em ' + d.data + (t.fmt === 'pdf' ? ' | pdf ' + (t.pags || 0) + ' pág.' : t.fmt ? ' | ' + t.fmt : '') + (t.ocr ? ' | OCR ' + t.ocr + ' pág.' : '') + ' =====\n' + S(t.texto) + '\n'; }
function gravarMarcados() {
  var g = GB(), L = marcados().filter(function (d) { return !docBloq(d); }), cnj = A.cnj || cnjAtual();
  if (sigBloq()) { A.gravMsg = 'Não gravou: processo sigiloso sem liberação.'; redesenhar(); return Promise.resolve(); }
  if (!L.length || !g.api || A.grav) return Promise.resolve();
  A.grav = { fase: 'lendo', feitos: 0, total: L.length }; A.gravMsg = ''; redesenhar();
  var falta = L.filter(function (d) { return !(A.docs[d.id] && /^(ok|sem)$/.test(A.docs[d.id].estado)); }), i = 0;
  function trab() { if (i >= falta.length) return Promise.resolve(); var d = falta[i++]; return extrair(d.id).then(null, function () {}).then(function () { A.grav.feitos++; redesenhar(); }).then(trab); }
  return Promise.all([trab(), trab(), trab()]).then(function () {
    A.grav.fase = 'gravando'; redesenhar();
    /* 1) ficha: uma linha em Outras peças para o que não está em outro campo */
    var usados = idsNaFicha(), OP = linhasGravadas('origem', 'Outras peças').map(function (x) { return Object.assign({}, x); }), novas = 0;
    L.forEach(function (d) {
      if (usados[d.id] || OP.some(function (x) { return S(x.ids).split(/[,;\s]+/).indexOf(d.id) >= 0; })) return;
      OP.push({ tipo: d.tipo + (d.desc && N(d.desc) !== N(d.tipo) ? ' (' + d.desc + ')' : ''), ids: d.id, data: iso(d.data), texto: S(A.esp[d.id] || '') }); novas++;
    });
    var pFicha = novas && g.marcar ? (g.marcar('origem.Outras peças', OP), g.gravar()) : Promise.resolve();
    /* 2) inteiro teor, em partes de até ~2,5 milhões de caracteres */
    var lis = lista().map(function (d) { return [d.id, d.tipo, d.desc || d.tipo, '', d.data, d.hora || '', d.anexo ? 'anexo' : '']; });
    var mov = '===== MOVIMENTAÇÕES (linha do tempo do PJe, mais recente primeiro) =====\n' + movimentos().map(function (m) { return m.data + (m.hora ? ' ' + m.hora : '') + ' · ' + m.t; }).join('\n') + '\n';
    var lotes = [[]], tam = 0;
    L.forEach(function (d) { var sec = secaoDoc(d); if (tam + sec.length > 2.5e6 && lotes[lotes.length - 1].length) { lotes.push([]); tam = 0; } lotes[lotes.length - 1].push({ d: d, sec: sec.slice(0, 2.5e6) }); tam += sec.length; });
    var p = Promise.resolve(), feitos = 0;
    lotes.forEach(function (lt, k) { p = p.then(function () {
      var docs = lt.map(function (x) { var t = A.docs[x.d.id] || {}; return { id: x.d.id, tipo: x.d.tipo, descricao: x.d.desc, juntado_por: '', juntado_em: x.d.data, formato: t.fmt || '', paginas: t.pags || 0, caracteres: S(t.texto).length, anexo: !!x.d.anexo, detalhamento: S(A.esp[x.d.id] || ''), paginas_ocr: t.ocr || 0 }; });
      return g.api('/api/pauta?ficha=1', { method: 'POST', body: JSON.stringify({ cnj: cnj, sigilo: SG() ? SG().token() : '', autos: { lista: k ? [] : lis, mov: k ? '' : mov, docs: docs, secoes: lt.map(function (x) { return { id: x.d.id, sec: x.sec }; }) } }) })
        .then(function () { lt.forEach(function (x) { if (lidoDoProcesso() && Muta.chaveProcesso(A.cnj)===Muta.chaveProcesso(cnj)) { A.gravados[x.d.id] = 1; delete A.sel[x.d.id]; } }); feitos += lt.length; });
    }); });
    var erF = '', erT = '', msg = function (e) { return (e && e.message) || String(e); };
    return Promise.all([pFicha.then(function(j){if(j&&j.recusados&&j.recusados.length)erF='campos recusados: '+j.recusados.join(', ');}, function (e) { erF = msg(e); }), p.then(null, function (e) { erT = msg(e); })]).then(function () {
      var sem = L.filter(function (d) { return A.docs[d.id] && A.docs[d.id].estado === 'sem'; }).length;
      var ok = (feitos ? 'Inteiro teor gravado: ' + feitos + ' documento(s)' + (sem ? ' (' + sem + ' sem texto legível)' : '') : '') + (novas && !erF ? (feitos ? '; ' : '') + novas + ' novo(s) em Outras peças' : '');
      var er = [erT ? 'inteiro teor não gravou (' + erT + ')' : '', erF ? 'ficha não gravou (' + erF + ')' : ''].filter(Boolean).join('; ');
      A.gravMsg = er ? (ok ? ok + '. ' : '') + 'Não gravou: ' + er + '.' : ok + '.';
    });
  }).then(null, function (e) { A.gravMsg = 'Não gravou: ' + ((e && e.message) || e); A.gravErro = true; }).then(function () { A.grav = null; redesenhar(); setTimeout(function () { A.gravErro = false; }, 0); });
}

/* 0.38 · Peças e documentos (uma só lista): em "Principais", as peças da ficha (sentença ou decisão agravada, origem,
   recursos e contrarrazões, outras peças), cada uma com os seus documentos da cronologia; em "Todos", a cronologia inteira. */
var GRUPO_DOCS = { 'Sentença': { sentenca: 1 }, 'Decisão impugnada': { decisao: 1, acordao: 1 }, 'Parecer do MPF': { parecer: 1 }, 'Procuração': { procuracao: 1 }, 'Recursos e contrarrazões': { apelacao: 1, adesivo: 1, agravo: 1, agint: 1, ed: 1, recurso: 1, contrarrazoes: 1 },
  'Outras peças e ocorrências': { acordao: 1, decisao: 1, parecer: 1, procuracao: 1, custas: 1, inicial: 1 } };
function principais() { return lista().filter(function (d) { return PRINC[d.k] && d.k !== 'intimacao' && !d.anexo; }); }
function espDe(id) { if (id in A.esp) return A.esp[id]; var r = linhasGravadas('origem', 'Outras peças').filter(function (x) { return S(x.ids) === id; })[0]; return r ? S(r.texto) : ''; }
function extrasDoc(d){return '<div class="au-inf">' + [d.rot, d.anexo ? 'anexo' : '', d.origem].filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + (d.movs && d.movs.length && !d.anexo ? '<small>' + esc(d.movs.join(' · ')) + '</small>' : '') + '</div>' +
        (GB().classificacaoDoc && !docBloq(d) ? GB().classificacaoDoc(d) : '') + notasHistoricasDoc(d) +
        /* 0.39: o detalhamento numa linha só; o inteiro teor num campo que se expande (lê o texto ao abrir) */
        '<input type="text" class="au-esp au-esp-l" data-esp="' + esc(d.id) + '" placeholder="Detalhamento (vai para Outras peças da ficha)" title="Vai para Outras peças e ocorrências da ficha" value="' + esc(espDe(d.id)) + '">';}
function cabecalhoDoc(d,historico){
 var id=S(d.id),det=d.desc&&N(d.desc)!==N(d.tipo)?d.desc:'',salvo=!docBloq(d)&&fichaGravada(id);
 return '<div class="au-h">'+(salvo?'<input type="checkbox" class="au-g au-ficha-gravada" checked disabled title="Documento registrado na ficha" aria-label="Documento '+esc(id)+' gravado na ficha">':historico?'<span class="au-g hero-doc-placeholder" aria-hidden="true"></span>':'<input type="checkbox" class="au-g" data-au-g="'+esc(id)+'"'+(marcado(d)?' checked':'')+' title="Selecionar para gravar na ficha com o inteiro teor" aria-label="Selecionar '+esc(d.tipo)+' ID '+esc(id)+' para gravar na ficha">')+
 '<span class="au-d">'+esc(d.data||'Sem data')+(d.hora?'<small>'+esc(d.hora)+'</small>':'')+'</span>'+
 '<div class="au-n"><b>'+esc(d.tipo||'Documento')+'</b>'+(det?'<small>'+esc(det)+'</small>':'')+'</div>'+
 (id?'<button type="button" class="mono lnk" data-copia="'+esc(id)+'" title="Copiar o ID">'+esc(id)+'</button>':'<span class="mono hero-doc-noid">Sem ID</span>')+'</div>';
}
function linhaDoc(d) {
      var ab = A.abertos[d.id], dd = A.docs[d.id], hero=document.body.classList.contains('hero-redesign-v53');
      if (GB().classificacaoVisivel && !GB().classificacaoVisivel(d)) return '';
      return '<div class="au-doc hero-doc-card' + (d.anexo ? ' anx' : '') + (PRINC[d.k] ? ' pr' : '') + (marcado(d) ? ' sel' : '') + '" data-doc-kind="' + esc(d.k||'outro') + '">' + cabecalhoDoc(d,false) +
        (hero?'':extrasDoc(d)) +
        '<details class="au-it" data-au-it="' + esc(d.id) + '"' + (ab ? ' open' : '') + '><summary><span>Inteiro teor</span>' + estadoDoc(d.id) +
        '<span class="au-it-a">'+(fichaGravada(d.id)&&!A.gravados[d.id]&&!docBloq(d)?'<label class="au-regravar" title="Selecionar para gravar o inteiro teor no acervo"><input type="checkbox" data-au-g="'+esc(d.id)+'"'+(marcado(d)?' checked':'')+'> Teor</label>':'')+'<button type="button" class="btn line sm" data-au="ocr:' + esc(d.id) + '"' + (dd && dd.estado === 'lendo' ? ' disabled' : '') + ' title="Lê o documento por OCR, página por página (PDF digitalizado ou com texto ruim). Roda no computador; nada sai dele">OCR</button>' +
        '<button type="button" class="btn line sm" data-au="js:' + esc(d.id) + '" title="Baixa esta peça em JSON (lê o texto antes, se preciso)">JSON</button>' +
        '<button type="button" class="btn line sm au-pdf" data-au="pdf:' + esc(d.id) + '" title="Abre o PDF no PJe, numa aba nova" aria-label="Abrir o PDF no PJe">↗</button></span></summary>' +
        (hero&&ab?'<div class="hero-doc-extra">'+extrasDoc(d)+'</div>':'')+
        (!ab ? '' : !dd || dd.estado === 'lendo' ? '<p class="muted au-tx">' + (dd && dd.prog ? esc(dd.prog) : 'Lendo o documento…') + '</p>' :
          dd.estado === 'erro' ? '<p class="status err au-tx">Não leu: ' + esc(dd.erro || '') + ' <button type="button" class="lnk" data-au="ext:' + esc(d.id) + '">tentar de novo</button></p>' :
          dd.estado === 'sem' ? '<p class="status err au-tx">Sem texto legível, nem pelo OCR' + (dd.pags > OCR_MAX ? ' (na leitura automática o OCR lê até ' + OCR_MAX + ' páginas sem texto; no botão OCR, até ' + OCR_TODO + ')' : '') + ': abra o PDF (↗).</p>' :
          '<div class="au-tx"><div class="bar"><button type="button" class="lnk" data-au="cp:' + esc(d.id) + '">Copiar o texto</button><small class="muted">' + (dd.fmt === 'pdf' ? dd.pags + ' página(s)' + (dd.lidas < dd.pags ? ', lidas ' + dd.lidas : '') : 'HTML') + '</small></div>' + (dd.html ? '<div class="tx-j">' + dd.html.slice(0, 1500).map(function (h) { return '<p>' + limpaH(h) + '</p>'; }).join('') + '</div>' : '<div class="tx-j">' + esc(dd.texto.slice(0, 60000)).split(/\n+/).map(function (l) { return '<p>' + l + '</p>'; }).join('') + '</div>') + '</div>') +
        '</details></div>';
    }
/* os documentos de uma peça da ficha (chamado pelo gabinete.js dentro de cada grupo) */
function docsDoGrupo(grupo) {
  if (!A.itens || !lidoDoProcesso() || A.filtro === 'todos' || A.docAba==='ficha') return '';
  var K = GRUPO_DOCS[grupo]; if (!K) return '';
  var L = principais().filter(function (d) { return K[d.k] && !A.mostrados[d.id]; });
  L.forEach(function (d) { A.mostrados[d.id] = 1; });
  return L.length ? '<div class="au-docs au-dg">' + L.map(linhaDoc).join('') + '</div>' : '';
}
/* A cronologia de apresentação agrega o histórico sem simular leitura do PJe. */
function historicosIntegrados(L){
 var gb=GB(),sig=window.MutaSigilo;if(!gb.gravado||sig&&(sig.bloqueado()||sig.sigiloso()))return [];
 var R=gb.gravado('triagem','Registro - Peças');if(!Array.isArray(R))return [];
 var ids=new Set(L.map(function(d){return S(d.id);}).filter(Boolean)),out=[],por={};
 R.forEach(function(r,n){if(!r||typeof r!=='object')return;var id=S(r.id);if(id&&ids.has(id))return;
 var key=id?'id:'+id:'sem-id:'+n,c=categoria(S(r.peca)),d=por[key];
 if(!d){d={id:id,tipo:S(r.peca)||'Documento',data:brD(r.data),hora:'',k:c.k,rot:c.rot,g:c.g,historico:true,registros:[]};por[key]=d;out.push(d);}d.registros.push(r);
 });
 return out;
}
function cronologiaIntegrada(L,H){return L.concat(H).map(function(d,i){return {d:d,i:i};}).sort(function(a,b){var da=iso(a.d.data)||'',db=iso(b.d.data)||'';return db.localeCompare(da)||S(b.d.hora).localeCompare(S(a.d.hora))||a.i-b.i;}).map(function(x){return x.d;});}
function linhaHistorica(d){
 if(!d.historico)return linhaDoc(d);
 var texto=d.registros.map(function(r){return ['pje','nota','trecho'].map(function(k){return S(r[k])?'<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>'+esc({pje:'Referência PJe',nota:'Nota histórica',trecho:'Trecho histórico'}[k])+':</b> '+esc(r[k])+'</p>':'';}).join('');}).join('<hr>');
 return '<div class="au-doc au-historico hero-doc-card" data-doc-kind="'+esc(d.k||'outro')+'">'+cabecalhoDoc(d,true)+
 '<details class="au-it hero-doc-history"><summary><span>Inteiro teor</span><span class="au-st" title="Registro da ficha; documento ainda não localizado na cronologia">Histórico · a localizar</span></summary><div class="au-tx">'+(texto||'<p class="muted">Sem trecho histórico registrado.</p>')+'<small class="muted">Inteiro teor ainda não localizado na cronologia lida.</small></div></details></div>';
}
function historicoDocsFicha(){
 var gb=GB(),sig=window.MutaSigilo;if(!gb.gravado||sig&&(sig.bloqueado()||sig.sigiloso()))return '';
 var v=S(gb.gravado('triagem','Registro - Teor dos autos'));
 return v?'<details class="pc-s"><summary><b>Síntese geral dos autos · registro histórico</b></summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(v)+'</p></details>':'';
}
function notasHistoricasDoc(d){
 var gb=GB(),sig=window.MutaSigilo;if(!gb.gravado||docBloq(d)||sig&&(sig.bloqueado()||sig.sigiloso()||sig.docSigiloso&&sig.docSigiloso(d)))return '';
 var R=gb.gravado('triagem','Registro - Peças');R=Array.isArray(R)?R.filter(function(r){return S(r.id)===S(d.id);}):[];
 return R.length?'<details class="au-it"><summary>Notas e trechos históricos ('+R.length+')</summary>'+R.map(function(r){return ['peca','data','pje','nota','trecho'].map(function(k){return S(r[k])?'<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>'+esc({peca:'Peça',data:'Data',pje:'Referência PJe',nota:'Nota histórica do lote',trecho:'Trecho histórico do lote'}[k])+':</b> '+esc(r[k])+'</p>':'';}).join('');}).join('<hr>')+'</details>':'';
}
function htmlDocs(pecas) {
  A.mostrados = {};
  var F = A.filtro === 'todos' ? 'todos' : 'pecas', ok = A.itens && lidoDoProcesso();
  var hero=document.body.classList.contains('hero-redesign-v53'),ficha=hero&&A.docAba==='ficha';
  var gr = (hero?ficha:F==='pecas') && typeof pecas === 'function' ? pecas() : '';
  var L = ok ? lista() : [], P = ok ? principais() : [], H=historicosIntegrados(L), C=cronologiaIntegrada(L,H), HP=H.filter(function(d){return PRINC[d.k]&&d.k!=='intimacao';}), HO=H.filter(function(d){return !PRINC[d.k]||d.k==='intimacao';});
  var nSel = ok ? marcados().length : 0;
  var lidos = Object.keys(A.docs).filter(function (k) { return /^(ok|sem)$/.test(A.docs[k].estado); }).length;
  var cab = '<div class="pc-sh hero-doc-panel-head"><h3>Peças e documentos</h3><small class="muted hero-doc-count">' + (ok ? C.length + ' na cronologia · ' + lidos + ' leituras concluídas' : 'da ficha do processo') + '</small></div>';
  var filtroFuncional=ok&&GB().classificacaoFiltro?GB().classificacaoFiltro(L.filter(function(d){return !docBloq(d);})) : '';
  var seg = ok ? '<div class="au-doc-toolbar"><div class="au-fx"><span class="seg"><button type="button" data-au="f:pecas" aria-selected="' + (F === 'pecas') + '" title="Documentos principais identificados na cronologia e registros históricos correspondentes" >Peças principais (' + (P.length+HP.length) + ')</button><button type="button" data-au="f:todos" aria-selected="' + (F === 'todos') + '" title="A cronologia inteira do PJe, do mais recente ao mais antigo">Cronologia (' + C.length + ')</button></span>' +
    '<button type="button" class="btn line sm au-js" data-au="tudojs"' + (A.todo ? ' disabled' : '') + ' title="Lê o texto de todos os documentos (PDF digitalizado vai ao OCR) e baixa num arquivo JSON, no formato do acervo" aria-label="Baixar o inteiro teor em JSON">' + SVGDL + (A.todo ? A.todo.feitos + '/' + A.todo.total : 'JSON') + '</button></div>' +
    filtroFuncional+'<div class="au-gv"><span class="muted">Marcar: <button type="button" class="lnk" data-au="sel:principais">principais</button> · <button type="button" class="lnk" data-au="sel:todos">todos</button> · <button type="button" class="lnk" data-au="sel:nenhum">nenhum</button></span>' +
    '<button type="button" class="btn solid sm" data-au="gravar"' + (A.grav || !nSel ? ' disabled' : '') + ' title="Registra os marcados na ficha (Outras peças) e grava o inteiro teor de cada um no acervo">' + (A.grav ? (A.grav.fase === 'lendo' ? 'Lendo ' + A.grav.feitos + '/' + A.grav.total + '…' : 'Gravando…') : 'Gravar ' + nSel + ' na ficha') + '</button></div></div>' +
    (A.gravMsg ? '<p class="status' + (/Não gravou/.test(A.gravMsg) ? ' err' : ' ok') + '">' + esc(A.gravMsg) + '</p>' : '') : '';
  var tabs=hero?'<div class="seg hero-doc-tabs" role="tablist" aria-label="Conteúdo documental"><button type="button" role="tab" data-au="docaba:docs" aria-selected="'+(!ficha)+'">Documentos</button><button type="button" role="tab" data-au="docaba:ficha" aria-selected="'+ficha+'">Dados</button></div>':'';
  if(hero)cab='<div class="pc-sh hero-doc-panel-head"><h3>Teor dos autos</h3>'+tabs+'</div>'+(!ficha&&C.length?'<div class="hero-doc-overview" aria-label="Indicadores documentais"><span><b>'+C.length+'</b> documentos</span><span><b>'+(P.length+HP.length)+'</b> principais</span><span><b>'+(ok?L.filter(function(d){return !docBloq(d)&&(A.docs[d.id]||{}).estado==='ok';}).length:0)+'</b> lidos</span></div>':'');
  if(hero&&!ok)seg='<div class="au-doc-toolbar"><div class="au-fx"><span class="seg"><button type="button" data-au="f:pecas" aria-selected="'+(F==='pecas')+'">Peças principais ('+HP.length+')</button><button type="button" data-au="f:todos" aria-selected="'+(F==='todos')+'">Cronologia ('+C.length+')</button></span></div></div>';
  var corpo;
  if(hero){var vis=F==='todos'?C:cronologiaIntegrada(P,HP);corpo=ficha?gr:'<div class="au-docs hero-doc-list">'+(vis.map(linhaHistorica).join('')||'<p class="muted au-nl">Nenhum documento disponível nesta visualização.</p>')+'</div>';}
  else if (F === 'todos') corpo = '<div class="au-docs">' + C.map(linhaHistorica).join('') + '</div>';
  else {
    var resto = cronologiaIntegrada(P.filter(function (d) { return !A.mostrados[d.id]; }),HP);
    corpo = gr + (resto.length ? '<details class="pc-s" open><summary><span class="pc-s-t"><b>Demais peças</b><small>' + resto.length + ' documento(s)</small></span></summary><div class="au-docs au-dg">' + resto.map(linhaHistorica).join('') + '</div></details>' : '');
  }
  if(!hero&&F!=='todos'&&HO.length)corpo+='<details class="pc-s" open><summary><b>Outros documentos ('+HO.length+')</b></summary><div class="au-docs">'+cronologiaIntegrada([],HO).map(linhaHistorica).join('')+'</div></details>';
  var aviso = A.itens && !lidoDoProcesso() ? '<p class="status err">Os autos lidos são de outro processo (' + esc(A.cnj || 'sem número') + ').</p>' : !A.itens ? '<p class="muted au-nl">Leia os autos para ver os documentos de cada peça.</p>' : '';
  return '<section class="card pc-sec pecas hero-doc-panel" id="g-docs">' + cab + (ficha?'':seg) + (A.msg ? '<p class="status ok">' + esc(A.msg) + '</p>' : '') + (ficha?'':aviso) + '<div class="hero-doc-panel-body'+(ficha?' hero-doc-data':'')+'">'+corpo+'</div></section>';
}
function idSet(v){return String(v||'').match(/\b\d{6,}\b/g)||[];}
function idsTabela(L){return Array.from(new Set((Array.isArray(L)?L:[]).reduce(function(a,r){return a.concat(idSet(r.id||r.ids||''));},[]))).sort();}
function mesmoId(it){
 if(it.status!=='conflito'||!it.doc)return false;
 if(it.kind==='tabela'){var a=idsTabela(it.current),b=idsTabela(it.value);return a.length>0&&JSON.stringify(a)===JSON.stringify(b);}
 if(/\bIDs?\b/i.test(it.key||''))return false;
 var ds=idSet(it.doc),g=GB(),r=g.gravado?g.gravado('triagem','Registro - Peças'):[],hist=Array.isArray(r)?r:[];
 return ds.length>0&&ds.every(function(d){return hist.some(function(h){return S(h.id)===d;});});
}
function decisoesConferencia(){try{var v=JSON.parse(S(valorFicha('origem.Conferência dos autos'))||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}}
function assinaturaConferencia(it){return JSON.stringify([it.alvo,it.doc,it.current,it.value]);}
function preservado(it){var k=assinaturaConferencia(it);return decisoesConferencia().some(function(r){return r.chave===k;});}
function manterHistorico(k){var it=(A.sug||[])[k],g=GB();if(!it||!mesmoId(it)||!g.marcar||!g.gravar||(window.MUTA_WEB&&window.MUTA_WEB.leitura))return;
 var L=decisoesConferencia(),ch=assinaturaConferencia(it);if(!L.some(function(r){return r.chave===ch;}))L.push({chave:ch,alvo:it.alvo,doc:it.doc,decisao:'Manter histórico',data:new Date().toISOString()});
 it.apply=false;g.marcar('origem.Conferência dos autos',JSON.stringify(L));g.gravar().then(redesenhar,function(){redesenhar();});
}
function htmlSugestoes(secoes) {
  if (!A.itens || !lidoDoProcesso()) return '';
  if (!A.sug) calcular();
  var I = (A.sug || []).filter(function (it) { return !secoes || naSecao(it.sec, secoes); });
  var elegiveis=I.filter(sugElegivel),marc=elegiveis.filter(function(i){return i.apply;}).length,ro=!!(window.MUTA_WEB&&window.MUTA_WEB.leitura);
  if (A.sugMsg) return '<p class="status err">' + esc(A.sugMsg) + '</p>';
  if (!I.length) return '<p class="muted">Nada a sugerir nestas partes com o que foi lido' + (Object.keys(A.docs).length ? '' : ' (leia as peças principais)') + '.</p>';
  var valor = function (it) { return dataBr(it.kind === 'tabela' ? it.value.map(function (l) { return Object.keys(l).filter(function (c) { return S(l[c]); }).map(function (c) { return c + ': ' + S(l[c]).slice(0, 90); }).join(' · '); }).join(' | ') : S(it.value)); };
  /* o que já confere com a ficha não tem o que gravar: fica recolhido numa linha */
  /* o que a leitura já pôs sozinha (e segue como pôs) conta como igual */
  var feito = function (it) { return it.status === 'igual' || preservado(it) || (it.alvo && preenchido(it.alvo)); };
  var pend = I.filter(function (it) { return !feito(it); }), iguais = I.filter(function (it) { return feito(it) && !(it.alvo && preenchido(it.alvo)); });
  var G = {}, ordem = [];
  pend.forEach(function (it) { var k = (A.sug || []).indexOf(it); if (!G[it.sec]) { G[it.sec] = []; ordem.push(it.sec); } G[it.sec].push([it, k]); });
  var h = ordem.map(function(sec){
    var rows=G[sec],docs=Array.from(new Set(rows.map(function(x){return S(x[0].doc);}).filter(Boolean))),common=docs.length===1&&rows.every(function(x){return S(x[0].doc)===docs[0];})?docs[0]:'';
    var title=common?sec.replace('ID '+common,'').replace(/\s*·\s*·\s*/g,' · ').replace(/\s*·\s*$/,'').trim()||sec:sec;
    var conflitos=rows.filter(function(x){return x[0].status==='conflito';}).length;
    return '<section class="au-group-card sg-group"><header class="au-group-head"><div class="au-group-title"><h4>'+esc(title)+'</h4>'+(common?'<small class="mono">ID '+esc(common)+'</small>':'')+'</div><small class="au-group-count">'+rows.length+' '+(rows.length===1?'campo':'campos')+(conflitos?' · '+conflitos+' diverg.':'')+'</small></header><div class="au-group-rows">'+rows.map(function(x){
      var it=x[0],k=x[1],v=valor(it),long=v.length>100||it.kind==='tabela',div=it.status==='conflito',same=mesmoId(it),note=S(it.note),details=long||note||div||same;
      var full=it.kind==='tabela'?it.value.map(function(r,i){return 'Registro '+(i+1)+'\n'+Object.keys(r).filter(function(c){return S(r[c]);}).map(function(c){return c+': '+S(r[c]);}).join('\n');}).join('\n\n'):v;
      var preview=it.kind==='tabela'?it.value.length+' registro(s)':long?v.slice(0,95).trim()+'…':v;
      return '<div class="au-group-row sg-compact-row au-review-row is-'+esc(it.status)+'" data-au-campo="'+esc(it.alvo||'')+'"><input type="checkbox" data-au-sug="'+k+'" aria-label="Selecionar '+esc(it.label)+' para gravar na ficha"'+(it.apply?' checked':'')+(!sugElegivel(it)||ro?' disabled':'')+'>'+
        '<div class="sg-bd"><div class="sg-compact-main"><span class="sg-h"><b>'+esc(it.label)+'</b>'+(it.doc&&S(it.doc)!==common?'<small class="mono">ID '+esc(it.doc)+'</small>':'')+'</span><span class="sg-v">'+esc(preview)+'</span><i class="sg-s au-row-state">'+(div?'Diverge':'Novo')+'</i></div>'+
        
        (details?'<details class="sg-row-detail"><summary aria-label="Ver detalhes do campo">Detalhes</summary><div class="sg-row-detail-body">'+(long?'<div class="sg-detail-value"><small>Valor sugerido</small><div>'+esc(full)+'</div></div>':'')+(div?'<div class="sg-detail-value"><small>Registro atual</small><div>'+esc(it.kind==='tabela'&&Array.isArray(it.current)?JSON.stringify(it.current,null,2):dataBr(S(it.current)))+'</div></div>':'')+(note?'<p>'+esc(note)+'</p>':'')+(same?'<small class="muted">Mesmo documento · conferir conteúdo</small><button type="button" class="btn line sm" data-au="manter:'+k+'"'+(ro?' disabled':'')+'>Manter registro histórico</button>':'')+'</div></details>':'')+'</div></div>';
    }).join('')+'</div></section>';
  }).join('');
  var barra=elegiveis.length?'<div class="au-sug-toolbar"><div class="au-sug-pill" role="group" aria-label="Seleção e gravação das sugestões"><button type="button" class="au-sug-select" data-au="sug-todos" aria-pressed="'+(marc===elegiveis.length)+'"'+(ro?' disabled':'')+'><span class="au-sug-check" aria-hidden="true">'+(marc===elegiveis.length?'✓':marc?'−':'')+'</span><span>'+(marc===elegiveis.length?'Desmarcar todos':'Selecionar todos')+'</span></button><button type="button" class="au-sug-save" data-au="aplicar" title="Gravar os campos selecionados na ficha"'+(marc&&!ro?'':' disabled')+'>Gravar '+marc+'</button></div><small class="muted au-sug-count">'+marc+'/'+elegiveis.length+' selecionados</small></div>':'';
  return '<div class="sg">'+barra+h+(!pend.length?'<p class="muted">Nenhum campo pendente de conferência.</p>':'')+'</div>';
}
/* datas ISO (2025-07-01) aparecem como 01/07/2025 */
function dataBr(t) { return String(t || '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1'); }
/* Prontuário › Triagem: a conferência automática dos autos */
function htmlConferencia() {
  var tela = window.MutaPje && window.MutaPje.tela ? window.MutaPje.tela() : '';
  var h = '<section class="card pc-sec cf" id="g-cf"><div class="pc-sh"><h3>Conferência automática dos autos</h3><small class="muted">sugestões para conferir</small></div>';
  if (!A.itens || !lidoDoProcesso()) return h + '<div class="bar au-bl">' + botaoLer() + '</div><p class="muted">' + (tela === 'autos' ? 'Leia os autos.' : 'Abra os autos digitais no PJe.') + '</p></section>';
  var al = alertas();
  h += '<div class="bar au-bl">' + botaoLer() + '<button type="button" class="btn solid sm" data-au="princ"' + (A.fila ? ' disabled' : '') + '>' + (A.fila ? 'Lendo ' + A.fila + '…' : 'Peças principais') + '</button></div>';
  /* o tipo de julgamento fica no cartão do processo (gabinete.js), não aqui */
  if (al.some(function (a) { return !/^Tipo de julgamento:/.test(a.t); })) h += '<div class="al-l">' + al.map(function (a, i) {
    if (/^Tipo de julgamento:/.test(a.t)) return '';
    return '<div class="al-i ' + a.nivel + '"><span>' + esc(a.t) + '</span>' + (a.campo ? '<button type="button" class="btn line sm" data-au="al:' + i + '">Gravar “' + esc(a.valor) + '”</button>' : '') + '</div>';
  }).join('') + '</div>';
  h += htmlSugestoes(['Admissibilidade e regularidade', 'Tempestividade', 'Preparo', 'Representação', 'Ministério Público', 'MPF', 'Matéria e gestão', 'Espécie e decisão impugnada', 'Embargos de declaração', 'Agravo interno', 'Juízo de retratação', 'Partes', 'Identificação'].concat(secoesTodas().filter(function (s) { return !naSecao(s, PROC_SECS); })));
  return h + '</section>';
}
/* o motor emite seções como "Origem · decisão ID …": vale o prefixo */
function naSecao(sec, lista) { sec = String(sec || ''); return lista.some(function (s) { return sec === s || sec.indexOf(s + ' ·') === 0; }); }
var PROC_SECS = ['Decisão recorrida / sentença', 'Sentença', 'Origem', 'Recursos e contrarrazões', 'Outras peças e ocorrências'];
function secoesTodas() { var o = []; (A.sug || []).forEach(function (i) { if (o.indexOf(i.sec) < 0) o.push(i.sec); }); return o; }
/* Prontuário › Processo: o preenchimento de sentença, origem, recursos e outras peças */
function htmlPreencher() {
  if (!A.itens || !lidoDoProcesso()) return '';
  return '<section class="card pc-sec" id="g-pre"><div class="pc-sh"><h3>Preencher pelos autos</h3><small class="muted">sentença, origem, recursos e contrarrazões, outras peças</small></div>' + htmlSugestoes(PROC_SECS) + '</section>';
}

/* 0.38 · Autos › Leitura dos autos: botões, o que a cronologia e as peças mostram e o que foi preenchido */
/* Cobertura documental: fonte e estado de leitura distintos; não infere regularidade. */
function coberturaLocalizada(){
 if(sigBloq()||!lidoDoProcesso()||SG()&&SG().sigiloso())return null;
 var all=lista(),L=all.filter(function(d){return !docBloq(d);}),byId=new Map(L.map(function(d){return [S(d.id),d];})),blocked=new Set(all.filter(docBloq).map(function(d){return S(d.id);}));
 var v1=valorFicha('origem.Origem - Peças vinculadas 1G');v1=Array.isArray(v1)?v1:[];
 var defs=[
 ['Decisão recorrida',function(d){return false;},['triagem.Impugnada - ID'],/decisao recorrida|decisao agravada/],
 ['Sentença',function(d){return d.k==='sentenca';},['origem.Sentença - ID'],/senten/],
 ['Acórdão',function(d){return d.k==='acordao';},['producao.Acórdão - ID'],/acordao/],
 ['Decisões',function(d){return d.k==='decisao';},[],/^decisao/],
 ['Recursos',function(d){return /^(apelacao|adesivo|agravo|agint|ed|recurso)$/.test(d.k);},['origem.Recursos'],/apelacao|agravo|embargos|recurso/],
 ['Contrarrazões',function(d){return d.k==='contrarrazoes';},['origem.Contrarrazões'],/contrarraz|contraminuta/],
 ['Parecer / manifestação MPF',function(d){return d.k==='parecer';},['triagem.ID do Parecer MPF'],/parecer|manifestacao do mp/],
 ['Procuração / substabelecimento',function(d){return d.k==='procuracao'||/procura[cç][aã]o|substabelecimento/i.test(d.desc||'');},['triagem.ID da Procuração','origem.Procurações'],/procuracao|substabelecimento/],
 ['Guia de preparo / GRU',function(d){return /\bgru\b|guia de recolhimento|guia de custas/i.test(d.tipo+' '+(d.desc||''));},['triagem.Preparo - ID guia'],/guia|\bgru\b/],
 ['Comprovante de preparo',function(d){return d.k==='custas'&&/comprovante|pagamento|recibo/i.test(d.tipo+' '+(d.desc||''));},['triagem.Preparo - ID comprovante'],/comprovante|recibo/],
 ['Custas e preparo',function(d){return d.k==='custas'&&!/\bgru\b|guia de|comprovante|pagamento|recibo/i.test(d.tipo+' '+(d.desc||''));},[],/custas|preparo/],
 ['Gratuidade da justiça',function(d){return /gratuidade|justica gratuita|hipossuficiencia/.test(N(d.tipo+' '+(d.desc||'')))||d.k==='decisao'&&/gratuidade deferida|(?:defiro|concedo)\s+(?:a\s+)?(?:gratuidade|justi[cç]a gratuita)/i.test((A.docs[d.id]||{}).texto||'');},[],/gratuidade|justica gratuita|hipossuficiencia/],
 ['Intimações / certidões',function(d){return d.k==='intimacao'||d.k==='transito';},[],/intimacao|certidao de transito/],
 ['Petição inicial',function(d){return d.k==='inicial';},[],/peticao inicial/],
 ['Contestação / réplica',function(d){return /^(contestacao|replica)$/.test(d.k);},[],/contestacao|replica/],
 ['Laudos e perícias',function(d){return d.k==='laudo';},[],/laudo|pericia/]
 ];
 function ids(v){if(Array.isArray(v))return v.reduce(function(out,r){return out.concat(ids(r&&(r.ids||r.id||r.id_guia||r.id_comprovante)));},[]);return S(v).match(/\b\d{6,}\b/g)||[];}
 var groups=defs.map(function(def){
   var m=new Map();
   function add(id,src,d){id=S(id);if(!id||blocked.has(id)||m.has(id))return;m.set(id,{id:id,src:src,d:d});}
   L.filter(def[1]).forEach(function(d){add(d.id,'cronologia',d);});
   v1.filter(function(r){return r&&def[3].test(N(r.documento));}).forEach(function(r){add(r.id,'1g',r);});
   def[2].forEach(function(key){ids(valorFicha(key)).forEach(function(id){var d=byId.get(id);add(id,d?'cronologia':'ficha',d);});});
   /* IDs específicos da tabela de preparo, sem confundir o ID do recurso com o do comprovante. */
   if(def[0]==='Guia de preparo / GRU'||def[0]==='Comprovante de preparo'){
     ['triagem.Preparo recursal','triagem.Preparo - Registros','triagem.Preparo'].forEach(function(key){var v=valorFicha(key);if(Array.isArray(v))v.forEach(function(r){ids(r&&(def[0]==='Guia de preparo / GRU'?(r.id_guia||r['Preparo - ID guia']):(r.id_comprovante||r['Preparo - ID comprovante']))).forEach(function(id){var d=byId.get(id);add(id,d?'cronologia':'ficha',d);});});});
   }
   return {label:def[0],rows:Array.from(m.values())};
 });
 return groups;
}
function referenciasTempestividade(){
 var g=GB(),empty={recursos:[],intimacoes:[],candidatos:[]};
 if(!lidoDoProcesso()||sigBloq()||(SG()&&SG().sigiloso()))return empty;
 var ids=function(x){return S(x).match(/\b\d{6,}\b/g)||[];},D=lista().filter(function(d){return !d.anexo&&!docBloq(d)&&!(SG()&&SG().docSigiloso(d));});
 var T=linhasGravadas('triagem','Tempestividade por recurso'),R=linhasGravadas('origem','Recursos'),s=(A.sug||[]).find(function(x){return x.alvo==='origem.Recursos';}),sug=s&&Array.isArray(s.value)?s.value:[],known=new Set(R.reduce(function(o,r){return o.concat(ids(r.ids));},[]));
 var recursos=R.filter(function(r){return ids(r.ids).length;}).map(function(r){return Object.assign({},r,{fonte:'Ficha'});});
 sug.forEach(function(r){if(ids(r.ids).length&&!ids(r.ids).some(function(i){return known.has(i);}))recursos.push(Object.assign({},r,{fonte:'Extração · a conferir'}));});
 var tipo=N(g.V&&g.V('triagem','Tipo de Julgamento')),ato=ids(g.V&&g.V('triagem','Impugnada - ID'));
 if(!ato.length&&/apela|remessa/.test(tipo))ato=ids(g.V('origem','Sentença - ID'));
 if(!ato.length&&/agravo de instrumento/.test(tipo)&&N(g.V('origem','1G - Decisão recorrida'))==='sim')ato=ids(g.V('origem','1G - Decisão ID'));
 if(!ato.length&&/agravo interno/.test(tipo)&&N(g.V('origem','2G - Monocrática recorrida'))==='sim')ato=ids(g.V('origem','2G - Monocrática ID'));
 var I=D.filter(function(d){return d.k==='intimacao'&&!/\bpauta\b|sessao de julgamento|inclusao em mesa/.test(N(d.tipo+' '+(d.desc||'')));}),candidatos=[];
 recursos.forEach(function(r){var rid=ids(r.ids),tr=T.filter(function(t){return rid.indexOf(S(t.id_recurso))>=0;}),reg=tr.length===1?tr[0]:{},rd=iso(reg.protocolo||r.data),ref=ids(reg.id_decisao||r.id_decisao);if(!ref.length)ref=ato;
 I.forEach(function(d){var dd=iso(d.data),doc=A.docs[d.id],body=doc&&doc.estado==='ok'?S(doc.texto):'';if(rd&&dd&&dd<=rd&&ref.length===1&&ids(body).indexOf(ref[0])>=0)candidatos.push(Object.assign({},d,{recurso:rid.join(', '),vinculo:'Menciona ID do ato recorrido · confirmar destinatário e marco inicial'}));});});
 var confirmadas=T.filter(function(t){return N(t.confirmado)==='sim'&&S(t.id_recurso)&&S(t.id_decisao)&&S(t.id_intimacao)&&iso(t.publicacao)&&S(t.evidencia);});return {recursos:recursos,intimacoes:confirmadas,candidatos:candidatos};
}
function htmlCamposIguais(){
 if(!lidoDoProcesso()||sigBloq()||(SG()&&SG().sigiloso()))return '';
 if(!A.sug)calcular();
 var L=(A.sug||[]).filter(function(it){return it.status==='igual'&&!preservado(it)&&!preenchido(it.alvo);});
 if(!L.length)return '';
 var groups=new Map();L.forEach(function(it){var k=it.sec||'Outros campos';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(it);});
 return '<details class="au-group-card au-equal-card"><summary class="au-group-head"><div class="au-group-title"><h4>Campos já iguais na ficha</h4></div><small class="au-group-count">'+L.length+' campo(s)</small></summary><div class="au-group-rows">'+Array.from(groups).map(function(pair){return '<div class="au-equal-subhead">'+esc(pair[0])+'</div>'+pair[1].map(function(it){var val=it.kind==='tabela'?(Array.isArray(it.value)?it.value.length:0)+' registro(s)':dataBr(S(it.value));return '<div class="au-group-row au-equal-row"><div><b>'+esc(it.label||it.key)+'</b><span>'+esc(val)+'</span></div><small class="au-row-state">'+(it.doc?'ID '+esc(it.doc)+' · ':'')+'Coincidente</small></div>';}).join('');}).join('')+'</div></details>';
}
function htmlLocalizados(){
 var groups=coberturaLocalizada();if(!groups)return '';
 function row(r){
   var estado=(A.docs[r.id]||{}).estado,st=r.src==='1g'?'Vinculado · 1º grau':r.src==='ficha'?'ID na ficha · não localizado':estado==='ok'?'Texto lido':estado==='sem'?'Sem texto extraível':'Leitura pendente';
   var tag=r.src==='cronologia'?'button':'div',action=r.src==='cronologia'?' type="button" data-au="loc:'+esc(r.id)+'" title="Abrir documento na cronologia"':'';
   return '<'+tag+action+' class="au-group-row au-loc-row src-'+r.src+'"><span class="au-loc-id mono">ID '+esc(r.id)+(r.src==='cronologia'?' ↗':'')+'</span><span class="au-row-state au-loc-state" data-read="'+esc(estado||'')+'">'+esc(st)+'</span></'+tag+'>';
 }
 var found=groups.filter(function(g){return g.rows.length;}),n=found.reduce(function(s,g){return s+g.rows.length;},0);
 return '<section class="au-localizados" aria-label="Localizados"><div class="au-loc-head"><h4>Localizados</h4><small>'+found.length+' categorias</small></div>'+
 (n?'<div class="au-loc-grid au-group-stack">'+found.map(function(g){return '<article class="au-loc-card au-group-card"><header class="au-group-head"><div class="au-group-title"><h4>'+esc(g.label)+'</h4></div><small class="au-group-count">'+g.rows.length+' '+(g.rows.length===1?'peça':'peças')+'</small></header><div class="au-group-rows">'+g.rows.slice(0,3).map(row).join('')+(g.rows.length>3?'<details class="au-loc-more"><summary>Mais '+(g.rows.length-3)+' peça(s)</summary>'+g.rows.slice(3).map(row).join('')+'</details>':'')+'</div></article>';}).join('')+'</div>':'<p class="muted">Nenhuma peça relevante identificada nesta leitura.</p>')+htmlAuto(false)+htmlCamposIguais()+'</section>';
}
function resumoLeitura() {
 var todosD=lista().filter(function(d){return !docBloq(d);}),L=todosD.filter(function(d){return !d.anexo;}),nl=todosD.filter(function(d){return (A.docs[d.id]||{}).estado==='ok';}).length;
 if(!A.sug)calcular();
 var nConf=(A.sug||[]).filter(function(it){return it.status!=='igual'&&!preservado(it)&&!(it.alvo&&preenchido(it.alvo));}).length+alertas().filter(function(x){return !/^Tipo de julgamento:/.test(x.t);}).length;
 var metr='<div class="au-metr"><div><b>'+L.length+'</b><small>Peças identificadas</small></div><div><b>'+nl+'/'+todosD.length+'</b><small>Textos lidos</small></div><div'+(nConf?' class="at"':'')+'><b>'+nConf+'</b><small>A conferir</small></div></div>';
 return metr+'<p class="muted au-nl">'+(A.integra?'Lendo a íntegra: '+A.integra.feitos+' de '+A.integra.total+' documentos…':nl+' de '+todosD.length+' documentos com texto extraído')+'</p>';
}
function htmlLeitura() {
  var tela = window.MutaPje && window.MutaPje.tela ? window.MutaPje.tela() : '';
  var h = '<section class="card pc-sec cf" id="g-lei"><div class="pc-sh"><h3>Leitura dos autos</h3><small class="muted">' + (A.itens && lidoDoProcesso() ? 'lidos às ' + hora() : window.MutaPerfil && MutaPerfil.simples() ? '' : 'cronologia do PJe') + '</small><div class="au-leitura-actions">'+botaoLer()+'</div></div>';
  var chk = '<label class="au-sw" title="Lidos os autos, lê as peças principais e põe nos campos vazios da ficha o que achou (nunca troca o que já está gravado)"><input type="checkbox" data-au-auto' + (autoLigado() ? ' checked' : '') + '> Preencher sozinho</label>';
  if (A.erro) return h + '<p class="status err">' + esc(A.erro) + '</p></section>';
  if (!A.itens) return h + '<p class="muted">' + (tela === 'autos' ? 'Leia os autos: o Roteiro se preenche com o que for achado.' : 'Abra os autos digitais no PJe.') + '</p></section>';
  if (!lidoDoProcesso()) return h + '<p class="status err">Os autos lidos são do processo ' + esc(A.cnj || 'sem número') + ', não do aberto no painel. Leia de novo na aba dos autos certos.</p></section>';
  return h + resumoLeitura() + chk + (A.sugMsg ? '<p class="status err">' + esc(A.sugMsg) + '</p>' : '') + '</section>';
}
/* Autos › A conferir: os alertas e o que a leitura achou e não foi sozinho para a ficha (diverge, ou com o automático desligado) */
function htmlConferir() {
  if (!A.itens || !lidoDoProcesso()) return '';
  if (!A.sug) calcular();
  var al = alertas().map(function (a, i) { return [a, i]; }).filter(function (x) { return !/^Tipo de julgamento:/.test(x[0].t); });
  var pend = (A.sug || []).filter(function (it) { return it.status !== 'igual' && !preservado(it) && !(it.alvo && preenchido(it.alvo)); }).length;
  var sg = htmlSugestoes(null),cv=coberturaLocalizada(),faltam=cv?cv.filter(function(g){return !g.rows.length&&['Decisão recorrida','Recursos','Contrarrazões','Parecer / manifestação MPF','Procuração / substabelecimento','Guia de preparo / GRU','Comprovante de preparo'].includes(g.label);}).map(function(g){return g.label;}):[];
  var falta=faltam.length?'<div class="au-loc-missing"><small>Não identificados nesta leitura (quando aplicáveis)</small><p>'+faltam.map(esc).join(' · ')+'</p><button type="button" class="lnk" data-au="ir1g">Consultar peças vinculadas do 1º grau</button></div>':'';
  var nA = autoItens().filter(function (x) { return preenchido(x.alvo); }).length;
  return '<section class="card pc-sec" id="g-cf"><div class="pc-sh"><h3>A conferir</h3><small class="muted">' + [al.length ? al.length + ' alerta(s)' : '', pend ? pend + ' campo(s) a conferir' : ''].filter(Boolean).join(' · ') + '</small></div>' + falta +
    (al.length ? '<div class="al-l">' + al.map(function (x) { var a = x[0];
      return '<div class="al-i ' + a.nivel + '"><span>' + esc(a.t) + '</span>' + (a.campo && vazioFicha(a.campo) ? '<button type="button" class="btn line sm" data-au="al:' + x[1] + '">Gravar “' + esc(a.valor) + '”</button>' : '') + '</div>'; }).join('') + '</div>' : '') +
    sg + '</section>';
}

/* ---------- ações ---------- */
function sugElegivel(i){return !!(i&&i.alvo&&i.status!=='igual'&&!preservado(i)&&!preenchido(i.alvo));}
function sugPainel(b){
  var p=b&&b.closest('.sg');if(!p)return [];
  return Array.from(p.querySelectorAll('[data-au-sug]')).map(function(x){return {el:x,k:Number(x.dataset.auSug),it:(A.sug||[])[Number(x.dataset.auSug)]};}).filter(function(x){return !x.el.disabled&&sugElegivel(x.it);});
}
function atualizarPill(){
  document.querySelectorAll('.au-sug-pill').forEach(function(p){
    var L=sugPainel(p),n=L.filter(function(x){return x.it.apply;}).length,all=!!L.length&&n===L.length,ro=!!(window.MUTA_WEB&&window.MUTA_WEB.leitura),sel=p.querySelector('[data-au="sug-todos"]'),save=p.querySelector('[data-au="aplicar"]'),count=p.parentNode.querySelector('.au-sug-count');
    if(sel){sel.disabled=ro||!L.length;sel.setAttribute('aria-pressed',String(all));sel.querySelector('.au-sug-check').textContent=all?'✓':n?'−':'';sel.lastElementChild.textContent=all?'Desmarcar todos':'Selecionar todos';}
    if(save){save.disabled=ro||!n;save.textContent='Gravar '+n;}
    if(count)count.textContent=n+'/'+L.length+' selecionados';
  });
}
function selecionarSugestoes(b){
  if(window.MUTA_WEB&&window.MUTA_WEB.leitura)return;
  var L=sugPainel(b),on=L.some(function(x){return !x.it.apply;});L.forEach(function(x){x.it.apply=on;});
  document.querySelectorAll('[data-au-sug]').forEach(function(x){var it=(A.sug||[])[Number(x.dataset.auSug)];if(it)x.checked=!!it.apply;});atualizarPill();
}
function aplicar(b) {
  if(!lidoDoProcesso()||sigBloq()||(SG()&&SG().sigiloso())||(window.MUTA_WEB&&window.MUTA_WEB.leitura)||A.gravandoSug)return;
  var L=(b?sugPainel(b).map(function(x){return x.it;}):(A.sug||[])).filter(function(i){return i.apply&&sugElegivel(i);}),C=Object.create(null),divergentes=0,duplicados=[];
  L.forEach(function(i){if(Object.prototype.hasOwnProperty.call(C,i.alvo)&&JSON.stringify(C[i.alvo])!==JSON.stringify(i.value)){duplicados.push(i.label||i.alvo);return;} C[i.alvo]=i.value;if(i.status==='conflito'||(!vazioFicha(i.alvo)&&JSON.stringify(valorFicha(i.alvo))!==JSON.stringify(i.value)))divergentes++;});
  if(duplicados.length){window.alert('Há sugestões incompatíveis para o mesmo campo. Desmarque uma delas antes de gravar: '+duplicados.join(', '));return;}
  var ks=Object.keys(C);if(!ks.length)return;
  if(divergentes&&!window.confirm('Gravar '+ks.length+' campo(s), incluindo '+divergentes+' divergência(s) que podem substituir dados existentes na ficha?'))return;
  var g=GB();if(!g.marcar||!g.gravar)return;A.gravandoSug=true;if(b)b.disabled=true;
  ks.forEach(function(k){g.marcar(k,C[k]);});
  g.gravar().then(function(){A.gravandoSug=false;A.sug=null;redesenhar();},function(){A.gravandoSug=false;atualizarPill();});
}
function gravarEspecificacao(id) {
  var g = GB(); if (!g.marcar) return;
  var d = lista().filter(function (x) { return x.id === id; })[0]; if (!d) return;
  var L = linhasGravadas('origem', 'Outras peças').map(function (x) { return Object.assign({}, x); }), v = S(A.esp[id]);
  var k = L.map(function (x) { return S(x.ids); }).indexOf(id);
  if (k < 0 && !v) return;
  if (k < 0) L.push({ tipo: d.tipo + (d.desc && N(d.desc) !== N(d.tipo) ? ' (' + d.desc + ')' : ''), ids: id, data: iso(d.data), texto: v });
  else if (!v && !S(L[k].tipo)) L.splice(k, 1);
  else L[k].texto = v;
  g.marcar('origem.Outras peças', L);
  g.gravar().then(function () { delete A.esp[id]; }, function () {});
}
function copiar(t, el) {
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { if (el) { var o = el.textContent; el.textContent = 'Copiado'; setTimeout(function () { el.textContent = o; }, 1200); } }, function () {});
}
function clique(b) {
  var a = b.dataset.au || '';
  if (a === 'ler' || a === 'tudo') ler();
  else if (a === 'princ') extrairPrincipais();
  else if (a === 'aplicar') aplicar(b);
  else if (a === 'sug-todos') selecionarSugestoes(b);
  else if(a.indexOf('campo:')===0){var cf=document.getElementById('g-cf');if(!cf)return;cf.open=true;var row=Array.from(cf.querySelectorAll('[data-au-campo]')).find(function(x){return x.getAttribute('data-au-campo')===a.slice(6);});if(row){row.scrollIntoView({block:'center'});row.classList.add('au-target-field');var x=row.querySelector('[data-au-sug]');if(x)x.focus({preventScroll:true});setTimeout(function(){row.classList.remove('au-target-field');},1800);}}
  else if (/^manter:/.test(a)) manterHistorico(Number(a.slice(7)));
  else if (a === 'desfazer') desfazerAuto();
  else if (a === 'gravar') gravarMarcados();
  else if (/^sel:/.test(a)) selecionarTodos(a.slice(4));
  else if (/^docaba:/.test(a)) { A.docAba=a.slice(7)==='ficha'?'ficha':'docs';redesenhar(); }
  else if (/^f:/.test(a)) { A.docAba='docs';A.filtro = a.slice(2); redesenhar(); }
  else if (/^ext:/.test(a)) { var id = a.slice(4), d = A.docs[id]; if (d && /^(ok|sem)$/.test(d.estado)) { A.abertos[id] = !A.abertos[id]; redesenhar(); } else { A.abertos[id] = true; extrair(id); } }
  else if(/^loc:/.test(a)){var id=a.slice(4),d=lista().find(function(x){return S(x.id)===id;});if(!lidoDoProcesso()||sigBloq()||!d||docBloq(d))return;A.docAba='docs';A.filtro='todos';if(GB().limparFiltroDocumental)GB().limparFiltroDocumental();redesenhar();var el=Array.from(document.querySelectorAll('#g-docs [data-au-it]')).find(function(e){return e.dataset.auIt===id;});if(el){el.open=true;el.scrollIntoView({block:'start'});}}
  else if (a === 'tudojs') baixarTudo();
  else if (a === 'ir1g') { var g1 = document.querySelector('#gab details.pc-s[data-grupo="1º grau"]'); if (g1) { g1.open = true; g1.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }
  else if (/^js:/.test(a)) baixarPeca(a.slice(3));
  else if (/^ocr:/.test(a)) { A.abertos[a.slice(4)] = true; extrair(a.slice(4), 'ocr'); }
  else if (/^pdf:/.test(a)) abrirPdf(a.slice(4));
  else if (/^cp:/.test(a)) { var x = A.docs[a.slice(3)]; if (x && x.texto) copiar(x.texto, b); }
  else if (/^al:/.test(a)) { var al = alertas()[Number(a.slice(3))], g = GB(); if (al && al.campo && g.marcar) { g.marcar(al.campo, al.valor); g.gravar().catch(function () {}); } }
}
function marcarSugestao(k,on){var it=(A.sug||[])[k];if(!sugElegivel(it)||(window.MUTA_WEB&&window.MUTA_WEB.leitura))return;it.apply=!!on;document.querySelectorAll('[data-au-sug]').forEach(function(x){if(Number(x.dataset.auSug)===k)x.checked=!!on;});atualizarPill();}
function especificar(id, v) { A.esp[id] = v; clearTimeout(A.tEsp); A.tEsp = setTimeout(function () { gravarEspecificacao(id); }, 1500); }
function especificarJa(id) { if (id in A.esp) { clearTimeout(A.tEsp); gravarEspecificacao(id); } }

/* 0.88.14 (pedido do gestor) · Leitura dos autos em três colunas — Origem (1º grau) › Tribunal (2º grau) › Agora — com data
   em todas as peças e os expedientes importantes ligados à decisão, ao recurso ou à resposta que os gerou (intimação, citação,
   publicação, ciência, decurso de prazo, até a peça seguinte); na faixa, só expedientes e movimentações importantes */
var LP_EXP = /intima|cita[çc][ãa]o|decorrid|ci[êe]ncia|publica|disponibiliza/i;
var LP_MOV = /distribu|julg|provimento|provid|negad|negou|deu |concedid|deferid|indeferid|homolog|proferid|decis|despacho|pauta|sess[ãa]o|retirad|adiad|tr[âa]nsit|baixa|sobrest|suspens|conclus|vista|remessa|remetid|devolvid|recebid[oa]s? (os autos|do)|declarad|extin|ac[óo]rd/i;
var LP_ORIG = { inicial: 1, contestacao: 1, replica: 1, sentenca: 1, laudo: 1, digitalizado: 1 };
var LP_MANIF = { peticao: 1, contrarrazoes: 1, apelacao: 1, adesivo: 1, ed: 1, agint: 1, agravo: 1, recurso: 1, parecer: 1, contestacao: 1, replica: 1, inicial: 1 };
function lpData(m, it) { var x = /(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2}))?/.exec(m); return x ? { data: x[1], hora: x[2] || '' } : { data: S(it.data), hora: S(it.hora) }; }
function lpExp(m, it) { var t = S(m), d = lpData(t, it), k, q = '';
  var dp = /decorrid[oa] (?:o )?prazo (?:de|para|do|da)\s+(.+?)(?:\s+em\s+\d|\s*$)/i.exec(t), pa = /\(([^)]{3,80})\)\s*$/.exec(t);
  if (/decorrid/i.test(t)) { k = 'dec'; q = dp ? dp[1] : ''; } else if (/ci[êe]ncia/i.test(t)) { k = 'cie'; q = pa ? pa[1] : ''; }
  else if (/publica|disponibiliza/i.test(t)) k = 'pub'; else if (/cita[çc]/i.test(t)) { k = 'cit'; q = pa ? pa[1] : ''; } else { k = 'int'; q = pa ? pa[1] : ''; }
  return { k: k, rot: { dec: 'prazo decorrido', cie: 'ciência', pub: 'publicação', cit: 'citação', int: 'intimação' }[k], parte: (function (x) { x = S(x).replace(/\s+/g, ' '); var sg = / - ([A-ZÀ-Ú0-9]{2,12})$/.exec(x); return (sg ? sg[1] : x).slice(0, 40); })(q), data: d.data, hora: d.hora, t: t }; }
/* situação dos expedientes de uma peça: decorrido o prazo de todos os intimados → "prazo decorrido"; senão, prazo em curso ou a conferir */
function lpSitu(E) { if (!E.length) return { k: 'tr', t: 'sem expediente na linha do tempo' };
  var dec = E.filter(function (e) { return e.k === 'dec'; }), ab = E.filter(function (e) { return e.k === 'int' || e.k === 'cit'; });
  if (dec.length && dec.length >= ab.length) return { k: 'ok', t: 'prazo decorrido em ' + dec[dec.length - 1].data };
  if (dec.length) return { k: 'pd', t: 'prazo decorrido para ' + dec.length + ' de ' + ab.length + ' intimados' };
  var u = E[E.length - 1]; return { k: 'pd', t: 'prazo em curso · ' + u.rot + ' em ' + u.data }; }
function leituraPainel() {
  if (!A.itens || !lidoDoProcesso() || sigBloq()) return null;
  var IT = A.itens.slice().reverse(), P = [], todosMov = [], todosExp = [];
  IT.forEach(function (it, s) {
    (it.docs || []).forEach(function (d, j) { if (j > 0) return; var c = categoria(d.tipo), memo = /memori/i.test(S(d.tipo) + ' ' + S(d.desc)), x = A.docs[d.id];
      if (!(PRINC[c.k] || memo || c.k === 'peticao' || c.k === 'despacho') || /^(intimacao|procuracao|custas)$/.test(c.k)) return;
      P.push({ s: s, id: S(d.id), rot: memo ? 'Memoriais' : c.rot, k: memo ? 'memoriais' : c.k, tipo: S(d.tipo), data: S(it.data), hora: S(it.hora), orig: !!S(d.origem) || !!LP_ORIG[c.k], lido: !!(x && x.estado === 'ok'), exp: [] }); });
    (it.movs || []).forEach(function (m) { var o = { t: S(m), data: S(it.data), hora: S(it.hora), s: s }; if (LP_EXP.test(m)) todosExp.push(Object.assign(o, { e: lpExp(m, it) })); else todosMov.push(o); }); });
  /* cada expediente fica com a última peça (decisão, recurso ou resposta) juntada até ele */
  todosExp.forEach(function (e) { var alvo = null; P.forEach(function (p) { if (p.s <= e.s && p.k !== 'peticao') alvo = p; }); if (alvo) alvo.exp.push(e.e); });
  P.forEach(function (p) { p.situ = lpSitu(p.exp); });
  var princ = P.filter(function (p) { return p.k !== 'peticao' && p.k !== 'despacho'; }), dec = P.filter(function (p) { return /^(sentenca|acordao|decisao|despacho)$/.test(p.k); });
  var man = P.filter(function (p) { return (LP_MANIF[p.k] || p.k === 'memoriais') && !/^(inicial|contestacao|replica)$/.test(p.k); }).slice(-3).reverse(), ultMov = todosMov.concat(todosExp).sort(function (a, b) { return b.s - a.s; })[0] || null;
  var movImp = todosMov.filter(function (m) { return LP_MOV.test(m.t) && !/^juntada/i.test(m.t); });
  return { origem: princ.filter(function (p) { return p.orig; }), tribunal: princ.filter(function (p) { return !p.orig; }),
    ultDecisao: dec[dec.length - 1] || null, manifestacoes: man, ultMov: ultMov,
    expedientes: todosExp.map(function (e) { return { t: e.t, data: e.data, hora: e.hora }; }).reverse(), movImp: movImp.map(function (m) { return { t: m.t, data: m.data, hora: m.hora }; }).reverse(),
    nMov: todosMov.length + todosExp.length };
}
document.addEventListener('muta:prontuario', function () { var c = cnjAtual(); if (A.cnj && c && Muta.chaveProcesso(A.cnj) !== Muta.chaveProcesso(c)) { A.sug = null; } });
window.MutaAutos = { baixarPeca: function (id) { var b = bloqueio(); return b || baixarPeca(id); }, baixarTudoJson: function () { return baixarTudo(); }, baixarTexto: baixarTexto, baixarPdf: baixarPdf, abrirOcr: abrirOcr, baixarLista: baixarLista, baixarTextoTudo: baixarTextoTudo, baixarPdfsTudo: baixarPdfsTudo, movimentos: function () { return lidoDoProcesso() ? movimentos() : []; }, leituraPainel: leituraPainel, /* 0.88.11/0.88.13: as peças principais da Leitura dos autos (sem procuração, custas e intimação), da mais antiga para a mais recente, cada uma com
    data, hora e os expedientes que a seguem na linha do tempo (intimação, publicação, ciência, decurso de prazo…) até a peça principal seguinte */
 pecasPrincipais: function () { if (!A.itens || !lidoDoProcesso() || sigBloq()) return []; var EXP = /EXPEDI|INTIMA|CITA[ÇC]|DECORRID|PUBLICAD|DISPONIBILIZAD|CI[ÊE]NCIA|PRAZO|CARTA|MANDADO|OF[ÍI]CIO|NOTIFICA/i, out = [], pend = [];
   A.itens.forEach(function (it) { (it.movs || []).forEach(function (m) { if (EXP.test(m)) pend.push({ t: S(m), data: S(it.data), hora: S(it.hora) }); });
     var ds = (it.docs || []).map(function (d, j) { var c = categoria(d.tipo); return { d: d, c: c, j: j }; }).filter(function (x) { return PRINC[x.c.k] && x.c.k !== 'intimacao' && x.c.k !== 'procuracao' && x.c.k !== 'custas' && x.j === 0; });
     ds.forEach(function (x, i) { var doc = A.docs[x.d.id]; out.push({ id: S(x.d.id), rot: x.c.rot, k: x.c.k, tipo: S(x.d.tipo), data: S(it.data), hora: S(it.hora), lido: !!(doc && doc.estado === 'ok'), exp: i === 0 ? pend.reverse() : [] }); if (i === 0) pend = []; }); });
   return out.reverse(); }, gruposLocalizados:function(){return coberturaLocalizada()||[];}, referenciasTempestividade:referenciasTempestividade, barra: function () { var tela = window.MutaPje && window.MutaPje.tela ? window.MutaPje.tela() : ''; if ((!A.itens || !lidoDoProcesso()) && !A.lendo && !A.fila && window.MutaGabinete && window.MutaGabinete.irAutos) return '<p class="au-aviso"><span>Autos ainda não lidos.</span> <button type="button" class="lnk" data-au-ir>Ler na aba Autos</button></p>'; if (!A.itens || !lidoDoProcesso()) return '<div class="bar au-bl rt-ler">' + botaoLer() + '<small class="muted">' + (tela === 'autos' ? 'Leia os autos para conferir.' : 'Abra os autos digitais no PJe.') + '</small></div>'; return '<div class="bar au-bl rt-ler">' + botaoLer() + '</div>' + htmlAuto(true); }, sugestoes: function () { if (!A.itens || !lidoDoProcesso()||sigBloq()||(SG()&&SG().sigiloso())) return []; if (!A.sug) calcular(); return A.sug || []; }, ler: ler, extrair: extrair, extrairPrincipais: extrairPrincipais, htmlDocs: htmlDocs, htmlSituacao: htmlSituacao, htmlConferencia: htmlConferencia, htmlPreencher: htmlPreencher, htmlLeitura: htmlLeitura, htmlLocalizados:htmlLocalizados, doProcesso: function () { return A.itens && lidoDoProcesso() ? { lista: lista(), todos: !!A.tudo } : null; },
  cobertura: function(){if(sigBloq()||SG()&&SG().sigiloso())return null;var ids=idsNaFicha(),g=GB(),real=lidoDoProcesso(),D=real?lista().filter(function(d){return !docBloq(d);}):[],stored=g.V&&g.V('origem','Autos - Documentos'),seen=new Set(D.map(function(d){return S(d.id);}));(Array.isArray(stored)?stored:[]).forEach(function(d){if(!d||!S(d.id)||seen.has(S(d.id))||docBloq(d))return;seen.add(S(d.id));D.push({id:S(d.id),tipo:S(d.documento),data:d.data,historico:true});});return D.map(function(d){var x=real&&!d.historico?A.docs[d.id]:null;return {id:d.id,tipo:d.tipo,desc:d.desc,data:d.data,historico:!!d.historico,naFicha:!!ids[d.id]||naFicha(d.id),texto:!!(x&&x.estado==='ok'),gravado:!!(real&&!d.historico&&A.gravados[d.id])};});}, docsDoGrupo: docsDoGrupo, selecionar: selecionar, abrirTexto: abrirTexto, gravarMarcados: gravarMarcados, gravarSozinho: gravarSozinho, marcados: marcados, htmlConferir: htmlConferir, htmlAuto: htmlAuto, preenchido: preenchido, autoLigado: autoLigado, autoLigar: autoLigar, autoPreencher: autoPreencher,
  clique: clique, marcarSugestao: marcarSugestao, especificar: especificar, especificarJa: especificarJa, lista: lista, alertas: alertas, md: md, estado: function () { return A; },
  /* para testes: carrega uma cronologia e textos sem o PJe */
  _carregar: function (r, textos) { A.itens = r.itens; A.idp = r.idp || ''; A.host = r.host || ''; A.cnj = r.numero || ''; A.em = Date.now(); A.docs = {}; A.gravados={}; A.sel={}; A.esp={}; Object.keys(textos || {}).forEach(function (id) { A.docs[id] = { estado: 'ok', texto: textos[id], fmt: 'html', pags: 0 }; }); A.sug = null; } };
})();
