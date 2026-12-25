var KEY = 'dnd-initiative-v1';
var encounterReserve=[];
var NPC_LOCAL_FIELDS=['hp','tags','a','s','l','lock','reaction'];
function npcLocalPrefix(fightId){return KEY+'-npc:'+encodeURIComponent(fightId)+':';}
function npcLocalKey(fightId,id,field){return npcLocalPrefix(fightId)+encodeURIComponent(id)+':'+field;}
function readNpcLocalFields(creature,fightId){
  if(!fightId || creature.pc || creature.npcSynced) return;
  NPC_LOCAL_FIELDS.forEach(function(field){
    try{
      var raw=localStorage.getItem(npcLocalKey(fightId,creature.id,field));
      if(raw===null) return;
      var value=JSON.parse(raw);
      if(field==='hp' || field==='tags') creature[field]=value;
      else (creature.used||(creature.used={}))[field]=value;
    }catch(e){}
  });
}
function saveNpcLocalField(creature,field){
  if(creature.pc || creature.npcSynced) return;
  var value=field==='hp'||field==='tags'?creature[field]:creature.used[field];
  try{localStorage.setItem(npcLocalKey(S.fightId,creature.id,field),JSON.stringify(value));}catch(e){}
}
function discardNpcLocalFields(fightId){
  var prefix=npcLocalPrefix(fightId);
  try{
    for(var i=localStorage.length-1;i>=0;i--){
      var key=localStorage.key(i);
      if(key && key.startsWith(prefix)) localStorage.removeItem(key);
    }
  }catch(e){}
}
// ===== СПИСОК СОСТОЯНИЙ: правьте здесь (каждое в кавычках, через запятую) =====
var BASE = ['Ослеплён','Очарован','Оглох','Испуган','Схвачен','Недееспособен','Невидим','Парализован','Окаменел','Отравлен','Лежит ничком','Опутан','Ошеломлён','Без сознания','Истощение','Замедлен','Ускорен','Концентрация','Благословлён','Горит'];
// ===== ПОДСКАЗКИ ДЛЯ ПОЛЯ «ЗАМЕТКА К СОСТОЯНИЮ»: правьте здесь =====
var NOTES = ['1 мин','10 мин','до конца сл. хода','до начала сл. хода'];
var STATE_LIST = BASE.slice();
var STATE_DESCRIPTIONS = {};
var STAT_ORDER_DEFAULT=['header','hp','ministats','speed','saves','skills','actions','legendary','spells','defenses'];
var STAT_COLLAPSED_DEFAULT=['actions','legendary','spells','defenses'];
var STAT_ORDER=STAT_ORDER_DEFAULT.slice(), STAT_COLLAPSED=STAT_COLLAPSED_DEFAULT.slice();
var PC_NAMES = []; // Игроки подгружаются из коллекции pcs в Firestore
function newFightId(){ return 'fight-'+Date.now()+'-'+Math.random().toString(36).slice(2,9); }

function fresh(){
  return {
    creatures: [],
    custom: [], npcs: {}, turn: null, round: 1, seq: 0, fightId:newFightId(), encounterPrepared:false
  };
}
function load(){
  try{ var s = localStorage.getItem(KEY); if(s){ var d = JSON.parse(s); if(d && d.creatures){
      d.creatures.forEach(function(c){ c.tags = (c.tags||[]).map(function(t){ return typeof t==='string' ? {t:t,note:''} : t; }); if(c.pc && c.name==='Амелия') c.name='Омела'; });
      // Старые заранее зашитые имена игроков больше не участвуют в инициативе.
      d.creatures = d.creatures.filter(function(c){ return !c.pc || !!c.pcId; });
      d.creatures.forEach(function(c){readNpcLocalFields(c,d.fightId);});
      if(!d.npcs) d.npcs = {};
      return d;
    } } }catch(e){}
  return fresh();
}
function saveLocalCombat(){
  try{
    localStorage.setItem(KEY,JSON.stringify(S,function(key,value){return key==='encounter'?undefined:value;}));
  }catch(e){}
}
function saveCombatChange(historyEvent){
  saveLocalCombat();
  pushCombat(historyEvent);
}
function renderCombatChange(historyEvent){
  saveCombatChange(historyEvent);
  render();
}
var S = load();
if(!S.fightId) S.fightId = newFightId();
window.addEventListener('storage',function(event){
  if(!isGM() || !event.key || event.newValue===null) return;
  var prefix=npcLocalPrefix(S.fightId);
  if(!event.key.startsWith(prefix)) return;
  var id=decodeURIComponent(event.key.slice(prefix.length).split(':')[0]);
  var creature=find(id);
  if(creature && !creature.pc){readNpcLocalFields(creature,S.fightId);render();}
});

var $ = function(id){return document.getElementById(id);};
function esc(t){var d=document.createElement('div');d.textContent=t;return d.innerHTML;}
function find(id){return S.creatures.filter(function(c){return c.id===id;})[0];}

function tagHTML(t,i,r,ro){
  var rr = r==null ? S.round : r;
  var d = '', cls = 'tag';
  if(t.dur==='inf'){ d = '<span class="tn dinf">бессрочно</span>'; cls += ' inf'; }
  else if(t.dur!=null && t.dur!==''){
    var left = t.start + t.dur - rr;
    if(left<=0){ d = '<span class="tn dend">срок вышел, снять</span>'; cls += ' expired'; }
    else d = '<span class="tn">осталось '+left+' из '+t.dur+' р.</span>';
  }
  if(t.note || d) cls += ' has-note';
  return (ro ? '<span class="'+cls+'">' : '<button class="'+cls+'" data-act="tag" data-i="'+i+'" title="Снять состояние">')+'<span class="tt">'+esc(t.t)+'</span>'+(t.note?'<span class="tn">* '+esc(t.note)+'</span>':'')+d+(ro?'</span>':'</button>');
}
var GM_UIDS = ['seQdR6ubA8S617D5mX9L6vFe4ha2','7ebGTEAvfYWswhqQmxQzfQkV1ao2'];
var PLAYER_PC_IDS = {
  'e2PojcQyVSX4Gm2qSQrL4Zp8EO33':'ZfiEOtNpTfp1QiK75o55',
  'h4HoSEkok2XL5hAAMwlV158CUbF3':'8bJGxbQt7KQl2MCsCCBd',
  'X52yicYUohMUvuwXO4UdfhOv7UW2':'6DT3nSGHONtMBRtg0T6B',
  'expzNQDpneZguSwjMboJkQ1oRWm1':'EQxIwaL6uTF5YCNDV2ds'
};
function isGM(){ return typeof user!=='undefined' && !!user && GM_UIDS.indexOf(user.uid)!==-1; }
function playerPcId(){ return user && Object.hasOwn(PLAYER_PC_IDS,user.uid) ? PLAYER_PC_IDS[user.uid] : ''; }
function isPlayer(){ return !!playerPcId(); }
function canAccessPc(id){ return isGM() || (!!playerPcId() && String(id)===playerPcId()); }
function visibleCombatCreatures(){ return COMBAT&&Array.isArray(COMBAT.creatures)?COMBAT.creatures:[]; }
function dashS(x){ return (x==null||x==='') ? '—' : esc(x); }
function numOf(x){ var m = String(x==null?'':x).match(/-?\d+/); return m ? +m[0] : null; }
function npcOf(c){ return (c.npcId && typeof NPCS!=='undefined' && NPCS) ? NPCS.filter(function(x){ return x.id===c.npcId; })[0] : null; }
function npcBaseName(name){ return name.replace(/\s*\d+$/,'').trim() || name; }
function npcByName(name){
  if(!Array.isArray(NPCS)) return null;
  var exact=name.toLowerCase(), base=npcBaseName(exact);
  return NPCS.find(function(n){return String(n.name||'').toLowerCase()===exact;}) ||
    NPCS.find(function(n){return String(n.name||'').toLowerCase()===base;});
}
function pcOf(c){ return (c && c.pc && c.pcId && typeof PCS!=='undefined' && Array.isArray(PCS)) ? PCS.filter(function(x){ return x.id===c.pcId; })[0] : null; }
function statModOf(n,k){ var ov=n&&n.modOverrides&&n.modOverrides[k]; return ov!==''&&ov!=null&&!isNaN(+ov)?+ov:mod((n&&n.stats||{})[k]); }
function initiativeModOf(n){ var ov=n&&n.initiative; return ov!==''&&ov!=null&&!isNaN(+ov)?+ov:statModOf(n,'лвк'); }
function dexModOf(c){
  var src=c&&c.pc?pcOf(c):npcOf(c);
  return src ? initiativeModOf(src) : (c && typeof c.sharedInitMod==='number' ? c.sharedInitMod : null);
}
function initiativeTotal(c){ var roll=(c.init===''||c.init==null||isNaN(+c.init))?null:+c.init, dm=dexModOf(c); return roll==null?null:roll+(dm==null?0:dm); }
function initiativeTies(rows,totalOf,bonusOf){
  var buckets=new Map(), ties=new Set();
  rows.forEach(function(row){
    var total=totalOf(row);
    if(total==null) return;
    var key=total+'|'+(bonusOf(row)??0);
    if(!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(row);
  });
  buckets.forEach(function(rows){
    if(new Set(rows.map(function(row){return row.initGroup||row.id;})).size>1){
      rows.forEach(function(row){ties.add(row.id);});
    }
  });
  return ties;
}
function syncPlayerCharacters(){
  if(!isGM() || !Array.isArray(PCS)) return;
  var people=new Map(PCS.map(function(p){return [p.id,p];}));
  var present=new Set();
  S.creatures=S.creatures.filter(function(c){
    if(!c.pc) return true;
    var person=people.get(c.pcId);
    if(!person) return !!S.turn && c.active;
    c.name=initiativeName(person);
    present.add(person.id);
    return true;
  });
  PCS.forEach(function(person){
    if(!present.has(person.id)){
      S.creatures.push({id:'pc-'+person.id,pc:true,pcId:person.id,name:initiativeName(person),init:'',active:true,tags:[]});
    }
  });
}
function initiativeName(person){return String(person.initiativeName||person.name||'Без имени').trim()||'Без имени';}
function npcMaxHp(c,N){
  var base=numOf(N?.hp);
  return c.encounter ? Math.max(c.encounter.hp,base??0) : base;
}
function rechargeValues(action){
  return action.rc && Array.isArray(action.rcv)?action.rcv.join(', '):'';
}
function combatActionHeading(title,recharge){
  if(!recharge) return title;
  return '<span class="combat-action-heading"><span>'+title+'</span>'+
    '<span class="combat-recharge">Перезарядка <b>'+esc(recharge)+'</b></span></span>';
}
function extraHTML(c){
  if(!isGM()) return '';
  var N=npcOf(c); if(!N && !c.encounter) return '';
  var mx=npcMaxHp(c,N);
  var cd=[[N?.abilities,'Способность'],[N?.attacks,'Атака']].flatMap(function([actions,label]){
    return (actions||[]).map(function(action){
      var recharge=rechargeValues(action);
      return recharge?'<span class="tag has-note"><span class="tt">'+esc(action.name||label)+'</span><span class="tn">перезарядка '+esc(recharge)+'</span></span>':'';
    });
  }).join('');
  return '<div class="extra">КД <b>'+esc(N?.ac||'—')+'</b><span>ХП <input type="number" data-hpid="'+c.id+'" data-act="hp" value="'+(c.hp==null?'':c.hp)+'"> / <b>'+(mx==null?'—':mx)+'</b></span><span class="npc-hp-adjustments"><span>Урон <input type="number" data-act="dmg" aria-label="Урон" placeholder="0"></span><span>Лечение <input type="number" data-act="heal" aria-label="Лечение" placeholder="0"></span></span>'+(cd?'<div class="npc-recharges">'+cd+'</div>':'')+'</div>';
}
function hpPct(cur,mx){ if(!mx || cur===''||cur==null||isNaN(cur)) return 0; return Math.max(0,Math.min(100,Math.round(cur/mx*100))); }
function hpColor(p){ return p>50 ? 'var(--pc)' : p>25 ? 'var(--brass)' : 'var(--npc)'; }
function spellInfo(N){ var parts=[]; if(N.showSpellInfo || N.mage){ if(N.dc!==''&&N.dc!=null) parts.push('<span>СЛ закл. <b>'+esc(N.dc)+'</b></span>'); if(N.spellAtk!==''&&N.spellAtk!=null) parts.push('<span>Мод. атаки закл. <b>'+esc(N.spellAtk)+'</b></span>'); } return parts.join(''); }
function actionDistanceHTML(action,visible){
  var distance=visible && action.distanceEnabled===true && normalizeActionDistance(action.distance);
  return distance?' <span class="action-distance">'+distance+'&nbsp;фт.</span>':'';
}
var DAMAGE_DICE=[4,6,8,10,12,20,100];
var damageRolls=new Map(), damageTurn=null;
function damageRows(action){
  return action.damageEnabled===true && Array.isArray(action.damage) ? action.damage.filter(function(row){
    return row && Number.isInteger(row.count) && row.count>=0 && row.count<=100 &&
      (DAMAGE_DICE.includes(row.sides) || (row.sides===0 && row.count===0)) &&
      Number.isFinite(row.modifier) && !!row.type;
  }).map(function({count,sides,modifier,type}){
    return {count:count,sides:sides,modifier:modifier,type:type};
  }) : [];
}
function damageSigned(value){
  return value<0?' − '+Math.abs(value):' + '+value;
}
function damageFormula(row,compact){
  var modifier=row.modifier?damageSigned(row.modifier):'';
  return row.count ? row.count+'к'+row.sides+(compact?modifier.replaceAll(' ',''):modifier) : String(row.modifier);
}
function damageColorStyle(type){
  var accent=damageTypeColor(type);
  var channels=accent.slice(1).match(/../g).map(function(part){return parseInt(part,16);});
  var luminance=channels.reduce(function(sum,channel,i){
    var srgb=channel/255, linear=srgb<=0.04045?srgb/12.92:Math.pow((srgb+0.055)/1.055,2.4);
    return sum+linear*[0.2126,0.7152,0.0722][i];
  },0);
  // Keep dark custom swatches recognizable and use a lighter tint for readable text.
  var ink=luminance>=0.34?accent:'color-mix(in srgb,'+accent+' 35%,var(--text))';
  return ' style="--damage-color:'+accent+';--damage-ink:'+ink+'"';
}
function damageFormulaHTML(rows){
  if(!rows.length) return '';
  return '<span class="damage-formula">'+rows.map(function(row,index){
    return '<span>'+(index?' <span class="damage-formula-plus">+</span> ':'')+
      '<span class="damage-formula-type"'+damageColorStyle(row.type)+'>'+esc(damageFormula(row,true)+' '+row.type)+'</span></span>';
  }).join('')+'</span>';
}
function combatActionDamage(c,action,category,index,preview,visible){
  var rows=visible?damageRows(action):[];
  return {
    formula:damageFormulaHTML(rows),
    controls:!preview && rows.length?combatDamageHTML(c,action,category,index,rows):''
  };
}
function damageRollKey(creature,action,category,index){
  return JSON.stringify([creature.id,creature.npcId,action.damageId||[category,index]]);
}
function damageResult(roll,rows){
  if(!roll) return '';
  var byType=new Map();
  rows.forEach(function(row,i){
    var dice=roll.base[i], extra=roll.critical?.[i]||[];
    var sum=dice.concat(extra).reduce(function(total,die){return total+die;},row.modifier);
    if(!byType.has(row.type)) byType.set(row.type,{sums:[],lines:[]});
    var group=byType.get(row.type);
    group.sums.push(sum);
    if(row.type===roll.detailType){
      var calculation=dice.join(' + ')+(extra.length?' + ('+extra.join(' + ')+') крит':'');
      if(dice.length) calculation+=damageSigned(row.modifier)+' = ';
      group.lines.push(damageFormula(row)+' = '+calculation+sum+' '+row.type);
    }
  });
  var details='';
  var totals=Array.from(byType,function([type,{sums,lines}]){
    var open=roll.detailType===type;
    var raw=sums.reduce(function(total,sum){return total+sum;},0);
    var nonnegative=Math.max(0,raw);
    var total=roll.divisor===1?nonnegative:Math.floor(nonnegative/roll.divisor);
    if(open){
      if(sums.length>1 || raw<0 || roll.divisor!==1){
        var steps=sums.length>1?sums.map(function(sum){return sum<0?'('+sum+')':sum;}).join(' + ')+' = '+raw:String(raw);
        if(raw<0) steps+=' → '+nonnegative;
        if(roll.divisor!==1) steps+='; ⌊'+nonnegative+' / '+roll.divisor+'⌋ = '+total;
        lines.push(type+': '+steps);
      }
      details='<small class="damage-calculation"'+damageColorStyle(type)+'>'+
        lines.map(function(line){return '<span>'+esc(line)+'</span>';}).join('')+'</small>';
    }
    return '<button type="button" class="damage-chip" data-damage-detail="'+escA(type)+'" aria-expanded="'+open+
      '" aria-label="'+escA(total+' '+type+', расчёт урона')+'"'+damageColorStyle(type)+'><b>'+total+'</b> '+esc(type)+
      '<i class="damage-chip-chevron" aria-hidden="true"></i></button>';
  });
  return '<div class="damage-total">'+totals.join('')+'</div>'+details;
}
function showDamageRoll(group,roll,rows){
  group.querySelector('.damage-result').innerHTML=damageResult(roll,rows);
  group.querySelector('[data-damage-op="critical"]').disabled=!roll || !!roll.critical;
  group.querySelectorAll('[data-damage-divisor]').forEach(function(button){
    button.disabled=!roll;
    button.setAttribute('aria-pressed',String(!!roll && roll.divisor===Number(button.dataset.damageDivisor)));
  });
}
function combatDamageHTML(creature,action,category,index,rows){
  var roll=damageRolls.get(damageRollKey(creature,action,category,index));
  if(roll?.signature!==JSON.stringify(rows)) roll=null;
  function button(op,label,icon,disabled,attributes){
    return '<button type="button" class="small" data-damage-op="'+op+'" title="'+label+'" aria-label="'+label+'"'+
      (disabled?' disabled':'')+(attributes||'')+'>'+icon+'</button>';
  }
  function fraction(divisor,label,icon){
    return button('divide',label,icon,!roll,' data-damage-divisor="'+divisor+'" aria-pressed="'+(roll?.divisor===divisor)+'"');
  }
  return '<div class="combat-damage" data-damage-category="'+category+'" data-damage-index="'+index+'">'+
    '<div class="damage-buttons">'+
    button('roll','Бросить урон','⚄')+button('critical','Критический урон','20',!roll||!!roll.critical)+
    fraction(2,'Половина урона','½')+fraction(4,'Четверть урона','¼')+
    '</div><div class="damage-result" aria-live="polite">'+damageResult(roll,rows)+'</div></div>';
}
function onDamageRoll(button,creature){
  if(creature.pc || button.disabled) return;
  var group=button.closest('.combat-damage');
  var category=group.dataset.damageCategory, index=Number(group.dataset.damageIndex);
  var action=npcOf(creature)?.[category]?.[index];
  if(!action) return;
  var rows=damageRows(action), signature=JSON.stringify(rows);
  if(!rows.length) return;
  var key=damageRollKey(creature,action,category,index), roll=damageRolls.get(key);
  var detailType=button.dataset.damageDetail, restoreFocus=button===document.activeElement;
  function rollDice(){
    return rows.map(function(row){
      return Array.from({length:row.count},function(){return 1+Math.floor(Math.random()*row.sides);});
    });
  }
  if(button.dataset.damageOp==='roll'){
    roll={creatureId:creature.id,signature:signature,base:rollDice(),critical:null,divisor:1};
    damageRolls.set(key,roll);
  }else if(roll?.signature!==signature){
    return;
  }else if(detailType!==undefined){
    roll.detailType=roll.detailType===detailType?null:detailType;
  }else if(button.dataset.damageOp==='critical'){
    if(roll.critical) return;
    roll.critical=rollDice();
    roll.divisor=1;
    group.querySelector('[data-damage-op="roll"]').focus({preventScroll:true});
  }else{
    var divisor=Number(button.dataset.damageDivisor);
    roll.divisor=roll.divisor===divisor?1:divisor;
  }
  showDamageRoll(group,roll,rows);
  if(detailType!==undefined && restoreFocus){
    Array.from(group.querySelectorAll('[data-damage-detail]')).find(function(chip){
      return chip.dataset.damageDetail===detailType;
    })?.focus({preventScroll:true});
  }
}
function statHTML(c,N,previewNpc,layout){
  var u=c.used||(c.used={}), mx=npcMaxHp(c,N);
  if(!u.a)u.a={}; if(!u.s)u.s={}; if(!u.l)u.l={};
  var avatar=N.tokenImage||N.image||'', blocks={}, combatNpc=!c.pc && (!!c.npcId || previewNpc);
  var previewDisabled=previewNpc?' disabled':'';
  var sourceName=(!c.pc && c.npcId && N.name) || c.name;
  var fightName=sourceName!==c.name?'<div class="stat-fight-name">'+esc(c.name)+'</div>':'';
  var title=(avatar?'<img class="npc-mini" src="'+escA(avatar)+'" alt="">':'')+'<span>'+esc(sourceName)+'</span>';
  blocks.header=fightName+(previewNpc && !N.id?'<div class="stat-sheet-link">'+title+'</div>':
    '<a class="stat-sheet-link" href="#'+(c.pc?'pcs':'npc')+'/'+N.id+'" target="_blank" rel="noopener" title="Открыть лист персонажа">'+title+'</a>');
  var hpInput='<input type="number" data-hpid="'+c.id+'" data-act="hp"'+(combatNpc?' aria-label="Текущие ХП"':'')+(previewNpc?' readonly':'')+' value="'+(c.hp==null?'':c.hp)+'">';
  var hpBar='<div class="hpbar"><i data-hpbar="'+c.id+'" style="width:'+hpPct(c.hp,mx)+'%;background:'+hpColor(hpPct(c.hp,mx))+'"></i></div>';
  var maxHp=mx==null?'—':mx;
  if(!combatNpc){
    blocks.hp='<div class="hpbox"><div class="hpcell"><span>Max ХП</span><b>'+maxHp+'</b></div><div class="hpcell cur"><span>Текущие ХП</span>'+hpInput+'</div><div class="hpcell dmg"><span>Урон</span><input class="damage" type="number" data-act="dmg" placeholder="0"></div>'+hpBar+'</div>';
  }
  var mini='<div class="ministats'+(combatNpc?' combat-ministats':'')+'"><div><span>КД</span><b>'+esc(N.ac||'—')+'</b></div><div><span>БМ</span><b>'+dashS(N.cr)+'</b></div><div><span>П. вним.</span><b>'+dashS(passiveOf(N))+'</b></div>';
  var spellStats=!N.mage&&spellInfo(N)?'<div><span>СЛ закл.</span><b>'+dashS(N.dc)+'</b></div><div><span>Атака закл.</span><b>'+dashS(N.spellAtk)+'</b></div>':'';
  if(combatNpc){
    mini+='<div><span>Макс ХП</span><b>'+maxHp+'</b></div><div><span>Текущие ХП</span>'+hpInput+'</div></div>'+hpBar;
    blocks.ministats=mini+(spellStats?'<div class="ministats">'+spellStats+'</div>':'');
  }else{
    blocks.ministats=mini+spellStats+'</div>';
  }
  if(combatNpc){
    var stats=N.stats||{};
    var modifiers=STATS.map(function(s){return statModOf(N,s[0]);});
    if(STATS.some(function(s,i){return (stats[s[0]]!=null && stats[s[0]]!=='') || modifiers[i]!=null;})){
      blocks.ministats+='<table class="st combat-ability-scores" aria-label="Характеристики"><thead><tr><td></td>'+
        STATS.map(function(s){return '<th scope="col">'+s[1]+'</th>';}).join('')+
        '</tr></thead><tbody><tr><th scope="row">Знач.</th>'+
        STATS.map(function(s){return '<td>'+dashS(stats[s[0]])+'</td>';}).join('')+
        '</tr><tr><th scope="row">Мод.</th>'+
        modifiers.map(function(value){return '<td>'+fm(value)+'</td>';}).join('')+
        '</tr></tbody></table>';
    }
  }
  var speeds = c.pc ? [] : npcSpeedLabels(N);
  blocks.speed = speeds.length ? '<p class="stat-speed"><b>Скорость:</b> '+speeds.join(', ')+'</p>' : '';
  var sk=skillsLine(N), sv=(N.saves||[]).map(function(k){var st=STATS.filter(function(x){return x[0]===k;})[0];return (st?st[1]:k.toUpperCase())+' '+fm(saveBonus(N,k));});
  blocks.saves=sv.length?'<p style="margin:8px 0 0"><b>Спасброски:</b> '+sv.join(', ')+'</p>':'';
  blocks.skills=sk?'<p style="margin:8px 0 0"><b>Навыки:</b> '+sk+'</p>':'';
  var ab='', showNpcAction=isGM() && (combatNpc || previewNpc);
  (N.abilities||[]).forEach(function(a,i){
    var distance=actionDistanceHTML(a,showNpcAction);
    var recharge=combatNpc?rechargeValues(a):'';
    var damage=combatActionDamage(c,a,'abilities',i,previewNpc,showNpcAction);
    if(!a.tr&&!a.note&&!a.name&&!a.text&&!distance&&!damage.formula&&!recharge)return;
    var n=+a.trn||1, used=u.a[i]||0, cells='', period=a.trp==='round'?'р/раунд':'р/день', lk=!!(u.lock&&u.lock[i]);
    if(a.tr)for(var k=0;k<n;k++)cells+='<span class="slot'+(k<used?' used':'')+'" data-su="a" data-i="'+i+'" data-k="'+k+'"></span>';
    var act=actionBadgeHTML(a.action);
    var uses=''; if(a.tr){uses=' <span class="note">'+n+' '+period+'</span> '+cells; if(a.trp==='round') uses+=' <button type="button" class="lockbtn'+(lk?' on':'')+'" data-lock="'+i+'"'+previewDisabled+' title="'+(lk?'Заблокировано от автосброса. Нажми, чтобы разблокировать':'Заблокировать от автосброса в начале раунда')+'">'+(lk?'🔒':'🔓')+'</button>'; }
    var title=act+'<b>'+esc(a.name||'Способность')+'</b>'+distance+uses;
    ab+='<p style="margin:8px 0 0">'+combatActionHeading(title,recharge)+damage.formula+
      (a.note?(damage.formula||recharge?'':'<br>')+'<span class="note">'+esc(a.note)+'</span>':'')+'</p>'+damage.controls;
  });
  (N.attacks||[]).forEach(function(a,i){
    var act=actionBadgeHTML(a.action);
    var recharge=combatNpc?rechargeValues(a):'';
    var damage=combatActionDamage(c,a,'attacks',i,previewNpc,showNpcAction);
    var title=act+'<b>'+esc(a.name||'Атака')+'</b>'+actionDistanceHTML(a,showNpcAction)+
      (a.hit?' <span class="note">'+esc(a.hit)+'</span>':'');
    ab+='<p style="margin:8px 0 0">'+combatActionHeading(title,recharge)+damage.formula+
      (a.note?(damage.formula||recharge?'':'<br>')+'<span class="note">'+esc(a.note)+'</span>':'')+'</p>'+damage.controls;
  });
  blocks.actions=ab?'<hr class="sep">'+ab:'';
  var la='';
  if((N.lactions||[]).length||numOf(N.la)){
    var totL=numOf(N.la)||0,usedL=(u.l||{})[0]||0,leftL=Math.max(0,totL-usedL),cellsL='';
    for(var q=0;q<totL;q++)cellsL+='<span class="slot'+(q<usedL?' used':'')+'" data-su="l" data-i="0" data-k="'+q+'"></span>';
    la='<hr class="sep"><div class="spellhead"><b>Легендарные действия</b><div class="dcbox"><span>Очки ЛД</span><b>'+leftL+'/'+totL+'</b></div></div>'+(totL?'<div style="margin-bottom:6px">'+cellsL+'</div>':'');
    (N.lactions||[]).forEach(function(a,i){
      var cost=+a.cost||1, dis=leftL<cost, damage=combatActionDamage(c,a,'lactions',i,previewNpc,showNpcAction);
      la+='<button type="button" class="la-act'+(dis?' dis':'')+'" data-la="'+i+'"'+previewDisabled+
        ' title="'+(dis?'Не хватает очков':'Применить: −'+cost+' ОЛД')+'"><span class="cost">−'+cost+'</span><b>'+
        esc(a.name||'Действие')+'</b>'+actionDistanceHTML(a,showNpcAction)+damage.formula+
        (a.note?'<span class="note">'+esc(a.note)+'</span>':'')+'</button>'+damage.controls;
    });
  }
  blocks.legendary=la;
  var spell='', showSpellAction=isGM() && (combatNpc || previewNpc);
  if(N.mage){
    var rows='';
    for(var l=1;l<=9;l++){var cnt=(N.slots||{})[l]||0;if(!cnt)continue;var us=u.s[l]||0,cl='';for(var k=0;k<cnt;k++)cl+='<span class="slot'+(k<us?' used':'')+'" data-su="s" data-i="'+l+'" data-k="'+k+'"></span>';var sp=spellLinks((N.spells||{})[l],showSpellAction);rows+='<tr><td>'+l+'</td><td>'+cl+(sp?'<div class="spl">'+sp+'</div>':'')+'</td></tr>';}
    var cz=spellLinks((N.spells||{})[0],showSpellAction);if(cz)rows='<tr><td>Заг.</td><td><div class="spl">'+cz+'</div></td></tr>'+rows;
    if(rows||spellInfo(N))spell='<hr class="sep"><div class="spellblock"><div class="spellhead"><b>Ячейки заклинаний</b>'+(spellInfo(N)?'<div class="spellparams">'+spellInfo(N)+'</div>':'')+'</div>'+(rows?'<table class="st">'+rows+'</table>':'')+'</div>';
  }else if(spellInfo(N))spell='<div class="spellblock spellblock-small"><div class="spellparams">'+spellInfo(N)+'</div></div>';
  blocks.spells=N.mage?spell:'';
  var defenses=combatNpc?NPC_DEFENSES:LISTS.slice(0,3);
  var def=defenses.map(function([key,label]){
    return Array.isArray(N[key]) && N[key].length?'<p style="margin:8px 0 0"><b>'+label+':</b> '+N[key].map(esc).join(', ')+'</p>':'';
  }).join('');
  blocks.defenses=def;
  var order=layout?.order||STAT_ORDER, collapsed=layout?.collapsed||[], hidden='';
  var statClass=combatNpc?' combat-npc-stat'+(layout?'':' combat-npc-current'):'';
  var h='<div class="blk'+statClass+'" data-id="'+c.id+'">';
  if(combatNpc){
    var reaction='<label class="combat-reaction" title="Реакция потрачена">'+actionBadgeHTML('r',true)+'<input type="checkbox" data-act="reaction" aria-label="Реакция потрачена"'+(u.reaction?.spent?' checked':'')+previewDisabled+'></label>';
    if(order.find(function(key){return blocks[key] && !collapsed.includes(key);})==='header'){
      blocks.header='<div class="combat-stat-heading"><div>'+blocks.header+'</div>'+reaction+'</div>';
    }else{
      h+='<div class="combat-stat-heading">'+reaction+'</div>';
    }
  }
  order.forEach(function(key){
    if(!blocks[key]) return;
    if(collapsed.includes(key)) hidden+=blocks[key];
    else h+=blocks[key];
  });
  if(hidden){
    var label=collapsed.includes('header')?'Подробности · '+esc(c.name):'Подробности';
    h+='<details class="stat-details"'+(layout.open?' open':'')+'><summary>'+label+'</summary><div>'+hidden+'</div></details>';
  }
  return h+'</div>';
}

function npcTurnStatLayout(c,open){
  return c && c.id!==S.turn ? {collapsed:STAT_COLLAPSED,open:open} : undefined;
}
function renderStat(){
  if(damageTurn?.fightId!==S.fightId){
    damageRolls.clear();
  }else if(damageTurn?.id && (damageTurn.id!==S.turn || damageTurn.round!==S.round)){
    damageRolls.forEach(function(roll,key){
      if(roll.creatureId===damageTurn.id) damageRolls.delete(key);
    });
  }
  damageTurn={fightId:S.fightId,id:S.turn,round:S.round};
  var cur = '', rest = '', list=$('statAll');
  var opened=new Set(Array.from(list.querySelectorAll('.stat-details[open]'),function(details){
    return details.parentElement.dataset.id;
  }));
  if(isGM()) S.creatures.forEach(function(c){
    if(!c.active) return;
    var N = npcOf(c); if(!N) return;
    var stat=statHTML(c,N,false,npcTurnStatLayout(c,opened.has(c.id)));
    if(c.id===S.turn) cur=stat;
    else rest+=stat;
  });
  $('stat').innerHTML = cur || '<div class="placeholder">Здесь появится статблок непися, когда подойдёт его ход</div>';
  list.innerHTML = rest || '<p class="note">Статблоки неписей, добавленных в бой из базы, будут здесь.</p>';
  if(isGM() && typeof refreshSheetStatPreview==='function' && HK==='npc') refreshSheetStatPreview();
}
(function(){
  var tracker=$('v-tracker'), nav=document.querySelector('nav.top');
  var header=tracker.querySelector('header'), status=$('combatStatus'), main=tracker.querySelector('main');
  var observer=new ResizeObserver(function(){
    if(!header.getClientRects().length) return;
    var padding=getComputedStyle(main);
    var insets=main.getBoundingClientRect().top+window.scrollY+parseFloat(padding.paddingTop)+parseFloat(padding.paddingBottom);
    tracker.style.setProperty('--combat-panel-insets',insets+'px');
    tracker.style.setProperty('--combat-nav-height',nav.getBoundingClientRect().height+'px');
    tracker.style.setProperty('--combat-header-height',header.getBoundingClientRect().height+'px');
  });
  [nav,header,status].forEach(function(element){observer.observe(element,{box:'border-box'});});
})();
function render(){
  document.body.classList.toggle('guest', !isGM());
  var present = S.creatures.filter(function(c){return c.active;});
  var ties=initiativeTies(present,initiativeTotal,dexModOf);
  var html = present.map(function(c){
    var cls = 'row' + (c.pc?'':' npc') + (S.turn===c.id?' current':'') + (ties.has(c.id)?' tie':'');
    return '<li class="'+cls+'" data-id="'+c.id+'">'+
      '<span class="name">'+esc(c.name)+'<small>'+(c.pc?'игрок':'НПС')+'</small> '+
        '<button class="del" data-act="del" title="'+(c.pc?'Убрать из боя (нет на игре)':'Удалить')+'" aria-label="Убрать">×</button></span>'+
      '<div class="init-wrap"><input class="init" type="number" data-act="init" value="'+esc(String(c.init))+'" placeholder="Бросок" aria-label="'+(c.initGroup?'Общий бросок инициативы группы':'Бросок инициативы')+'"><small class="init-total">'+(initiativeTotal(c)==null?'':(fm(dexModOf(c)==null?0:dexModOf(c))+' = '+initiativeTotal(c)))+'</small></div>'+
      '<div class="tags">'+c.tags.map(function(t,i){ return tagHTML(t,i); }).join('')+'</div>'+extraHTML(c)+
    '</li>';
  }).join('');
  $('list').innerHTML = html || '<li class="empty">Список пуст</li>';
  $('round').textContent = S.round;

  var keepWho = $('who').value;
  var away = S.creatures.filter(function(c){return c.pc && !c.active;});
  $('absent').innerHTML = away.length ? '<span>Нет на игре:</span>' + away.map(function(c){return '<button data-back="'+c.id+'" title="Вернуть в бой">+ '+esc(c.name)+'</button>';}).join('') : '';
  $('who').innerHTML = present.map(function(c){return '<option value="'+c.id+'">'+esc(c.name)+'</option>';}).join('');
  if(keepWho && find(keepWho)) $('who').value = keepWho;


  renderStat();
  if(typeof renderEncounterCombat==='function') renderEncounterCombat();
  if(typeof renderFightMini==='function') renderFightMini();
}

function setHp(c,v,src,damage){
  var old=c.hp, delta=old==='' || old==null || v==='' ? 0 : v-old;
  c.hp = v; saveNpcLocalField(c,'hp');
  if(damage>0 || delta<0) saveCombatChange(newNpcHistoryEvent('damage',c,damage>0?damage:-delta));
  else if(delta>0) saveCombatChange(newNpcHistoryEvent('healing',c,delta));
  else saveCombatChange();
  var pp=hpPct(v,npcMaxHp(c,npcOf(c)));
  Array.prototype.forEach.call(document.querySelectorAll('[data-hpbar="'+c.id+'"]'), function(b){ b.style.width = pp+'%'; b.style.background = hpColor(pp); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-hpid="'+c.id+'"]'), function(x){ if(x!==src) x.value = v; });
}
function onTrkInput(e){
  if(!isGM()) return;
  var t = e.target, act = t.dataset.act;
  if(act!=='init') return;
  var row=t.closest('li'), c=row&&find(row.dataset.id);
  if(!c) return;
  if(!canEditSharedCombat()){t.value=c.init;return;}
  var members=c.initGroup?S.creatures.filter(function(member){return member.initGroup===c.initGroup;}):[c];
  var controls=c.initGroup?new Map(Array.from($('list').children,function(li){return [li.dataset.id,li];})):null;
  members.forEach(function(member){
    member.init=t.value;
    var li=controls?controls.get(member.id):row;
    if(!li) return;
    if(member!==c) li.querySelector('.init').value=t.value;
    var total=initiativeTotal(member), out=li.querySelector('.init-total');
    if(out) out.textContent=total==null?'':fm(dexModOf(member)??0)+' = '+total;
  });
  saveCombatChange();
}
function onHpChange(e){
  var t=e.target;
  if(!isGM() || t.dataset.act!=='hp' || t.validity.badInput) return;
  var c=find(t.dataset.hpid);
  if(!c) return;
  readNpcLocalFields(c,S.fightId);
  if(!canEditSharedCombat()){t.value=c.hp;return;}
  setHp(c,t.value===''?'':t.valueAsNumber,t);
}
function onTrkKey(e){
  if(!isGM()) return;
  if(e.key==='Enter' && e.target.dataset.act==='init'){
    e.preventDefault();
    if(!canEditSharedCombat()) return;
    sortInitiative(); reorderInitiativeDOM(); saveCombatChange();
    var inputs = Array.prototype.slice.call(document.querySelectorAll('#list input.init'));
    var nextEmpty = inputs.filter(function(i){ return i.value===''; })[0];
    if(nextEmpty) nextEmpty.focus(); else e.target.blur();
    return;
  }
  var t=e.target, act=t.dataset.act;
  if(e.key!=='Enter') return;
  if(act==='hp'){t.blur();return;}
  if(act!=='dmg' && act!=='heal') return;
  var amount=t.valueAsNumber, box=t.closest('[data-id]'), c=box&&find(box.dataset.id);
  if(!c || !Number.isFinite(amount) || (act==='heal' && amount<=0) || !canEditSharedCombat()) return;
  readNpcLocalFields(c,S.fightId);
  if(c.hp==='' || c.hp==null) return;
  var mx=npcMaxHp(c,npcOf(c));
  if(act==='heal' && mx==null) return;
  var v=act==='heal'?Math.max(c.hp,Math.min(mx,Number(c.hp)+amount)):Math.max(0,c.hp-amount);
  if(act==='dmg' && mx!=null) v=Math.min(mx,v);
  t.value='';
  setHp(c,v,null,act==='dmg'?amount:0);
}
$('list').addEventListener('input', onTrkInput);
$('list').addEventListener('change', onHpChange);
function onStatChange(e){
  var t=e.target;
  if(t.dataset.act!=='reaction'){onHpChange(e);return;}
  var box=t.closest('[data-id]'), c=box&&find(box.dataset.id);
  if(!isGM() || !c || c.pc || !c.npcId) return;
  readNpcLocalFields(c,S.fightId);
  var u=c.used||(c.used={});
  if(!canEditSharedCombat()){t.checked=!!u.reaction?.spent;return;}
  var current=S.creatures.findIndex(function(row){return row.id===S.turn;});
  // An ongoing fight saved before this tracker has no record of whose turn already began.
  var lastRound=u.reaction?.round??(S.creatures.indexOf(c)<=current?S.round:0);
  u.reaction={round:lastRound,spent:t.checked};
  saveNpcLocalField(c,'reaction');
  saveCombatChange();
}
$('stat').addEventListener('change', onStatChange);
$('list').addEventListener('keydown', onTrkKey);
$('stat').addEventListener('keydown', onTrkKey);
function onSlot(e){
  if(!isGM()) return;
  var box = e.target.closest('[data-id]'), c = box && find(box.dataset.id); if(!c) return;
  var damageButton=e.target.closest('[data-damage-op],[data-damage-detail]');
  if(damageButton){onDamageRoll(damageButton,c);return;}
  if(!canEditSharedCombat()) return;
  readNpcLocalFields(c,S.fightId);
  var u = c.used || (c.used = {a:{},s:{}}), N = npcOf(c);
  var lb = e.target.closest('.lockbtn');
  if(lb){ u.lock = u.lock || {}; u.lock[lb.dataset.lock] = !u.lock[lb.dataset.lock]; saveNpcLocalField(c,'lock'); saveCombatChange(); renderStat(); return; }
  var la = e.target.closest('.la-act');
  if(la){
    var act = N && (N.lactions||[])[+la.dataset.la]; if(!act) return;
    u.l = u.l || {}; var usedL = u.l[0]||0, total = numOf(N.la)||0, cost = +act.cost||1;
    if(total-usedL>=cost){ u.l[0] = usedL+cost; saveNpcLocalField(c,'l'); saveCombatChange(); renderStat(); }
    return;
  }
  var sl = e.target.closest('.slot'); if(!sl) return;
  var m = (u[sl.dataset.su] = u[sl.dataset.su] || {}), i = sl.dataset.i, k = +sl.dataset.k, cur = m[i]||0;
  m[i] = (cur===k+1) ? k : k+1; saveNpcLocalField(c,sl.dataset.su); saveCombatChange(); renderStat();
}
$('stat').addEventListener('click', onSlot);
$('statAll').addEventListener('click', onSlot);
$('statAll').addEventListener('change', onStatChange);
$('statAll').addEventListener('keydown', onTrkKey);
$('absent').addEventListener('click', function(e){
  if(!isGM() || !canEditSharedCombat()) return;
  var b = e.target.closest('button'); if(!b) return;
  var c = find(b.dataset.back); if(c){ c.active = true; renderCombatChange(); }
});
$('list').addEventListener('click', function(e){
  if(!isGM()) return;
  var b = e.target.closest('button'); if(!b) return;
  var li = b.closest('li'), c=li&&find(li.dataset.id);
  if(!c) return;
  if(b.dataset.act==='tag'){
    if(!canEditSharedCombat()) return;
    var removed=c.tags.splice(+b.dataset.i,1)[0];
    if(c.pc) renderCombatChange();
    else if(removed){
      saveNpcLocalField(c,'tags');
      renderCombatChange(newNpcHistoryEvent('conditionRemoved',c,removed.t));
    }
  }
  if(b.dataset.act==='del'){
    if(!canEditSharedCombat()) return;
    var removedCurrent=S.turn===c.id;
    if(removedCurrent){
      var act = S.creatures.filter(function(x){ return x.active; });
      var idx = act.map(function(x){ return x.id; }).indexOf(c.id);
      var next = act.length>1 ? act[(idx+1)%act.length] : null;
      if(next && idx===act.length-1){ S.round++; resetRoundTrackers(); }
      S.turn = next ? next.id : null; if(S.turn) startOfTurn(S.turn);
    }
    if(c.pc){ c.active = false; c.init = ''; c.tags = []; }
    else { S.creatures = S.creatures.filter(function(x){return x!==c;}); }
    renderCombatChange(removedCurrent?newFightHistoryEvent('removed',c.name):null);
  }
});

function startOfTurn(id){
  var c=find(id);
  if(!c) return;
  readNpcLocalFields(c,S.fightId);
  if(c.used){c.used.l={};saveNpcLocalField(c,'l');}
  if(c.pc || !c.npcId) return;
  var u=c.used||(c.used={});
  // Returning to a turn through the navigation controls does not start it again.
  if((u.reaction?.round??0)>=S.round) return;
  u.reaction={round:S.round,spent:false};
  saveNpcLocalField(c,'reaction');
}
function resetRoundTrackers(){
  S.creatures.forEach(function(c){
    var n=npcOf(c);
    if(!n) return;
    readNpcLocalFields(c,S.fightId);
    if(!c.used || !c.used.a) return;
    (n.abilities||[]).forEach(function(a,i){
      if(a.tr && a.trp==='round' && !(c.used.lock && c.used.lock[i])) c.used.a[i]=0;
    });
    saveNpcLocalField(c,'a');
  });
}
function val(c){ var n=initiativeTotal(c); return n==null ? -Infinity : n; }
function sortInitiative(){
  var oldOrder=S.creatures.slice();
  S.creatures.sort(function(a,b){
    if(a.active!==b.active)return a.active?-1:1;
    var d=val(b)-val(a); if(d && !isNaN(d)) return d;
    var am=dexModOf(a), bm=dexModOf(b); am=am==null?0:am; bm=bm==null?0:bm;
    if(am!==bm) return bm-am;
    return oldOrder.indexOf(a)-oldOrder.indexOf(b);
  });
}
function reorderInitiativeDOM(){
  var list=$('list'); if(!list)return;
  S.creatures.filter(function(c){return c.active;}).forEach(function(c){
    var row=list.querySelector('li[data-id="'+String(c.id).replace(/"/g,'\\"')+'"]');
    if(row) list.appendChild(row);
  });
  var present=S.creatures.filter(function(c){return c.active;}), ties=initiativeTies(present,initiativeTotal,dexModOf);
  present.forEach(function(c){var row=list.querySelector('li[data-id="'+String(c.id).replace(/"/g,'\\"')+'"]');if(row){row.classList.toggle('tie',ties.has(c.id));row.classList.toggle('current',S.turn===c.id);}});
}
function encounterInProgress(){
  return !!S.turn || (!S.encounterPrepared && encounterReserve.length>0);
}
$('startFight').onclick = function(){
  if(!isGM() || !canEditSharedCombat() || encounterInProgress()) return;
  sortInitiative();
  var act = S.creatures.filter(function(c){return c.active;});
  if(!act.length){ alert('В очереди нет участников боя.'); return; }
  S.encounterPrepared=false;
  S.turn = act[0].id;
  S.round = 1;
  startOfTurn(S.turn);
  renderCombatChange(newFightHistoryEvent('start'));
};
$('next').onclick = function(){
  if(!isGM() || S.encounterPrepared || !canEditSharedCombat()) return;
  var act = S.creatures.filter(function(c){return c.active;});
  if(!act.length) return;
  var i = act.map(function(c){return c.id;}).indexOf(S.turn);
  if(i===-1){ S.turn = act[0].id; }
  else if(i===act.length-1){ S.turn = act[0].id; S.round++; resetRoundTrackers(); }
  else { S.turn = act[i+1].id; }
  startOfTurn(S.turn);
  renderCombatChange(newFightHistoryEvent(i===-1?'start':'next'));
};
$('prev').onclick = function(){
  if(!isGM() || !canEditSharedCombat()) return;
  var act = S.creatures.filter(function(c){return c.active;});
  var i = act.map(function(c){return c.id;}).indexOf(S.turn);
  if(i===-1) return;
  if(i===0){ if(S.round===1) return; S.round--; S.turn = act[act.length-1].id; }
  else S.turn = act[i-1].id;
  renderCombatChange(newFightHistoryEvent('previous'));
};
$('newFight').onclick = function(){
  if(!isGM() || !canEditSharedCombat()) return;
  if(!confirm('Сбросить всё? Неписи, инициатива, состояния и раунд вернутся к начальному виду, все игроки вернутся в бой. Запомненные имена для подсказок сохранятся.')) return;
  var keepNames = S.npcs, historyEvent=newFightHistoryEvent('end');
  S = fresh(); S.npcs = keepNames || {}; encounterReserve=[]; syncPlayerCharacters();
  $('cond').value = ''; $('tagNote').value = ''; $('dur').value = 'inf';
  resetNpcAddForm();
  renderCombatChange(historyEvent);
};
function resetNpcAddForm(){
  $('addForm').reset();
  $('npcList').hidden=true;
  if($('npcAddStatus')) $('npcAddStatus').textContent='';
}
function prefillNpcFightName(){
  $('newName').setCustomValidity('');
  var field=$('npcFightName');
  if(!field) return;
  var source=$('newName').value.trim(), npc=npcByName(source);
  field.value=npc && npc.name.toLowerCase()===source.toLowerCase()?npc.name:source;
}
$('newName').addEventListener('input',prefillNpcFightName);
$('newName').addEventListener('change',prefillNpcFightName);
$('addForm').onsubmit = function(e){
  e.preventDefault();
  if(!isGM()) return;
  var fields=e.currentTarget.elements;
  var countField=fields.namedItem('npcCount'), nameField=fields.namedItem('npcFightName');
  if($('npcAdd')?.disabled || !countField || !nameField) return;
  var sourceField=fields.namedItem('newName'), source=sourceField.value.trim(), count=countField.valueAsNumber;
  if(!source){
    sourceField.setCustomValidity('Введи имя существа.');
    sourceField.reportValidity();
    return;
  }
  if(!Number.isInteger(count) || !countField.validity.valid) return;
  if(!canEditSharedCombat()){
    if($('npcAddStatus')) $('npcAddStatus').textContent=$('combatMessage').textContent;
    return;
  }
  var name=nameField.value.trim() || source;
  if(count>1){
    chooseNpcGroupInitiative({source:source,name:name,count:count,fightId:S.fightId});
    return;
  }
  addNpcInstances(source,name,count);
};
function addNpcInstances(source,name,count,roll){
  var npc=npcByName(source), hp=npc?numOf(npc.hp):null;
  var next=1;
  if(count>1){
    var prefix=name.toLowerCase()+' ';
    S.creatures.forEach(function(c){
      if(c.pc || !c.name.toLowerCase().startsWith(prefix)) return;
      var suffix=c.name.slice(prefix.length), number=Number(suffix);
      if(/^\d+$/.test(suffix) && Number.isSafeInteger(number) && number<=Number.MAX_SAFE_INTEGER-count){
        next=Math.max(next,number+1);
      }
    });
  }
  var idPrefix='n'+Date.now()+'-', initGroup=roll==null?'':'group-'+idPrefix+S.seq;
  for(var i=0;i<count;i++){
    var creature={id:idPrefix+(S.seq++),name:count===1?name:name+' '+(next+i),pc:false,npcSynced:true,
      npcId:npc?npc.id:'',init:roll??'',active:true,tags:[]};
    if(initGroup) creature.initGroup=initGroup;
    if(npc){creature.hp=hp==null?'':hp;creature.used={a:{},s:{}};}
    S.creatures.push(creature);
  }
  var base=npc?npc.name:npcBaseName(source);
  S.npcs={...S.npcs,[base]:(Object.hasOwn(S.npcs,base)?S.npcs[base]:0)+count};
  resetNpcAddForm();
  renderCombatChange();
}

var npcGroupDialog=$('npcGroupDialog'), pendingNpcGroup=null;
function chooseNpcGroupInitiative(group){
  if(npcGroupDialog.open) return;
  pendingNpcGroup=group;
  $('npcGroupChoice').hidden=false;
  $('npcGroupRollFields').hidden=true;
  $('npcGroupRoll').disabled=true;
  $('npcGroupRoll').value='';
  npcGroupDialog.showModal();
}
function finishNpcGroup(roll){
  var group=pendingNpcGroup;
  if(!group || !isGM() || S.fightId!==group.fightId || !canEditSharedCombat()){
    npcGroupDialog.close();
    $('npcAddStatus').textContent=$('combatMessage').textContent||'Бой изменился. Добавьте группу ещё раз.';
    return;
  }
  pendingNpcGroup=null;
  npcGroupDialog.close();
  addNpcInstances(group.source,group.name,group.count,roll);
}
$('npcGroupSeparate').onclick=function(){finishNpcGroup();};
$('npcGroupTogether').onclick=function(){
  $('npcGroupChoice').hidden=true;
  $('npcGroupRollFields').hidden=false;
  $('npcGroupRoll').disabled=false;
  $('npcGroupRoll').focus();
};
$('npcGroupForm').onsubmit=function(event){
  event.preventDefault();
  var dice=$('npcGroupRoll');
  if(!dice.disabled && dice.validity.valid) finishNpcGroup(dice.valueAsNumber);
};
$('npcGroupCancel').onclick=function(){npcGroupDialog.close();};
npcGroupDialog.addEventListener('close',function(){if(!npcGroupDialog.open) pendingNpcGroup=null;});
$('apply').onclick = function(){
  if(!isGM()) return;
  var c = find($('who').value), t = $('cond').value.trim();
  if(!c || !t) return;
  if(!canEditSharedCombat()) return;
  var note = $('tagNote').value.trim();
  var dv = $('dur').value, dur = dv==='inf' ? 'inf' : +dv;
  var ex = c.tags.filter(function(x){return x.t===t;})[0];
  if(ex){ ex.note = note; ex.dur = dur; ex.start = S.round; } else c.tags.push({t:t,note:note,dur:dur,start:S.round});
  $('tagNote').value = ''; $('cond').value = ''; $('dur').value = 'inf';
  if(c.pc) renderCombatChange();
  else {
    saveNpcLocalField(c,'tags');
    renderCombatChange(newNpcHistoryEvent('conditionApplied',c,t));
  }
};
function escA(t){ return esc(t).replace(/"/g,'&quot;'); }
function setupAC(inp, ul, items, onEnter, onRemove, options){
  var idx = -1, inline=options?.inline, combobox=inp.getAttribute('role')==='combobox';
  function position(){ if(inline || ul.hidden) return; var r=inp.getBoundingClientRect(); ul.style.left=Math.max(8,r.left)+'px'; ul.style.top=(r.bottom+4)+'px'; ul.style.width=r.width+'px'; ul.style.maxHeight='min(60vh,520px)'; }
  function show(all){
    var q = all?'':inp.value.trim().toLowerCase();
    var src = typeof items==='function' ? items() : items;
    var list = src.filter(function(n){return n.toLowerCase().indexOf(q)!==-1;});
    idx = -1;
    ul.innerHTML = list.map(function(n,i){
      var attrs=combobox?' id="'+ul.id+'-'+i+'" role="option" aria-selected="false"':'';
      return '<li'+attrs+' data-v="'+escA(n)+'">'+esc(n)+(onRemove?'<b class="x" title="Убрать из подсказок">×</b>':'')+'</li>';
    }).join('');
    ul.hidden = !list.length;
    if(combobox){
      inp.setAttribute('aria-expanded',String(!ul.hidden));
      inp.removeAttribute('aria-activedescendant');
    }
    position();
  }
  function hide(){
    ul.hidden = true; idx = -1;
    if(combobox){
      inp.setAttribute('aria-expanded','false');
      inp.removeAttribute('aria-activedescendant');
    }
  }
  function pick(t){
    inp.value=t; hide();
    if(options?.onPick) options.onPick(t);
    else inp.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function mark(){
    Array.prototype.forEach.call(ul.children,function(li,i){
      li.classList.toggle('sel',i===idx);
      if(combobox) li.setAttribute('aria-selected',String(i===idx));
    });
    if(combobox && ul.children[idx]){
      inp.setAttribute('aria-activedescendant',ul.children[idx].id);
      ul.children[idx].scrollIntoView({block:'nearest'});
    }
  }
  if(!inline){
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,true);
  }
  function open(){show(options?.showAllOnFocus);}
  inp.addEventListener('focus',open);
  inp.addEventListener('click',open);
  inp.addEventListener('input',function(){show();});
  inp.addEventListener('blur', hide);
  ul.addEventListener('mousedown', function(e){
    e.preventDefault();
    var li = e.target.closest('li'); if(!li) return;
    if(e.target.classList.contains('x')){ if(onRemove) onRemove(li.dataset.v); show(); return; }
    pick(li.dataset.v);
  });
  inp.addEventListener('keydown', function(e){
    var open = !ul.hidden;
    if(e.key==='ArrowDown' || e.key==='ArrowUp'){
      e.preventDefault();
      if(!open) show(options?.showAllOnFocus);
      var n = ul.children.length; if(!n) return;
      idx = e.key==='ArrowDown' ? (idx+1)%n : (combobox && idx<0 ? n-1 : (idx-1+n)%n);
      mark();
    } else if(e.key==='Escape'){ hide(); }
    else if(e.key==='Enter'){
      if(open && idx>=0){ e.preventDefault(); pick(ul.children[idx].dataset.v); }
      else { hide(); onEnter?.(); }
    }
  });
}
setupAC($('cond'), $('condList'), function(){ return STATE_LIST; }, function(){ $('tagNote').focus(); });
$('cond').addEventListener('change',function(){var d=STATE_DESCRIPTIONS[$('cond').value];if(d)$('tagNote').value=d;});
setupAC($('tagNote'), $('acList'), NOTES, function(){ $('apply').click(); });
setupAC($('newName'), $('npcList'), function(){
  var db = (isGM() && typeof NPCS!=='undefined' && NPCS) ? NPCS.map(function(x){ return x.name; }).filter(Boolean).sort(function(a,b){ return a.localeCompare(b); }) : [];
  var low = db.map(function(x){ return x.toLowerCase(); });
  var learned = Object.keys(S.npcs).filter(function(x){ return low.indexOf(x.toLowerCase())===-1; }).sort(function(a,b){ return S.npcs[b]-S.npcs[a] || a.localeCompare(b); });
  return db.concat(learned);
}, function(){}, function(name){ if(isGM()){delete S.npcs[name];saveLocalCombat();} });
