function renderLogin(msg){
  var R = $('loginRoot');
  if(fbErr && msg!=='load'){ R.innerHTML = '<h1>Нет связи с базой</h1><p class="note">'+esc(fbErr)+'</p>'; return; }
  if(msg==='load') R.innerHTML = '<p class="note">Загрузка…</p>';
  else if(msg==='access') R.innerHTML = '<h1>Нет доступа к кампании</h1><p class="note">Для этого аккаунта не назначен персонаж. Обратитесь к ГМ или войдите под другим аккаунтом.</p>';
  else if(msg==='gm') R.innerHTML = '<h1>Только для мастера</h1><p class="note">Эта страница доступна только мастеру. <a href="#lore" style="color:var(--pc)">В меню</a></p>';
  else R.innerHTML = '<h1>Вход</h1><p class="note">Вход для мастера и игроков.</p><div class="blk" style="max-width:420px"><label for="lgE">Почта</label><input id="lgE" type="email" autocomplete="username" style="width:100%"><label for="lgP">Пароль</label><input id="lgP" type="password" autocomplete="current-password" style="width:100%"><p id="lgM" class="note" role="status"></p><button class="bigY" data-a="login">Войти</button></div>';
}
function doLogin(){ fauth.signInWithEmailAndPassword($('lgE').value.trim(), $('lgP').value).catch(function(err){ $('lgM').textContent = 'Не удалось войти: '+err.message; }); }
$('loginRoot').addEventListener('click', function(e){ if(e.target.dataset.a==='login') doLogin(); });
$('loginRoot').addEventListener('keydown', function(e){ if(e.key==='Enter' && e.target.id==='lgP') doLogin(); });
$('authBox').addEventListener('click', function(e){ if(e.target.id==='logoutBtn' && fauth) fauth.signOut(); });
