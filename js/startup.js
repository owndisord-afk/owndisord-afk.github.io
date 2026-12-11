try{
  firebase.initializeApp(FBCFG);
  fauth = firebase.auth(); fdb = firebase.firestore();
  fauth.onAuthStateChanged(function(u){
    // Keep GM data in memory and discard this Firestore instance on account changes.
    if(user && user.uid!==u?.uid){
      forgetCombatChange();
      location.reload();
      return;
    }
    if(!user && u && Object.hasOwn(PLAYER_PC_IDS,u.uid)){
      fdb.enablePersistence({synchronizeTabs:true}).catch(function(){});
    }
    if((user && user.uid)!==(u && u.uid)){
      resetContentSession();
      resetCombatSync();
      resetEncounters();
      resetSettingsSession();
      S=load();
      if(!S.fightId) S.fightId=newFightId();
      sheetDrafts.clear();
      clearActiveSheet();
      $('npcRoot').replaceChildren();
      $('pcRoot').replaceChildren();
    }
    user = u; authReady = true; fbErr = '';
    campaignSearch.syncRole();
    sheetErrors = {};
    unsubs.forEach(function(f){ f(); }); unsubs = []; if(CAL_STATE.unsub){CAL_STATE.unsub();CAL_STATE.unsub=null;CAL_STATE.loaded=false;}
    NPCS = null; PCS = null; COMBAT = null;
    $('qMsg').textContent='';
    $('authBox').innerHTML = u ? '<span class="auth-email">'+esc(u.email||'')+'</span><button class="small" id="logoutBtn">Выйти</button>' : '';
    if(u && (isGM() || isPlayer())){
      var gm = isGM();
      if(gm){
        listen(fdb.collection('npcs'),function(sn){NPCS=docs(sn); renderEncounterPicker(); refreshAll();},function(err){
          sheetLoadError('npc')(err);
          renderEncounterPicker();
        });
        listen(fdb.collection('encounterTemplates'),receiveEncounterTemplates,encounterLoadError);
      }
      if(gm){
        listen(fdb.collection('pcs'), function(sn){ PCS = docs(sn); refreshAll(); }, sheetLoadError('pcs'));
      }else if(playerPcId()){
        listen(fdb.collection('pcs').doc(playerPcId()), function(doc){ PCS = doc.exists ? [Object.assign({id:doc.id},doc.data())] : []; refreshAll(); }, sheetLoadError('pcs'));
      }else{ PCS = []; }
      listen(fdb.collection('lore'), function(sn){ LORE = {}; sn.docs.forEach(function(d){ LORE[d.id] = d.data().text; }); seedLore(); refreshAll(); });
      if(gm){
        listen(fdb.collection('combatPlayerStates'),receiveCombatPlayerStates,function(err){
          combatSeen=false; combatStatus('Не удалось загрузить состояния героев: '+err.message);
        });
        listen(fdb.collection('combat').doc('npcLinks'),receiveCombatNpcLinks,function(err){
          combatNpcLinksError='Не удалось загрузить связи со статблоками НПС: '+err.message;
          if(combatSnapshotCount) showSharedCombat();
        });
        listen(fdb.collection('combat').doc('gmState'),receiveCombatGmState,function(err){
          combatGmStateError='Не удалось загрузить данные НПС и резерв: '+err.message;
          if(combatSnapshotCount) showSharedCombat();
        });
        listen(fdb.collection('playerTags'),mergeTags,null,{includeMetadataChanges:true});
      }else if(playerPcId()){
        listen(fdb.collection('combatPlayerStates').doc(playerPcId()),function(doc){
          playerCombatState=doc.exists?doc.data():null; renderQueue();
        },function(err){$('qMsg').textContent='Не удалось загрузить состояния: '+err.message;});
        listen(fdb.collection('playerTags').where('pcId','==',playerPcId()),mergePlayerTags);
      }
      listen(fdb.collection('combat').doc('state'), function(doc){
        COMBAT=doc.exists?doc.data()||{}:null;
        acceptCombatSettings(doc);
        if(COMBAT && COMBAT.creatures) COMBAT.creatures.forEach(function(c){ if(c.pc && c.name==='Амелия') c.name='Омела'; });
        if(gm) receiveSharedCombat(doc.exists?doc.data():null);
        renderQueue(); renderFightMini();
      },null,{includeMetadataChanges:true});
    }
    render(); route();
  });
}catch(e){ fbErr = String(e); authReady = true; }

if($('npcAdd') && typeof receiveCombatNpcLinks==='function') $('npcAdd').disabled=false;
render();
route();
