const DATA=`Салташ
1 Бордель «Сестра песков» (управляющий Хайр)
2 Дом Саэлиса
   3 Лаборатория Саэлиса
2 Храм Пилора (под ним нашли Архимана)
2 Цитадель
2 Порт

Далташ
1 Таверна «Красный погреб»
   2 Ямы (арена)
3 Цитадель
   4 Дом госпожи Восс
4 Ресторан «Золотой лебедь» (Дариан встречался с госпожой Восс)
1 Таверна «Морская крыса» (Звейх)
2 Таверна «Память кетов» (им управляет «Мама», т.е. семья Арин)
3 Особняк Кардуса Нарвеля (волеизъявитель)
1 Особняк лорда Верена Талрикса (наместника)
4 Дом Кессов
4 Особняк Ридов
3 Центральный рынок
3 Кетский рынок
3 Порт
   4 Таверна без вывески в порту с доской объявлений
2 Гостиница «Красная дева» (жил Рожер)

Вигрейд
2 Таверна «Полуночный соблазн»
1 Особняк Моренвейн в городе
   4 Особняк Моренвейн за городом
4 Особняк Лоренн за городом
1 Особняк Эллиасии Соулбрайт за городом
1 Академия Штормов
   2 Лаборатория Эллен и Дандара
   3 Архив
      2 Спираль
   4 Сад Пилора перед Академией
      5 Перевал самоубийц
2 Центральный рынок «Солнечная площадь»
   3 Таверна «Покинутый пёс» где встретили Лиора
1 Постоялый двор в Люцерском стане (особняк где проходило собрание) (там же дырка на эфир)
3 Заброшенный склад (там происходило кровавое месиво с дозволениями)
2 Заброшенная дозорная башня в порту

Мёртон
1 Особняк Ридов
1 Особняк Моренвилей

Нулургард
2 Хлев с дыркой в эфир
1 Швейная «Лунное плетение»
2 Закрытый город (при входе)
   1 Особняк первого советника (Лукрена Моренвиля)`;

const SIZE={1:29,2:25,3:21,4:18,5:15}, HUES=[38,0,215,280,150];
const CITY_MAPS={
  'Салташ':{file:'Saltash', width:1280, height:1627, alt:'Карта Салташа'},
  'Далташ':{file:'Daltash', width:1280, height:1584, alt:'Карта Далташа', cacheQuery:'?v=22'}
};
const cities=[];
for(const line of DATA.split('\n')){
  if(!line.trim())continue;
  const m=line.match(/^(\s*)(\d+)\s+(.+)$/);
  if(!m){cities.push({name:line.trim(),items:[]});continue}
  const c=cities[cities.length-1],it={ind:m[1].length,n:+m[2],kids:[],txt:m[3]};
  for(let i=c.items.length-1;i>=0;i--)if(c.items[i].ind<it.ind){c.items[i].kids.push(it);it.par=c.items[i];break}
  c.items.push(it);
}
const maxN=i=>Math.max(i.n,...i.kids.map(maxN));
const root=document.getElementById('root');

cities.forEach((c,ci)=>{
  const h=document.createElement('h2');h.textContent=c.name;h.style.setProperty('--h',HUES[ci]);root.appendChild(h);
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
    const el=document.createElement('div');el.className='p';el.style.fontSize=SIZE[it.n]+'px';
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
