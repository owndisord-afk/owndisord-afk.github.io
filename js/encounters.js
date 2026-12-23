const ENCOUNTER_LIMIT=100;
const ENCOUNTER_HP_LIMIT=999999;
let encounterTemplates=[];
let encountersLoaded=false;
let encounterDraft=null;
let encounterSaving=false;
let reserveSignature='';

function receiveEncounterTemplates(snapshot){
  encounterTemplates=docs(snapshot).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  encountersLoaded=true;
  $('encounterStatus').textContent=encounterTemplates.length?'':'Шаблонов пока нет.';
  renderEncounterTemplates();
}

function encounterLoadError(error){
  encountersLoaded=false;
  encounterTemplates=[];
  renderEncounterTemplates();
  $('encounterStatus').textContent='Не удалось загрузить шаблоны: '+error.message;
}

function resetEncounters(){
  encounterTemplates=[];
  encountersLoaded=false;
  encounterDraft=null;
  encounterSaving=false;
  $('encounterDialog').close();
  $('encounterForm').reset();
  $('encounterGroups').replaceChildren();
  $('encounterNpc').replaceChildren();
  $('encounterTitle').textContent='';
  $('encounterDescriptionPreview').textContent='';
  $('encounterReserve').open=false;
  $('encounterStatus').textContent='Загружаем шаблоны…';
  renderEncounterTemplates();
}

function templateParticipantCount(groups){
  return groups.reduce((total,group)=>total+group.members.length,0);
}

function renderEncounterTemplates(){
  $('encounterNew').disabled=!encountersLoaded;
  $('encounterTemplates').innerHTML=encounterTemplates.map(template=>
    '<article class="encounter-template"><div class="encounter-template-heading"><h2>'+esc(template.name)+'</h2>'+
    '<span class="encounter-template-total">НПС: '+templateParticipantCount(template.groups)+'</span></div>'+
    (template.description?'<p class="encounter-template-description">'+esc(template.description)+'</p>':'')+
    '<ul class="encounter-template-roster" aria-label="Состав шаблона">'+
    template.groups.map(group=>'<li>'+esc(group.name)+' <b>× '+group.members.length+'</b></li>').join('')+'</ul>'+
    '<div class="encounter-template-actions" data-template="'+escA(template.id)+'">'+
    '<button type="button" data-action="edit">Редактировать</button>'+
    '<button type="button" data-action="copy">Дублировать</button>'+
    '<button type="button" data-action="delete">Удалить</button></div></article>'
  ).join('');
  $('encounterStart').innerHTML='<option value="">Из шаблона…</option>'+encounterTemplates.map(template=>
    '<option value="'+escA(template.id)+'">'+esc(template.name)+'</option>'
  ).join('');
  renderEncounterCombat();
}

function renderEncounterPicker(){
  const select=$('encounterNpc');
  const previouslySelected=select.value;
  const choices=(NPCS||[]).slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  select.innerHTML='<option value="">'+(NPCS?'Выберите НПС':'База НПС недоступна')+'</option>'+
    choices.map(npc=>'<option value="'+escA(npc.id)+'">'+esc(npc.name)+'</option>').join('');
  if(choices.some(npc=>npc.id===previouslySelected)) select.value=previouslySelected;
  select.disabled=!choices.length;
  $('encounterAdd').disabled=!choices.length;
}

function encounterFormStatus(message){
  $('encounterFormStatus').textContent=message;
}

function openEncounter(template,mode){
  if(!isGM() || !encountersLoaded || $('encounterDialog').open) return;
  const launch=mode==='launch';
  const copy=mode==='copy';
  const name=template?.name||'';
  encounterDraft={mode,source:mode==='edit'?template:null,groups:structuredClone(template?.groups||[])};
  if(launch) encounterDraft.groups.forEach(group=>group.members.forEach(member=>{member.selected=true;}));
  $('encounterName').value=copy?name.slice(0,112)+' (копия)':name;
  $('encounterName').disabled=launch;
  $('encounterDescription').value=template?.description||'';
  $('encounterMetadata').hidden=launch;
  $('encounterPicker').hidden=launch;
  $('encounterDescriptionPreview').textContent=launch?template.description:'';
  $('encounterDescriptionPreview').hidden=!launch || !template.description;
  $('encounterTitle').textContent=launch?name:mode==='new'?'Новый шаблон боя':copy?'Копия шаблона':'Редактирование шаблона';
  $('encounterHint').hidden=!launch;
  $('encounterLaunchCount').hidden=!launch;
  const submitLabel=launch?'Добавить НПС из «'+name+'»':'Сохранить';
  $('encounterSubmit').querySelector('span').textContent=submitLabel;
  $('encounterSubmit').title=submitLabel;
  $('encounterSubmit').disabled=false;
  $('encounterCancel').disabled=false;
  encounterFormStatus('');
  renderEncounterPicker();
  renderEncounterGroups();
  $('encounterDialog').showModal();
  $('encounterBody').scrollTop=0;
  if(launch) $('encounterGroups').querySelector('[data-field=selected]')?.focus({preventScroll:true});
  else $('encounterName').focus({preventScroll:true});
}

function encounterNotes(person){
  const features=person.features?'<p><b>Особенности</b> '+esc(person.features)+'</p>':'';
  const comment=person.comment?'<p><b>Комментарий ГМа</b> '+esc(person.comment)+'</p>':'';
  return features||comment?'<div class="encounter-notes">'+features+comment+'</div>':'';
}

function renderEncounterGroups(){
  if(!encounterDraft) return;
  const launch=encounterDraft.mode==='launch';
  const groups=encounterDraft.groups;
  const total=templateParticipantCount(groups);
  $('encounterGroups').innerHTML=groups.map((group,index)=>{
    const count=group.members.length;
    return '<section class="encounter-group" data-group="'+index+'"><div class="encounter-group-heading">'+
      '<h3>'+esc(group.name)+'</h3><label class="encounter-quantity">Кол-во <input type="number" data-count min="'+(launch?0:1)+
      '" max="'+(ENCOUNTER_LIMIT-total+count)+'" value="'+count+'" aria-label="'+escA('Количество: '+group.name)+'" required></label>'+
      (launch?'':'<button type="button" data-remove>Убрать группу</button>')+'</div>'+
      '<div class="encounter-members">'+renderEncounterMembers(group,launch)+'</div></section>';
  }).join('') || '<p class="encounter-empty">Выберите НПС из базы, чтобы собрать состав боя.</p>';
  renderEncounterLaunchCount();
}

function renderEncounterLaunchCount(){
  if(encounterDraft.mode!=='launch') return;
  const total=templateParticipantCount(encounterDraft.groups);
  const active=encounterDraft.groups.reduce((sum,group)=>sum+group.members.filter(member=>member.selected).length,0);
  $('encounterLaunchCount').innerHTML='<span>В инициативе <b>'+active+'</b></span><span>В резерве <b>'+(total-active)+'</b></span>';
}

function encounterMemberName(group,index){
  return group.members[index].name?.trim() || group.name+(group.members.length>1?' '+(index+1):'');
}

function renderEncounterMembers(group,launch){
  return group.members.map((member,i)=>{
    const label='Экземпляр '+(i+1);
    const fullName=group.name+', '+label.toLowerCase();
    return '<div class="encounter-member" data-member="'+i+'">'+
      '<div class="encounter-member-name">'+
      (launch?'<label class="encounter-check"><input type="checkbox" data-field="selected" aria-label="'+escA('В очередь: '+fullName)+
        '"'+(member.selected?' checked':'')+'></label>':'')+
      '<label class="encounter-fight-name">Имя в бою<input type="text" data-field="name" maxlength="120" value="'+
      escA(encounterMemberName(group,i))+'" aria-label="'+escA('Имя в бою: '+fullName)+'"></label></div>'+
      '<label class="encounter-hp">ХП <input type="number" data-field="hp" min="0" max="'+ENCOUNTER_HP_LIMIT+
      '" value="'+escA(member.hp)+'" aria-label="'+escA('ХП: '+fullName)+'" required></label>'+
      (launch?'':
        '<details class="encounter-member-notes"'+(member.features||member.comment?' open':'')+'><summary>Особенности и комментарий</summary>'+
        '<div><label>Особенности<textarea data-field="features" maxlength="400" rows="2">'+esc(member.features)+'</textarea></label>'+
        '<label>Комментарий ГМа<textarea data-field="comment" maxlength="400" rows="2">'+esc(member.comment)+'</textarea></label></div></details>')+
      '</div>';
  }).join('');
}

function addEncounterNpc(){
  if(!isGM() || !encounterDraft || encounterDraft.mode==='launch' || encounterSaving) return;
  const npc=(NPCS||[]).find(row=>row.id===$('encounterNpc').value);
  if(!npc){encounterFormStatus('Выберите НПС из базы.');return;}
  const groups=encounterDraft.groups;
  if(templateParticipantCount(groups)>=ENCOUNTER_LIMIT){
    encounterFormStatus('В одном шаблоне может быть до '+ENCOUNTER_LIMIT+' участников.');
    return;
  }
  let group=groups.find(row=>row.npcId===npc.id);
  if(!group){
    const baseHp=numOf(npc.hp);
    group={npcId:npc.id,name:npc.name,defaultHp:baseHp>=0 && baseHp<=ENCOUNTER_HP_LIMIT?(baseHp??''):'',members:[]};
    groups.push(group);
  }
  group.members.push({hp:group.defaultHp,features:'',comment:''});
  encounterFormStatus('');
  renderEncounterGroups();
}

function updateEncounterMember(event){
  const field=event.target.dataset.field;
  if(!field || !encounterDraft || encounterSaving) return;
  const group=encounterDraft.groups[event.target.closest('[data-group]').dataset.group];
  const member=group.members[event.target.closest('[data-member]').dataset.member];
  if(field==='selected'){
    member.selected=event.target.checked;
    renderEncounterLaunchCount();
  }else member[field]=event.target.value;
}

function resizeEncounterGroup(event){
  if(!event.target.hasAttribute('data-count') || !encounterDraft || encounterSaving) return;
  if(!event.target.reportValidity()) return;
  const box=event.target.closest('[data-group]');
  const group=encounterDraft.groups[box.dataset.group];
  const count=event.target.valueAsNumber;
  const launch=encounterDraft.mode==='launch';
  if(count===group.members.length) return;
  group.members.splice(count);
  while(group.members.length<count){
    group.members.push({hp:group.defaultHp,features:'',comment:'',...(launch?{selected:true}:{})});
  }
  box.querySelector('.encounter-members').innerHTML=renderEncounterMembers(group,launch);
  const remaining=ENCOUNTER_LIMIT-templateParticipantCount(encounterDraft.groups);
  $('encounterGroups').querySelectorAll('[data-count]').forEach((input,index)=>{
    input.max=remaining+encounterDraft.groups[index].members.length;
  });
  renderEncounterLaunchCount();
}

function prepareEncounterRoster(groups){
  return groups.flatMap(group=>group.members.map((member,i)=>({
    id:newFightId(),npcId:group.npcId,name:encounterMemberName(group,i),
    hp:Number(member.hp),features:member.features,comment:member.comment,selected:member.selected
  })));
}

function activeEncounterNpc(participant){
  const {id,npcId,name,hp}=participant;
  return {id,npcId,name,hp,pc:false,active:true,init:'',tags:[],used:{},npcSynced:true,
    encounter:{hp}};
}

function stageEncounter(){
  if(encounterInProgress()){
    encounterFormStatus('Сначала завершите текущий бой.');
    return;
  }
  if(!canEditSharedCombat()){
    encounterFormStatus($('combatMessage').textContent);
    return;
  }
  const roster=prepareEncounterRoster(encounterDraft.groups);
  if(!roster.length){encounterFormStatus('Оставьте хотя бы одного НПС.');return;}
  const active=roster.filter(row=>row.selected);
  const pcs=S.creatures.filter(creature=>creature.pc);
  if((S.creatures.some(creature=>!creature.pc) || encounterReserve.length) &&
    !confirm('Заменить подготовленных НПС в очереди и резерве участниками этого шаблона?')) return;

  S=Object.assign(fresh(),{npcs:S.npcs,creatures:pcs.concat(active.map(activeEncounterNpc)),encounterPrepared:true});
  encounterReserve=roster.filter(row=>!row.selected).map(({selected,...participant})=>participant);
  $('encounterReserve').open=false;
  $('encounterDialog').close();
  renderCombatChange();
}

function encounterTemplateVersion({name,description,groups}){
  return JSON.stringify({name,description,groups},(key,value)=>{
    if(!value || typeof value!=='object' || Array.isArray(value)) return value;
    // Firestore map fields may arrive in different orders. Group and member order still matters.
    return Object.fromEntries(Object.keys(value).sort().map(field=>[field,value[field]]));
  });
}

function writeEncounterTemplate(source,replacement){
  const ref=fdb.collection('encounterTemplates').doc(source?.id);
  const session=contentSession;
  if(!source) return ref.set(replacement);
  return fdb.runTransaction(async tx=>{
    const current=await tx.get(ref);
    if(session!==contentSession) throw new Error('Аккаунт сменился.');
    if(!current.exists || encounterTemplateVersion(current.data())!==encounterTemplateVersion(source)){
      throw new Error('Шаблон изменился в другом окне. Откройте его заново.');
    }
    if(replacement) tx.set(ref,replacement);
    else tx.delete(ref);
  });
}

async function saveEncounterTemplate(){
  const name=$('encounterName').value.trim();
  if(!name){encounterFormStatus('Введите название.');return;}
  if(!encounterDraft.groups.length){encounterFormStatus('Добавьте хотя бы одного НПС.');return;}
  const replacement={name,description:$('encounterDescription').value.trim(),groups:encounterDraft.groups.map(group=>({
    ...group,members:group.members.map(member=>({
      name:member.name?.trim()||'',hp:Number(member.hp),features:member.features.trim(),comment:member.comment.trim()
    }))
  }))};
  const session=contentSession;
  encounterSaving=true;
  $('encounterSubmit').disabled=true;
  $('encounterCancel').disabled=true;
  encounterFormStatus('Сохраняем шаблон…');
  try{
    await writeEncounterTemplate(encounterDraft.source,replacement);
    if(session!==contentSession) return;
    $('encounterDialog').close();
    $('encounterStatus').textContent='Шаблон сохранён.';
  }catch(error){
    if(session===contentSession) encounterFormStatus('Не удалось сохранить шаблон: '+error.message);
  }finally{
    if(session===contentSession){
      encounterSaving=false;
      $('encounterSubmit').disabled=false;
      $('encounterCancel').disabled=false;
    }
  }
}

function renderEncounterCombat(){
  const gm=isGM();
  const running=encounterInProgress();
  $('next').disabled=!!S.encounterPrepared;
  $('prev').disabled=!!S.encounterPrepared;
  $('startFight').disabled=running;
  $('startFight').parentElement.hidden=running;
  $('encounterStart').disabled=!gm || running || !encounterTemplates.length;
  const panel=$('encounterReserve');
  panel.hidden=!gm || !encounterReserve.length;
  const reserve=gm?encounterReserve:[];
  const signature=JSON.stringify([S.fightId,reserve]);
  if(signature===reserveSignature) return;
  reserveSignature=signature;
  $('encounterReserveTitle').textContent=reserve.length;
  if(panel.hidden) panel.open=false;
  const list=$('encounterReserveList');
  const checked=new Set(selectedReserveIds());
  const scrollTop=list.scrollTop;
  list.innerHTML=reserve.map(person=>
    '<div class="encounter-member"><label class="encounter-check"><input type="checkbox" value="'+escA(person.id)+
    '"'+(checked.has(person.id)?' checked':'')+'> <span><b>'+esc(person.name)+'</b><small>ХП '+person.hp+
    '</small></span></label><button type="button" class="small" data-reinforce="'+escA(person.id)+
    '" aria-label="'+escA('Добавить в инициативу: '+person.name)+'">Добавить</button>'+encounterNotes(person)+'</div>'
  ).join('');
  list.scrollTop=scrollTop;
  updateReserveSelection();
}

function reinforceEncounter(ids){
  if(!isGM() || !canEditSharedCombat()) return;
  const chosen=new Set(ids);
  const incoming=encounterReserve.filter(person=>chosen.has(person.id));
  if(!incoming.length) return;
  S.creatures.push(...incoming.map(activeEncounterNpc));
  encounterReserve=encounterReserve.filter(person=>!chosen.has(person.id));
  renderCombatChange();
}

$('encounterNew').onclick=()=>openEncounter(null,'new');
$('encounterTemplates').onclick=async event=>{
  const button=event.target.closest('button[data-action]');
  if(!button || !isGM() || !encountersLoaded) return;
  const template=encounterTemplates.find(row=>row.id===button.closest('[data-template]').dataset.template);
  if(!template) return;
  if(button.dataset.action!=='delete'){openEncounter(template,button.dataset.action);return;}
  if(!confirm('Удалить шаблон «'+template.name+'»?')) return;
  const session=contentSession;
  button.disabled=true;
  try{
    await writeEncounterTemplate(template,null);
    if(session===contentSession) $('encounterStatus').textContent='Шаблон удалён.';
  }catch(error){
    if(session!==contentSession) return;
    $('encounterStatus').textContent='Не удалось удалить шаблон: '+error.message;
    button.disabled=false;
  }
};

$('encounterStart').onchange=event=>{
  const id=event.target.value;
  event.target.value='';
  const template=encounterTemplates.find(row=>row.id===id);
  if(template && !encounterInProgress()) openEncounter(template,'launch');
};
$('encounterAdd').onclick=addEncounterNpc;
$('encounterGroups').addEventListener('input',updateEncounterMember);
$('encounterGroups').addEventListener('change',resizeEncounterGroup);
$('encounterGroups').addEventListener('click',event=>{
  if(!event.target.hasAttribute('data-remove') || !encounterDraft || encounterSaving) return;
  encounterDraft.groups.splice(Number(event.target.closest('[data-group]').dataset.group),1);
  renderEncounterGroups();
});
$('encounterForm').onsubmit=event=>{
  event.preventDefault();
  if(!isGM() || !encounterDraft || encounterSaving) return;
  if(encounterDraft.mode==='launch') stageEncounter();
  else saveEncounterTemplate();
};
$('encounterCancel').onclick=()=>$('encounterDialog').close();
$('encounterDialog').addEventListener('cancel',event=>{if(encounterSaving) event.preventDefault();});
$('encounterDialog').addEventListener('close',()=>{
  if($('encounterDialog').open) return;
  encounterDraft=null;
  $('encounterForm').reset();
  $('encounterGroups').replaceChildren();
  $('encounterDescriptionPreview').textContent='';
});
$('encounterReserveList').addEventListener('click',event=>{
  const id=event.target.closest('[data-reinforce]')?.dataset.reinforce;
  if(id) reinforceEncounter([id]);
});
function selectedReserveIds(){
  return Array.from($('encounterReserveList').querySelectorAll('input:checked'),input=>input.value);
}

function updateReserveSelection(){
  const count=selectedReserveIds().length;
  $('encounterReinforce').disabled=!count;
  $('encounterReinforce').textContent='Добавить выбранных'+(count?' ('+count+')':'');
}

$('encounterReserveList').addEventListener('change',updateReserveSelection);
$('encounterReinforce').onclick=()=>reinforceEncounter(selectedReserveIds());
