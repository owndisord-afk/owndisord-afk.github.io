// Calendar system
var CAL_IMP_MONTHS=['Люциор','Иллириум','Флорентис','Реметон','Каэлус','Векарус','Аверон','Неверан','Сирамир','Тенарий','Монтенар','Энделар'];
var CAL_IMP_DESC=['Заря, начало года, свет нового пути','Весна, влага и пробуждение земли','Цветение, любовь, тепло','Труд и мастерство, кузницы и школы','Зенит солнца, жара, страсти','Битвы, гром и штормы — сила и доблесть','Жатва, золото, щедрость','Осенние туманы, тени, начало увядания','Мудрость, советы, подготовка к завершению','Сумерки, маски, искусство обмана и теней','Утрата, память, смерть','Завершение круга, тишина, ожидание нового года'];
var CAL_IMP_DAYNAMES=['Светоход','День Сеятеля','Ткань Тени','Ночная Лития','Зов Грома','Песнь Бури','Слово Истины','День Текстов','День Памяти','День Клятв'];
var CAL_HOLIDAYS={0:'День Великого Света',1:'Посвящение Тени',4:'День Бурного Клинка',7:'День Великого Созерцания',10:'День Великого Согласия'};
var CAL_KET_MONTHS=['Луна Бегущей Воды','Луна Первой Травы','Луна Пробудившихся Зверей','Луна Великой Охоты','Луна Горячего Камня','Луна Горькой Ягоды','Луна Увядающих Ветвей','Луна Долгих Туманов','Луна Серого Ветра','Луна Тихих Следов','Луна Притаившегося Волка','Луна Последнего Воя'];
var CAL_KET_SPECIAL='Луна Зова Предков', CAL_SACRED='Священная Луна';
var CAL_STATE={loaded:false,unsub:null,year:1,impMonth:6,ketMonth:5,selectedAbs:null,currentAbs:null,notes:{},leapOverrides:{},message:''};
var calNoteDrafts=new Map(), calNoteWrites=new Map(), calNoteMessages=new Map();
function calGM(){return isGM();}
function calLeap(y,overrides){
  var years=overrides||CAL_STATE.leapOverrides;
  return years[String(y)]!=null?!!years[String(y)]:y%4===0;
}
function calYearStart(y,overrides){
  var years=y-1, days=365*years+Math.floor(years/4);
  var leapYears=overrides||CAL_STATE.leapOverrides;
  Object.keys(leapYears).forEach(function(key){
    var year=Number(key);
    if(Number.isInteger(year) && year>=1 && year<y) days+=Number(calLeap(year,leapYears))-Number(year%4===0);
  });
  return days;
}
function calImperialYear(y,overrides){var arr=[],abs=calYearStart(y,overrides),ord=0;for(var m=0;m<12;m++){for(var d=1;d<=30;d++){ord++;arr.push({abs:abs++,year:y,month:m,day:d,ordinal:ord,type:'day',label:CAL_IMP_MONTHS[m]+' '+d});}if(CAL_HOLIDAYS[m]!=null){ord++;arr.push({abs:abs++,year:y,month:m,day:0,ordinal:ord,type:'holiday',holiday:CAL_HOLIDAYS[m],label:CAL_HOLIDAYS[m]});}}if(calLeap(y,overrides)){ord++;arr.push({abs:abs++,year:y,month:12,day:0,ordinal:ord,type:'holiday',holiday:'День Молчания',label:'День Молчания'});}return arr;}
function calImperialDate(abs,overrides){var y=1;while(abs>=calYearStart(y+1,overrides))y++;var arr=calImperialYear(y,overrides);return arr.find(function(d){return d.abs===abs;})||null;}
function calKetDates(y){var a=[];for(var m=0;m<6;m++)for(var d=1;d<=28;d++)a.push({year:y,kind:'moon',month:m,day:d,label:CAL_KET_MONTHS[m]});for(var d=1;d<=28;d++)a.push({year:y,kind:'sacredMonth',month:12,day:d,label:CAL_KET_SPECIAL});a.push({year:y,kind:'sacredMoon',month:13,day:1,label:CAL_SACRED});for(var m=6;m<12;m++)for(var d=1;d<=28;d++)a.push({year:y,kind:'moon',month:m,day:d,label:CAL_KET_MONTHS[m]});if(calLeap(y)){var ix=6*28+28+1+3*28+22;a[ix]={year:y,kind:'silence',month:9,day:23,label:'День Молчания'};}return a;}
function calKetDate(abs){var y=1;while(abs>=calKetYearStart(y+1))y++;var start=calKetYearStart(y),ix=abs-start,dates=calKetDates(y);if(ix>=365)return {year:y,kind:'imperialExtra',label:'Имперский праздничный день без кетской даты'};return dates[ix]||null;}
function calKetYearStart(y){return calYearStart(y)+62;}
function calDateKey(abs){return String(abs);}
function calFormatImperial(d){if(!d)return '—';if(d.type==='holiday')return d.holiday+' (Год '+d.year+')';return d.day+' день '+CAL_IMP_MONTHS[d.month]+' (Год '+d.year+')';}
function calKetYearLabel(y){return 'Год Угасающей Искры';}
function calFormatKet(k){if(!k)return '—';if(k.kind==='imperialExtra')return 'Имперский праздничный день, кетской даты нет';if(k.kind==='sacredMoon')return 'Священная Луна (1 священный день, '+calKetYearLabel(k.year)+')';if(k.kind==='sacredMonth')return k.day+' день '+CAL_KET_SPECIAL+' ('+calKetYearLabel(k.year)+')';if(k.kind==='silence')return '23 день '+CAL_KET_MONTHS[9]+' — День Молчания ('+calKetYearLabel(k.year)+')';return k.day+' день '+CAL_KET_MONTHS[k.month]+' ('+calKetYearLabel(k.year)+')';}
function calSelected(abs){
  var imp=calImperialDate(abs), ket=calKetDate(abs);
  CAL_STATE.selectedAbs=abs;
  if(imp){CAL_STATE.year=imp.year;CAL_STATE.impMonth=Math.min(imp.month,11);}
  if(ket){
    if(ket.kind==='moon' || ket.kind==='silence') CAL_STATE.ketMonth=ket.month<6?ket.month:ket.month+2;
    else if(ket.kind==='sacredMonth') CAL_STATE.ketMonth=6;
    else if(ket.kind==='sacredMoon') CAL_STATE.ketMonth=7;
  }
  calRender();
}
function calMonthOptions(sel,ket){var names=ket?CAL_KET_MONTHS.slice(0,6).concat([CAL_KET_SPECIAL,CAL_SACRED],CAL_KET_MONTHS.slice(6)):CAL_IMP_MONTHS;return names.map(function(n,i){return '<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(n)+'</option>';}).join('');}
function calRenderImperial(){var sel=$('calImperialMonth'),grid=$('calImperialGrid'),hol=$('calImperialHolidays');if(!sel||!grid)return;sel.innerHTML=calMonthOptions(CAL_STATE.impMonth,false);var y=CAL_STATE.year,m=CAL_STATE.impMonth,arr=calImperialYear(y).filter(function(d){return d.month===m&&d.type==='day';});$('calImperialSub').textContent=CAL_IMP_DESC[m]+' · 3 декады по 10 дней';grid.innerHTML=CAL_IMP_DAYNAMES.map(function(n){return '<div class="calendar-colhead">'+esc(n)+'</div>';}).join('')+arr.map(function(d){var classes='calendar-day'+(d.abs===CAL_STATE.selectedAbs?' selected':'')+(d.abs===CAL_STATE.currentAbs?' current':'')+(CAL_STATE.notes[calDateKey(d.abs)]?' has-note':'');var dayName=CAL_IMP_DAYNAMES[(d.day-1)%10];return '<button class="'+classes+'" data-cal-abs="'+d.abs+'" aria-label="'+d.day+' · '+escA(dayName)+'"><span class="day-num">'+d.day+'</span><span class="day-name imperial-day-name">'+esc(dayName)+'</span></button>';}).join('');hol.innerHTML=calImperialYear(y).filter(function(d){return d.type==='holiday'&&(d.month===m||(d.holiday==='День Молчания'&&m===11));}).map(function(d){return '<button class="calendar-special'+(d.abs===CAL_STATE.currentAbs?' current':'')+'" data-cal-abs="'+d.abs+'">'+esc(d.holiday)+'</button>';}).join('');}
function calRenderKet(){var sel=$('calKetMonth'),grid=$('calKetGrid'),special=$('calKetSpecial');if(!sel||!grid)return;sel.innerHTML=calMonthOptions(CAL_STATE.ketMonth,true);var y=CAL_STATE.year,dates=calKetDates(y),m=CAL_STATE.ketMonth,monthIdx=m<6?m:(m>=8?m-2:-1);var selected=dates.filter(function(d){return (monthIdx>=0&&(d.kind==='moon'||d.kind==='silence')&&d.month===monthIdx)||(m===6&&d.kind==='sacredMonth')||(m===7&&d.kind==='sacredMoon');});$('calKetSub').textContent=monthIdx>=0?'28 дней · без недель и названий дней':m===6?'Священный месяц · 28 дней':'Священная Луна · 1 день';grid.innerHTML=(m===7?['1']:['1','2','3','4','5','6','7']).map(function(n){return '<div class="calendar-colhead">'+n+'</div>';}).join('')+selected.map(function(d,i){var abs=calKetYearStart(y)+dates.indexOf(d),classes='calendar-day'+(abs===CAL_STATE.selectedAbs?' selected':'')+(abs===CAL_STATE.currentAbs?' current':'')+(CAL_STATE.notes[calDateKey(abs)]?' has-note':'');return '<button class="'+classes+'" data-cal-abs="'+abs+'"><span class="day-num">'+d.day+'</span><span class="day-name">'+(d.kind==='silence'?'День Молчания':'')+'</span></button>';}).join('');special.innerHTML='';}
function calRenderInfo(){
  var abs=CAL_STATE.selectedAbs, el=$('calSelectedInfo');
  if(abs==null){el.innerHTML='<p class="note">Выберите день в любом календаре.</p>';return;}
  var imp=calImperialDate(abs), ket=calKetDate(abs), cur=abs===CAL_STATE.currentAbs;
  el.innerHTML='<h3>Выбранная дата'+(cur?' · <span class="date-highlight">Текущий день</span>':'')+'</h3><div class="cross-date"><b>Имперский:</b> '+esc(calFormatImperial(imp))+'</div><div class="cross-date"><b>Кетский:</b> '+esc(calFormatKet(ket))+'</div><div class="cross-date"><b>День декады:</b> '+(imp&&imp.type==='day'?esc(CAL_IMP_DAYNAMES[(imp.day-1)%10]):'Праздничный день')+'</div>'+(imp&&imp.type==='holiday'?'<div class="cross-date date-highlight">'+esc(imp.holiday)+'</div>':'');
  calRenderNote();
}
function calRenderNote(){
  if(CAL_STATE.selectedAbs==null) return;
  var key=calDateKey(CAL_STATE.selectedAbs), editor=$('calNote');
  var note=calNoteDrafts.has(key)?calNoteDrafts.get(key):(CAL_STATE.notes[key]||'');
  if(editor.value!==note) editor.value=note;
  editor.disabled=!calGM();
  $('calNoteSave').disabled=!calGM()||calNoteWrites.has(key);
  $('calNoteStatus').textContent=calNoteMessages.get(key)||CAL_STATE.message||
    (calNoteDrafts.has(key)?'Есть несохранённые изменения':(calGM()?'Заметки редактирует ГМ':'Заметки доступны только для чтения'));
}
function calRender(){if(!CAL_STATE.loaded)return;$('calYearLabel').textContent='Имперский год '+CAL_STATE.year+(calLeap(CAL_STATE.year)?' · високосный':'');$('calKetYearLabel').textContent='Кетский год: '+calKetYearLabel(CAL_STATE.year);calRenderImperial();calRenderKet();calRenderInfo();$('calCurrentBanner').textContent=CAL_STATE.currentAbs==null?'Текущий день не установлен':('Текущий день: '+calFormatImperial(calImperialDate(CAL_STATE.currentAbs))+' · '+calFormatKet(calKetDate(CAL_STATE.currentAbs)));}
function calSaveState(patch){
  if(!calGM()||!fdb) return Promise.reject(new Error('Нет прав или подключения к базе.'));
  return fdb.collection('calendar').doc('state').set(patch,{merge:true});
}
function calSaveSetting(patch){
  var session=contentSession;
  CAL_STATE.message='';
  calSaveState(patch).catch(function(e){
    if(session!==contentSession) return;
    CAL_STATE.message='Ошибка сохранения: '+e.message;
    calRenderNote();
  });
}
function calSaveNote(){
  if(!calGM()||CAL_STATE.selectedAbs==null) return;
  var key=calDateKey(CAL_STATE.selectedAbs);
  if(calNoteWrites.has(key)) return;
  var text=$('calNote').value, write={};
  calNoteDrafts.set(key,text);
  calNoteWrites.set(key,write);
  calNoteMessages.set(key,'Сохранение…');
  calRenderNote();
  calSaveState({notes:{[key]:text}}).then(function(){
    if(calNoteWrites.get(key)!==write) return;
    calNoteWrites.delete(key);
    CAL_STATE.notes[key]=text;
    if(calNoteDrafts.get(key)===text){
      calNoteDrafts.delete(key);
      calNoteMessages.set(key,'Заметка сохранена');
    }else{
      calNoteMessages.delete(key);
    }
    calRender();
  }).catch(function(e){
    if(calNoteWrites.get(key)!==write) return;
    calNoteWrites.delete(key);
    calNoteMessages.set(key,'Ошибка сохранения: '+e.message);
    calRenderNote();
  });
}
function calInit(destination){
  if(CAL_STATE.loaded){
    if(destination!=null) calSelected(destination);
    else calRender();
    if(destination!=null) $('calNote').scrollIntoView({block:'center'});
    return;
  }
  CAL_STATE.loaded=true;
  CAL_STATE.year=987; CAL_STATE.impMonth=6; CAL_STATE.ketMonth=5;
  var defaultAbs=calImperialYear(987).find(function(d){return d.month===6&&d.day===21;}).abs;
  CAL_STATE.selectedAbs=defaultAbs; CAL_STATE.currentAbs=defaultAbs;
  calBind();
  if(destination!=null){
    calSelected(destination);
    $('calNote').scrollIntoView({block:'center'});
  }else calRender();
  if(!fdb){$('calCurrentBanner').textContent='Нет подключения к Firebase';return;}
  var session=contentSession, initial=true;
  CAL_STATE.unsub=fdb.collection('calendar').doc('state').onSnapshot(function(doc){
    if(session!==contentSession) return;
    var d=doc.exists?(doc.data()||{}):{};
    CAL_STATE.notes=d.notes||{};
    CAL_STATE.leapOverrides=d.leapOverrides||{};
    calRefreshYearSetting();
    var hasSavedDay=Number.isSafeInteger(d.currentAbs) && d.currentAbs>=0;
    if(hasSavedDay) CAL_STATE.currentAbs=d.currentAbs;
    var followCurrent=initial && destination==null && CAL_STATE.currentAbs!==defaultAbs && CAL_STATE.selectedAbs===defaultAbs &&
      CAL_STATE.year===987 && CAL_STATE.impMonth===6 && CAL_STATE.ketMonth===5 && !calNoteDrafts.has(calDateKey(defaultAbs));
    if(hasSavedDay || !doc.metadata || !doc.metadata.fromCache) initial=false;
    if(followCurrent) calSelected(CAL_STATE.currentAbs);
    else if(destination!=null && CAL_STATE.selectedAbs===destination) calSelected(destination);
    else calRender();
  },function(e){
    if(session!==contentSession) return;
    CAL_STATE.message='Ошибка загрузки календаря: '+e.message;
    calRenderNote();
    if($('calYearSettingsStatus')) $('calYearSettingsStatus').textContent=CAL_STATE.message;
  });
}
function calBind(){
  $('calPrevYear').onclick=function(){CAL_STATE.year=Math.max(1,CAL_STATE.year-1);calRender();};
  $('calNextYear').onclick=function(){CAL_STATE.year++;calRender();};
  $('calImperialMonth').onchange=function(){CAL_STATE.impMonth=+this.value;calRenderImperial();};
  $('calKetMonth').onchange=function(){CAL_STATE.ketMonth=+this.value;calRenderKet();};
  $('calImperialGrid').onclick=$('calImperialHolidays').onclick=$('calKetGrid').onclick=function(e){
    var b=e.target.closest('[data-cal-abs]'); if(b) calSelected(+b.dataset.calAbs);
  };
  $('calSetCurrent').onclick=function(){
    if(!calGM()||CAL_STATE.selectedAbs==null) return;
    var abs=CAL_STATE.selectedAbs;
    calSaveSetting({currentAbs:abs,currentYear:calImperialDate(abs).year});
  };
  $('calNote').oninput=function(){
    if(!calGM()||CAL_STATE.selectedAbs==null) return;
    var key=calDateKey(CAL_STATE.selectedAbs);
    calNoteDrafts.set(key,this.value);
    if(!calNoteWrites.has(key)) calNoteMessages.delete(key);
    calRenderNote();
  };
  $('calNoteSave').onclick=calSaveNote;
}

function calRefreshYearSetting(){
  var year=$('calSettingsYear'), leap=$('calSettingsLeap'), save=$('calSaveLeapYear');
  if(!year || !leap || !save || year.disabled) return;
  var valid=year.validity.valid && year.value!=='';
  leap.disabled=save.disabled=!valid;
  if(valid && !leap.dataset.edited) leap.checked=calLeap(Number(year.value));
}
function renderCalendarSettings(root){
  calInit();
  root.innerHTML='<div class="bar"><a class="btn" href="#settings">← Настройки</a><h1>Календарь</h1></div>'+
    '<form class="blk calendar-leap-settings" id="calLeapSettings"><label for="calSettingsYear">Имперский год</label>'+
    '<input id="calSettingsYear" type="number" min="1" max="9999" step="1" required>'+
    '<label><input id="calSettingsLeap" type="checkbox"> Високосный год</label>'+
    '<p class="note">Изменение високосности может изменить соответствие имперских и кетских дат, а также отображаемые даты более поздних заметок.</p>'+
    '<button id="calSaveLeapYear" class="primary" type="submit">Сохранить</button><span id="calYearSettingsStatus" class="note" role="status"></span></form>';
  var year=$('calSettingsYear'), leap=$('calSettingsLeap'), status=$('calYearSettingsStatus');
  year.value=CAL_STATE.year;
  year.oninput=function(){delete leap.dataset.edited;status.textContent='';calRefreshYearSetting();};
  leap.onchange=function(){leap.dataset.edited='1';status.textContent='';};
  calRefreshYearSetting();
  $('calLeapSettings').onsubmit=function(event){
    event.preventDefault();
    if(!calGM() || !year.validity.valid || $('calSaveLeapYear').disabled) return;
    var number=Number(year.value), value=leap.checked, save=$('calSaveLeapYear');
    year.disabled=leap.disabled=save.disabled=true;
    status.textContent='Сохранение…';
    calSaveState({leapOverrides:{[String(number)]:value}}).then(function(){
      delete leap.dataset.edited;
      status.textContent='Год '+number+(value?' отмечен как високосный.':' отмечен как обычный.');
    }).catch(function(error){
      status.textContent='Не удалось сохранить: '+error.message;
    }).finally(function(){year.disabled=leap.disabled=save.disabled=false;});
  };
}
