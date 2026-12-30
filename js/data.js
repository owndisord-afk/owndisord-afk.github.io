var FBCFG = {
  apiKey: 'AIzaSyBKCULGL2GRiiRw-Zy1LTUXu8Aff8n7E-w',
  authDomain: 'owndisord-bc209.firebaseapp.com',
  projectId: 'owndisord-bc209',
  storageBucket: 'owndisord-bc209.firebasestorage.app',
  messagingSenderId: '243181728876',
  appId: '1:243181728876:web:a131d9adb313862b2ed449'
};
var STATS = [['тел','ТЕЛ'],['сил','СИЛ'],['лвк','ЛВК'],['инт','ИНТ'],['мдр','МДР'],['хар','ХАР']];
var SKILLS = [['Акробатика','лвк'],['Анализ (Расследование)','инт'],['Атлетика','сил'],['Внимательность (Восприятие)','мдр'],['Выживание','мдр'],['Выступление','хар'],['Запугивание','хар'],['История','инт'],['Ловкость рук','лвк'],['Медицина','мдр'],['Обман','хар'],['Обращение с животными (Дрессировка)','мдр'],['Природа','инт'],['Проницательность','мдр'],['Религия','инт'],['Скрытность','лвк'],['Магия','инт'],['Убеждение','хар']];
var LISTS = [['imm','Иммунитет'],['res','Сопротивление'],['vul','Уязвимость'],['lang','Языки']];
var NPC_DEFENSES=[['vul','Уязвимость'],['res','Сопротивление'],['imm','Иммунитет к урону'],['conditionImmunities','Иммунитет к состояниям']];
var NPC_SHEET_LISTS=NPC_DEFENSES.concat([['lang','Языки']]);
var DEFAULT_DAMAGE_TYPES=['Дробящий','Колющий','Рубящий','Кислотой','Холодом','Огнём','Электричеством','Звуком','Ядом','Некротической энергией','Психической энергией','Излучением','Силовым полем'];
function damageTypeName(value){
  return typeof value==='string'?value.trim():'';
}
var DEFAULT_DAMAGE_COLOR='#e3b36c';
function normalizeDamageColor(value){
  return typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '';
}
var NPC_SPEED_TYPES = [['walk','Передвижение'],['swim','Плавание'],['climb','Лазание'],['fly','Полёт']];
function npcSpeedLabels(n){
  return NPC_SPEED_TYPES.flatMap(function([key,label]){
    var feet = n.speed?.[key];
    return typeof feet==='number' && Number.isFinite(feet) && feet>=0 ? [label+' '+feet+'\u00a0фт.'] : [];
  });
}
var NPCS = null, PCS = null, COMBAT = null, user = null, authReady = false, ed = null, edId = null, npcParts = ['npc'], fdb = null, fauth = null, unsubs = [], fbErr = '', qSig = '';
var KINDS = {npc:{h:'npc',col:'npcs',root:'npcRoot',title:'NPC'}, pcs:{h:'pcs',col:'pcs',root:'pcRoot',title:'Игровые персонажи'}}, cx = KINDS.npc, HK = 'npc';
var sheetDrafts = new Map(), activeSheetDraft = null, sheetErrors = {};
function kdata(){ return cx.h==='pcs' ? PCS : NPCS; }
function mod(v){ return (v===''||v==null||isNaN(v)) ? null : Math.floor((+v-10)/2); }
function plus(m,b){ return m==null ? null : m+b; }
function fm(n){ return n==null ? '—' : (n>=0 ? '+'+n : ''+n); }
function dash(x){ return (x==null||x==='') ? '—' : esc(x); }
function blank(){ return {name:'',initiativeName:'',initiative:'',passiveOverride:'',modOverrides:{},saveOverrides:{},skillOverrides:{},cr:'',mage:false,dc:'',spellAtk:'',showSpellInfo:false,la:'',lactions:[],spells:{},slots:{},stats:{},saves:[],ac:'',hp:'',desc:'',abilities:[],skills:[],attacks:[],imm:[],res:[],vul:[],lang:[],image:'',tokenImage:''}; }
function setP(path,val){ var k = path.split('.'), o = ed; for(var i=0;i<k.length-1;i++){ if(o[k[i]]==null) o[k[i]] = {}; o = o[k[i]]; } o[k[k.length-1]] = val; }
function getP(path){ return path.split('.').reduce(function(o,k){ return o==null ? o : o[k]; }, ed); }
function skillBonus(n,name){
  var ov=n&&n.skillOverrides&&n.skillOverrides[name]; if(ov!==''&&ov!=null&&!isNaN(+ov)) return +ov;
  var s = SKILLS.filter(function(x){ return x[0]===name; })[0]; if(!s) return null;
  var m = statModOf(n,s[1]); if(m==null) return null;
  return m + ((n.skills||[]).indexOf(name)>-1 ? (numOf(n.cr)||0) : 0);
}
function saveBonus(n,k){ var ov=n&&n.saveOverrides&&n.saveOverrides[k]; if(ov!==''&&ov!=null&&!isNaN(+ov)) return +ov; var m=statModOf(n,k); return m==null?null:m+(numOf(n.cr)||0); }
function passiveOf(n){ var ov=n&&n.passiveOverride; if(ov!==''&&ov!=null&&!isNaN(+ov)) return +ov; var b = skillBonus(n,'Внимательность (Восприятие)'); return b==null ? null : 10+b; }
var DEFAULT_DISTANCE_PRESETS=['20/60','30/120','80/320','100/400','150/600'];
var DISTANCE_HELP='Укажите дистанцию в футах, например 60 или 20/60. Дальняя дистанция должна быть не меньше обычной.';
function normalizeActionDistance(value){
  var match=typeof value==='string' && value.match(/^\s*(\d+)(?:\s*\/\s*(\d+))?\s*$/);
  if(!match) return '';
  var near=Number(match[1]);
  if(!Number.isSafeInteger(near) || near<=0) return '';
  if(match[2]===undefined) return String(near);
  var far=Number(match[2]);
  return Number.isSafeInteger(far) && far>=near ? near+'/'+far : '';
}
var ACTION_TYPES=[['d','Д','Действие'],['bd','Б','Бонусное действие'],['r','Р','Реакция']];
function actionBadgeHTML(key,decorative){
  var action=ACTION_TYPES.find(function(item){return item[0]===key;});
  if(!action) return '';
  var attributes=decorative?' aria-hidden="true"':' title="'+action[2]+'"';
  return '<span class="actbadge act-'+key+'"'+attributes+'>'+action[1]+'</span>';
}
$('spellColorLegend').innerHTML=ACTION_TYPES.map(function([key,short,label]){
  return '<li>'+actionBadgeHTML(key,true)+' '+label+'</li>';
}).join('');
function spellEntries(value){
  if(Array.isArray(value)) return value;
  if(typeof value!=='string') return [];
  return value.split('\n').map(function(line){return line.trim();}).filter(Boolean).map(function(line){
    var markdown=line.match(/^\[([^\]]+)\]\((https?:[^)\s]+)\)$/);
    if(markdown) return {name:markdown[1],url:markdown[2],action:''};
    var separator=line.indexOf('|');
    return separator<0 ? {name:line,url:'',action:''} :
      {name:line.slice(0,separator).trim(),url:line.slice(separator+1).trim(),action:''};
  });
}
function spellTrackerCount(spell){
  var n=Number(spell?.trn);
  return Number.isInteger(n)&&n>=1&&n<=100?n:1;
}
function spellTrackerId(spell){
  return spell?.tr===true && typeof spell.trackerId==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(spell.trackerId)?spell.trackerId:'';
}
function spellTrackerUsed(spell,used){
  var id=spellTrackerId(spell), v=id&&Object.hasOwn(used||{},id)?Number(used[id]):0;
  return Number.isFinite(v)?Math.max(0,Math.min(spellTrackerCount(spell),Math.floor(v))):0;
}
function normaliseNpcSpells(value){
  var seen=new Set();
  return Object.fromEntries(Object.entries(value||{}).map(function([level,spells]){
    return [level,spellEntries(spells).filter(Boolean).map(function(spell){
      var row=Object.assign({name:'',url:'',action:'',tr:false,trn:1,trp:'day'},spell);
      if(row.tr){
        if(!spellTrackerId(row)||seen.has(row.trackerId))row.trackerId=crypto.randomUUID();
        seen.add(row.trackerId);
        row.trn=spellTrackerCount(row);row.trp=row.trp==='round'?'round':'day';
      }
      return row;
    })];
  }));
}
function spellLinks(value,showAction,tracker){
  return spellEntries(value).map(function(spell){
    if(!spell || (!spell.name && !spell.url)) return '';
    var url=String(spell.url||'').trim(), name=esc(spell.name||url);
    var action=showAction && ACTION_TYPES.find(function(item){return item[0]===spell.action;});
    var cls='spl-a'+(showAction?' spell-link':'')+(action?' act-'+action[0]:'');
    var validUrl=/^https?:/i.test(url), id=tracker&&spellTrackerId(spell);
    if(!id){
      if(!validUrl)return spell.name?'<span class="spl-a">'+name+'</span>':'';
      return '<a class="'+cls+'" href="'+escA(url)+'" target="_blank" rel="noopener"'+(action?' title="'+action[2]+'"':'')+'>'+name+'</a>';
    }
    var count=spellTrackerCount(spell),used=spellTrackerUsed(spell,tracker.used),period=spell.trp==='round'?'р.':'д.',dots='';
    for(var k=0;k<count;k++){
      var label=(k<used?'Восстановить':'Потратить')+' использование '+(k+1)+' из '+count+' — '+(spell.name||url);
      dots+='<button type="button" class="spell-use'+(k<used?' used':'')+'" data-spell-use="'+escA(id)+'" data-k="'+k+'" aria-label="'+escA(label)+'" aria-pressed="'+(k<used?'true':'false')+'"'+(tracker.interactive?'':' disabled')+'></button>';
    }
    var labelHTML=validUrl?'<a class="spell-tracked-link" href="'+escA(url)+'" target="_blank" rel="noopener"'+(action?' title="'+action[2]+'"':'')+'>'+name+'</a>':'<span>'+name+'</span>';
    return '<span class="'+cls+' spell-tracked">'+labelHTML+'<span class="spell-uses">'+dots+'<span class="spell-period">/ '+period+'</span></span></span>';
  }).join('');
}
function skillsLine(n){ return (n.skills||[]).map(function(nm){ var b = skillBonus(n,nm); return b==null ? '' : esc(nm)+' '+fm(b); }).filter(Boolean).join(', '); }
function docs(sn){ return sn.docs.map(function(d){ var o = d.data(); o.id = d.id; return o; }); }
function listen(q,cb,onError,options){
  var error=onError || function(err){ fbErr = err.message; route(); };
  unsubs.push(options?q.onSnapshot(options,cb,error):q.onSnapshot(cb,error));
}
function sheetLoadError(kind){
  return function(err){
    sheetErrors[kind] = err.message;
    var parts = location.hash.slice(1).split('/');
    if(parts[0]===kind) renderNpc(parts);
  };
}
function refreshAll(){
  syncPlayerCharacters();
  linkRecoveredNpcs();
  if(window.refreshTokenNpcSelect) window.refreshTokenNpcSelect();
  render();
  var h = location.hash.slice(1);
  if(user && !ed && (h.indexOf('npc')===0 || h.indexOf('pcs')===0)) renderNpc(h.split('/'));
  if(!isGM()) renderQueue();
  if(user && isGM() && h.split('?')[0]==='settings/statblock') renderSettings();
  if(user && !editing && /^wiki-/.test(h)) renderDoc();
}
function seedLore(){
  if(!isGM()) return;
  var old = {}; try{ old = JSON.parse(localStorage.getItem('dnd-lore-v1')||'{}')||{}; }catch(e){}
  ['ket','imp'].forEach(function(k){
    if(LORE[k]==null && !loreDrafts.has(k) && old[k]) fdb.collection('lore').doc(k).set({text:old[k]}).catch(function(){});
  });
}
