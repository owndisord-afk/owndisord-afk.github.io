function resetContentSession(){
  contentSession++;
  campaignSearch.reset();
  if(typeof resetFightHistory==='function') resetFightHistory();
  loreDrafts.forEach(function(d){clearTimeout(d.timer);});
  loreDrafts.clear(); loreModes={}; LORE={}; editing=false;
  $('editor').value='';
  articleLoadId++; articleEditorVersion++; articleWrite=null;
  articlesCache=[]; articleCurrent=null; articleEditing=false; articleDirty=false;
  setArticleSaving(false);
  $('articleList').innerHTML='<p class="note">Загрузка…</p>';
  $('articleTitle').innerHTML='<h2>Выберите статью</h2>';
  $('articleTitle').hidden=false; $('articleEditorArea').hidden=true;
  $('articleTitleInput').value=''; $('articleEditor').innerHTML=''; $('articleMeta').textContent='';
  ['articleEdit','articleSave','articleCancel','articleDelete'].forEach(function(id){$(id).hidden=true;});
  mindDrafts.forEach(function(d){clearTimeout(d.timer);});
  mindDrafts.clear(); mindDestination=null;
  if(mindState.unsub) mindState.unsub();
  Object.assign(mindState,{unsub:null,loaded:false,list:[],current:null,nodes:[],edges:[],drag:null,editMode:false,
    selected:null,selectedEdge:null,connectMode:false,connectFrom:null,search:'',modalNode:null});
  document.querySelectorAll('#mindRoot .mind-modal').forEach(function(modal){modal.remove();});
  $('mindWorld').replaceChildren(); $('mindSearch').value='';
  calNoteDrafts.clear(); calNoteWrites.clear(); calNoteMessages.clear();
  CAL_STATE.notes={}; CAL_STATE.leapOverrides={}; CAL_STATE.message='';
  $('calNote').value='';
}

var mobileNavigation=window.matchMedia('(max-width: 760px), (hover: none) and (pointer: coarse)');
function route(){
  var h = (location.hash || '#tracker').slice(1), v, want, msg = '';
  var parts = h.split('/').map(function(part){
    try { return decodeURIComponent(part); } catch (_) { return part; }
  });
  if(h==='tracker' || h==='tracker/workspace') v = 'tracker'; else if(h==='lore') v = 'lore'; else if(/^wiki-(ket|imp)$/.test(h)) v = 'wiki';
  else if(h.indexOf('npc')===0) v = 'npc'; else if(h.indexOf('pcs')===0) v = 'pcs'; else if(['cities','articles','mindmap','calendar','encounters'].includes(parts[0])) v = parts[0]; else if(h==='settings' || h.indexOf('settings/')===0) v = 'settings'; else if(h==='tokens') v = 'tokens'; else v = 'tracker';
  if(h==='statistics' || /^statistics\/[a-zA-Z0-9_-]+$/.test(h)) v='statistics';
  if(v==='mindmap' && mobileNavigation.matches) v='lore';
  want = v;
  if(v!=='cities' && v!=='tokens'){
    if(typeof authReady==='undefined' || !authReady){ v = 'login'; msg = 'load'; }
    else if(!user){ v = 'login'; msg = 'login'; }
    else if((v==='npc' || v==='settings' || v==='encounters') && !isGM()){ v = 'login'; msg = 'gm'; }
    else if(!isGM() && !isPlayer()){ v = 'login'; msg = 'access'; }
    else if(v==='tracker' && !isGM()) v = 'queue';
  }
  ['lore','wiki','npc','pcs','cities','articles','mindmap','calendar','settings','tokens','tracker','queue','login','statistics','encounters'].forEach(function(id){ $('v-'+id).classList.toggle('on', id===v); });
  var pageLabels={lore:'Лор',wiki:h==='wiki-ket'?'Кет':'Империя',npc:'NPC',pcs:'Игровые персонажи',cities:'Карты',articles:'Статьи',mindmap:'MindMap',calendar:'Календарь',settings:'Настройки',tokens:'Токены',queue:'Бой',login:'Вход',statistics:'Статистика',encounters:'Шаблоны боёв'};
  $('navPageLabel').textContent=pageLabels[v]||'ДНД · Кампания';
  $('navPageLabel').hidden=v==='tracker';
  $('combatHeading').hidden=v!=='tracker';
  $('combatHeader').hidden = v !== 'tracker';
  document.querySelector('nav.top').classList.toggle('combat-nav-active', v === 'tracker');
  var nk = want==='wiki' ? 'lore' : want;
  Array.prototype.forEach.call(document.querySelectorAll('nav.top a'), function(a){ a.classList.toggle('on', a.dataset.n===nk); });
  if(v==='wiki') openWiki(h.slice(5));
  if(v==='npc' || v==='pcs'){
    if(typeof renderNpc==='function') renderNpc(parts);
  }else if(typeof clearActiveSheet==='function'){
    clearActiveSheet();
  }
  window.scrollTo(0,0);
  if(v==='cities') loadCities(parts[1]);
  if(v==='articles') loadArticles(parts[1]);
  if(v==='mindmap') mindInit(parts[1], parts[2]);
  if(v==='calendar') calInit(/^\d{1,7}$/.test(parts[1]||'') ? Number(parts[1]) : null);
  if(v==='statistics') openFightHistory(h.split('/')[1]||'');
  if(v==='settings') renderSettings();
  if(v==='queue' && typeof renderQueue==='function') renderQueue();
  if(v==='login' && typeof renderLogin==='function') renderLogin(msg);
  // Remove the separate mini-fight sidebar before measuring the workspace width.
  if(typeof renderFightMini==='function') renderFightMini();
  if(typeof setGmWorkspaceMode==='function') setGmWorkspaceMode(v==='tracker' && h==='tracker/workspace' && isGM());
}
var navToggle=$('navToggle'),navMenu=$('navMenu');
// User-local menu ordering via drag and drop.
(function(){
  if(!navMenu)return;
  var key='campaignNavOrder_v1';
  function applyOrder(){try{var saved=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(saved))return;var links=Array.prototype.slice.call(navMenu.querySelectorAll('a[data-n]'));saved.forEach(function(id){var a=links.find(function(x){return x.dataset.n===id;});if(a)navMenu.appendChild(a);});}catch(e){}}
  applyOrder();
  var drag=null;
  navMenu.querySelectorAll('a[data-n]').forEach(function(a){
    a.draggable=true;
    a.addEventListener('dragstart',function(e){drag=a;a.classList.add('nav-dragging');e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',a.dataset.n);}catch(_){}});
    a.addEventListener('dragend',function(){a.classList.remove('nav-dragging');navMenu.querySelectorAll('.nav-drop-target').forEach(function(x){x.classList.remove('nav-drop-target');});drag=null;});
    a.addEventListener('dragover',function(e){if(drag&&drag!==a){e.preventDefault();a.classList.add('nav-drop-target');}});
    a.addEventListener('dragleave',function(){a.classList.remove('nav-drop-target');});
    a.addEventListener('drop',function(e){e.preventDefault();a.classList.remove('nav-drop-target');if(!drag||drag===a)return;var rect=a.getBoundingClientRect(),after=e.clientY>rect.top+rect.height/2;if(after)a.after(drag);else a.before(drag);localStorage.setItem(key,JSON.stringify(Array.prototype.map.call(navMenu.querySelectorAll('a[data-n]'),function(x){return x.dataset.n;})));});
  });
})();
if(navToggle&&navMenu){
  function setNavOpen(open){
    navMenu.classList.toggle('open',open);
    navToggle.setAttribute('aria-expanded',String(open));
  }
  navToggle.addEventListener('click',function(){setNavOpen(!navMenu.classList.contains('open'));});
  navMenu.addEventListener('click',function(e){
    if(e.target.closest('a')){setNavOpen(false); if(e.detail===0) navToggle.focus();}
  });
  document.addEventListener('click',function(e){if(!e.target.closest('nav.top')) setNavOpen(false);});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape' && navMenu.classList.contains('open')){
      e.preventDefault();
      setNavOpen(false);
      navToggle.focus();
    }
  });
}
window.addEventListener('hashchange', route);
mobileNavigation.addEventListener('change',function(){if(location.hash.split('/')[0]==='#mindmap') route();});
route();
