/* DND-022. One shared battle and a GM-only, browser-local arrangement.
 * All combat operations use battle.js and its existing delegated handlers. */
(function(){
  'use strict';
  var tracker=$('v-tracker'), panel=$('gmWorkspacePanel'), viewport=$('gmWorkspaceViewport'),
      board=$('gmWorkspaceBoard'), hint=$('gmWorkspaceHint');
  var PREFIX='dnd-gm-workspace-v1:', GAP=12, MIN_W=300, MIN_H=230, MAX_W=1600, MAX_H=1600, MAX_POS=100000;
  var mode=false, scope='', saved=new Map(), draft=null, drag=null, conditionOpen=false, conditionDraft=null, resizeFrame=0, storageWarning=false, dirty=false;
  var conditionDialog=$('gmWorkspaceConditionsDialog'), conditionToggle=$('gmWorkspaceConditionsToggle');
  function clamp(v,min,max){return Math.round(Math.max(min,Math.min(max,v)));}
  function validRect(rect){
    return rect && ['x','y','w','h'].every(function(key){return Number.isFinite(rect[key]);});
  }
  function normalized(rect){
    return {x:clamp(rect.x,0,MAX_POS),y:clamp(rect.y,0,MAX_POS),w:clamp(rect.w,MIN_W,MAX_W),h:clamp(rect.h,MIN_H,MAX_H)};
  }
  function copyLayout(map){return new Map(Array.from(map,function(pair){return [pair[0],Object.assign({},pair[1])];}));}
  function layout(){return draft||saved;}
  function storageKey(){return isGM()&&S?.fightId?PREFIX+encodeURIComponent(user.uid):'';}
  function syncScope(){
    var key=storageKey(), next=key&&key+':'+S.fightId;
    if(next===scope)return;
    scope=next; draft=null; drag=null; saved=new Map(); storageWarning=false; dirty=false;
    if(!key)return;
    try{
      var data=JSON.parse(localStorage.getItem(key)||'null');
      if(data?.fightId===S.fightId&&Array.isArray(data.rects)){
        data.rects.forEach(function(pair){if(Array.isArray(pair)&&typeof pair[0]==='string'&&validRect(pair[1]))saved.set(pair[0],normalized(pair[1]));});
      }
    }catch(e){storageWarning=true;}
  }
  function persist(){
    var key=storageKey(); if(!key||!combatSeen)return;
    try{localStorage.setItem(key,JSON.stringify({fightId:S.fightId,rects:Array.from(saved)}));storageWarning=false;dirty=false;}
    catch(e){storageWarning=true;}
  }
  function overlaps(a,b){return a.x<b.x+b.w+GAP&&a.x+a.w+GAP>b.x&&a.y<b.y+b.h+GAP&&a.y+a.h+GAP>b.y;}
  function freshRect(map){
    var avail=Math.max(MIN_W,viewport.clientWidth-GAP*2), w=avail>=1170?Math.min(480,Math.floor((avail-GAP*2)/3)):avail>=760?Math.min(480,Math.floor((avail-GAP)/2)):Math.min(480,avail);
    var h=350, cols=Math.max(1,Math.floor((avail+GAP)/(w+GAP))), lastBottom=0;
    map.forEach(function(r){lastBottom=Math.max(lastBottom,r.y+r.h+GAP);});
    /* Scan default slots; if manually resized cards fill all slots, put new cards below them. */
    for(var y=0;y<=lastBottom+h;y+=h+GAP){
      for(var col=0;col<cols;col++){
        var r={x:col*(w+GAP),y:y,w:w,h:h};
        if(!Array.from(map.values()).some(function(other){return overlaps(r,other);}))return r;
      }
    }
    return {x:0,y:lastBottom,w:w,h:h};
  }
  function activeNpcs(){return S.creatures.filter(function(c){return !c.pc&&c.active;});}
  function reconcile(map,participants){
    var ids=new Set(participants.map(function(c){return String(c.id);}));
    var changed=false;
    /* Before the shared combat has arrived, preserve the stored arrangement. */
    if(typeof combatSeen!=='undefined' && combatSeen){
      map.forEach(function(_,id){if(!ids.has(id)){map.delete(id);changed=true;}});
    }
    participants.forEach(function(c){
      var id=String(c.id);if(!map.has(id)){map.set(id,freshRect(map));changed=true;}
    });
    return changed;
  }
  function applyLayout(){
    var map=layout(), maxX=MIN_W,maxY=0;
    Array.from(board.children).forEach(function(card){
      var r=map.get(card.dataset.workspaceId);if(!r)return;
      card.style.left=r.x+'px';card.style.top=r.y+'px';
      card.style.width=r.w+'px';card.style.height=r.h+'px';
      maxX=Math.max(maxX,r.x+r.w);maxY=Math.max(maxY,r.y+r.h);
    });
    board.style.minWidth=maxX+'px';
    board.style.height=Math.max(320,maxY+(draft?180:0))+'px';
    board.classList.toggle('editing',!!draft);
    $('gmWorkspaceEdit').hidden=!!draft;
    ['gmWorkspaceReset','gmWorkspaceConfirm','gmWorkspaceCancel'].forEach(function(id){$(id).hidden=!draft;});
    $('gmWorkspaceEmpty').hidden=board.children.length>0;
    $('gmWorkspaceEdit').disabled=!board.children.length||!combatSeen;
    updateHint();
  }
  function updateHint(message){
    var main=message||(draft?'Перетащи карточки за верхнюю полоску; измени размер за нижний правый угол.':'Расположение зафиксировано. Ход только выделяет активную карточку.');
    if(!combatSeen)main+=' Ожидаем загрузки боя.';
    if(storageWarning)main+=' Раскладку не удалось сохранить в браузере.';
    hint.textContent=main;
  }
  window.gmWorkspaceTagsHTML=function(c){
    return '<div class="workspace-card-tags tags" aria-label="Состояния">'+(c.tags||[]).map(function(t,i){return tagHTML(t,i);}).join('')+'</div>';
  };
  function cardBody(c){
    var N=npcOf(c), title=esc(c.name);
    return N?statHTML(c,N,false,{workspace:true,order:['header'].concat(STAT_ORDER.filter(function(key){return key!=='header';})),collapsed:[],open:true}):
      '<div class="blk gm-workspace-missing" data-id="'+escA(c.id)+'"><div class="combat-stat-heading"><div><b>'+title+'</b></div>'+gmWorkspaceTagsHTML(c)+'</div><p class="note">У этого существа нет статблока из базы.</p></div>';
  }
  function updateCard(card,c){
    card.classList.toggle('current',c.id===S.turn);
    card.setAttribute('aria-label',c.name+(c.id===S.turn?' · текущий ход':''));
    var move=card.querySelector('[data-workspace-move]');
    move.textContent='⠿ '+c.name;
    move.setAttribute('aria-label','Переместить карточку '+c.name+' (стрелками или мышью)');
    var content=card.querySelector('.gm-workspace-card-body'),
        open=content.querySelector('.stat-details')?.open,
        scroll=content.scrollTop, inputs=Array.from(content.querySelectorAll('input[data-act=dmg],input[data-act=heal]')).map(function(x){return [x.dataset.act,x.value];});
    var next=cardBody(c);
    if(content._workspaceMarkup!==next){
      // Preserve scroll, expanded details and unsubmitted damage/healing when a shared render occurs.
      var focused=document.activeElement, focusedType=content.contains(focused)?focused.dataset.act:'';
      content.innerHTML=next;
      content._workspaceMarkup=next;
      if(open){var details=content.querySelector('.stat-details');if(details)details.open=true;}
      inputs.forEach(function(pair){var input=content.querySelector('input[data-act="'+pair[0]+'"]');if(input)input.value=pair[1];});
      if(focusedType){var replacement=Array.from(content.querySelectorAll('input[data-act]')).find(function(x){return x.dataset.act===focusedType;});replacement?.focus({preventScroll:true});}
      content.scrollTop=scroll;
    }
  }
  function newCard(c){
    var card=document.createElement('div');
    card.className='gm-workspace-card';
    card.dataset.workspaceId=String(c.id);
    card.dataset.id=String(c.id);
    card.innerHTML='<button type="button" class="gm-workspace-move" data-workspace-move></button>'+
      '<div class="gm-workspace-card-body"></div><button type="button" class="gm-workspace-resize" data-workspace-resize aria-label="Изменить размер (стрелками или мышью)">↘</button>';
    board.appendChild(card);return card;
  }
  window.renderGmWorkspace=function(){
    if(!mode||!isGM())return;
    syncScope();
    var participants=activeNpcs(), ids=new Set(participants.map(function(c){return String(c.id);}));
    if(combatSeen){
      dirty=reconcile(saved,participants)||dirty;
      if(draft)reconcile(draft,participants);
      if(dirty)persist();
    }else{
      dirty=reconcile(saved,participants)||dirty;
    }
    var cards=new Map(Array.from(board.children,function(card){return [card.dataset.workspaceId,card];}));
    cards.forEach(function(card,id){if(!ids.has(id))card.remove();});
    participants.forEach(function(c){
      var card=cards.get(String(c.id))||newCard(c);updateCard(card,c);
    });
    applyLayout();
  };
  /* One shared condition dialog and existing battle handler, for both combat views. */
  function closeConditions(applied,restoreFocus){
    if(!conditionOpen)return;
    conditionOpen=false;
    if(!applied&&conditionDraft){
      if(find(conditionDraft.who))$('who').value=conditionDraft.who;
      $('cond').value=conditionDraft.cond;
      $('tagNote').value=conditionDraft.note;
      $('dur').value=conditionDraft.dur;
    }
    conditionDraft=null;
    $('condList').hidden=true;$('acList').hidden=true;
    if(conditionDialog.open)conditionDialog.close();
    conditionToggle.setAttribute('aria-expanded','false');
    if(restoreFocus!==false&&tracker.classList.contains('on')&&isGM())conditionToggle.focus({preventScroll:true});
  }
  window.closeGmWorkspaceConditions=function(applied){closeConditions(applied,true);};
  window.setGmWorkspaceMode=function(active){
    active=!!active&&isGM();
    var leaving=mode&&!active, entering=!mode&&active;
    if(leaving){draft=null;drag=null;}
    if(conditionOpen&&(entering||leaving||!tracker.classList.contains('on')||!isGM()))closeConditions(false,false);
    mode=active;
    tracker.classList.toggle('gm-workspace-mode',mode);
    panel.hidden=!mode;
    $('gmWorkspaceOpen').hidden=mode;
    $('gmWorkspaceBack').hidden=!mode;
    conditionToggle.hidden=!isGM();
    $('combatHeading').textContent=mode?'Рабочий экран ГМа':'Бой';
    if(!mode){
      board.replaceChildren();
      if(!isGM()){scope='';saved=new Map();draft=null;dirty=false;}
      else if(leaving)render();
    }else{
      if(entering)render();else renderGmWorkspace();
    }
  };
  window.isGmWorkspaceMode=function(){return mode&&isGM();};
  function showCondition(){
    if(!tracker.classList.contains('on')||!isGM()||conditionOpen)return;
    conditionDraft={who:$('who').value,cond:$('cond').value,note:$('tagNote').value,dur:$('dur').value};
    conditionOpen=true;
    conditionToggle.setAttribute('aria-expanded','true');
    conditionDialog.showModal();
    $('who').focus();
  }
  $('gmWorkspaceOpen').onclick=function(){if(isGM())location.hash='tracker/workspace';};
  $('gmWorkspaceBack').onclick=function(){if(isGM())location.hash='tracker';};
  conditionToggle.onclick=showCondition;
  $('gmWorkspaceConditionCancel').onclick=function(){closeConditions(false,true);};
  conditionDialog.addEventListener('cancel',function(e){e.preventDefault();closeConditions(false,true);});
  conditionDialog.addEventListener('close',function(){if(conditionOpen)closeConditions(false,true);});
  conditionDialog.addEventListener('click',function(e){if(e.target===conditionDialog)closeConditions(false,true);});
  $('gmWorkspaceEdit').onclick=function(){if(mode&&isGM()&&combatSeen&&!draft){draft=copyLayout(saved);applyLayout();}};
  $('gmWorkspaceCancel').onclick=function(){if(mode&&isGM()){draft=null;drag=null;applyLayout();}};
  $('gmWorkspaceReset').onclick=function(){
    if(mode&&isGM()&&draft){draft=new Map();reconcile(draft,activeNpcs());applyLayout();}
  };
  $('gmWorkspaceConfirm').onclick=function(){
    if(!mode||!isGM()||!draft||!combatSeen)return;
    if(drag){updateHint('Заверши перемещение перед подтверждением.');return;}
    var rects=Array.from(draft.values());
    if(rects.some(function(a,i){return rects.slice(i+1).some(function(b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;});})){
      updateHint('Карточки перекрываются. Разнеси их, затем подтверди.');return;
    }
    saved=draft;draft=null;dirty=true;persist();applyLayout();
  };
  board.addEventListener('click',function(e){
    if(!mode||!isGM())return;
    var card=e.target.closest('.gm-workspace-card'), c=card&&find(card.dataset.workspaceId);
    if(!c)return;
    var tag=e.target.closest('button[data-act=tag]');
    if(tag){
      // Reuse the real initiative row's condition-removal handler and history.
      var row=Array.from($('list').children).find(function(li){return li.dataset.id===c.id;});
      var original=row&&Array.from(row.querySelectorAll('button[data-act=tag]')).find(function(b){return b.dataset.i===tag.dataset.i;});
      original?.click();return;
    }
    onSlot(e);
  });
  board.addEventListener('change',onStatChange);
  board.addEventListener('keydown',onTrkKey);
  board.addEventListener('pointerdown',function(e){
    var h=e.target.closest('[data-workspace-move],[data-workspace-resize]');
    if(!mode||!isGM()||!draft||!h||drag||e.button!==0)return;
    var card=h.closest('.gm-workspace-card'), id=card.dataset.workspaceId,r=draft.get(id);
    if(!r)return;
    drag={pointer:e.pointerId,id:id,resize:h.hasAttribute('data-workspace-resize'),x:e.clientX,y:e.clientY,r:Object.assign({},r),scrollX:viewport.scrollLeft,scrollY:window.scrollY};
    card.classList.add('dragging');
    h.setPointerCapture(e.pointerId);e.preventDefault();
  });
  board.addEventListener('pointermove',function(e){
    if(!draft||!drag||drag.pointer!==e.pointerId)return;
    var dx=e.clientX-drag.x+viewport.scrollLeft-drag.scrollX,
        dy=e.clientY-drag.y+window.scrollY-drag.scrollY, r=drag.r;
    draft.set(drag.id,normalized(drag.resize?{x:r.x,y:r.y,w:r.w+dx,h:r.h+dy}:{x:r.x+dx,y:r.y+dy,w:r.w,h:r.h}));
    applyLayout();
  });
  function stopDrag(e){if(!drag||drag.pointer!==e.pointerId)return;board.querySelector('.dragging')?.classList.remove('dragging');drag=null;}
  board.addEventListener('pointerup',stopDrag);
  board.addEventListener('pointercancel',stopDrag);
  board.addEventListener('lostpointercapture',stopDrag);
  board.addEventListener('keydown',function(e){
    var h=e.target.closest('[data-workspace-move],[data-workspace-resize]');
    if(!mode||!draft||!isGM()||!h||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    var step=e.shiftKey?40:10, dx=0,dy=0;
    if(e.key==='ArrowLeft')dx=-step;if(e.key==='ArrowRight')dx=step;
    if(e.key==='ArrowUp')dy=-step;if(e.key==='ArrowDown')dy=step;
    var id=h.closest('.gm-workspace-card').dataset.workspaceId,r=draft.get(id);
    if(!r)return;
    draft.set(id,normalized(h.hasAttribute('data-workspace-resize')?{x:r.x,y:r.y,w:r.w+dx,h:r.h+dy}:{x:r.x+dx,y:r.y+dy,w:r.w,h:r.h}));
    applyLayout();e.preventDefault();
  });
  window.addEventListener('resize',function(){
    if(mode&&!resizeFrame)resizeFrame=requestAnimationFrame(function(){resizeFrame=0;applyLayout();});
  });
})();
