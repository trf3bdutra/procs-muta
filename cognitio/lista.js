/* Cognitio · Nova lista de trabalho.
   Versão simples de "criar sessão": monta uma lista de trabalho própria, para quem tem login do Office.
   Não é pauta oficial: não grava em acervo/sessoes/, não associa sessão e não designa servidor nem corretor.
   Grava uma coleção em acervo/lotes/<id>.json por POST /api/painel?lote=1 {acao:'criar-lista'} (ver _lote.js).
   Módulo à parte, com nó próprio: não altera nem disputa nenhum elemento da página. */
(function (W, D) {
  'use strict';
  if (W.CognitioLista) return;

  var CNJ = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
  var ID = /^[a-z0-9-]{1,40}$/;
  var RESERVADO = /^(pauta-|monocratica$|interlocutoria$|despacho$)/;
  var MAX = 600;

  var CSS = '' +
    '.cglx-b{display:inline-flex;align-items:center;gap:7px;border:1px solid #c8c3b6;background:#fff;color:#1c3344;' +
    'font:600 12px Figtree,"Segoe UI",system-ui,sans-serif;padding:6px 11px;border-radius:5px;cursor:pointer}' +
    '.cglx-b:hover{background:#f3f1e8;border-color:#1b5878}' +
    '.cglx-b:focus-visible{outline:2px solid #a57829;outline-offset:2px}' +
    '.cglx-dlg{border:1px solid #ded9cc;border-radius:8px;padding:0;max-width:560px;width:calc(100vw - 32px);' +
    'background:#fbfaf5;color:#1c3344;font:14px Figtree,"Segoe UI",system-ui,sans-serif}' +
    '.cglx-dlg::backdrop{background:rgba(16,34,46,.42)}' +
    '.cglx-hd{padding:14px 18px 12px;border-bottom:1px solid #ded9cc}' +
    '.cglx-ey{font:400 9.5px SFMono-Regular,Consolas,ui-monospace,monospace;letter-spacing:.18em;' +
    'text-transform:uppercase;color:#5d6b72}' +
    '.cglx-hd h2{margin:3px 0 0;font-size:20px;font-weight:650;letter-spacing:-.02em;color:#1c3344}' +
    '.cglx-hd p{margin:6px 0 0;font-size:12.5px;line-height:1.5;color:#5d6b72}' +
    '.cglx-bd{padding:14px 18px 4px}' +
    '.cglx-f{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}' +
    '.cglx-f>span{font:400 9.5px SFMono-Regular,Consolas,ui-monospace,monospace;letter-spacing:.1em;' +
    'text-transform:uppercase;color:#5d6b72}' +
    '.cglx-f input,.cglx-f textarea{box-sizing:border-box;width:100%;border:1px solid #c8c3b6;background:#fff;' +
    'font:400 13px Figtree,"Segoe UI",system-ui,sans-serif;padding:7px 8px;color:#1c3344;border-radius:5px}' +
    '.cglx-f textarea{resize:vertical;min-height:112px;line-height:1.5;' +
    'font-family:SFMono-Regular,Consolas,ui-monospace,monospace;font-size:12px}' +
    '.cglx-f small{font-size:11px;color:#5d6b72;line-height:1.45}' +
    '.cglx-ct{font:400 11.5px SFMono-Regular,Consolas,ui-monospace,monospace;color:#1b5878}' +
    '.cglx-ct b{color:#9a3d2e}' +
    '.cglx-msg{margin:0 0 12px;padding:8px 10px;border-left:3px solid #9a3d2e;background:#fdf3f1;' +
    'font-size:12.5px;line-height:1.45;color:#7a3023}' +
    '.cglx-ok{border-left-color:#1f8a70;background:#f0f8f5;color:#16614f}' +
    '.cglx-ft{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:center;' +
    'padding:12px 18px 14px;border-top:1px solid #ded9cc}' +
    '.cglx-ft .cglx-sp{flex:1 1 auto}' +
    '.cglx-ft button{border:1px solid #c8c3b6;background:#fff;color:#1c3344;' +
    'font:600 12.5px Figtree,"Segoe UI",system-ui,sans-serif;padding:7px 13px;border-radius:5px;cursor:pointer}' +
    '.cglx-ft button.cglx-p{background:#1b5878;border-color:#1b5878;color:#fff}' +
    '.cglx-ft button:disabled{background:#f3f1e8;border-color:#ded9cc;color:#8a8d86;cursor:default}';

  function estilo() {
    if (D.getElementById('cglx-css')) return;
    var s = D.createElement('style');
    s.id = 'cglx-css';
    s.textContent = CSS;
    D.head.appendChild(s);
  }

  /* aceita número formatado ou 20 dígitos colados; devolve o formato que o servidor exige */
  function normaliza(linha) {
    var t = String(linha || '').trim();
    if (!t) return null;
    if (CNJ.test(t)) return t;
    var d = t.replace(/\D/g, '');
    if (d.length !== 20) return null;
    var f = d.slice(0, 7) + '-' + d.slice(7, 9) + '.' + d.slice(9, 13) + '.' + d.slice(13, 14) +
      '.' + d.slice(14, 16) + '.' + d.slice(16, 20);
    return CNJ.test(f) ? f : null;
  }

  /* uma linha por processo: aproveita o primeiro número válido da linha, para aceitar colagem com colunas extras */
  function processos(txt) {
    var bons = [], ruins = [], repetidos = 0, vistos = {};
    String(txt || '').split(/\r?\n/).forEach(function (linha) {
      var t = String(linha).trim();
      if (!t) return;
      var n = null;
      t.split(/[\s;,|]+/).some(function (p) { n = normaliza(p); return !!n; });
      if (!n) { ruins.push(t); return; }
      if (vistos[n]) { repetidos++; return; }
      vistos[n] = 1;
      bons.push(n);
    });
    return { bons: bons, ruins: ruins, repetidos: repetidos };
  }

  function slug(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
      .replace(/-+$/, '');
  }

  function podeCriarLista(s) {
    return !!(s && !s.leitura && typeof s.usuario === 'string' && s.usuario.trim());
  }

  function dialogo(sessao) {
    estilo();
    var dlg = D.createElement('dialog');
    dlg.className = 'cglx-dlg';
    dlg.innerHTML =
      '<form method="dialog">' +
      '<div class="cglx-hd"><div class="cglx-ey">Cognitio</div><h2>Nova lista de trabalho</h2>' +
      '<p>Reúne processos numa lista sua, para organizar o trabalho. Não é pauta oficial: ' +
      'não entra na sessão, não designa servidor nem corretor.</p></div>' +
      '<div class="cglx-bd">' +
      '<div class="cglx-msg" id="cglx-msg" hidden></div>' +
      '<label class="cglx-f"><span>Título</span>' +
      '<input id="cglx-tit" maxlength="80" autocomplete="off" placeholder="Previdenciário · conferir tempestividade"></label>' +
      '<label class="cglx-f"><span>Identificador</span>' +
      '<input id="cglx-id" maxlength="40" autocomplete="off" spellcheck="false">' +
      '<small>Letras, números e hífen. É o nome do arquivo da lista; não pode repetir uma lista que já existe.</small></label>' +
      '<label class="cglx-f"><span>Descrição (opcional)</span>' +
      '<input id="cglx-desc" maxlength="300" autocomplete="off"></label>' +
      '<label class="cglx-f"><span>Processos</span>' +
      '<textarea id="cglx-procs" spellcheck="false" placeholder="Um número por linha. Aceita 5001234-55.2025.4.03.6000 ou só os 20 dígitos."></textarea>' +
      '<small class="cglx-ct" id="cglx-ct">Nenhum processo ainda.</small></label>' +
      '</div>' +
      '<div class="cglx-ft"><span class="cglx-sp"></span>' +
      '<button type="button" id="cglx-cancel">Cancelar</button>' +
      '<button type="button" class="cglx-p" id="cglx-criar" disabled>Criar lista</button></div>' +
      '</form>';
    D.body.appendChild(dlg);

    var tit = dlg.querySelector('#cglx-tit'), idf = dlg.querySelector('#cglx-id');
    var desc = dlg.querySelector('#cglx-desc'), txt = dlg.querySelector('#cglx-procs');
    var ct = dlg.querySelector('#cglx-ct'), msg = dlg.querySelector('#cglx-msg');
    var criar = dlg.querySelector('#cglx-criar'), cancel = dlg.querySelector('#cglx-cancel');
    var idManual = false, enviando = false;

    function aviso(texto, bom) {
      msg.textContent = texto || '';
      msg.hidden = !texto;
      msg.className = 'cglx-msg' + (bom ? ' cglx-ok' : '');
    }

    function revisa() {
      var r = processos(txt.value);
      /* só números entram no HTML; o texto das linhas recusadas nunca é inserido */
      if (!r.bons.length && !r.ruins.length) ct.textContent = 'Nenhum processo ainda.';
      else ct.innerHTML = r.bons.length + (r.bons.length === 1 ? ' processo' : ' processos') +
        (r.repetidos ? ' · ' + r.repetidos + ' repetido' + (r.repetidos === 1 ? '' : 's') + ', contado uma vez' : '') +
        (r.ruins.length ? ' · <b>' + r.ruins.length + ' linha' + (r.ruins.length === 1 ? '' : 's') +
          ' sem número de processo</b>' : '') +
        (r.bons.length > MAX ? ' · <b>máximo de ' + MAX + '</b>' : '');
      var id = idf.value.trim().toLowerCase();
      criar.disabled = enviando || !tit.value.trim() || !r.bons.length || r.bons.length > MAX ||
        !ID.test(id) || RESERVADO.test(id);
      return r;
    }

    tit.addEventListener('input', function () {
      if (!idManual) idf.value = slug(tit.value);
      revisa();
    });
    idf.addEventListener('input', function () {
      idManual = true;
      idf.value = idf.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
      revisa();
    });
    txt.addEventListener('input', revisa);

    cancel.addEventListener('click', function () { dlg.close(); dlg.remove(); });
    dlg.addEventListener('cancel', function () { dlg.remove(); });

    criar.addEventListener('click', async function () {
      var r = revisa();
      var id = idf.value.trim().toLowerCase();
      if (criar.disabled) return;
      if (RESERVADO.test(id)) { aviso('Esse identificador é reservado à pauta oficial. Escolha outro.'); return; }
      enviando = true; criar.disabled = true; cancel.disabled = true;
      aviso('Criando a lista…', true);
      try {
        var resp = await fetch('/api/painel?lote=1', {
          method: 'POST', credentials: 'same-origin', cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            acao: 'criar-lista', id: id, titulo: tit.value.trim(),
            descricao: desc.value.trim(), origem: 'cognitio', tipo: 'avulso',
            itens: r.bons.map(function (p) { return { processo: p }; })
          })
        });
        var j = {};
        try { j = await resp.json(); } catch (e) {}
        if (!resp.ok) throw new Error(j.erro || j.message || 'HTTP ' + resp.status);
        aviso('Lista "' + id + '" criada com ' + (j.total != null ? j.total : r.bons.length) +
          ' processo(s). Ela aparece no seletor de coleções.', true);
        criar.textContent = 'Criada';
        cancel.disabled = false;
        cancel.textContent = 'Fechar';
      } catch (e) {
        aviso('Não foi possível criar a lista: ' + e.message);
        enviando = false; cancel.disabled = false; revisa();
      }
    });

    dlg.showModal();
    tit.focus();
    return dlg;
  }

  function botao(sessao) {
    estilo();
    var b = D.createElement('button');
    b.type = 'button';
    b.id = 'cglx-abrir';
    b.className = 'cglx-b';
    b.textContent = 'Nova lista';
    b.title = 'Criar uma lista de trabalho (não é pauta oficial)';
    b.addEventListener('click', function () { dialogo(sessao); });
    var host = D.querySelector('#estado') || D.querySelector('header#top');
    if (!host) return null;
    host.appendChild(b);
    return b;
  }

  async function iniciar() {
    if (D.getElementById('cglx-abrir')) return;
    var A = W.CognitioAuth;
    if (!A || !A.lerSessao) return;
    var s = null;
    try { s = await A.lerSessao(); } catch (e) { return; }
    if (!podeCriarLista(s)) return;
    botao(s);
  }

  W.CognitioLista = { iniciar: iniciar, podeCriarLista: podeCriarLista, processos: processos, slug: slug };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(typeof window !== 'undefined' ? window : globalThis,
   typeof document !== 'undefined' ? document : null);
