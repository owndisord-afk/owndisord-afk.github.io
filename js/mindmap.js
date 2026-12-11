// MindMap / Obsidian Canvas-compatible editor
var mindState={list:[],current:null,nodes:[],edges:[],pan:{x:100,y:100},zoom:1,loaded:false,bound:false,connectMode:false,connectFrom:null,unsub:null,drag:null,selected:null,selectedEdge:null,search:'',modalNode:null,editMode:false,edgeArrow:'none',resize:null};
var mindDrafts = new Map();
function mindId(){return Math.random().toString(16).slice(2,10)+Math.random().toString(16).slice(2,10);}
function mindGM(){return isGM();}
function mindStatus(t){
  var el=$('mindStatus'), draft=mindDrafts.get(mindState.current);
  if(el) el.textContent=draft ? draft.status : (t||'');
}
var mindDestination=null;
function mindFollowDestination(){
  if(!mindDestination || !$('v-mindmap').classList.contains('on')) return false;
  var destination=mindDestination;
  mindDestination=null;
  if(!mindState.list.some(function(canvas){return canvas.id===destination.id;})) return false;
  if(mindState.current!==destination.id) mindOpen(destination.id);
  var node=mindState.nodes.find(function(item){return String(item.id)===destination.node;});
  if(!node) return true;
  var stage=$('mindStage');
  mindState.search=''; $('mindSearch').value='';
  mindState.selected=node.id; mindState.selectedEdge=null;
  mindState.pan={
    x:stage.clientWidth/2-((node.x||0)+(node.width||250)/2)*mindState.zoom,
    y:stage.clientHeight/2-((node.y||0)+(node.height||80)/2)*mindState.zoom
  };
  mindRender();
  return true;
}
function mindInit(id,node){
  mindDestination=id ? {id:id,node:node} : null;
  if(mindState.loaded){
    if(mindState.list.length) mindFollowDestination();
    if(mindState.current) mindRender();
    mindModeUI();
    return;
  }
  if(!mindState.bound){mindBind();mindState.bound=true;}
  mindModeUI();
  if(!fdb){mindStatus('Нет подключения к Firebase');return;}
  mindState.loaded=true;
  mindStatus('Загрузка холстов…');
  if(mindState.unsub) mindState.unsub();
  var session=contentSession;
  mindState.unsub=fdb.collection('mindmaps').onSnapshot(function(sn){
    if(session!==contentSession) return;
    mindState.list=docs(sn).sort(function(a,b){
      var ta=a.updatedAt&&a.updatedAt.toMillis?a.updatedAt.toMillis():0;
      var tb=b.updatedAt&&b.updatedAt.toMillis?b.updatedAt.toMillis():0;
      return tb-ta;
    });
    mindListRender();
    if(mindFollowDestination()) return;
    var current=mindState.list.find(function(x){return x.id===mindState.current;});
    if(!current && mindState.list.length){mindOpen(mindState.list[0].id);return;}
    if(!current){
      mindState.current=null; mindState.nodes=[]; mindState.edges=[];
      mindRender(); mindStatus('Холстов пока нет. Создайте новый или импортируйте .canvas');
    }else if(!mindDrafts.has(current.id) && !mindState.drag && !document.querySelector('#mindRoot .mind-modal')){
      mindLoadGraph(current);
      mindRender();
    }
  },function(e){
    if(session!==contentSession) return;
    mindStatus('Ошибка загрузки холстов: '+e.message);
    mindState.loaded=false;
  });
}
function mindListRender(){var sel=$('mindCanvasSelect');if(!sel)return;var old=mindState.current;sel.innerHTML=mindState.list.map(function(x){return '<option value="'+escA(x.id)+'">'+esc(x.title||'Без названия')+'</option>';}).join('');if(old&&mindState.list.some(function(x){return x.id===old;}))sel.value=old;}
function mindLoadGraph(graph){
  mindState.nodes=JSON.parse(JSON.stringify(graph.nodes||[]));
  mindState.edges=JSON.parse(JSON.stringify(graph.edges||[]));
}
function mindOpen(id){
  var canvas=mindState.list.find(function(x){return x.id===id;});
  if(!canvas) return;
  mindState.current=id;
  var draft=mindDrafts.get(id);
  mindLoadGraph(draft ? draft.graph : canvas);
  mindState.selected=null; mindState.selectedEdge=null; mindState.connectFrom=null; mindState.drag=null;
  mindState.pan={x:100,y:100}; mindState.zoom=1;
  mindListRender(); $('mindCanvasSelect').value=id; mindRender(); mindStatus('Сохранено');
}
function mindSave(){
  var id=mindState.current;
  if(!mindGM() || !fdb || !id) return;
  mindQueueGraph(id,mindState.nodes,mindState.edges);
}
function mindQueueGraph(id,nodes,edges){
  var previous=mindDrafts.get(id);
  if(previous) clearTimeout(previous.timer);
  var graph=JSON.parse(JSON.stringify({nodes:nodes,edges:edges}));
  var draft={graph:graph,status:'Сохранение…'};
  mindDrafts.set(id,draft);
  if(mindState.current===id) mindStatus();
  draft.timer=setTimeout(function(){
    var data=Object.assign({updatedAt:firebase.firestore.FieldValue.serverTimestamp()},graph);
    fdb.collection('mindmaps').doc(id).update(data).then(function(){
      if(mindDrafts.get(id)!==draft) return;
      var canvas=mindState.list.find(function(x){return x.id===id;});
      if(canvas) Object.assign(canvas,graph);
      mindDrafts.delete(id);
      if(mindState.current===id) mindStatus('Сохранено');
    }).catch(function(e){
      if(mindDrafts.get(id)!==draft) return;
      draft.status='Ошибка сохранения: '+e.message;
      if(mindState.current===id) mindStatus();
    });
  },700);
}
function mindRender(){var world=$('mindWorld');if(!world)return;var edgeDeleteBtns=[];var edgeMarkerPaths={};world.style.transform='translate('+mindState.pan.x+'px,'+mindState.pan.y+'px) scale('+mindState.zoom+')';world.innerHTML='';if(!mindState.current){var empty=document.createElement('div');empty.className='mind-empty';empty.textContent=mindState.list.length?'Выберите холст сверху':'Холстов пока нет — создайте новый или импортируйте .canvas';empty.style.cssText='position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);color:var(--muted);text-align:center;max-width:360px;pointer-events:none';world.appendChild(empty);mindModeUI();return;}var minX=0,minY=0,maxX=4000,maxY=3000;mindState.nodes.forEach(function(n){minX=Math.min(minX,n.x||0);minY=Math.min(minY,n.y||0);maxX=Math.max(maxX,(n.x||0)+(n.width||250));maxY=Math.max(maxY,(n.y||0)+(n.height||150));});var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','mind-edges');var defs=document.createElementNS('http://www.w3.org/2000/svg','defs');svg.appendChild(defs);mindState.edges.forEach(function(e){if(e.arrow==='arrow'){var marker=document.createElementNS('http://www.w3.org/2000/svg','marker');marker.setAttribute('id','mindArrow'+e.id);marker.setAttribute('markerWidth','8');marker.setAttribute('markerHeight','8');marker.setAttribute('refX','6');marker.setAttribute('refY','3');marker.setAttribute('orient','auto');var arrow=document.createElementNS('http://www.w3.org/2000/svg','path');arrow.setAttribute('d','M0,0 L0,6 L6,3 z');arrow.setAttribute('fill',e.color||'#c9a45c');arrow.style.fill=e.color||'#c9a45c';edgeMarkerPaths[e.id]=arrow;marker.setAttribute('markerUnits','userSpaceOnUse');marker.appendChild(arrow);defs.appendChild(marker);}});svg.setAttribute('width',maxX-minX+2000);svg.setAttribute('height',maxY-minY+2000);svg.style.left=(minX-1000)+'px';svg.style.top=(minY-1000)+'px';mindState.edges.forEach(function(e){var a=mindState.nodes.find(function(n){return n.id===e.fromNode;}),b=mindState.nodes.find(function(n){return n.id===e.toNode;});if(!a||!b)return;var ax=(a.x||0)+(a.width||250)/2,ay=(a.y||0)+(a.height||150)/2,bx=(b.x||0)+(b.width||250)/2,by=(b.y||0)+(b.height||150)/2,dx=bx-ax,dy=by-ay;function mindRectEdge(cx,cy,w,h,vx,vy){var hw=Math.max(1,w/2),hh=Math.max(1,h/2),sx=Math.abs(vx)>0.001?hw/Math.abs(vx):Infinity,sy=Math.abs(vy)>0.001?hh/Math.abs(vy):Infinity,t=Math.min(sx,sy);if(!isFinite(t))t=0;return {x:cx+vx*t,y:cy+vy*t};}var p1=mindRectEdge(ax,ay,a.width||250,a.height||150,dx,dy),p2=mindRectEdge(bx,by,b.width||250,b.height||150,-dx,-dy),x1=p1.x,y1=p1.y,x2=p2.x,y2=p2.y;var line=document.createElementNS('http://www.w3.org/2000/svg','line');line.setAttribute('x1',x1-minX+1000);line.setAttribute('y1',y1-minY+1000);line.setAttribute('x2',x2-minX+1000);line.setAttribute('y2',y2-minY+1000);line.setAttribute('class','mind-edge'+(mindState.selectedEdge===e.id?' selected-edge':''));line.setAttribute('stroke',e.color||'#c9a45c');line.style.stroke=e.color||'#c9a45c';if(e.arrow==='arrow')line.setAttribute('marker-end','url(#mindArrow'+e.id+')');svg.appendChild(line);var hit=document.createElementNS('http://www.w3.org/2000/svg','line');['x1','y1','x2','y2'].forEach(function(k){hit.setAttribute(k,line.getAttribute(k));});hit.setAttribute('class','mind-edge-hit');hit.addEventListener('click',function(ev){ev.stopPropagation();mindState.selectedEdge=e.id;mindState.selected=null;mindRender();});svg.appendChild(hit);if(e.label){var t=document.createElementNS('http://www.w3.org/2000/svg','text');t.setAttribute('x',(x1+x2)/2-minX+1000);t.setAttribute('y',(y1+y2)/2-minY+1000-6);t.setAttribute('class','mind-edge-label');t.setAttribute('data-edge-id',e.id);t.setAttribute('fill',e.color||'#c9a45c');t.style.fill=e.color||'#c9a45c';t.textContent=e.label;svg.appendChild(t);}if(mindGM()&&mindState.editMode){var controls=document.createElement('div');controls.className='mind-edge-tools';controls.style.left=((x1+x2)/2)+'px';controls.style.top=((y1+y2)/2)+'px';controls.innerHTML='<button type="button" data-edge-label title="Изменить подпись">✎</button><input type="color" data-edge-color title="Цвет связи" value="'+(e.color&&/^#[0-9a-f]{6}$/i.test(e.color)?e.color:'#c9a45c')+'"><button type="button" data-edge-del title="Удалить связь">🗑</button>';controls.addEventListener('pointerdown',function(ev){ev.stopPropagation();});controls.addEventListener('click',function(ev){ev.stopPropagation();});controls.querySelector('[data-edge-label]').addEventListener('click',function(ev){ev.stopPropagation();mindEditEdgeLabel(e.id);});controls.querySelector('[data-edge-del]').addEventListener('click',function(ev){ev.stopPropagation();mindState.edges=mindState.edges.filter(function(q){return q.id!==e.id;});if(mindState.selectedEdge===e.id)mindState.selectedEdge=null;mindRender();mindSave();mindStatus('Связь удалена');});controls.querySelector('[data-edge-color]').addEventListener('input',function(ev){ev.stopPropagation();e.color=this.value;line.setAttribute('stroke',e.color);line.style.stroke=e.color;var markerPath=edgeMarkerPaths[e.id];if(markerPath){markerPath.setAttribute('fill',e.color);markerPath.style.fill=e.color;}if(e.label){var labelEl=svg.querySelector('.mind-edge-label[data-edge-id="'+e.id+'"]');if(labelEl){labelEl.setAttribute('fill',e.color);labelEl.style.fill=e.color;}}mindSave();});edgeDeleteBtns.push(controls);}});svg.style.pointerEvents='auto';world.appendChild(svg);
 mindState.nodes.slice().sort(function(a,b){return (a.type==='group'?0:1)-(b.type==='group'?0:1);}).forEach(function(n){var el=document.createElement('div');el.className='mind-node '+(n.type||'text')+(mindState.selected===n.id?' selected':'')+(mindState.connectFrom===n.id?' connect-source':'')+(mindState.search&&((n.text||n.label||n.path||'').toLowerCase().indexOf(mindState.search.toLowerCase())<0)?' mind-hidden':'');el.dataset.id=n.id;el.style.left=(n.x||0)+'px';el.style.top=(n.y||0)+'px';el.style.width=(n.width||250)+'px';el.style.minHeight=(n.height||80)+'px';if(n.color){var colors={'1':'#e6b94f','2':'#f08a58','3':'#70b6e8','4':'#b88be6','5':'#79c98c','6':'#ed7ca0'};el.style.borderColor=colors[n.color]||n.color;if(colors[n.color])el.style.background='color-mix(in srgb, '+colors[n.color]+' 18%, var(--panel))';}
 if(n.type==='group'){el.innerHTML='<div class="mind-group-label">'+esc(n.label||n.text||'Группа')+'</div>'+(n.text&&n.label?'<div class="mind-group-description">'+esc(n.text)+'</div>':'');el.style.height=(n.height||300)+'px';}
 else if(n.type==='file'){if((n.path||'').match(/^data:image\//)){var title=n.label?'<div class="mind-node-title">'+esc(n.label)+'</div>':'';el.innerHTML=title;var im=document.createElement('img');im.src=n.path;im.alt=n.label||'';im.style.width=Math.max(80,Math.min(n.imageWidth||n.width||300,(n.width||300)-20))+'px';im.style.maxWidth='100%';el.appendChild(im);if(n.caption){var cap=document.createElement('div');cap.className='mind-image-caption';cap.textContent=n.caption;el.appendChild(cap);}el.style.height='auto';el.style.minHeight='40px';}
 else el.innerHTML='<div>📎 Файл</div><div>'+esc(n.path||'Путь к файлу')+'</div>';}
 else{var title=n.label?'<div class="mind-node-title">'+esc(n.label)+'</div>':'';el.innerHTML=title+'<div class="mind-node-text">'+esc(n.text||'')+'</div>';el.style.height=n.fixedSize?(n.height||150)+'px':'auto';el.style.minHeight=n.fixedSize?(n.height||150)+'px':(n.height||80)+'px';}
 if(mindGM()&&mindState.editMode){var tools=document.createElement('div');tools.className='mind-node-tools';tools.innerHTML='<button type="button" data-mind-edit title="Редактировать">✎</button><button type="button" data-mind-del title="Удалить">🗑</button><input type="color" data-mind-color title="Цвет карточки" value="'+(n.color&&/^#[0-9a-f]{6}$/i.test(n.color)?n.color:'#c9a45c')+'">';el.appendChild(tools);var resize=document.createElement('div');resize.className='mind-resize';resize.title='Изменить размер';el.appendChild(resize);}
 el.addEventListener('pointerdown',mindNodeDown);el.addEventListener('click',function(e){if(e.target.closest('.mind-node-tools')||e.target.closest('.mind-resize'))return;if(mindState.connectMode&&mindState.editMode){e.stopPropagation();mindConnectPick(n.id);}else{mindState.selected=n.id;mindState.selectedEdge=null;mindRender();}});el.addEventListener('dblclick',function(e){e.stopPropagation();if(mindGM()&&mindState.editMode)mindEdit(n.id);});world.appendChild(el);});edgeDeleteBtns.forEach(function(btn){world.appendChild(btn);});
 mindRenderTools();mindModeUI();}
function mindModeUI(){var root=$('mindRoot'),btn=$('mindModeToggle');if(root)root.classList.toggle('mind-readonly',!mindState.editMode);if(btn){btn.textContent=mindState.editMode?'Завершить редактирование':'Включить редактирование';btn.setAttribute('aria-pressed',mindState.editMode?'true':'false');btn.classList.toggle('primary',mindState.editMode);}}
function mindSetMode(edit){if(!mindGM())return;mindState.editMode=!!edit;mindState.connectMode=false;mindState.connectFrom=null;mindState.selectedEdge=null;mindState.drag=null;var connect=$('mindConnect');if(connect)connect.classList.remove('primary');mindModeUI();if(mindState.current)mindRender();mindStatus(mindState.editMode?'Редактирование включено':'Режим просмотра — изменения заблокированы');}
function mindBind(){var stage=$('mindStage');stage.addEventListener('pointerdown',function(e){if(e.target.closest('.mind-node')||e.target.closest('.mind-edge-tools'))return;mindState.drag={type:'pan',startX:e.clientX,startY:e.clientY,panX:mindState.pan.x,panY:mindState.pan.y};stage.setPointerCapture(e.pointerId);stage.classList.add('grabbing');});stage.addEventListener('pointermove',function(e){if(!mindState.drag)return;if(mindState.drag.type==='pan'){mindState.pan.x=mindState.drag.panX+e.clientX-mindState.drag.startX;mindState.pan.y=mindState.drag.panY+e.clientY-mindState.drag.startY;}else if(mindState.drag.type==='node'||mindState.drag.type==='group'){var n=mindState.nodes.find(function(x){return x.id===mindState.drag.id;});if(!n)return;var dx=(e.clientX-mindState.drag.startX)/mindState.zoom,dy=(e.clientY-mindState.drag.startY)/mindState.zoom;n.x=mindState.drag.x+dx;n.y=mindState.drag.y+dy;if(mindState.drag.type==='group')mindState.drag.ids.forEach(function(q){var child=mindState.nodes.find(function(x){return x.id===q.id;});if(child){child.x=q.x+dx;child.y=q.y+dy;}});}else if(mindState.drag.type==='resize'){var n=mindState.nodes.find(function(x){return x.id===mindState.drag.id;});if(n){n.width=Math.max(120,mindState.drag.width+(e.clientX-mindState.drag.startX)/mindState.zoom);n.height=Math.max(60,mindState.drag.height+(e.clientY-mindState.drag.startY)/mindState.zoom);if(n.type==='file'){n.imageWidth=n.width;n.height=0;}else n.fixedSize=true;}}mindRender();});stage.addEventListener('pointerup',function(){if(mindState.drag&&mindState.drag.type!=='pan')mindSave();mindState.drag=null;stage.classList.remove('grabbing');});stage.addEventListener('pointercancel',function(){mindState.drag=null;stage.classList.remove('grabbing');});stage.addEventListener('wheel',function(e){e.preventDefault();var z=mindState.zoom*(e.deltaY<0?1.1:.9);mindState.zoom=Math.max(.2,Math.min(3,z));mindRender();},{passive:false});$('mindCanvasSelect').onchange=function(){mindOpen(this.value);};$('mindNew').onclick=mindNew;$('mindAddText').onclick=function(){mindAdd('text');};$('mindAddGroup').onclick=function(){mindAdd('group');};$('mindAddImage').onclick=function(){mindImagePick();};$('mindConnect').onclick=function(){mindState.connectMode=!mindState.connectMode;mindState.connectFrom=null;this.classList.toggle('primary',mindState.connectMode);mindStatus(mindState.connectMode?'Выберите два узла для связи':'');mindRender();};$('mindModeToggle').onclick=function(){if(!mindGM())return;mindSetMode(!mindState.editMode);};$('mindImport').onchange=mindImport;$('mindExport').onclick=mindExport;$('mindFit').onclick=mindFit;$('mindDeleteCanvas').onclick=mindDelete;$('mindRenameCanvas').onclick=mindEditCanvasTitle;$('mindSearch').oninput=function(){mindState.search=this.value;mindRender();};}
function mindNodeDown(e){if(e.target.closest('.mind-node-tools')){var n=mindState.nodes.find(function(x){return x.id===e.currentTarget.dataset.id;});if(e.target.closest('[data-mind-edit]')){e.stopPropagation();mindEdit(n.id);}else if(e.target.closest('[data-mind-del]')){e.stopPropagation();mindDeleteNode(n.id);}else if(e.target.closest('[data-mind-color]')){e.stopPropagation();e.target.onchange=function(){n.color=this.value;mindRender();mindSave();};}return;}if(e.target.closest('.mind-resize')){if(!mindGM()||!mindState.editMode)return;e.preventDefault();e.stopPropagation();var n=mindState.nodes.find(function(x){return x.id===e.currentTarget.dataset.id;});mindState.selected=n.id;mindState.drag={type:'resize',id:n.id,startX:e.clientX,startY:e.clientY,width:n.width||250,height:n.height||150};$('mindStage').setPointerCapture(e.pointerId);return;}if(!mindGM()||!mindState.editMode||mindState.connectMode)return;e.preventDefault();e.stopPropagation();var el=e.currentTarget,n=mindState.nodes.find(function(x){return x.id===el.dataset.id;});if(!n)return;mindState.selected=n.id;mindState.selectedEdge=null;var dragType=n.type==='group'?'group':'node',ids=dragType==='group'?mindState.nodes.filter(function(x){return x.id!==n.id&&x.type!=='group'&&(x.x||0)>=(n.x||0)&&(x.y||0)>=(n.y||0)&&(x.x||0)+(x.width||250)/2>=(n.x||0)&&(x.x||0)+(x.width||250)/2<=(n.x||0)+(n.width||450)&&(x.y||0)+(x.height||150)/2>=(n.y||0)&&(x.y||0)+(x.height||150)/2<=(n.y||0)+(n.height||300);}).map(function(x){return {id:x.id,x:x.x||0,y:x.y||0};}):[];mindState.drag={type:dragType,id:n.id,ids:ids,startX:e.clientX,startY:e.clientY,x:n.x||0,y:n.y||0};$('mindStage').setPointerCapture(e.pointerId);mindRender();}
function mindConnectPick(id){if(!mindState.connectFrom){mindState.connectFrom=id;mindRender();mindStatus('Выберите второй узел');return;}if(mindState.connectFrom!==id){mindState.edges.push({id:mindId(),fromNode:mindState.connectFrom,toNode:id,fromSide:'right',toSide:'left',arrow:$('mindArrowChoice').value});mindSave();}mindState.connectFrom=null;mindState.connectMode=false;$('mindConnect').classList.remove('primary');mindRender();mindStatus('Связь добавлена');}
function mindAdd(type){if(!mindGM()||!mindState.current)return;var n={id:mindId(),type:type,x:-mindState.pan.x/mindState.zoom+100,y:-mindState.pan.y/mindState.zoom+100,width:type==='group'?450:250,height:type==='group'?300:150};if(type==='text')n.text='Новая заметка';if(type==='group'){n.label='Новая группа';n.text='';}mindState.nodes.push(n);mindState.selected=n.id;mindRender();mindSave();mindEdit(n.id);}
function mindEdit(id){var n=mindState.nodes.find(function(x){return x.id===id;});if(!n)return;mindState.modalNode=id;var old=$('mindEditorModal');if(old)old.remove();var modal=document.createElement('div');modal.id='mindEditorModal';modal.className='mind-modal';var isGroup=n.type==='group',isFile=n.type==='file';modal.innerHTML='<div class="mind-modal-card"><h2>Редактирование карточки</h2><label>Название<input id="mindEditTitle" value="'+escA(n.label||n.caption||'')+'" placeholder="Название (необязательно)"></label><label>Текст<textarea id="mindEditText" placeholder="Текст заметки"></textarea></label><label>Подпись под изображением<textarea id="mindEditCaption" placeholder="Подпись под картинкой"></textarea></label><label>Ширина карточки<input id="mindEditWidth" type="number" min="160" max="1200" value="'+(n.width||250)+'"></label><label>Высота карточки<input id="mindEditHeight" type="number" min="80" max="1200" value="'+(n.height||150)+'"></label><label>Цвет<select id="mindEditColor"><option value="">Стандартный</option><option value="1">Жёлтый</option><option value="2">Оранжевый</option><option value="3">Синий</option><option value="4">Фиолетовый</option><option value="5">Зелёный</option><option value="6">Розовый</option></select></label><div class="mind-modal-actions"><button id="mindEditCancel">Отмена</button><button id="mindEditApply" class="primary">Сохранить</button></div></div>';document.getElementById('mindRoot').appendChild(modal);$('mindEditText').value=isGroup?(n.text||''):(isFile?'':(n.text||''));$('mindEditCaption').value=isFile?(n.caption||''):'';$('mindEditTitle').value=n.label||' ';$('mindEditTitle').closest('label').style.display=isFile?'':'none';$('mindEditText').closest('label').style.display=isFile?'none':'';$('mindEditColor').value=n.color||''; $('mindEditCancel').onclick=function(){modal.remove();mindState.modalNode=null;};$('mindEditApply').onclick=function(){if(isGroup){n.label=$('mindEditTitle').value;n.text=$('mindEditText').value;}else if(isFile){n.caption=$('mindEditCaption').value;n.imageWidth=Math.max(80,Math.min(1200,+$('mindEditWidth').value||300));n.width=n.imageWidth;n.path=n.path||'';}else{n.text=$('mindEditText').value;n.label=$('mindEditTitle').value;}n.width=isFile?Math.max(80,Math.min(1200,+$('mindEditWidth').value||300)):Math.max(160,Math.min(1200,+$('mindEditWidth').value||250));n.height=isFile?Math.max(40,Math.min(1200,+$('mindEditHeight').value||150)):Math.max(80,Math.min(1200,+$('mindEditHeight').value||150));n.color=$('mindEditColor').value||undefined;modal.remove();mindState.modalNode=null;mindRender();mindSave();};modal.addEventListener('click',function(e){if(e.target===modal){modal.remove();mindState.modalNode=null;}});$('mindEditText').focus();}
function mindRenderTools(){document.querySelectorAll('.mind-node').forEach(function(el){el.querySelector('[data-mind-edit]')?.addEventListener('click',function(e){e.stopPropagation();mindEdit(el.dataset.id);});el.querySelector('[data-mind-del]')?.addEventListener('click',function(e){e.stopPropagation();mindDeleteNode(el.dataset.id);});});}

function mindEditEdgeLabel(edgeId){var e=mindState.edges.find(function(x){return x.id===(edgeId||mindState.selectedEdge);});if(!e){mindStatus('Связь не найдена');return;}var modal=document.createElement('div');modal.className='mind-modal';modal.innerHTML='<div class=\'mind-modal-card\'><h2>Подпись связи</h2><textarea id=\'mindEdgeLabelText\' placeholder=\'Например: союзники, родственники, подозревает…\'></textarea><div class=\'mind-modal-actions\'><button id=\'mindEdgeLabelCancel\'>Отмена</button><button id=\'mindEdgeLabelSave\' class=\'primary\'>Сохранить</button></div></div>';document.getElementById('mindRoot').appendChild(modal);$('mindEdgeLabelText').value=e.label||'';$('mindEdgeLabelCancel').onclick=function(){modal.remove();};$('mindEdgeLabelSave').onclick=function(){e.label=$('mindEdgeLabelText').value;modal.remove();mindRender();mindSave();};}
function mindDeleteSelectedEdge(){if(!mindState.selectedEdge){mindStatus('Выберите линию связи');return;}mindState.edges=mindState.edges.filter(function(e){return e.id!==mindState.selectedEdge;});mindState.selectedEdge=null;mindRender();mindSave();}

function mindDeleteNode(id){mindState.nodes=mindState.nodes.filter(function(n){return n.id!==id;});mindState.edges=mindState.edges.filter(function(x){return x.fromNode!==id&&x.toNode!==id;});if(mindState.selected===id)mindState.selected=null;mindRender();mindSave();}
function mindDeleteSelected(){if(mindState.selected)mindDeleteNode(mindState.selected);else mindStatus('Сначала выберите карточку');}
function mindNew(){if(!mindGM()||!fdb)return;var title='Новый холст '+(mindState.list.length+1);fdb.collection('mindmaps').add({title:title,nodes:[],edges:[],updatedAt:firebase.firestore.FieldValue.serverTimestamp()}).then(function(d){mindOpen(d.id);mindEditCanvasTitle();});}
function mindEditCanvasTitle(){var c=mindState.list.find(function(x){return x.id===mindState.current;});if(!c)return;var modal=document.createElement('div');modal.className='mind-modal';modal.innerHTML='<div class="mind-modal-card"><h2>Название холста</h2><input id="mindCanvasTitleInput" value="'+escA(c.title||'')+'"><div class="mind-modal-actions"><button id="mindCanvasTitleCancel">Отмена</button><button id="mindCanvasTitleSave" class="primary">Сохранить</button></div></div>';document.getElementById('mindRoot').appendChild(modal);$('mindCanvasTitleCancel').onclick=function(){modal.remove();};$('mindCanvasTitleSave').onclick=function(){var t=$('mindCanvasTitleInput').value.trim()||'Холст';fdb.collection('mindmaps').doc(mindState.current).set({title:t,updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true}).then(function(){modal.remove();mindStatus('Название сохранено');});};}
function mindDelete(){
  var id=mindState.current, session=contentSession;
  if(!mindGM() || !id || !confirm('Удалить этот холст без возможности восстановления?')) return;
  fdb.collection('mindmaps').doc(id).delete().then(function(){
    if(session!==contentSession) return;
    var draft=mindDrafts.get(id);
    if(draft) clearTimeout(draft.timer);
    mindDrafts.delete(id);
    if(mindState.current!==id) return;
    mindState.current=null; mindState.nodes=[]; mindState.edges=[]; mindState.selected=null;
    mindRender(); mindStatus('Холст удалён');
  }).catch(function(e){
    if(session===contentSession && mindState.current===id) mindStatus('Не удалось удалить холст: '+e.message);
  });
}
function mindImport(e){var file=e.target.files&&e.target.files[0];if(!file)return;var r=new FileReader();r.onload=function(){try{var data=JSON.parse(r.result);if(!Array.isArray(data.nodes)||!Array.isArray(data.edges))throw new Error('Файл не похож на Obsidian Canvas');var title=file.name.replace(/\.canvas$/i,'');if(!mindGM()||!fdb)throw new Error('Импорт доступен мастеру при подключении к Firebase');fdb.collection('mindmaps').add({title:title,nodes:data.nodes,edges:data.edges,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}).then(function(doc){mindOpen(doc.id);mindStatus('Импортировано '+data.nodes.length+' узлов и '+data.edges.length+' связей');}).catch(function(err){mindStatus('Ошибка импорта: '+err.message);});}catch(err){alert('Не удалось импортировать: '+err.message);}e.target.value='';};r.readAsText(file);}
function mindExport(){var c=mindState.list.find(function(x){return x.id===mindState.current;});if(!c)return;var data={nodes:mindState.nodes,edges:mindState.edges};var blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(c.title||'canvas').replace(/[\\/:*?"<>|]/g,'_')+'.canvas';a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);}
function mindImagePick(){if(!mindGM() || !mindState.current) return; var id=mindState.current, session=contentSession; var inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=function(){var x=-mindState.pan.x/mindState.zoom+120, y=-mindState.pan.y/mindState.zoom+120; var f=inp.files[0];if(!f)return;if(f.size>12*1024*1024){alert('Исходное изображение больше 12 МБ.');return;}var r=new FileReader();r.onload=function(){var img=new Image();img.onload=function(){var max=1100,scale=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);var data=c.toDataURL('image/jpeg',.68);while(data.length>450000&&c.width>480){var c2=document.createElement('canvas');c2.width=Math.round(c.width*.8);c2.height=Math.round(c.height*.8);c2.getContext('2d').drawImage(c,0,0,c2.width,c2.height);c=c2;data=c.toDataURL('image/jpeg',.58);}if(session!==contentSession || !mindGM()) return; var n={id:mindId(),type:'file',path:data,x:x,y:y,width:300,imageWidth:300,height:250};if(mindState.current===id){mindState.nodes.push(n);mindState.selected=n.id;mindRender();mindSave();}else{var draft=mindDrafts.get(id), graph=draft?draft.graph:mindState.list.find(function(c){return c.id===id;}); if(graph) mindQueueGraph(id,(graph.nodes||[]).concat(n),graph.edges||[]);}};img.src=r.result;};r.readAsDataURL(f);};inp.click();}
function mindFit(){if(!mindState.nodes.length)return;var st=$('mindStage'),xs=mindState.nodes.map(function(n){return n.x||0;}),ys=mindState.nodes.map(function(n){return n.y||0;}),xe=mindState.nodes.map(function(n){return (n.x||0)+(n.width||250);}),ye=mindState.nodes.map(function(n){return (n.y||0)+(n.height||150);});var minX=Math.min.apply(null,xs),minY=Math.min.apply(null,ys),maxX=Math.max.apply(null,xe),maxY=Math.max.apply(null,ye);var z=Math.min((st.clientWidth-80)/(maxX-minX+80),(st.clientHeight-80)/(maxY-minY+80),1);mindState.zoom=Math.max(.2,z);mindState.pan={x:40-minX*mindState.zoom,y:40-minY*mindState.zoom};mindRender();}
