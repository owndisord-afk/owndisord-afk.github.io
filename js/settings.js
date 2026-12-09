var settingsConditionsDraft=null, settingsReady=false, settingsSaved=null, settingsSelectedNpc='', newConditionText='';
var settingsEdits={}, settingsWrites={}, settingsMessages={}, settingsConflicts={};
function settingsPage(){return location.hash.split('/')[0]==='#settings'?(location.hash.split('/')[1]||'').split('?')[0]:'';}
function readCombatSettings(data){
  data=data||{};
  var order=Array.isArray(data.statOrder)?data.statOrder.filter(function(key,index,list){
    return STAT_ORDER_DEFAULT.indexOf(key)>=0 && list.indexOf(key)===index;
  }):[];
  STAT_ORDER_DEFAULT.forEach(function(key){if(order.indexOf(key)<0) order.push(key);});
  var conditions=Array.isArray(data.conditions)?data.conditions.map(String):BASE.slice();
  var descriptions=data.conditionDescriptions||{};
  return {
    conditions:conditions.map(function(name){return {name:name,description:String(Object.hasOwn(descriptions,name)?descriptions[name]:'')};}),
    statblock:order
  };
}
function settingsValue(settings,kind){return JSON.stringify(settings[kind]);}
function resetSettingsSession(){
  settingsReady=false; settingsSaved=null; settingsConditionsDraft=null; settingsOrderDraft=null;
  settingsSelectedNpc=''; newConditionText=''; settingsEdits={}; settingsWrites={}; settingsMessages={}; settingsConflicts={};
  var defaults=readCombatSettings(null);
  STATE_LIST=defaults.conditions.map(function(row){return row.name;});
  STATE_DESCRIPTIONS={}; STAT_ORDER=defaults.statblock;
}
function acceptCombatSettings(doc){
  if(!settingsReady && !doc.exists && doc.metadata && doc.metadata.fromCache) return;
  var next=readCombatSettings(doc.exists?doc.data():null), before=settingsSaved, page=settingsPage();
  settingsSaved=next; settingsReady=true;
  STATE_LIST=next.conditions.map(function(row){return row.name;});
  STATE_DESCRIPTIONS=Object.fromEntries(next.conditions.map(function(row){return [row.name,row.description];}));
  STAT_ORDER=next.statblock;
  if(!settingsEdits.conditions) settingsConditionsDraft=next.conditions.map(function(row){return Object.assign({},row);});
  if(!settingsEdits.statblock) settingsOrderDraft=next.statblock.slice();
  if(isGM() && (page==='conditions'||page==='statblock') && !settingsEdits[page] &&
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
  var button=$(kind==='conditions'?'saveConditions':'saveStatOrder');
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
    }else settingsOrderDraft=settingsSaved.statblock.slice();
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
        conflict.savedSettings=saved[kind];
        throw conflict;
      }
      tx.set(ref,patch,{mergeFields:Object.keys(patch)});
    });
  }).then(function(){
    if(settingsWrites[kind]!==write) return;
    delete settingsWrites[kind]; delete settingsConflicts[kind];
    if(settingsValue(settingsSaved,kind)===edit.base) settingsSaved[kind]=proposed[kind];
    if(edit.version===version){
      delete settingsEdits[kind];
      if(kind==='conditions') settingsConditionsDraft=settingsSaved.conditions.map(function(row){return Object.assign({},row);});
      else settingsOrderDraft=settingsSaved.statblock.slice();
    }else edit.base=settingsValue(proposed,kind);
    showSettingsMessage(kind,success);
    if(settingsPage()===kind){
      if(edit.version===version) renderSettings();
      else updateSettingsButtons(kind);
    }
  }).catch(function(err){
    if(settingsWrites[kind]!==write) return;
    delete settingsWrites[kind];
    if(err.savedSettings){settingsSaved[kind]=err.savedSettings;settingsConflicts[kind]=true;}
    showSettingsMessage(kind,'Не удалось сохранить: '+err.message);
    if(settingsPage()===kind) updateSettingsButtons(kind);
  });
}
function settingsPreviewHTML(n){
  if(!n) return '<p class="note">Создайте NPC, чтобы увидеть предпросмотр.</p>';
  var old=STAT_ORDER;
  STAT_ORDER=settingsOrderDraft.slice();
  try{
    return statHTML({id:'settings-preview',name:n.name,hp:n.hp,used:{a:{},s:{},l:{},lock:{}}},n,true);
  }finally{STAT_ORDER=old;}
}
function renderSettings(){
  var R=$('settingsRoot');if(!R)return;if(!isGM()){R.innerHTML='<h1>Только для мастера</h1>';return;}
  var page=settingsPage();
  if(page && page!=='conditions' && page!=='statblock' && page!=='calendar'){location.hash='#settings';return;}
  if(page==='calendar'){renderCalendarSettings(R);return;}
  if(page && !settingsReady){R.innerHTML='<p class="note" role="status">Загрузка настроек…</p>';return;}
  if(!page){R.innerHTML='<h1>Настройки</h1><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px"><a class="blk" href="#settings/conditions" style="display:block;color:var(--text);text-decoration:none"><h2>Состояния</h2><p class="note">Список доступных состояний и подсказок для боя</p></a><a class="blk" href="#settings/statblock" style="display:block;color:var(--text);text-decoration:none"><h2>Шаблон статблока</h2><p class="note">Порядок блоков и предпросмотр статблока NPC</p></a><a class="blk" href="#settings/calendar" style="display:block;color:var(--text);text-decoration:none"><h2>Календарь</h2><p class="note">Високосные годы по имперскому календарю</p></a></div>';return;}
  var labels={header:'Имя и портрет',hp:'ХП',ministats:'КД / БМ / П. вним. / маг. параметры',saves:'Спасброски',skills:'Навыки',actions:'Способности и атаки',legendary:'Легендарные действия',spells:'Ячейки заклинаний',defenses:'Иммунитеты / сопротивления / уязвимости'};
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
    R.innerHTML='<div class="bar"><a class="btn" href="#settings">← Настройки</a><h1>Шаблон статблока</h1><button class="bigY" id="saveStatOrder">Сохранить порядок</button></div><div class="settings-stat-layout"><div class="settings-stat-controls"><div class="blk"><h2 style="margin-top:0">Порядок блоков</h2><p class="note">Перемещайте блоки стрелками. Этот порядок используется в бою и в предпросмотре.</p><div id="statOrderList">'+settingsOrderDraft.map(function(k,i){return '<div class="bar" style="margin:6px 0"><span style="flex:1">'+esc(labels[k]||k)+'</span><button class="small" data-order-up="'+i+'"'+(i===0?' disabled':'')+'>↑</button><button class="small" data-order-down="'+i+'"'+(i===settingsOrderDraft.length-1?' disabled':'')+'>↓</button></div>';}).join('')+'</div><p class="note" id="settingsMsg" role="status"></p><button id="reloadSettingsDraft" type="button" hidden>Загрузить сохранённое</button></div></div><aside class="settings-stat-preview"><div class="blk"><h2 style="margin-top:0">Предпросмотр боевого статблока</h2><label for="statPreviewNpc">Выберите NPC</label><select id="statPreviewNpc" style="max-width:100%;width:100%">'+(npcs.length?npcs.map(function(x){return '<option value="'+escA(x.id)+'"'+(n&&x.id===n.id?' selected':'')+'>'+esc(x.name||'Без имени')+'</option>';}).join(''):'<option value="">Нет NPC в базе</option>')+'</select><div id="settingsStatPreview" style="margin-top:14px">'+settingsPreviewHTML(n)+'</div></div></aside></div>';
    $('statPreviewNpc').onchange=function(){settingsSelectedNpc=this.value;var x=npcs.find(function(n){return n.id===settingsSelectedNpc;});$('settingsStatPreview').innerHTML=settingsPreviewHTML(x);};
    R.querySelectorAll('[data-order-up],[data-order-down]').forEach(function(btn){btn.onclick=function(){var i=+(btn.dataset.orderUp!=null?btn.dataset.orderUp:btn.dataset.orderDown),j=i+(btn.dataset.orderUp!=null?-1:1);if(j<0||j>=settingsOrderDraft.length)return;markSettingsEdit(page);var x=settingsOrderDraft[i];settingsOrderDraft[i]=settingsOrderDraft[j];settingsOrderDraft[j]=x;renderSettings();};});
    $('saveStatOrder').onclick=function(){saveCombatSettings(page,{statOrder:settingsOrderDraft.slice()},'Порядок статблока сохранён.');};
    updateSettingsButtons(page);
    return;
  }
}
