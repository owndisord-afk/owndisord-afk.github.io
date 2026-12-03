(function(){
  const file=document.getElementById('tokenFile'), canvas=document.getElementById('tokenCanvas'), ctx=canvas.getContext('2d'), zoom=document.getElementById('tokenZoom'), size=document.getElementById('tokenSize'), reset=document.getElementById('tokenReset'), download=document.getElementById('tokenDownload'), stage=document.querySelector('.token-stage');
  if(!file||!canvas)return;
  const S=420;let img=null,base=1,scale=1,dx=0,dy=0,drag=null;
  function draw(target,px){
    const c=target, g=c.getContext('2d'), n=c.width, ratio=n/S;
    g.clearRect(0,0,n,n);
    if(!img)return;
    // Keep the crop in preview-space coordinates, then scale the entire composition
    // once for export. Previously the image size and centering offsets were both
    // multiplied by ratio, which changed the crop when exporting below 420px.
    const s=base*scale, w=img.width*s,h=img.height*s;
    const x=((S-w)/2+dx)*ratio,y=((S-h)/2+dy)*ratio;
    g.save();g.beginPath();g.arc(n/2,n/2,n/2-1,0,Math.PI*2);g.clip();g.drawImage(img,x,y,w*ratio,h*ratio);g.restore();
    // Basic bronze token rim: dark outer edge, double warm-metal line, four small rivets.
    g.save();g.lineWidth=Math.max(2,n*.018);g.strokeStyle='#34251b';g.beginPath();g.arc(n/2,n/2,n*.493,0,Math.PI*2);g.stroke();
    g.lineWidth=Math.max(1.5,n*.009);g.strokeStyle='#d8a85b';g.beginPath();g.arc(n/2,n/2,n*.472,0,Math.PI*2);g.stroke();
    g.lineWidth=Math.max(1,n*.004);g.strokeStyle='#f3d49a';g.beginPath();g.arc(n/2,n/2,n*.455,0,Math.PI*2);g.stroke();
    for(let i=0;i<8;i++){const a=i*Math.PI/4,r=n*.465,rad=n*.012;const xx=n/2+Math.cos(a)*r, yy=n/2+Math.sin(a)*r;g.fillStyle='#6f4c2c';g.beginPath();g.arc(xx,yy,rad,0,Math.PI*2);g.fill();g.fillStyle='#e8bd76';g.beginPath();g.arc(xx-rad*.22,yy-rad*.22,rad*.52,0,Math.PI*2);g.fill();}
    g.restore();
  }
  function refresh(){draw(canvas,S);stage.classList.toggle('has-image',!!img);zoom.disabled=!img;reset.disabled=!img;download.disabled=!img;if(attachBtn)attachBtn.disabled=!img||!npcSelect||!npcSelect.value;}
  file.addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;if(!f.type.startsWith('image/')){alert('Выбери файл изображения.');return;}const url=URL.createObjectURL(f),im=new Image();im.onload=()=>{if(img&&img.src&&img.src.startsWith('blob:'))URL.revokeObjectURL(img.src);img=im;base=Math.max(S/im.width,S/im.height);scale=1;dx=dy=0;zoom.value='1';refresh();};im.onerror=()=>alert('Не удалось открыть изображение.');im.src=url;});
  zoom.addEventListener('input',()=>{scale=Number(zoom.value);refresh();});
  reset.addEventListener('click',()=>{scale=1;dx=dy=0;zoom.value='1';refresh();});
  canvas.addEventListener('pointerdown',e=>{if(!img)return;drag={x:e.clientX,y:e.clientY,dx,dy};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const rect=canvas.getBoundingClientRect(),k=S/rect.width;dx=drag.dx+(e.clientX-drag.x)*k;dy=drag.dy+(e.clientY-drag.y)*k;refresh();});
  canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('pointercancel',()=>drag=null);
    const npcSelect=document.getElementById('tokenNpcSelect'),attachBtn=document.getElementById('tokenAttach'),attachMsg=document.getElementById('tokenAttachMsg');
  function populateNpcSelect(){if(!npcSelect)return;const list=(typeof NPCS!=='undefined'&&NPCS)||[];const prev=npcSelect.value;npcSelect.innerHTML='<option value="">— Выбери NPC —</option>'+list.slice().sort((a,b)=>(a.name||'').localeCompare(b.name||'')).map(n=>'<option value="'+n.id+'">'+String(n.name||'Без имени').replace(/[&<>\"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[ch]))+'</option>').join('');if(prev)npcSelect.value=prev;attachBtn.disabled=!img||!npcSelect.value;}
  window.refreshTokenNpcSelect=populateNpcSelect;if(npcSelect){npcSelect.addEventListener('change',()=>{attachBtn.disabled=!img||!npcSelect.value;});populateNpcSelect();}
  if(attachBtn){attachBtn.addEventListener('click',async()=>{if(!img||!npcSelect.value||!fdb||!isGM())return;try{const n=192,c=document.createElement('canvas');c.width=c.height=n;draw(c,n);const data=c.toDataURL('image/png');await fdb.collection('npcs').doc(npcSelect.value).set({tokenImage:data},{merge:true});attachMsg.textContent='Токен прикреплён к NPC.';}catch(err){attachMsg.textContent='Ошибка сохранения: '+err.message;}});}
download.addEventListener('click',()=>{if(!img)return;const n=Number(size.value),out=document.createElement('canvas');out.width=out.height=n;draw(out,n);out.toBlob(async blob=>{if(!blob)return;const raw=new Uint8Array(await blob.arrayBuffer());const phys=new Uint8Array(9);const ppm=11811;phys[0]=(ppm>>>24)&255;phys[1]=(ppm>>>16)&255;phys[2]=(ppm>>>8)&255;phys[3]=ppm&255;phys[4]=(ppm>>>24)&255;phys[5]=(ppm>>>16)&255;phys[6]=(ppm>>>8)&255;phys[7]=ppm&255;phys[8]=1;const crc32=arr=>{let c=0xffffffff;for(const b of arr){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};const chunk=new Uint8Array(21);chunk.set([0,0,0,9],0);chunk.set([112,72,89,115],4);chunk.set(phys,8);const crc=crc32(chunk.subarray(4,17));chunk[17]=(crc>>>24)&255;chunk[18]=(crc>>>16)&255;chunk[19]=(crc>>>8)&255;chunk[20]=crc&255;const pos=33;const png=new Uint8Array(raw.length+chunk.length);png.set(raw.subarray(0,pos),0);png.set(chunk,pos);png.set(raw.subarray(pos),pos+chunk.length);const finalBlob=new Blob([png],{type:'image/png'});const a=document.createElement('a'),url=URL.createObjectURL(finalBlob);a.href=url;a.download='token-'+n+'px-'+(n/300)+'in-300dpi.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');});
  refresh();
})();
