/* 0.77.61 · ajustes visuais da análise de 30/11/2026 (só apresentação; nada grava nem muda permissões):
   altura real do cabeçalho em --h53-topo (o cartão fixo não se esconde sob ele); no Resumo, Encaminhamento e Indexação
   na linha dos dias na tarefa e sem o rótulo da fase (as Etapas já mostram a atual); datas ISO exibidas como dd/mm/aaaa;
   bloco "Caso" do Resumo começa recolhido (a edição segue na Triagem e no próprio bloco); atalho do Gerador para o Encaminhamento. */
(function(){
 var VIS={caso:null};
 function medirTopo(){var t=document.getElementById('topo-u');if(!t||document.body.classList.contains('muta-web'))return;var h=Math.round(t.getBoundingClientRect().height);if(h>0)document.documentElement.style.setProperty('--h53-topo',h+'px');}
 try{var ro=new ResizeObserver(medirTopo);var obs=function(){var t=document.getElementById('topo-u');if(t)ro.observe(t);};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',obs);else obs();}catch(e){}
 window.addEventListener('resize',medirTopo);
 var ISO=/\b(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?(?![\d-])/g;
 function br(m,a,me,d,t){if(t){var x=new Date(m);if(!isNaN(x))return x.toLocaleDateString('pt-BR');}return d+'/'+me+'/'+a;}
 function datas(raiz){if(!raiz)return;var w=document.createTreeWalker(raiz,NodeFilter.SHOW_TEXT,{acceptNode:function(n){var p=n.parentElement;if(!p||p.closest('textarea,input,select,option,[contenteditable],pre,code,script,style,.mono'))return NodeFilter.FILTER_REJECT;ISO.lastIndex=0;return ISO.test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;}}),L=[];
  while(w.nextNode())L.push(w.currentNode);L.forEach(function(n){ISO.lastIndex=0;n.nodeValue=n.nodeValue.replace(ISO,br);});}
 function visual(){
  medirTopo();
  var top=caixa.querySelector('.hero-top-page .pm-top'),cmds=caixa.querySelector('.hero-pront-commands');
  var resumo=!!caixa.querySelector('.hero-main-tabs [data-rot="res"][aria-selected="true"]');
  if(top){var f=top.querySelector('.pm-fase');if(f)f.hidden=true;if(resumo&&cmds&&cmds.parentNode!==top){cmds.classList.add('pv-cmds-topo');top.append(cmds);}}
  var caso=caixa.querySelector('.hero-case-standard>details.hero-case-block:not(.hero-case-annotations)');
  if(caso){caso.open=VIS.caso===true;if(!caso.__pv){caso.__pv=1;caso.addEventListener('toggle',function(){VIS.caso=caso.open;});}}
  datas(caixa.querySelector('.hero-top-pages'));datas(caixa.querySelector('.gbody'));
 }
 var _hopV=heroOrganizarProntuario;
 heroOrganizarProntuario=function(){var r=_hopV.apply(this,arguments);try{visual();}catch(e){if(window.console)console.warn('[visual]',e);}return r;};
 document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-pv-abrir-enc]');if(!t)return;e.preventDefault();var b=caixa.querySelector('.hero-pront-command[data-hero-dialog-open="enc"]');if(b)b.click();},true);
})();
