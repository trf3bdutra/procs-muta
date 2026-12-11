/* Muta · aba Parágrafos-padrão (0.11)
   O banco de parágrafos-padrão do gabinete (modelos/paragrafos.json, no pacote /extensao/dados/base.json.gz), pesquisável
   por palavras e por categoria. "Copiar" leva o texto para colar no editor do PJe; as vagas ({…}) ficam marcadas para
   preencher. A busca roda no navegador. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var FT = window.MutaFontes, caixa = $('par-app');
var P = { q: '', cat: '', modo:'todos', erro: '', lista: null, abertos: {} };
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function N(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function aberta() { var p = $('panel-par'); return p && !p.hidden; }
/* vagas: {nome} ou {nome|ROTULO}: aparecem destacadas; o texto copiado mantém a marca para preencher */
function comVagas(t) { return esc(t).replace(/\{([^{}|]*)(?:\|([^{}]*))?\}/g, function (m, a, b) { return '<mark class="pp-v" title="' + esc(a) + '">' + esc(b || a) + '</mark>'; }); }
function paraCopiar(t) { return String(t).replace(/\{([^{}|]*)(?:\|([^{}]*))?\}/g, function (m, a, b) { return '[' + (b || a).toUpperCase() + ']'; }); }
function carregar() {
  if (P.lista || P.erro) return Promise.resolve();
  return FT.base().then(function (d) { P.lista = (d.paragrafos || []).slice(); }, function (e) { P.erro = 'Não foi possível baixar os parágrafos-padrão: ' + e.message; });
}
function filtrados() {
  var t = N(P.q).split(/\s+/).filter(Boolean);
  var L=(P.lista || []).filter(function (p) {
    if (P.cat && p.cat.split(' › ')[0] !== P.cat) return false;
    if (!t.length) return true;
    var h = N(p.cat + ' ' + p.titulo + ' ' + p.texto);
    return window.MutaEmentario&&window.MutaEmentario.matches?window.MutaEmentario.matches(P.q,h):t.every(function (w) { return h.indexOf(w) >= 0; });
  });
  return FT.rank(L,P.modo,function(p){return [p.cat,p.titulo,p.texto].join(' ');},P.q);
}
function render() {
  if (!caixa || !aberta()) return;
  if (P.erro) { caixa.innerHTML = '<div class="err-box">' + esc(P.erro) + '</div>'; return; }
  if (!P.lista) { caixa.innerHTML = '<div class="empty">Baixando os parágrafos-padrão do gabinete…</div>'; return; }
  var cats = []; P.lista.forEach(function (p) { var c = p.cat.split(' › ')[0]; if (cats.indexOf(c) < 0) cats.push(c); });
  var L = filtrados(), foco = document.activeElement && document.activeElement.id === 'pp-q';
  var grupos = {}, ordem = [];
  L.forEach(function (p) { if (!grupos[p.cat]) { grupos[p.cat] = []; ordem.push(p.cat); } grupos[p.cat].push(p); });
  caixa.innerHTML = '<div class="acv-faixa hero-rep-search"><div class="hero-rep-search-head"><span class="hero-rep-search-kicker">Pesquisa e visualização</span><small>Parágrafos-padrão</small></div><form class="acv-form" data-pp-form role="search"><div class="af-l hero-rep-query"><input type="search" id="pp-q" placeholder="Buscar: honorários, gratuidade, tempestividade…" value="' + esc(P.q) + '"><button type="submit" class="tu-b" data-pp-search title="Buscar" aria-label="Buscar"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button><button type="button" class="tu-b" data-pp-clear title="Limpar a busca" aria-label="Limpar">×</button></div>' +
    '<div class="af-l hero-rep-filters"><select id="pp-cat" title="Filtrar por categoria"><option value="">Todas as categorias</option>' + cats.map(function (c) { return '<option' + (c === P.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div></form>' +
    FT.scopeHTML(P.modo)+'<p class="muted pp-n">' + L.length + ' de ' + P.lista.length + ' parágrafos · as partes destacadas são vagas a preencher</p></div>' +
    ordem.map(function (c) {
      return '<h4 class="tr-g">' + esc(c) + ' <small class="muted">' + grupos[c].length + '</small></h4>' + grupos[c].map(function (p) {
        return '<article class="pp-i hero-rep-card hero-rep-para" data-pp-id="'+esc(p.id)+'"><div class="pp-h hero-rep-card-head"><b>' + esc(p.titulo) + '</b><span class="pp-ac"><button type="button" class="btn solid sm" data-ins="' + esc(p.id) + '" title="Inserir no editor do PJe, na posição do cursor">Inserir</button><button type="button" class="btn line sm" data-cp="' + esc(p.id) + '">Copiar</button></span></div><p class="hero-rep-preview">'+esc(String(p.texto||'').slice(0,180))+(String(p.texto||'').length>180?'…':'')+'</p><details class="hero-rep-details hero-cortex-reading"><summary>Ver conteúdo</summary><p class="pp-t hero-cortex-sheet" lang="pt-BR">' + comVagas(p.texto) + '</p></details></article>';
      }).join('');
    }).join('') + (L.length ? '' : '<div class="empty">Nenhum parágrafo com esses termos.</div>');
  caixa.querySelectorAll('[data-pp-id]').forEach(function(c){var x=L.find(function(p){return String(p.id)===c.dataset.ppId;});if(x)c.querySelector('.pp-ac').append(FT.botaoMaterial({tipo:'Parágrafo',id:x.id,titulo:x.titulo,texto:paraCopiar(x.texto)}));});FT.pintarTabs();
  if (foco) { var q = $('pp-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
var tq = 0;
if (caixa) {
  caixa.addEventListener('submit',function(e){if(!e.target.matches('[data-pp-form]'))return;e.preventDefault();clearTimeout(tq);P.q=$('pp-q').value;FT.atualizarPesquisa({q:P.q});render();});
  caixa.addEventListener('input', function (e) { if (e.target.id !== 'pp-q') return; clearTimeout(tq); tq = setTimeout(function () { P.q = e.target.value;FT.atualizarPesquisa({q:P.q}); render(); }, 250); });
  caixa.addEventListener('change', function (e) { if(e.target.hasAttribute('data-rep-scope')){P.modo=e.target.value;FT.atualizarPesquisa({modo:P.modo});render();return;} if (e.target.id === 'pp-cat') { P.cat = e.target.value; render(); } });
  caixa.addEventListener('click', function (e) {
    if(e.target.closest('[data-pp-clear]')){clearTimeout(tq);P.q='';FT.atualizarPesquisa({q:P.q});render();return;}
    if(e.target.closest('[data-rep-read]')){FT.lerEditor().then(render,function(err){var b=e.target.closest('[data-rep-read]');if(b)b.title=err.message;});return;}
    var bi = e.target.closest('[data-ins]');
    if (bi) {
      var pi = (P.lista || []).filter(function (x) { return x.id === bi.dataset.ins; })[0]; if (!pi || !window.MutaPje || !window.MutaPje.inserir) return;
      var tx = paraCopiar(pi.texto), html = tx.split(/\n+/).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
      bi.disabled = true; bi.textContent = 'Inserindo…';
      window.MutaPje.inserir(html, tx).then(function (r) { bi.textContent = 'Inserido ' + (r.onde || ''); }, function (er) { bi.textContent = 'Copiado'; bi.title = er.message; })
        .then(function () { setTimeout(function () { bi.disabled = false; bi.textContent = 'Inserir'; }, 1800); });
      return;
    }
    var b = e.target.closest('[data-cp]'); if (!b) return;
    var p = (P.lista || []).filter(function (x) { return x.id === b.dataset.cp; })[0]; if (!p) return;
    (navigator.clipboard ? navigator.clipboard.writeText(paraCopiar(p.texto)) : Promise.reject()).then(function () { b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar'; }, 1200); }, function () {});
  });
}
window.MutaParagrafos = { abrir: function () {var s=FT.estadoPesquisa();P.q=s.q;P.modo=s.modo;render(); carregar().then(render); } };
})();
