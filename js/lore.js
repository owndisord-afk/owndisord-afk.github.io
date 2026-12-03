/*MD*/
function inline(t){
  t = esc(t);
  return t.replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<i>$2</i>')
    .replace(/~~(.+?)~~/g,'<s>$1</s>')
    .replace(/==(.+?)==/g,'<mark>$1</mark>')
    .replace(/\[\[([^\]]+)\]\]/g,'<a href="#" class="wl">$1</a>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s"]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
}
var heads = [];
function md(src){
  var lines = src.replace(/\r/g,'').split('\n'), out = [], list = null, quote = null, para = [];
  function fP(){ if(para.length){ out.push('<p>'+para.map(inline).join('<br>')+'</p>'); para = []; } }
  function fL(){ if(list){ out.push('</'+list+'>'); list = null; } }
  function fQ(){
    if(!quote) return;
    var m = quote[0].match(/^\[!(\w+)\]\s*(.*)$/);
    if(m) out.push('<div class="callout c-'+m[1].toLowerCase()+'"><b>'+inline(m[2]||m[1])+'</b>'+md(quote.slice(1).join('\n'))+'</div>');
    else out.push('<blockquote>'+md(quote.join('\n'))+'</blockquote>');
    quote = null;
  }
  lines.forEach(function(l){
    var m;
    if((m = l.match(/^>\s?(.*)$/))){ fP(); fL(); (quote = quote || []).push(m[1]); return; }
    fQ();
    if((m = l.match(/^(#{1,4})\s+(.*)$/))){ fP(); fL(); var i = heads.length; heads.push({l:m[1].length,t:m[2]}); out.push('<h'+m[1].length+' id="wh'+i+'">'+inline(m[2])+'</h'+m[1].length+'>'); return; }
    if(/^\s*(-{3,}|\*{3,})\s*$/.test(l)){ fP(); fL(); out.push('<hr>'); return; }
    if((m = l.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/))){
      fP(); var t = /\d/.test(m[1]) ? 'ol' : 'ul';
      if(list !== t){ fL(); out.push('<'+t+'>'); list = t; }
      out.push('<li>'+inline(m[2])+'</li>'); return;
    }
    if(!l.trim()){ fP(); fL(); return; }
    fL(); para.push(l);
  });
  fP(); fL(); fQ();
  return out.join('');
}
/*ENDMD*/
var NAMES = {ket:'Кет', imp:'Империя'}, cur = 'ket', editing = false;
var LORE = {}, loreDrafts = new Map(), loreModes = {}, contentSession = 0;
function loreStatus(){
  var draft = loreDrafts.get(cur);
  $('wikiSaveStatus').textContent = draft ? draft.status : '';
}
function lsave(k,text){
  if(!isGM() || !fdb) return;
  var previous = loreDrafts.get(k);
  if(previous) clearTimeout(previous.timer);
  var draft = {text:text,status:'Сохранение…'};
  loreDrafts.set(k,draft);
  loreStatus();
  draft.timer = setTimeout(function(){
    fdb.collection('lore').doc(k).set({text:draft.text}).then(function(){
      if(loreDrafts.get(k)!==draft) return;
      LORE[k] = draft.text;
      loreDrafts.delete(k);
      loreStatus();
    }).catch(function(err){
      if(loreDrafts.get(k)!==draft) return;
      draft.status = 'Не удалось сохранить: '+err.message;
      loreStatus();
    });
  },600);
}
function starter(n){ return '# '+n+'\n\nЗдесь будет лор. Нажмите «Редактировать», чтобы вписать текст.\n\n> [!info] Подсказка\n> Кнопки над полем ввода вставляют оформление: **жирный**, *курсив*, ==подсветка==, заголовки, списки и врезки.\n\nСсылка на раздел: [[Пример раздела]]\n\n## Пример раздела\n\nТекст раздела.'; }
function txt(){
  var draft = loreDrafts.get(cur);
  return draft ? draft.text : (LORE[cur]!=null ? LORE[cur] : starter(NAMES[cur]));
}

function renderDoc(){
  heads = [];
  $('doc').innerHTML = md(txt());
  $('toc').innerHTML = heads.map(function(h,i){ return h.l<=3 ? '<a href="#" class="l'+h.l+'" data-id="wh'+i+'">'+esc(h.t.replace(/[*~=`]/g,''))+'</a>' : ''; }).join('');
}
function openWiki(k){
  cur = k;
  editing = isGM() && !!loreModes[k];
  $('wTitle').textContent = 'Лор: '+NAMES[k];
  renderDoc();
  renderWikiMode();
  loreStatus();
}
function renderWikiMode(){
  $('doc').hidden = editing; $('edit').hidden = !editing;
  $('wMode').textContent = editing ? 'Читать' : 'Редактировать';
  if(editing && $('editor').value!==txt()) $('editor').value = txt();
}
$('wMode').onclick = function(){
  if(!isGM()) return;
  editing = !editing;
  loreModes[cur] = editing;
  renderWikiMode();
  if(editing) $('editor').focus(); else renderDoc();
};
$('editor').addEventListener('input', function(){ lsave(cur,$('editor').value); });

var TB = [['Ж','**','**'],['К','*','*'],['Зачёркнуто','~~','~~'],['Подсветка','==','=='],['Заголовок','\n## ',''],['Список','\n- ',''],['Цитата','\n> ',''],['Врезка','\n> [!info] Заголовок\n> ',''],['[[Ссылка]]','[[',']]']];
$('tb').innerHTML = TB.map(function(b,i){ return '<button type="button" data-i="'+i+'">'+b[0]+'</button>'; }).join('');
$('tb').addEventListener('click', function(e){
  var b = e.target.closest('button'); if(!b) return;
  var t = TB[+b.dataset.i], ta = $('editor'), s = ta.selectionStart, en = ta.selectionEnd;
  ta.focus(); ta.setRangeText(t[1]+ta.value.slice(s,en)+t[2], s, en, 'end');
  ta.dispatchEvent(new Event('input'));
});
var wikiStickyObserver=new ResizeObserver(function(){
  var wiki=$('v-wiki');
  [
    ['--wiki-nav-height',document.querySelector('nav.top')],
    ['--wiki-header-height',wiki.querySelector('.pagehead')],
    ['--wiki-toc-height',$('toc')]
  ].forEach(function(pair){wiki.style.setProperty(pair[0],pair[1].getBoundingClientRect().height+'px');});
});
wikiStickyObserver.observe(document.querySelector('nav.top'));
wikiStickyObserver.observe($('v-wiki').querySelector('.pagehead'));
wikiStickyObserver.observe($('toc'));
function goHead(i){ var el = $('wh'+i); if(el) el.scrollIntoView({behavior:'smooth', block:'start'}); }
$('toc').addEventListener('click', function(e){
  var a = e.target.closest('a'); if(!a) return; e.preventDefault(); goHead(a.dataset.id.slice(2));
});
$('doc').addEventListener('click', function(e){
  var a = e.target.closest('a.wl'); if(!a) return; e.preventDefault();
  var q = a.textContent.trim().toLowerCase();
  for(var i=0;i<heads.length;i++){ if(heads[i].t.replace(/[*~=`]/g,'').trim().toLowerCase()===q){ goHead(i); return; } }
});
$('wExport').onclick = function(){
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt()], {type:'text/markdown'}));
  a.download = 'lore-'+cur+'.md'; a.click();
};
$('wImportButton').onclick=function(){if(isGM()) $('wImport').click();};
$('wImport').onchange = function(e){
  var f = e.target.files[0]; if(!f) return;
  var section = cur, session = contentSession;
  var r = new FileReader();
  r.onload = function(){
    if(session!==contentSession || !isGM()) return;
    if(!confirm('Заменить текст этого раздела содержимым файла?')) return;
    lsave(section,r.result);
    if(cur!==section) return;
    if(editing) $('editor').value = txt(); else renderDoc();
  };
  r.readAsText(f); e.target.value = '';
};
