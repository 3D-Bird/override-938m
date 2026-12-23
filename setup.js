'use strict';
// Work on a separate, stationary field until the driver starts the clock.
// In slot order the home walls are west, east, south and north.
let staging=null,matchStarts=null,layoutSerial=0;
const startWalls=['West','East','South','North'];
const startAngles=[0,pi,-pi/2,pi/2];
const startSides=[1,-1,-1,1];
// Clear the outer pieces and the corners through a full turn of the CAD.
const maxWallOffset=i=>i<2?38:40.5;
// Center offsets are signed. The two corner areas keep their existing
// positive distances so saved layouts and guest selections still load.
const centerReach=8,outerStart=34.5;
function rotationDegrees(v){
 const turn=Math.round(v)%360;
 return turn>180?turn-360:turn< -180?turn+360:turn;
}
function defaultSpot(i){
 return {side:startSides[i],offset:36,turn:0,free:false,x:0,z:0};
}
function readSpot(p,i,local){
 if(!p||![-1,0,1].includes(p.side)||!Number.isFinite(p.offset)||!Number.isFinite(p.turn)||
    Math.abs(p.turn)>180)return defaultSpot(i);
 if(p.side===0?Math.abs(p.offset)>centerReach:p.offset<outerStart||p.offset>maxWallOffset(i))return defaultSpot(i);
 const free=!!(local&&p.free&&Number.isFinite(p.x)&&Number.isFinite(p.z));
 return {side:p.side,offset:p.offset,turn:Math.round(p.turn),free,x:free?p.x:0,z:free?p.z:0};
}
// Reflect Red 2's wall controls for a south-side line run without
// overwriting its saved layout. Free coordinates stay in the field frame.
const startRail=(r,p)=>r.lineWall===0&&!p.free?0:r.id;
function spotPose(r,p){
 const i=startRail(r,p),turn=p.turn*pi/180,a=startAngles[i]+turn;
 if(p.free)return {x:clamp(p.x,-wall+hullDepth(r,a),wall-hullDepth(r,a-pi)),
  z:clamp(p.z,-wall+hullDepth(r,a-pi/2),wall-hullDepth(r,a+pi/2)),a};
 const d=wall-hullDepth(r,turn),along=p.side===0?p.offset:p.side*p.offset;
 if(i!==r.id)return {x:-d,z:-along,a};
 return {x:i<2?(i?d:-d):along,z:i<2?along:i===2?d:-d,a};
}
function placeRobots(field,spots,steps,partnerPlan){
 const partner=field.bots[2];
 if(partner){
  // Recognize the actual targets so edited copies work like the presets.
  // Reserve the diagonal for Red 1 and send its partner to the other wall.
  const line=steps?.some(p=>p.type==='pickup'&&p.x<0&&Math.abs(p.x+p.z)<1);
  const goal=steps&&field.goals.find(g=>g.c==='R'&&steps.some(p=>p.type==='goal'&&dist(g,p)<1));
  if(goal&&(line||goal.q===1))partner.lineWall=1-goal.q;
  else delete partner.lineWall;
  // Keep the stock Red 1 routine off the line when Red 2 runs it.
  if(partnerPlan?.steps.some(p=>p.type==='pickup'&&p.x<0&&Math.abs(p.x+p.z)<1))
   field.bots[0].lineWall=1-partnerPlan.wallId;
  else delete field.bots[0].lineWall;
 }
 for(const r of field.bots)Object.assign(r,spotPose(r,spots[r.id]));
}
function startConflict(field){
 for(const r of field.bots){
  const hit=o=>dist(r,o)<r.rad+o.rad+.08;
  const other=field.bots.find(b=>b.id!==r.id&&hit(b));
  const obstacle=other?label(other.id):field.goals.some(hit)?'a goal':field.loads.some(hit)?'a loader':
   field.parts.some(hit)?'a game piece':'';
  if(obstacle)return label(r.id)+' overlaps '+obstacle+'.';
  if(field.phase==='auto'&&(r.x-r.z)*(r.c==='R'?1:-1)+r.rad*Math.SQRT2>0)
   return label(r.id)+' must start on its own side for autonomous.';
 }
 return '';
}
function startKey(){return 'override-placement-'+mode}
function openPositions(resume=false){
 const field=newState(mode,!cfg.auto,practiceModels());
 let saved=matchStarts;
 if(!link&&!saved)try{saved=JSON.parse(localStorage.getItem(startKey()))}catch{}
 const spots=field.bots.map((r,i)=>readSpot(saved?.[i],i,!link));
 staging={field,spots,slot:0,round:++layoutSerial,ready:[],resume};
 staging.autonOrigin={...spots[0]};
 if(localPartner()){
  staging.partnerOrigin={...spots[2]};
  const plan=partnerForMatch();
  staging.initialPartner=plan;
  if(resume&&plan?.spot)staging.partnerStart=JSON.stringify(plan.spot);
 }
 const route=autonForMatch();
 staging.initialRoute=route;
 if(route&&!resume)spots[0]={...route.spot};
 showPositions();sendPositions();
}
function applyPositions(field){
 const spots=field.bots.map((r,i)=>readSpot(matchStarts?.[i],i,!link));
 placeRobots(field,spots,autonForMatch()?.steps,partnerForMatch());
 // The driver may have switched CAD models since the last run.
 if(startConflict(field))placeRobots(field,field.bots.map(r=>defaultSpot(r.id)));
}
function confirmPositions(){
 if(!staging||guest||startConflict(staging.field))return;
 matchStarts=staging.spots.map(p=>({...p}));
 if(!link)try{
  const saved=matchStarts.slice();
  if(staging.partnerPlan?.spot)saved[2]=staging.partnerOrigin;
  localStorage.setItem(startKey(),JSON.stringify(saved));
 }catch{}
 staging=null;
 start();
}
function backFromPositions(){
 if(!staging||guest)return;
 const {resume,round,spots,initialRoute,autonOrigin,field,initialPartner,partnerPlan,partnerOrigin}=staging;
 staging=null;
 if(resume){
  // Back cancels placement edits. A separately saved change to the
  // selected route still needs its matching start on the next restart.
  const route=autonForMatch();
  if(matchStarts&&(initialRoute?.id!==route?.id||
     route&&!sameAutonStart(field.bots[0],initialRoute.spot,route.spot)))
   matchStarts[0]={...(route?.spot||autonOrigin)};
  if(matchStarts&&JSON.stringify(initialPartner?.spot)!==JSON.stringify(partnerPlan?.spot))
   matchStarts[2]={...(partnerPlan?.spot||partnerOrigin)};
  return pause();
 }
 matchStarts=spots.map(p=>({...p}));
 if(partnerPlan?.spot)matchStarts[2]={...partnerOrigin};
 if(link){
  for(let i=1;i<4;i++)if(states[i]==='open')link.send(i,{kind:'layoutBack',round});
 }
 if(mode==='skills')return skillsSetup();
 showLoads(editingTeam==='B'?'B':'R');
}
// Only the host starts play. An open guest slot sends its own wall offset
// and heading. Never accept free coordinates, a robot ID or a model from it.
function sendPositions(){
 if(!link||!staging)return;
 const {field,spots,round,slot,ready}=staging;
 if(guest)return link.send(0,{kind:'spot',round,pose:spots[slot],ready:!!ready[slot]});
 for(let i=1;i<field.bots.length;i++)if(states[i]==='open')
  link.send(i,{kind:'layout',round,mode,slot:i,spots,ready,models:field.bots.map(r=>r.model)});
}
function positionMessage(i,msg){
 if(playing||!link)return;
 if(!guest){
  if(msg.kind!=='spot'||!staging||msg.round!==staging.round||states[i]!=='open'||!staging.field.bots[i]||i===0)return;
  staging.spots[i]=readSpot(msg.pose,i,false);staging.ready[i]=msg.ready===true;
  refreshPositions();sendPositions();return;
 }
 if(msg.kind==='layoutBack'&&staging&&staging.round===msg.round){
  staging=null;
  return show('reply','Connected','<p>Waiting for the host to start the match.</p>');
 }
 if(msg.kind!=='layout'||!Number.isInteger(msg.round)||!['1v1','2v2'].includes(msg.mode)||
    !Number.isInteger(msg.slot)||msg.slot<1||msg.slot>=(msg.mode==='1v1'?2:4)||
    !Array.isArray(msg.models)||!Array.isArray(msg.spots))return;
 const fresh=!staging||staging.round!==msg.round||staging.slot!==msg.slot||mode!==msg.mode;
 mode=msg.mode;
 const field=newState(mode,true,msg.models);
 const spots=field.bots.map((r,k)=>readSpot(msg.spots[k],k,false));
 // Avoid a delayed echo fighting a pointer drag.
 if(!fresh)spots[msg.slot]=staging.spots[msg.slot];
 staging={field,spots,slot:msg.slot,round:msg.round,ready:fresh?[]:staging.ready};
 if(fresh)showPositions();else refreshPositions();
}
function startMap(field){
 const dots={R:'#ff6475',B:'#64abff',Y:'#f9cf45',N:'#d4dbe1'};
 const ring=(x,z,r,c,stroke='#182432',w=.45)=>
  '<circle cx="'+x+'" cy="'+z+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
 let svg='<rect x="-71.5" y="-71.5" width="143" height="143" rx="2" fill="#344658" stroke="#93a5b5" stroke-width="1.3"/>';
 for(let i=-2;i<=2;i++){
  const t=i*CAD.p;
  svg+='<path d="M-70 '+t+'h140 M'+t+' -70v140" stroke="#46596a" stroke-width=".45"/>';
 }
 svg+='<path d="M-70 -70L70 70 M70 -70L-70 70 M-23.55 0L0 -23.55 23.55 0 0 23.55Z" fill="none" stroke="#a7bac6" stroke-width=".62"/>';
 for(const [x,z] of dirs)svg+='<rect x="-13" y="-71.5" width="26" height="2.8" rx="1" fill="#f6c64a" transform="rotate('+Math.atan2(x,-z)*180/pi+')"/>';
 for(const l of field.loads){
  svg+='<path d="M59 46H70V70H59Z" transform="scale('+Math.sign(l.x)+' '+Math.sign(l.z)+')" fill="'+dots[l.c]+'" opacity=".24"/>';
  svg+=ring(l.x,l.z,2.95,dots[l.c])+ring(l.x,l.z,1.65,'#223041');
 }
 for(const g of field.goals)svg+=ring(g.x,g.z,4.2,'#152230',dots[g.c],.8)+ring(g.x,g.z,2.65,dots[g.c])+
  ring(g.x,g.z,1.5,g.stack.length?dots.Y:'#273546');
 for(const v of field.parts){
  const top=v.stack.at(-1);
  if(v.angle!==null){
   svg+='<g transform="translate('+v.x+' '+v.z+') rotate('+v.angle*180/pi+')"><rect x="-3.15" y="-.96" width="3.15" height="1.92" rx=".52" fill="'+dots[top[1]]+'"/><rect y="-.96" width="3.15" height="1.92" rx=".52" fill="'+dots[top[0]]+'"/></g>';
  }else svg+=ring(v.x,v.z,1.65,isPin(top)?dots[top[0]]:'#6c8094','#e1ebf4',.45);
 }
 return svg;
}
function startMarkers(){
 const {field,slot,spots}=staging;
 let svg='';
 if(!spots[slot].free){
  const rail=startRail(field.bots[slot],spots[slot]),a=maxWallOffset(rail);
  for(const [start,end] of [[-a,-outerStart],[-centerReach,centerReach],[outerStart,a]])
   svg+='<path d="M-73.5 '+start+'V'+end+'" transform="rotate('+startAngles[rail]*180/pi+')" stroke="#67efce" stroke-width="3" stroke-linecap="round"/>';
 }
 for(const r of field.bots){
  const active=r.id===slot,fill=r.c==='R'?'#db414d':'#2677d8';
  svg+='<g transform="translate('+r.x+' '+r.z+')"><g transform="rotate('+r.a*180/pi+')">';
  if(active)svg+='<path d="M8 0L23 -6V6Z" fill="#ff9345" opacity=".21"/><path d="M9 0H23" stroke="#ffaf57" stroke-width=".6" stroke-dasharray="1 1"/>';
  svg+='<rect x="-7.3" y="-6.9" width="14.6" height="13.8" rx="2" stroke="'+(active?'#ffaf57':'#e5efff')+'" stroke-width="'+(active?1.1:.55)+'" fill="#0e1926"/>';
  for(const z of [-5.8,5.8])svg+='<path d="M-6 '+z+'h12" stroke="#96a5b3" stroke-width="1.2" stroke-dasharray="3 1.5"/>';
  svg+='<rect x="-5.9" y="-4.5" width="11.8" height="9" rx="1.3" fill="'+fill+'"/><path d="M8 -3L12 0 8 3Z" fill="'+(active?'#ffaf57':'#dce7f3')+'"/></g>';
  if(active&&editableSpot())svg+='<g data-spin="true" transform="rotate('+r.a*180/pi+') translate(12.6 0)" style="cursor:crosshair"><circle r="2.15" fill="#ff923d" stroke="#ffecd3" stroke-width=".62"/><circle r="4.5" fill="transparent"/></g>';
  const team=opponent(r.id),name=team||r.c+(r.id<2?1:2);
  svg+='<text y="1.7" text-anchor="middle" font-family="Ethnocentric, sans-serif" font-weight="800" font-size="'+(team?4.2:4.9)+'" fill="white">'+name+'</text></g>';
 }
 return svg;
}
function showPositions(){
 const {field,slot}=staging;
 const seats=field.bots.map((r,i)=>'<button data-act="spot-'+i+'" id="spotSeat'+i+'" '+(guest&&i!==slot?'disabled':'')+'><b class="'+r.c+'">'+label(i)+'</b><small id="seatState'+i+'"></small></button>').join('');
 const slider=(id,caption,min,max,step,inc)=>'<div class="placementRange" id="'+id+'Row"><label for="'+id+'">'+caption+'<output id="'+id+'Read"></output></label><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" data-increment="'+inc+'"></div>';
 show('placement',mode==='skills'?'Skills setup':mode+' setup',`
  <div class="placementGrid">
   <div class="placementField">
    <svg id="startMap" viewBox="-78 -78 156 156" role="img" aria-label="Top view of the field. Choose a robot and drag to set its start.">${startMap(field)}<g id="startGuard"></g><g id="startMarkers"></g></svg>
    <div class="fieldKey"><span><i></i>Front</span><span id="startRailKey"><i></i>Start area</span><span id="startGuardLabel">12 × 12 ft</span></div>
   </div>
   <div class="placementTools">
    ${autonPicker()}${partnerControls(true)}
    <div class="startSeats">${seats}</div>
    <div class="spotTitle"><strong id="spotName"></strong><button data-act="spot-reset" id="spotReset">Reset</button></div>
    <p id="spotNote"></p>
    ${!link?'<div class="spotPair"><button data-act="spot-wall" id="spotWall">Wall start</button><button data-act="spot-free" id="spotFree">Free placement</button></div>':''}
    <div id="spotRails">
     <div class="spotPair"><button id="spotMinus" data-act="spot-minus"></button><button id="spotCenter" data-act="spot-center">Center</button><button id="spotPlus" data-act="spot-plus"></button></div>
     ${slider('spotAlong','From center',outerStart,maxWallOffset(slot),.25,.25)}
    </div>
    ${slider('spotX','X position',-63,63,.25,1)}
    ${slider('spotZ','Z position',-63,63,.25,1)}
    <div class="placementRange">
     <div class="rotationRow">
      <label for="spotDegrees">Rotation</label><small>0° faces in</small>
      <input type="number" id="spotDegrees" min="-360" max="360" step="1" aria-label="Robot rotation in degrees"><span>°</span>
     </div>
     <input type="range" id="spotTurn" min="-180" max="180" step="1" data-increment="5" aria-label="Robot rotation">
    </div>
    <div class="spotTurnButtons"><button data-act="spot-left" id="spotLeft">↶ 90°</button><button data-act="spot-in" id="spotIn">Face in</button><button data-act="spot-right" id="spotRight">90° ↷</button></div>
   </div>
  </div>
  <div class="placementFooter">
   <button data-act="${guest?'exit':'spot-back'}">${guest?'Leave':staging.resume?'Back':'Match loads'}</button>
   <span id="spotStatus" role="status"></span>
   <button class="primary" id="spotGo" data-act="${guest?'spot-ready':link?'start':'bots'}"></button>
  </div>`,guest?null:'spot-back');
 connectAutonPicker();connectPartner();
 const map=$('startMap');
 let held=false,pivot=null;
 function move(e,first){
  const rect=map.getBoundingClientRect();
  const x=156*((e.clientX-rect.left)/rect.width-.5),z=156*((e.clientY-rect.top)/rect.height-.5);
  if(first){
   if(e.target?.closest?.('[data-spin]')&&editableSpot()){
    const r=staging.field.bots[staging.slot];
    pivot={x:r.x,z:r.z};return;
   }
   const hit=nearest(staging.field.bots,{x,z},()=>true,10);
   if(hit&&(!guest||hit.id===staging.slot)){staging.slot=hit.id;refreshPositions();return}
  }
  if(!editableSpot())return;
  const i=staging.slot,p=staging.spots[i],rail=startRail(staging.field.bots[i],p);
  if(pivot){
   if(dist(pivot,{x,z})<3)return;
   p.turn=rotationDegrees((Math.atan2(z-pivot.z,x-pivot.x)-startAngles[rail])*180/pi);
  }else if(p.free){p.x=Math.round(x*4)/4;p.z=Math.round(z*4)/4}
  else{
   const t=Math.round((i!==rail?-z:i<2?z:x)*4)/4;
   p.side=Math.abs(t)<(centerReach+outerStart)/2?0:Math.sign(t);
   p.offset=p.side===0?clamp(t,-centerReach,centerReach):clamp(Math.abs(t),outerStart,maxWallOffset(rail));
  }
  changeSpot();
 }
 map.onpointerdown=e=>{held=true;map.setPointerCapture(e.pointerId);move(e,true)};
 map.onpointermove=e=>{if(held)move(e,false)};
 map.onlostpointercapture=map.onpointercancel=map.onpointerup=()=>{held=false;pivot=null};
 const degrees=$('spotDegrees');
 degrees.oninput=()=>{
  if(!editableSpot()||!degrees.value||!Number.isFinite(Number(degrees.value)))return;
  staging.spots[staging.slot].turn=rotationDegrees(Number(degrees.value));changeSpot();
 };
 degrees.onblur=()=>{if(staging)degrees.value=staging.spots[staging.slot].turn};
 degrees.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();degrees.blur()}};
 for(const [id,key] of [['spotX','x'],['spotZ','z'],['spotAlong','offset'],['spotTurn','turn']]){
  $(id).oninput=e=>{
   if(!editableSpot())return;
   staging.spots[staging.slot][key]=Number(e.target.value);changeSpot();
  };
 }
 refreshPositions();
}
function editableSpot(){
 return !link||guest||states[staging.slot]!=='open'||staging.slot===0;
}
function changeSpot(){
 staging.ready[staging.slot]=false;
 refreshPositions();sendPositions();
}
function refreshPositions(){
 syncPartnerStart(staging);
 const {field,spots,slot:i,ready}=staging,p=spots[i],r=field.bots[i];
 const route=autonForMatch();
 placeRobots(field,spots,route?.steps,staging.partnerPlan);
 const rail=startRail(r,p);
 if(p.free){p.x=r.x;p.z=r.z}
 const edit=editableSpot(),conflict=startConflict(field);
 const active=(id,b)=>$(id).setAttribute('aria-pressed',String(b));
 for(const b of field.bots){
  active('spotSeat'+b.id,b.id===i);
  const who=guest?b.id===i?'You':'':!b.id?'You':states[b.id]==='open'?ready[b.id]?'Ready':'Guest':'Bot';
  $('seatState'+b.id).textContent=opponent(b.id)||who;
 }
 $('startMarkers').innerHTML=startMarkers();
 $('spotName').textContent=opponent(i)?opponent(i)+' · '+rivalModelName(r.model):robotName(r.model);
 $('spotNote').textContent=!edit?'This driver controls their own start.':p.free?
  'Drag the robot anywhere for practice. Drag the orange dot to rotate.':startWalls[rail]+' wall. Drag the robot along a green section and the orange dot to rotate.';
 if(!link){active('spotFree',p.free);active('spotWall',!p.free)}
 $('spotMinus').textContent=i!==rail?'Lower':i<2?'Upper':'Left';$('spotPlus').textContent=i!==rail?'Upper':i<2?'Lower':'Right';
 active('spotMinus',p.side<0);active('spotCenter',p.side===0);active('spotPlus',p.side>0);
 $('spotRails').hidden=$('startRailKey').hidden=p.free;
 $('spotXRow').hidden=$('spotZRow').hidden=!p.free;
 $('spotAlong').min=p.side===0?-centerReach:outerStart;
 $('spotAlong').max=p.side===0?centerReach:maxWallOffset(rail);
 $('spotTurn').value=p.turn;
 if(document.activeElement!==$('spotDegrees'))$('spotDegrees').value=p.turn;
 for(const [id,value] of [['spotX',r.x],['spotZ',r.z],['spotAlong',p.offset]]){
  $(id).disabled=!edit;$(id).value=value;
  $(id+'Read').textContent=Number(value.toFixed(2))+' in';
 }
 for(const id of ['spotMinus','spotCenter','spotPlus','spotLeft','spotRight','spotIn','spotReset','spotTurn','spotDegrees'])$(id).disabled=!edit;
 $('spotStatus').textContent=conflict||(guest?(ready[i]?'Waiting for host':'Adjust your start before kickoff.'):
  link?'Guests set their own starts.':mode==='skills'?loadPlan.skills.rows.length+' match loads':cfg.auto?'15 s autonomous':'Driver control');
 $('spotStatus').className=conflict?'R':'';
 if(!conflict&&route&&!sameAutonStart(field.bots[0],spots[0],route.spot))
  $('spotStatus').textContent='Custom start. Reset Red 1 to restore the route start.';
 if(!conflict&&staging.partnerPlan?.spot&&!sameAutonStart(field.bots[2],spots[2],staging.partnerPlan.spot))
  $('spotStatus').textContent='Custom start. Reset Red 2 to restore its route start.';
 if(!conflict&&staging.partnerPlan?.shared)
  $('spotStatus').textContent='Red 1 and Red 2 target the same pickup.';
 $('spotGo').textContent=guest?ready[i]?'Ready ✓':'Ready':staging.resume?'Restart':mode==='skills'?'Start Skills':'Start match';
 $('spotGo').disabled=!!conflict;
}
function spotAction(key){
 if(!staging||activePanel!=='placement')return;
 const {slot:i,field,spots}=staging,p=spots[i];
 if(key==='back')return backFromPositions();
 if(!guest&&field.bots[Number(key)]){staging.slot=Number(key);return refreshPositions()}
 if(!editableSpot())return;
 if(key==='ready'&&guest){
  staging.ready[i]=!staging.ready[i];
  refreshPositions();sendPositions();return;
 }
 if(key==='reset'){
  const plan=i===0?autonForMatch():i===2?staging.partnerPlan:null;
  spots[i]=plan?.spot?{...plan.spot}:defaultSpot(i);
 }
 if(key==='free'&&!link&&!p.free){
  const r=field.bots[i];
  Object.assign(p,{free:true,x:r.x,z:r.z,turn:rotationDegrees((r.a-startAngles[i])*180/pi)});
 }
 if(key==='wall'&&p.free){
  p.free=false;
  if(startRail(field.bots[i],p)!==i)p.turn=rotationDegrees(p.turn-90);
 }
 if(key==='center'){p.side=0;p.offset=0}
 if(key==='minus'||key==='plus'){
  if(p.side===0)p.offset=36;
  p.side=key==='minus'?-1:1;
 }
 if(key==='left'||key==='right')p.turn=rotationDegrees(p.turn+(key==='left'?-90:90));
 if(key==='in')p.turn=0;
 changeSpot();
}
