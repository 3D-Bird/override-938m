'use strict';
// Banshee and DR4B Air draw pieces into the rear, then carry them up a
// central roller bed into the scoring head. Local +X always points forward.
const rearMouth=7.35;
function rearCompatible(r,p){
 if(r.feed||p.air||p.righting||p.fall||p.y>.15)return false;
 if(p.stack.length===2)return p.angle===null&&!r.pin&&!r.cup&&!isPin(p.stack[0])&&isPin(p.stack[1]);
 return p.stack.length===1&&(isPin(p.stack[0])?!r.pin:!r.cup);
}
function rearAligned(r,p){
 const {forward,side}=inClaw(r,p);
 const along=p.angle===null?0:Math.abs(Math.cos(p.angle-r.a));
 // An end-on pin contacts the lower drum earlier than a broadside pin.
 const reach=rearMouth+2.31+along*1.27;
 return -forward>=rearMouth-.25&&-forward<=reach&&Math.abs(side)<(p.stack.length===2?1.35:1.64);
}
function throughTarget(s,r){
 if(!hasThroughIntake(r)||r.feed||r.pickupLock||r.captureLock)return null;
 return nearest(s.parts,r,p=>rearCompatible(r,p)&&legalSide(s,r,p)&&rearAligned(r,p),11.2);
}
function rearPickupHint(s,r){
 const feed=r.feed;
 if(feed){
  const name=feed.stack.length===2?'stack':isPin(feed.item)?'pin':'cup';
  if(feed.reverse)return 'Returning '+name+' to the rear';
  if(!feed.running)return 'Resume rear intake';
  return (feed.t<.62?'Feeding ':'Transferring ')+name+' to the front';
 }
 if(r.pin&&r.cup)return '';
 if(r.pickupLock)return 'Release intake before the next pickup';
 const p=throughTarget(s,r)||nearest(s.parts,r,v=>legalSide(s,r,v)&&rearCompatible(r,v),15);
 if(!p)return '';
 const {forward,side}=inClaw(r,p);
 if(forward>=0)return 'Turn the rear intake toward the piece';
 if(r.lift>.65)return 'Lower the lift to feed from the rear';
 if(Math.abs(side)>=(p.stack.length===2?1.35:1.64))return 'Center the piece behind the robot';
 return rearAligned(r,p)?'Run through intake':'Back up to the piece';
}
function beginThroughFeed(r,stack,x,z,angle=null,loader=false){
 const items=stack.slice();
 let yaw=0;
 if(angle!==null){
  // The leading end rides up the ramp. Swapping the two colors when we
  // reverse the axis preserves the physical orientation at first contact.
  yaw=Math.atan2(Math.sin(angle-r.a),Math.cos(angle-r.a));
  if(Math.abs(yaw)>pi/2){yaw-=Math.sign(yaw)*pi;items[0]=flip(items[0])}
 }
 r.feed={phase:'through',item:items[0],stack:items,t:0,x,z,yaw,flat:angle!==null,
  duration:(r.model==='banshee'?.70:.79)+(items.length===2?.075:0),loader,running:true};
 r.liftTarget=0;r.rollerPulse=0;r.seatTime=0;r.ttl=0;
}
function throughPose(r){
 const p=r.feed,t=p.t;
 // Each waypoint is the center of the bottom piece. The surface speed
 // sets the transfer time, while the rollers steer the long axis.
 const end=hasFourBar(r)?dr4bPoint(r,gripReach(r),novTravel(r)+halfPiece):
  {x:gripReach(r),y:r.lift+halfPiece,z:0};
 if(r.cup&&isPin(p.item))end.y+=nestingPitch;
 const route=[[0,p.x,p.flat?rimRadius:halfPiece,p.flat?pi/2:0],
  [.21,-5.15,3.92,1.04],[.45,-1.16,7.01,1.15],[.64,2.34,7.3,1.36],
  [.82,5.28,Math.max(5.33,end.y+.4),.64],[1,end.x,end.y,0]];
 let i=1;
 while(i<route.length-1&&t>route[i][0])i++;
 const [t0,x,y,a]=route[i-1],[t1,u,v,b]=route[i];
 const f=clamp((t-t0)/(t1-t0),0,1);
 const center=1-feedEase(clamp(t/.28,0,1));
 return {x:feedMix(x,u,f),y:feedMix(y,v,f),z:p.z*center+end.z*clamp((t-.82)/.18,0,1),
  yaw:p.yaw*center,lean:feedMix(a,b,feedEase(f))};
}
function throughDirection(r,u,rollers){
 if(u.release||u.jaw>0)return 0;
 if(r.feed?.returning||rollers<0)return -1;
 if(r.feed?.loader)return 1;
 return rollers;
}
function stepThroughFeed(s,r,u,rollers,previousId){
 const dir=throughDirection(r,u,rollers);
 const motor=r.feed?dir:rollers;
 r.feedAngle=(r.feedAngle||0)+motor*dt*2*pi*4.1;
 if(r.feed)r.rollerAngle+=(dir-rollers)*dt*2*pi*3.5;
 if(!r.feed){
  if(dir<=0||r.lift>.65||r.captureLock||r.pickupLock||u.lift>0)return;
  const p=throughTarget(s,r);
  if(!p)return;
  // The piece still belongs to the field during initial contact. A brief
  // brush or a fast sideways pass will not latch onto the roller bed.
  const {forward,side}=inClaw(r,p);
  const sweep=(p.vz-r.vz)*Math.cos(r.a)-(p.vx-r.vx)*Math.sin(r.a)-r.omega*forward;
  if(Math.abs(sweep)>16)return;
  r.guiding=p.id;
  r.seatTime=(previousId===p.id?r.seatTime||0:0)+dt;
  if(r.seatTime<(p.stack.length===2?.075:.05))return;
  beginThroughFeed(r,p.stack,forward,side,p.angle);
  s.parts.splice(s.parts.indexOf(p),1);r.guiding=0;
  return;
 }
 const p=r.feed;
 p.running=dir!==0;p.reverse=dir<0;
 if(!dir)return;
 p.t=clamp(p.t+dir*dt/p.duration,0,1);
 r.scoop=Math.sin(pi*clamp((p.t-.42)/.58,0,1));
 if(!r.pin&&!r.cup)r.clawTarget=r.model==='dr4b-air'&&p.t<.81?1:.12;
 if(p.t<=0&&dir<0){
  const pos=chassisPoint(r,Math.min(-9.72,p.x),p.flat?rimRadius:halfPiece,p.z);
  loose(s,pos.x,pos.z,p.stack,p.flat?r.a+p.yaw:null,0,r.vx-9*Math.cos(r.a),r.vz-9*Math.sin(r.a));
  bounds(s,s.parts.at(-1));
  r.feed=null;r.captureLock=.35;r.returnLock=rollers<0;r.scoop=0;r.rollerPulse=0;
  tell(r,'Returned through rear intake');
 }else if(p.t===1&&r.claw<.36){
  for(const item of p.stack)r[isPin(item)?'pin':'cup']=item;
  r.paired=!!(r.pin&&r.cup);r.pickupLock=true;r.clawTarget=.12;
  r.feed=null;r.scoop=0;r.rollerPulse=0;
  tell(r,r.paired?'Stack ready at front':r.pin?'Pin ready at front':'Cup ready at front');
 }
}

// NOV has two independent pickups. The rear rollers and flipper share
// one pin with the front claw. The host owns the pin throughout its trip.
function rearTarget(s,r){
 if(!isNov(r)||r.pin||r.feed||r.flip!==1||r.captureLock)return null;
 return nearest(s.parts,r,p=>{
  if(p.fall||p.angle===null||p.y>.12||p.stack.length!==1||!isPin(p.stack[0])||!legalSide(s,r,p))return false;
  const {forward,side}=inClaw(r,p);
  return forward<=-6.5&&forward>=-11.2&&Math.abs(side)<=2.8;
 },11.6);
}
function feedHint(r){
 if(r.feed?.phase==='intake')return 'Feeding pin to flipper';
 if(r.feed?.phase==='ready')return 'Pin staged';
 if(r.feed)return 'Flipping pin';
 return '';
}
function triggerFlipper(r){
 if(!r.feed)return tell(r,r.flip<1?'Flipper returning':'No pin staged');
 if(r.feed.phase!=='ready')return tell(r,feedHint(r));
 r.feed.phase='swing';r.feed.time=0;r.flipReturn=0;
 tell(r,'Flipping pin');
}
const feedEase=t=>t*t*(3-2*t);
const feedMix=(a,b,t)=>a+(b-a)*t;
function feedPose(r){
 const p=r.feed;
 const pose=novFlipper(novTravel(r),r.flip);
 if(p.phase==='intake'){
  // Seam locations of the two parts in the Fusion feed guide, in inches.
  const end=dr4bPoint(r,pose.x,pose.y);
  const route=[[p.x,1.57],[-6.2,1.72],[-2.451,4.788],[-1.458,5.544],[end.x,end.y]];
  const t=clamp(p.time/.52,0,1),k=3.99999*t,i=Math.floor(k);
  const [x,y]=route[i],[u,v]=route[i+1];
  const turn=feedEase(clamp(t*1.6,0,1));
  return {x:feedMix(x,u,k-i),y:feedMix(y,v,k-i),z:p.z*(1-turn)+end.z*Math.max(0,k-3),
   yaw:p.yaw*(1-turn),lean:feedMix(-pi/2,-149*pi/180,feedEase(clamp((t-.23)/.58,0,1)))};
 }
 if(p.phase==='drop'){
  const t=clamp(p.time/.10,0,1);
  return {x:feedMix(p.startX,p.endX??novReach(r.lift),t),y:p.y,z:p.startZ||0,yaw:0,lean:p.startLean*(1-t)};
 }
 return {...pose,z:0,yaw:0};
}
function receivePin(s,r,p){
 const {forward,side}=inClaw(r,p);
 // Put the trailing end at the top of the stack after the swing.
 let yaw=Math.atan2(Math.sin(p.angle-r.a-pi),Math.cos(p.angle-r.a-pi));
 const reverse=Math.abs(yaw)>pi/2;
 if(reverse)yaw-=Math.sign(yaw)*pi;
 r.feed={item:reverse?flip(p.stack[0]):p.stack[0],phase:'intake',time:0,x:forward,z:side,yaw};
 s.parts.splice(s.parts.indexOf(p),1);
 r.liftTarget=0;
 tell(r,'Feeding pin');
}
// The open intake is at 1, the front release just past vertical at -0.13.
// Both strokes ease to rest. Let the pin clear the shroud before returning,
// even when a high drop takes longer to reach the ground.
const swingTime=.32,flipTravel=1.13;
function stepFeed(s,r,u){
 if(r.flip<1&&(!r.feed||r.feed.phase==='drop'&&r.feed.time>=.12)){
  r.flipReturn=Math.min(swingTime,r.flipReturn+dt);
  r.flip=1-flipTravel*(1-feedEase(r.flipReturn/swingTime));
 }
 if(u.feed||r.feed?.phase==='intake')r.feedAngle+=dt*2*pi*4;
 if(!r.feed&&u.feed&&!r.pin){
  const pin=rearTarget(s,r);
  if(pin){
   if(r.lift>.5){tell(r,'Lower lift to feed pin');return}
   receivePin(s,r,pin);
  }
 }
 const p=r.feed;
 if(!p||p.phase==='ready')return;
 p.time+=dt;
 if(p.phase==='intake'){
  if(p.time>=.52){
   p.phase='ready';p.time=0;r.ttl=0;
  }
  return;
 }
 if(p.phase==='swing'){
  r.flip=1-flipTravel*feedEase(Math.min(1,p.time/swingTime));
  if(p.time>=swingTime){
   const lift=novTravel(r),pose=novFlipper(lift,r.flip);
   const {x,y,z}=dr4bPoint(r,pose.x,pose.y);
   const endX=dr4bPoint(r,novReach(lift),lift+3.24).x;
   Object.assign(p,{phase:'drop',time:0,startX:x,startZ:z,endX,
    startLean:pose.lean-(dr4bFrame(r)?.pitch||0),y,vy:0});
  }
  return;
 }
 const open=r.releaseHeld||r.claw>=.7;
 // While the shroud supports the pin it can be caught by the claw.
 // On clearing the open jaws transfer it to world coordinates, including
 // the downward speed already acquired within the guide.
 if(open){
  const pose=feedPose(r);
  freeAssembly(s,r,[p.item],chassisPoint(r,pose.x,pose.y,pose.z),false,p.vy+(r.wristVy||0));
  r.feed=null;r.captureLock=.48;
  return;
 }
 p.y+=dt*(p.vy-.5*gravity*dt);p.vy-=gravity*dt;
 if(r.cup&&!open&&p.y<=novTravel(r)+6.49){
  r.pin=p.item;r.paired=true;r.feed=null;r.clawTarget=.12;
  return tell(r,'Pin seated in cup');
 }
 if(!open&&!r.cup&&p.y<=novTravel(r)+3.24){
  r.pin=p.item;r.feed=null;r.clawTarget=.12;
  return tell(r,'Pin caught in claw');
 }
}
