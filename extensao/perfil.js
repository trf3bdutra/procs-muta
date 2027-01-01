/* HERO · perfil de uso (0.80.0)
   Quatro versões, pelo login do Ex Officio (api/login.js: gestor, desembargador, assessoria):
     desenvolvedor (gestor) · desembargador · assessor · servidor (os demais).
   Servidor e assessor usam a versão simples: no prontuário, Resumo, Autos e Triagem (sem Produção e Gerador);
   na barra, Prontuário, Produção (o Corretor só com a Conformidade), Repertório e Pauta; Diligências e Notificações ficam; nos Autos, sem escolher o que gravar: a leitura grava
   sozinha no acervo (autos.js › gravarSozinho). Desembargador e desenvolvedor seguem com a versão completa.
   O desenvolvedor pode ver como outro perfil: localStorage "hero-ver-como" = servidor | assessor | desembargador.
   Liberação: a versão simples só vale para quem está em apoio/acessos.json › perfis.versaoSimples ("*" = todos);
   fora da lista, servidor e assessor seguem com a versão completa. O desenvolvedor vê sempre, pelo "ver como". */
(function () {
  'use strict';
  var NIVEIS = ['servidor', 'assessor', 'desembargador', 'desenvolvedor'];
  var atual = '';
  function real() {
    var S = window.MutaSessao && MutaSessao.estado ? MutaSessao.estado() : null;
    if (!S || S.estado !== 'on') return '';
    if (S.gestor) return 'desenvolvedor';
    if (S.desembargador || S.perfil === 'desembargador') return 'desembargador';
    /* 0.81: o papel vem do cadastro da equipe (Coordenação › Equipe): Assessoria ou Equipe */
    if (S.assessoria || S.papel === 'Assessoria' || S.perfil === 'assessoria' || S.perfil === 'assessor') return 'assessor';
    return 'servidor';
  }
  function verComo() { try { var v = localStorage.getItem('hero-ver-como') || ''; return NIVEIS.indexOf(v) >= 0 ? v : ''; } catch (e) { return ''; } }
  /* Monitoramento: o desenvolvedor (salvo quando vê como outro perfil) e quem ele designar (api/acesso.js › monitoramento) */
  function monitor() { var S = window.MutaSessao && MutaSessao.estado ? MutaSessao.estado() : null; if (!S || S.estado !== 'on') return false; return (real() === 'desenvolvedor' && !verComo()) || !!S.monitoramento; }
  /* 1/1/2027 (pedido do gestor): servidores só com o Compendium e a HERO (apoio/acessos.json › soCompendio, pelo login). Sem atalhos para o
     Ex Officio (Controle de pauta, Triagem, Caput); a ficha completa abre no Compendium. O desenvolvedor vê assim no "ver como". */
  function soCompendio() { var S = window.MutaSessao && MutaSessao.estado ? MutaSessao.estado() : null; if (!S || S.estado !== 'on') return false; if (real() === 'desenvolvedor') return !!verComo(); return !!S.soCompendio; }
  function nivel() { var r = real(); return r === 'desenvolvedor' && verComo() ? verComo() : r; }
  function simples() {
    var n = nivel(); if (n !== 'servidor' && n !== 'assessor') return false;
    if (real() === 'desenvolvedor') return true;
    var S = window.MutaSessao && MutaSessao.estado ? MutaSessao.estado() : null; return !!(S && S.versaoSimples);
  }
  function rotular(id, novo) {
    var t = document.getElementById(id); if (!t) return;
    var b = t.querySelector('b'), sm = t.querySelector('small');
    if (b && !('orig' in b.dataset)) b.dataset.orig = b.textContent;
    if (sm && !('orig' in sm.dataset)) sm.dataset.orig = sm.textContent;
    if (b) b.textContent = novo ? novo[0] + ' ' : b.dataset.orig;
    if (sm) sm.textContent = novo ? novo[1] : sm.dataset.orig;
  }
  function aplicar() {
    var n = nivel() + (monitor() ? '+mon' : '') + (simples() ? '+s' : '') + (soCompendio() ? '+c' : ''); if (n === atual) return;
    atual = n; n = nivel();
    var h = document.documentElement;
    if (n) h.dataset.heroPerfil = n; else delete h.dataset.heroPerfil;
    if (simples()) h.dataset.heroSimples = '1'; else delete h.dataset.heroSimples;
    if (soCompendio()) h.dataset.heroSocomp = '1'; else delete h.dataset.heroSocomp;
    /* as abas da barra têm regras próprias de exibição: o estilo em linha com !important vence todas */
    /* o Corretor vira "Produção" e mostra só a Conformidade da minuta (acórdão ou monocrática) */
    rotular('tab-min', h.dataset.heroSimples ? ['Produção', 'Conformidade da minuta'] : null);
    var tit = document.querySelector('#panel-min .hero-v53-page-title'); if (tit) { if (!tit.dataset.orig) tit.dataset.orig = tit.textContent; tit.textContent = h.dataset.heroSimples ? 'Produção' : tit.dataset.orig; }
    var conf = document.getElementById('min-conf'); if (conf && h.dataset.heroSimples) { conf.open = true; conf.dataset.aberto = '1'; }
    var tm = document.getElementById('tab-mon'); if (tm) tm.hidden = !monitor();
    try { if (window.chrome && chrome.storage) chrome.storage.local.set({ 'muta-monitor': monitor() }); } catch (e) {}
    var aberta = document.querySelector('.nav [role=tab][aria-selected=true]');
    if (h.dataset.heroSimples && aberta && false && window.MutaAbas) window.MutaAbas.ir('pront');
    try { document.dispatchEvent(new Event('hero:perfil')); } catch (e) {}
  }
  window.MutaPerfil = {
    nivel: nivel, real: real,
    monitor: monitor,
    soCompendio: soCompendio,
    simples: simples,
    /* rótulo igual ao da Coordenação › Equipe */
    rotulo: function () { return { desenvolvedor: 'Desenvolvedor', desembargador: 'Desembargador', assessor: 'Assessoria', servidor: 'Equipe' }[nivel()] || ''; },
    corrige: function () { var S = window.MutaSessao && MutaSessao.estado ? MutaSessao.estado() : null; return !!(S && S.corrige); },
    verComo: function (v) { try { if (v && NIVEIS.indexOf(v) >= 0) localStorage.setItem('hero-ver-como', v); else localStorage.removeItem('hero-ver-como'); } catch (e) {} aplicar(); }
  };
  if (window.MutaSessao && MutaSessao.ouvir) MutaSessao.ouvir(aplicar);
  aplicar();
})();
