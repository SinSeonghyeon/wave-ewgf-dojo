/* ---------- boot ---------- */
function bootDojo(){
  renderAll(); if(!charCap('wave')) coachForChar(); setMode('free'); renderHistory(); updateStats();
  if(!REPLAY) bumpVisitDay();
  backendInit(); siteInit(); noticeAutoSchedule();
  world.camX = world.charX - W*0.43;
  if(!REPLAY&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol))bgmLoadTracks();
  if(REPLAY) replayBoot(); // 결정 39(replay)
  if(REPLAY || !siteRoutingEnabled()) startStage();
}
if(account && !REPLAY) accountBoot().finally(bootDojo); else bootDojo();
