const SIZE={1:29,2:25,3:21,4:18,5:15}, HUES=[38,0,215,280,150];
const CITY_MAPS={
  'Салташ':{file:'Saltash', width:1280, height:1627, alt:'Карта Салташа'},
  'Далташ':{file:'Daltash', width:1280, height:1584, alt:'Карта Далташа', cacheQuery:'?v=22'}
};
const maxN=i=>Math.max(i.n,...i.kids.map(maxN));
const root=document.getElementById('root');

campaignCities.forEach((c,ci)=>{
  const h=document.createElement('h2');h.id=c.id;h.textContent=c.name;h.style.setProperty('--h',HUES[ci]);root.appendChild(h);
  const cityMap=CITY_MAPS[c.name];
  if(cityMap){
    const {file,width,height,alt,cacheQuery=''}=cityMap;
    const map=document.createElement('figure');
    map.className='city-map';
    map.innerHTML='<img src="./'+file+'-preview.webp'+cacheQuery+'" width="'+width+'" height="'+height+'" alt="'+alt+'"><figcaption><a href="./'+file+'.jpg'+cacheQuery+'" target="_blank" rel="noopener">Открыть карту в полном размере</a></figcaption>';
    root.appendChild(map);
  }
  const wrap=document.createElement('div');wrap.className='wrap';wrap.style.setProperty('--h',HUES[ci]);
  const cv=document.createElement('div');cv.className='canvas';wrap.appendChild(cv);root.appendChild(wrap);
  const placed=[];
  const mk=it=>{
    const el=document.createElement('div');el.id=it.id;el.className='p';el.style.fontSize=SIZE[it.n]+'px';
    const k=it.txt.indexOf('(');
    const name=(k<0?it.txt:it.txt.slice(0,k)).trim(),note=k<0?'':it.txt.slice(k);
    el.textContent=name;
    if(note){const s=document.createElement('small');s.textContent=note;el.appendChild(s)}
    cv.appendChild(el);return el;
  };
  const put=(it,ox,oy,r0,a0)=>{
    const el=mk(it),w=el.offsetWidth,hh=el.offsetHeight;let x=ox,y=oy;
    for(let t=0;t<5000;t++){
      const r=r0+t*5,a=a0+t*.45;x=ox+r*Math.cos(a)*1.7;y=oy+r*Math.sin(a);
      if(!placed.some(p=>Math.abs(p.x-x)<(p.w+w)/2+10&&Math.abs(p.y-y)<(p.h+hh)/2+10))break;
    }
    placed.push({x,y,w,h:hh,el});
    return{x,y};
  };
  const roots=c.items.filter(i=>!i.par).sort((a,b)=>maxN(b)-maxN(a));
  const walk=(it,pos,k)=>it.kids.forEach((kid,j)=>{
    const p=put(kid,pos.x,pos.y,0,k*1.7+j*2.1);walk(kid,p,k+1);
  });
  roots.forEach((it,i)=>{
    const p=put(it,0,0,(6-maxN(it))*40,i*2.4);walk(it,p,i);
  });
  const pad=30;
  const x0=Math.min(...placed.map(p=>p.x-p.w/2)),x1=Math.max(...placed.map(p=>p.x+p.w/2));
  const y0=Math.min(...placed.map(p=>p.y-p.h/2)),y1=Math.max(...placed.map(p=>p.y+p.h/2));
  cv.style.width=(x1-x0+pad*2)+'px';cv.style.height=(y1-y0+pad*2)+'px';
  placed.forEach(p=>{p.el.style.left=(p.x-p.w/2-x0+pad)+'px';p.el.style.top=(p.y-p.h/2-y0+pad)+'px'});
});

function showMapDestination() {
  const target = document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView({ block: 'center', inline: 'center' });
  else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', showMapDestination);
if (location.hash) showMapDestination();
