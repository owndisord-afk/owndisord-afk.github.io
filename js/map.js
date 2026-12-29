
'use strict';
const $=id=>document.getElementById(id),SIZE={1:29,2:25,3:21,4:18,5:15};
let gm=false,placing=false,editing=null,selected=null,detailOpen=true,loading=true,saving=false,loadGeneration=0,seenSession='',selectedByCity=new Map(),stopWatch=null;
const maps={"city-0":{src:"./Saltash.jpg",thumb:"./Saltash-preview.webp",w:4660,h:5922},"city-1":{src:"./Daltash.jpg?v=22",thumb:"./Daltash-preview.webp?v=22",w:4008,h:4961}};
let city=campaignCities[0],items=[],cityMap=maps[city.id];
function backend(){try{return window.parent!==window?window.parent.campaignMapStoreApi:null}catch(_){return null}}
function getSession(){return backend()?.session()||'guest:'}
function guestSeed(c){return c.items.map((it,i)=>{const k=it.txt.indexOf('(');return{id:it.id,name:(k<0?it.txt:it.txt.slice(0,k)).trim(),note:k<0?'':it.txt.slice(k),n:it.n,parent:it.par?.id||null,number:i+1,visible:true,x:null,y:null,revision:0}})}
function loadStatus(text,retry=false){const e=$('mapLoadStatus');e.hidden=!text;e.replaceChildren(document.createTextNode(text));if(retry){const b=document.createElement('button');b.textContent='Повторить';b.onclick=()=>loadCity(city,selected);e.append(b)}}
function configureMap(c){cityMap=maps[c.id];$('mapFigure').hidden=!cityMap;$('noMap').hidden=!!cityMap;$('scene').classList.toggle('no-map',!cityMap);if(cityMap){const img=$('cityImage');if(img.getAttribute('src')!==cityMap.src)img.src=cityMap.src;img.width=cityMap.w;img.height=cityMap.h;img.alt='Карта '+c.name;$('fullMapLink').href=cityMap.src}else $('cityImage').removeAttribute('src')}
async function loadCity(c,target){
 const generation=++loadGeneration,session=getSession();if(stopWatch){stopWatch();stopWatch=null}document.body.classList.remove('saving');stopPlacement();drag=null;suppressClick=false;vp.classList.remove('dragging');if($('editor').open)$('editor').close();
 if(seenSession!==session){selectedByCity.clear();$('name').value='';$('note').value='';seenSession=session}else if(selected)selectedByCity.set(city.id,selected);
 city=c;items=[];selected=target||selectedByCity.get(c.id)||null;detailOpen=true;loading=true;saving=false;gm=false;
 $('cityTitle').textContent=c.name;configureMap(c);$('cityNav').querySelectorAll('.city-tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.city===c.id)));render();
 loadStatus('Загрузка мест…');
 if(cityMap){const mode=window.innerWidth>=900?'width':'size';applyZoom(1,null,mode);const expectedCity=c.id;$('cityImage').decode().then(()=>{if(city.id===expectedCity&&fitMode===mode)applyZoom(1,null,mode)}).catch(()=>{})}
 try{
  const api=backend();if(api?.role()==='loading')return;
  const rows=api?await api.read(c.id):guestSeed(c);
  if(generation!==loadGeneration||session!==getSession())return;
  items=rows;gm=api?.role()==='gm';loading=false;loadStatus('');render();
  if(target&&items.some(i=>i.id===target)){select(target);focusMarker(target)}
  if(api?.watch)stopWatch=api.watch(c.id,rows=>{if(generation!==loadGeneration||session!==getSession())return;items=rows;gm=api.role()==='gm';loading=false;loadStatus('');render()},err=>{if(generation!==loadGeneration||session!==getSession())return;items=[];gm=false;loading=false;if($('editor').open)$('editor').close();stopPlacement();render();loadStatus('Нет актуальных данных карты: '+String(err.message||err),true)});
 }catch(err){if(generation!==loadGeneration||session!==getSession())return;loading=false;gm=false;items=[];render();loadStatus('Не удалось загрузить места: '+String(err.message||err),true)}
}
function openCity(id,target){const c=campaignCities.find(c=>c.id===id);if(!c)return;const api=backend();if(api&&window.parent.campaignMapNavigate){window.parent.campaignMapNavigate(target||id);return}location.hash=target||id}
async function writePlace(old,patch,after){
 if(!gm||saving||!backend())return;
 const generation=loadGeneration,session=getSession(),cityId=city.id;const id=old?.id||null;const data={...(old||{name:'',note:'',n:2,visible:true,x:null,y:null}),...patch};
 saving=true;document.body.classList.add('saving');render();message('Сохранение…');
 try{
  const record=await backend().save(cityId,id,data,old?.revision);
  if(generation!==loadGeneration||session!==getSession())return;
  const at=items.findIndex(i=>i.id===record.id);if(at>=0)items[at]=record;else items.push(record);items.sort((a,b)=>a.number-b.number);selected=record.id;detailOpen=true;saving=false;document.body.classList.remove('saving');render();message('Сохранено');if(after)after(record);
 }catch(e){if(generation!==loadGeneration||session!==getSession())return;saving=false;document.body.classList.remove('saving');render();message('Не удалось сохранить: '+String(e.message||e))}
}
function focusMarker(id){const pin=$('markers').querySelector('[data-id="'+id+'"]');pin?.scrollIntoView({block:'center',inline:'center',behavior:'smooth'})}
const allowed=()=>items.filter(i=>gm||i.visible),current=()=>allowed().find(i=>i.id===selected);
const message=s=>{$('status').textContent=s};
function select(id){if(saving||!allowed().some(i=>i.id===id))return;selected=id;detailOpen=true;stopPlacement();render();}
function stopPlacement(){placing=false;$('map').classList.remove('placing');$('place').textContent=current()?.x===null?'Разместить метку':'Переместить метку';message('');}
function startPlacement(){if(!gm||saving||!current()||!cityMap)return;placing=true;$('map').classList.add('placing');$('place').textContent='Отменить установку';message('Выберите точку на карте для места «'+current().name+'».');$('viewport').scrollIntoView({block:'nearest'});}
function circleLayout(list){const cv=$('canvas');cv.replaceChildren();const byId=new Map(list.map(i=>[i.id,i]));function make(it){const el=document.createElement('button');el.className='p'+(it.id===selected?' active':'')+(!it.visible?' hidden-place':'')+(byId.has(it.parent)?' is-child':'');el.dataset.id=it.id;el.style.fontSize=({1:23,2:20,3:17,4:16,5:15})[it.n]+'px';el.setAttribute('aria-pressed',String(it.id===selected));if(it.x!==null){const n=document.createElement('span');n.className='num';n.textContent=it.number;el.append(n)}el.append(document.createTextNode(it.name));if(it.note){const d=document.createElement('small');d.textContent=it.note;el.append(d)}el.onclick=()=>{select(it.id);if(it.x!==null)$('markers').querySelector('[data-id="'+it.id+'"]')?.scrollIntoView({block:'center',inline:'center',behavior:'smooth'})};return el}
function cluster(it,g){g.append(make(it));for(const kid of list.filter(i=>i.parent===it.id))cluster(kid,g)}
for(const it of list.filter(i=>!byId.has(i.parent))){const g=document.createElement('div');g.className='cluster';cluster(it,g);cv.append(g)}
$('count').textContent=list.length+' мест · '+list.filter(i=>i.x!==null).length+' на карте'}
function render(){let a=current();if(!a){selected=allowed()[0]?.id||null;a=current()}document.querySelectorAll('.gm').forEach(e=>e.hidden=!gm||loading);$('pick').replaceChildren();for(const i of allowed()){const o=document.createElement('option');o.value=i.id;o.textContent=i.name;$('pick').append(o)}$('pick').value=selected||'';$('markers').replaceChildren();for(const i of allowed().filter(i=>i.x!==null)){const b=document.createElement('button');b.className='marker'+(i.id===selected?' active':'')+(!i.visible?' hidden-place':'');b.style.left=(i.x*100)+'%';b.style.top=(i.y*100)+'%';b.dataset.id=i.id;b.textContent=i.number;b.title=i.name;b.setAttribute('aria-label',i.number+' · '+i.name);b.setAttribute('aria-pressed',String(i.id===selected));b.onclick=e=>{e.stopPropagation();select(i.id)};$('markers').append(b)}
$('detail').hidden=!a||!detailOpen;if(a){$('detailName').textContent=a.name;$('detailMeta').textContent=(a.x===null?'Без метки':'№ '+a.number+' · метка')+' · значимость '+a.n+(!a.visible?' · только ГМ':'');$('detailNote').textContent=a.note||'Описание пока не добавлено.';$('removeMarker').hidden=!cityMap;$('removeMarker').disabled=a.x===null;}$('place').hidden=!cityMap;$('place').disabled=!a;$('place').textContent=a?.x===null?'Разместить метку':'Переместить метку';circleLayout(allowed())}
function setPosition(x,y){if(!gm||saving||!placing||!current())return;const item=current();stopPlacement();writePlace(item,{x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y))});}
$('map').onclick=e=>{if(!placing||!gm)return;const r=$('cityImage').getBoundingClientRect();setPosition((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)};
$('pick').onchange=()=>{select($('pick').value);focusMarker(selected)};$('place').onclick=()=>placing?stopPlacement():startPlacement();
$('showCircle').onclick=()=>{const p=$('canvas').querySelector('[data-id="'+selected+'"]');p?.scrollIntoView({block:'center',inline:'center',behavior:'smooth'});p?.focus({preventScroll:true})};
function edit(i){if(!gm||saving)return;stopPlacement();editing=i?.id||null;$('editorTitle').textContent=i?'Редактировать место':'Новое место';$('name').value=i?.name||'';$('note').value=i?.note||'';$('importance').value=i?.n||2;$('visible').checked=i?.visible??true;$('editor').showModal()}
$('new').onclick=()=>edit(null);$('edit').onclick=()=>edit(current());$('cancel').onclick=()=>$('editor').close();$('form').onsubmit=e=>{e.preventDefault();if(!gm||saving)return;const name=$('name').value.trim();if(!name)return;const old=items.find(i=>i.id===editing)||null;const patch={name,note:$('note').value.trim(),n:Number($('importance').value),visible:$('visible').checked};$('editor').close();writePlace(old,patch,()=>{if(!old&&cityMap)startPlacement()})};
$('removeMarker').onclick=()=>{if(!gm||saving||!current())return;const item=current();stopPlacement();writePlace(item,{x:null,y:null})};
const vp=$('viewport'),stage=$('stage'),map=$('map');let zoom=1,fitMode='size',drag=null,suppressClick=false;
function applyZoom(z=zoom,anchor,mode='manual'){if(!cityMap)return;fitMode=mode;const r=vp.getBoundingClientRect(),m=map.getBoundingClientRect(),px=anchor?.x??r.left+vp.clientWidth/2,py=anchor?.y??r.top+vp.clientHeight/2;const fx=Math.max(0,Math.min(1,(px-m.left)/Math.max(1,m.width))),fy=Math.max(0,Math.min(1,(py-m.top)/Math.max(1,m.height)));const pad=window.innerWidth<=540?10:16;const fit=Math.max(100,Math.min(vp.clientWidth-pad,(vp.clientHeight-pad)*cityMap.w/cityMap.h));const widthZoom=Math.max(1,(vp.clientWidth-pad)/fit);zoom=mode==='width'?widthZoom:mode==='size'?1:Math.max(1,Math.min(Math.max(4,widthZoom),z));const w=Math.round(fit*zoom),h=w*cityMap.h/cityMap.w;map.style.width=w+'px';stage.style.width=Math.max(vp.clientWidth,w+pad)+'px';stage.style.height=Math.max(vp.clientHeight,h+pad)+'px';$('zoomLabel').textContent=Math.round(zoom*100)+'%';$('fit').setAttribute('aria-pressed',String(mode==='size'));$('fitWidth').setAttribute('aria-pressed',String(mode==='width'));const n=map.getBoundingClientRect();if(mode==='size'||zoom===1){vp.scrollLeft=0;vp.scrollTop=0}else{vp.scrollLeft+=n.left+fx*n.width-px;vp.scrollTop+=n.top+fy*n.height-py}}
$('plus').onclick=()=>applyZoom(zoom*1.35);$('minus').onclick=()=>applyZoom(zoom/1.35);$('fit').onclick=()=>applyZoom(1,null,'size');$('fitWidth').onclick=()=>applyZoom(1,null,'width');
vp.addEventListener('wheel',e=>{if(!cityMap||e.deltaY===0)return;e.preventDefault();applyZoom(zoom*(e.deltaY<0?1.15:1/1.15),{x:e.clientX,y:e.clientY})},{passive:false});
vp.addEventListener('pointerdown',e=>{if(e.button!==0||e.pointerType==='touch')return;suppressClick=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:vp.scrollLeft,top:vp.scrollTop,active:false};});
vp.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5){drag.active=true;vp.classList.add('dragging');vp.setPointerCapture(e.pointerId)}if(drag.active){e.preventDefault();vp.scrollLeft=drag.left-(e.clientX-drag.x);vp.scrollTop=drag.top-(e.clientY-drag.y)}});
function endDrag(e){if(!drag||drag.id!==e.pointerId)return;if(drag.active)suppressClick=true;drag=null;vp.classList.remove('dragging')}
for(const evt of ['pointerup','pointercancel','lostpointercapture'])vp.addEventListener(evt,endDrag);
vp.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){suppressClick=false;e.preventDefault();e.stopImmediatePropagation()}},true);
$('closeDetail').onclick=()=>{detailOpen=false;$('detail').hidden=true};
window.addEventListener('resize',()=>applyZoom(zoom,null,fitMode));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&placing)stopPlacement();else if(e.key==='Escape'&&!$('editor').open){detailOpen=false;$('detail').hidden=true}});for(const c of campaignCities){const b=document.createElement('button');b.className='city-tab';b.dataset.city=c.id;b.setAttribute('role','tab');b.setAttribute('aria-selected','false');if(maps[c.id]){const img=document.createElement('img');img.className='city-thumb';img.src=maps[c.id].thumb;img.alt='';b.append(img)}else{const dot=document.createElement('span');dot.className='placeholder';dot.textContent='◎';b.append(dot)}const label=document.createElement('span');const name=document.createElement('b');name.textContent=c.name;const sub=document.createElement('small');sub.textContent=c.items.length+' '+(c.items.length%100>=11&&c.items.length%100<=14?'мест':c.items.length%10===1?'место':c.items.length%10>=2&&c.items.length%10<=4?'места':'мест')+' · '+(maps[c.id]?'карта':'схема');label.append(name,sub);b.append(label);b.onclick=()=>openCity(c.id);$('cityNav').append(b)}
function showMapDestination(id){const h=id||location.hash.slice(1);const c=campaignCities.find(c=>c.id===h||h.startsWith(c.id+'-'))||city;const target=h&&h!==c.id?h:null;if(c.id!==city.id||seenSession!==getSession()||loading||!items.length){loadCity(c,target)}else if(target){select(target);focusMarker(target)}}
window.showMapDestination=showMapDestination;
window.syncMapSession=()=>{if(seenSession!==getSession()||loading)showMapDestination()};
window.addEventListener('hashchange',()=>showMapDestination());window.addEventListener('pagehide',()=>{if(stopWatch)stopWatch()});
const initial=campaignCities.find(c=>location.hash.slice(1)===c.id||location.hash.slice(1).startsWith(c.id+'-'))||campaignCities[0];loadCity(initial,location.hash.slice(1)===initial.id?null:location.hash.slice(1)||null);
