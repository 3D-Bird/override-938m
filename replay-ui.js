'use strict';
let skillsReview=null;
function replayStamp(time){
 const ticks=Math.round(time*10);
 return Math.floor(ticks/600)+':'+String(Math.floor(ticks/10)%60).padStart(2,'0')+'.'+ticks%10;
}
function runsButton(){
 return `<button class="runsButton" data-act="runs"><i data-icon="replay"></i>Replays <span>${skillsRuns.length}/5</span></button>`;
}
function runButtons(i){
 return `<div class="runActions">
 <button data-act="watch-${i}"><i data-icon="play"></i>Replay</button>
 <button data-act="path-${i}"><i data-icon="route"></i>View path</button></div>`;
}
function runMiniature(route){
 // Same +X/+Z orientation as the overhead field. Round to a field inch,
 // dropping duplicate vertices so an idle robot adds no extra drawing.
 let previous='',line='';
 for(const p of route){
  const point=Math.round(p.x)+','+Math.round(p.z);
  if(point!==previous){line+=point+' ';previous=point}
 }
 const spot=(p,color)=>`<circle cx="${p.x}" cy="${p.z}" r="7" fill="${color}" stroke="#101c29" stroke-width="2"/>`;
 return `<svg viewBox="-74 -74 148 148" aria-hidden="true" class="runMap">
 <path d="M-70 -70L70 70M-70 70L70 -70M0 -24L24 0L0 24L-24 0Z" fill="none" stroke="#47576a" stroke-width="2"/>
 <polyline points="${line}" fill="none" stroke="#52f5d0" stroke-width="5" stroke-linejoin="round"/>
 ${spot(route[0],'#52f5d0')}${spot(route.at(-1),'#ffa15d')}</svg>`;
}
function showSkillsRuns(){
 const rows=skillsRuns.map((run,i)=>{
  const route=skillsRoute(run);
  const date=new Date(run.savedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  return `<div class="runRow">${runMiniature(route)}
   <div class="runDetail"><small>${!i?'Latest · ':''}${safe(date)}</small>
    <div><strong>${run.score} pts</strong> ${robotName(run.model)}</div>
    <span>${replayStamp(run.duration)} &nbsp;·&nbsp; ${skillsDistance(route)}</span>
   </div>${runButtons(i)}</div>`;
 }).join('');
 const about=skillsSaved?'Your last five finished runs are saved in this browser.':'Storage unavailable. New runs are available in this tab only.';
 show('runs','Skills replays',`<p>${about}</p><div id="runList">${rows||
  '<p>Finish your first Skills run to watch it here. You can also pause and choose <b>Finish Skills now</b>.</p>'}</div>`+
  btn('close',playing?'Back to results':'Back to Skills'));
}
function startReview(index,path){
 const run=skillsRuns[index];
 if(!run)return;
 const returnTo=activePanel;
 // Review in a separate scene. Do not replace a finished game or a setup
 // preview, including its selected model, camera, and custom load order.
 const camera={az,el,magnify,seat,cameraMode};
 const state=newState('skills',true,[run.model]),route=skillsRoute(run);
 skillsReview={run,route,state,returnTo,camera,path,speed:1,time:path?run.duration:0,running:!path&&run.duration>0};
 dismiss();
 $('preview').hidden=$('game').hidden=true;
 $('review').hidden=false;
 $('reviewBot').textContent=robotName(run.model);
 $('replaySeek').max=run.duration;
 $('replaySeek').disabled=$('reviewPlay').disabled=!run.duration;
 $('routeLength').textContent=skillsDistance(route);
 drag=null;
 gameCamera(1);
 refreshReview();
}
function exitReview(){
 const {camera,returnTo}=skillsReview;
 skillsReview=null;
 $('review').hidden=$('replayPath').hidden=true;
 $('preview').hidden=!previewing;$('game').hidden=!playing;
 ({az,el,magnify,seat,cameraMode}=camera);
 $('camName').textContent=cameraNames[cameraMode];
 drag=null;dirty=true;
 if(returnTo==='runs')return showSkillsRuns();
 endScreen();
}
function refreshReview(){
 const review=skillsReview;
 restoreSkillsFrame(review);
 const {time,run,running,path,speed,score}=review;
 const status=running?'Pause':time>=run.duration?'Replay':'Play';
 if($('reviewPlay').getAttribute('aria-label')!==status)$('reviewPlay').setAttribute('aria-label',status);
 if(review.lastSpeed!==speed){
  $('reviewSpeed').textContent=speed+'×';
  review.lastSpeed=speed;
 }
 if(review.lastPath!==path){
  $('reviewPath').setAttribute('aria-pressed',String(path));
  $('routeKey').hidden=$('replayPath').hidden=!path;
  review.lastPath=path;
 }
 $('replaySeek').value=time;
 const label=replayStamp(time)+' / '+replayStamp(run.duration);
 if($('reviewTime').textContent!==label)$('reviewTime').textContent=label;
 if($('reviewScore').textContent!==String(score))$('reviewScore').textContent=String(score);
 dirty=true;
}
function seekReview(time){
 skillsReview.running=false;
 skillsReview.time=clamp(time,0,skillsReview.run.duration);
 refreshReview();
}
function reviewAction(a){
 const review=skillsReview;
 if(a==='review-back')return exitReview();
 if(a==='review-camera')return gameCamera((cameraMode+1)%cameraNames.length);
 if(a==='review-play'){
  if(review.time>=review.run.duration)review.time=0;
  review.running=!review.running&&review.run.duration>0;
 }else if(a==='review-path')review.path=!review.path;
 else if(a==='review-speed')review.speed=review.speed===1?2:review.speed===2?.5:1;
 else return;
 refreshReview();
}
function stepReview(elapsed){
 const review=skillsReview;
 if(!review.running)return;
 review.time=Math.min(review.time+elapsed*review.speed,review.run.duration);
 if(review.time>=review.run.duration)review.running=false;
 refreshReview();
}
function reviewKey(e,key){
 if(e.target?.tagName==='BUTTON'&&(key===' '||key==='enter'))return;
 const action={' ':'play',c:'camera',p:'path',escape:'back'}[key];
 if(action){
  e.preventDefault();
  if(!e.repeat)reviewAction('review-'+action);
 }else if(['arrowleft','arrowright','home','end'].includes(key)){
  e.preventDefault();
  const delta=e.shiftKey?5:1;
  seekReview(key==='home'?0:key==='end'?skillsReview.run.duration:skillsReview.time+(key==='arrowleft'?-delta:delta));
 }
}
function reviewPad(tap){
 if(tap(1))return exitReview();
 if(tap(0)||tap(9))reviewAction('review-play');
 if(tap(2))reviewAction('review-path');
 if(tap(3))reviewAction('review-speed');
 if(tap(8))reviewAction('review-camera');
 if(tap(14)||tap(15))seekReview(skillsReview.time+(tap(14)?-1:1));
}
