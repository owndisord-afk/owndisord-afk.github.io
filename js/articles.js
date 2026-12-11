// Articles: GM-managed rich text documents stored in Firestore.
var articlesCache=[],articleCurrent=null,articleEditing=false,articleDirty=false;
var articleLoadId=0, articleWrite=null, articleEditorVersion=0;
var articleTags=new Set('a b blockquote br code dd del div dl dt em h1 h2 h3 h4 h5 h6 hr i img li ol p pre s span strike strong sub sup table tbody td th thead tfoot tr u ul'.split(' '));
var articleDiscardTags=new Set('script style iframe object embed template form'.split(' '));
function articleUrl(raw, protocols){
  if(!raw) return '';
  try{
    return protocols.includes(new URL(raw,document.baseURI).protocol)?raw:'';
  }catch(err){return '';}
}
function articleSafe(html){
  var template=document.createElement('template');
  template.innerHTML=String(html||'');
  template.content.querySelectorAll('*').forEach(function(element){
    var tag=element.localName;
    if(element.namespaceURI!=='http://www.w3.org/1999/xhtml' || articleDiscardTags.has(tag)){
      element.remove();
      return;
    }
    if(!articleTags.has(tag)){
      var children=document.createDocumentFragment();
      while(element.firstChild) children.appendChild(element.firstChild);
      element.replaceWith(children);
      return;
    }
    var attrs=Object.fromEntries(Array.from(element.attributes,function(attr){return [attr.name,attr.value];}));
    var allowedStyle={};
    ['font-weight','font-style','text-decoration-line','text-align','color','background-color'].forEach(function(property){
      var value=element.style.getPropertyValue(property);
      if(value && !/url\s*\(|var\s*\(/i.test(value)) allowedStyle[property]=value;
    });
    Array.from(element.attributes).forEach(function(attr){element.removeAttribute(attr.name);});
    Object.keys(allowedStyle).forEach(function(property){element.style.setProperty(property,allowedStyle[property]);});
    if(tag==='a'){
      var href=articleUrl(attrs.href,['http:','https:','mailto:','tel:']);
      if(href) element.setAttribute('href',href);
      if(href && attrs.target==='_blank'){
        element.setAttribute('target','_blank');
        element.setAttribute('rel','noopener noreferrer');
      }
    }else if(tag==='img'){
      var src=attrs.src||'';
      if(!/^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(src)) src=articleUrl(src,['http:','https:']);
      if(!src){element.remove();return;}
      element.setAttribute('src',src);
      element.setAttribute('alt',attrs.alt||'');
    }else if(tag==='td' || tag==='th'){
      ['colspan','rowspan'].forEach(function(name){
        if(/^[1-9]\d{0,2}$/.test(attrs[name]||'')) element.setAttribute(name,attrs[name]);
      });
    }
    if(attrs.title) element.setAttribute('title',attrs.title);
  });
  return template.innerHTML;
}
function loadArticles(id){
  if(typeof authReady==='undefined' || !authReady){
    $('articleList').innerHTML='<p class="note">Загрузка…</p>';
    return;
  }
  if(!fdb){$('articleList').innerHTML='<p class="note">Нет подключения к базе.</p>';return;}
  var loadId = ++articleLoadId;
  fdb.collection('articles').get().then(function(sn){
    if(loadId!==articleLoadId) return;
    articlesCache=docs(sn).sort(function(a,b){
      return (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0) || b.id.localeCompare(a.id);
    });
    renderArticleList();
    if(id && !$('v-articles').classList.contains('on')) return;
    if(id && id!==articleCurrent){
      if(articlesCache.some(function(a){return a.id===id;})) openArticle(id);
      else $('articleList').prepend(Object.assign(document.createElement('p'), {className:'note', textContent:'Статья не найдена.'}));
    }else if(!articleCurrent && !articleEditing && articlesCache.length) openArticle(articlesCache[0].id);
  }).catch(function(e){
    if(loadId===articleLoadId) $('articleList').innerHTML='<p class="note">Не удалось загрузить статьи: '+esc(e.message)+'</p>';
  });
}
function renderArticleList(){var el=$('articleList');if(!articlesCache.length){el.innerHTML='<p class="note">Пока нет статей.</p>';return;}el.innerHTML=articlesCache.map(function(a){return '<button class="'+(articleCurrent===a.id?'active':'')+'" data-article-id="'+escA(a.id)+'">'+esc(a.title||'Без названия')+'</button>';}).join('');}
function openArticle(id){
  if(articleWrite) return;
  var a = articlesCache.find(function(x){return x.id===id;});
  if(!a || (articleDirty && articleEditing && !confirm('Есть несохранённые изменения. Открыть другую статью?'))) return;
  articleCurrent=id; articleEditing=false; articleDirty=false; articleEditorVersion++;
  $('articleTitle').innerHTML='<h1>'+esc(a.title||'Без названия')+'</h1>'+articleSafe(a.html||'<p>Пока пусто.</p>');
  $('articleEditorArea').hidden=true; $('articleTitle').hidden=false;
  $('articleEdit').hidden=!isGM(); $('articleSave').hidden=true; $('articleCancel').hidden=true;
  $('articleDelete').hidden=!isGM();
  $('articleMeta').textContent=a.updatedAt&&a.updatedAt.toDate?'Обновлено: '+a.updatedAt.toDate().toLocaleString():'';
  renderArticleList();
}
function startArticle(id){
  if(!isGM() || articleWrite || (articleDirty && articleEditing && !confirm('Есть несохранённые изменения. Начать новую статью?'))) return;
  var a = id ? articlesCache.find(function(x){return x.id===id;}) : {};
  if(!a) return;
  articleEditing=true; articleDirty=false; articleEditorVersion++; articleCurrent=id||null;
  $('articleTitle').hidden=true; $('articleEditorArea').hidden=false;
  $('articleTitleInput').value=a.title||''; $('articleEditor').innerHTML=articleSafe(a.html||'');
  $('articleEdit').hidden=true; $('articleSave').hidden=false; $('articleCancel').hidden=false;
  $('articleDelete').hidden=true;
  $('articleMeta').textContent='Редактор'; $('articleTitleInput').focus();
}
function setArticleSaving(saving){
  $('articleEditorArea').inert=saving;
  ['articleNew','articleEdit','articleSave','articleCancel','articleDelete'].forEach(function(id){$(id).disabled=saving;});
}
function saveArticle(){
  if(!isGM() || !fdb || !articleEditing || articleWrite) return;
  var title=$('articleTitleInput').value.trim(), html=articleSafe($('articleEditor').innerHTML);
  if(!title){alert('Введите название статьи.');return;}
  if(html.length>850000){alert('Статья слишком большая для хранения в Firestore. Уменьшите количество или размер изображений.');return;}
  var ref=articleCurrent?fdb.collection('articles').doc(articleCurrent):fdb.collection('articles').doc();
  articleWrite=ref;
  setArticleSaving(true);
  $('articleMeta').textContent='Ожидаем подтверждения сохранения от базы…';
  ref.set({title:title,html:html,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}).then(function(){
    if(articleWrite!==ref) return;
    articleWrite=null; articleDirty=false; articleLoadId++;
    setArticleSaving(false);
    articlesCache=articlesCache.filter(function(a){return a.id!==ref.id;});
    articlesCache.unshift({id:ref.id,title:title,html:html});
    openArticle(ref.id);
    $('articleMeta').textContent='Статья сохранена';
  }).catch(function(e){
    if(articleWrite!==ref) return;
    articleWrite=null;
    setArticleSaving(false);
    $('articleMeta').textContent='Не удалось сохранить: '+e.message;
  });
}
function deleteArticle(){
  if(!isGM() || !fdb || articleEditing || articleWrite || !articleCurrent) return;
  var index=articlesCache.findIndex(function(article){return article.id===articleCurrent;});
  if(index<0 || !confirm('Удалить статью «'+(articlesCache[index].title||'Без названия')+'» без возможности восстановления?')) return;
  var ref=fdb.collection('articles').doc(articleCurrent);
  articleWrite=ref;
  setArticleSaving(true);
  $('articleMeta').textContent='Удаление статьи…';
  ref.delete().then(function(){
    if(articleWrite!==ref) return;
    articleWrite=null; articleLoadId++; articleCurrent=null;
    setArticleSaving(false);
    articlesCache=articlesCache.filter(function(article){return article.id!==ref.id;});
    var next=articlesCache[Math.min(index,articlesCache.length-1)];
    if(next) openArticle(next.id);
    else{
      $('articleTitle').innerHTML='<h2>Пока нет статей</h2>';
      $('articleEdit').hidden=true; $('articleDelete').hidden=true;
      renderArticleList();
    }
    $('articleMeta').textContent='Статья удалена.';
  }).catch(function(error){
    if(articleWrite!==ref) return;
    articleWrite=null;
    setArticleSaving(false);
    $('articleMeta').textContent='Не удалось удалить статью: '+error.message;
  });
}
$('articleDelete').onclick=deleteArticle;
$('articleList').addEventListener('click',function(e){var b=e.target.closest('[data-article-id]');if(b)openArticle(b.dataset.articleId);});
$('articleNew').onclick=function(){startArticle(null);};$('articleEdit').onclick=function(){if(articleCurrent)startArticle(articleCurrent);};$('articleSave').onclick=saveArticle;
$('articleCancel').onclick=function(){
  if(articleWrite || (articleDirty && !confirm('Удалить несохранённые изменения?'))) return;
  articleDirty=false;
  if(articleCurrent){openArticle(articleCurrent);return;}
  articleEditing=false; articleEditorVersion++;
  $('articleEditorArea').hidden=true; $('articleTitle').hidden=false;
  $('articleTitle').innerHTML='<h2>Выберите статью</h2>';
  $('articleSave').hidden=true; $('articleCancel').hidden=true; $('articleMeta').textContent='';
};
$('articleEditor').addEventListener('input',function(){articleDirty=true;});$('articleTitleInput').addEventListener('input',function(){articleDirty=true;});
$('articleToolbar').addEventListener('click',function(e){var b=e.target.closest('[data-cmd]');if(!b)return;$('articleEditor').focus();document.execCommand(b.dataset.cmd,false,b.dataset.val||null);articleDirty=true;});
$('articleImage').onclick=function(){$('articleImageFile').click();};$('articleImageFile').onchange=function(e){var version=articleEditorVersion, file=e.target.files[0];if(!file)return;if(file.size>12*1024*1024){alert('Изображение больше 12 МБ. Выберите файл поменьше.');e.target.value='';return;}var reader=new FileReader();reader.onload=function(){var img=new Image();img.onload=function(){var max=1200,scale=Math.min(1,max/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);var data=canvas.toDataURL('image/jpeg',.68);while(data.length>600000&&canvas.width>480){var c2=document.createElement('canvas');c2.width=Math.round(canvas.width*.8);c2.height=Math.round(canvas.height*.8);c2.getContext('2d').drawImage(canvas,0,0,c2.width,c2.height);canvas=c2;data=canvas.toDataURL('image/jpeg',.58);} if(version!==articleEditorVersion || !articleEditing || articleWrite) return; $('articleEditor').focus();document.execCommand('insertHTML',false,'<img src="'+data+'" alt="">');articleDirty=true;};img.src=reader.result;};reader.readAsDataURL(file);e.target.value='';};
$('articleLink').onclick=function(){var url=prompt('Введите URL ссылки:');if(url&&/^https?:\/\//i.test(url)){ $('articleEditor').focus();document.execCommand('createLink',false,url);articleDirty=true;}else if(url)alert('Ссылка должна начинаться с http:// или https://');};
