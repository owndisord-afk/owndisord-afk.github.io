function mergeTags(sn){
  if(sn.metadata && sn.metadata.fromCache) return;
  combatTagDocs=sn.docs.filter(function(doc){return !combatAcknowledgedTags.has(doc.id);});
  drainCombatTags();
}
function orderedPlayerRequests(docs){
  return docs.map(function(doc){return {doc:doc,data:doc.data({serverTimestamps:'estimate'})};}).sort(function(a,b){
    var at=a.data.createdAt, bt=b.data.createdAt;
    // Requests from older clients have no timestamp and are processed first.
    return ((at&&at.seconds)||0)-((bt&&bt.seconds)||0)
      || ((at&&at.nanoseconds)||0)-((bt&&bt.nanoseconds)||0)
      || (a.data.clientOrder||0)-(b.data.clientOrder||0)
      || a.doc.id.localeCompare(b.doc.id);
  });
}
function drainCombatTags(){
  if(!isGM() || !combatSeen || combatPending || combatInFlight || !combatTagDocs.length) return;
  var refs=[],changed=false;
  orderedPlayerRequests(combatTagDocs).forEach(function(item){
    if(refs.length>=100) return;
    var doc=item.doc, d=item.data, c=find(d.cid);
    if(d.fightId!==S.fightId){refs.push(doc.ref);return;}
    if(c&&c.pc&&c.active&&d.t){
      if(d.action==='remove'){
        var before=c.tags.length;
        c.tags=c.tags.filter(function(x){return x.t!==d.t;});
        if(c.tags.length!==before) changed=true;
      }else{
        var ex=c.tags.filter(function(x){return x.t===d.t;})[0];
        if(ex){ex.note=d.note||'';ex.dur=d.dur;ex.start=S.round;}
        else c.tags.push({t:d.t,note:d.note||'',dur:d.dur,start:S.round});
        changed=true;
      }
      refs.push(doc.ref);
    }
  });
  if(!refs.length) return;
  if(changed){saveLocalCombat();render();}
  combatPending={data:changed?combatData():null,refs:refs};
  flushCombat();
}

// Игроки получают собственные состояния напрямую из очереди запросов.
// Это даёт мгновенное отображение, не открывая им состояния других персонажей.
function mergePlayerTags(sn){
  playerCombatRequests=orderedPlayerRequests(sn.docs).map(function(item){return item.data;});
  renderQueue();
}
function getPlayerCombatTags(row){
  if(!COMBAT || !row.pc || row.id!=='pc-'+playerPcId()) return [];
  var state=playerCombatState;
  var stored=COMBAT.stateVersion===2 ?
    (state && state.fightId===COMBAT.fightId ? state.tags||[] : []) : (row.tags||[]);
  var tags=stored.map(function(tag){return Object.assign({},tag);});
  playerCombatRequests.forEach(function(d){
    if(d.fightId!==COMBAT.fightId || d.pcId!==playerPcId() || d.cid!==row.id || !d.t) return;
    if(d.action==='remove'){
      tags=tags.filter(function(x){return x.t!==d.t;});
    }else{
      var ex=tags.find(function(x){return x.t===d.t;});
      if(ex){ex.note=d.note||'';ex.dur=d.dur;ex.start=COMBAT.round||1;}
      else tags.push({t:d.t,note:d.note||'',dur:d.dur,start:COMBAT.round||1});
    }
  });
  return tags;
}

function setFightMiniOpen(open){
  $('fightMiniSidebar').classList.toggle('mini-open',open);
  $('fightMiniToggle').setAttribute('aria-expanded',String(open));
}
$('fightMiniToggle').onclick=function(){setFightMiniOpen(this.getAttribute('aria-expanded')!=='true');};
function renderFightMini(){
  var box=$('fightMiniSidebar'), list=$('fightMiniList'), round=$('fightMiniRound');
  if(!box||!list||!round)return;
  var onTracker=$('v-tracker').classList.contains('on') || $('v-queue').classList.contains('on');
  var data=(isGM() && typeof S!=='undefined') ? {turn:S.turn,round:S.round,creatures:S.creatures.filter(function(c){return c.active;})} : COMBAT;
  var creatures=data&&Array.isArray(data.creatures)?data.creatures:[];
  var current=data&&data.turn&&creatures.find(function(c){return c.id===data.turn;});
  var active=!!current;
  box.classList.toggle('visible',active&&!onTracker);
  document.body.classList.toggle('has-mini-fight',active&&!onTracker);
  if(!active){list.innerHTML='';round.textContent='';$('fightMiniSummary').textContent='';setFightMiniOpen(false);return;}
  round.textContent='Раунд '+(data.round||1);
  $('fightMiniSummary').textContent=round.textContent+' · '+current.name;
  list.innerHTML=creatures.map(function(c){
    var init=isGM()?initiativeTotal(c):c.init;
    return '<li class="'+(c.pc?'':'npc')+(data.turn===c.id?' current':'')+'"><span>'+esc(c.name)+'</span><small>'+(c.pc?'Игрок':'НПС')+' · инициатива '+(init==null||init===''?'—':esc(init))+(data.turn===c.id?' · Сейчас ход':'')+'</small></li>';
  }).join('');
}
var pushT=null, combatSeen=false, combatBaseline='', combatPending=null, combatInFlight=null, combatTagDocs=[], combatSnapshotCount=0, combatLatest=null;
var combatAcknowledgedTags=new Set();
var combatHistoryWarning='';
var combatPlayerStates=new Map(), playerCombatState=null, playerCombatRequests=[];
var combatNpcLinks=null, combatNpcLinksError='', combatGmState=null, combatGmStateError='';
var combatRecoveryKey='dnd-initiative-v1-pending';
function storedCombatChange(){
  try{
    var saved=JSON.parse(sessionStorage.getItem(combatRecoveryKey));
    return saved && user && saved.uid===user.uid ? saved : null;
  }catch(e){return null;}
}
function rememberCombatChange(data,history){
  try{sessionStorage.setItem(combatRecoveryKey,JSON.stringify({uid:user.uid,base:combatBaseline,data:data,history:history||[]}));}catch(e){}
}
function forgetCombatChange(){
  try{sessionStorage.removeItem(combatRecoveryKey);}catch(e){}
}
function combatNpcState(c){
  return structuredClone({hp:c.hp??'',tags:c.tags,used:c.used||{},encounter:c.encounter?{hp:c.encounter.hp}:null});
}
function combatData(){
  var active=S.creatures.filter(function(c){return c.active;});
  return upgradeCombatData({
    fightId:S.fightId,round:S.round,turn:S.turn||'',encounterPrepared:!!S.encounterPrepared,
    absentPcIds:S.creatures.filter(function(c){return c.pc&&!c.active;}).map(function(c){return c.pcId;}),
    npcLinks:Object.fromEntries(active.filter(function(c){return !c.pc&&Object.hasOwn(c,'npcId');}).map(function(c){return [c.id,c.npcId];})),
    npcStates:Object.fromEntries(active.filter(function(c){return !c.pc;}).map(function(c){return [c.id,combatNpcState(c)];})),
    reserve:encounterReserve,
    creatures:active.map(function(c){
      var total=initiativeTotal(c), bonus=dexModOf(c);
      return {id:c.id,name:c.name,pc:!!c.pc,init:total==null?'':total,initRoll:c.init===''||c.init==null?'':+c.init,
        initMod:bonus==null?0:bonus,...(c.initGroup?{initGroup:c.initGroup}:{}),tags:c.pc?c.tags.map(function(t){
          return {t:t.t,note:t.note||'',dur:t.dur==null?'':t.dur,start:t.start==null?0:t.start};
        }):[]};
    })
  });
}
function upgradeCombatData(data){
  if(data.stateVersion===2) return data;
  return Object.assign({npcLinks:{}},data,{stateVersion:2,revision:newFightId()});
}
function combatPublicData(data){
  var shared={
    fightId:data.fightId,round:data.round,turn:data.turn||'',absentPcIds:data.absentPcIds||[],
    stateVersion:2,revision:data.revision,encounterPrepared:data.encounterPrepared===true,
    creatures:data.creatures.map(function(row){
      return {id:row.id,name:row.name,pc:!!row.pc,init:row.init==null?'':row.init,
        initRoll:sharedInitiativeRoll(row),initMod:Number(row.initMod)||0,...(!row.pc&&row.initGroup?{initGroup:row.initGroup}:{})};
    })
  };
  // Private data is paired with every new revision, including fights without NPCs.
  if(data.npcDetailsRevision===data.revision || Object.hasOwn(data,'npcLinks')){
    shared.npcDetailsRevision=data.revision;
  }else if(data.npcLinksRevision===data.revision){
    shared.npcLinksRevision=data.revision;
  }
  return shared;
}
function combatVersion(data){
  if(!data || !data.fightId || !Array.isArray(data.creatures)) return '';
  var shared=data.stateVersion===2?combatPublicData(data):data;
  var version=[shared.fightId,shared.round,shared.turn||'',shared.absentPcIds||[],shared.creatures];
  if(shared.stateVersion===2) version.push(shared.revision);
  if(shared.encounterPrepared) version.push('prepared');
  if(shared.npcLinksRevision) version.push(shared.npcLinksRevision);
  if(shared.npcDetailsRevision) version.push('details',shared.npcDetailsRevision);
  return JSON.stringify(version,function(key,value){
    if(!value || typeof value!=='object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(function(k){return [k,value[k]];}));
  });
}
function combatStatus(message,retry){
  $('combatMessage').textContent=message||combatHistoryWarning;
  $('retryCombat').hidden=!retry;
}
function sharedInitiativeRoll(row){
  if(row.initRoll!=null) return row.initRoll;
  return row.init==null||row.init===''?'':Number(row.init)-(Number(row.initMod)||0);
}
function restoreSharedCombat(data,localProposal){
  if(!combatVersion(data)) return;
  var stored=load();
  var local=stored.fightId===data.fightId?stored:(S.fightId===data.fightId?S:null);
  var byId=new Map(local?local.creatures.map(function(c){return [c.id,c];}):[]);
  var privateData=localProposal?data:matchingGmCombat(data)?combatGmState:matchingNpcLinks(data)?combatNpcLinks:null;
  var links=privateData?.npcLinks||privateData?.links;
  encounterReserve=privateData?.reserve||[];
  var creatures=data.creatures.map(function(row){
    var old=byId.get(row.id), c=Object.assign({},old);
    var tags=row.pc?sharedPcTags(data,row,localProposal):((old&&old.tags)||[]);
    Object.assign(c,{id:row.id,name:row.pc&&row.name==='Амелия'?'Омела':row.name,pc:!!row.pc,active:true,init:sharedInitiativeRoll(row),
      sharedInitMod:Number(row.initMod)||0,tags:tags});
    if(!c.pc && row.initGroup) c.initGroup=row.initGroup;
    else delete c.initGroup;
    if(c.pc) c.pcId=String(c.id).replace(/^pc-/,'');
    else{
      if(links && Object.hasOwn(links,row.id)) c.npcId=links[row.id];
      var npcState=privateData?.npcStates?.[row.id];
      c.npcSynced=!!npcState;
      if(npcState){
        Object.assign(c,npcState,{encounter:npcState.encounter?{hp:npcState.encounter.hp}:null});
      }
      else {
        if(!old) c.recovered=true;
        readNpcLocalFields(c,data.fightId);
      }
    }
    return c;
  });
  var absent=data.absentPcIds||(local?local.creatures.filter(function(c){return c.pc&&!c.active;}).map(function(c){return c.pcId;}):[]);
  var activeIds=new Set(creatures.map(function(c){return c.id;}));
  absent.forEach(function(pcId){
    var id='pc-'+pcId;
    if(activeIds.has(id)) return;
    creatures.push(Object.assign({name:'Без имени'},byId.get(id),{id:id,pcId:pcId,pc:true,active:false,init:'',tags:[]}));
  });
  S=Object.assign(fresh(),{fightId:data.fightId,round:data.round||1,turn:data.turn||null,creatures:creatures,
    seq:local?local.seq||0:0,npcs:stored.npcs||{},encounterPrepared:data.encounterPrepared===true});
  syncPlayerCharacters();
  linkRecoveredNpcs();
}
function sharedPcTags(data,row,localProposal){
  if(data.stateVersion!==2 || localProposal){
    return (row.tags||[]).map(function(t){return Object.assign({},t);});
  }
  var own=matchingPlayerState(data,row);
  return ((own&&own.tags)||[]).map(function(t){return Object.assign({},t);});
}
function matchingPlayerState(data,row){
  if(data.stateVersion!==2) return null;
  var state=combatPlayerStates.get(String(row.id).replace(/^pc-/,''));
  return state && state.fightId===data.fightId && state.revision===data.revision ? state : null;
}
function receiveCombatPlayerStates(sn){
  combatPlayerStates=new Map(sn.docs.map(function(doc){return [doc.id,doc.data()];}));
  if(combatSnapshotCount) showSharedCombat();
}
function matchingNpcLinks(data){
  return combatNpcLinks && combatNpcLinks.fightId===data.fightId && combatNpcLinks.revision===data.revision;
}
function receiveCombatNpcLinks(doc){
  combatNpcLinks=doc.exists?doc.data():null;
  combatNpcLinksError='';
  if(combatSnapshotCount) showSharedCombat();
}
function matchingGmCombat(data){
  return combatGmState && combatGmState.fightId===data.fightId && combatGmState.revision===data.revision;
}
function receiveCombatGmState(doc){
  combatGmState=doc.exists?doc.data():null;
  combatGmStateError='';
  if(combatSnapshotCount) showSharedCombat();
}
function canEditSharedCombat(){
  if(combatSeen) return true;
  combatStatus('Загружаем очередь и состояния героев…');
  return false;
}
function linkRecoveredNpcs(){
  if(!isGM() || !Array.isArray(NPCS)) return;
  S.creatures.forEach(function(c){
    if(!c.recovered || c.pc) return;
    // An empty ID marks a creature added without a source stat block.
    if(c.npcId===''){delete c.recovered;return;}
    var npc=c.npcId?npcOf(c):npcByName(String(c.name||''));
    if(!npc) return;
    c.npcId=npc.id;
    if(c.hp==null){var max=numOf(npc.hp);c.hp=max==null?'':max;}
    delete c.recovered;
  });
}
function receiveSharedCombat(data){
  combatSnapshotCount++;
  combatLatest=data;
  showSharedCombat();
}
function showSharedCombat(){
  var data=combatLatest, version=combatVersion(data);
  if(combatPending || combatInFlight) return;
  if(version && data.npcDetailsRevision===data.revision && data.npcDetailsRevision && !matchingGmCombat(data)){
    combatSeen=false;
    combatStatus(combatGmStateError || 'Загружаем данные НПС и резерв…');
    return;
  }
  if(version && data.npcDetailsRevision!==data.revision && data.npcLinksRevision && data.npcLinksRevision===data.revision && !matchingNpcLinks(data)){
    combatSeen=false;
    combatStatus(combatNpcLinksError || 'Загружаем статблоки НПС…');
    return;
  }
  if(data && data.stateVersion===2 && data.creatures.some(function(row){return row.pc&&!matchingPlayerState(data,row);})){
    combatSeen=false;
    combatStatus('Загружаем состояния героев…');
    return;
  }
  if(!combatSeen) combatStatus('');
  combatSeen=true;
  if(version!==combatBaseline){
    var hadCombat=!!combatBaseline;
    combatBaseline=version;
    if(version) restoreSharedCombat(data);
    else if(hadCombat) resetLocalCombat();
    render();
  }
  showCombatRecovery();
  drainCombatTags();
}
function resetLocalCombat(){
  var names=S.npcs;
  S=fresh(); S.npcs=names; encounterReserve=[]; syncPlayerCharacters();
}
function showCombatRecovery(){
  var saved=storedCombatChange();
  if(!saved) return;
  if(combatVersion(saved.data)===combatBaseline){
    forgetCombatChange();
    combatStatus('');
  }else{
    combatStatus('В этой вкладке есть бой, сохранение которого база ещё не подтвердила.',true);
  }
}
function pushCombat(historyEvent){
  if(!fdb || !isGM()) return;
  var queued=combatPending&&combatPending!==combatInFlight?combatPending:null;
  var history=queued&&queued.history?queued.history.slice():[];
  if(historyEvent && !S.encounterPrepared) history.push(historyEvent);
  combatPending={data:combatData(),refs:queued?queued.refs:[],manual:true,history:history};
  rememberCombatChange(combatPending.data,(combatInFlight&&combatInFlight.history||[]).concat(history));
  combatStatus('Ожидаем сохранения боя…');
  clearTimeout(pushT);
  pushT=setTimeout(function(){pushT=null;flushCombat();},600);
}
function flushCombat(){
  if(!fdb || !isGM() || !combatPending || combatInFlight) return;
  var job=combatPending, session=contentSession, snapshotCount=combatSnapshotCount;
  if(job.data) job.data=upgradeCombatData(job.data);
  var expected=job.base!=null?job.base:combatBaseline;
  var ref=fdb.collection('combat').doc('state');
  combatInFlight=job;
  combatStatus('Сохранение боя…');
  // Compare only the shared fight. Settings use the same document and can change independently.
  function runFightTransaction(withHistory){
    return fdb.runTransaction(async function(tx){
      var doc=await tx.get(ref);
      if(session!==contentSession) throw new Error('Аккаунт сменился во время сохранения.');
      var remote=doc.exists?doc.data():null, actual=combatVersion(remote);
      var desired=job.data?combatVersion(job.data):expected;
      if(actual!==expected && actual!==desired){
        var conflict=new Error('Очередь боя обновилась в другом окне.');
        conflict.remoteCombat=remote;
        throw conflict;
      }
      var results=await Promise.all([
        Promise.all(job.refs.map(function(tag){return tx.get(tag);})),
        withHistory && job.data && actual!==desired ? prepareFightHistory(tx,job.history) : null
      ]);
      var requests=results[0], writeHistory=results[1];
      if(session!==contentSession) throw new Error('Аккаунт сменился во время сохранения.');
      var missing=requests.filter(function(tag){return !tag.exists;}).map(function(tag){return tag.id;});
      if(job.data && actual!==desired && missing.length){
        var stale=new Error('Часть заявок уже обработана.');
        stale.remoteCombat=remote;
        stale.missingTags=missing;
        throw stale;
      }
      if(job.data && actual!==desired){
        var shared=combatPublicData(job.data);
        tx.set(ref,shared,{merge:true});
        tx.set(fdb.collection('combat').doc('gmState'),{
          fightId:job.data.fightId,revision:job.data.revision,links:job.data.npcLinks||{},
          npcStates:job.data.npcStates||{},reserve:job.data.reserve||[]
        });
        job.data.creatures.filter(function(row){
          return row.pc;
        }).forEach(function(row){
          var pcId=String(row.id).replace(/^pc-/,'');
          tx.set(fdb.collection('combatPlayerStates').doc(pcId),{
            fightId:job.data.fightId,revision:job.data.revision,tags:row.tags||[]
          });
        });
      }
      // Acknowledge player requests in the same write that publishes their result.
      requests.forEach(function(tag){if(tag.exists)tx.delete(tag.ref);});
      if(writeHistory) writeHistory();
      return remote && remote.fightId;
    });
  }
  var withHistory=!!(job.history&&job.history.length&&!job.historySkipped);
  runFightTransaction(withHistory).catch(function(err){
    if(!withHistory || session!==contentSession ||
      !['permission-denied','resource-exhausted','invalid-argument'].includes(err.code)) throw err;
    job.historySkipped=true;
    return runFightTransaction(false);
  }).then(function(priorFightId){
    if(session!==contentSession) return;
    combatInFlight=null;
    if(job.data){
      combatBaseline=combatVersion(job.data);
      if(S.fightId===job.data.fightId && job.data.npcStates){
        S.creatures.forEach(function(c){if(Object.hasOwn(job.data.npcStates,c.id)) c.npcSynced=true;});
      }
    }
    var sent=new Set(job.refs.map(function(tag){return tag.id;}));
    sent.forEach(function(id){combatAcknowledgedTags.add(id);});
    combatTagDocs=combatTagDocs.filter(function(doc){return !sent.has(doc.id);});
    if(job.data && priorFightId && job.data.fightId!==priorFightId) discardNpcLocalFields(priorFightId);
    if(job.history&&job.history.length){
      combatHistoryWarning=job.historySkipped?'Бой сохранён. Не удалось записать события в журнал.':'';
    }
    if(combatPending===job){
      combatPending=null;
      if(job.manual) forgetCombatChange();
    }
    if(combatPending){
      if(combatPending.manual) rememberCombatChange(combatPending.data,combatPending.history);
      if(!pushT) flushCombat();
      return;
    }
    combatStatus('');
    showCombatRecovery();
    var received=combatVersion(combatLatest);
    if(combatSnapshotCount!==snapshotCount && received!==expected && received!==combatBaseline) receiveSharedCombat(combatLatest);
    else drainCombatTags();
  }).catch(function(err){
    if(session!==contentSession) return;
    combatInFlight=null;
    if(Object.prototype.hasOwnProperty.call(err,'remoteCombat')){
      if(job.manual || combatPending.manual) forgetCombatChange();
      clearTimeout(pushT); pushT=null; combatPending=null;
      if(err.missingTags){
        err.missingTags.forEach(function(id){combatAcknowledgedTags.add(id);});
        combatTagDocs=combatTagDocs.filter(function(doc){return !combatAcknowledgedTags.has(doc.id);});
        combatBaseline='';
      }
      receiveSharedCombat(err.remoteCombat);
      if(job.manual || !err.missingTags) combatStatus('Бой изменился в другом окне. Показана свежая очередь. Повторите последнее действие.');
      drainCombatTags();
      return;
    }
    combatPending.refs=Array.from(new Set(job.refs.concat(combatPending.refs)));
    if(combatPending!==job && job.history && !job.historySkipped){
      combatPending.history=job.history.concat(combatPending.history||[]);
    }
    if(combatPending.manual) rememberCombatChange(combatPending.data,combatPending.history);
    combatStatus('Не удалось сохранить бой: '+err.message,true);
  });
}
function retryCombatSave(){
  if(combatPending){flushCombat();return;}
  var saved=storedCombatChange();
  if(!saved || !isGM()) return;
  combatPending={data:saved.data,refs:[],manual:true,base:saved.base,history:saved.history||[]};
  if(saved.base===combatBaseline){restoreSharedCombat(saved.data,true);render();}
  flushCombat();
}
function resetCombatSync(){
  clearTimeout(pushT); pushT=null; combatSeen=false; combatBaseline='';
  combatPending=null; combatInFlight=null; combatTagDocs=[]; combatSnapshotCount=0; combatLatest=null;
  combatAcknowledgedTags.clear();
  combatHistoryWarning='';
  combatPlayerStates.clear(); playerCombatState=null; playerCombatRequests=[];
  combatNpcLinks=null; combatNpcLinksError=''; combatGmState=null; combatGmStateError='';
  encounterReserve=[];
  combatStatus('');
}
$('retryCombat').onclick=retryCombatSave;
window.addEventListener('online',flushCombat);
