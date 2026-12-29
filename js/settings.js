var settingsConditionsDraft=null, settingsOrderDraft=null, settingsReady=false, settingsSaved=null, settingsSelectedNpc='', newConditionText='';
var settingsListDrafts={};
var settingsEdits={}, settingsWrites={}, settingsMessages={}, settingsConflicts={};
var STAT_COLLAPSED_PREFIX='collapsed:';
var SETTINGS_LIST_EDITORS={
  distance:{label:'Дистанция',field:'distancePresets',save:'saveDistancePresets',add:'addDistancePreset',addLabel:'Добавить пресет',itemLabel:'Пресет',placeholder:'60 или 20/60',hint:DISTANCE_HELP,normalize:normalizeActionDistance,emptyError:DISTANCE_HELP,duplicateError:'Такой пресет уже есть.',success:'Дистанции сохранены.'},
  damage:{label:'Урон',field:'damageTypes',save:'saveDamageTypes',add:'addDamageType',addLabel:'Добавить тип урона',itemLabel:'Тип урона',placeholder:'Название типа урона',hint:'Цвет вида урона используется в формуле действия и на плашке результата. Названия также доступны в подсказках для уязвимости, сопротивления и иммунитета.',normalize:damageTypeName,emptyError:'Введите название типа урона.',duplicateError:'Такой тип урона уже есть.',success:'Типы урона сохранены.'}
};
function settingsPage(){return location.hash.split('/')[0]==='#settings'?(location.hash.split('/')[1]||'').split('?')[0]:'';}
function readCombatSettings(data){
  data=data||{};
  var savedOrder=Array.isArray(data.statOrder)?data.statOrder:[];
  var order=savedOrder.filter(function(key,index,list){
    return STAT_ORDER_DEFAULT.indexOf(key)>=0 && list.indexOf(key)===index;
  });
  if(!order.includes('speed') && order.includes('ministats')){
    order.splice(order.indexOf('ministats')+1,0,'speed');
  }
  STAT_ORDER_DEFAULT.forEach(function(key){if(order.indexOf(key)<0) order.push(key);});
  // Keep the selection in statOrder so older clients can still read the section order.
  var folded=savedOrder.find(function(key){return typeof key==='string' && key.startsWith(STAT_COLLAPSED_PREFIX);});
  var collapsed=folded?folded.slice(STAT_COLLAPSED_PREFIX.length).split(','):STAT_COLLAPSED_DEFAULT;
  var conditions=Array.isArray(data.conditions)?data.conditions.map(String):BASE.slice();
  var descriptions=data.conditionDescriptions||{};
  var storedColors=data.damageTypeColors;
  var damageColors=storedColors && typeof storedColors==='object' && !Array.isArray(storedColors)
    ? Object.entries(storedColors).flatMap(function([name,value]){
        var color=normalizeDamageColor(value);
        return name && color ? [[name,color]] : [];
      }) : [];
  return {
    conditions:conditions.map(function(name){return {name:name,description:String(Object.hasOwn(descriptions,name)?descriptions[name]:'')};}),
    statblock:{order:order,collapsed:order.filter(function(key){return collapsed.includes(key);})},
    distance:Array.isArray(data.distancePresets)?Array.from(new Set(data.distancePresets.map(normalizeActionDistance).filter(Boolean))):DEFAULT_DISTANCE_PRESETS.slice(),
    damage:Array.isArray(data.damageTypes)?Array.from(new Set(data.damageTypes.map(damageTypeName).filter(Boolean))):DEFAULT_DAMAGE_TYPES.slice(),
    damageColors:Object.fromEntries(damageColors)
  };
}
function settingsValue(settings,kind){
  if(kind!=='damage') return JSON.stringify(settings[kind]);
  var colors=Object.keys(settings.damageColors).sort().map(function(name){return [name,settings.damageColors[name]];});
  return JSON.stringify([settings.damage,colors]);
}
function damageTypeColor(name){
  var colors=settingsSaved?.damageColors;
  return colors && Object.hasOwn(colors,name) ? colors[name] : DEFAULT_DAMAGE_COLOR;
}
function copySettingsList(kind){
  return kind==='damage' ? settingsSaved.damage.map(function(name){return {name:name,color:damageTypeColor(name)};}) : settingsSaved[kind].slice();
}
function updateSavedSettings(kind,saved){
  settingsSaved[kind]=saved[kind];
  if(kind==='damage') settingsSaved.damageColors=saved.damageColors;
}
function refreshDamageSettings(){
  refreshDefenseSuggestions('damage');
  refreshDamageTypeOptions();
  renderStat();
}
function resetSettingsSession(){
  settingsReady=false; settingsSaved=null; settingsConditionsDraft=null; settingsOrderDraft=null; settingsListDrafts={};
  settingsSelectedNpc=''; newConditionText=''; settingsEdits={}; settingsWrites={}; settingsMessages={}; settingsConflicts={};
  var defaults=readCombatSettings(null);
  STATE_LIST=defaults.conditions.map(function(row){return row.name;});
  STATE_DESCRIPTIONS={}; STAT_ORDER=defaults.statblock.order; STAT_COLLAPSED=defaults.statblock.collapsed;
}
function applyStatblockSettings(template){
  var changed=JSON.stringify([STAT_ORDER,STAT_COLLAPSED])!==JSON.stringify([template.order,template.collapsed]);
  STAT_ORDER=template.order; STAT_COLLAPSED=template.collapsed;
  if(changed && isGM()) renderStat();
}
function acceptCombatSettings(doc){
  if(!settingsReady && !doc.exists && doc.metadata && doc.metadata.fromCache) return;
  var next=readCombatSettings(doc.exists?doc.data():null), before=settingsSaved, page=settingsPage();
  settingsSaved=next; settingsReady=true;
  STATE_LIST=next.conditions.map(function(row){return row.name;});
  STATE_DESCRIPTIONS=Object.fromEntries(next.conditions.map(function(row){return [row.name,row.description];}));
  applyStatblockSettings(next.statblock);
  if(!settingsEdits.conditions) settingsConditionsDraft=next.conditions.map(function(row){return Object.assign({},row);});
  if(!settingsEdits.statblock) settingsOrderDraft=next.statblock;
  Object.keys(SETTINGS_LIST_EDITORS).forEach(function(kind){
    if(!settingsEdits[kind] && (!before || settingsValue(before,kind)!==settingsValue(next,kind))){
      settingsListDrafts[kind]=copySettingsList(kind);
    }
  });
  if(isGM() && (!before || settingsValue(before,'conditions')!==settingsValue(next,'conditions'))) refreshDefenseSuggestions('condition');
  if(isGM() && (!before || settingsValue(before,'damage')!==settingsValue(next,'damage'))){
    refreshDamageSettings();
  }
  if(isGM() && (!before || settingsValue(before,'distance')!==settingsValue(next,'distance'))) refreshNpcDistancePresets();
  if(isGM() && (page==='conditions'||page==='statblock'||Object.hasOwn(SETTINGS_LIST_EDITORS,page)) && !settingsEdits[page] &&
    (!before || settingsValue(before,page)!==settingsValue(next,page))) renderSettings();
}
function markSettingsEdit(kind){
  var edit=settingsEdits[kind];
  if(!edit){edit={base:settingsValue(settingsSaved,kind),version:0};settingsEdits[kind]=edit;}
  edit.version++;
}
function showSettingsMessage(kind,message){
  settingsMessages[kind]=message;
  if(settingsPage()===kind && $('settingsMsg')) $('settingsMsg').textContent=message;
}
function updateSettingsButtons(kind){
  var button=$(SETTINGS_LIST_EDITORS[kind]?.save||{conditions:'saveConditions',statblock:'saveStatOrder'}[kind]);
  if(button) button.disabled=!!settingsWrites[kind];
  if($('settingsMsg')) $('settingsMsg').textContent=settingsMessages[kind]||'';
  var reload=$('reloadSettingsDraft');
  if(!reload) return;
  reload.hidden=!settingsConflicts[kind];
  reload.onclick=function(){
    if(settingsWrites[kind] || !confirm('Заменить черновик настройками из базы?')) return;
    delete settingsEdits[kind]; delete settingsConflicts[kind]; delete settingsMessages[kind];
    if(kind==='conditions'){
      settingsConditionsDraft=settingsSaved.conditions.map(function(row){return Object.assign({},row);});
      newConditionText='';
    }else if(Object.hasOwn(SETTINGS_LIST_EDITORS,kind)) settingsListDrafts[kind]=copySettingsList(kind);
    else settingsOrderDraft=settingsSaved.statblock;
    renderSettings();
  };
}
function saveCombatSettings(kind,patch,success){
  if(settingsWrites[kind]) return;
  var edit=settingsEdits[kind];
  if(!edit){showSettingsMessage(kind,'Изменений нет.');return;}
  if(!fdb){showSettingsMessage(kind,'Нет подключения к базе данных.');return;}
  var proposed=readCombatSettings(patch);
  if(settingsValue(proposed,kind)===edit.base && settingsValue(settingsSaved,kind)===edit.base){
    delete settingsEdits[kind]; delete settingsConflicts[kind];
    showSettingsMessage(kind,'Изменений нет.');
    renderSettings();
    return;
  }
  var session=contentSession, version=edit.version, write={};
  var ref=fdb.collection('combat').doc('state');
  settingsWrites[kind]=write;
  showSettingsMessage(kind,'Сохранение…'); updateSettingsButtons(kind);
  fdb.runTransaction(function(tx){
    return tx.get(ref).then(function(doc){
      if(session!==contentSession) throw new Error('Аккаунт сменился.');
      var saved=readCombatSettings(doc.exists?doc.data():null);
      if(settingsValue(saved,kind)!==edit.base){
        var conflict=new Error('Настройки обновились в другом окне. Черновик остался открытым.');
        conflict.savedSettings=saved;
        throw conflict;
      }
      tx.set(ref,patch,{mergeFields:Object.keys(patch)});
    });
  }).then(function(){
    if(settingsWrites[kind]!==write) return;
    delete settingsWrites[kind]; delete settingsConflicts[kind];
    if(settingsValue(settingsSaved,kind)===edit.base) updateSavedSettings(kind,proposed);
    if(kind==='statblock') applyStatblockSettings(settingsSaved.statblock);
    if(kind==='distance') refreshNpcDistancePresets();
    if(kind==='damage') refreshDamageSettings();
    if(edit.version===version){
      delete settingsEdits[kind];
      if(kind==='conditions') settingsConditionsDraft=settingsSaved.conditions.map(function(row){return Object.assign({},row);});
      else if(Object.hasOwn(SETTINGS_LIST_EDITORS,kind)) settingsListDrafts[kind]=copySettingsList(kind);
      else settingsOrderDraft=settingsSaved.statblock;
    }else edit.base=settingsValue(proposed,kind);
    showSettingsMessage(kind,success);
    if(settingsPage()===kind){
      if(edit.version===version) renderSettings();
      else updateSettingsButtons(kind);
    }
  }).catch(function(err){
    if(settingsWrites[kind]!==write) return;
    delete settingsWrites[kind];
    if(err.savedSettings){updateSavedSettings(kind,err.savedSettings);settingsConflicts[kind]=true;}
    showSettingsMessage(kind,'Не удалось сохранить: '+err.message);
    if(settingsPage()===kind) updateSettingsButtons(kind);
  });
}
function settingsPreviewHTML(n){
  if(!n) return '<p class="note">Создайте NPC, чтобы увидеть предпросмотр.</p>';
  return statHTML({id:'settings-preview',name:n.name,hp:n.hp,used:{a:{},s:{},l:{},lock:{}}},n,true,settingsOrderDraft);
}
function statOrderGroupHTML(title,folded,labels){
  var keys=settingsOrderDraft.order.filter(function(key){return key!=='speed' && settingsOrderDraft.collapsed.includes(key)===folded;});
  return '<section class="stat-order-group" data-stat-group="'+(folded?'collapsed':'visible')+'"><h3>'+title+'</h3>'+
    '<div class="stat-order-items">'+keys.map(function(key,index){
      var label=labels[key], transfer=folded?'Показать':'Свернуть';
      return '<div class="stat-order-row" data-stat-key="'+key+'" draggable="true"><span>'+esc(label)+'</span>'+
        '<button type="button" class="small" data-stat-action="up" aria-label="'+escA(label+' — выше')+'"'+(index===0?' disabled':'')+'>↑</button>'+
        '<button type="button" class="small" data-stat-action="down" aria-label="'+escA(label+' — ниже')+'"'+(index===keys.length-1?' disabled':'')+'>↓</button>'+
        '<button type="button" class="small" data-stat-action="transfer" aria-label="'+escA(transfer+' — '+label)+'">'+transfer+'</button></div>';
    }).join('')+(keys.length?'':'<p class="note">Перетащите сюда раздел.</p>')+'</div></section>';
}
function changeStatOrder(key,folded,anchor,after){
  var draft=settingsOrderDraft, order=draft.order.slice(), from=order.indexOf(key);
  if(from<0 || key===anchor) return false;
  if(anchor){
    order.splice(from,1);
    order.splice(order.indexOf(anchor)+(after?1:0),0,key);
  }
  var collapsed=order.filter(function(item){return item===key?folded:draft.collapsed.includes(item);});
  var next={order:order,collapsed:collapsed};
  if(JSON.stringify(next)===JSON.stringify(draft)) return false;
  markSettingsEdit('statblock');
  settingsOrderDraft=next;
  renderSettings();
  return true;
}
function bindStatOrderControls(list){
  var dragged='';
  list.addEventListener('click',function(e){
    var button=e.target.closest('[data-stat-action]');
    if(!button) return;
    var row=button.closest('[data-stat-key]'), key=row.dataset.statKey, action=button.dataset.statAction;
    var folded=row.closest('[data-stat-group]').dataset.statGroup==='collapsed';
    var peer=action==='up'?row.previousElementSibling:row.nextElementSibling;
    var moved=action==='transfer'?changeStatOrder(key,!folded):
      peer && changeStatOrder(key,folded,peer.dataset.statKey,action==='down');
    if(moved){
      var updated=$('statOrderList').querySelector('[data-stat-key="'+key+'"]');
      (updated.querySelector('[data-stat-action="'+action+'"]:not(:disabled)')||updated.querySelector('[data-stat-action="transfer"]')).focus({preventScroll:true});
    }
  });
  list.addEventListener('dragstart',function(e){
    var row=e.target.closest('[data-stat-key]');
    if(!row) return;
    dragged=row.dataset.statKey;
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',dragged);
  });
  list.addEventListener('dragend',function(){dragged='';});
  list.addEventListener('dragover',function(e){
    if(!dragged || !e.target.closest('[data-stat-group]')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect='move';
  });
  list.addEventListener('drop',function(e){
    var group=e.target.closest('[data-stat-group]');
    if(!dragged || !group) return;
    e.preventDefault();
    var row=e.target.closest('[data-stat-key]'), rect=row?.getBoundingClientRect();
    changeStatOrder(dragged,group.dataset.statGroup==='collapsed',row?.dataset.statKey,rect && e.clientY>rect.top+rect.height/2);
    dragged='';
  });
}
function renderListSettings(R,kind){
  var editor=SETTINGS_LIST_EDITORS[kind], draft=settingsListDrafts[kind];
  var isDamage=kind==='damage';
  var itemAttr='data-'+kind+'-index', removeAttr='data-'+kind+'-remove';
  function rowInput(index){return R.querySelector('['+itemAttr+'="'+index+'"]');}
  R.innerHTML='<div class="bar"><a class="btn" href="#settings">← Настройки</a><h1>'+editor.label+'</h1><button id="'+editor.save+'" type="button" class="bigY">Сохранить</button></div>'+
    '<div class="blk settings-list"><p class="note">'+editor.hint+'</p><div>'+
    draft.map(function(item,i){
      return '<div class="settings-list-row'+(isDamage?' settings-damage-row':'')+'"><input '+itemAttr+'="'+i+'" aria-label="'+editor.itemLabel+' '+(i+1)+'" placeholder="'+editor.placeholder+'" value="'+escA(isDamage?item.name:item)+'">'+
        (isDamage?'<input type="color" data-damage-color="'+i+'" value="'+item.color+'" aria-label="Цвет вида урона '+(i+1)+'" title="Выбрать цвет">':'')+
        '<button type="button" class="small" '+removeAttr+'="'+i+'" aria-label="Удалить '+editor.itemLabel.toLowerCase()+' '+(i+1)+'">Удалить</button></div>';
    }).join('')+'</div>'+
    '<button id="'+editor.add+'" type="button" class="small">'+editor.addLabel+'</button>'+
    '<p class="note" id="settingsMsg" role="status"></p><button id="reloadSettingsDraft" type="button" hidden>Загрузить сохранённое</button></div>';
  R.querySelectorAll('['+itemAttr+']').forEach(function(input){
    input.oninput=function(){
      markSettingsEdit(kind);
      var index=+input.getAttribute(itemAttr);
      if(isDamage) draft[index].name=input.value;
      else draft[index]=input.value;
    };
  });
  R.querySelectorAll('[data-damage-color]').forEach(function(input){
    input.oninput=function(){
      markSettingsEdit(kind);
      draft[+input.dataset.damageColor].color=normalizeDamageColor(input.value)||DEFAULT_DAMAGE_COLOR;
    };
  });
  R.querySelectorAll('['+removeAttr+']').forEach(function(button){
    button.onclick=function(){
      var index=+button.getAttribute(removeAttr);
      markSettingsEdit(kind);
      draft.splice(index,1);
      renderListSettings(R,kind);
      (rowInput(Math.min(index,draft.length-1))||$(editor.add)).focus();
    };
  });
  $(editor.add).onclick=function(){
    markSettingsEdit(kind);
    draft.push(isDamage?{name:'',color:DEFAULT_DAMAGE_COLOR}:'');
    renderListSettings(R,kind);
    rowInput(draft.length-1).focus();
  };
  $(editor.save).onclick=function(){
    var items=draft.map(function(item){return editor.normalize(isDamage?item.name:item);});
    var names=items.map(function(item){return item.toLocaleLowerCase('ru');});
    var invalid=names.findIndex(function(name,i){return !name || names.indexOf(name)!==i;});
    if(invalid>=0){
      showSettingsMessage(kind,names[invalid]?editor.duplicateError:editor.emptyError);
      rowInput(invalid).focus();
      return;
    }
    var patch={[editor.field]:items};
    if(isDamage){
      // Older actions still refer to the original name after a rename or deletion.
      var colors=new Map(Object.entries(settingsSaved.damageColors));
      items.forEach(function(name,index){
        var color=draft[index].color;
        if(color===DEFAULT_DAMAGE_COLOR) colors.delete(name);
        else colors.set(name,color);
      });
      patch.damageTypeColors=Object.fromEntries(colors);
    }
    saveCombatSettings(kind,patch,editor.success);
  };
  updateSettingsButtons(kind);
}
function renderSettings(){
  var R=$('settingsRoot');if(!R)return;if(!isGM()){R.innerHTML='<h1>Только для мастера</h1>';return;}
  var page=settingsPage();
  if(page && !['conditions','statblock','calendar'].includes(page) && !Object.hasOwn(SETTINGS_LIST_EDITORS,page)){location.hash='#settings';return;}
  if(page==='calendar'){renderCalendarSettings(R);return;}
  if(page && !settingsReady){R.innerHTML='<p class="note" role="status">Загрузка настроек…</p>';return;}
  if(Object.hasOwn(SETTINGS_LIST_EDITORS,page)){renderListSettings(R,page);return;}
  if(!page){R.innerHTML='<h1>Настройки</h1><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px"><a class="blk" href="#settings/conditions" style="display:block;color:var(--text);text-decoration:none"><h2>Состояния</h2><p class="note">Список доступных состояний и подсказок для боя</p></a><a class="blk" href="#settings/statblock" style="display:block;color:var(--text);text-decoration:none"><h2>Шаблон статблока</h2><p class="note">Порядок блоков и предпросмотр статблока NPC</p></a><a class="blk" href="#settings/distance" style="display:block;color:var(--text);text-decoration:none"><h2>Дистанция</h2><p class="note">Пресеты для действий НПС</p></a><a class="blk" href="#settings/damage" style="display:block;color:var(--text);text-decoration:none"><h2>Урон</h2><p class="note">Типы урона для карточек НПС</p></a><a class="blk" href="#settings/calendar" style="display:block;color:var(--text);text-decoration:none"><h2>Календарь</h2><p class="note">Високосные годы по имперскому календарю</p></a></div>';return;}
  var labels={header:'Имя и портрет',hp:'ХП',ministats:'КД / БМ / П. вним. / скорость / ХП / маг. параметры',speed:'Скорость',saves:'Спасброски',skills:'Навыки',actions:'Способности и атаки',legendary:'Легендарные действия',spells:'Ячейки заклинаний',defenses:'Иммунитеты / сопротивления / уязвимости'};
  if(page==='conditions'){
    R.innerHTML='<div class="bar"><a class="btn" href="#settings">← Настройки</a><h1>Состояния</h1><spacer></spacer><button class="bigY" id="saveConditions">Сохранить</button></div><div class="blk"><p class="note">Список подсказок при добавлении состояний в бою. Пользовательские состояния можно вводить вручную.</p><div id="conditionSettingsList">'+settingsConditionsDraft.map(function(row,i){return '<div class="blk" style="margin:8px 0"><div class="bar"><input data-condition-index="'+i+'" value="'+escA(row.name)+'" style="flex:1"><button class="small" data-remove-condition="'+i+'">×</button></div><label>Краткое описание (автоматически подставляется в заметку)</label><textarea data-condition-desc="'+i+'" rows="2" style="min-height:48px">'+esc(row.description)+'</textarea></div>';}).join('')+'</div><div class="bar" style="margin-top:10px"><input id="newCondition" placeholder="Новое состояние"><button id="addCondition" class="bigY">Добавить</button></div><p class="note" id="settingsMsg" role="status"></p><button id="reloadSettingsDraft" type="button" hidden>Загрузить сохранённое</button></div>';
    R.querySelectorAll('[data-condition-index]').forEach(function(inp){inp.addEventListener('input',function(){markSettingsEdit(page);settingsConditionsDraft[+inp.dataset.conditionIndex].name=inp.value;});});
    R.querySelectorAll('[data-condition-desc]').forEach(function(inp){inp.addEventListener('input',function(){markSettingsEdit(page);settingsConditionsDraft[+inp.dataset.conditionDesc].description=inp.value;});});
    R.querySelectorAll('[data-remove-condition]').forEach(function(btn){btn.onclick=function(){markSettingsEdit(page);settingsConditionsDraft.splice(+btn.dataset.removeCondition,1);renderSettings();};});
    $('newCondition').value=newConditionText;
    $('newCondition').oninput=function(){newConditionText=this.value;};
    $('addCondition').onclick=function(){
      var name=$('newCondition').value.trim();
      if(!name || settingsConditionsDraft.some(function(row){return row.name.trim()===name;})) return;
      markSettingsEdit(page); settingsConditionsDraft.push({name:name,description:''});
      newConditionText=''; renderSettings();
    };
    $('newCondition').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('addCondition').click();}});
    $('saveConditions').onclick=function(){
      var cleaned=new Map();
      settingsConditionsDraft.forEach(function(row){
        var name=row.name.trim();
        if(name && !cleaned.has(name)) cleaned.set(name,row.description.trim());
      });
      saveCombatSettings(page,{conditions:Array.from(cleaned.keys()),conditionDescriptions:Object.fromEntries(cleaned)},'Состояния сохранены.');
    };
    updateSettingsButtons(page);
    return;
  }
  if(page==='statblock'){
    var npcs=Array.isArray(NPCS)?NPCS:[], chosen=new URLSearchParams(location.hash.split('?')[1]||'').get('npc')||settingsSelectedNpc, n=npcs.filter(function(x){return x.id===chosen;})[0]||npcs[0]||null;
    R.innerHTML='<div class="bar"><a class="btn" href="#settings">← Настройки</a><h1>Шаблон статблока</h1><button class="bigY" id="saveStatOrder">Сохранить шаблон</button></div>'+
      '<div class="settings-stat-layout"><div class="settings-stat-controls"><div class="blk">'+
      '<p class="note">Перетащите разделы между списками. У текущего НПС все разделы раскрыты.</p>'+
      '<div id="statOrderList">'+statOrderGroupHTML('Всегда видно',false,labels)+statOrderGroupHTML('Свёрнуто',true,labels)+'</div>'+
      '<p class="note" id="settingsMsg" role="status"></p><button id="reloadSettingsDraft" type="button" hidden>Загрузить сохранённое</button></div></div>'+
      '<aside class="settings-stat-preview"><div class="blk"><h2 style="margin-top:0">Предпросмотр НПС вне текущего хода</h2>'+
      '<label for="statPreviewNpc">Выберите NPC</label><select id="statPreviewNpc" style="max-width:100%;width:100%">'+
      (npcs.length?npcs.map(function(x){return '<option value="'+escA(x.id)+'"'+(n&&x.id===n.id?' selected':'')+'>'+esc(x.name||'Без имени')+'</option>';}).join(''):'<option value="">Нет NPC в базе</option>')+
      '</select><div id="settingsStatPreview" style="margin-top:14px">'+settingsPreviewHTML(n)+'</div></div></aside></div>';
    $('statPreviewNpc').onchange=function(){settingsSelectedNpc=this.value;var x=npcs.find(function(n){return n.id===settingsSelectedNpc;});$('settingsStatPreview').innerHTML=settingsPreviewHTML(x);};
    bindStatOrderControls($('statOrderList'));
    $('saveStatOrder').onclick=function(){
      var encoded=STAT_COLLAPSED_PREFIX+settingsOrderDraft.collapsed.join(',');
      saveCombatSettings(page,{statOrder:settingsOrderDraft.order.concat(encoded)},'Шаблон статблока сохранён.');
    };
    updateSettingsButtons(page);
    return;
  }
}
