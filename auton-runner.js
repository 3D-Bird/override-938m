'use strict';
// The host owns the route and controller state. Only ordinary robot motion
// and field contacts cross the network, just as they do under driver control.
const autonRoutes=new WeakMap();
function attachAuton(s,robotId,steps){
 if(s.phase!=='auto'||!s.bots[robotId]||!Array.isArray(steps))return false;
 const routes=autonRoutes.get(s)||[];
 routes[robotId]={steps:steps.map(step=>({...step})),intake:0,feed:false,
  progress:{index:0,elapsed:0,done:!steps.length,skipped:[]}};
 autonRoutes.set(s,routes);
 return true;
}
function autonProgress(s,robotId){
 return autonRoutes.get(s)?.[robotId]?.progress??null;
}
function endAuton(r,plan){
 // Outstanding motion commands end at the buzzer. Keep anything already
 // gripped in the claw and let physical transfers and falling pieces settle.
 r.toggleAssist=-1;r.togglePulse=0;r.rollerPulse=0;r.liftTarget=r.lift;
 plan.input=null;
}

// Steer the differential drive toward a field point with room to brake.
// A nonzero stop distance positions the wrist or rear roller over a target.
function autonAim(r,t,stop=0,reverse=false,limit=1){
 const angle=Math.atan2(t.z-r.z,t.x-r.x)+(reverse?pi:0);
 const delta=dist(t,r)-stop,speed=topSpeed(r);
 const brake=driveBrake*speed/driveSpeed;
 const cap=Math.min(limit*speed,Math.sqrt(1.52*brake*Math.abs(delta)),7*Math.abs(delta));
 const align=clamp((Math.cos(angle-r.a)-.93)/.065,0,1);
 return [Math.cos(angle),Math.sin(angle),(reverse?-1:1)*Math.sign(delta)*align*cap/speed];
}

function autonGoal(s,r,step,m,u){
 const g=m.target??=nearest(s.goals,step,g=>legalSide(s,r,g),5);
 if(!g)return false;
 // NOV can send a staged pin straight through open jaws onto a low goal.
 // Wait for the pin to clear the shroud before starting the retreat.
 if(m.flipping){
  u.jaw=1;
  if(r.feed)return;
  m.released=m.time;m.flipping=false;
 }
 if(m.released){
  // Keep the jaws clear until the load has fallen through the socket. The
  // stack length changes in stepDrop, never in the route controller.
  u.release=true;
  if(m.time-m.released<.20)return;
  if(dist(g,r)<robotSpec(r).goalSeat+5){
   u.auton=[0,0,-.32];
   return;
  }
  if(!r.lift&&Math.hypot(r.vx,r.vz)<3)return g.stack.length>=m.expected;
  return;
 }
 if(step.flip&&isNov(r)){
  if(r.feed?.phase!=='ready'||r.cup||r.pin||!needsPin(g)||!canScore(s,r,g,1))return false;
  // The flipper releases well above the gripper. Use its actual end pose
  // to limit the drop height and align the pin with the socket.
  const lift=Math.max(0,topHeight(g)+halfPiece+.5-novFlipper(0,1-flipTravel).y);
  if(lift>robotSpec(r).liftMax)return false;
  r.liftTarget=lift;u.jaw=1;
  const reach=novFlipper(lift,1-flipTravel).x;
  u.auton=autonAim(r,g,reach,false,.8);
  if(!r.delay&&r.claw>.95&&Math.abs(r.lift-lift)<.01&&
     dist(g,gripCenter(r))<.65&&Math.hypot(r.vx,r.vz)<1&&Math.abs(r.omega)<.12){
   action(s,r,'f');m.flipping=true;m.expected=g.stack.length+1;
  }
  return;
 }
 // A NOV preload starts in the flipper. Catch it before lifting to score.
 if(isNov(r)&&!r.pin&&r.feed&&(!r.cup||!needsPin(g))){
  r.clawTarget=.12;
  if(r.feed.phase==='ready')action(s,r,'f');
  return;
 }
 const count=placement(r,g).length;
 if(!count||!canScore(s,r,g,count)||topHeight(g)>robotSpec(r).liftMax)return false;
 const top=topHeight(g),reach=Math.max(gripReach(r),robotSpec(r).goalSeat);
 r.liftTarget=Math.min(top+.35,robotSpec(r).liftMax);
 const ready=Math.abs(r.liftTarget-r.lift)<.01;
 const grip=gripCenter(r),clearance=grip.y-halfPiece-top;
 if(ready&&clearance>=0&&clearance<.7&&dist(g,grip)<.7&&
    Math.hypot(r.vx,r.vz)<1&&Math.abs(r.omega)<.12&&Math.abs(r.wristVy||0)<3){
  m.released=m.time;m.expected=g.stack.length+count;
  u.release=true;
  return;
 }
 u.auton=autonAim(r,g,ready?reach:reach+5,false,.8);
}

function autonPickup(s,r,step,m,u){
 u.intake=0;u.feed=false;
 if(!m.target){
  const p=nearest(s.parts,step,p=>legalSide(s,r,p)&&!p.air&&!p.fall,5);
  if(!p)return false;
  const flat=p.angle!==null;
  m.rearPin=isNov(r)&&flat&&isPin(p.stack[0]);
  if(hasThroughIntake(r)?!rearCompatible(r,p):
     m.rearPin?r.feed||r.pin:flat?!hasFloorFeed(r):!pickupType(r,p))return false;
  m.target=p;m.load=Number(!!r.pin)+Number(!!r.cup);
 }
 const p=m.target;
 if(!s.parts.includes(p)){
  if(m.rearPin)return r.feed?.phase==='ready'?true:r.feed?undefined:false;
  if(r.feed?.phase==='through'){u.intake=1;return}
  return Number(!!r.pin)+Number(!!r.cup)>m.load;
 }
 r.liftTarget=0;
 if(r.captureLock||r.pickupLock)return;
 const rear=m.rearPin||hasThroughIntake(r);
 const stop=rear?8.65:gripReach(r)+.3;
 const d=dist(r,p),close=d<14;
 u.auton=autonAim(r,p,r.lift>.6?stop+4:stop,rear,close?.24:.78);
 if(m.rearPin){
  u.feed=rearTarget(s,r)===p;
  return;
 }
 if(r.lift>.6||!close)return;
 if(throughTarget(s,r)===p||pickupTarget(s,r)===p||floorTarget(s,r)===p){
  if(backsForCup(r)&&pickupType(r,p)==='cup'){
   // Classic seats a cup only during an actual reverse stroke.
   if(!m.back&&d>gripReach(r)+1.6)return;
   m.back=true;u.auton=[0,0,-.13];
  }else if(jawOnly(r)&&!insidePneumatic(r,p))return;
  u.intake=1;
 }
}

function autonToggle(s,r,m,u,clear){
 const t=m.target??=nearest(s.switches,r,t=>legalSide(s,r,t),23);
 if(!t)return false;
 const [x,z]=dirs[t.q];
 if(t.c===r.c){
  // Pull away only when requested. Older routes can still hold the bar.
  if(clear&&wall-x*r.x-z*r.z<robotSpec(r).rear+1.6){
   const facingIn=x*Math.cos(r.a)+z*Math.sin(r.a)<-.9;
   u.auton=[-x,-z,facingIn?.36:0];return;
  }
  return true;
 }
 if(Math.abs(x*r.z-z*r.x)>12.8)return false;
 if(t.ram||t.delay||r.togglePulse||r.toggleAssist>=0)return;
 if(!isNov(r)){
  if(dist(r,t)>21)u.auton=autonAim(r,t,14,true,.35);
  else action(s,r,'q');
  return;
 }
 // NOV indexes the bar in reverse with real impacts. Rebuild speed for
 // each strike, including the second strike on either home wall.
 r.liftTarget=Math.min(r.liftTarget,ramLiftMax);
 if(r.lift>ramLiftMax)return;
 const gap=wall-r.rad-x*r.x-z*r.z;
 if(r.ramLock===t.q)m.striking=false;
 if(gap>=ramRunup-.5)m.striking=true;
 const aligned=x*Math.cos(r.a)+z*Math.sin(r.a)<-.997;
 u.auton=[-x,-z,aligned?(m.striking?-.72:.45):0];
}

// A result of true completes the step, false skips an impossible action
// and undefined keeps running it at 120 Hz. All movement goes via drive().
function runAutonStep(s,r,plan,step,m,u){
 switch(step.type){
  case 'drive':
   if(dist(r,step)<.45){
    if(Math.hypot(r.vx,r.vz)<4)return true;
   }else u.auton=autonAim(r,step,0,step.reverse,clamp(step.speed??100,1,100)/100);
   return;
  case 'turn':{
   const angle=step.angle*pi/180;
   if(Math.cos(angle-r.a)>.9999&&Math.abs(r.omega)<.1)return true;
   u.auton=[Math.cos(angle),Math.sin(angle),0];return;
  }
  case 'wait':if(m.time+1e-8>=step.seconds)return true;return;
  case 'intake':u.intake=plan.intake=Math.sign(step.power);return true;
  case 'feed':u.feed=plan.feed=step.power>0;return isNov(r);
  case 'lift':
   r.liftTarget=clamp(step.height,0,robotSpec(r).liftMax);
   if(step.parallel||Math.abs(r.lift-r.liftTarget)<.01)return true;
   return;
  case 'jaw':
   if(hasFixedRollers(r))return false;
   u.jaw=step.open?1:-1;
   if(step.open?r.claw>.98:r.claw<.02||r.pickupLock)return true;
   return;
  case 'score':
   if(!m.released){
    if(!r.pin&&!r.cup)return false;
    m.released=true;
   }
   u.release=true;
   if(!r.lift&&m.time>.2)return true;
   return;
  case 'flip':
  case 'cup':{
   const pin=step.type==='flip';
   if(!m.triggered){
    if(r.delay||r.feed?.phase==='through'||r.feed?.phase==='intake')return;
    if(pin?(isNov(r)?r.feed?.phase!=='ready':!r.pin):!r.cup)return false;
    action(s,r,pin?'f':'r');m.triggered=true;
   }
   if(!r.delay&&(!pin||!isNov(r)||!r.feed)&&r.wristRotation===r.wristTarget)return true;
   return;
  }
  case 'goal':return autonGoal(s,r,step,m,u);
  case 'pickup':return autonPickup(s,r,step,m,u);
  case 'toggle':return autonToggle(s,r,m,u,step.clear);
  default:return false;
 }
}
function autonStep(s,r,plan){
 const u=plan.input={auton:[0,0],intake:plan.intake,feed:plan.feed};
 const p=plan.progress,step=plan.steps[p.index];
 if(!step)return u;
 p.elapsed+=dt;
 const m=plan.motion??={time:0};
 m.time+=dt;
 let result=runAutonStep(s,r,plan,step,m,u);
 if(result===undefined&&step.type==='drive'){
  // Glancing along a goal or repeatedly pushing the midfield barrier can
  // keep the chassis moving without getting any closer to the waypoint.
  const d=dist(r,step);
  if(m.best===undefined||d<m.best-.2){m.best=d;m.improved=m.time}
  if(m.time-m.improved>1.6)result=false;
 }else if(result===undefined&&step.type!=='wait'){
  const last=m.last;
  if(!last||dist(last,r)>.45||Math.abs(last.lift-r.lift)>.5||Math.abs(last.a-r.a)>.16)
   m.last={x:r.x,z:r.z,a:r.a,lift:r.lift,time:m.time};
  if(m.time-m.last.time>1.6||m.time>6)result=false;
 }
 if(result!==undefined){
  if(!result){
   p.skipped.push(p.index);u.auton=[0,0];
   r.toggleAssist=-1;r.togglePulse=0;
   if(step.type==='lift')r.liftTarget=r.lift;
  }
  p.done=++p.index>=plan.steps.length;
  plan.motion=null;
 }
 return u;
}
