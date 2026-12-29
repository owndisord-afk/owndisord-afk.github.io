// Maps use the authenticated parent Firestore instance. Never store GM records in localStorage.
const campaignMapStore = (() => {
  const cityById=id=>campaignCities.find(c=>c.id===id);
  const role=()=>!authReady?'loading':isGM()?'gm':isPlayer()?'player':'guest';
  const session=()=>role()+':'+(user?.uid||'');
  const seed=id=>{const c=cityById(id);if(!c)throw new Error('Неизвестный город');
    return c.items.map((it,i)=>{const k=it.txt.indexOf('(');return {id:it.id,name:(k<0?it.txt:it.txt.slice(0,k)).trim(),note:k<0?'':it.txt.slice(k),n:it.n,parent:it.par?.id||null,number:i+1,visible:true,x:null,y:null,revision:0};});};
  const refs=id=>{if(!cityById(id)||!fdb)throw new Error('Нет подключения к базе карт');
    const root=fdb.collection('mapCities').doc(id);return {root,places:root.collection('places'),counter:root.collection('private').doc('counter')};};
  const byNumber=(a,b)=>a.number-b.number||a.id.localeCompare(b.id);
  const normalized=(data,id)=>Object.assign({},data,{id});
  const stripped=({id,...data})=>data;
  function check(expected,write=false){if(session()!==expected||(write&&role()!=='gm'))throw new Error('Сеанс изменился. Откройте карту заново.');}
  async function read(id){
    const expected=session(),access=role();
    if(access==='loading')throw new Error('Ожидаем авторизацию');
    if(access==='guest')return seed(id);
    const {root,places}=refs(id);
    // Server-only reads avoid displaying a previously public place after the GM hides it.
    const meta=await root.get({source:'server'});check(expected);
    if(!meta.exists)return seed(id);
    if(meta.data().version!==1)throw new Error('Версия базы карт не поддерживается');
    const q=access==='gm'?places:places.where('visible','==',true);
    const snap=await q.get({source:'server'});check(expected);
    // Guard both our query and the caller from unexpected visibility values.
    return snap.docs.map(d=>normalized(d.data(),d.id)).filter(p=>access==='gm'||p.visible===true).sort(byNumber);
  }
  function cleanPatch(p){
    if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>180||typeof p.note!=='string'||p.note.length>3000||
      !Number.isInteger(p.n)||p.n<1||p.n>5||typeof p.visible!=='boolean')throw new Error('Проверьте название, описание и значимость');
    const coords=p.x===null&&p.y===null||(Number.isFinite(p.x)&&p.x>=0&&p.x<=1&&Number.isFinite(p.y)&&p.y>=0&&p.y<=1);
    if(!coords)throw new Error('Некорректные координаты');
    return {name:p.name.trim(),note:p.note.trim(),n:p.n,visible:p.visible,x:p.x,y:p.y};
  }
  function newID(cityId,places){return cityId+'-new-'+places.doc().id;}
  async function save(cityId,oldId,input,expectedRevision){
    const access=session();check(access,true);
    const patch=cleanPatch(input);const {root,places,counter}=refs(cityId);
    const initial=seed(cityId),id=oldId||newID(cityId,places);
    return fdb.runTransaction(async tx=>{
      check(access,true);
      const meta=await tx.get(root);
      let old,next,number;
      if(!meta.exists){
        old=oldId?initial.find(p=>p.id===id):null;
        if(oldId&&!old)throw new Error('Место не найдено');
        if(old&&expectedRevision!==old.revision)throw new Error('Место изменилось. Обновите карту.');
        number=old?old.number:initial.length+1;next=initial.length+1+(oldId?0:1);
        const record={...patch,parent:old?.parent||null,number,revision:1};
        check(access,true);
        // Initialization is part of the first deliberate GM save: all historical IDs are written atomically.
        for(const row of initial)tx.set(places.doc(row.id),row.id===id?record:stripped(row));
        if(!oldId)tx.set(places.doc(id),record);
        tx.set(root,{version:1});tx.set(counter,{nextNumber:next});
        return normalized(record,id);
      }
      if(meta.data().version!==1)throw new Error('Версия базы карт не поддерживается');
      if(oldId){
        const snap=await tx.get(places.doc(id));
        if(!snap.exists)throw new Error('Место не найдено');
        old=snap.data();if(old.revision!==expectedRevision)throw new Error('Место уже изменено. Обновите карту.');
        number=old.number;
      }else{
        const snap=await tx.get(counter);if(!snap.exists)throw new Error('Не найден счётчик мест. Обратитесь к администратору.');
        number=snap.data().nextNumber;next=number+1;
      }
      const record={...patch,parent:old?.parent||null,number,revision:old?old.revision+1:1};
      check(access,true);
      tx.set(places.doc(id),record);
      if(!oldId)tx.set(counter,{nextNumber:next});
      return normalized(record,id);
    });
  }
  function watch(id,update,failed){
    const expected=session(),access=role();if(access!=='gm'&&access!=='player')return ()=>{};
    const {root,places}=refs(id);let disposed=false,metaUnsub=null,placeUnsub=null,mode='';
    const live=()=>!disposed&&session()===expected;
    function error(err){if(live())failed(err)}
    function clearPlaces(){if(placeUnsub){placeUnsub();placeUnsub=null}}
    metaUnsub=root.onSnapshot({includeMetadataChanges:true},meta=>{
      if(!live())return;
      if(meta.metadata.fromCache){clearPlaces();mode='';error(new Error('Нет актуального подключения к карте'));return}
      if(!meta.exists){clearPlaces();mode='seed';update(seed(id));return}
      if(meta.data().version!==1){clearPlaces();mode='';error(new Error('Версия базы карт не поддерживается'));return}
      if(mode==='live')return;
      mode='live';clearPlaces();
      const q=access==='gm'?places:places.where('visible','==',true);
      placeUnsub=q.onSnapshot({includeMetadataChanges:true},snap=>{
        if(!live())return;
        if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){if(snap.metadata.fromCache)error(new Error('Нет актуального подключения к карте'));return}
        update(snap.docs.map(d=>normalized(d.data(),d.id)).filter(p=>access==='gm'||p.visible===true).sort(byNumber));
      },error);
    },error);
    return ()=>{disposed=true;if(metaUnsub)metaUnsub();clearPlaces()};
  }
  return {role,session,seed,read,save,watch};
})();
window.campaignMapStoreApi=campaignMapStore;
