var NQ = '';   // search text (not window.npcQ: it would clash with the input#npcQ element)
function clearActiveSheet(){
  activeSheetDraft = null;
  ed = null;
  edId = null;
}
function refreshSheetStatPreview(){
  if(!activeSheetDraft || !ed) return;
  var preview=$(cx.root).querySelector('#npcStatPreview');
  if(!preview) return;
  var npcPreview=HK==='npc', instance=null;
  if(npcPreview && edId){
    var instances=S.creatures.filter(function(c){return c.active && !c.pc && c.npcId===edId;});
    instance=instances.find(function(c){return c.id===S.turn;})||instances[0];
  }
  var sample={id:'npc-preview',name:ed.name||'Название NPC',hp:npcPreview?(numOf(ed.hp)??''):ed.hp};
  var creature=instance?{...sample,...instance,id:sample.id,used:structuredClone(instance.used||{})}:sample;
  var open=!!preview.querySelector('.stat-details[open]');
  try{
    preview.innerHTML=statHTML(creature,ed,npcPreview,npcTurnStatLayout(instance,open));
  }catch(err){
    preview.innerHTML='<p class="note">Не удалось построить предпросмотр: '+esc(err.message||err)+'</p>';
  }
}
function openSheetEditor(root, parts, source){
  var path = '#'+parts.join('/'), draft = sheetDrafts.get(path);
  if(!draft || (!draft.dirty && !draft.pending && !draft.imageJob && !draft.message)){
    var data = source ? Object.assign(blank(), JSON.parse(JSON.stringify(source))) : blank();
    if(HK==='pcs' && !String(data.initiativeName||'').trim()) data.initiativeName = data.name||'';
    if(HK==='npc'){
      data.spells=normaliseNpcSpells(data.spells);
    }
    data.abilities = (data.abilities||[]).map(function(a){return Object.assign({name:'',note:'',text:'',tr:false,trn:1,trp:'day',rc:false,rcv:[],action:''},a);});
    data.attacks = (data.attacks||[]).map(function(a){return Object.assign({name:'',hit:'',note:'',text:'',action:''},a);});
    data.lactions = (data.lactions||[]).map(function(a){return Object.assign({name:'',cost:1,note:'',text:''},a);});
    draft = {path:path, data:data, pending:false, dirty:false, message:'', addInputs:{}};
    sheetDrafts.set(path,draft);
  }
  activeSheetDraft = draft;
  ed = draft.data;
  edId = source ? source.id : null;
  root.innerHTML = formHTML();
  root.querySelectorAll('[data-action-distance]').forEach(function(input){
    setupAC(input,$(input.getAttribute('aria-controls')),function(){return settingsSaved?.distance||DEFAULT_DISTANCE_PRESETS;},
      null,null,{inline:true,showAllOnFocus:true});
  });
  root.querySelectorAll('[data-defense-suggestions]').forEach(function(input){
    setupAC(input,$(input.getAttribute('aria-controls')),function(){
      var selected=ed[input.dataset.add]||[];
      var suggestions=input.dataset.defenseSuggestions==='condition'?(settingsReady?STATE_LIST:[]):(settingsSaved?.damage||DEFAULT_DAMAGE_TYPES);
      return suggestions.filter(function(name){return !hasDefenseValue(selected,name);});
    },null,null,{inline:true,showAllOnFocus:true,onPick:function(){addSheetTag(root,input);}});
  });
  root.querySelectorAll('[data-add]').forEach(function(input){
    input.value = draft.addInputs[input.dataset.add]||'';
  });
  updateSheetSaveUI(root,draft);
  refreshSheetStatPreview();
}
function updateSheetSaveUI(root,draft){
  root.querySelectorAll('button, input, textarea, select').forEach(function(control){
    if(!control.closest('#npcStatPreview')) control.disabled = draft.pending;
  });
  var saveButton = root.querySelector('[data-a="save"]');
  if(saveButton && draft.imageJob) saveButton.disabled = true;
  var status = root.querySelector('[data-sheet-status]');
  if(status){
    status.textContent = draft.message;
    status.hidden = !draft.message;
  }
}
function renderNpc(parts){
  if(parts) npcParts = parts;
  clearActiveSheet();
  var p = npcParts; cx = p[0]==='pcs' ? KINDS.pcs : KINDS.npc; HK = cx.h;
  if(HK==='pcs' && !isGM()){
    var ownId=playerPcId();
    if(!ownId){ $('pcRoot').innerHTML='<h1>Нет доступа</h1><p class="note">Для этого аккаунта не назначен персонаж.</p>'; return; }
    if(p[1] && p[1]!==ownId){
      $('pcRoot').innerHTML='<p class="note">Открываем вашего персонажа…</p>';
      location.hash='#pcs/'+ownId;
      return;
    }
  }
  var R = $(cx.root), D = kdata();
  if(!R) return;
  if(sheetErrors[HK]){ R.innerHTML = '<h1>'+cx.title+'</h1><p class="note">Не удалось загрузить данные: '+esc(sheetErrors[HK])+'</p>'; return; }
  if(D==null){ R.innerHTML = '<p class="note">Загрузка…</p>'; return; }
  if(!user || typeof firebase==='undefined') return;
  if(!p[1]){ R.innerHTML = listHTML(); return; }
  if(p[1]==='new'){ openSheetEditor(R,p,null); return; }
  var n = D.filter(function(x){ return x.id===p[1]; })[0];
  if(!n){ R.innerHTML = '<p class="note">Не найдено. <a href="#'+HK+'" style="color:var(--pc)">К списку</a></p>'; return; }
  if(p[2]==='edit') openSheetEditor(R,p,n);
  else R.innerHTML = sheetHTML(n);
}

function listRows(){
  var q = String(NQ||'').toLowerCase();
  return kdata().filter(function(n){ return String(n.name == null ? '' : n.name).toLowerCase().indexOf(q)>-1; })
    .sort(function(a,b){ return (a.name||'').localeCompare(b.name||''); })
    .map(function(n){ return '<li class="row npc" style="grid-template-columns:1fr auto"><span class="name"><a href="#'+HK+'/'+n.id+'" style="color:var(--text)">'+esc(n.name||'Без имени')+'</a>'+(n.cr?'<small>БМ '+esc(n.cr)+'</small>':'')+'</span>'+(canAccessPc(n.id)?'<a class="btn" href="#'+HK+'/'+n.id+'/edit">Редактировать</a>':'')+'</li>'; }).join('')
    || '<li class="empty">Ничего нет. Нажмите «Создать NPC».</li>';
}
function listHTML(){
  var createLink=(HK==='pcs'&&!isGM())?'':'<a class="btn bigY" href="#'+HK+'/new">'+(HK==='pcs'?'Создать персонажа':'Создать NPC')+'</a>';
  return '<div class="bar" style="justify-content:space-between;margin-bottom:12px"><h1>'+cx.title+'</h1><div class="bar"><input id="npcQ" placeholder="Поиск" value="'+escA(NQ)+'">'+createLink+'</div></div><ul class="nlist">'+listRows()+'</ul>';
}

function sheetHTML(n){
  var st = n.stats||{}, h = '', pb = numOf(n.cr)||0;
  var npc=HK==='npc';
  function actionDamage(action){
    return npc?damageFormulaHTML(damageRows(action)):'';
  }
  h += '<div class="bar" style="justify-content:space-between"><h1>'+esc(n.name)+'</h1><div class="bar"><a class="btn" href="#'+HK+'">К списку</a>'+(canAccessPc(n.id)?'<a class="btn" href="#'+HK+'/'+n.id+'/edit">Редактировать</a>':'')+'</div></div>';
  if(n.tokenImage||n.image) h += '<img class="npc-sheet-image" src="'+escA(n.tokenImage||n.image)+'" alt="'+escA(n.name)+'">';
  var speeds = HK==='npc' ? npcSpeedLabels(n) : [];
  h += '<div class="bigstats'+(speeds.length?' has-speed':'')+'"><div><span>БМ</span><b>'+dash(n.cr)+'</b></div><div><span>КД</span><b>'+dash(n.ac)+'</b></div><div><span>П. вним.</span><b>'+dash(passiveOf(n))+'</b></div><div><span>ХП</span><b>'+dash(n.hp)+'</b></div>';
  if(speeds.length) h += '<div class="sheet-speed"><span>Скорость</span><ul>'+speeds.map(function(speed){return '<li>'+speed+'</li>';}).join('')+'</ul></div>';
  h += '</div>';
  h += '<table class="st sheet-stat-summary"><tr><td></td>'+STATS.map(function(s){ return '<td><b>'+s[1]+'</b></td>'; }).join('')+'</tr><tr><td>Знач.</td>'+STATS.map(function(s){ return '<td>'+dash(st[s[0]])+'</td>'; }).join('')+'</tr><tr><td>Мод.</td>'+STATS.map(function(s){ return '<td>'+fm(statModOf(n,s[0]))+'</td>'; }).join('')+'</tr></table>';
  var sv = (n.saves||[]).map(function(k){ var s = STATS.filter(function(x){ return x[0]===k; })[0]; return (s?s[1]:k.toUpperCase())+' '+fm(saveBonus(n,k)); });
  if(sv.length) h += '<p><b>Спасброски:</b> '+sv.join(', ')+'</p>';
  var sk = (n.skills||[]).map(function(nm){ var s = SKILLS.filter(function(x){ return x[0]===nm; })[0]; return s ? esc(nm)+' '+fm(skillBonus(n,nm)) : ''; }).filter(Boolean);
  if(sk.length) h += '<p><b>Навыки:</b> '+sk.join(', ')+'</p>';
  (HK==='npc'?NPC_SHEET_LISTS:LISTS).forEach(function(l){ if((n[l[0]]||[]).length) h += '<p><b>'+l[1]+':</b> '+n[l[0]].map(esc).join(', ')+'</p>'; });
  if(n.mage){
    var rows = '', tracker=npc?{used:{},interactive:false}:null; var cz0 = spellLinks((n.spells||{})[0],npc,tracker); if(cz0) rows += '<tr><td>Заг.</td><td><div class="spl">'+cz0+'</div></td></tr>';
    for(var l=1;l<=9;l++){ var c = (n.slots||{})[l]||0, sp0 = (c||npc)?spellLinks((n.spells||{})[l],npc,tracker):''; if(c||sp0){ rows += '<tr><td>'+l+'</td><td>'+new Array(c+1).join('<span class="slot"></span>')+(sp0?'<div class="spl">'+sp0+'</div>':'')+'</td></tr>'; } }
    h += '<div class="blk"><b>Ячейки заклинаний</b> <span class="note">СЛ спасброска: '+dash(n.dc)+'</span><table class="st">'+(rows||'<tr><td colspan="2" class="note">Не настроены</td></tr>')+'</table></div>';
  }
  if(n.desc) h += '<div class="blk"><b>Описание</b><p style="white-space:pre-wrap">'+esc(n.desc)+'</p></div>';
  (n.abilities||[]).forEach(function(a){
    var act = actionBadgeHTML(a.action);
    h += '<div class="blk">'+act+'<b>'+esc(a.name||'Способность')+'</b>'+actionDistanceHTML(a,npc)+(a.tr?' <span class="note">'+a.trn+' '+(a.trp==='round'?'р/раунд':'р/день')+'</span> '+new Array((+a.trn||1)+1).join('<span class="slot"></span>'):'')+rechargeNote(a)+actionDamage(a)+(a.note?'<div class="note" style="margin-top:5px">'+esc(a.note)+'</div>':'')+'<p style="white-space:pre-wrap;margin:6px 0 0">'+esc(a.text||'')+'</p></div>';
  });
  (n.attacks||[]).forEach(function(a){ var act = actionBadgeHTML(a.action); h += '<div class="blk">'+act+'<b>'+esc(a.name||'Атака')+'</b>'+actionDistanceHTML(a,npc)+(a.hit?' <span class="note">на попадание '+esc(a.hit)+'</span>':'')+(npc?rechargeNote(a):'')+actionDamage(a)+(a.note?'<div class="note" style="margin-top:5px">'+esc(a.note)+'</div>':'')+'<p style="white-space:pre-wrap;margin:6px 0 0">'+esc(a.text||'')+'</p></div>'; });
  if((n.lactions||[]).length || n.la){
    h += '<div class="blk"><b>Легендарные действия</b> <span class="note">очков ЛД: '+dash(n.la)+'</span>';
    (n.lactions||[]).forEach(function(a){ h += '<div style="margin-top:8px"><b>'+esc(a.name||'Действие')+'</b>'+actionDistanceHTML(a,npc)+' <span class="note">стоимость '+(a.cost||1)+'</span>'+actionDamage(a)+(a.note?'<div class="note">'+esc(a.note)+'</div>':'')+(a.text?'<p style="white-space:pre-wrap;margin:4px 0 0">'+esc(a.text)+'</p>':'')+'</div>'; });
    h += '</div>';
  }
  return h;
}

function rechargeNote(action){
  var value=rechargeValues(action);
  return value?' <span class="note">Перезарядка '+esc(value)+'</span>':'';
}
function F(path,label,val,cls){ return '<div class="fld"><label>'+label+'</label><input'+(cls?' class="'+cls+'"':'')+' data-p="'+path+'" value="'+escA(val==null?'':val)+'"></div>'; }
function npcSpeedFields(n){
  return '<fieldset class="sheet-speed-fields"><legend>Скорость (фт.)</legend><div class="sheet-speed-inputs">'+NPC_SPEED_TYPES.map(function([key,label]){
    return '<label>'+label+'<input type="number" min="0" step="any" data-p="speed.'+key+'" data-num="1" value="'+escA(n.speed?.[key]??'')+'"></label>';
  }).join('')+'</div></fieldset>';
}
function chip(path,v,label,on){ return '<button type="button" class="chip'+(on?' on':'')+'" data-tg="'+path+'" data-v="'+escA(v)+'">'+label+'</button>'; }
function mspan(k,on){ var m = statModOf(ed,k); if(on && m!=null) m += (numOf(ed.cr)||0); return '<span data-mod="'+k+'">'+fm(m)+'</span>'; }
function imageFileToData(file,maxDim,quality){
  return new Promise(function(resolve,reject){
    if(!file||!file.type||!file.type.startsWith('image/')){reject(new Error('Файл не является изображением'));return;}
    var url=URL.createObjectURL(file),im=new Image();
    im.onload=function(){URL.revokeObjectURL(url);var scale=Math.min(1,maxDim/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*scale)),h=Math.max(1,Math.round(im.height*scale)),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);resolve(c.toDataURL('image/jpeg',quality||0.82));};
    im.onerror=function(){URL.revokeObjectURL(url);reject(new Error('Не удалось прочитать изображение'));};im.src=url;
  });
}
function actionTypeOptions(selected){
  return ACTION_TYPES.map(function([key,short,label]){
    return '<option value="'+key+'"'+(selected===key?' selected':'')+'>'+short+' — '+label+'</option>';
  }).join('');
}
function npcSpellLevelHTML(level){
  var title=level===0?'Заговоры':'Заклинания '+level+' уровня';
  if(!ed.spells[level]?.length) ed.spells[level]=[{}];
  var rows=ed.spells[level].map(function(spell,index){
    var prefix='spells.'+level+'.'+index+'.';
    return '<div class="npc-spell-row">'+
      '<input data-p="'+prefix+'name" aria-label="Название" placeholder="Название" value="'+escA(spell.name||'')+'">'+
      '<input data-p="'+prefix+'url" aria-label="Ссылка" placeholder="https://…" inputmode="url" value="'+escA(spell.url||'')+'">'+
      '<select data-p="'+prefix+'action" aria-label="Тип действия"><option value="">Не выбрано</option>'+actionTypeOptions(spell.action)+'</select>'+
      '<div class="npc-spell-controls"><label class="npc-spell-tracker-toggle"><input type="checkbox" data-p="'+prefix+'tr" data-spell-tracker-toggle data-re="1"'+(spell.tr?' checked':'')+'> Трекер</label>'+
      (spell.tr?'<div class="npc-spell-tracker-fields"><input type="number" min="1" max="100" step="1" required aria-label="Использований" title="Использований" data-num="1" data-p="'+prefix+'trn" value="'+escA(spell.trn??1)+'"><select data-p="'+prefix+'trp" aria-label="Период трекера"><option value="day"'+(spell.trp!=='round'?' selected':'')+'>За день</option><option value="round"'+(spell.trp==='round'?' selected':'')+'>За раунд</option></select></div>':'')+
      '<button type="button" class="small" data-a="rmNpcSpell" data-i="'+index+'" aria-label="Удалить строку '+(index+1)+'" title="Удалить строку">×</button></div></div>';
  }).join('');
  return '<fieldset class="npc-spell-level" data-spell-level="'+level+'"><legend>'+title+'</legend>'+rows+
    '<button type="button" class="small" data-a="addNpcSpell">Добавить '+(level===0?'заговор':'заклинание')+'</button></fieldset>';
}
function refreshNpcDistancePresets(){
  var input=document.activeElement;
  if(input?.hasAttribute('data-action-distance') && input.getAttribute('aria-expanded')==='true'){
    input.dispatchEvent(new Event('click'));
  }
}
function actionNameField(path,label,action){
  var name=F(path+'name',label,action.name);
  if(HK!=='npc') return name;
  var toggle='<label class="npc-distance-toggle"><input type="checkbox" data-p="'+path+'distanceEnabled" data-re="1" data-distance-toggle'+(action.distanceEnabled===true?' checked':'')+'> Дистанция</label>';
  var listId='distance-'+path.replaceAll('.','-')+'list', control='';
  if(action.distanceEnabled===true){
    control='<div class="npc-distance-entry"><input data-p="'+path+'distance" data-action-distance role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+listId+'"'+
      ' aria-label="Дистанция в футах" autocomplete="off" placeholder="60 или 20/60" value="'+escA(action.distance||'')+'">'+
      '<ul class="aclist npc-distance-list" id="'+listId+'" role="listbox" aria-label="Пресеты дистанции" hidden></ul></div>';
  }
  return '<div class="npc-action-name">'+name+toggle+control+'</div>';
}
function damageToggle(path,action){
  return '<label class="npc-damage-toggle"><input type="checkbox" data-p="'+path+'damageEnabled" data-re="1" data-damage-toggle'+(action.damageEnabled===true?' checked':'')+'> Урон</label>';
}
function damageFields(path,action){
  if(action.damageEnabled!==true) return '';
  return '<div class="npc-damage-fields" data-damage-path="'+path+'damage">'+(action.damage||[]).map(function(row,i){
    var prefix=path+'damage.'+i+'.';
    var fixed=row.sides===0;
    return '<div class="npc-damage-row">'+
      '<label>Кубиков<input type="number" min="0" max="100" step="1" required data-damage-count data-num="1" data-p="'+prefix+'count" value="'+escA(row.count)+'"'+(fixed?' disabled':'')+'></label>'+
      '<label>Кубик<select data-damage-die data-num="1" data-p="'+prefix+'sides">'+
      '<option value="0"'+(fixed?' selected':'')+'>Без кубика</option>'+DAMAGE_DICE.map(function(sides){
        return '<option value="'+sides+'"'+(+row.sides===sides?' selected':'')+'>к'+sides+'</option>';
      }).join('')+'</select></label>'+
      '<label>Мод.<input type="number" step="any" required data-num="1" aria-label="Модификатор" data-p="'+prefix+'modifier" value="'+escA(row.modifier)+'"></label>'+
      '<label>Вид урона<select required data-damage-type data-p="'+prefix+'type">'+damageTypeOptions(row.type)+'</select></label>'+
      '<button type="button" class="small" data-a="rmNpcDamage" data-i="'+i+'" title="Убрать строку урона" aria-label="Убрать строку урона">×</button></div>';
  }).join('')+'<button type="button" class="small" data-a="addNpcDamage">Добавить урон</button></div>';
}
function damageTypeOptions(selected){
  var presets=settingsSaved?.damage||DEFAULT_DAMAGE_TYPES;
  var options=presets.map(function(type){return [type,type];});
  if(selected && !presets.includes(selected)) options.unshift([selected,selected+' (сохранено)']);
  return '<option value="">Выберите вид</option>'+options.map(function([type,label]){
    return '<option value="'+escA(type)+'"'+(type===selected?' selected':'')+'>'+esc(label)+'</option>';
  }).join('');
}
function refreshDamageTypeOptions(){
  $('npcRoot').querySelectorAll('[data-damage-type]').forEach(function(select){
    select.innerHTML=damageTypeOptions(select.value);
  });
}
function defaultDamageRow(){
  return {count:1,sides:6,modifier:0,type:''};
}
function rechargeFields(path,action){
  return '<div class="fld"><label><input type="checkbox" data-p="'+path+'rc" data-re="1" style="width:auto"'+(action.rc?' checked':'')+'> Перезарядка</label>'+
    (action.rc?'<div class="chips">'+[4,5,6].map(function(value){
      return chip(path+'rcv',value,value,(action.rcv||[]).some(function(saved){return Number(saved)===value;}));
    }).join('')+'</div>':'')+'</div>';
}
function hasDefenseValue(list,value){
  var name=value.toLocaleLowerCase('ru');
  return list.some(function(item){return String(item).toLocaleLowerCase('ru')===name;});
}
function refreshDefenseSuggestions(kind){
  var input=document.activeElement;
  if(input?.dataset.defenseSuggestions===kind && input.getAttribute('aria-expanded')==='true'){
    input.dispatchEvent(new Event('input'));
  }
}
function addSheetTag(root,input){
  var draft=activeSheetDraft, key=input.dataset.add, value=input.value.trim();
  if(!draft || draft.pending || location.hash!==draft.path || !key || !value) return;
  var list=ed[key]||(ed[key]=[]);
  if(!input.dataset.defenseSuggestions || !hasDefenseValue(list,value)) list.push(value);
  delete draft.addInputs[key];
  draft.dirty=true;
  renderNpc();
  root.querySelector('[data-add="'+key+'"]')?.focus();
}
function formHTML(){
  var e = ed, h = '<div class="bar" style="justify-content:space-between"><h1>'+(edId?(HK==='pcs'?'Редактирование персонажа':'Редактирование NPC'):(HK==='pcs'?'Новый персонаж':'Новый NPC'))+'</h1><div class="bar"><button class="bigY" data-a="save">Сохранить</button><button data-a="cancel">Отмена</button>'+(edId&&isGM()?'<button class="small" data-a="del" style="color:var(--npc)">Удалить</button>':'')+'</div></div>';
  h += '<p class="note" data-sheet-status role="status" hidden></p><div class="npc-edit-layout"><div class="npc-edit-main">';
  h += '<div class="blk"><b>'+(HK==='pcs'?'Изображение персонажа':'Изображение NPC')+'</b><div class="fld"><label>Загрузить PNG / JPEG</label><input type="file" accept="image/png,image/jpeg,image/webp" data-image-upload="npc"><p class="note">Изображение автоматически уменьшится для хранения. '+((e.image||e.tokenImage)?'<img class="npc-sheet-image" src="'+escA(e.tokenImage||e.image)+'" alt="">':'')+'</p><button type="button" class="small" data-a="clearImage">Удалить изображение</button></div></div>' + F('name','Имя',e.name)+(HK==='pcs'?F('initiativeName','Имя в инициативе',e.initiativeName||e.name):'');
  h += '<div class="grid sheet-primary-fields'+(HK==='npc'?' has-speed':'')+'">'+F('cr','БМ',e.cr,'big')+F('ac','КД',e.ac,'big')+F('passiveOverride','Пассивная внимательность',passiveOf(e),'big')+F('initiative','Инициатива (модификатор)',initiativeModOf(e),'big')+(HK==='npc'?npcSpeedFields(e):'')+F('hp','max ХП',e.hp,'big')+'</div>';
  h += '<div class="fld"><label><input type="checkbox" data-p="mage" data-re="1" style="width:auto"'+(e.mage?' checked':'')+'> Маг</label></div>';
  h += '<div class="fld"><label><input type="checkbox" data-p="showSpellInfo" style="width:auto"'+(e.showSpellInfo?' checked':'')+'> Показывать СЛ спасброска и модификатор атаки заклинанием в статблоке</label></div>';
  if(!e.mage){ h += F('dc','СЛ спасброска от заклинаний',e.dc)+F('spellAtk','Мод. атаки закл.',e.spellAtk); }
  if(e.mage){
    h += '<div class="blk"><b>Ячейки заклинаний</b><div class="grid" style="margin-top:8px">';
    for(var l=1;l<=9;l++){
      var count=(e.slots||{})[l]||0, counts=[0,1,2,3,4];
      if(HK==='npc'){
        count=Number(count)||0;
        if(count>4) counts.push(count);
      }
      h+='<div><label for="'+HK+'-slots-'+l+'">Уровень '+l+'</label><select id="'+HK+'-slots-'+l+'" data-p="slots.'+l+'" data-num="1" data-re="1">'+counts.map(function(c){
        return '<option value="'+c+'"'+(count===c?' selected':'')+'>'+(c||'нет')+'</option>';
      }).join('')+'</select></div>';
    }
    h += '</div>'+F('dc','СЛ спасброска от заклинаний',e.dc)+F('spellAtk','Мод. атаки закл.',e.spellAtk);
    if(HK==='npc'){
      h+=npcSpellLevelHTML(0);
      var inactiveSpellLevels=[];
      for(var level=1;level<=9;level++){
        if(Number(e.slots?.[level])>0 || e.spells?.[level]?.length) h+=npcSpellLevelHTML(level);
        else inactiveSpellLevels.push(level);
      }
      if(inactiveSpellLevels.length) h+='<div class="npc-spell-add-level"><select aria-label="Уровень заклинаний без ячеек">'+inactiveSpellLevels.map(function(l){return '<option value="'+l+'">Уровень '+l+'</option>';}).join('')+'</select><button type="button" class="small" data-a="addNpcSpellLevel">Добавить уровень заклинаний</button></div>';
    }else{
      h += '<div class="fld"><label>Заговоры (по строке: Название | ссылка)</label><textarea rows="2" style="min-height:56px" data-p="spells.0">'+esc((e.spells||{})[0]||'')+'</textarea></div>';
      for(var l2=1;l2<=9;l2++){ if(((e.slots||{})[l2]||0)>0) h += '<div class="fld"><label>Заклинания '+l2+' уровня (по строке: Название | ссылка)</label><textarea rows="2" style="min-height:56px" data-p="spells.'+l2+'">'+esc((e.spells||{})[l2]||'')+'</textarea></div>'; }
    }
    h += '</div>';
  }
  h += '<div class="blk"><b>Характеристики</b><table class="st"><tr><td></td><td>Значение</td><td>Модификатор</td></tr>'+STATS.map(function(s){ return '<tr><td>'+s[1]+'</td><td><input data-p="stats.'+s[0]+'" data-num="1" style="width:80px" value="'+escA((e.stats||{})[s[0]]==null?'':e.stats[s[0]])+'"></td><td>'+'<input data-p="modOverrides.'+s[0]+'" data-num="1" style="width:76px" value="'+escA(statModOf(e,s[0])==null?'':statModOf(e,s[0]))+'">'+'</td></tr>'; }).join('')+'</table></div>';
  var proficientSaves=e.saves||[];
  h+='<div class="fld"><label>Спасброски</label><div class="chips">'+STATS.map(function([key,label]){
    return chip('saves',key,label,proficientSaves.includes(key));
  }).join('')+'</div><div class="editor-bonuses save-bonuses"><h3>Итоговые бонусы</h3><div class="save-bonus-grid">'+
    STATS.map(function([key,label]){
      if(!proficientSaves.includes(key)){
        return '<div class="bonus-control save-bonus-empty"><span>'+label+'</span><span class="bonus-unavailable" title="Нет владения спасброском">—</span></div>';
      }
      return '<label class="bonus-control"><span>'+label+'</span><input type="number" data-p="saveOverrides.'+key+
        '" data-num="1" value="'+escA(saveBonus(e,key)??'')+'"></label>';
    }).join('')+'</div></div></div>';
  var knownSkills=e.skills||[];
  h += '<div class="fld"><label>Владение навыками</label><div class="chips">'+SKILLS.map(function(skill){
    return chip('skills',skill[0],esc(skill[0]),knownSkills.includes(skill[0]));
  }).join('')+'</div>';
  if(knownSkills.length){
    h+='<div class="editor-bonuses skill-bonuses"><h3>Итоговые бонусы</h3><div class="skill-bonus-grid">'+knownSkills.map(function(name){
      var bonus=skillBonus(e,name);
      return '<label class="bonus-control"><span>'+esc(name)+'</span><input type="number" data-p="skillOverrides.'+escA(name)+
        '" data-num="1" value="'+escA(bonus??'')+'"></label>';
    }).join('')+'</div></div>';
  }
  h+='</div>';
  h += '<div class="fld"><label>Описание</label><textarea data-p="desc">'+esc(e.desc||'')+'</textarea></div>';
  e.abilities.forEach(function(a,i){
    var P = 'abilities.'+i+'.';
    h += '<div class="blk"><div class="bar" style="justify-content:space-between"><b>Способность</b><button class="small" data-move-ab="'+i+'" data-dir="-1" title="Вверх">↑</button><button class="small" data-move-ab="'+i+'" data-dir="1" title="Вниз">↓</button><button class="small" data-a="rmAb" data-i="'+i+'">Удалить</button></div>'+actionNameField(P,'Название',a)+(HK==='npc'?'<div class="npc-damage-heading">':'')+'<div class="fld"><label>Тип действия</label><select data-p="'+P+'action"><option value="">—</option>'+actionTypeOptions(a.action)+'</select></div>'+(HK==='npc'?damageToggle(P,a)+'</div>'+damageFields(P,a):'')+'<div class="fld note-field"><label>Краткая заметка</label><textarea data-p="'+P+'note">'+esc(a.note||'')+'</textarea></div>'
      +'<div class="fld"><label><input type="checkbox" data-p="'+P+'tr" data-re="1" style="width:auto"'+(a.tr?' checked':'')+'> Трекер</label>'+(a.tr?'<select data-p="'+P+'trn" data-num="1">'+[1,2,3,4,5,6].map(function(c){ return '<option value="'+c+'"'+((+a.trn||1)===c?' selected':'')+'>'+c+' раз</option>'; }).join('')+'</select><select data-p="'+P+'trp"><option value="day"'+(a.trp!=='round'?' selected':'')+'>в день</option><option value="round"'+(a.trp==='round'?' selected':'')+'>за раунд</option></select>':'')+'</div>'
      +rechargeFields(P,a)+'</div>';
  });
  h += '<button data-a="addAb">Добавить способность</button>';
  e.attacks.forEach(function(a,i){
    var P = 'attacks.'+i+'.';
    h += '<div class="blk"><div class="bar" style="justify-content:space-between"><b>Атака</b><button class="small" data-move-at="'+i+'" data-dir="-1" title="Вверх">↑</button><button class="small" data-move-at="'+i+'" data-dir="1" title="Вниз">↓</button><button class="small" data-a="rmAt" data-i="'+i+'">Удалить</button></div>'+actionNameField(P,'Название атаки',a)+(HK==='npc'?'<div class="npc-damage-heading">'+F(P+'hit','На попадание',a.hit)+damageToggle(P,a)+'</div>'+damageFields(P,a):F(P+'hit','На попадание',a.hit))+'<div class="fld"><label>Тип действия</label><select data-p="'+P+'action"><option value="">—</option>'+actionTypeOptions(a.action)+'</select></div><div class="fld note-field"><label>Краткая заметка</label><textarea data-p="'+P+'note">'+esc(a.note||'')+'</textarea></div>'+(HK==='npc'?rechargeFields(P,a):'')+'</div>';
  });
  h += ' <button data-a="addAt">Добавить атаку</button>';
  h += '<div class="blk"><b>Легендарные действия</b><div class="fld"><label>Очков ЛД в пуле (обновляется в начале хода непися)</label><input type="number" min="0" data-p="la" data-num="1" style="width:120px" value="'+escA(e.la==null?'':e.la)+'"></div>';
  (e.lactions||[]).forEach(function(a,i){
    var P = 'lactions.'+i+'.';
    h += '<div class="blk" style="background:var(--panel2)"><div class="bar" style="justify-content:space-between"><b>Действие</b><button class="small" data-a="rmLa" data-i="'+i+'">Удалить</button></div>'+actionNameField(P,'Название',a)+(HK==='npc'?'<div class="npc-damage-heading">':'')+'<div class="fld"><label>Стоимость (очков ЛД)</label><select data-p="'+P+'cost" data-num="1">'+[1,2,3,4,5].map(function(c){ return '<option value="'+c+'"'+((+a.cost||1)===c?' selected':'')+'>'+c+'</option>'; }).join('')+'</select></div>'+(HK==='npc'?damageToggle(P,a)+'</div>'+damageFields(P,a):'')+'<div class="fld note-field"><label>Краткое описание (видно в статблоке)</label><textarea data-p="'+P+'note">'+esc(a.note||'')+'</textarea></div>'+'</div>';
  });
  h += '<button data-a="addLa">Добавить легендарное действие</button></div>';
  var editorLists=HK==='npc'?NPC_SHEET_LISTS:LISTS;
  editorLists.forEach(function([key,label]){
    var suggestions=HK==='npc' && key!=='lang';
    var kind=key==='conditionImmunities'?'condition':'damage';
    var inputId=kind==='condition'?'npcConditionImmunity':'npcDamage-'+key, listId=inputId+'List';
    h += '<div class="fld"><label'+(suggestions?' for="'+inputId+'"':'')+'>'+label+'</label><div class="chips">'+
      (e[key]||[]).map(function(t,i){return '<span class="tag">'+esc(t)+' <button style="all:unset;cursor:pointer;color:var(--muted)" data-a="rmTag" data-k="'+key+'" data-i="'+i+'">×</button></span>';}).join('')+'</div>';
    var input='<input data-add="'+key+'" placeholder="Впишите и нажмите Enter"'+
      (suggestions?' id="'+inputId+'" data-defense-suggestions="'+kind+'" role="combobox" aria-autocomplete="list" aria-controls="'+listId+'" aria-expanded="false" autocomplete="off"':'')+'>';
    h += (suggestions?'<div class="npc-defense-input">'+input+'<ul class="aclist npc-defense-list" id="'+listId+'" role="listbox" aria-label="'+(kind==='condition'?'Состояния из настроек':'Типы урона из настроек')+'" hidden></ul></div>':input)+'</div>';
  });
  h += '</div><aside class="npc-edit-preview"><section class="blk npc-live-preview"><h2 style="margin-top:0">Предпросмотр боевого статблока</h2><p class="note">Так этот блок будет выглядеть на вкладке «Бой».</p><div id="npcStatPreview"><p class="note">Предпросмотр появится после загрузки формы.</p></div></section></aside></div>';
  return h;
}

function bindSheet(R){
  function editingHere(draft){
    return draft && activeSheetDraft===draft && location.hash===draft.path;
  }
  function again(){ activeSheetDraft.dirty = true; renderNpc(); }
  function refreshMods(){
    var pb = numOf(ed.cr)||0;
    Array.prototype.forEach.call(R.querySelectorAll('[data-mod]'), function(x){
      var m = statModOf(ed,x.dataset.mod), c = x.closest('.chip');
      if(c && c.classList.contains('on') && m!=null) m += pb;
      x.textContent = fm(m);
    });
    var pv = R.querySelector('#pvv'); if(pv){ var pp = passiveOf(ed); pv.textContent = pp==null ? '—' : pp; }
    Array.prototype.forEach.call(R.querySelectorAll('[data-p="passiveOverride"]'),function(x){if(ed.passiveOverride===''||ed.passiveOverride==null)x.value=passiveOf(ed)==null?'':passiveOf(ed);});
    Array.prototype.forEach.call(R.querySelectorAll('[data-p="initiative"]'),function(x){if(ed.initiative===''||ed.initiative==null)x.value=initiativeModOf(ed)==null?'':initiativeModOf(ed);});
    Array.prototype.forEach.call(R.querySelectorAll('[data-p^="saveOverrides."]'),function(x){var k=x.dataset.p.split('.')[1];if(!ed.saveOverrides||ed.saveOverrides[k]===''||ed.saveOverrides[k]==null)x.value=saveBonus(ed,k)==null?'':saveBonus(ed,k);});
    Array.prototype.forEach.call(R.querySelectorAll('[data-p^="skillOverrides."]'),function(x){var k=x.dataset.p.slice('skillOverrides.'.length);if(!ed.skillOverrides||ed.skillOverrides[k]===''||ed.skillOverrides[k]==null)x.value=skillBonus(ed,k)==null?'':skillBonus(ed,k);});
  }
  function onField(el){
    activeSheetDraft.dirty = true;
    var v = el.type==='checkbox' ? el.checked : el.value;
    if(el.dataset.num) v = v==='' ? '' : +v;
    if(el.hasAttribute('data-damage-die')){
      var count=el.closest('.npc-damage-row').querySelector('[data-damage-count]');
      var fixed=v===0;
      if(fixed || getP(el.dataset.p)===0){
        var diceCount=fixed?0:1;
        setP(count.dataset.p,diceCount);
        count.value=diceCount;
      }
      count.disabled=fixed;
    }
    setP(el.dataset.p, v);
    if(el.hasAttribute('data-spell-tracker-toggle') && v){
      var spell=getP(el.dataset.p.replace(/\.tr$/,''));
      if(!spellTrackerId(spell)) spell.trackerId=crypto.randomUUID();
      spell.trn=spellTrackerCount(spell);spell.trp=spell.trp==='round'?'round':'day';
    }
    if(el.hasAttribute('data-damage-toggle') && v){
      var action=getP(el.dataset.p.replace(/.damageEnabled$/,''));
      if(!action.damage?.length) action.damage=[defaultDamageRow()];
      if(!action.damageId) action.damageId=crypto.randomUUID();
    }
    if(el.hasAttribute('data-action-distance')) el.setCustomValidity('');
    if(/^stats\./.test(el.dataset.p) || /^modOverrides\./.test(el.dataset.p) || el.dataset.p==='cr') refreshMods();
    if(el.dataset.re){
      again();
      if(el.hasAttribute('data-distance-toggle') || el.hasAttribute('data-damage-toggle') || el.hasAttribute('data-spell-tracker-toggle')) R.querySelector('[data-p="'+el.dataset.p+'"]')?.focus({preventScroll:true});
    }else refreshSheetStatPreview();
  }
  R.addEventListener('input', function(e){
    if(e.target.id==='npcQ'){ NQ = e.target.value; var ul = R.querySelector('.nlist'); if(ul) ul.innerHTML = listRows(); return; }
    if(!editingHere(activeSheetDraft) || activeSheetDraft.pending) return;
    if(e.target.dataset.add){
      activeSheetDraft.addInputs[e.target.dataset.add] = e.target.value;
      activeSheetDraft.dirty = true;
    }
    if(e.target.dataset.p && e.target.type!=='checkbox' && e.target.tagName!=='SELECT') onField(e.target);
  });
  R.addEventListener('change', function(e){
    var draft = activeSheetDraft;
    if(!editingHere(draft) || draft.pending) return;
    if(e.target.dataset.imageUpload==='npc'){
      var file = e.target.files && e.target.files[0];
      if(!file) return;
      var job = imageFileToData(file,420,0.82);
      draft.imageJob = job;
      updateSheetSaveUI(R,draft);
      job.then(function(data){
        if(sheetDrafts.get(draft.path)!==draft || draft.imageJob!==job) return;
        draft.imageJob = null;
        draft.data.image = data;
        draft.message = '';
        draft.dirty = true;
        if(editingHere(draft)) renderNpc();
      },function(err){
        if(sheetDrafts.get(draft.path)!==draft || draft.imageJob!==job) return;
        draft.imageJob = null;
        draft.message = 'Не удалось загрузить изображение: '+err.message;
        if(editingHere(draft)) updateSheetSaveUI(R,draft);
      });
      return;
    }
    if(e.target.hasAttribute('data-action-distance') && getP(e.target.dataset.p)!==e.target.value) onField(e.target);
    if(e.target.dataset.p && (e.target.type==='checkbox' || e.target.tagName==='SELECT')) onField(e.target);
  });
  R.addEventListener('keydown', function(e){
    if(e.key!=='Enter' || e.defaultPrevented || e.isComposing) return;
    var input = e.target;
    if(input.dataset?.add){
      e.preventDefault();
      addSheetTag(R,input);
      return;
    }
    if(HK!=='npc' || !editingHere(activeSheetDraft) || activeSheetDraft.pending || !input.dataset?.p?.startsWith('stats.')) return;
    e.preventDefault();
    if(input.value!=='' && (!input.value.trim() || !Number.isFinite(+input.value))) return;

    var key = input.dataset.p.slice('stats.'.length);
    var path = 'modOverrides.'+key;
    setP(path,'');
    onField(input);
    var modifier = statModOf(ed,key);
    R.querySelector('[data-p="'+path+'"]').value = modifier ?? '';
  });
  R.addEventListener('click', function(e){
    var b = e.target.closest('button'); if(!b) return;
    var draft = activeSheetDraft;
    if(!editingHere(draft) || draft.pending) return;
    if(b.dataset.tg){
      var arr = getP(b.dataset.tg); if(!arr){ setP(b.dataset.tg, []); arr = getP(b.dataset.tg); }
      var v = /^[0-9]+$/.test(b.dataset.v) ? +b.dataset.v : b.dataset.v, i = arr.indexOf(v);
      if(i<0 && b.dataset.tg.endsWith('.rcv')) i=arr.indexOf(String(v));
      if(i>-1) arr.splice(i,1); else arr.push(v);
      b.classList.toggle('on'); again(); return;
    }
    var a = b.dataset.a, i = +b.dataset.i;
    if(b.dataset.moveAb!=null){i=+b.dataset.moveAb;var j=i+(+b.dataset.dir);if(j>=0&&j<ed.abilities.length){var z=ed.abilities[i];ed.abilities[i]=ed.abilities[j];ed.abilities[j]=z;again();}return;}
    if(b.dataset.moveAt!=null){i=+b.dataset.moveAt;var j=i+(+b.dataset.dir);if(j>=0&&j<ed.attacks.length){var z=ed.attacks[i];ed.attacks[i]=ed.attacks[j];ed.attacks[j]=z;again();}return;}
    if(a==='addNpcDamage' || a==='rmNpcDamage'){
      var path=b.closest('[data-damage-path]').dataset.damagePath, rows=getP(path);
      if(a==='addNpcDamage') rows.push(defaultDamageRow());
      else rows.splice(i,1);
      if(!rows.length) setP(path+'Enabled',false);
      again();
      var next=a==='addNpcDamage'?rows.length-1:Math.min(i,rows.length-1);
      R.querySelector('[data-p="'+(rows.length?path+'.'+next+'.count':path+'Enabled')+'"]')?.focus();
      return;
    }
    if(HK==='npc' && a==='addNpcSpellLevel'){
      var newLevel=Number(b.parentElement.querySelector('select').value);
      if(newLevel>=1 && newLevel<=9 && !(ed.spells[newLevel]?.length)){
        ed.spells[newLevel]=[{}];again();
        R.querySelector('[data-p="spells.'+newLevel+'.0.name"]')?.focus();
      }
      return;
    }
    if(HK==='npc' && (a==='addNpcSpell' || a==='rmNpcSpell')){
      var level=b.closest('[data-spell-level]').dataset.spellLevel, spells=ed.spells[level];
      var nextIndex;
      if(a==='addNpcSpell'){
        nextIndex=spells.length;
        spells.push({});
      }else{
        spells.splice(i,1);
        nextIndex=Math.max(0,Math.min(i,spells.length-1));
      }
      again();
      R.querySelector('[data-p="spells.'+level+'.'+nextIndex+'.name"]')?.focus();
      return;
    }
    if(a==='clearImage'){ draft.imageJob=null; ed.image=''; ed.tokenImage=''; again(); }
    else if(a==='addAb'){ ed.abilities.push({name:'',note:'',text:'',tr:false,trn:1,trp:'day',rc:false,rcv:[],action:''}); again(); }
    else if(a==='rmAb'){ ed.abilities.splice(i,1); again(); }
    else if(a==='addAt'){ ed.attacks.push({name:'',hit:'',note:'',text:'',action:''}); again(); }
    else if(a==='rmAt'){ ed.attacks.splice(i,1); again(); }
    else if(a==='addLa'){ (ed.lactions = ed.lactions||[]).push({name:'',cost:1,note:'',text:''}); again(); }
    else if(a==='rmLa'){ ed.lactions.splice(i,1); again(); }
    else if(a==='rmTag'){ ed[b.dataset.k].splice(i,1); again(); }
    else if(a==='cancel'){
      var id = edId;
      sheetDrafts.delete(draft.path);
      clearActiveSheet();
      location.hash = id ? '#'+HK+'/'+id : '#'+HK;
    }
    else if(a==='del'){
      if(!isGM()) return;
      if(!confirm('Удалить этого NPC насовсем?')) return;
      fdb.collection(cx.col).doc(edId).delete().then(function(){
        if(sheetDrafts.get(draft.path)===draft) sheetDrafts.delete(draft.path);
      }).catch(function(err){ alert('Не удалилось: '+err.message); });
      clearActiveSheet(); location.hash = '#'+HK;
    }
    else if(a==='save'){
      if(draft.imageJob) return;
      if(!ed.name.trim()){ alert('Впишите имя'); return; }
      var invalidSpeed = R.querySelector('.sheet-speed-fields input:invalid');
      if(invalidSpeed){ invalidSpeed.reportValidity(); return; }
      var data = JSON.parse(JSON.stringify(ed)); if(HK==='pcs') data.initiativeName=String(data.initiativeName||data.name||'').trim()||data.name; delete data.id;
      if(HK==='npc'){
        var invalidDamage=R.querySelector('.npc-damage-fields :invalid');
        if(invalidDamage){invalidDamage.reportValidity();return;}
        var invalidDistance=Array.from(R.querySelectorAll('[data-action-distance]')).find(function(input){return !normalizeActionDistance(input.value);});
        if(invalidDistance){invalidDistance.setCustomValidity(DISTANCE_HELP);invalidDistance.reportValidity();return;}
        [data.abilities,data.attacks,data.lactions].flat().forEach(function(action){
          if(action.distanceEnabled===true) action.distance=normalizeActionDistance(action.distance);
        });
        var invalidSpellTracker=R.querySelector('.npc-spell-tracker-fields :invalid');
        if(invalidSpellTracker){invalidSpellTracker.reportValidity();return;}
        data.spells=Object.fromEntries(Object.entries(normaliseNpcSpells(data.spells)).map(function([level,spells]){
          var filled=spells.filter(function(spell){return spell.name?.trim() || spell.url?.trim() || spell.action;});
          return [level,filled.map(function(spell){return Object.assign({},spell,{name:spell.name||'',url:spell.url||'',action:spell.action||''});})];
        }).filter(function([level,spells]){return spells.length;}));
      }
      var kind = HK;
      var ref = edId ? fdb.collection(cx.col).doc(edId) : fdb.collection(cx.col).doc();
      draft.pending = true;
      draft.message = 'Ожидаем подтверждения сохранения от базы…';
      updateSheetSaveUI(R,draft);
      ref.set(data).then(function(){
        if(sheetDrafts.get(draft.path)!==draft) return;
        var items = kind==='pcs' ? PCS : NPCS;
        if(items && !items.some(function(item){return item.id===ref.id;})){
          items.push(Object.assign({id:ref.id},data));
        }
        sheetDrafts.delete(draft.path);
        if(editingHere(draft)){
          clearActiveSheet();
          location.hash = '#'+kind+'/'+ref.id;
        }
      }).catch(function(err){
        if(sheetDrafts.get(draft.path)!==draft) return;
        draft.pending = false;
        draft.message = 'Не удалось сохранить: '+err.message;
        if(editingHere(draft)) updateSheetSaveUI(R,draft);
      });
    }
  });
}
bindSheet($('npcRoot')); bindSheet($('pcRoot'));
