var fightHistoryRequest=0, fightHistorySelection='', fightHistoryDeletion=null;
var historyDateFormat=new Intl.DateTimeFormat('ru-RU',{
  day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'
});
var historyTimeFormat=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Moscow'});

function newFightHistoryEvent(kind,name){
  var current=find(S.turn);
  var event={id:newFightId(),fightId:S.fightId,kind:kind,at:Date.now(),round:S.round,
    name:historyName(name==null?(current&&current.name):name)};
  if(kind==='start'){
    event.participants=S.creatures.filter(function(c){return c.active;}).map(function(c){
      return {name:historyName(c.name),initiative:initiativeTotal(c),pc:!!c.pc};
    });
  }
  return event;
}
function newNpcHistoryEvent(kind,creature,value){
  var event=newFightHistoryEvent(kind,creature.name);
  event.creatureId=creature.id;
  if(typeof value==='number') event.amount=value;
  else event.condition=value;
  return event;
}
function historyName(value){return [...String(value||'')].slice(0,120).join('');}
function historyCampaignDate(calendar){
  var overrides=calendar.leapOverrides||{};
  var day=Number.isSafeInteger(calendar.currentAbs)&&calendar.currentAbs>=0
    ?calImperialDate(calendar.currentAbs,overrides)
    :calImperialYear(987,overrides).find(function(d){return d.month===6 && d.day===21;});
  if(!day) return '';
  var label=day.type==='holiday'?day.holiday:day.day+' день '+CAL_IMP_MONTHS[day.month];
  return label+', '+day.year+' год';
}
function fightHistoryRef(id){return fdb.collection('combatHistory').doc(id);}
function fightJournalRef(ref){return ref.collection('journal').doc('data');}

// Read the journal before writing the battle so a committed turn and its entry agree.
async function prepareFightHistory(tx,events){
  var groups=new Map(), calendarRead;
  events.forEach(function(event){
    if(!groups.has(event.fightId)) groups.set(event.fightId,[]);
    groups.get(event.fightId).push(event);
  });
  var writes=await Promise.all(Array.from(groups,async function(pair){
    var ref=fightHistoryRef(pair[0]), actions=pair[1], detail=fightJournalRef(ref);
    var snapshot=await tx.get(ref), meta=snapshot.exists?snapshot.data():null;
    if(meta && meta.deleted) return null;
    var first=actions.find(function(event){return event.kind==='start' || event.creatureId;});
    if(!meta && !first) return null;
    if(!meta){
      if(!calendarRead) calendarRead=tx.get(fdb.collection('calendar').doc('state'));
      var calendar=await calendarRead;
      meta={startedAt:first.at,campaignDate:historyCampaignDate(calendar.exists?calendar.data():{}),endedAt:null,rounds:0};
    }
    var previous=await tx.get(detail), journal=previous.exists?previous.data():{participants:[],events:[]};
    var savedIds=new Set(journal.events.map(function(event){return event.id;}));
    var started=journal.events.some(function(event){return event.kind==='start' || event.kind==='restart';});
    actions.forEach(function(action){
      if(savedIds.has(action.id)) return;
      savedIds.add(action.id);
      var kind=action.kind;
      if(kind==='start'){
        if(started) kind='restart';
        else journal.participants=action.participants;
        started=true;
      }
      var entry={id:action.id,kind:kind,round:action.round,name:action.name,at:action.at};
      if(action.creatureId) entry.creatureId=action.creatureId;
      if(action.amount!=null) entry.amount=action.amount;
      if(action.condition!=null) entry.condition=action.condition;
      journal.events.push(entry);
      meta.rounds=Math.max(meta.rounds,action.round);
      if(kind==='end') meta.endedAt=action.at;
    });
    return function(){tx.set(ref,meta);tx.set(detail,journal);};
  }));
  return function(){writes.forEach(function(write){if(write) write();});};
}

function resetFightHistory(){
  fightHistoryRequest++; fightHistorySelection=''; fightHistoryDeletion=null;
  $('historyList').replaceChildren();
  $('historyDetails').innerHTML='<p class="note">Выберите бой из списка.</p>';
  $('historyStatus').textContent='';
}
function historyTitle(meta){
  return historyDateFormat.format(new Date(meta.startedAt))+(meta.campaignDate?' ('+meta.campaignDate+')':'');
}
function historyListItem(meta,id,selected){
  return '<li><a class="btn" href="#statistics/'+escA(id)+'"'+(id===selected?' aria-current="page"':'')+'>'+
    esc(historyTitle(meta))+'<small>'+esc(historyTimeFormat.format(new Date(meta.startedAt)))+
    ' · '+(meta.endedAt?'Завершён':'Не завершён')+'</small></a></li>';
}
async function openFightHistory(id){
  var request=++fightHistoryRequest;
  fightHistorySelection=id;
  $('historyList').innerHTML='<li class="note">Загрузка…</li>';
  $('historyDetails').innerHTML='<p class="note">'+(id?'Загрузка журнала…':'Выберите бой из списка.')+'</p>';
  $('historyStatus').textContent='';
  if(!fdb){$('historyList').innerHTML='<li class="note">Нет подключения к базе.</li>';return;}
  try{
    var list=await fdb.collection('combatHistory').orderBy('startedAt','desc').get();
    if(request!==fightHistoryRequest) return;
    $('historyList').innerHTML=list.docs.map(function(doc){return historyListItem(doc.data(),doc.id,id);}).join('')||
      '<li class="note">Бои ещё не записаны.</li>';
    if(!id) return;
    var doc=list.docs.find(function(row){return row.id===id;});
    if(!doc){$('historyDetails').innerHTML='<p class="note">Запись боя не найдена.</p>';return;}
    var journal=await fightJournalRef(doc.ref).get();
    if(request!==fightHistoryRequest) return;
    if(!journal.exists){$('historyDetails').innerHTML='<p class="note">Запись боя не найдена.</p>';return;}
    renderFightHistoryDetails(id,doc.data(),journal.data());
  }catch(error){
    if(request!==fightHistoryRequest) return;
    $('historyList').replaceChildren();
    $('historyDetails').replaceChildren();
    $('historyStatus').textContent='Не удалось загрузить журнал: '+error.message;
  }
}
function historyEventText(event,instanceNumber){
  var types={start:'Бой начат',restart:'Бой начат заново',next:'Следующий ход',previous:'Ход назад',
    removed:'Текущий участник убран из очереди',end:'Бой завершён'};
  if(event.creatureId){
    var action={
      damage:'Урон '+event.amount+' ХП',healing:'Лечение +'+event.amount+' ХП',
      conditionApplied:'Наложено состояние «'+event.condition+'»',
      conditionRemoved:'Снято состояние «'+event.condition+'»'
    };
    var name=event.name+(instanceNumber?' (№ '+instanceNumber+')':'');
    return [historyTimeFormat.format(new Date(event.at)),event.round?'Раунд '+event.round:'',
      name,action[event.kind]].filter(Boolean).join(' · ');
  }
  return 'Раунд '+event.round+' · '+(types[event.kind]||'Ход')+
    (event.name && event.kind!=='end'?' · '+event.name:'');
}
function renderFightHistoryDetails(id,meta,journal){
  var roster=journal.participants.map(function(person){
    return '<li>'+esc(person.name)+' · '+(person.pc?'Герой':'NPC')+' · инициатива '+
      (person.initiative==null?'—':esc(person.initiative))+'</li>';
  }).join('');
  var instances=new Map();
  journal.events.forEach(function(event){
    if(!event.creatureId) return;
    if(!instances.has(event.name)) instances.set(event.name,new Map());
    var ids=instances.get(event.name);
    if(!ids.has(event.creatureId)) ids.set(event.creatureId,ids.size+1);
  });
  var entries=journal.events.map(function(event){
    var ids=instances.get(event.name);
    var instanceNumber=ids && ids.size>1?ids.get(event.creatureId):null;
    return '<li>'+esc(historyEventText(event,instanceNumber))+'</li>';
  }).join('');
  $('historyDetails').innerHTML='<h2>'+esc(historyTitle(meta))+'</h2><p class="note">'+(meta.endedAt?'Бой завершён':'Бой не завершён')+
    ' · Раундов: '+esc(meta.rounds)+'</p><h3>Участники на старте</h3><ul>'+roster+
    '</ul><h3>Ход боя</h3><ol class="statistics-events">'+entries+'</ol>'+
    (isGM()?'<button type="button" id="historyDelete">Удалить запись</button>':'');
  if(isGM()) $('historyDelete').onclick=function(){deleteFightHistory(id,meta);};
}
async function deleteFightHistory(id,meta){
  if(!isGM() || !fdb || fightHistoryDeletion || !confirm('Удалить запись боя за '+historyTitle(meta)+'?')) return;
  var action={}, session=contentSession, ref=fightHistoryRef(id);
  fightHistoryDeletion=action;
  $('historyDelete').disabled=true;
  $('historyStatus').textContent='Удаление записи…';
  try{
    var batch=fdb.batch();
    // Clear all history data. The marker keeps an active test fight from recreating its journal.
    batch.set(ref,{deleted:true});
    batch.delete(fightJournalRef(ref));
    await batch.commit();
    if(session===contentSession && fightHistorySelection===id && location.hash==='#statistics/'+id) location.hash='#statistics';
  }catch(error){
    if(session===contentSession && fightHistorySelection===id){
      $('historyStatus').textContent='Не удалось удалить запись: '+error.message;
      if($('historyDelete')) $('historyDelete').disabled=false;
    }
  }finally{
    if(fightHistoryDeletion===action) fightHistoryDeletion=null;
  }
}
