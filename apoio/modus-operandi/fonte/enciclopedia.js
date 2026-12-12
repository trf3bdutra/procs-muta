/* ================= ENCICLOPÉDIA (versão avançada): cinco blocos — Operacional, Repertório jurisprudencial, Repertório legislativo e normativo, Competência e imparcialidade, Referências jurídicas =================
   12/12/2026: unificada com as antigas Referências do Amicus na organização delas (GRUPOS), com navegação sempre à vista (#enc-nav), Checklists e Metas como seções e busca em toda a Enciclopédia.
   Desde 11/12/2026 absorve as antigas Referências do Amicus (/amicus/): mapa de tarefas, caixas por fase da rotina, metas do CNJ,
   cadastro de impedimentos e suspeições, artigos do Regimento no dia a dia e assentos. Tudo chega pelo /api/compendio (acesso avançado). */
(function(){
  var raiz=document.getElementById('v-enc');if(!raiz)return;
  var ED=null,ES={s:'mapa',chk:'apc',gq:'',via:'apc',ato:'',guia:'sag',fase:'',est:'',mg:'',lg:'',cmp:[],modo:'ficha',q:{}};
  var CK={};try{CK=JSON.parse(localStorage.getItem('vdm-enc-ck')||'{}');}catch(e){}
  function salvaCk(){try{localStorage.setItem('vdm-enc-ck',JSON.stringify(CK));}catch(e){}}
  function e(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function nq(s){return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();}
  function semTag(s){return String(s||'').replace(/<[^>]+>/g,' ');}
  function $e(s){return raiz.querySelector(s);}
  var EXT=null,ERRO='';
  function dados(){if(!ED){var el=document.getElementById('enc-dados');if(el){try{ED=JSON.parse(el.textContent);}catch(x){ED={};}}else if(EXT){ED=EXT;}else return {};
    ED.viaId={};(ED.vias||[]).forEach(function(v){ED.viaId[v.id]=v;});ED.guiaId={};(ED.guias||[]).forEach(function(g){ED.guiaId[g.id]=g;});
    ED.faseId={};(ED.fases||[]).forEach(function(f){ED.faseId[f.id]=f;});ED.cxId={};(ED.caixas||[]).forEach(function(c){ED.cxId[c.id]=c;});}return ED;}
  var SUBS=[['mapa','Mapa de tarefas'],['rotina','Rotina do gabinete'],['checks','Checklists'],['pje','Caixas e fluxos do PJe'],['metas','Metas do CNJ'],['padroes','Padrões decisórios'],['reg','Regimento'],['comp','Competência'],['vias','Recursos'],['qual','Qual via?'],['guias','Guias práticos'],['mat','Matérias'],['lex','Léxico'],['busca','Busca geral']];
  /* 12/12/2026 (pedido do gestor): Enciclopédia e antigas Referências do Amicus numa só, na organização das Referências — cinco blocos, cada um com as suas seções,
     navegação sempre à vista no alto (#enc-nav) e busca em toda a Enciclopédia. Entradas com '@' abrem fora: Enunciados (aba do Compendium), Amicus (julgados da Turma) e o texto integral do Regimento (Repertório). */
  var GRUPOS=[['op','Operacional','Fluxos, rotinas, checklists e tarefas do PJe',['mapa','rotina','checks','pje','metas']],
    ['jur','Repertório jurisprudencial','Padrões do Relator, julgados da Turma, temas e súmulas',['padroes','@temas','@amicus']],
    ['norm','Repertório legislativo e normativo','Regimento Interno, ritos regimentais e assentos',['reg','@regtxt']],
    ['imp','Competência e imparcialidade','Impedimentos, suspeições e competência da Turma',['comp']],
    ['ref','Referências jurídicas','Recursos, temas processuais, matérias e léxico',['vias','qual','guias','mat','lex']]];
  var EXTS={'@temas':['Enunciados','Temas e súmulas, na aba Enunciados do Compendium'],'@amicus':['Amicus','Julgados da Turma Regional de MS, em página própria'],'@regtxt':['Texto integral do Regimento','Com busca, estrutura e notas, no Repertório']};
  var NOME={};SUBS.forEach(function(x){NOME[x[0]]=x[1];});
  var GULT={};try{GULT=JSON.parse(localStorage.getItem('vdm-enc-gult')||'{}');}catch(x){}
  function grupoDe(s){for(var i=0;i<GRUPOS.length;i++)if(GRUPOS[i][3].indexOf(s)>=0)return GRUPOS[i];return null;}
  function q(){return nq(ES.q[ES.s]||'');}
  function casa(txt){var t=q();if(!t)return true;var n=nq(semTag(txt));return t.split(/\s+/).every(function(w){return n.indexOf(w)>=0;});}
  function fluxo(id){var s=(dados().fluxogramas||{})[id];return s?'<div class="enc-flow" role="img" aria-label="Fluxograma">'+s+'</div>':'';}
  function comFluxos(h){return String(h||'').replace(/<div class="enc-flow" data-flow="(\w+)"><\/div>/g,function(m,id){return fluxo(id);});}
  function ckHtml(h,pref){var i=0;return String(h||'').replace(/<input type="checkbox">/g,function(){var k=pref+':'+(i++);return '<input type="checkbox" data-eck="'+e(k)+'"'+(CK[k]?' checked':'')+'>';});}
  function html(h,pref){return '<div class="enc-html">'+ckHtml(comFluxos(h),pref)+'</div>';}
  function lnk(tipo,id,txt){return '<button class="enc-lk" data-ego="'+tipo+':'+e(id)+'">'+e(txt)+'</button>';}
  function alvo(l){var D=dados();
    if(l.tk&&D.cxId[l.tk])return lnk('pje',l.tk,'Caixa · '+D.cxId[l.tk].nome);
    if(l.rot&&D.faseId[l.rot])return lnk('rotina',l.rot,'Rotina · '+D.faseId[l.rot].t);
    if(l.sc&&D.guiaId[l.sc])return lnk('guias',l.sc,'Guia · '+D.guiaId[l.sc].t);
    if(l.ficha&&D.viaId[l.ficha])return lnk('vias',l.ficha,'Recurso · '+D.viaId[l.ficha].nome);return '';}
  function vazio(t){return '<p class="empty">'+e(t||'Nada encontrado para a busca.')+'</p>';}
  function cab(t,s){return '<div class="enc-cab"><h2>'+t+'</h2>'+(s?'<p class="meta">'+s+'</p>':'')+'</div>';}

  /* ---------- Recursos ---------- */
  function viaTxt(v){return [v.nome,v.kw,v.base,v.prazo,v.contra,v.orgao,v.sust,(v.ess||[]).join(' '),v.atn,(v.rot||[]).map(function(g){return g.t+' '+g.i.join(' ');}).join(' ')].join(' ');}
  function asideVias(){var D=dados(),h='<div class="lab" style="margin-top:0">Vista</div><div class="seg"><button data-emodo="ficha" aria-pressed="'+(ES.modo==='ficha')+'">Ficha</button><button data-emodo="quadro" aria-pressed="'+(ES.modo==='quadro')+'">Quadro</button><button data-emodo="cmp" aria-pressed="'+(ES.modo==='cmp')+'">Comparar'+(ES.cmp.length?' ('+ES.cmp.length+')':'')+'</button></div>';
    Object.keys(D.familias||{}).forEach(function(f){var L=D.vias.filter(function(v){return v.fam===f&&casa(viaTxt(v));});if(!L.length)return;
      h+='<div class="lab">'+e(D.familias[f].n)+' <small>'+e(D.familias[f].s)+'</small></div>'+L.map(function(v){return '<button class="enc-it'+(ES.via===v.id&&ES.modo==='ficha'?' on':'')+'" data-evia="'+v.id+'"><b>'+e(v.nome)+'</b><span>'+e(v.badge)+'</span></button>';}).join('');});
    return h;}
  function ficha(v){var D=dados();
    var h='<article class="enc-ficha"><div class="enc-fh"><div><span class="enc-k">'+e((D.familias[v.fam]||{}).n||'')+'</span><h2>'+e(v.nome)+'</h2></div><div class="enc-fa"><span class="enc-badge">'+e(v.badge)+'</span><button class="e-mini" data-ecmp="'+v.id+'">'+(ES.cmp.indexOf(v.id)>=0?'Tirar da comparação':'Comparar')+'</button></div></div>';
    h+='<div class="enc-facts">'+[['Cabe contra',v.contra],['Prazo',v.prazo],['Órgão julgador',v.orgao],['Sustentação oral',v.sust],['Base normativa',v.base]].map(function(x){return '<div><span>'+x[0]+'</span><b>'+e(x[1])+'</b></div>';}).join('')+'</div>';
    h+='<h3 class="enc-h">Essencial</h3><ul class="enc-ul">'+(v.ess||[]).map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul>';
    if(v.atn)h+='<div class="enc-atn">'+v.atn+'</div>';
    if((v.rot||[]).length)h+='<h3 class="enc-h">Rotina do gabinete <small>marque enquanto trabalha · a mesma lista dos Checklists</small></h3>'+rotHtml(v);
    h+='<h3 class="enc-h">Fluxo</h3>'+fluxo(v.fluxo);
    if((v.sc||[]).length)h+='<h3 class="enc-h">Guias relacionados</h3><div class="enc-lks">'+v.sc.map(function(s){return alvo({sc:s});}).join('')+'</div>';
    return h+'</article>';}
  function rotHtml(v){return '<div class="enc-rot">'+(v.rot||[]).map(function(g,gi){var feitos=g.i.filter(function(x,ii){return CK['via:'+v.id+':'+gi+':'+ii];}).length;
      return '<div class="enc-grp"><h4>'+e(g.t)+'<small>'+feitos+'/'+g.i.length+'</small></h4>'+g.i.map(function(x,ii){var k='via:'+v.id+':'+gi+':'+ii;return '<label class="enc-chk'+(CK[k]?' on':'')+'"><input type="checkbox" data-eck="'+k+'"'+(CK[k]?' checked':'')+'><span>'+x+'</span></label>';}).join('')+'</div>';}).join('')+'</div><button class="e-mini" data-eckclr="via:'+v.id+':">Desmarcar a rotina</button>';}
  function rotProg(v){var t=0,f=0;(v.rot||[]).forEach(function(g,gi){g.i.forEach(function(x,ii){t++;if(CK['via:'+v.id+':'+gi+':'+ii])f++;});});return [f,t];}
  function quadro(){var D=dados(),L=D.vias.filter(function(v){return casa(viaTxt(v));});if(!L.length)return vazio();
    return cab('Quadro-síntese das vias recursais','Clique no nome para abrir a ficha; marque para comparar.')+'<div class="enc-tbl"><table><thead><tr><th></th><th>Recurso</th><th>Cabe contra</th><th>Prazo</th><th>Órgão julgador</th><th>Sustentação oral</th></tr></thead><tbody>'+
      L.map(function(v){return '<tr><td><input type="checkbox" data-ecmpk="'+v.id+'"'+(ES.cmp.indexOf(v.id)>=0?' checked':'')+' aria-label="Comparar '+e(v.nome)+'"></td><td>'+lnk('vias',v.id,v.nome)+'</td><td>'+e(v.contra)+'</td><td>'+e(v.prazo)+'</td><td>'+e(v.orgao)+'</td><td>'+e(v.sust)+'</td></tr>';}).join('')+'</tbody></table></div>';}
  function comparar(){var D=dados(),L=ES.cmp.map(function(i){return D.viaId[i];}).filter(Boolean);
    if(!L.length)return cab('Comparação','Escolha vias no Quadro ou use “Comparar” na ficha (até 4).')+vazio('Nenhuma via escolhida.');
    var R=[['Família',function(v){return e((D.familias[v.fam]||{}).n);}],['Prazo',function(v){return e(v.prazo);}],['Cabe contra',function(v){return e(v.contra);}],['Órgão julgador',function(v){return e(v.orgao);}],['Sustentação oral',function(v){return e(v.sust);}],['Base normativa',function(v){return e(v.base);}],['Essencial',function(v){return '<ul class="enc-ul">'+v.ess.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul>';}],['Atenção',function(v){return v.atn||'';}]];
    return cab('Comparação','<button class="e-mini" data-ecmpclr>Limpar a comparação</button>')+'<div class="enc-tbl enc-cmp"><table><thead><tr><th></th>'+L.map(function(v){return '<th>'+lnk('vias',v.id,v.nome)+'</th>';}).join('')+'</tr></thead><tbody>'+R.map(function(r){return '<tr><th>'+r[0]+'</th>'+L.map(function(v){return '<td>'+r[1](v)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>';}
  function mainVias(){var D=dados();if(ES.modo==='quadro')return quadro();if(ES.modo==='cmp')return comparar();
    var L=D.vias.filter(function(v){return casa(viaTxt(v));});if(!L.length)return vazio();
    var v=D.viaId[ES.via];if(!v||L.indexOf(v)<0)v=L[0];ES.via=v.id;return ficha(v);}

  /* ---------- Qual via? ---------- */
  function asideQual(){var D=dados();return '<div class="lab" style="margin-top:0">Ato ou situação</div>'+(D.atos||[]).map(function(a){return '<button class="enc-it'+(ES.ato===a.k?' on':'')+'" data-eato="'+a.k+'"><b>'+e(a.t)+'</b><span>'+e(a.d)+'</span></button>';}).join('');}
  function mainQual(){var D=dados(),a=(D.atos||[]).filter(function(x){return x.k===ES.ato;})[0],h='';
    if(!a){h+=cab('Qual via cabe contra o ato?','Escolha à esquerda o ato impugnado: aparecem as vias cabíveis, o prazo e o que conferir.');
      h+='<div class="enc-atos">'+(D.atos||[]).map(function(x){return '<button class="enc-ato" data-eato="'+x.k+'"><b>'+e(x.t)+'</b><span>'+e(x.d)+'</span></button>';}).join('')+'</div>';}
    else{h+=cab(e(a.t),e(a.d))+'<div class="enc-atn">'+a.hint+'</div><div class="enc-vias">'+a.ids.map(function(i){var v=D.viaId[i];if(!v)return '';
      return '<button class="enc-via" data-ego="vias:'+v.id+'"><b>'+e(v.nome)+'</b><span class="enc-badge">'+e(v.badge)+'</span><small>'+e(v.contra)+' · '+e(v.orgao)+'</small></button>';}).join('')+'</div>';}
    h+='<h3 class="enc-h">A porta do recurso</h3>'+fluxo('porta');
    var g=D.guiaId.sag;if(g)h+='<h3 class="enc-h">'+e(g.t)+'</h3>'+html(g.html,'g:sag');
    return h;}

  /* ---------- Guias ---------- */
  function asideGuias(){var D=dados(),L=(D.guias||[]).filter(function(g){return casa(g.t+' '+g.s+' '+g.html);});
    return '<div class="lab" style="margin-top:0">Guias práticos</div>'+(L.length?L.map(function(g){return '<button class="enc-it'+(ES.guia===g.id?' on':'')+'" data-eguia="'+g.id+'"><b>'+e((g.ic?g.ic+' ':'')+g.t)+'</b><span>'+e(g.s)+'</span></button>';}).join(''):'<p class="meta">Nenhum guia.</p>');}
  function mainGuias(){var D=dados(),L=(D.guias||[]).filter(function(g){return casa(g.t+' '+g.s+' '+g.html);});if(!L.length)return vazio();
    var g=D.guiaId[ES.guia];if(!g||L.indexOf(g)<0)g=L[0];ES.guia=g.id;return cab(e(g.t),e(g.s))+html(g.html,'g:'+g.id);}

  /* ---------- Rotina ---------- */
  function faseTxt(f){var D=dados();return f.t+' '+f.s+' '+(f.caixas||[]).map(function(c){return c.rot+' '+(c.itens||[]).join(' ');}).join(' ')+' '+f.blocos.map(function(b){return b.h+' '+(b.html||'')+' '+(b.sc&&D.guiaId[b.sc]?D.guiaId[b.sc].html:'');}).join(' ');}
  function asideRotina(){var D=dados(),h='<div class="lab" style="margin-top:0">Da chegada à baixa</div><button class="enc-it'+(!ES.fase?' on':'')+'" data-efase=""><b>Visão geral</b><span>As quatro etapas</span></button>';
    (D.etapas||[]).forEach(function(et){h+='<div class="lab">'+e(et.t)+'</div>'+et.ph.map(function(id){var f=D.faseId[id];if(!f||!casa(faseTxt(f)))return '';return '<button class="enc-it'+(ES.fase===id?' on':'')+'" data-efase="'+id+'"><b>'+e(f.n+'. '+f.t)+'</b><span>'+e(f.s)+'</span></button>';}).join('');});
    return h;}
  function mainRotina(){var D=dados();
    if(!ES.fase){return cab('Rotina do gabinete','Da chegada do processo à baixa, etapa por etapa. Os checklists ficam marcados neste navegador.')+'<div class="enc-seq">'+(D.etapas||[]).map(function(et,i){return '<div class="enc-step"><span>'+(i+1)+'</span><b>'+e(et.t)+'</b><small>'+e(et.s)+'</small><div>'+et.ph.map(function(id){var f=D.faseId[id];return f?lnk('rotina',id,f.n+'. '+f.t):'';}).join('')+'</div></div>';}).join('')+'</div><div class="enc-lks">'+lnk('metas','','Metas nacionais do CNJ')+lnk('checks','','Checklists por atividade recursal')+lnk('mapa','','Mapa de tarefas')+'</div>';}
    var f=D.faseId[ES.fase];if(!f)return vazio();
    var h=cab(e(f.n+'. '+f.t),e(f.s))+caixasFase(f);
    f.blocos.forEach(function(b,bi){var g=b.sc&&D.guiaId[b.sc];h+='<section class="enc-bl">'+((b.h||g)?'<h3 class="enc-h">'+e(b.h||g.t)+'</h3>':'')+(b.html?html(b.html,'f:'+f.id+':'+bi):'')+(g?html(g.html,'g:'+g.id):'')+'</section>';});
    return h;}

  /* caixas do PJe e procedimentos de cada fase: a caixa leva ao Guia do PJe e ao mapa de tarefas */
  function nt(s){return nq(s).replace(/\[[^\]]*\]/g,' ').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();}
  function parece(a,b){a=nt(a);b=nt(b);return a.length>3&&b.length>3&&(a.indexOf(b)>=0||b.indexOf(a)>=0);}
  function cxPorNome(nome){var D=dados();return (D.caixas||[]).filter(function(c){return parece(c.nome,nome);})[0]||null;}
  function nodePorNome(nome){var N=MF().nodes,k=Object.keys(N);for(var i=0;i<k.length;i++)if(parece(N[k[i]][2],nome))return k[i];return '';}
  function caixasFase(f){if(!(f.caixas||[]).length)return '';
    return '<div class="enc-fcx">'+f.caixas.map(function(c){var pje=/caixas do pje/i.test(c.rot);
      return '<div><span class="enc-k">'+e(c.rot)+'</span><div class="enc-fcx-i">'+(c.itens||[]).map(function(x){if(!pje)return '<i>'+e(x)+'</i>';
        var cx=cxPorNome(x),nd=nodePorNome(x);return '<i class="pje">'+e(x)+(cx?'<button class="enc-mini" data-ego="pje:'+e(cx.id)+'" title="Abrir a caixa no Guia do PJe">PJe</button>':'')+(nd?'<button class="enc-mini" data-ego="mapa:'+e(nd)+'" title="Ver a tarefa no mapa">mapa</button>':'')+'</i>';}).join('')+'</div></div>';}).join('')+'</div>';}
  function metas(){var M=dados().metasCnj||[];if(!M.length)return '';
    return '<h3 class="enc-h">Metas nacionais do CNJ <small>as metas que orientam a prioridade do acervo</small></h3><ol class="enc-metas">'+M.map(function(x){return '<li><b>'+e(x.n)+'</b><span>'+e(x.t)+'</span></li>';}).join('')+'</ol>';}

  /* ---------- Mapa de tarefas (antes no Amicus · Operação do gabinete) ---------- */
  var AFK=['entry','mono','susp','session','appeal','ed','wait'],AF={path:null,step:0,sel:null,hover:null,lane:null,zoom:1};
  function MF(){var D=dados();return D.mapaFluxos||{nodes:{},edges:[],lanes:[],ghosts:[],flows:[],routeLanes:[]};}
  function afNome(id){var n=MF().nodes[id];return n?n[2]:id;}
  /* a estação é a faixa que contém a tarefa (12/12/2026: 7ª faixa, Prazos e expedientes) */
  function afLane(id){var M=MF(),v=M.nodes[id];if(!v)return 0;var i=M.lanes.findIndex(function(l){return v[0]>=l[0]&&v[0]<=l[0]+l[2]&&v[1]>=l[1]&&v[1]<=l[1]+l[3];});return i<0?0:i;}
  function afAlt(){return Math.max.apply(null,[680].concat(MF().lanes.map(function(l){return l[1]+l[3]+8;})));}
  function afCor(i){return 'var(--af-'+AFK[i]+')';}
  function afEst(i){return '--fc:'+afCor(i);}
  function afEdges(){var M=MF();if(!M._e)M._e=M.edges.map(function(x){return {a:x[0],b:x[1],label:x[2]||'',ghost:false};}).concat(M.ghosts.map(function(x){return {a:x[0],b:x[1],label:x[2]||'',ghost:true};}));return M._e;}
  function afGeom(ed){var N=MF().nodes,A=N[ed.a],B=N[ed.b],dx=B[0]-A[0],dy=B[1]-A[1],p,d,v;
    if(ed.a==='analisar'&&ed.b==='agint_min')return ['M175 300 C228 300 212 484 262 484 L650 484 C680 484 680 492 680 522',430,484];
    if(ed.a==='agint_min'&&ed.b==='s_prep')return ['M760 546 C800 546 800 494 760 494 L342 494 C330 494 330 470 330 398',560,494];
    if((ed.a==='sob_min'||ed.a==='s_ret')&&ed.b==='analisar'){v=ed.a==='sob_min'?322:476;return ['M'+A[0]+' '+(A[1]+23)+' C'+A[0]+' '+v+' 245 '+v+' 175 '+B[1],(A[0]+245)/2,v];}
    if(dx===0){d=Math.sign(dy)||1;p=[[A[0],A[1]+23*d],[A[0],A[1]+23*d+dy*.3],[B[0],B[1]-23*d-dy*.3],[B[0],B[1]-23*d]];}
    else{d=Math.sign(dx);var x1=A[0]+80*d,x2=B[0]-80*d,m=(x1+x2)/2;p=[[x1,A[1]],[m,A[1]],[m,B[1]],[x2,B[1]]];}
    return ['M'+p[0].join(' ')+' C'+p.slice(1).map(function(z){return z.join(' ');}).join(' '),(p[0][0]+3*p[1][0]+3*p[2][0]+p[3][0])/8,(p[0][1]+3*p[1][1]+3*p[2][1]+p[3][1])/8];}
  function afSvg(){var M=MF(),N=M.nodes,t=q(),RET=['sob_min|analisar','s_ret|s_aptos','s_ret|analisar'],DASH=['revisar_div|assinar','sob_ts|sob_pet','su_ts|su_pet','s_aguard|s_ret','s_aguard|s_interc','sed_aguard|sed_ret'];
    var lanes=M.lanes.map(function(l,i){return '<g class="af-lane" data-alane="'+i+'" role="button" tabindex="0" aria-label="'+e(l[4])+'" style="'+afEst(i)+'"><rect x="'+l[0]+'" y="'+l[1]+'" width="'+l[2]+'" height="'+l[3]+'" rx="8"/><text x="'+(l[0]+9)+'" y="'+(l[1]+15)+'">'+e(l[4].toUpperCase())+'</text></g>';}).join('');
    var edges=afEdges().map(function(ed,i){var g=afGeom(ed),k=ed.a+'|'+ed.b,ret=RET.indexOf(k)>=0,key=ret?'return':AFK[afLane(ed.b)],dash=ret||DASH.indexOf(k)>=0;
      return '<g class="af-edge'+(dash?' dashed':'')+(ed.ghost?' ghost':'')+'" data-aedge="'+i+'" style="--fc:var(--af-'+key+')"><path class="af-path" d="'+g[0]+'" style="marker-end:url(#enc-af-'+key+')"><title>'+e(afNome(ed.a)+' → '+afNome(ed.b)+(ed.label?' · '+ed.label:''))+'</title></path>'+(ed.label?'<text class="af-elab" x="'+g[1]+'" y="'+(g[2]-5)+'" text-anchor="middle">'+e(ed.label)+'</text>':'')+'</g>';}).join('');
    var tasks=Object.keys(N).map(function(id){var x=N[id][0],y=N[id][1],label=N[id][2],ls=[''];label.split(' ').forEach(function(w){var i=ls.length-1;if((ls[i]+' '+w).trim().length>22&&ls[i])ls.push(w);else ls[i]=(ls[i]+' '+w).trim();});
      var box=id==='analisar'?'<polygon class="af-box" points="'+[[x-68,y-23],[x+68,y-23],[x+80,y],[x+68,y+23],[x-68,y+23],[x-80,y]].map(function(z){return z.join(',');}).join(' ')+'"/>':'<rect class="af-box" x="'+(x-80)+'" y="'+(y-23)+'" width="160" height="46" rx="6"/>';
      return '<g class="af-node'+(t&&!casa(label)?' dim':'')+'" data-anode="'+id+'" role="button" tabindex="0" aria-pressed="false" aria-label="'+e(label)+'" style="'+afEst(afLane(id))+'">'+box+(id==='analisar'?'':'<rect class="af-stripe" x="'+(x-75)+'" y="'+(y-14)+'" width="3" height="28" rx="1.5"/>')+'<text x="'+x+'" y="'+(y-(ls.length-1)*6+4)+'" text-anchor="middle">'+ls.map(function(l,i){return '<tspan x="'+x+'" dy="'+(i?12:0)+'">'+e(l)+'</tspan>';}).join('')+'</text></g>';}).join('');
    return '<svg class="enc-af-svg" viewBox="0 0 955 '+afAlt()+'" role="group" aria-label="Fluxograma interativo das tarefas"><defs>'+AFK.concat('return').map(function(k){return '<marker id="enc-af-'+k+'" markerWidth="8" markerHeight="8" refX="9" refY="5" viewBox="0 0 10 10" orient="auto"><path d="M0 1L9 5L0 9Z" fill="var(--af-'+k+')"/></marker>';}).join('')+'</defs>'+lanes+edges+tasks+'</svg>';}
  function afChip(id,label){return '<button class="enc-af-chip" data-anode="'+e(id)+'" style="'+afEst(afLane(id))+'">'+e(afNome(id))+(label?'<small>'+e(label)+'</small>':'')+'</button>';}
  /* a tarefa escolhida no mapa: de onde vem, para onde segue, a caixa no Guia do PJe e as fases da rotina em que aparece */
  function afNaRotina(nome){var D=dados(),h='';
    (D.fases||[]).forEach(function(f){var hit=[];(f.caixas||[]).forEach(function(c){(c.itens||[]).forEach(function(x){if(parece(x,nome))hit.push(x);});});
      if(hit.length)h+='<div class="enc-af-rot">'+lnk('rotina',f.id,'Rotina · '+f.n+'. '+f.t)+'<small>'+e(f.s)+'</small></div>';});
    return h||'<p class="meta">Sem fase da rotina com esta caixa.</p>';}
  function afDetalhe(){var M=MF(),f=AF.path===null?null:M.flows[AF.path],id=f?f[2][AF.step]:AF.sel,E=afEdges();
    if(id){var ins=E.filter(function(x){return x.b===id;}),outs=E.filter(function(x){return x.a===id;}),cx=cxPorNome(afNome(id));
      return '<aside class="enc-af-det" style="'+afEst(afLane(id))+'"><span class="enc-k">'+e((M.lanes[afLane(id)]||[])[4]||'')+'</span><h3>'+e(afNome(id))+'</h3>'+
        '<h4>Vem de</h4><div class="enc-af-lks">'+(ins.length?ins.map(function(x){return afChip(x.a,x.label);}).join(''):'<p class="meta">Sem entrada registrada no mapa.</p>')+'</div>'+
        '<h4>Segue para</h4><div class="enc-af-lks">'+(outs.length?outs.map(function(x){return afChip(x.b,x.label);}).join(''):'<p class="meta">Sem saída registrada no mapa.</p>')+'</div>'+
        '<h4>No PJe</h4>'+(cx?'<div class="enc-lks">'+lnk('pje',cx.id,'Caixa · '+cx.nome)+'</div>':'<p class="meta">Sem caixa correspondente no Guia do PJe.</p>')+
        '<h4>Na rotina</h4>'+afNaRotina(afNome(id))+'</aside>';}
    if(AF.lane!==null)return '<aside class="enc-af-det" style="'+afEst(AF.lane)+'"><span class="enc-k">Estação</span><h3>'+e((M.lanes[AF.lane]||[])[4]||'')+'</h3><div class="enc-af-lks">'+Object.keys(M.nodes).filter(function(k){return afLane(k)===AF.lane;}).map(function(k){return afChip(k);}).join('')+'</div></aside>';
    return '<aside class="enc-af-det"><span class="enc-k">Explorar o fluxo</span><h3>Mapa de tarefas</h3><p class="meta">Passe o cursor sobre uma tarefa para realçar as conexões. Clique para ver de onde vem, para onde segue, a caixa no PJe e a fase da rotina. À esquerda, os percursos guiados e as estações.</p></aside>';}
  function asideMapa(){var M=MF();
    return '<div class="lab" style="margin-top:0">Percursos guiados</div><button class="enc-it'+(AF.path===null&&AF.lane===null&&!AF.sel?' on':'')+'" data-eaf="geral"><b>Visão geral</b><span>Todas as tarefas</span></button>'+
      M.flows.map(function(f,i){return '<button class="enc-it enc-af-it'+(AF.path===i?' on':'')+'" data-eafpath="'+i+'" style="'+afEst(M.routeLanes[i])+'"><b>'+e(f[0])+'</b><span>'+e(f[1])+'</span></button>';}).join('')+
      '<div class="lab">Estações</div>'+M.lanes.map(function(l,i){return '<button class="enc-it enc-af-it'+(AF.lane===i?' on':'')+'" data-eaflane="'+i+'" style="'+afEst(i)+'"><b>'+e(l[4])+'</b><span>'+Object.keys(M.nodes).filter(function(k){return afLane(k)===i;}).length+' tarefas</span></button>';}).join('');}
  function mainMapa(){var M=MF();if(!Object.keys(M.nodes).length)return vazio('O mapa de tarefas não foi carregado.');
    var f=AF.path===null?null:M.flows[AF.path],h=cab('Mapa de tarefas','As estações do gabinete e as tarefas do PJe que passam por ele. Mapa de referência, sem contagens do acervo.');
    if(f){var ed=AF.step?afEdges().filter(function(x){return x.a===f[2][AF.step-1]&&x.b===f[2][AF.step];})[0]:null;
      h+='<div class="enc-af-bar" style="'+afEst(M.routeLanes[AF.path])+'"><div><b>'+e(f[0])+'</b><p>'+e(f[1])+'</p></div><div class="enc-af-tools"><button class="e-mini" data-eafstep="-1" aria-label="Etapa anterior"'+(!AF.step?' disabled':'')+'>‹</button><span>Etapa '+(AF.step+1)+' de '+f[2].length+'</span><button class="e-mini" data-eafstep="1" aria-label="Próxima etapa"'+(AF.step===f[2].length-1?' disabled':'')+'>›</button><button class="e-mini" data-eaf="geral">Encerrar</button></div></div>'+
        '<div class="enc-af-route">'+f[2].map(function(id,i){return (i?'<span aria-hidden="true">→</span>':'')+'<button data-eafi="'+i+'" aria-pressed="'+(i===AF.step)+'" style="'+afEst(afLane(id))+'">'+(i+1)+' · '+e(afNome(id))+'</button>';}).join('')+'</div>'+(ed&&ed.label?'<p class="meta">Transição: '+e(ed.label)+'</p>':'');}
    h+='<div class="enc-af-zoom"><button class="e-mini" data-eafz="-1" aria-label="Reduzir o mapa">−</button><button class="e-mini" data-eafz="0">Ajustar</button><button class="e-mini" data-eafz="1" aria-label="Ampliar o mapa">+</button><span class="meta">Tracejadas: vias eventuais e retornos.</span></div>';
    return h+'<div class="enc-af"><div class="enc-af-stage">'+afSvg()+'</div>'+afDetalhe()+'</div>';}
  function afFocus(){var svg=raiz.querySelector('.enc-af-svg');if(!svg)return;var M=MF(),E=afEdges(),lit={},eds={},hot={},n=0,f=AF.path===null?null:M.flows[AF.path],cur=f?f[2][AF.step]:null,i,k;
    function around(id){lit[id]=1;E.forEach(function(x,j){if(!x.ghost&&(x.a===id||x.b===id)){lit[x.a]=lit[x.b]=1;eds[j]=1;}});}
    if(AF.hover)around(AF.hover);
    else if(f){f[2].forEach(function(id){lit[id]=1;});for(i=1;i<f[2].length;i++){k=-1;for(var j=0;j<E.length;j++)if(E[j].a===f[2][i-1]&&E[j].b===f[2][i]){k=j;break;}if(k>=0){eds[k]=1;if(i<=AF.step)hot[k]=1;}}}
    else if(AF.sel)around(AF.sel);
    else if(AF.lane!==null){Object.keys(M.nodes).forEach(function(id){if(afLane(id)===AF.lane)lit[id]=1;});E.forEach(function(x,j){if(!x.ghost&&(lit[x.a]||lit[x.b]))eds[j]=1;});}
    for(k in lit)n++;svg.classList.toggle('af-focus',n>0);
    Array.prototype.forEach.call(svg.querySelectorAll('[data-anode]'),function(g){var id=g.getAttribute('data-anode');g.classList.toggle('lit',!!lit[id]);g.classList.toggle('current',id===cur);g.classList.toggle('selected',id===AF.sel&&!f);g.setAttribute('aria-pressed',String(id===cur||id===AF.sel));});
    Array.prototype.forEach.call(svg.querySelectorAll('[data-aedge]'),function(g){var j=g.getAttribute('data-aedge');g.classList.toggle('lit',!!eds[j]);g.classList.toggle('hot',!!hot[j]);});
    Array.prototype.forEach.call(svg.querySelectorAll('[data-alane]'),function(g){g.classList.toggle('on',+g.getAttribute('data-alane')===AF.lane);});}
  function afZoom(){var svg=raiz.querySelector('.enc-af-svg'),st=raiz.querySelector('.enc-af-stage');if(!svg||!st)return;if(AF.zoom===1){svg.style.removeProperty('width');svg.style.removeProperty('min-width');return;}svg.style.width=Math.round(Math.max(760,st.clientWidth-12)*AF.zoom)+'px';svg.style.minWidth='0';}
  function afGo(id){var M=MF();if(AF.path!==null){var L=M.flows[AF.path][2],i=L.indexOf(id,AF.step),k=i<0?L.indexOf(id):i;if(k>=0){AF.step=k;AF.hover=null;render();return;}}AF.path=null;AF.sel=id;AF.lane=AF.hover=null;render();}
  function afReset(){AF.path=AF.sel=AF.hover=AF.lane=null;AF.step=0;}

  /* ---------- PJe ---------- */
  function cxTxt(c){var D=dados();return c.nome+' '+c.serve+' '+c.gab+' '+((D.atosCaixa||{})[c.id]||[]).map(function(a){return a[1]+' '+a[2];}).join(' ');}
  function asidePje(){var D=dados(),h='<div class="lab" style="margin-top:0">Estações do gabinete</div><button class="enc-it'+(!ES.est?' on':'')+'" data-eest=""><b>Todas as caixas</b><span>'+(D.caixas||[]).length+' caixas</span></button>';
    (D.estacoes||[]).forEach(function(s){var n=(D.caixas||[]).filter(function(c){return c.st===s.id&&casa(cxTxt(c));}).length;h+='<button class="enc-it'+(ES.est===s.id?' on':'')+'" data-eest="'+s.id+'"><b>'+e(s.t)+'</b><span>'+n+' caixa'+(n===1?'':'s')+'</span></button>';});
    return h+'<button class="enc-it'+(ES.est==='_fluxos'?' on':'')+'" data-eest="_fluxos"><b>Fluxos do PJe</b><span>Tarefas de cada fluxo</span></button>';}
  function mainPje(){var D=dados();
    if(ES.est==='_fluxos'){var tq=q();return cab('Fluxos do PJe','Os fluxos que passam pelo gabinete e as tarefas de cada um.')+(D.fluxosPje||[]).map(function(g){var F=g.f.filter(function(f){return !tq||casa(f+' '+((D.tarefasPje||{})[f]||[]).join(' '));});if(!F.length)return '';
      return '<section class="enc-bl"><h3 class="enc-h">'+e(g.t)+'</h3><div class="enc-pf">'+F.map(function(f){var T=(D.tarefasPje||{})[f]||[];return '<details><summary><code class="pje">'+e(f)+'</code> <small>'+T.length+' tarefa'+(T.length===1?'':'s')+'</small></summary><ul class="enc-ul">'+T.map(function(t){return '<li>'+e(t)+'</li>';}).join('')+'</ul></details>';}).join('')+'</div></section>';}).join('');}
    var S=(D.estacoes||[]).filter(function(s){return !ES.est||s.id===ES.est;}),h='';
    S.forEach(function(s){var C=(D.caixas||[]).filter(function(c){return c.st===s.id&&casa(cxTxt(c));});if(!C.length)return;
      h+='<section class="enc-bl"><h3 class="enc-h">'+e(s.t)+' <small>'+C.length+'</small></h3><p class="meta">'+e(s.d)+'</p>'+C.map(function(c){var A=(D.atosCaixa||{})[c.id]||[];
        return '<div class="enc-cx" id="enc-cx-'+c.id+'"><h4><code class="pje">'+e(c.nome)+'</code></h4><p><b>Para que serve.</b> '+e(c.serve)+'</p><p><b>No gabinete.</b> '+c.gab+'</p>'+
          (A.length?'<div class="enc-atosc">'+A.map(function(a){return '<div class="enc-ac t-'+a[0]+'"><em>'+e((D.tiposAto||{})[a[0]]||a[0])+'</em><span>'+e(a[1])+(a[2]?'<small>'+e(a[2])+'</small>':'')+'</span></div>';}).join('')+'</div>':'')+
          (function(){var nd=nodePorNome(c.nome),L=(c.l||[]).map(alvo);if(nd)L.push(lnk('mapa',nd,'Mapa · '+afNome(nd)));return L.length?'<div class="enc-lks">'+L.join('')+'</div>':'';})()+'</div>';}).join('')+'</section>';});
    return h||vazio();}

  /* ---------- Competência ---------- */
  var CP=[['impedimentos','Impedimentos e suspeições'],['turma','A Turma Regional de MS'],['secoes','As Seções do TRF3'],['qual','Em qual Seção cai?'],['delegada','Competência delegada'],['distincao','Turma Regional × Turma Recursal'],['subsecoes','Subseções e varas de MS']];
  function asideComp(){return '<div class="lab" style="margin-top:0">Competência</div>'+CP.map(function(c){return '<button class="enc-it" data-eanc="enc-c-'+c[0]+'"><b>'+c[1]+'</b></button>';}).join('');}
  function qualSecao(){var D=dados(),t=q(),L=(D.assuntosSecao||[]).filter(function(a){return t&&casa(a.nome+' '+(a.alias||[]).join(' ')+' '+a.ramo);}).slice(0,60);
    return '<p class="meta">'+(t?L.length+(L.length===60?'+':'')+' assunto(s) para “'+e(ES.q.comp)+'”':'Digite a matéria na busca acima (servidor, FGTS, tributo, benefício…) para ver a Seção.')+' Base: '+(D.assuntosSecao||[]).length+' assuntos da tabela do gabinete.</p>'+
      (L.length?'<div class="enc-tbl"><table><thead><tr><th>Assunto</th><th>Seção</th><th>Ramo</th></tr></thead><tbody>'+L.map(function(a){return '<tr><td>'+e(a.nome)+'</td><td><b>'+e(a.secao||'—')+'</b></td><td>'+e(a.ramo)+'</td></tr>';}).join('')+'</tbody></table></div>':'');}
  function mainComp(){var D=dados(),C=D.competencia||{};
    return CP.map(function(c){var b;if(c[0]==='qual')b=qualSecao();else if(c[0]==='subsecoes')b='<div class="enc-subs">'+(D.subsecoes||[]).map(function(s){return '<div class="enc-sub"><b>'+e(s[0])+'</b><ul class="enc-ul">'+s[1].map(function(o){return '<li><code>'+e(o[0])+'</code> '+e(o[1].join(' · '))+'</li>';}).join('')+'</ul></div>';}).join('')+'</div>';
      else if(c[0]==='impedimentos')b='<div class="enc-imp" id="enc-imp">'+impHtml()+'</div>'+html(C.impedimentos||'','c:impedimentos');
      else b=html(C[c[0]]||'','c:'+c[0]);
      return '<section class="enc-bl" id="enc-c-'+c[0]+'"><h3 class="enc-h">'+c[1]+'</h3>'+b+'</section>';}).join('');}

  /* cadastro de impedimentos e suspeições do gabinete (/api/impedimentos), em destaque no alto da Competência */
  var IMP=null,IMPST='',IMPS={tab:'regra',q:'',j:'',t:''},IMPT=[['regra','Orientações'],['julgadores','Atuação no 1º grau'],['advogados','Advogados e vínculos'],['processos','Processos sinalizados'],['convocacoes','Convocações']];
  function impData(v){return /^\d{4}-\d{2}-\d{2}/.test(String(v||''))?String(v).slice(0,10).split('-').reverse().join('/'):String(v||'—');}
  function impArr(k){return IMP&&Array.isArray(IMP[k])?IMP[k]:[];}
  function impNome(id){var j=impArr('julgadores').filter(function(x){return x.id===id;})[0];return j?j.nome:(id||'Não indicado');}
  function impTab(head,rows){return rows.length?'<div class="enc-tbl"><table><thead><tr>'+head.map(function(x){return '<th>'+e(x)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(x){return '<td>'+e(x||'—')+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>':'<p class="meta">Nenhum registro correspondente.</p>';}
  function impCorpo(){var w=nq(IMPS.q).trim(),J=IMPS.j,T=IMPS.t;
    function ok(){var t=nq(Array.prototype.join.call(arguments,' '));return !w||w.split(/\s+/).every(function(x){return t.indexOf(x)>=0;});}
    var js=impArr('julgadores').filter(function(x){return (!J||J===x.id)&&ok(x.nome,x.alvo,(x.historico||[]).join(' '),(x.periodos||[]).map(function(p){return Object.keys(p).map(function(k){return p[k];}).join(' ');}).join(' '));});
    var adv=impArr('advogados').filter(function(x){return (!J||x.julgador===J)&&(!T||x.tipo===T)&&ok(x.nome,x.oab,x.oabNum,x.vinculo,x.base,impNome(x.julgador),x.tipo==='imp'?'Impedimento':'Suspeição');});
    var pr=impArr('processosMarcados').filter(function(x){return (!J||x.julgador===J)&&(!T||(x.tipos||[]).some(function(v){return nq(v).indexOf(T==='imp'?'imped':'susp')===0;}))&&ok(x.cnj,String(x.cnj||'').replace(/\D/g,''),x.classe,x.situacao,impNome(x.julgador),(x.advogados||[]).join(' '),(x.tipos||[]).join(' '));});
    var cv=impArr('convocacoes').filter(function(x){return ok(x.data,impData(x.data),x.secao,x.obs);}).sort(function(a,b){return String(a.data).localeCompare(String(b.data));});
    var n={julgadores:js.length,advogados:adv.length,processos:pr.length,convocacoes:cv.length},h='';
    if(IMPS.tab==='regra'){var r=IMP.regra||{};h='<div class="enc-imp-regra"><h4>'+e(r.titulo||'Orientações')+'</h4><p>'+e(r.texto||'')+'</p><ol>'+(r.passos||[]).map(function(x){return '<li>'+e(x)+'</li>';}).join('')+'</ol><p>'+e(IMP.nota_advogados||'')+'</p><p class="meta">'+e(IMP.nota||'')+'</p></div>';}
    if(IMPS.tab==='julgadores')h=js.map(function(x){return '<details open class="enc-lex"><summary><b>'+e(x.nome)+'</b><span>Histórico de atuação</span></summary><p>'+e(x.alvo||'')+'</p><ul class="enc-ul">'+(x.historico||[]).map(function(y){return '<li>'+e(y)+'</li>';}).join('')+'</ul>'+impTab(['Origem','Vara','Início','Fim','Observação'],(x.periodos||[]).map(function(p){return [(IMP.origens||{})[p.loc]||p.loc,p.vara,impData(p.ini),impData(p.fim),p.obs];}))+'</details>';}).join('')||'<p class="meta">Nenhum registro correspondente.</p>';
    if(IMPS.tab==='advogados')h='<p class="meta">Classificação conforme o cadastro interno; conferir a hipótese no caso concreto.</p>'+impTab(['Advogado','OAB','Vínculo registrado','Tipo','Julgador','Fundamento'],adv.map(function(x){return [x.nome,x.oab,x.vinculo,x.tipo==='imp'?'Impedimento':x.tipo==='susp'?'Suspeição':x.tipo,impNome(x.julgador),x.base];}));
    if(IMPS.tab==='processos')h='<p class="meta">Registros sinalizados na fonte; não correspondem necessariamente ao acervo ativo de hoje.</p>'+impTab(['Processo','Classe','Tipo registrado','Julgador','Advogados','Situação'],pr.map(function(x){return [x.cnj,x.classe,(x.tipos||[]).join(' · '),impNome(x.julgador),(x.advogados||[]).join(' · '),x.situacao];}));
    if(IMPS.tab==='convocacoes')h=impTab(['Data registrada','Seção','Observação'],cv.map(function(x){return [impData(x.data),x.secao,x.obs];}));
    return '<div class="seg enc-imp-tabs">'+IMPT.map(function(t){return '<button data-eimptab="'+t[0]+'" aria-pressed="'+(IMPS.tab===t[0])+'">'+t[1]+(t[0]==='regra'?'':' · '+n[t[0]])+'</button>';}).join('')+'</div>'+h;}
  function impHtml(){
    if(!IMPST)impCarrega();
    if(IMPST==='carregando')return '<p class="meta">Consultando o cadastro de impedimentos do gabinete…</p>';
    if(IMPST==='401')return '<p class="meta">Cadastro reservado à equipe. Entre pelo Ex Officio para consultá-lo.</p>';
    if(IMPST==='erro')return '<p class="meta">Cadastro indisponível. <button class="e-mini" data-eimpatu>Tentar de novo</button></p>';
    return '<div class="enc-imp-cab"><span class="enc-k">Cadastro do gabinete · atualizado em '+e(impData(IMP.atualizadoEm))+'</span><button class="e-mini" data-eimpatu title="Atualizar o cadastro">↻</button></div>'+
      '<p class="meta">Sinais de conferência não equivalem a reconhecimento de impedimento ou suspeição no caso concreto.</p>'+
      '<div class="enc-imp-f"><input type="search" data-eimpq value="'+e(IMPS.q)+'" placeholder="Julgador, advogado, OAB, vara, processo…" aria-label="Buscar impedimentos e suspeições">'+
      '<select data-eimpj aria-label="Julgador"><option value="">Todos os julgadores</option>'+impArr('julgadores').map(function(x){return '<option value="'+e(x.id)+'"'+(IMPS.j===x.id?' selected':'')+'>'+e(x.nome)+'</option>';}).join('')+'</select>'+
      '<select data-eimpt aria-label="Tipo de registro"><option value="">Impedimento e suspeição</option><option value="imp"'+(IMPS.t==='imp'?' selected':'')+'>Impedimento</option><option value="susp"'+(IMPS.t==='susp'?' selected':'')+'>Suspeição</option></select></div>'+
      '<div class="enc-imp-c">'+impCorpo()+'</div>';}
  function impPinta(soCorpo){var box=document.getElementById('enc-imp');if(!box)return;if(soCorpo&&IMP){var c=box.querySelector('.enc-imp-c');if(c){c.innerHTML=impCorpo();return;}}box.innerHTML=impHtml();}
  function impCarrega(){IMPST='carregando';
    fetch('/api/impedimentos',{credentials:'same-origin',cache:'no-store'}).then(function(r){if(r.status===401||r.status===403){IMPST='401';return null;}if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
      .then(function(j){if(j){IMP=j;IMPST='ok';}impPinta();}).catch(function(){IMPST='erro';impPinta();});}

  /* ---------- Matérias e Léxico ---------- */
  function asideGrp(G,cur,attr,L,campo){return '<div class="lab" style="margin-top:0">Grupos</div><button class="enc-it'+(!cur?' on':'')+'" '+attr+'=""><b>Todos</b><span>'+L.length+'</span></button>'+G.map(function(g){var n=L.filter(function(x){return x[campo]===g.id;}).length;return '<button class="enc-it'+(cur===g.id?' on':'')+'" '+attr+'="'+g.id+'"><b>'+e(g.t)+'</b><span>'+n+'</span></button>';}).join('');}
  function matTxt(m){return m.t+' '+m.sec+' '+m.d+' '+(m.pts||[]).join(' ')+' '+(m.tags||[]).join(' ');}
  function mainMat(){var D=dados(),G=D.materiasGrupos||[],L=(D.materias||[]).filter(function(m){return (!ES.mg||m.g===ES.mg)&&casa(matTxt(m));});if(!L.length)return vazio();
    return G.filter(function(g){return L.some(function(m){return m.g===g.id;});}).map(function(g){return '<section class="enc-bl"><h3 class="enc-h">'+e(g.t)+'</h3>'+(g.p?'<p class="meta">'+e(g.p)+'</p>':'')+'<div class="enc-cards">'+L.filter(function(m){return m.g===g.id;}).map(function(m){
      return '<div class="enc-card"><div class="enc-k">'+e(m.sec)+'</div><h4>'+e(m.t)+'</h4><p>'+e(m.d)+'</p><ul class="enc-ul">'+(m.pts||[]).map(function(p){return '<li>'+p+'</li>';}).join('')+'</ul>'+((m.tags||[]).length?'<div class="enc-tags">'+m.tags.map(function(t){return '<span>'+e(t)+'</span>';}).join('')+'</div>':'')+'</div>';}).join('')+'</div></section>';}).join('');}
  function lexTxt(x){return [x.t,x.lat,x.d,(x.det||[]).join(' '),x.gab,x.base,x.rel].join(' ');}
  function mainLex(){var D=dados(),G=D.lexicoGrupos||[],L=(D.lexico||[]).filter(function(x){return (!ES.lg||x.g===ES.lg)&&casa(lexTxt(x));});if(!L.length)return vazio();
    return G.filter(function(g){return L.some(function(x){return x.g===g.id;});}).map(function(g){return '<section class="enc-bl"><h3 class="enc-h">'+e(g.t)+' <small>'+e(g.s)+'</small></h3>'+(g.p?'<p class="meta">'+e(g.p)+'</p>':'')+L.filter(function(x){return x.g===g.id;}).map(function(x){
      return '<details class="enc-lex"><summary><b>'+e(x.t)+'</b><i>'+e(x.lat)+'</i><span>'+e(x.d)+'</span></summary><ul class="enc-ul">'+(x.det||[]).map(function(d){return '<li>'+d+'</li>';}).join('')+'</ul>'+(x.gab?'<p><b>No gabinete.</b> '+x.gab+'</p>':'')+(x.base?'<p class="meta"><b>Base:</b> '+x.base+'</p>':'')+((x.rel||[]).length?'<div class="enc-lks">'+[].concat(x.rel).map(function(r){return alvo({sc:r});}).join('')+'</div>':'')+'</details>';}).join('')+'</section>';}).join('');}

  /* ---------- Regimento ---------- */
  function mainReg(){return cab('Regimento Interno do TRF3','O texto integral, com busca, estrutura e notas de redação, fica no Repertório.')+'<button class="btn" data-ereg>Abrir o Regimento Interno no Repertório</button>'+
    regDia()+'<h3 class="enc-h">Ritos regimentais e Presidência</h3>'+(dados().guiaId.sreg?html(dados().guiaId.sreg.html,'g:sreg'):'')+assentos();}
  function regDia(){var L=dados().regimentoDia||[];if(!L.length)return '';
    return '<h3 class="enc-h">No dia a dia do gabinete <small>o artigo abre no Regimento do Repertório</small></h3><ul class="enc-ul enc-regdia">'+L.map(function(x){return '<li><button class="enc-lk" data-erart="'+e(x.a)+'">Art. '+e(x.a)+'</button> <b>'+e(x.t)+'</b> — '+e(x.x)+'</li>';}).join('')+'</ul>';}
  function assentos(){var L=dados().assentos||[];if(!L.length)return '';
    return '<h3 class="enc-h">Assentos regimentais</h3><ul class="enc-ul">'+L.map(function(x){return '<li><b>Assento '+e(x.n)+'</b> <span class="meta">'+e(x.pub)+' · '+e(x.ref)+'</span><br>'+e(x.t)+'</li>';}).join('')+'</ul><p class="meta">Uso interno do gabinete. Conferir vigência e alcance antes de minutar.</p>';}
  function mainPadroes(){
    var D=dados(),raw=String(D.padroesHtml||'');
    if(!raw)return cab('Padrões decisórios','Padrões extraídos dos acórdãos do Relator, organizados por matéria.')+vazio('O conteúdo de padrões decisórios não foi carregado.');
    var box=document.createElement('div');box.innerHTML=raw;
    var root=box.querySelector('#mn-rural');
    if(!root)return cab('Padrões decisórios','Padrões extraídos dos acórdãos do Relator.')+html(raw,'pd');
    if(q()){
      var secs=Array.prototype.slice.call(root.querySelectorAll('.mn-sec'));
      var keep=secs.filter(function(sec){return casa(sec.textContent);});
      secs.forEach(function(sec){if(keep.indexOf(sec)<0)sec.remove();});
      root.querySelectorAll('a[href^="#mn-rural-"]').forEach(function(link){
        var id=(link.getAttribute('href')||'').slice(1);if(!root.querySelector('#'+id)){var tr=link.closest('tr');if(tr)tr.remove();else link.remove();}
      });
      if(!keep.length)return cab('Padrões decisórios','Busca nos padrões do Relator.')+vazio('Nenhum padrão corresponde à busca.');
    }
    return cab('Padrões decisórios','Padrões extraídos dos acórdãos do Relator, com critérios, prova, entendimento, desfecho e precedente de base.')+html(box.innerHTML,'pd');
  }

  /* ---------- Checklists por atividade recursal (antes nas Referências do Amicus): a rotina de cada recurso e a alfândega processual,
     com as mesmas marcações da ficha do recurso e da Rotina (neste navegador; nada se registra no PJe) ---------- */
  function asideChecks(){var D=dados(),h='';
    Object.keys(D.familias||{}).forEach(function(f){var L=(D.vias||[]).filter(function(v){return v.fam===f&&(v.rot||[]).length&&casa(viaTxt(v));});if(!L.length)return;
      h+='<div class="lab"'+(h?'':' style="margin-top:0"')+'>'+e(D.familias[f].n)+'</div>'+L.map(function(v){var p=rotProg(v);return '<button class="enc-it'+(ES.chk===v.id?' on':'')+'" data-echk="'+v.id+'"><b>'+e(v.nome)+'</b><span>'+p[0]+' de '+p[1]+' marcados</span></button>';}).join('');});
    return h||'<p class="meta">Nenhum recurso para a busca.</p>';}
  function alfandega(){var D=dados(),f=D.faseId&&D.faseId.chegada;if(!f)return '';var r='';
    f.blocos.forEach(function(b,bi){if(/checklist de admissibilidade/i.test(b.html||''))r+=html(b.html,'f:chegada:'+bi);});return r;}
  function mainChecks(){var D=dados(),L=(D.vias||[]).filter(function(v){return (v.rot||[]).length&&casa(viaTxt(v));});
    var v=D.viaId[ES.chk];if(!v||L.indexOf(v)<0)v=L[0];
    var h=cab('Checklists por atividade recursal','Escolha o recurso. As marcações ficam neste navegador e são as mesmas da ficha do recurso e da Rotina; não registram nada no PJe.');
    if(v){ES.chk=v.id;h+='<div class="enc-fh"><div><span class="enc-k">'+e((D.familias[v.fam]||{}).n||'')+'</span><h2>'+e(v.nome)+'</h2></div><div class="enc-fa"><span class="enc-badge">'+e(v.badge)+'</span>'+lnk('vias',v.id,'Ficha do recurso')+'</div></div>'+rotHtml(v);}
    else h+=vazio();
    var a=alfandega();if(a&&(!q()||casa(a)))h+='<h3 class="enc-h">Admissibilidade <small>a alfândega processual, comum a todos os recursos · também em Rotina › Chegada e admissibilidade</small></h3>'+a;
    return h;}

  /* ---------- Metas do CNJ (seção própria; antes no fim da visão geral da Rotina) ---------- */
  function mainMetas(){var M=(dados().metasCnj||[]).filter(function(x){return casa(x.n+' '+x.t);});
    return cab('Metas nacionais do CNJ','As metas que orientam a prioridade do acervo. O acompanhamento dos processos de cada meta fica no Ex Officio › Monitoramento › Metas.')+
      (M.length?'<ol class="enc-metas">'+M.map(function(x){return '<li><b>'+e(x.n)+'</b><span>'+e(x.t)+'</span></li>';}).join('')+'</ol>':vazio())+
      '<div class="enc-lks"><a class="enc-lk" href="/#metas">Acompanhar no Ex Officio › Metas ↗</a>'+lnk('rotina','','Rotina do gabinete')+'</div>';}

  /* ---------- Busca em toda a Enciclopédia ---------- */
  function gq(){return nq(ES.gq||'').trim();}
  function bate(txt){var t=gq();if(!t)return false;var n=nq(semTag(txt));return t.split(/\s+/).every(function(w){return n.indexOf(w)>=0;});}
  function trecho(txt){var t=semTag(txt).replace(/\s+/g,' ').trim(),w=gq().split(/\s+/)[0]||'',i=nq(t).indexOf(w);if(i<0)return e(t.slice(0,140));
    var a=Math.max(0,i-60),z=Math.min(t.length,i+w.length+90);return (a?'…':'')+e(t.slice(a,i))+'<mark>'+e(t.slice(i,i+w.length))+'</mark>'+e(t.slice(i+w.length,z))+(z<t.length?'…':'');}
  function achados(){var D=dados(),R={},M=MF();function add(s,it){(R[s]=R[s]||[]).push(it);}
    (D.vias||[]).forEach(function(v){var t=viaTxt(v);if(bate(t))add('vias',{go:'vias:'+v.id,t:v.nome,x:trecho(t)});
      (v.rot||[]).forEach(function(g){g.i.forEach(function(x){if(bate(g.t+' '+x))add('checks',{go:'checks:'+v.id,t:v.nome+' · '+g.t,x:trecho(x)});});});});
    (D.atos||[]).forEach(function(a){var t=JSON.stringify(a);if(bate(t))add('qual',{go:'qual:'+a.k,t:a.t,x:trecho(a.d||'')});});
    (D.guias||[]).forEach(function(g){var t=g.t+' '+g.s+' '+g.html;if(bate(t))add('guias',{go:'guias:'+g.id,t:g.t,x:trecho(semTag(g.html))});});
    (D.fases||[]).forEach(function(f){var vis=f.t+' '+f.s+' '+(f.blocos||[]).map(function(b){return (b.h||'')+' '+semTag(b.html||'');}).join(' '),t=vis+' '+JSON.stringify(f.caixas||[]);if(bate(t))add('rotina',{go:'rotina:'+f.id,t:f.n+'. '+f.t,x:bate(vis)?trecho(vis):e(f.s)});});
    Object.keys(M.nodes||{}).forEach(function(id){var n=M.nodes[id];if(bate(n[2]))add('mapa',{go:'mapa:'+id,t:n[2],x:''});});
    (D.caixas||[]).forEach(function(c){var t=c.nome+' '+c.serve+' '+c.gab;if(bate(t))add('pje',{go:'pje:'+c.id,t:c.nome,x:trecho(c.serve+' '+c.gab)});});
    (D.metasCnj||[]).forEach(function(x){if(bate('Meta '+x.n+' '+x.t))add('metas',{go:'metas:',t:'Meta '+x.n,x:e(x.t)});});
    var C=D.competencia||{};Object.keys(C).forEach(function(k){if(bate(C[k]))add('comp',{bq:'comp',t:'Competência · '+({turma:'A Turma Regional de MS',secoes:'As Seções do TRF3',delegada:'Competência delegada',distincao:'Turma Regional × Turma Recursal',impedimentos:'Impedimentos e suspeições'}[k]||k),x:trecho(C[k])});});
    (D.assuntosSecao||[]).forEach(function(a){var t=a.nome+' '+(a.alias||[]).join(' ');if(bate(t))add('comp',{bq:'comp',t:a.nome,x:e(a.secao+' · '+a.ramo)});});
    (D.materias||[]).forEach(function(m){var t=matTxt(m);if(bate(t))add('mat',{bq:'mat',t:m.t,x:trecho(t)});});
    (D.lexico||[]).forEach(function(x){var t=lexTxt(x);if(bate(t))add('lex',{bq:'lex',t:x.t,x:trecho(t)});});
    (D.regimentoDia||[]).forEach(function(x){var t='Art. '+x.a+' '+x.t+' '+x.x;if(bate(t))add('reg',{go:'reg:',t:'Art. '+x.a+' · '+x.t,x:trecho(x.x)});});
    (D.assentos||[]).forEach(function(x){var t='Assento '+x.n+' '+x.t+' '+x.ref;if(bate(t))add('reg',{go:'reg:',t:'Assento '+x.n,x:trecho(x.t)});});
    var P=String(D.padroesHtml||'');if(P){var bx=document.createElement('div');bx.innerHTML=P;Array.prototype.forEach.call(bx.querySelectorAll('.mn-sec'),function(sec){var tx=semTag(sec.innerHTML);if(bate(tx)){var h=sec.querySelector('h2,h3,h4');add('padroes',{bq:'padroes',t:h?semTag(h.innerHTML).replace(/\s+/g,' ').trim():'Padrão decisório',x:trecho(tx)});}});}
    return R;}
  function asideBusca(){var R=gq()?achados():{};return '<div class="lab" style="margin-top:0">Onde aparece</div>'+GRUPOS.map(function(g){var L=g[3].filter(function(s){return R[s];});if(!L.length)return '';
      return '<div class="lab">'+e(g[1])+'</div>'+L.map(function(s){return '<button class="enc-it" data-eanc="enc-b-'+s+'"><b>'+e(NOME[s])+'</b><span>'+R[s].length+' resultado'+(R[s].length>1?'s':'')+'</span></button>';}).join('');}).join('')||'<p class="meta">Digite na busca do alto para procurar em todas as seções.</p>';}
  function mainBusca(){if(!gq())return cab('Busca geral','Procura em todas as seções da Enciclopédia de uma vez: recursos, checklists, rotina, mapa e caixas do PJe, metas, competência, matérias, léxico, Regimento e padrões decisórios.')+vazio('Digite um termo na busca do alto.');
    var R=achados(),n=0,h='';GRUPOS.forEach(function(g){g[3].forEach(function(s){var L=R[s];if(!L)return;n+=L.length;
      h+='<section class="enc-bres" id="enc-b-'+s+'"><h3 class="enc-h">'+e(g[1])+' › '+e(NOME[s])+' <small>'+L.length+'</small>'+(L.some(function(x){return x.bq;})||L.length>8?'<button class="e-mini" data-ebq="'+s+'">Abrir em '+e(NOME[s])+' com a busca</button>':'')+'</h3>'+
        L.slice(0,8).map(function(x){var at=x.go?'data-ego="'+e(x.go)+'"':'data-ebq="'+x.bq+'"';return '<button class="enc-bit" '+at+'><b>'+e(x.t)+'</b>'+(x.x?'<span>'+x.x+'</span>':'')+'</button>';}).join('')+(L.length>8?'<p class="meta">e mais '+(L.length-8)+'.</p>':'')+'</section>';});});
    return cab('Busca geral · “'+e(ES.gq.trim())+'”',n+' resultado'+(n===1?'':'s')+' em toda a Enciclopédia')+(h||vazio());}

  /* ---------- navegação sempre à vista: os cinco blocos das antigas Referências e as seções do bloco aberto ---------- */
  function navHtml(){var g=grupoDe(ES.s);
    var h='<div class="enc-gr" role="tablist" aria-label="Blocos da Enciclopédia">'+GRUPOS.map(function(x){return '<button role="tab" data-egrp="'+x[0]+'" aria-selected="'+(g===x)+'"><b>'+e(x[1])+'</b><span>'+e(x[2])+'</span></button>';}).join('')+'</div>';
    h+='<div class="enc-sr"><div class="enc-ss" role="tablist" aria-label="Seções do bloco">'+(g?g[3].map(function(s){if(s.charAt(0)==='@')return '<button class="enc-ext" data-eext="'+s+'" title="'+e(EXTS[s][1])+'">'+e(EXTS[s][0])+' ↗</button>';
      return '<button role="tab" data-s="'+s+'" aria-selected="'+(ES.s===s)+'">'+e(NOME[s])+'</button>';}).join(''):'<span class="enc-ss-t">Busca geral</span>')+'</div>'+
      '<input class="enc-gq" id="enc-gq" type="search" placeholder="Buscar em toda a Enciclopédia…" aria-label="Buscar em toda a Enciclopédia" value="'+e(ES.gq)+'"></div>';
    return h;}
  function nav(){var n=raiz.querySelector('#enc-nav');if(!n){n=document.createElement('div');n.id='enc-nav';var l=raiz.querySelector('.layout');raiz.insertBefore(n,l);}
    var foco=document.activeElement&&document.activeElement.id==='enc-gq',p=foco?document.activeElement.selectionStart:0;n.innerHTML=navHtml();
    if(foco){var gi=n.querySelector('#enc-gq');gi.focus();try{gi.setSelectionRange(p,p);}catch(x){}}}
  function irExt(k){if(k==='@temas'){var t=document.querySelector('.tab[data-v="temas"]');if(t)t.click();if(window.VDM_cnSync)window.VDM_cnSync();window.scrollTo(0,0);}
    else if(k==='@amicus')window.open('/amicus/','_blank','noopener');
    else if(k==='@regtxt'){var r=document.createElement('button');r.setAttribute('data-ereg','');r.hidden=true;raiz.appendChild(r);r.click();r.remove();}}

  /* ---------- montagem ---------- */
  var R={vias:[asideVias,mainVias,'Buscar nos recursos: prazo, cabimento, palavra-chave…'],qual:[asideQual,mainQual,''],guias:[asideGuias,mainGuias,'Buscar nos guias…'],rotina:[asideRotina,mainRotina,'Buscar na rotina…'],mapa:[asideMapa,mainMapa,'Realçar tarefas no mapa…'],
    pje:[asidePje,mainPje,'Buscar caixa, tarefa ou ato do PJe…'],comp:[asideComp,mainComp,'Em qual Seção cai? Digite a matéria…'],
    mat:[function(){var D=dados();return asideGrp(D.materiasGrupos||[],ES.mg,'data-emg',D.materias||[],'g');},mainMat,'Buscar matéria, súmula ou tema…'],
    lex:[function(){var D=dados();return asideGrp(D.lexicoGrupos||[],ES.lg,'data-elg',D.lexico||[],'g');},mainLex,'Buscar verbete…'],reg:[function(){return '';},mainReg,''],padroes:[function(){return '';},mainPadroes,'Buscar nos padrões decisórios…'],
    checks:[asideChecks,mainChecks,'Buscar recurso ou item do checklist…'],metas:[function(){return '';},mainMetas,'Buscar meta…'],busca:[asideBusca,mainBusca,'']};
  function render(){var D=dados();
    if(!D.vias){$e('#enc-aside').innerHTML='';$e('#enc-bar').hidden=true;$e('#enc-out').innerHTML='<div class="empty"><p>'+(ERRO?'Não foi possível carregar a Enciclopédia: '+e(ERRO)+'.':'Carregando a Enciclopédia…')+'</p><p class="meta">A Enciclopédia faz parte do modo avançado e é carregada do site do gabinete depois do login.</p></div>';return;}
    var r=R[ES.s]||R.mapa;nav();
    var g=grupoDe(ES.s);if(g){GULT[g[0]]=ES.s;try{localStorage.setItem('vdm-enc-gult',JSON.stringify(GULT));}catch(x){}}
    $e('#enc-aside').innerHTML=r[0]();$e('#enc-out').innerHTML=r[1]();$e('#v-enc .layout').classList.toggle('enc-semaside',!$e('#enc-aside').innerHTML);
    $e('#v-enc .layout').classList.toggle('enc-full',ES.s==='padroes');
    if(ES.s==='mapa'){afZoom();afFocus();}
    var qi=$e('#enc-q');qi.placeholder=r[2]||'Buscar na enciclopédia…';qi.disabled=!r[2];if(qi.value!==(ES.q[ES.s]||''))qi.value=ES.q[ES.s]||'';
    $e('#enc-bar').hidden=!r[2];
    Array.prototype.forEach.call(raiz.querySelectorAll('#enc-sub button'),function(b){b.setAttribute('aria-selected',String(b.getAttribute('data-s')===ES.s));});
    if(ES.s!=='busca')try{localStorage.setItem('vdm-enc-s',ES.s);}catch(x){}}
  function vai(s,id){ES.s=s;if(id!=null){if(s==='vias'){ES.via=id;ES.modo='ficha';}else if(s==='guias')ES.guia=id;else if(s==='rotina')ES.fase=id;else if(s==='pje'){var c=(dados().cxId||{})[id];ES.est=c?c.st:'';}else if(s==='mapa'){afReset();AF.sel=id||null;}else if(s==='checks'&&id)ES.chk=id;else if(s==='qual'&&id)ES.ato=id;}
    render();if(window.VDM_marcaNav)window.VDM_marcaNav();window.scrollTo(0,0);
    if(s==='pje'&&id){var el=document.getElementById('enc-cx-'+id);if(el){el.scrollIntoView({block:'center'});el.classList.add('flash');setTimeout(function(){el.classList.remove('flash');},1400);}}}
  try{var s0=localStorage.getItem('vdm-enc-s');if(s0&&R[s0])ES.s=s0;}catch(x){}
  (function(){var r=raiz.querySelector('#enc-sub');if(!r.children.length)r.innerHTML=SUBS.map(function(s){return '<button data-s="'+s[0]+'">'+s[1]+'</button>';}).join('');
    Array.prototype.forEach.call(r.children,function(b){b.setAttribute('aria-selected',String(b.getAttribute('data-s')===ES.s));});})();
  raiz.addEventListener('click',function(ev){var b=ev.target.closest('button,input[data-eck],input[data-ecmpk],[data-anode],[data-alane]');if(!b||!raiz.contains(b))return;var a;
    if((a=b.getAttribute('data-alane'))!=null&&b.tagName!=='BUTTON'){var la=+a,lw=AF.lane===la;afReset();AF.lane=lw?null:la;render();return;}
    if((a=b.getAttribute('data-s'))!=null&&(b.closest('#enc-sub')||b.closest('#enc-nav'))){vai(a);return;}
    if((a=b.getAttribute('data-egrp'))){var gg=GRUPOS.filter(function(x){return x[0]===a;})[0];if(gg){var sv=GULT[a];vai(sv&&gg[3].indexOf(sv)>=0?sv:gg[3].filter(function(x){return x.charAt(0)!=='@';})[0]);}return;}
    if((a=b.getAttribute('data-eext'))){irExt(a);return;}
    if((a=b.getAttribute('data-echk'))){ES.chk=a;render();window.scrollTo(0,0);return;}
    if((a=b.getAttribute('data-ebq'))){ES.q[a]=ES.gq;vai(a);return;}
    if((a=b.getAttribute('data-ego'))){var p=a.split(':');vai(p[0],p.slice(1).join(':'));return;}
    if((a=b.getAttribute('data-evia'))){ES.via=a;ES.modo='ficha';render();window.scrollTo(0,0);return;}
    if((a=b.getAttribute('data-emodo'))){ES.modo=a;render();return;}
    if((a=b.getAttribute('data-ecmp'))){var i=ES.cmp.indexOf(a);if(i>=0)ES.cmp.splice(i,1);else{ES.cmp.push(a);if(ES.cmp.length>4)ES.cmp.shift();}render();return;}
    if((a=b.getAttribute('data-ecmpk'))){var j=ES.cmp.indexOf(a);if(j>=0)ES.cmp.splice(j,1);else{ES.cmp.push(a);if(ES.cmp.length>4)ES.cmp.shift();}$e('#enc-aside').innerHTML=asideVias();return;}
    if(b.hasAttribute('data-ecmpclr')){ES.cmp=[];render();return;}
    if((a=b.getAttribute('data-eato'))!=null){ES.ato=ES.ato===a?'':a;render();return;}
    if((a=b.getAttribute('data-eguia'))){ES.guia=a;render();window.scrollTo(0,0);return;}
    if((a=b.getAttribute('data-efase'))!=null){ES.fase=a;render();window.scrollTo(0,0);return;}
    if((a=b.getAttribute('data-eest'))!=null){ES.est=a;render();window.scrollTo(0,0);return;}
    if((a=b.getAttribute('data-emg'))!=null){ES.mg=a;render();return;}
    if((a=b.getAttribute('data-elg'))!=null){ES.lg=a;render();return;}
    if((a=b.getAttribute('data-eanc'))){var el=document.getElementById(a);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});return;}
    if((a=b.getAttribute('data-eckclr'))){Object.keys(CK).forEach(function(k){if(k.indexOf(a)===0)delete CK[k];});salvaCk();render();return;}
    if((a=b.getAttribute('data-anode'))){afGo(a);return;}
    if((a=b.getAttribute('data-eafpath'))!=null){var pi=+a;if(AF.path===pi)afReset();else{afReset();AF.path=pi;}render();return;}
    if((a=b.getAttribute('data-eaflane'))!=null){var li=+a,lo=AF.lane===li;afReset();AF.lane=lo?null:li;render();return;}
    if(b.getAttribute('data-eaf')==='geral'){afReset();render();return;}
    if((a=b.getAttribute('data-eafstep'))){var fl=MF().flows[AF.path];if(fl){AF.step=Math.max(0,Math.min(fl[2].length-1,AF.step+(+a)));AF.hover=null;render();}return;}
    if((a=b.getAttribute('data-eafi'))!=null){AF.step=+a;render();return;}
    if((a=b.getAttribute('data-eafz'))!=null){AF.zoom=a==='0'?1:Math.max(.75,Math.min(2.5,AF.zoom+(+a)*.25));afZoom();return;}
    if((a=b.getAttribute('data-eimptab'))){IMPS.tab=a;impPinta(true);return;}
    if(b.hasAttribute('data-eimpatu')){IMP=null;IMPST='';impPinta();return;}
    if((a=b.getAttribute('data-erart'))){if(!(window.VDM_regArtigo&&window.VDM_regArtigo(a))){var rg=raiz.querySelector('[data-ereg]');if(rg)rg.click();}return;}
    if(b.hasAttribute('data-ereg')){var t=document.querySelector('.tab[data-v="rep"]');if(t)t.click();var s=document.querySelector('#v-rep .sub button[data-s="reg"]');if(s)s.click();if(window.VDM_marcaNav)window.VDM_marcaNav();window.scrollTo(0,0);return;}
  });
  raiz.addEventListener('change',function(ev){var c=ev.target.closest('input[data-eck]');if(!c)return;var k=c.getAttribute('data-eck');if(c.checked)CK[k]=1;else delete CK[k];salvaCk();
    var l=c.closest('.enc-chk');if(l)l.classList.toggle('on',c.checked);var g=c.closest('.enc-grp');if(g){var sm=g.querySelector('h4 small');if(sm)sm.textContent=g.querySelectorAll('input:checked').length+'/'+g.querySelectorAll('input').length;}});
  /* mapa: realce ao passar o cursor ou focar; teclado nos nós e setas no percurso */
  raiz.addEventListener('mouseover',function(ev){if(ES.s!=='mapa')return;var n=ev.target.closest&&ev.target.closest('.enc-af-svg [data-anode]'),id=n?n.getAttribute('data-anode'):null;if(id!==AF.hover){AF.hover=id;afFocus();}});
  raiz.addEventListener('mouseout',function(ev){if(ES.s!=='mapa'||!AF.hover)return;if(ev.relatedTarget&&ev.relatedTarget.closest&&ev.relatedTarget.closest('.enc-af-svg [data-anode]'))return;AF.hover=null;afFocus();});
  raiz.addEventListener('keydown',function(ev){if(ES.s!=='mapa')return;var n=ev.target.closest&&ev.target.closest('.enc-af-svg [data-anode],.enc-af-svg [data-alane]');
    if(n&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();n.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
    if(AF.path!==null&&/^Arrow(Left|Right)$/.test(ev.key)&&!/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)){var fl=MF().flows[AF.path];AF.step=Math.max(0,Math.min(fl[2].length-1,AF.step+(ev.key==='ArrowLeft'?-1:1)));ev.preventDefault();render();}});
  /* filtros do cadastro de impedimentos: só o corpo se redesenha, para o campo manter o foco */
  raiz.addEventListener('input',function(ev){var c=ev.target;if(c.hasAttribute&&c.hasAttribute('data-eimpq')){IMPS.q=c.value;if(IMPS.tab==='regra'&&c.value.trim())IMPS.tab='advogados';impPinta(true);}});
  raiz.addEventListener('change',function(ev){var c=ev.target;if(c.hasAttribute&&c.hasAttribute('data-eimpj')){IMPS.j=c.value;impPinta(true);}else if(c.hasAttribute&&c.hasAttribute('data-eimpt')){IMPS.t=c.value;impPinta(true);}});
  var tg;raiz.addEventListener('input',function(ev){if(ev.target.id!=='enc-gq')return;clearTimeout(tg);var v=ev.target.value;tg=setTimeout(function(){ES.gq=v;if(v.trim()){if(ES.s!=='busca')ES.sAnt=ES.s;ES.s='busca';}else if(ES.s==='busca')ES.s=ES.sAnt||'mapa';render();},220);});
  var tq;$e('#enc-q').addEventListener('input',function(ev){clearTimeout(tq);var v=ev.target.value;tq=setTimeout(function(){ES.q[ES.s]=v;var p=ev.target.selectionStart;render();var qi=$e('#enc-q');qi.focus();try{qi.setSelectionRange(p,p);}catch(x){}},180);});
  var aba=document.querySelector('.tab[data-v="enc"]');if(aba)aba.addEventListener('click',function(){setTimeout(render,0);});
  window.VDM_enc=vai;
  /* modo avançado: o conteúdo chega do servidor (/api/compendio) só para quem tem acesso; ver acesso.js */
  window.VDM_encDados=function(obj,erro){ERRO=erro||'';if(obj){EXT=obj;ED=null;}if(!raiz.hidden)render();};
})();
