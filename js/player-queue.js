function renderQueue(){
  if(!$('qList')) return;
  if(!COMBAT){
    $('qList').innerHTML=''; $('qEmpty').textContent='Мастер ещё не начал бой.'; $('qRound').textContent='—';
    qSig=''; $('qWho').innerHTML='';
    $('qPlayerStat').innerHTML=''; $('qPlayerStat').style.display='none';
    return;
  }
  $('qEmpty').textContent = ''; $('qRound').textContent = COMBAT.round;
  var cr = visibleCombatCreatures(), initCounts = {}, tiedIds = {};
  cr.forEach(function(c){ if(c.init!=='' && c.init!=null && !isNaN(+c.init)){ var k=String(+c.init)+'|'+String(c.initMod==null?0:c.initMod); initCounts[k]=(initCounts[k]||0)+1; } });
  cr.forEach(function(c){ var k=String(+c.init)+'|'+String(c.initMod==null?0:c.initMod); if(c.init!=='' && c.init!=null && !isNaN(+c.init) && initCounts[k]>1) tiedIds[c.id]=true; });
  $('qList').innerHTML = cr.map(function(c){
    var tags=getPlayerCombatTags(c);
    return '<li class="row'+(c.pc?'':' npc')+(COMBAT.turn===c.id?' current':'')+(tiedIds[c.id]?' tie':'')+'" data-qid="'+escA(c.id)+'"><span class="name">'+esc(c.name)+'<small>'+(c.pc?'игрок':'НПС')+'</small></span><b style="font-size:22px;text-align:center">'+(c.init===''?'—':esc(c.init))+'</b><div class="tags qt">'+tags.map(function(t,i){ return tagHTML(t,i,COMBAT.round,false); }).join('')+'</div></li>';
  }).join('');
  var pcs = cr.filter(function(c){ return c.pc && (isGM() || c.id==='pc-'+playerPcId()); }), sig = pcs.map(function(c){ return c.id; }).join();
  if(sig!==qSig){ qSig = sig; var cur = $('qWho').value; $('qWho').innerHTML = pcs.map(function(c){ return '<option value="'+escA(c.id)+'">'+esc(c.name)+'</option>'; }).join(''); if(cur && pcs.some(function(c){return c.id===cur;})) $('qWho').value = cur; }
  if(!isGM()){ var own=Array.isArray(PCS)?PCS.filter(function(x){return x.id===playerPcId();})[0]:null; var statBox=$('qPlayerStat'); if(statBox){ statBox.style.display=own?'block':'none'; statBox.innerHTML=own?('<h2 style="margin:0 0 12px">Твой персонаж</h2>'+statHTML({id:'pc-'+own.id,pc:true,pcId:own.id,name:own.name,hp:own.hp,used:{a:{},s:{},l:{},lock:{}}},own)) : ''; } } else if($('qPlayerStat')) $('qPlayerStat').style.display='none';
}
var lastPlayerRequestOrder=0;
function submitPlayerRequest(data){
  lastPlayerRequestOrder=Math.max(Date.now(),lastPlayerRequestOrder+1);
  return fdb.collection('playerTags').add(Object.assign({
    fightId:COMBAT.fightId,pcId:playerPcId(),by:user.email,
    createdAt:firebase.firestore.FieldValue.serverTimestamp(),clientOrder:lastPlayerRequestOrder
  },data));
}
$('qList').addEventListener('click',function(e){
  var b=e.target.closest('button[data-act="tag"]'); if(!b||!COMBAT||!fdb)return;
  var li=b.closest('[data-qid]'), c=li&&COMBAT.creatures.filter(function(x){return x.id===li.dataset.qid;})[0];
  if(!isGM() && (!c || !c.pc || c.id!=='pc-'+playerPcId()))return;
  var tag=c?getPlayerCombatTags(c)[+b.dataset.i]:null; if(!tag)return;
  var removed=tag.t;
  submitPlayerRequest({action:'remove',cid:c.id,t:removed})
    .catch(function(err){$('qEmpty').textContent='Не удалось снять состояние: '+err.message;});
});
setupAC($('qCond'), $('qCondList'), function(){ return (COMBAT && COMBAT.conditions) || STATE_LIST; }, function(){ $('qNote').focus(); });
$('qCond').addEventListener('change',function(){var d=STATE_DESCRIPTIONS[$('qCond').value];if(d)$('qNote').value=d;});
setupAC($('qNote'), $('qNoteList'), NOTES, function(){ $('qApply').click(); });
$('qApply').onclick = function(){
  var cid=$('qWho').value, t=$('qCond').value.trim(), note=$('qNote').value.trim();
  if(!COMBAT || !COMBAT.fightId || !cid || !t || !fdb || cid!=='pc-'+playerPcId()) return;
  if([...t].length>=60 || [...note].length>=200){
    $('qMsg').textContent='Состояние должно быть короче 60 символов, заметка — короче 200.';
    return;
  }
  var dv = $('qDur').value;
  submitPlayerRequest({cid:cid,t:t,note:note,dur:dv==='inf'?'inf':+dv})
    .then(function(){ $('qMsg').textContent = 'Отправлено мастеру.'; }).catch(function(err){ $('qMsg').textContent = 'Не отправилось: '+err.message; });
  $('qCond').value = ''; $('qNote').value = ''; $('qDur').value = 'inf';
};
