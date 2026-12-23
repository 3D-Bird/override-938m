'use strict';
// Coordinates in inches, +X east, +Z toward audience. Y is elevation.
// Fixed 120 Hz rigid bodies. The roller throat, guides and sockets have custom stops.
// Seated pieces share a socket until an impact tips them clear of the lip.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const wall=70.2,dt=1/120, pi=Math.PI, dirs=[[-1,0],[0,1],[1,0],[0,-1]];
// Full throttle takes 0.65 s from rest on Classic. NOV has 50% more
// acceleration relative to its own top speed, with the same brake times.
const wheelRadius=3.25/2,driveSpeed=360/60*2*pi*wheelRadius,driveAccel=driveSpeed/.65;
// Neutral brakes the motors. An opposing stick command adds reverse torque.
const driveBrake=driveSpeed/.40,reverseBrake=driveSpeed/.26;
const isNov=r=>r?.model==='tpsmo';
const isConcept=r=>typeof conceptSpecs!=='undefined'&&typeof r?.model==='string'&&Object.hasOwn(conceptSpecs,r.model);
const mechanism=id=>id;
const hasFourBar=r=>isNov(r)||isConcept(r)&&(conceptSpecs[r.model].kind?conceptSpecs[r.model].kind==='DR4B':r.model.startsWith('dr4b-'));
const hasFixedRollers=r=>mechanism(r.model)==='banshee';
const hasSideRollers=r=>r.model==='classic'||isNov(r)||mechanism(r.model)==='dr4b-roller';
const hasFlaps=r=>mechanism(r.model)==='clawscade';
const jawOnly=r=>hasFlaps(r);
const hasThroughIntake=r=>r?.model==='banshee'||r?.model==='dr4b-air';
const hasFloorFeed=r=>isConcept(r)&&(conceptSpecs[r.model].floor??(hasFixedRollers(r)||r.model==='dr4b-air'));
const pneumatic=r=>isConcept(r)&&!conceptSpecs[r.model].motorJaw&&(hasFlaps(r)||mechanism(r.model)==='dr4b-air');
const backsForCup=r=>!isNov(r)&&!isConcept(r);
const robotSpec=r=>isNov(r)?NOV:isConcept(r)?conceptSpecs[r.model]:ROBOT;
const tire=r=>robotSpec(r).wheelRadius||wheelRadius;
// NOV's drive motors turn 36T gears against 84T wheel gears.
// Assume a blue (600 rpm) cartridge unless a team measurement replaces it.
const maxRpm=r=>isNov(r)?600*36/84:(robotSpec(r).rpm||360);
const topSpeed=r=>maxRpm(r)/60*2*pi*tire(r);
const jawControlRate=r=>isNov(r)?novJawRate:3.2;
const rollerRate=r=>isNov(r)?novClawSpeed:2*pi*3.5;
const approach=(v,target,rate)=>v+clamp(target-v,-rate*dt,rate*dt);
const home=q=>q<2?'R':'B';
const opposite=c=>c==='R'?'B':'R', colorName={R:'Red',B:'Blue',Y:'Yellow'};
const flip=p=>p.length===2?p[1]+p[0]:p==='c'?'o':'c';
const isPin=p=>!!p&&p.length===2;
// Practice estimates for the foam tiles. Drag coefficients are in 1/s,
// dry resistance in in/s². The base cup bears the load in a nested pair.
// A side-lying piece rolls across its axis and skids along it.
const pinSurface={slide:4.3,roll:3.4,axial:3.1,spin:5.2,dry:11,rollingDry:7,bounce:.17,wall:.17};
const cupSurface={slide:4.9,roll:4.4,axial:3.5,spin:5.9,dry:11,rollingDry:8,bounce:.13,wall:.13};
const pairSurface={...cupSurface,bounce:.095,wall:.10};
function pieceSurface(p){
 return p.stack.length>1?pairSurface:isPin(p.stack[0])?pinSurface:cupSurface;
}
function tileRebound(p){
 // A bounce below one step's gravitational speed cannot clear the mat.
 const up=-p.vy*pieceSurface(p).bounce;
 p.vy=up>gravity*dt?up:0;
}
const needsPin=g=>!isPin(g.stack.at(-1));
const topHeight=g=>g.h+g.stack.length*3.25;
// Both pieces move together regardless of where the claw picked them up.
function placement(r,g){
 if(r.cup&&r.pin)return needsPin(g)?[]:[r.cup,r.pin];
 const piece=needsPin(g)?r.pin:r.cup;
 return piece?[piece]:[];
}
function defaultLoads(team){
 if(team==='R'||team==='B'){
  // The extra yellow/yellow pin has no eleventh cup.
  return [...Array.from({length:10},()=>({pin:team+'Y',cup:'c'})),{pin:'YY',cup:''}];
 }
 return Array.from('RBRBRBB',color=>({cup:'c',pin:color+'Y'}));
}
function loadStock(rows,team){
 return [rows.filter(v=>v.pin.includes(team)).length,
  rows.filter(v=>v.pin&&!v.pin.includes(team)).length,rows.filter(v=>v.cup).length];
}
function loadQueue(s,team){
 return s.matchPlans?.[team]?.rows??s.queue;
}
function loaderSide(loader){
 // Left and right are viewed from the corresponding alliance station.
 return (loader.z<0)===(loader.c==='R')?'left':'right';
}
function loadIndex(s,loader){
 const side=loaderSide(loader),floating=s.matchPlans?.[loader.c]?.floating??s.floating;
 return loadQueue(s,loader.c).findIndex((row,i)=>(floating||i===0)&&(!row.side||row.side===side));
}
function roomFor(r,item){
 return item&&!r.righting&&!r.feed&&!r.captureLock&&
  !(item.pin&&r.pin)&&!(item.cup&&r.cup);
}
function requestLoad(s,r,l){
 if(s.phase!=='drive'||l.c!==r.c||l.delivery||l.rise>0||l.reset)return;
 const stock=s.stock[r.c],queue=loadQueue(s,r.c);
 let item,index;
 if(queue){
  index=loadIndex(s,l);item=queue[index];
  if(!item||!roomFor(r,item))return;
 }else{
  const pin=!r.pin&&!r.feed&&(stock[0]||stock[1])?(stock[0]?r.c+'Y':s.solo?'BY':'YY'):'';
  const cup=!r.cup&&stock[2]?'c':'';
  if(!pin&&!cup)return tell(r,'No compatible load');
  item={pin,cup};
  if(!roomFor(r,item))return;
 }
 // Reserve once. The outlet owns these pieces until the jaws close.
 if(queue)queue.splice(index,1);
 if(item.pin)stock[item.pin.includes(r.c)?0:1]--;
 if(item.cup)stock[2]--;
 l.delivery={...item,x:l.x,z:l.z,y:15,vx:0,vz:0,vy:0,rad:rimRadius,settle:0,grip:0};
}
const chuteTravel=10.4;
// A roller can pull only from the inside of its tread. Use the CAD
// wheel-stack spans, allowing the same tread flex as a floor pickup.
// A nested pair has two exposed collars but only one moving body.
function loadRollerOverlap(r,p,m){
 const four=hasFourBar(r),h=four?novTravel(r):r.lift;
 const axis=(x,y,z)=>{
  const q=four?dr4bPoint(r,x,h+y,z):{x,y:h+y,z};
  return chassisPoint(r,q.x,q.y,q.z);
 };
 let best=-Infinity;
 function test(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const x=p.x-a.x,z=p.z-a.z;
  for(let i=0;i<=(p.cup&&p.pin?1:0);i++){
   const y=halfPiece+i*nestingPitch-a.y;
   const t=clamp((dx*x+dy*y+dz*z)/(dx*dx+dy*dy+dz*dz),0,1);
   best=Math.max(best,rimRadius+m.radius+.1-Math.hypot(x-t*dx,y-t*dy,z-t*dz));
  }
 }
 if(hasFixedRollers(r)){
  // The transverse band's leading axle pitches about the grip center.
  const reach=gripReach(r),angle=wristAngle(r),arm=m.x-reach;
  const x=reach+arm*Math.cos(angle),y=halfPiece+arm*Math.sin(angle);
  test(axis(x,y,-m.z),axis(x,y,m.z));
 }else for(const z of [-m.z,m.z]){
  test(axis(m.x,four?1.98:.77,z),axis(m.x,four?5.33:7.91,z));
 }
 return best;
}
// Banshee and DR4B Air take the load through the back of the robot.
// The lower drum sees the narrow end of a pin. The upper drum meets
// its wide collar on a nested stack. Use the rendered inlet shafts.
function rearLoadContact(r,d,p){
 if(r.lift>.65)return {hint:'Lower the lift to receive the load'};
 const {forward,side}=inClaw(r,p),pair=!!(d.pin&&d.cup);
 if(forward>=0||Math.abs(side)>2.8)return {hint:'Turn the rear intake toward the chute'};
 if(Math.abs(side)>=(pair?1.35:1.64))return {hint:'Center the rear intake on the load'};
 if(-forward<rearMouth-.25)return {hint:'Ease forward slightly'};
 const touching=throughIntakeDrums.some(([x,y])=>{
  const axle=chassisPoint(r,x,y,side);
  const height=Math.abs(axle.y-halfPiece-(pair&&y>halfPiece?nestingPitch:0));
  if(height>halfPiece+.82)return false;
  // Approximate the taper between the CAD collar and end radii.
  const radius=d.cup&&(!pair||y<halfPiece)?1.16+.13*height:
   Math.max(.72,rimRadius-.54*Math.min(1,height)-.21*Math.max(0,height-1));
  return dist(p,axle)<=radius+.82+.1;
 });
 if(!touching)return {hint:'Back up to the load'};
 const powered=r.rollerDrive>0;
 if(!powered&&(Math.abs(side)>.85||-forward>rearMouth+1.05))return {hint:'Hold RT or E to feed the load'};
 const sweep=(r.vz-(d.vz||0))*Math.cos(r.a)-(r.vx-(d.vx||0))*Math.sin(r.a)+r.omega*forward;
 if(powered?Math.abs(sweep)>16:Math.hypot(r.vx,r.vz)>6||Math.abs(r.omega)>.65)return {hint:'Slow down to load'};
 return {r,rear:true,forward,side,close:true,powered};
}
// Keep the contact query read-only. Driver hints and the host both use it.
function loadContact(l,r){
 const d=l.delivery;
 if(r.releaseHeld)return {hint:'Release LB + LT to grip the load'};
 if(r.openingJaw)return {hint:'Let the claw close'};
 if(r.rollerDrive<0)return {hint:'Stop reversing the intake'};
 if(!roomFor(r,d)||r.guiding)return {hint:'Make room in the claw'};
 if(r.pickupLock)return {hint:'Release the intake before the next pickup'};
 const p=d.x==null?l:d;
 if(hasThroughIntake(r))return rearLoadContact(r,d,p);
 const grip=gripCenter(r);
 const f=Math.cos(r.a),h=Math.sin(r.a),x=p.x-grip.x,z=p.z-grip.z;
 const gap=x*f+z*h,side=z*f-x*h,off=Math.abs(side);
 const forward=gap+gripReach(r);
 if(forward<=0||off>4.5)return {hint:'Face the chute with the claw'};
 const pads=jawOnly(r)||pneumatic(r);
 const powered=!pads&&r.rollerDrive>0;
 if(Math.abs(grip.y-halfPiece)>(powered?1.8:1.1))return {hint:'Lower the claw'};
 const m=pads?null:pickupMouth(r);
 if(off>=(m?.z??.88))return {hint:'Center the load between the jaws'};
 const centered=off<.85&&Math.hypot(gap,side)<1.05;
 const overlap=pads?0:loadRollerOverlap(r,p,m);
 const close=centered||powered&&forward<=pickupRange(r);
 if(gap<-.48)return {hint:'Back up slightly'};
 if((pads&&!centered)||overlap<0){
  return {close,hint:close&&r.claw>.15?'Closing the claw':'Ease forward to the load'};
 }
 if(!powered&&!centered)return {hint:'Hold RT or E to pull in the load'};
 const vx=r.vx-r.omega*(p.z-r.z)+(r.wristVx||0)-(d.vx||0);
 const vz=r.vz+r.omega*(p.x-r.x)+(r.wristVz||0)-(d.vz||0);
 const hint=!powered&&Math.hypot(vx,vz)>6?'Slow down to grip':'';
 return {r,m,overlap,gap,side,closing:vx*f+vz*h,sweep:vz*f-vx*h,powered,close:true,hint};
}
function chuteHint(l,r){
 const d=l.delivery;
 if(!d)return l.reset?'Back away to reset the chute':'Lowering chute';
 if(d.y>0)return 'Load falling';
 if(l.rise<chuteTravel)return 'Chute lifting';
 return loadContact(l,r).hint||'';
}
function stepLoadContact(s,l,nearby){
 const d=l.delivery;
 d.x??=l.x;d.z??=l.z;d.vx??=0;d.vz??=0;d.rad??=rimRadius;
 // A second robot cannot finish the first one's grip time.
 let hit;
 for(const r of nearby){
  const c=loadContact(l,r);
  if(c.close)r.clawTarget=.12;
  if(c.r&&(!hit||r.id===d.robot))hit=c;
 }
 const pair=!!(d.pin&&d.cup);
 const gripTime=hit?.powered ? (pair ? .075 : .05) : .13;
 if(!hit||d.robot!==hit.r.id)d.grip=0;
 d.robot=hit?.r.id;
 if(hit?.rear){
  const {r,forward,side}=hit;
  d.grip+=dt;
  if(d.grip>=gripTime&&r.claw<.38){
   beginThroughFeed(r,[d.cup,d.pin].filter(Boolean),forward,side,null,true);
   l.delivery=null;l.reset=true;
  }
  return;
 }
 if(hit){
  const {r,m,overlap,gap,side,closing,sweep,powered}=hit;
  if(m&&(powered||d.vx||d.vz)){
   const [a,b]=powered?rollerPull(r,pair,m,overlap,gap,side,closing,sweep):[0,0];
   // The back of the claw stops a coasting load even after power is
   // cut. Resolve existing penetration without adding launch speed.
   const along=Math.max(a,closing-Math.max(0,gap)/dt);
   const f=Math.cos(r.a),h=Math.sin(r.a);
   if(gap<0){d.x-=gap*f;d.z-=gap*h}
   d.vx+=along*f-b*h;d.vz+=along*h+b*f;
  }
  // A centered load can still be pinched without running the intake.
  // A moving one must settle in the throat before it changes ownership.
  const seated=r.claw<.38&&Math.hypot(closing,sweep)<(powered?8:6)&&
   (!powered||Math.abs(gap)<.46&&Math.abs(side)<.42);
  d.grip=seated?d.grip+dt:0;
  if(d.grip>=gripTime){
   if(d.pin)r.pin=d.pin;
   if(d.cup)r.cup=d.cup;
   r.paired=!!(r.pin&&r.cup);r.pickupLock=true;
   l.delivery=null;l.reset=true;
   return tell(r,'Load secured');
  }
 }
 moveExposedLoad(s,l,hit);
}
function moveExposedLoad(s,l,hit){
 const d=l.delivery;
 // Coast to rest on the foam after a miss. A load pulled completely
 // clear and abandoned becomes a field assembly, never a second load.
 if(!hit?.powered){
  const speed=Math.hypot(d.vx,d.vz);
  const drag=speed?Math.max(0,1-68*dt/speed):0;
  d.vx*=drag;d.vz*=drag;
 }
 d.x+=d.vx*dt;d.z+=d.vz*dt;
 bounds(s,d);
 if(!hit&&dist(d,l)>l.rad+rimRadius){
  loose(s,d.x,d.z,[d.cup,d.pin].filter(Boolean),null,0,d.vx,d.vz);
  l.delivery=null;l.reset=true;
 }
}
function dropLoad(d){
 d.vy-=gravity*dt;
 d.y=Math.max(0,d.y+d.vy*dt);
 if(!d.y)d.vy=0;
}
function stepChutes(s){
 if(s.phase!=='drive')return;
 for(const l of s.loads){
  const nearby=s.bots.filter(r=>r.c===l.c&&dist(r,l)<=19);
  if(l.reset&&!s.bots.some(r=>dist(r,l)<21))l.reset=false;
  if(!l.delivery){
   if(!l.reset)l.rise=Math.max(0,l.rise-24*dt);
   if(s.queue&&nearby.length)requestLoad(s,nearby[0],l);
  }
  const d=l.delivery;
  if(!d)continue;
  if(d.y>0){dropLoad(d);continue}
  if((d.settle+=dt)<.12)continue;
  l.rise=Math.min(chuteTravel,l.rise+26*dt);
  if(l.rise<chuteTravel)continue;
  stepLoadContact(s,l,nearby);
 }
}
const staticBody=(x,z,rad)=>({x,z,rad,inv:0,vx:0,vz:0});
// Pin strings are ordered top first after placement. The rearward flipper
// holds the preload upside down until the forward stroke turns it over.
function startingLoad(model,alliance){
 if(hasThroughIntake({model}))return {pin:alliance+'Y',feed:null,feedAngle:0,scoop:0};
 if(model!=='tpsmo')return {pin:alliance+'Y'};
 return {pin:'',feed:{item:'Y'+alliance,phase:'ready',time:0},
  flip:1,flipReturn:0,feedAngle:0,righting:0,ramLock:-1,ramRun:false};
}
const innerPinOffset=4.63502;
function newState(mode,skip=false,models=[],plans={}){
 const {p,outer,lx,lz,triplet,pinOffset}=CAD,test=mode==='test',solo=mode==='skills'||test;
 const s={mode,solo,phase:solo||skip?'drive':'auto',time:test?0:solo?60:skip?105:15,elapsed:0,bonus:{R:0,B:0},goals:[],bots:[],parts:[],switches:[],loads:[],stock:{R:solo?[3,4,7]:[10,1,10],B:[10,1,10]},paused:false};
 for(let q=0;q<4;q++){
  const [x,z]=dirs[q],side=home(q);
  s.switches.push({x:x*wall,z:z*wall,q,c:'Y',delay:0,travel:0,drive:0,ram:false});
  s.loads.push({...staticBody(q<2?-lx:lx,q%2?lz:-lz,2.1),chute:q,rise:0,c:side});
  for(let j of [-1,1]){
   let neutral=(q%2===0?j===-1:j===1);
   if(q>=2)neutral=!neutral;
   s.goals.push({...staticBody(outer*x+p*j*Math.abs(z),outer*z+p*j*Math.abs(x),3.9),q,c:neutral?'N':side,h:neutral?5.77:3.25,stack:neutral&&!solo?['YY']:[]});
   for(let k=0;k<3;k++)loose(s,CAD.wall*x+triplet[k]*j*Math.abs(z),CAD.wall*z+triplet[k]*j*Math.abs(x),k===1?['o','YY']:['o']);
  }
  loose(s,x*p,z*p,['c',q<2?'RB':'BR']);
 }
 s.goals.push({...staticBody(0,0,3.9),q:4,c:'N',h:8.77,stack:solo?[]:['YY']});
 for(let v of [p,-p,outer,-outer]){
  loose(s,v,-v,['c','YY']);loose(s,v,v,['c']);
  for(let [x,z] of dirs){
   const d=Math.abs(v)===outer?pinOffset:innerPinOffset;
   loose(s,v+x*d,v+z*d,[x-z>0?'BY':'RY'],Math.atan2(z,x));
  }
 }
 for(let i=0;i<(solo?1:mode==='1v1'?2:4);i++){
  const k=i%2?-1:1,c=k===1?'R':'B',second=i>=2;
  const model=models[i]==='tpsmo'||isConcept({model:models[i]})?models[i]:'classic';
  const rad=robotSpec({model}).radius;
  const setback=wall-hullDepth({model,rad},0);
  let x=second?-k*36:-k*setback,z=second?k*setback:k*36;
  s.bots.push({model,...startingLoad(model,c),x:test?-wall+rad:x,z:test?0:z,vx:0,vz:0,rad,inv:1,a:second?-k*pi/2:i===0?0:pi,omega:0,id:i,c,cup:'',paired:false,delay:0,note:'',ttl:0,ai:false,
   lift:0,liftTarget:0,claw:.12,clawTarget:.12,releaseHeld:false,rollerMotor:0,toggleMotor:0,
   pitch:0,roll:0,rise:0,shiftX:0,shiftZ:0,landCount:0,balance:0,peakTilt:0,
   wheelL:0,wheelR:0,rollerAngle:0,toggleAngle:0,rollerPulse:0,togglePulse:0,toggleContact:-1,
   toggleAssist:-1,assistTime:0,captureLock:0,backing:false,readyCup:0,pickupLock:false});
 }
 // Restart from a fresh copy. Both teammates draw from the same supply.
 if(!test){
  if(!solo)s.matchPlans={};
  for(const team of solo?['R']:['R','B']){
   const key=solo?'skills':team,plan=plans[key];
   const rows=plan?plan.rows.map(row=>({...row})):defaultLoads(key);
   const floating=!!plan?.floating;
   if(solo){s.queue=rows;s.floating=floating}
   else s.matchPlans[team]={rows,floating};
   s.stock[team]=loadStock(rows,team);
  }
 }
 return s;
}
function loose(s,x,z,stack,angle=null,y=0,vx=0,vz=0){
 s.partSerial=(s.partSerial||0)+1;
 s.parts.push({id:s.partSerial,x,z,y,vx,vz,vy:0,stack,angle,rad:angle===null?1.57:2.35,inv:18,spin:0});
}
function nearest(array,r,filter=()=>true,max=Infinity){
 let best=null;
 for(let a of array){const d=dist(a,r);if(d<=max&&filter(a)){best=a;max=d}}
 return best;
}
function legalSide(s,r,o){return s.phase!=='auto'||(o.x-o.z)*(r.c==='R'?1:-1)<.01}
function targets(s,r){
 let goal=nearest(s.goals,r,g=>legalSide(s,r,g),18);
 let part=hasThroughIntake(r)?throughTarget(s,r):pickupTarget(s,r)||(isNov(r)?tippedCupTarget(s,r)||rearTarget(s,r):hasFloorFeed(r)?floorTarget(s,r):null);
 let sw=nearest(s.switches,r,t=>legalSide(s,r,t)&&Math.min(Math.abs(t.x-r.x),Math.abs(t.z-r.z))<17,22);
 let load=nearest(s.loads,r,l=>l.c===r.c,19);
 return {goal,part,sw,load};
}
function tell(r,n){r.note=n;r.ttl=1.4}
// Express a field point in the local frame of the front claw.
function inClaw(r,p){
 const x=p.x-r.x,z=p.z-r.z,f=Math.cos(r.a),h=Math.sin(r.a);
 return {forward:x*f+z*h,side:z*f-x*h};
}
// The guide is a chassis contact. The held part always follows the CAD wrist.
function onGoal(r,g){
 const {forward,side}=inClaw(r,g);
 return Math.abs(forward-robotSpec(r).goalSeat)<.16&&Math.abs(side)<.16;
}
function gripReach(r){
 const spec=robotSpec(r);
 return spec.reach+(hasFourBar(r)?novReach(novTravel(r))-NOV.reach:0);
}
function gripCenter(r){
 const x=gripReach(r),y=3.24+(hasFourBar(r)?novTravel(r):r.lift);
 const grip=hasFourBar(r)?dr4bPoint(r,x,y):{x,y,z:0};
 return chassisPoint(r,grip.x,grip.y,grip.z);
}
// angle is null for upright objects. Zero is a pin lying along the X axis.
// One grip takes the entire upright object. Never peel a pin from a cup.
function pickupType(r,p){
 if(p.air||r.righting||p.angle!==null||p.y>.15)return '';
 if(r.feed&&(p.stack.length>1||isPin(p.stack[0])))return '';
 if(p.stack.length===2&&!isPin(p.stack[0])&&isPin(p.stack[1]))return !r.pin&&!r.cup?'stack':'';
 if(p.stack.length!==1)return '';
 return isPin(p.stack[0])?(r.pin?'':'pin'):(r.cup?'':'cup');
}
// Front roller axes follow the same hinges as the rendered CAD. Banshee
// has transverse bands. The angled pneumatic wrist feeds across its tips.
// Tire compliance, feed traction and closure time are practice estimates.
function pickupMouth(r){
 const reach=gripReach(r);
 if(hasFixedRollers(r))return {x:reach+2.28,z:1.29,depth:3.1,radius:.87};
 if(hasFloorFeed(r))return {x:reach+1.32,z:1.18,depth:2.7,radius:.71};
 const four=hasFourBar(r),spec=four?NOV:ROBOT;
 const angle=four?novJawAngle(r.claw):r.claw*.56;
 const a=spec.rollerX-spec.hinge,b=spec.rollerZ-spec.hingeOffset;
 const c=Math.cos(angle),h=Math.sin(angle);
 return {x:reach-spec.reach+spec.hinge+c*a-h*b,z:spec.hingeOffset+h*a+c*b,radius:1};
}
// This is only the distance at which to begin closing the jaws. The
// roller surfaces must make contact before they can accelerate a piece.
const pickupRange=r=>gripReach(r)+(jawOnly(r)?1.1:
 hasFloorFeed(r)?pickupMouth(r).depth:hasFourBar(r)?2.61:3.38);
function alignedForPickup(r,p){
 if(hasThroughIntake(r))return rearAligned(r,p);
 const {forward,side}=inClaw(r,p);
 return forward>0&&Math.abs(side)<(jawOnly(r)?.88:pickupMouth(r).z);
}
function pickupTarget(s,r){
 if(hasThroughIntake(r))return throughTarget(s,r);
 return nearest(s.parts,r,p=>legalSide(s,r,p)&&pickupType(r,p)&&alignedForPickup(r,p),pickupRange(r));
}
function pickupHint(s,r){
 if(hasThroughIntake(r))return rearPickupHint(s,r);
 if(hasFloorFeed(r)){
  const p=floorTarget(s,r);
  if(p&&(r.righting||!pickupTarget(s,r))){
   if(r.lift>=.7)return 'Lower the lift for the floor intake';
   return (r.righting?'Keep intaking to lift the ':'Intake the tipped ')+(isPin(p.stack[0])?'pin':'cup');
  }
 }
 if(isNov(r)){
  if(r.righting)return 'Pull cup upright';
  if(tippedCupTarget(s,r)&&!pickupTarget(s,r))return r.lift>.65?'Lower the lift to right the cup':'Pull cup upright';
  if(r.feed?.phase==='ready'&&pickupTarget(s,r))return r.lift>1.8?'Lower the lift to pick up':'Intake the upright cup';
  if(r.feed)return feedHint(r);
  if(rearTarget(s,r))return 'Run rear intake';
 }
 if(r.cup&&r.pin)return '';
 let p=pickupTarget(s,r);
 if(!p){
  p=nearest(s.parts,r,v=>legalSide(s,r,v)&&pickupType(r,v),15);
  if(!p){
   if((r.pin||r.cup)&&nearest(s.parts,r,v=>v.angle===null&&v.stack.length===2,12))return 'Empty the claw to take the whole stack';
   const tipped=nearest(s.parts,r,v=>v.angle!==null&&!v.fall&&!v.righting,12.5);
   if(!tipped)return '';
   if(hasFloorFeed(r))return 'Center the tipped piece in the intake';
   if(!isNov(r))return 'Tipped pieces cannot be picked up';
   if(isPin(tipped.stack[0]))return 'Line up the rear intake with a tipped pin';
   return r.cup||r.pin?'Empty the claw to right a cup':'Center the tipped cup between the front rollers';
  }
  if(!alignedForPickup(r,p))return hasFloorFeed(r)?'Center the piece in the intake':'Center the piece between the jaws';
  return 'Drive closer to the '+pickupType(r,p);
 }
 if(r.lift>1.8)return 'Lower the lift to pick up';
 if(r.pickupLock)return 'Stop the intake before the next pickup';
 if(jawOnly(r))return insidePneumatic(r,p)?(pneumatic(r)?'Close the pneumatic claw':'Close the motorized claw'):'Center the piece between the jaws';
 if(pickupType(r,p)==='stack')return 'Intake the upright stack';
 if(pickupType(r,p)==='pin')return 'Intake the upright pin';
 if(!backsForCup(r))return 'Intake the upright cup';
 if(r.backing&&r.readyCup!==p.id)return 'Stop, center the cup, then reverse with intake';
 return 'Back up while running intake';
}
function insidePneumatic(r,p){
 const {forward,side}=inClaw(r,p);
 return Math.abs(forward-gripReach(r))<1.1&&Math.abs(side)<.88;
}
// Surface speed and traction are shared by loose and match-loaded pieces.
// Return the bounded change in velocity in the claw's local frame.
function rollerPull(r,pair,m,overlap,gap,side,closing,sweep){
 const edge=clamp(Math.abs(side)/m.z,0,1);
 const speed=rollerRate(r)*m.radius;
 const traction=(pair?285:390)*clamp(.32+overlap*2,.32,1)*(1-.48*edge);
 const a=closing-clamp(15*gap,-speed,speed);
 const b=sweep-clamp(17*side,-speed*.8,speed*.8);
 const gain=Math.min(1,traction*dt/(Math.hypot(a,b)||1));
 return [a*gain,b*gain];
}
// The claw flexes against a rim. Reduce only the component that rocks
// the piece, leaving the normal speed for sliding and deflection intact.
const clawTipTransfer=.72;
// Exchange a bounded planar impulse with a loose assembly. The moving
// jaw velocity includes the chassis turning about its center.
function stepRollers(s,r,u,p,previousId,passive=false){
 const {forward,side}=inClaw(r,p),off=Math.abs(side),sign=Math.sign(side)||1;
 const reach=gripReach(r),gap=forward-reach,feed=hasFloorFeed(r);
 const m=pickupMouth(r),dx=forward-m.x,dz=off-m.z;
 // A band spans its width. On a vertical claw, test the nearest round
 // roller against the rim. Allow about a tenth of an inch of tread flex.
 const radius=rimRadius+m.radius+.1;
 const overlap=feed?Math.min(m.depth-gap,m.z+.4-off):radius-Math.hypot(dx,dz);
 const c=Math.cos(r.a),h=Math.sin(r.a);
 const vx=r.vx-r.omega*(p.z-r.z)-p.vx,vz=r.vz+r.omega*(p.x-r.x)-p.vz;
 const closing=vx*c+vz*h,sweep=vz*c-vx*h;
 const inside=dz<0;
 // With no intake power, an outer tread can still sweep a rim away.
 // The guide stop handles the inside. Never pull or grip from a brush.
 if(passive&&inside)return;
 if(inside&&!u.release){
  r.clawTarget=.12;
  // The 938M motor already advances the jaws once per tick. Adding a
  // second squeeze here would exceed the direct-drive speed on contact.
  if(!feed&&!isNov(r)){
   // Centered pieces pass between open tires the longest. Blend toward
   // the existing quick squeeze as approach speed rises (inches/s).
   // A rim clear of the centerline gets no extra closure.
   const reverse=backsForCup(r)&&pickupType(r,p)==='cup';
   const squeeze=reverse?1:clamp((closing-18)/12,0,1)*Math.max(0,1-off/rimRadius);
   r.claw=approach(r.claw,.12,1.2+(6.5-1.2)*squeeze);
  }
 }
 if(overlap<0)return;
 const inv=p.inv/p.stack.length;
 function impulse(a,b){
  const ix=(a*c-b*h)/(inv+1),iz=(a*h+b*c)/(inv+1);
  p.vx+=ix*inv;p.vz+=iz*inv;
  r.vx-=ix;r.vz-=iz;
 }
 // A glancing hit at the outer edge sheds the piece to that side.
 // A fast direct impact can topple it before the jaws close. The nearer
 // the centerline, the more of the load is shared by the opposing jaw.
 const edge=clamp(off/m.z,0,1);
 const nx=Math.max(0,dx),nz=sign*edge*(inside?dz:Math.max(.3,dz));
 const length=Math.hypot(nx,nz)||1;
 const along=nx/length,across=nz/length;
 const impact=Math.max(0,closing*along+sweep*across);
 const tipSpeed=impact*clawTipTransfer;
 const limit=(p.stack.length>1?18:26)*(inside?1.75-.75*edge:1);
 if(!inside||tipSpeed>limit){
  const kick=impact*1.08;
  impulse(along*kick,across*kick);
  if(tipSpeed>limit)startFall(p,c*along-h*across,h*along+c*across,tipSpeed/limit);
  return;
 }
 r.guiding=p.id;
 // On first contact the turning tires draw the upper rim toward the
 // wrist. Even a successful pickup can rock before it seats.
 if(!feed&&!u.release&&previousId!==p.id&&gap>0&&tipSpeed>0)
  rockInClaw(p,r.a+Math.atan2(-side,-gap),tipSpeed/limit);
 // Grip rises as the soft tire compresses. Limit relative acceleration
 // as well as tread speed so a heavy pair can slip before being seated.
 impulse(...rollerPull(r,p.stack.length>1,m,overlap,gap,side,closing,sweep));
 // Contact must be continuous with the SAME piece, including after
 // snapshot restore. A first touch or a fly-by cannot latch it.
 const seated=!u.release&&!p.rock&&r.claw<.35&&Math.abs(gap)<.46&&off<.42&&Math.hypot(closing,sweep)<8;
 if(!seated){r.seatTime=0;return}
 r.seatTime=(previousId===p.id?r.seatTime||0:0)+dt;
 if(r.seatTime>=(p.stack.length>1?.075:.05))capture(s,r,p);
}
function capture(s,r,p){
 // A coasting jaw can keep closing after the driver stops the intake.
 // It cannot bypass the settling step and latch a rocking piece.
 if(p.rock)return;
 const field=pickupType(r,p);
 if(!field||!alignedForPickup(r,p)||field==='cup'&&backsForCup(r)&&(!r.backing||r.readyCup!==p.id))return;
 const index=s.parts.indexOf(p);
 if(index<0)return;
 if(field==='stack'){
  [r.cup,r.pin]=p.stack;r.paired=true;
 }else r[field]=p.stack[0];
 r.paired=!!(r.cup&&r.pin);
 s.parts.splice(index,1);
 r.clawTarget=.12;r.rollerPulse=0;
 r.readyCup=0;r.pickupLock=true;
 if(s.mode!=='test')r.liftTarget=0;
 tell(r,field==='stack'?'Picked up cup and pin together':field==='pin'?'Picked up upright pin':'Picked up cup');
}
function canScore(s,r,g,count){
 // Planners check their own reach. A released pin can clear the wrist,
 // especially when it comes from the 938M flipper.
 return g&&legalSide(s,r,g)&&(s.solo||g.c!==opposite(r.c))&&
  !(!s.solo&&g.q===4&&s.phase==='drive'&&s.time<=10)&&topHeight(g)+count*nestingPitch<=50;
}
// Release the actual rigid assembly. Inherit translation, yaw and the
// measured velocity of the linkage relative to the chassis.
function freeAssembly(s,r,stack,center,eject=false,vy=r.wristVy||0){
 const kick=eject?(isNov(r)?rollerRate(r)*pickupMouth(r).radius:27):0;
 const vx=r.vx-r.omega*(center.z-r.z)+(r.wristVx||0)+kick*Math.cos(r.a);
 const vz=r.vz+r.omega*(center.x-r.x)+(r.wristVz||0)+kick*Math.sin(r.a);
 loose(s,center.x,center.z,stack,null,Math.max(0,center.y-halfPiece),vx,vz);
 const p=s.parts.at(-1),flex=hasFourBar(r)&&dr4bFrame(r);
 const pitch=r.pitch+(flex?.pitch||0),roll=r.roll+(flex?.roll||0);
 p.vy=vy;
 p.air={owner:r.id,lean:Math.hypot(pitch,roll),yaw:r.a+Math.atan2(-roll,-pitch)};
 // A pin can already be partway into an upright floor cup on release.
 // Catch that overlap before the general solver pushes the pair apart.
 if(!eject&&p.y>=nestingPitch-.02&&p.y<=floorLip)enterFloorCup(s,p);
}
function release(s,r,eject,keepRollers=false){
 const stack=[r.cup,r.pin].filter(Boolean);
 if(!stack.length)return;
 freeAssembly(s,r,stack,gripCenter(r),eject);
 // A cup lowered over a pin has already crossed the lip in the claw.
 // Start it inside that socket only on release. Gravity still has to
 // finish the slide, and motion or a second load can still prevent it.
 if(r.cup&&!eject){
  const p=s.parts.at(-1);
  for(let j=0;j<s.goals.length;j++){
   const g=s.goals[j],m=towerSocket(g),depth=m.y-p.y;
   if(depth<=0||depth>cupInset+.02)continue;
   // The pin already bears against the inside wall. Suppress the
   // spring's free-air velocity as more of the cup surrounds the pin.
   // Chassis translation, yaw and motion of the tower still count.
   const contact=r.cupSocket===j?clamp(depth/rimRadius,0,1):0;
   const d=dist(p,m);
   if(d>socketMouth+contact*rollerPlay+.01)continue;
   if(contact){
    p.vx-=contact*(r.wristVx||0);p.vz-=contact*(r.wristVz||0);
    if(d>socketMouth){
     p.x=m.x+(p.x-m.x)*socketMouth/d;
     p.z=m.z+(p.z-m.z)*socketMouth/d;
    }
    p.air.lean*=1-contact;
   }
   // Ignore upward linkage bounce unless it can lift the cup clear.
   const rise=Math.max(0,p.vy-m.vy)**2/(2*gravity);
   if(rise<=depth&&canNest(s,p,g,j,m,contact*depth)){
    p.air.seat=j;p.air.top=topHeight(g);p.air.inset=depth;
   }
   break;
  }
 }
 delete r.cupSocket;
 r.cup=r.pin='';r.paired=false;r.captureLock=.48;
 r.clawTarget=1;
 if(!keepRollers)r.rollerPulse=0;
 tell(r,eject?'Ejected':'Released');
}
function releaseAndLower(s,r){
 // Drop once on the press. At the bottom the buttons control only the
 // jaws, so even a timed intake pulse keeps running on its own clock.
 if(!r.releaseHeld){
  const down=r.lift===0;
  release(s,r,false,down);
  if(!down){r.rollerPulse=0;r.captureLock=.35}
 }
 r.clawTarget=1;r.liftTarget=0;
}
// The tapered socket has a little over an inch of radial play at entry.
// These are practice estimates in inches, inches/sec and inches/sec^2.
const rimRadius=1.57,halfPiece=3.24,nestingPitch=3.25;
const socketMouth=1.08,cupInset=3,rollerPlay=.15,gravity=386,contactRadius=2*rimRadius;
// The next nesting position follows the same arc as the visible stack.
// Differentiate that arc for impact speeds. Along the side, only the
// section above the rocking joint moves; the goal base remains fixed.
function towerSocket(g,y=Infinity){
 const q=g.sway;
 if(!q)return {x:g.x,z:g.z,y:topHeight(g),vx:0,vy:0,vz:0,tilt:0,angle:0};
 const m=towerPose(g,g.stack.length),pivot=g.h+(q.from-1)*nestingPitch;
 const along=(g.stack.length-q.from+1)*nestingPitch;
 const t=clamp((y-pivot)/(m.y-pivot),0,1),speed=q.omega*(m.y-pivot)*t;
 m.x=g.x+(m.x-g.x)*t;m.z=g.z+(m.z-g.z)*t;
 m.vx=speed*Math.cos(q.angle);m.vz=speed*Math.sin(q.angle);
 m.vy=q.omega*(rimRadius*Math.cos(q.theta)-along*Math.sin(q.theta));
 return m;
}
function bounceOff(p,g,m=towerSocket(g)){
 const a=p.air,d=dist(p,m),vx=p.vx-m.vx,vz=p.vz-m.vz;
 const angle=d>.01?Math.atan2(p.z-m.z,p.x-m.x):Math.hypot(vx,vz)>.1?Math.atan2(vz,vx):p.id*2.39996323;
 const nx=Math.cos(angle),nz=Math.sin(angle);
 const impact=Math.max(0,m.vy-p.vy),normal=vx*nx+vz*nz;
 const impulse=Math.max(0,Math.max(11,.34*impact)-normal);
 // An off-center rim hit loads the opposite side. A centered vertical
 // drop, even a rejected one, has no lateral lever arm.
 if(a.seat===undefined&&d>.05){
  const lateral=Math.max(0,-normal)+impact*.38*Math.min(1,d/contactRadius);
  strikeTower(g,-nx,-nz,lateral,topHeight(g)-nestingPitch,a.owner,.47);
 }
 p.vx+=nx*impulse;p.vz+=nz*impulse;
 p.vy=m.vy+.23*impact;p.y=Math.max(p.y,m.y);
 a.yaw=angle;a.tumble=Math.min(7,1.8+impact*.045);
 delete a.seat;
}
const socketSpeed=p=>p.stack.length>1?10:14;
function canNest(s,p,g,idx,m=towerSocket(g),fallPastLip=m.y-p.y){
 const a=p.air,r=s.bots.find(bot=>bot.id===a.owner);
 if(!r||!canScore(s,r,g,p.stack.length)||isPin(p.stack[0])!==needsPin(g))return false;
 if(s.parts.some(q=>q!==p&&q.air?.seat===idx))return false;
 const head=p.stack.length>1?2.6:isPin(p.stack[0])?6:3.6;
 return socketFit(p,m,head,fallPastLip);
}
function socketFit(p,m,head,fallPastLip){
 const a=p.air;
 const lateral=Math.hypot(p.vx-m.vx,p.vz-m.vz),vy=p.vy-m.vy;
 const lean=Math.sin(a.lean),tilt=Math.sin(m.tilt);
 const mismatch=tilt?Math.hypot(lean*Math.cos(a.yaw-m.angle)-tilt,lean*Math.sin(a.yaw-m.angle)):lean;
 const offset=dist(p,m)+halfPiece*mismatch;
 // Limit energy the plastic socket can dissipate. The taller pair has
 // less margin for a lateral hit. A lone pin can also clear the flipper.
 // Remove the last fraction of a tick below the contact plane.
 const dropHead=Math.max(0,vy*vy/(2*gravity)-fallPastLip);
 const energy=dropHead/head+(lateral/socketSpeed(p))**2;
 return offset<=socketMouth+1e-8&&energy<=1;
}
// A freestanding cup can take a gentle pin drop but cannot award points.
// Goal slots are zero-based. Negative slots identify a loose cup by its
// positive part ID so a pickup or split cannot redirect the falling pin.
const floorLip=nestingPitch+halfPiece;
const floorSocket=q=>({x:q.x,z:q.z,y:floorLip,vx:q.vx,vz:q.vz,vy:0,tilt:0});
const openFloorCup=q=>q.angle===null&&!q.air&&!q.rock&&!q.righting&&!q.y&&!q.vy&&
 q.stack.length===1&&!isPin(q.stack[0]);
function enterFloorCup(s,p,overshoot=0){
 if(p.stack.length!==1||!isPin(p.stack[0])||p.vy>0||p.air.tumble)return;
 for(const q of s.parts){
  if(!openFloorCup(q)||dist(p,q)>socketMouth+1e-8)continue;
  // An unsupported rim tips at about 26 in/s. Leave stronger strikes
  // with the collision solver rather than constraining them to the cup.
  // On the first frame against the bottom stop, the finite difference
  // still includes travel from before the impact. The stop absorbs it.
  const atStop=p.y<=nestingPitch+.02;
  if(!socketFit(p,floorSocket(q),26**2/(2*gravity),atStop?p.vy**2/(2*gravity):overshoot))continue;
  if(s.parts.some(other=>other.air?.seat===-q.id))return;
  if(atStop)p.vy=0;
  p.air.seat=-q.id;
  p.air.inset=clamp(floorLip-p.y-overshoot,0,halfPiece-.01);
  return;
 }
}
// Sweep the bottom of each released body past the top of the actual pile.
// No steering forces act in free flight. Only the interior of a contacted
// socket can constrain the body as it slides through the nesting depth.
function stepDrop(s,p,oldY){
 const a=p.air;
 bounds(s,p);
 if(a.tumble){
  const before=a.lean;
  a.lean=Math.min(pi/2,before+a.tumble*dt);
  // Track the ballistic center while the lowest point of a tumbling
  // tower piece changes height relative to it.
  if(a.shed)p.y+=halfPiece*(Math.cos(before)-Math.cos(a.lean))+
   rimRadius*(Math.sin(before)-Math.sin(a.lean));
 }
 if(a.seat===undefined)for(let j=0;j<s.goals.length;j++){
  const g=s.goals[j],m=towerSocket(g,p.y+halfPiece),top=m.y,d=dist(p,m);
  // The socket is narrower than the goal's base. Widen the exclusion
  // zone as a miss reaches the tile, so it never spawns inside the base
  // and gets launched by the solver on the next tick.
  const skirt=(g.rad-rimRadius)*clamp(1-p.y/g.h,0,1);
  if(d>=contactRadius+skirt||p.y>top)continue;
  if(!a.tumble&&oldY>=top-m.vy*dt-.02&&p.vy<m.vy){
   if(canNest(s,p,g,j,m)){a.seat=j;a.top=topHeight(g)}
   else bounceOff(p,g,m);
  }else{
   // Side of a goal or an occupied post. Slide clear of its taper,
   // including on the second descent after an unsuccessful rim hit.
   const radius=contactRadius*Math.min(1,(top-p.y)/halfPiece)+skirt;
   if(d<radius){
    const nx=d?(p.x-m.x)/d:Math.cos(a.yaw),nz=d?(p.z-m.z)/d:Math.sin(a.yaw);
    p.x+=nx*(radius-d);p.z+=nz*(radius-d);
    const impulse=Math.max(0,-1.2*((p.vx-m.vx)*nx+(p.vz-m.vz)*nz));
    if(!a.shed)strikeTower(g,-nx,-nz,impulse,p.y+halfPiece,a.owner,.44);
    p.vx+=nx*impulse;p.vz+=nz*impulse;
   }
  }
  break;
 }
 if(a.seat===undefined&&oldY>=floorLip&&p.y<floorLip)enterFloorCup(s,p,floorLip-p.y);
 if(a.seat!==undefined){
  const floor=a.seat<0,r=s.bots.find(bot=>bot.id===a.owner);
  const g=floor?s.parts.find(q=>q.id===-a.seat):s.goals[a.seat];
  if(floor&&(!g||!openFloorCup(g))){
   delete a.seat;delete a.inset;return;
  }
  if(!floor&&(topHeight(g)!==a.top||!canScore(s,r,g,p.stack.length))){
   bounceOff(p,g);return;
  }
  const m=floor?floorSocket(g):towerSocket(g),depth=clamp((m.y-p.y)/halfPiece,0,1),d=dist(p,m);
  // A blow can pull the lip out from under a partly inserted load.
  // Recheck lateral motion only: gravity powers the downward slide.
  if((floor||g.sway)&&(d>socketMouth||Math.hypot(p.vx-m.vx,p.vz-m.vz)>socketSpeed(p))){
   bounceOff(p,g,m);return;
  }
  // A pre-inserted cup takes up its remaining play during the last
  // part of the slide, without jumping sideways when the claw opens.
  const travel=halfPiece-(a.inset||0);
  const clearance=socketMouth*clamp((halfPiece+p.y-m.y)/travel,0,1);
  if(d>clearance){
   p.x=m.x+(p.x-m.x)*clearance/d;p.z=m.z+(p.z-m.z)*clearance/d;
   p.vx=m.vx;p.vz=m.vz;
  }
  a.lean=Math.min(a.lean,clearance/halfPiece);
  if(m.tilt){a.lean=depth*m.tilt;a.yaw=m.angle}
  if(depth>=1){
   g.stack.push(...p.stack);s.parts.splice(s.parts.indexOf(p),1);
   if(r)tell(r,floor?'Pin in floor cup':p.stack.length===2?'Stack seated':isPin(p.stack[0])?'Pin seated':'Cup seated');
  }
  return;
 }
 // Two incompatible ends balanced exactly on the centerline can
 // otherwise stay suspended forever on the solver's spherical caps.
 if(!a.tumble&&p.y>rimRadius&&Math.abs(p.vy)<gravity*dt&&Math.abs(oldY-p.y)<.003){
  a.rest=(a.rest||0)+dt;
  if(a.rest>=.1){
   const angle=p.id*2.39996323;
   p.vx+=Math.cos(angle)*3;p.vz+=Math.sin(angle)*3;
   a.yaw=angle;a.tumble=2;
  }
 }else if(a.rest)a.rest=0;
 if(p.y<=0&&p.vy<=0){
  delete p.air;p.y=0;
  if(a.tumble||a.lean>.32){
   startFall(p,Math.cos(a.yaw),Math.sin(a.yaw),1.2);
   p.fall.theta=a.lean;
  }else tipLanding(p,-p.vy);
  tileRebound(p);
 }
}
// Classic engages its powered shaft here. NOV strikes the same 26-inch bar with its rear frame.
function rearSwitch(s,r){
 const f=Math.cos(r.a),h=Math.sin(r.a),rear=robotSpec(r).rear,x=r.x-f*rear,z=r.z-h*rear;
 return s.switches.find(t=>{
  const [a,b]=dirs[t.q];
  // Check the rear contact point, allowing a slight angle to the wall.
  return f*a+h*b<-.9&&Math.abs(a*z-b*x)<12.9&&Math.abs(70.26-a*x-b*z)<.95&&legalSide(s,r,t)
 });
}
// A ram transfers one impulse before the wall collision reflects velocity.
// Rebounding against the wall or holding reverse cannot repeat that impulse.
const ramSpeed=13.5,ramClearance=2,ramRunup=7,ramLiftMax=3;
function ramToggle(s,r,impact){
 const bar=rearSwitch(s,r);
 if(!bar||r.ramLock===bar.q)return;
 // Check actual lift travel at impact. Even a high strike needs a new
 // run-up, so lowering while pressed against the wall cannot flip it.
 r.ramLock=bar.q;
 if(r.lift>ramLiftMax||impact<ramSpeed||bar.ram||bar.delay>0)return;
 bar.ram=true;
}
// The bars on the blue half are mounted with the red and blue faces
// reversed. Motor commands are physical, travel is in color steps.
const toggleOrientation=t=>home(t.q)==='R'?1:-1;
const toggleColor=(t,steps)=>'YRB'[('YRB'.indexOf(t.c)+steps+3)%3];
function pulseToggle(s,r,t){
 if(hasFlaps(r)&&r.flapHit)return; // Let a missed stroke retract before retrying.
 const desired=s.solo?home(t.q):r.c;
 const next=toggleColor(t,toggleOrientation(t));
 if(s.mode!=='test'&&desired===t.c){tell(r,'Toggle already set');return}
 r.togglePulse=(s.mode==='test'||desired===next) ? .46 : -.46;
 r.delay=.4;
}
function action(s,r,key){
 if(key==='l'&&s.mode==='skills')return;
 if(!r||r.delay>0||s.phase==='done'||s.paused||(isNov(r)&&key==='q'))return;
 if(hasThroughIntake(r)){
  if(key==='e')return; // Continuous RT / E controls the actual belt.
  if(r.feed){
   if(key==='x'){r.feed.returning=true;return}
   if(key!=='q')return tell(r,'Finish the transfer first');
  }
 }
 let {goal:g,part:p,sw,load}=targets(s,r);
 r.delay=.17;
 if(r.righting&&(['l','f'].includes(key)||hasFloorFeed(r)&&key==='r'))return tell(r,hasFloorFeed(r)?'Finish the pickup first':'Finish righting the cup first');
 if(isNov(r)&&key==='f')return triggerFlipper(r);
 if(key==='e'){
  // A horizontal pickup needs a held command so it can be interrupted.
  if(hasFloorFeed(r)&&floorTarget(s,r)&&!pickupTarget(s,r))return;
  if(isNov(r)){
   p=pickupTarget(s,r);
   if(!p&&tippedCupTarget(s,r))return;
  }
  if(r.cup&&r.pin)return tell(r,'Gripper full');
  if(!p||r.lift>1.8)return tell(r,pickupHint(s,r)||'Move closer to a loose piece');
  r.rollerPulse=.9;
  tell(r,backsForCup(r)&&pickupType(r,p)==='cup'?'Back up while running intake':'Gripping the upright '+pickupType(r,p));
 }else if(key===' '){
  if(r.pin||r.cup)return release(s,r,false);
  if(hasFixedRollers(r))return tell(r,'No load in rollers');
  r.clawTarget=1;
  if(isNov(r)&&r.feed?.phase==='ready')return triggerFlipper(r);
  tell(r,'Gripper empty');
 }else if(key==='f'||key==='r'){
  let field=key==='f'?'pin':'cup';
  if(!r[field])return tell(r,'No '+field+' held');
  if(robotSpec(r).rotator&&!(r.cup&&r.pin)){
   if(r.wristRotation!==r.wristTarget)return tell(r,'Wrist is turning');
   r.wristTarget=r.wristTarget?0:pi;
   r.wristRotation??=0;
  }
  r[field]=flip(r[field]);tell(r,field==='pin'?colorName[r.pin[0]]+' on top':r.cup==='c'?'Clear side up':'Gray side up');
 }else if(key==='q'){
  if(!sw)return tell(r,'Approach a wall toggle');
  if(sw.delay>0)return tell(r,'Toggle settling');
  const rear=rearSwitch(s,r);
  if(rear)pulseToggle(s,r,rear);
  else if(s.mode==='test')tell(r,hasFlaps(r)?'Back the flaps up to the wall bar':'Back the toggle shaft up to the wall bar');
  else {r.toggleAssist=sw.q;r.assistTime=2.4;tell(r,'Aligning rear toggle')}
 }else if(key==='l'){
  if(!load||s.phase==='auto')return tell(r,'Use your corner loader in driver control');
  requestLoad(s,r,load);
 }else if(key==='x'){
  let field=r.pin?'pin':'cup';
  if(!r[field])return tell(r,'Gripper empty');
  release(s,r,false);
 }
}
function scores(s,awp){
 let out={R:{pins:0,yellow:0,mid:0,auto:s.bonus.R},B:{pins:0,yellow:0,mid:0,auto:s.bonus.B}};
 if(s.phase!=='auto')for(let r of s.bots)if(midpoint(r))out[r.c].mid+=8;
 for(let g of s.goals){
  let sw=s.switches[g.q],owner=sw?(sw.delay>0?'Y':sw.c):out.R.mid===out.B.mid?'Y':out.R.mid>out.B.mid?'R':'B';
  // Both goals stay neutral until the bar has settled and the robot clears it.
  if(sw&&(sw.travel||sw.ram||sw.flap||s.bots.some(r=>r.toggleContact===g.q)))owner='Y';
  const halves=awp?{R:0,B:0}:null;
  for(let i=0;i<g.stack.length;i++){
   let p=g.stack[i];if(!isPin(p))continue;
   // Pin string stores upper then lower half. Cup 'c' is clear up.
   for(let c of [(g.stack[i+1]==='c')?'':p[0],g.stack[i-1]==='c'?p[1]:'']){
    // SC8 counts each scoring half once, regardless of its point value.
    const team=c==='Y'?owner:c;
    if(halves&&(team==='R'||team==='B')&&(g.q===4||home(g.q)===team))halves[team]++;
    if(c==='Y'){
     if(owner!=='Y'&&(!s.solo||g.q===4||owner===home(g.q)))out[s.solo?'R':owner].yellow+=10;
    }else if(c&&(!s.solo||g.q===4||c===home(g.q)))out[s.solo?'R':c].pins+=5;
   }
  }
  if(halves)for(const team of ['R','B']){
   awp[team].halves+=halves[team];
   if(halves[team]>=2)awp[team].goals++;
  }
 }
 for(let t of Object.values(out))t.total=t.pins+t.yellow+t.mid+t.auto;
 return out;
}
// Override v2.2 SC8. Evaluate both qualification standards independently
// of the match bonus, once, before driver control changes the field.
function autonomousResult(s){
 const awp={R:{halves:0,goals:0},B:{halves:0,goals:0}};
 const score=scores(s,awp);
 for(const team of ['R','B']){
  const a=awp[team];
  a.perimeter=s.bots.some(r=>r.c===team&&touchesPerimeter(r));
  a.violation=!!s.autonViolations?.[team];
  a.tier=a.perimeter||a.violation?'':a.halves>=7&&a.goals>=3?'sig':
   a.halves>=6&&a.goals>=2?'normal':'';
 }
 return {R:score.R.total,B:score.B.total,awp};
}
// Local contact against the red cutout. Resolve penetration along the normal
// of the contacting face so forward travel also slides the chassis sideways.
// A miss hits the rail. No attracting force is applied from outside the pocket.
function goalContact(r,g,sum){
 const {forward,side}=inClaw(r,g),off=Math.abs(side);
 const outer=3.2;
 if(forward<=0||off>=outer)return false;
 const {goalSeat:seat,guideSlope,guideClearance:mouth}=robotSpec(r);
 const f=Math.cos(r.a),h=Math.sin(r.a),sign=Math.sign(side);
 let vx=f*r.vx+h*r.vz,vz=-h*r.vx+f*r.vz;
 // Use the local slope of the curved wing that joins the inner V to
 // the bumper. A push on either face can slide the chassis sideways.
 const throat=seat+guideSlope*Math.min(off,mouth);
 const wing=Math.max(0,(off-mouth)/(outer-mouth)),rim=Math.sqrt(sum*sum-off*off);
 const stop=throat+(rim-throat)*wing;
 const slope=wing?(rim-throat)/(outer-mouth)-off*wing/rim:guideSlope;
 const depth=stop-forward;
 if(depth<=0)return true;
 let shift=0,back=depth;
 if(!off||forward<=seat+.025&&off<.06&&vx>0){
  shift=side;back=Math.max(0,seat-forward);
  vx=Math.min(vx,0);vz=0;
 }else{
  const k=1/(1+slope*slope);
  // A light push loses more motion to tire scrub. The incoming speed
  // accounts for a coasting hit even after the driver lets off the stick.
  const pressure=clamp(Math.max(r.drivePressure||0,vx/topSpeed(r)),0,1);
  const slide=1-.25*(1-pressure);
  // On the wing, resolve penetration against the bumper first. The
  // redirected velocity moves the robot along the curve next step.
  // Turning in place can also press the inner V against the goal.
  if(!wing&&(vx>0||r.omega))shift=sign*Math.min(off,depth*slope*k);
  back=depth-slope*Math.abs(shift);
  const impulse=Math.max(0,vx-sign*slope*vz)*k;
  // The base absorbs a hard hit. Limit the redirected slide so it
  // cannot launch the claw sideways into the exposed stack.
  const lateral=vz+sign*slope*impulse;
  const friction=impulse>0&&vx>0?Math.min(slide,(3+9*pressure)/Math.max(1,sign*lateral)):1;
  vx=(vx-impulse)*friction;vz=lateral*friction;
  if(Math.abs(shift)>=off){vx=Math.min(vx,0);vz=0}
 }
 r.x-=f*back+h*shift;r.z+=f*shift-h*back;
 r.vx=f*vx-h*vz;r.vz=h*vx+f*vz;
 return true;
}
function guideContact(s,a,b){
 let dx=b.x-a.x,dz=b.z-a.z,sum=a.rad+b.rad;
 // Raised chute exposes the outlet between the front jaws.
 if(b.chute!==undefined&&b.rise>=chuteTravel&&a.inv===1){
  const {forward,side}=inClaw(a,b);
  const rear=hasThroughIntake(a);
  if(rear?forward<0:forward>0){
   // Blend from the intake recess to the outer frame as it turns or
   // lifts away. Measure the offset at the mouth so pushing the robot
   // out cannot amplify the error on the second solver pass.
   const seat=rear?rearMouth:gripReach(a);
   const offset=seat*Math.abs(side)/Math.max(.01,Math.hypot(forward,side));
   const centered=clamp((4.6-offset)/2.9,0,1);
   const lowered=clamp((5-a.lift)/4.35,0,1);
   sum-=(sum-seat)*centered*lowered;
  }
 }
 if(Math.abs(dx)>=sum||Math.abs(dz)>=sum)return;
 if(a.inv===1&&b.inv===0&&b.stack){
  const vx=a.vx,vz=a.vz;
  if(goalContact(a,b,sum)){
   const impulse=Math.hypot(vx-a.vx,vz-a.vz);
   if(impulse>0){
    noteDriveImpact(a,(vx-a.vx)/impulse,(vz-a.vz)/impulse,impulse);
    strikeTower(b,(vx-a.vx)/impulse,(vz-a.vz)/impulse,impulse,0,a.id);
   }
   return;
  }
 }
 // The roller gap is excluded from the round chassis in dynamics.js.
 let tipTransfer=1;
 if(a.inv>1){
  if(!inRollers(b,a))return;
  const {forward}=inClaw(b,a),rear=hasThroughIntake(b)&&forward<0;
  const throat=rear?rearMouth:robotSpec(b).reach-.18;
  if((rear?-forward:forward)>=throat)return;
  // The front stop can contact a piece before the motors engage. With
  // the grip above the top rim, only the rigid lower guide is pushing.
  if(!rear&&gripCenter(b).y<=a.y+2*halfPiece+(a.stack.length-1)*nestingPitch)tipTransfer=clawTipTransfer;
  dx=-Math.cos(b.a)*forward;dz=-Math.sin(b.a)*forward;sum=throat;
 }
 let d=Math.hypot(dx,dz);if(d>=sum)return;
 if(d<1e-6){dx=1;dz=0;d=1}
 const nx=dx/d,nz=dz/d,invA=a.inv>1?a.inv/a.stack.length:a.inv,inv=invA+b.inv;
 let move=(sum-d)*invA/inv,blocked=false;
 if(a.inv>1){
  // An upright piece pressed against the perimeter cannot absorb the full
  // correction. Move the guide back by the excess in this same step.
  if(a.angle===null&&!a.fall&&!a.righting)for(const axis of ['x','z']){
   const normal=axis==='x'?nx:nz;
   if(Math.abs(normal)<1e-6)continue;
   const room=wall-a.rad+a[axis]*Math.sign(normal);
   const travel=Math.max(0,room)/Math.abs(normal);
   if(travel<move){move=travel;blocked=true}
  }
  // A dropped piece may be wedged between the claw and a fixed goal.
  // Limit its permitted travel along the roller normal and transfer the
  // remaining displacement to the chassis, not into the goal's collider.
  for(const g of s.goals){
   const x=a.x-g.x,z=a.z-g.z,along=x*nx+z*nz,cross=x*nz-z*nx;
   const radius=g.rad+rimRadius;
   if(along<=0||along>radius+move||Math.abs(cross)>=radius)continue;
   move=Math.min(move,Math.max(0,along-Math.sqrt(radius*radius-cross*cross)));
  }
 }
 const back=b.inv?sum-d-move:0;
 a.x-=nx*move;a.z-=nz*move;b.x+=nx*back;b.z+=nz*back;
 let rel=(b.vx-a.vx)*nx+(b.vz-a.vz)*nz;
 if(blocked){
  // Remove only the inward part of the push. Allow sliding and backing
  // away, and preserve the initial strike for tipping a tall assembly.
  if(rel<0)tipImpact(a,b,nx,nz,-rel*tipTransfer);
  const push=Math.min(0,b.vx*nx+b.vz*nz);
  b.vx-=push*nx;b.vz-=push*nz;
  return;
 }
 if(rel>=0)return;
 if(a.inv===1&&b.inv===0){
  noteDriveImpact(a,nx,nz,-rel);
  if(b.stack)strikeTower(b,nx,nz,-rel,0,a.id);
 }
 tipImpact(a,b,nx,nz,-rel*tipTransfer);
 const j=-(a.inv>1||b.inv>1?1.18:1.03)*rel/inv;
 let t=clamp(((b.vz-a.vz)*nx-(b.vx-a.vx)*nz)/inv,-j*.22,j*.22);
 let ix=nx*j+nz*t,iz=nz*j-nx*t;
 a.vx-=invA*ix;a.vz-=invA*iz;b.vx+=b.inv*ix;b.vz+=b.inv*iz;
 if(a.inv>1)a.spin=clamp(a.spin+t*a.inv*.25,-5,5);
}
// Use the same below-wall CAD support points in setup and in play.
const classicHull=[[-8.44,6.89],[7.5,6.89],[8.23,5.66],[9.36,1.89]];
const novHull=[[-8.23,3.4],[-7.5,6.8],[-6.3,8.13],[7.5,6.8],[9.35,3.81]];
const hullFor=r=>isConcept(r)?robotSpec(r).hull:isNov(r)?novHull:classicHull;
// Project the diamond and the rotated chassis onto both sets of edge
// normals. Cache the outward faces of the mirrored CAD outline per model.
const midfieldFaces=new WeakMap();
function midpoint(r){
 const d=CAD.p,range=Math.abs(r.x)+Math.abs(r.z);
 if(range<=d)return true;
 if(range>d+20)return false;
 const hull=hullFor(r),f=Math.cos(r.a),h=Math.sin(r.a);
 let faces=midfieldFaces.get(hull);
 if(!faces){
  faces=[];
  const points=hull.flatMap(([x,z])=>[[x,z],[x,-z]]);
  for(const [x,z] of points)for(const [u,v] of points){
   const nx=v-z,nz=x-u,k=x*nx+z*nz;
   if(k>0&&points.every(([a,b])=>a*nx+b*nz<=k+1e-8))faces.push([nx,nz,k]);
  }
  midfieldFaces.set(hull,faces);
 }
 for(const [u,v,k] of faces){
  const nx=u*f-v*h,nz=u*h+v*f;
  if(-r.x*nx-r.z*nz>k+d*Math.max(Math.abs(nx),Math.abs(nz)))return false;
 }
 for(const [nx,nz] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
  const gap=r.x*nx+r.z*nz-d;
  if(gap<=0)continue;
  const u=nx*f+nz*h,v=Math.abs(nz*f-nx*h);
  if(!hull.some(([x,z])=>v*z-x*u>=gap))return false;
 }
 return true;
}
function hullDepth(r,angle){
 const shape=hullFor(r);
 const c=Math.cos(angle),h=Math.abs(Math.sin(angle));
 let depth=r.rad;
 for(const [x,z] of shape)depth=Math.max(depth,-x*c+z*h);
 return depth;
}
function wallAngle(r,n){
 return r.a-(n==='x'?(r.x>0?pi:0):(r.z>0?-pi/2:pi/2));
}
function touchesPerimeter(r){
 // Use the same rotated chassis outline as start placement, including
 // at the recessed toggle and loader stops.
 return ['x','z'].some(n=>Math.abs(r[n])+hullDepth(r,wallAngle(r,n))>=wall-1e-6);
}
function wallDepth(r,n){
 const angle=wallAngle(r,n);
 const depth=hullDepth(r,angle),rear=Math.cos(angle);
 const along=Math.abs(n==='x'?r.z:r.x);
 // At the toggle and chute allow the working end to engage. Fade the
 // recess over a half-track so crossing its edge never snaps the frame.
 const half=robotSpec(r).track/2;
 const bar=clamp((12.9+half-along)/half,0,1)*clamp((rear-.55)/.39,0,1);
 const inlet=hasThroughIntake(r)?rear:-rear;
 const chute=n==='x'?clamp((half+1.7-Math.abs(along-CAD.lz))/half,0,1)*clamp((inlet-.55)/.39,0,1):0;
 return depth-(depth-r.rad)*Math.max(bar,chute);
}
function bounds(s,a){
 const flat=a.inv>1&&a.angle!==null&&!a.fall&&!a.righting;
 for(let n of ['x','z']){
  const along=flat?Math.abs(n==='x'?Math.cos(a.angle):Math.sin(a.angle)):0;
  let extent=Math.max(a.rad,halfPiece*along);
  if(a.inv===1&&Math.abs(a[n])>wall-13)extent=wallDepth(a,n);
  const w=wall-extent;
  if(Math.abs(a[n])<=w)continue;
  let k=Math.sign(a[n]);a[n]=k*w;
  const speed=a['v'+n]*k;
  if(speed>0){
   // NOV deliberately operates a wall bar with its rear bumper.
   if(a.inv===1&&!(isNov(a)&&rearSwitch(s,a)))
    noteDriveImpact(a,n==='x'?k:0,n==='z'?k:0,speed);
   if(isNov(a)){
    a.ramRun=false;
    ramToggle(s,a,speed);
   }
   // At low speed the bumper absorbs the normal impulse without chatter.
   const rebound=a.inv>1?pieceSurface(a).wall:.12;
   a['v'+n]=speed<3?0:-rebound*a['v'+n];
  }
 }
}
// Strategy belongs to the drivers. A human can still place any legal load,
// and a released piece will always fall and score under the same physics.
const aiHomeQuadrant=r=>(r.c==='R'?0:2)+(r.id>=2?1:0);
const mixedPin=pin=>pin==='RB'||pin==='BR';
const awayNeutral=(r,g)=>g.c==='N'&&g.q<4&&home(g.q)!==r.c;
const ordinaryPiece=(r,p)=>!p.fall&&!p.rock&&!p.stack.some(item=>item.includes(opposite(r.c)));
function aiPickup(r,p){
 if(!hasThroughIntake(r))return pickupType(r,p);
 if(!rearCompatible(r,p))return '';
 return p.stack.length===2?'stack':isPin(p.stack[0])?'pin':'cup';
}
function aiFitsGoal(s,r,g,n){
 if(!n||!canScore(s,r,g,n)||topHeight(g)>robotSpec(r).liftMax)return false;
 // Leave time to clear the center before the endgame lock.
 if(g.q!==4)return true;
 return r.ai&&r.profile?s.phase==='drive'&&s.time>13:s.phase!=='drive'||s.time>=11;
}
function aiCanPlace(s,r,g,cargo=r){
 if(!aiFitsGoal(s,r,g,placement(cargo,g).length))return false;
 // Check both ends, even if the cup would hide one of them.
 if(!cargo.pin?.includes(opposite(r.c)))return true;
 return s.phase==='drive'&&mixedPin(cargo.pin)&&!!cargo.cup&&awayNeutral(r,g);
}
function aiStackBias(r,g){
 const rival=opposite(r.c);
 const theirs=g.stack.some(p=>p.includes(rival));
 const ours=g.stack.some(p=>p.includes(r.c));
 // Yellow follows the toggle, so a yellow-only base is open to either team.
 // Spread disruption over the two enemy sockets before repeating a raid.
 if(mixedPin(r.pin))return (theirs?20:0)-(ours?80:0);
 if(!r.pin&&r.cup==='c'&&g.stack.at(-1)?.[0]===rival)return 45;
 return theirs?-115:ours?18:0;
}
// Leave near-side two-color stacks alone. Start a crossing only in driver
// control, with time to return. One teammate at a time makes the run.
const disruptRuns=new WeakMap();
function disruptTarget(s,r,available){
 if(s.phase!=='drive'||s.time<18||r.pin||r.cup||r.feed)return null;
 const mate=s.bots.find(b=>b!==r&&b.c===r.c);
 if(mate&&(mixedPin(mate.pin)||mixedPin(mate.feed?.stack?.[1])||disruptRuns.get(mate)>s.elapsed))return null;
 const open=s.goals.filter(g=>awayNeutral(r,g)&&available(g)&&!needsPin(g)&&
  !g.stack.some(mixedPin)&&aiFitsGoal(s,r,g,2));
 if(!open.length)return null;
 let best=null,cost=Infinity;
 for(const p of s.parts){
  if(!mixedPin(p.stack[1])||p.fall||p.rock||!available(p)||
     (p.x-p.z)*(r.c==='R'?1:-1)<=.01||aiPickup(r,p)!=='stack')continue;
  const goal=nearest(open,p);
  const d=dist(r,p)+.45*dist(p,goal)+(p.stack[1][0]===r.c?10:0);
  if(d<cost){best=p;cost=d}
 }
 if(best)disruptRuns.set(r,s.elapsed+.5);
 return best;
}
function autopilot(s,r){
 if(r.ai&&r.id===2&&s.phase==='drive'){
  if(r.partnerStrategy==='guard'||r.partnerStrategy==='press')
   return partnerDefenseDrive(s,r,partnerPressing(s,r));
  if(r.partnerStrategy==='loader'){
   const move=partnerLoaderDrive(s,r);
   r.stacking=!!move;
   if(move)return move;
  }
 }
 if(r.ai&&r.profile&&practiceProfile(r.profile)?.model===r.model)return practiceDrive(s,r);
 if(r.ai&&s.phase==='drive'&&s.time<6&&standardRivals.has(r))return practiceDrive(s,r,standardEndgame);
 const lineWall=s.phase==='auto'?r.lineWall:undefined;
 const q=lineWall??aiHomeQuadrant(r),sw=s.switches[q];
 let t=null,cmd='';
 const driver=r.ai&&s.phase==='drive'&&s.time>=6;
 if(driver&&r.aiReverse>s.elapsed)return [0,0,-.36];
 // A human driver's staged preload waits for Y through autonomous.
 if(r.ai&&r.feed?.phase==='ready')triggerFlipper(r);
 if(r.feed?.phase==='through'){r.rollerPulse=.05;return [0,0]}
 // Keep the open claw still until the released pieces clear the rollers.
 if(!r.pin&&!r.cup&&r.captureLock>0)return [0,0];
 if(!r.pin&&!r.cup)r.liftTarget=0;
 if(s.phase==='drive'&&s.time<6)t={x:r.c==='R'?-9:9,z:r.id>1?9:-9};
 else if(sw.c!==r.c&&!mixedPin(r.pin)&&(!r.pin||s.elapsed>3)){
  if(!isNov(r)){t=sw;cmd='q'}
  else{
   // On either home wall, make a second run from the rival color to ours.
   r.liftTarget=0;
   if(sw.ram||sw.delay>0)return [0,0];
   const [x,z]=dirs[q],d=wall-r.rad-ramRunup;
   t={x:x*d,z:z*d};
   if(dist(r,t)<3.5&&r.lift<=ramLiftMax)r.ramRun=true;
   if(r.ramRun){
    const aligned=x*Math.cos(r.a)+z*Math.sin(r.a)<-.98;
    return [-x,-z,aligned?-.72:0];
   }
  }
 }
 else{
  const fits=(g,count)=>aiFitsGoal(s,r,g,count);
  let best=-Infinity;
  if(r.pin||r.cup)for(const g of s.goals){
   if(!aiCanPlace(s,r,g))continue;
   const v=aiStackBias(r,g)+(g.q===q?45:0)-dist(r,g);
   if(v>best){t=g;best=v}
  }
  if(t){
   cmd=' ';
   if(!r.paired&&!isNov(r)&&r.pin?.[1]===r.c&&r.pin[0]!==r.c)action(s,r,'f');
   if(!r.paired&&r.cup==='c'&&t.stack.at(-1)?.[0]!==opposite(r.c))action(s,r,'r');
  }
  else if(driver){
   r.liftTarget=0;
   // A teammate can change the top of the last usable goal in transit.
   // Put the entire assembly back down before looking for a new load.
   if(r.pin||r.cup){
    if(r.lift<.1&&!r.delay){
     action(s,r,'x');
     r.aiReverse=s.elapsed+.5;
    }
    return [0,0];
   }
   const pin=s.goals.some(g=>needsPin(g)&&fits(g,1));
   const cup=s.goals.some(g=>!needsPin(g)&&fits(g,1));
   const pair=s.goals.some(g=>!needsPin(g)&&fits(g,2));
   const useful=kind=>kind==='pin'?pin:kind==='cup'?cup:kind==='stack'&&pair;
   // Favor an intact pair. A single cup caps its goal until a loose pin
   // can be found, while a pair leaves a socket for the next cup.
   const clear=p=>!s.bots.some(b=>b!==r&&dist(b,p)<15&&dist(b,p)+2<dist(r,p));
   const available=p=>(p.id===undefined||p.id!==r.aiSkip||s.elapsed>=r.aiRetry)&&clear(p);
   const ordinary=p=>ordinaryPiece(r,p)&&available(p);
   const raid=pair&&disruptTarget(s,r,available);
   t=raid||pair&&nearest(s.parts,r,p=>ordinary(p)&&aiPickup(r,p)==='stack');
   cmd='e';
   if(!raid&&(!t||dist(t,r)>40)){
    const queue=loadQueue(s,r.c);
    const loader=nearest(s.loads,r,l=>{
     if(l.c!==r.c||l.reset||r.feed||!clear(l)||l.chute===r.aiSkipLoader&&s.elapsed<r.aiRetry)return false;
     const d=l.delivery||queue?.[loadIndex(s,l)];
     return d&&!d.pin?.includes(opposite(r.c))&&(d.pin?(d.cup?pair:pin):d.cup&&cup);
    });
    if(loader&&(!t||dist(r,loader)<dist(r,t))){t=loader;cmd='l'}
   }
   t=t||nearest(s.parts,r,p=>ordinary(p)&&useful(aiPickup(r,p)));
   if(!t){t={x:r.c==='R'?-9:9,z:r.id>1?9:-9};cmd=''}
  }else {
   r.liftTarget=0;
   // Leave an open pin on top for the next cycle instead of capping
   // the preload with a loose cup before the driver period.
   const pair=s.goals.some(g=>!needsPin(g)&&fits(g,2));
   const pin=s.goals.some(g=>needsPin(g)&&fits(g,1));
   t=nearest(s.parts,r,p=>{
    if(!legalSide(s,r,p)||!ordinaryPiece(r,p))return false;
    // Keep the partner on its own side of Red 1's diagonal pickup lane.
    if(lineWall!==undefined&&(q===0?-1:1)*(p.x+p.z)<10)return false;
    const kind=aiPickup(r,p);
    return kind==='stack'?pair:kind==='pin'&&pin;
   });
   cmd='e';
  }
 }
 if(!t)return [0,0];
 if(driver&&cmd&&cmd!=='q'){
  // Back out of a jammed approach. Retry a blocked floor piece after
  // giving the other chassis time to leave the lane.
  const p=r.aiProgress;
  if(!p||p.cmd!==cmd||dist(r,p)>3||Math.abs(p.lift-r.lift)>2){
   r.aiProgress={x:r.x,z:r.z,lift:r.lift,cmd,time:s.elapsed};
  }else if(s.elapsed-p.time>2.5){
   if(cmd==='e'||cmd==='l'){
    r.aiSkip=t.id;r.aiSkipLoader=t.chute;r.aiRetry=s.elapsed+8;
   }
   r.aiProgress=null;r.aiReverse=s.elapsed+.55;
   return [0,0,-.36];
  }
 }
 return approachTarget(s,r,t,cmd,driver);
}
// Shared physical approach for the stock driver and the practice teams.
function approachTarget(s,r,t,cmd,driver,profile=null){
 const d=dist(t,r);
 let a=Math.atan2(t.z-r.z,t.x-r.x);
 if(cmd===' '){
  // Raise before crossing the rim. Brake at the physical grip position,
  // allowing for the four-bar's reach and the hard stop at the chassis.
  const top=topHeight(t),spec=robotSpec(r);
  r.liftTarget=Math.min(top+.35,spec.liftMax);
  if(d<17){
   const grip=gripCenter(r),clearance=grip.y-halfPiece-top;
   const ready=Math.abs(r.lift-r.liftTarget)<.01;
   if(ready&&clearance>=0&&clearance<.7&&dist(grip,t)<.7&&
      Math.hypot(r.vx,r.vz)<1&&Math.abs(r.omega)<.12){
    action(s,r,cmd);
    return [0,0];
   }
   const stop=Math.max(spec.goalSeat,gripReach(r));
   const {forward,side}=inClaw(r,t);
   const speed=ready&&forward>0&&Math.abs(side)<.16*d?clamp((d-stop)*.1,-.15,.4):0;
   return [Math.cos(a),Math.sin(a),speed];
  }
 }
 if(driver&&cmd==='l'&&d<26){
  // An approach along the wall can wedge a loose cup between the frame
  // and the chute. Move into the lane in front of the outlet first.
  if(d<19){action(s,r,'l');r.liftTarget=0}
  if(d>10&&Math.abs(t.x-r.x)<.75*d){
   const dx=t.x-Math.sign(t.x)*15-r.x,dz=t.z-r.z;
   const bearing=Math.atan2(dz,dx),ahead=Math.cos(bearing-r.a)>.95;
   return [Math.cos(bearing),Math.sin(bearing),ahead?Math.min(.4,Math.hypot(dx,dz)*.08):0];
  }
 }
 if(hasThroughIntake(r)&&(cmd==='e'||cmd==='l')){
  // Back the intake into contact. Face the goal normally once loaded.
  const facing=-Math.cos(a-r.a)>.996;
  const load=cmd==='l';
  if(load&&!driver&&d<19){action(s,r,'l');r.liftTarget=0}
  const stop=load?(t.rise>=chuteTravel?rearMouth:10.4):8.65;
  if(d<14&&facing&&r.lift<.65&&!r.pickupLock&&
     (load?driver&&t.rise>=chuteTravel:throughTarget(s,r)===t))r.rollerPulse=.05;
  const speed=facing?clamp((d-stop)*.105,-.13,d>20?.53:.19):0;
  return [-Math.cos(a),-Math.sin(a),-speed];
 }
 if(cmd==='l'&&d<19){
  if(!driver){action(s,r,cmd);r.liftTarget=0}
  if(driver&&Math.cos(a-r.a)<.985)return [Math.cos(a),Math.sin(a),0];
  if(driver&&t.rise>=chuteTravel&&d<14&&!jawOnly(r)&&!r.pickupLock)r.rollerPulse=.05;
  const speed=t.rise>=chuteTravel?clamp((d-gripReach(r))*.12,0,.28):0;
  return [Math.cos(a),Math.sin(a),speed];
 }
 if(cmd==='q'&&d<16){action(s,r,cmd);return [0,0]}
 if(cmd==='e'&&d<=pickupRange(r)){
  if(jawOnly(r)&&!insidePneumatic(r,t))return [Math.cos(a),Math.sin(a),clamp((d-gripReach(r))*.15,0,.27)];
  if(!alignedForPickup(r,t))return [Math.cos(a),Math.sin(a),0];
  if(r.lift>1.8||r.pickupLock)return [0,0];
  r.rollerPulse=.15;
  if(backsForCup(r)&&pickupType(r,t)==='cup'&&(!r.backing||r.readyCup===t.id))return [0,0,-.18];
  return [0,0];
 }
 for(let o of [...s.goals,...s.bots]){
  if(o===r||o===t)continue;
  let x=o.x-r.x,z=o.z-r.z,f=x*Math.cos(a)+z*Math.sin(a),l=z*Math.cos(a)-x*Math.sin(a);
  if(f>0&&f<Math.min(21,d)&&Math.abs(l)<o.rad+8){a-=(l<0?-1:1)*1.15;break}
 }
 const cruise=profile?profile.cruise:.74;
 const speed=cmd==='e'?clamp(Math.sqrt(2*driveAccel*(d-pickupRange(r)+1))/driveSpeed,.1,Math.min(.74,cruise)):cruise;
 return [Math.cos(a)*speed,Math.sin(a)*speed];
}
// Bound the voltage response of each side independently. Crossing zero
// consumes the braking portion of the step before acceleration can resume.
function treadLimit(speed,target,sign,traction,limit,accelGain){
 const factor=limit/driveSpeed;
 const v=sign*speed,accel=driveAccel*factor*traction*accelGain;
 if(v>=0)return Math.min(limit,v+accel*dt);
 const brake=(driveBrake+(reverseBrake-driveBrake)*Math.max(0,sign*target/limit))*traction*factor;
 const left=dt+v/brake;
 return left<=0?v+brake*dt:accel*left;
}
// Driver coaching is separate from the contact solver and points. Only
// the small incident summary travels with a robot in multiplayer snapshots.
const driverMotion=new WeakMap();
function sampleDriver(s,r,auto,power,forward,f,h,max){
 if(auto||s.mode==='test'||s.phase!=='drive'||s.time<=0||s.countdownMs){
  driverMotion.delete(r);return;
 }
 let m=driverMotion.get(r);
 if(!m){m={hit:-Infinity,brake:-Infinity,push:-Infinity};driverMotion.set(r,m)}
 m.now=s.elapsed;m.max=max;
 if(Math.abs(power)>.42){
  m.push=m.now;m.dx=power*f;m.dz=power*h;
 }
 if(power*forward<-.5*max&&r.lift>=.5*robotSpec(r).liftMax)m.brake=m.now;
 m.vx=r.vx;m.vz=r.vz;
}
function driverSummary(r){
 return r.driveReview??={hits:0,peak:0,tips:0,severity:0};
}
function noteDriveImpact(r,nx,nz,closing){
 const m=driverMotion.get(r);
 // Count the driver's own approach along the collision normal. A fast
 // opponent can supply most of the closing speed in a head-on collision.
 if(!m||m.now-m.hit<.8||closing<.60*m.max||m.now-m.push>.16)return;
 const own=m.vx*nx+m.vz*nz;
 if(own<.72*m.max||m.dx*nx+m.dz*nz<.38)return;
 m.hit=m.now;
 const d=driverSummary(r);
 d.hits++;d.peak=Math.max(d.peak,Math.round(own));
 // Coaching estimates, not hardware failure limits. A normal hard hit
 // counts once. A flat-out approach or extended lift adds weight.
 d.severity+=1+Number(own>=.92*m.max)+Number(r.lift>=.65*robotSpec(r).liftMax);
}
function noteDriveTilt(r){
 const m=driverMotion.get(r);
 if(!m)return;
 if(r.balance<.4)m.leaning=false;
 if(r.balance<.75||m.leaning)return;
 m.leaning=true;
 if(m.now-m.brake>.5||m.now-m.hit<.8)return;
 const d=driverSummary(r);
 d.tips++;d.severity+=2;
}
function drive(s,r,u,auto=s.phase==='auto'||r.ai){
 const spec=robotSpec(r),half=spec.track/2,driveSpeed=topSpeed(r),wheelRadius=tire(r);
 const f=Math.cos(r.a),h=Math.sin(r.a);
 const angleError=a=>Math.atan2(Math.sin(a-r.a),Math.cos(a-r.a));
 const steering=err=>Math.sign(err)*Math.min(7,13*Math.abs(err),Math.sqrt(1.85*driveAccel*Math.abs(err)/half));
 let power=0,turn=0;
 if(!auto&&(u.x||u.z||u.reverse))r.toggleAssist=-1;
 if(!isNov(r)&&r.toggleAssist>=0){
  let [a,b]=dirs[r.toggleAssist];
  let err=angleError(Math.atan2(-b,-a));
  turn=steering(err);
  let gap=wall-r.x*a-r.z*b-spec.rear;
  if(Math.abs(err)<.2)power=-clamp(gap/12,.08,.33);
  r.assistTime-=dt;
  let t=rearSwitch(s,r);
  if(t){r.toggleAssist=-1;pulseToggle(s,r,t);power=0;turn=0}
  else if(r.assistTime<=0){r.toggleAssist=-1;tell(r,'Move closer to the wall bar')}
 }else if(auto&&r.togglePulse){
  // Keep the shaft in contact until the next detent.
 }else if(u.reverse&&!auto){
  power=-1;
 }else if(u.tank&&!auto){
  turn=(u.x||0)*4.3;power=-(u.z||0);
 }else{
  let [ax,az,signed]=auto?(u.auton??autopilot(s,r)):[u.x||0,u.z||0];
  let err=angleError(Math.atan2(az,ax));
  turn=(ax||az)?steering(err):0;
  power=signed??(Math.min(1,Math.hypot(ax,az))*Math.max(0,Math.cos(err)));
 }
 if(u.slow&&!auto){power*=.42;turn*=.66}
 // Keep both treads within the selected drivetrain's speed limit when turning.
 let demand=driveSpeed*power,steer=turn*half;
 let scale=Math.max(1,(Math.abs(demand)+Math.abs(steer))/driveSpeed);
 let forward=r.vx*f+r.vz*h,side=(r.vz*f-r.vx*h)*Math.exp(-(spec.traction?23:17)*dt);
 // Prioritize the steering correction. If both wheels simply accelerate toward
 // their targets, they can keep turning after the driver has lined up.
 let left=clamp(forward+r.omega*half,-driveSpeed,driveSpeed);
 let right=clamp(forward-r.omega*half,-driveSpeed,driveSpeed);
 // Less normal force on the unloaded wheels limits available torque.
 let traction=1-.92*clamp((r.balance-.21)/.53,0,1);
 const lTarget=(demand+steer)/scale,rTarget=(demand-steer)/scale;
 // At a hard stop the speed is zero even with both motors pushing.
 r.drivePressure=Math.max(0,power/scale)*traction;
 const gain=isNov(r)?1.5:(spec.accel||1);
 let lMin=-treadLimit(left,lTarget,-1,traction,driveSpeed,gain),lMax=treadLimit(left,lTarget,1,traction,driveSpeed,gain);
 let rMin=-treadLimit(right,rTarget,-1,traction,driveSpeed,gain),rMax=treadLimit(right,rTarget,1,traction,driveSpeed,gain);
 // Under neutral braking, do not speed up the inside wheel to kill yaw.
 // Retain active heading correction for autopilot and near-tip recovery.
 if(!auto&&!demand&&!steer&&!r.sideRock?.air&&!r.foreRock?.air){
  lMin=Math.max(lMin,Math.min(0,left));lMax=Math.min(lMax,Math.max(0,left));
  rMin=Math.max(rMin,Math.min(0,right));rMax=Math.min(rMax,Math.max(0,right));
 }
 let offset=clamp(steer/scale,(lMin-rMax)/2,(lMax-rMin)/2);
 // When both treads should accelerate the same way, ramp their errors
 // together. Prioritizing yaw here would reverse the inner tread at
 // launch, even with both target speeds positive.
 const dl=lTarget-left,dr=rTarget-right;
 if(!auto&&u.tank&&steer&&lTarget*rTarget>0&&dl*lTarget>0&&dr*rTarget>0){
  const progress=Math.min(1,((dl>0?lMax:lMin)-left)/dl,((dr>0?rMax:rMin)-right)/dr);
  offset=(left-right+(dl-dr)*progress)/2;
 }
 let v=clamp(demand/scale,Math.max(lMin-offset,rMin+offset),Math.min(lMax-offset,rMax+offset));
 r.wheelL+=(v+offset)*dt/wheelRadius;r.wheelR+=(v-offset)*dt/wheelRadius;
 r.omega=offset/half;r.a+=r.omega*dt;
 r.vx=f*v-h*side;r.vz=h*v+f*side;
 sampleDriver(s,r,auto,power,forward,f,h,driveSpeed);
}
// A raised side roller can clip an exposed stack outside the scoring
// guides, even when the gap between the jaws is clear. Test the actual
// CAD roller axis on the near side. The center stop remains in limitLift.
function sideRollerStrike(s,r,approachX,approachZ){
 const previous=r.rollerPost;
 if(previous!==undefined)delete r.rollerPost;
 if(r.cup||r.pin||r.lift<1||r.captureLock>0)return;
 if(!hasSideRollers(r))return;
 for(let i=0;i<s.goals.length;i++){
  const g=s.goals[i];
  if(g.stack.length<2||Math.abs(r.x-g.x)>19||Math.abs(r.z-g.z)>19)continue;
  const center=gripCenter(r),m=towerSocket(g,center.y);
  if(center.y<=g.h||center.y>=m.y)continue;
  const {forward,side}=inClaw(r,m);
  if(forward<=0||Math.abs(side)<=robotSpec(r).guideClearance)continue;
  const jaw=pickupMouth(r),z=Math.sign(side)*jaw.z;
  const p=hasFourBar(r)?dr4bPoint(r,jaw.x,novTravel(r)+halfPiece,z):
   {x:jaw.x,y:r.lift+halfPiece,z};
  const tip=chassisPoint(r,p.x,p.y,p.z),radius=jaw.radius+rimRadius;
  const dx=m.x-tip.x,dz=m.z-tip.z,d=Math.hypot(dx,dz);
  if(d>=radius||d<1e-6)continue;
  // Latch the actual contact across ticks, including when chassis pitch
  // changes the roller position. Sustained pressure is one strike.
  r.rollerPost=i;
  if(previous===i)return;
  const vx=approachX-r.omega*(tip.z-r.z),vz=approachZ+r.omega*(tip.x-r.x);
  const ux=vx-m.vx,uz=vz-m.vz;
  const nx=dx/d,nz=dz/d;
  const closing=Math.min(vx*nx+vz*nz,ux*nx+uz*nz);
  if(closing>0)strikeTower(g,nx,nz,closing*clawTipTransfer,center.y,r.id);
  return;
 }
}
// Cancel only spring deflection into a stop. Holding down cannot pump
// the linkage, and the next upward command still lifts away freely.
function stopLift(r,top,depth){
 const q=r.liftFlex;
 if(q){
  q.y=q.vy=0;
  depth=top+halfPiece-gripCenter(r).y;
 }
 const up=Math.max(.25,Math.cos(r.pitch)*Math.cos(r.roll));
 r.lift=Math.min(robotSpec(r).liftMax,r.lift+Math.max(0,depth)/up);
 if(r.liftTarget<r.lift)r.liftTarget=r.lift;
}
// Resolve the held base or closed roller throat against a goal. An empty,
// open claw can straddle a seated piece and back away on either side.
function limitLift(s,r){
 const loaded=r.pin||r.cup;
 const previous=r.cupSocket;
 if(previous!==undefined)delete r.cupSocket;
 if(!loaded&&(r.clawTarget>=.7||r.claw>=.7))return;
 if(r.pin&&!r.cup&&r.lift<floorLip+1&&r.lastGripBottom>=nestingPitch-.02){
  const c=gripCenter(r),bottom=c.y-halfPiece;
  if(bottom<floorLip)for(const q of s.parts){
   if(q.angle!==null||q.air||q.y||q.stack.length!==1)continue;
   const d=dist(c,q);
   if(d>=contactRadius)continue;
   const cup=openFloorCup(q);
   const inserted=cup&&r.lastGripBottom<floorLip-.02&&d<=socketMouth+rollerPlay;
   // The reach of a four-bar changes as it lowers. A pin already in a
   // loose cup bears on the wall and slides the cup along the tile.
   if(inserted&&d>socketMouth){
    q.x+=(c.x-q.x)*(d-socketMouth)/d;
    q.z+=(c.z-q.z)*(d-socketMouth)/d;
   }
   const stop=cup&&(inserted||d<=socketMouth)?nestingPitch:floorLip;
   if(bottom<stop&&r.lastGripBottom>=stop-.02){
    stopLift(r,stop,stop-bottom);break;
   }
  }
 }
 for(let j=0;j<s.goals.length;j++){
  const g=s.goals[j];
  if(dist(r,g)>23)continue;
  const center=gripCenter(r),m=towerSocket(g,center.y),d=dist(center,m);
  let top=m.y,depth=top+halfPiece-center.y;
  if(depth<=0)continue;
  if(d>=contactRadius){
   // At full extension a hard stop can pitch the wrist past the pin
   // while the post is still below the bridge behind the jaws. Stop on
   // that bridge so the returning lift cannot drive the base through the goal.
   const {forward,side}=inClaw(r,m);
   if(!loaded||forward<robotSpec(r).goalSeat-.1||forward>gripReach(r)+rimRadius||
      Math.abs(side)>rimRadius||inClaw(r,center).forward<=forward||
      r.lastGripBottom<top-m.vy*dt-.02)continue;
  }
  // A held cup can slide over a pin. Once inside, its inner wall
  // bears against the pin until the driver lifts clear or lets go.
  // This also keeps wrist flex from flipping to the outer collision.
  const inside=previous===j;
  const fromAbove=r.lastGripBottom>=top-cupInset-m.vy*dt-.02;
  if(r.cup&&!needsPin(g)&&d<contactRadius&&(inside||d<=socketMouth&&fromAbove)){
   const wallLimit=socketMouth+rollerPlay;
   if(d>wallLimit){
    // React against the drivetrain only for motion of the chassis.
    // A brief flex of the raised mast should not kick the wheels back
    // and cause another impact with the guide on the following tick.
    const reach=gripReach(r),x=r.x+reach*Math.cos(r.a)-m.x,z=r.z+reach*Math.sin(r.a)-m.z;
    const span=Math.hypot(x,z),nx=span?x/span:0,nz=span?z/span:0;
    const outward=Math.max(0,(r.vx-m.vx)*nx+(r.vz-m.vz)*nz);
    if(span>wallLimit){
     r.vx-=nx*outward;r.vz-=nz*outward;
     r.x-=nx*(span-wallLimit);r.z-=nz*(span-wallLimit);
    }
   }
   if(depth>.02)r.cupSocket=j;
   top-=cupInset;depth-=cupInset;
   if(depth<=0)continue;
  }
  if(r.lastGripBottom>=top-m.vy*dt-.02||depth<.02||inside&&r.cupSocket===j){
   stopLift(r,top,depth);
   continue;
  }
  // Approaching too low is a horizontal collision. Remove only the
  // closing velocity; the driver can still slide past or raise the lift.
  const nx=d?(center.x-m.x)/d:-Math.cos(r.a),nz=d?(center.z-m.z)/d:-Math.sin(r.a);
  const impulse=Math.max(0,-(r.vx*nx+r.vz*nz));
  // Measure normal speed at the claw, including a sweep during a turn.
  const closing=-(r.vx-m.vx-r.omega*(center.z-r.z))*nx-(r.vz-m.vz+r.omega*(center.x-r.x))*nz;
  // Below the lip it is the fixed goal that absorbs the blow.
  const tipSpeed=center.y<g.h?closing:closing*clawTipTransfer;
  noteDriveImpact(r,-nx,-nz,impulse);
  strikeTower(g,-nx,-nz,tipSpeed,center.y,r.id);
  r.vx+=nx*impulse;r.vz+=nz*impulse;
  r.x+=nx*(contactRadius-d);r.z+=nz*(contactRadius-d);
  bounds(s,r);
 }
}
function mechanisms(s,r,u){
 const previousJaw=r.claw,previousLift=r.lift,spec=robotSpec(r),previousId=r.guiding;
 if(spec.rotator)r.wristRotation=approach(r.wristRotation||0,r.wristTarget??=0,pi/.34);
 r.guiding=0;
 // Letting go at the bottom closes the claw. Letting go sooner keeps
 // it clear of the goal while the preset finishes lowering the lift.
 if(u.release)releaseAndLower(s,r);
 else if(r.releaseHeld&&r.lift===0)r.clawTarget=0;
 r.releaseHeld=!!u.release;
 const transferring=r.feed?.phase==='intake'||r.feed?.phase==='through';
 if(transferring)r.liftTarget=0;
 const command=!u.release&&!transferring?clamp(u.lift||0,-1,1):0;
 const jawRate=jawControlRate(r);
 if(u.jaw&&!u.release&&!hasFixedRollers(r))r.clawTarget=pneumatic(r)?Number(u.jaw>0):clamp(r.claw+clamp(u.jaw,-1,1)*jawRate*dt,0,1);
 const maxLift=robotSpec(r).liftMax;
 const target=command>0?maxLift:command<0?0:clamp(r.liftTarget,0,maxLift);
 const power=Math.abs(command)||1;
 const rate=spec.rate;
 r.lift=hasFourBar(r)?advanceNovLift(r.lift,target,power*(rate||1)):approach(r.lift,target,(rate||24)*power);
 // Releasing a manual command holds its height. Presets keep their target.
 r.liftTarget=command?r.lift:target;
 r.claw=approach(r.claw,clamp(r.clawTarget,0,1),pneumatic(r)?(spec.stroke===50?6.5:9):spec.motorJaw?4.4:jawRate);
 if(hasFourBar(r)){
  // Feed the accepted displacement to the spring, not the stalled motor.
  limitLift(s,r);
  stepDr4b(r,previousLift);
 }
 limitLift(s,r);
 const center=gripCenter(r),wrist=inClaw(r,center),f=Math.cos(r.a),h=Math.sin(r.a);
 const dx=(wrist.forward-r.lastGripX)/dt,dz=(wrist.side-r.lastGripZ)/dt;
 r.wristVx=f*dx-h*dz;r.wristVz=h*dx+f*dz;
 r.wristVy=(center.y-halfPiece-r.lastGripBottom)/dt;
 r.captureLock=Math.max(0,r.captureLock-dt);
 const rollers=u.release&&r.lift>0?0:Math.sign(u.intake||r.rollerMotor||r.rollerPulse);
 r.rollerDrive=rollers;
 r.openingJaw=u.jaw>0&&!hasFixedRollers(r);
 r.rollerAngle+=rollers*dt*rollerRate(r);
 r.rollerPulse=approach(r.rollerPulse,0,1);
 if(rollers<=0)r.pickupLock=false;
 if(hasFixedRollers(r)&&r.captureLock>0&&!r.pin&&!r.cup&&!rollers)r.rollerAngle-=dt*2*pi*2;
 const through=hasThroughIntake(r);
 const handlingPiece=through||(isNov(r)?rightCup(s,r,u,rollers):hasFloorFeed(r)&&stepScoop(s,r,u,rollers));
 // Finishing a reverse transfer must not also eject a second item held in front.
 if(through&&rollers>=0)r.returnLock=false;
 const eject=(u.intake||r.rollerMotor)<0&&(!through||!r.feed&&!r.returnLock);
 const closing=r.claw<previousJaw;
 const settling=jawOnly(r)&&!rollers&&previousId&&r.seatTime>0;
 if((r.pin||r.cup)&&(eject||r.claw>.8&&r.clawTarget>.8)){
  release(s,r,rollers<0&&!jawOnly(r));
 }else if(!handlingPiece&&(rollers>0||closing||settling)&&!r.pickupLock&&r.lift<=1.8&&!r.captureLock&&!(r.cup&&r.pin)&&!(u.jaw>0)){
  // Include glancing contacts outside the opening for deflection only.
  const p=pickupTarget(s,r)||(rollers>0&&!jawOnly(r)&&nearest(s.parts,r,v=>
   legalSide(s,r,v)&&pickupType(r,v)&&inClaw(r,v).forward>0,12));
  const type=p&&pickupType(r,p);
  if(p&&jawOnly(r)){
   // The jaw has no powered conveyor. The driver has to surround the piece.
   if(!u.release&&insidePneumatic(r,p)){
    r.clawTarget=.12;
    // Pads need a settled grip just like an unpowered match load.
    // Measure at the wrist so a fast spin cannot grab a passing stack.
    const vx=r.vx-r.omega*(p.z-r.z)+r.wristVx-p.vx;
    const vz=r.vz+r.omega*(p.x-r.x)+r.wristVz-p.vz;
    if(r.claw<.35&&!p.rock&&Math.hypot(vx,vz)<6&&(rollers>0||closing||previousId===p.id)){
     r.guiding=p.id;
     r.seatTime=(previousId===p.id?r.seatTime||0:0)+dt;
     if(r.seatTime>=.05)capture(s,r,p);
    }
   }else if(rollers>0&&!r.pin&&!r.cup)r.clawTarget=1;
  }else if(p&&rollers<=0&&!hasFixedRollers(r)&&(!backsForCup(r)||type!=='cup')){
   // Closing by hand works only if the upright object is already between the jaws.
   const {forward,side}=inClaw(r,p);
   if(Math.abs(forward-robotSpec(r).reach)<1&&Math.abs(side)<.85&&r.claw<.35)capture(s,r,p);
  }else if(p&&rollers>0&&(!backsForCup(r)||type!=='cup'||r.backing&&r.readyCup===p.id)){
   stepRollers(s,r,u,p,previousId);
  }
 }
 if(!rollers&&hasSideRollers(r)&&r.lift<=1.8)for(const p of s.parts){
  if(p.angle!==null||p.air||p.y>.15||Math.abs(p.x-r.x)>12||Math.abs(p.z-r.z)>12)continue;
  stepRollers(s,r,u,p,previousId,true);
 }
 if(through)stepThroughFeed(s,r,u,rollers,previousId);
 if(!r.guiding)r.seatTime=0;
 if(isNov(r))stepFeed(s,r,r.ai&&r.profile&&r.aiFeed?{feed:true}:u);
 const t=rearSwitch(s,r);
 r.toggleContact=t?t.q:-1;
 if(isNov(r)){
  if(r.ramLock>=0){
   const [x,z]=dirs[r.ramLock];
   if(wall-r.rad-x*r.x-z*r.z>=ramClearance)r.ramLock=-1;
  }
  return;
 }
 const motor=Math.sign(u.toggle||r.toggleMotor||r.togglePulse);
 if(hasFlaps(r)){
  // A flap sweeps once, then retracts. It must reset before the next hit.
  r.togglePulse=approach(r.togglePulse,0,1);
  if(!motor||motor*r.toggleAngle<0){
   r.toggleAngle=approach(r.toggleAngle,0,4.9);
   if(!r.toggleAngle)r.flapHit=false;
  }else if(!r.flapHit){
   r.toggleAngle=approach(r.toggleAngle,motor*.85,4.4);
   if(Math.abs(r.toggleAngle)>=.66){
    r.flapHit=true;
    if(t&&!t.delay&&!t.travel)t.flap=motor;
   }
  }
  return;
 }
 r.toggleAngle+=motor*dt*2*pi*3;
 r.togglePulse=approach(r.togglePulse,0,1);
 if(t&&motor)t.drive+=motor;
}
function indexSwitches(s){
 for(let t of s.switches){
  const dir=toggleOrientation(t)*(t.ram?-1:t.flap||Math.sign(t.drive));
  t.drive=0;t.delay=Math.max(0,t.delay-dt);
  if(!dir){t.travel=approach(t.travel,0,5);continue}
  // A struck bar coasts to its next detent even if the robot backs off.
  t.travel+=dir*dt/(t.ram ? .20 : t.flap ? .21 : .36);
  if(Math.abs(t.travel)<1)continue;
  t.c=toggleColor(t,dir);t.delay=.08;t.travel=0;t.ram=false;delete t.flap;
  for(let r of s.bots)if(r.toggleContact===t.q){
   r.togglePulse=0;tell(r,colorName[t.c]+' toggle')
  }
 }
}
function stepFieldMotion(s){
 stepDynamics(s);
 for(const r of s.bots){
  if(s.phase==='auto'){
   const k=r.c==='R'?1:-1,over=(r.x-r.z)*k+r.rad*Math.SQRT2;
   if(over>0){
    r.x-=over*k/2;r.z+=over*k/2;
    // Slide along the line without storing velocity through it.
    const into=Math.max(0,(r.vx-r.vz)*k)*k/2;
    r.vx-=into;r.vz+=into;
   }
  }
 }
 // Project the cutouts and hard stops after the engine impulse solve.
 for(let pass=0;pass<2;pass++)for(const r of s.bots){
  // Use the approach speed before the base stops the chassis, but the
  // corrected pose so a roller cannot reach through a fixed post.
  const vx=r.vx,vz=r.vz;
  for(const g of s.goals)guideContact(s,r,g);
  for(const l of s.loads)guideContact(s,r,l);
  for(const p of s.parts)if(!p.air&&p.y<4)guideContact(s,p,r);
  bounds(s,r);
  if(!pass)sideRollerStrike(s,r,vx,vz);
 }
 stepTipping(s);
 // Keep split bodies inside the perimeter on the tick they separate.
 for(const p of s.parts)bounds(s,p);
}
// Ignore residual solver jitter. Speed is in inches/s, spin in radians/s.
function fieldMoving(s){
 const moving=o=>Math.hypot(o.vx,o.vz)>.05;
 return s.parts.some(p=>p.air||p.fall||p.rock||p.y>0||p.vy||moving(p)||Math.abs(p.spin)>.015)||
  s.goals.some(g=>g.sway)||s.switches.some(t=>t.ram||t.flap||t.travel||t.delay>0)||
  s.loads.some(({delivery:d})=>d&&(d.y>0||moving(d)))||
  s.bots.some(r=>moving(r)||Math.abs(r.omega)>.005||Math.abs(r.pitch)+Math.abs(r.roll)>.0001||
   r.feed?.phase==='drop'||r.liftFlex&&Object.values(r.liftFlex).some(v=>Math.abs(v)>.001));
}
// Natural expiration permits up to five seconds of unpowered motion. Keep
// time at zero in driver control so the midfield restriction still applies.
// No clock, input, replay or multiplayer updates occur inside these steps.
function settleAtBuzzer(s){
 for(const r of s.bots){
  r.toggleAssist=-1;r.guiding=0;
  r.rollerPulse=r.togglePulse=r.rollerMotor=r.toggleMotor=r.rollerDrive=0;
  r.clawTarget=r.claw;r.liftTarget=r.lift;
  if(r.righting){
   const p=s.parts.find(p=>p.id===r.righting);
   if(p?.righting)letGoOfCup(r,p);
  }
 }
 for(let step=0;step<Math.round(5/dt)&&fieldMoving(s);step++){
  for(const r of s.bots){
   r.prevX=r.x;r.prevZ=r.z;r.prevVx=r.vx;r.prevVz=r.vz;
   r.lastGripBottom=gripCenter(r).y-halfPiece;
   drive(s,r,{},false);
  }
  stepFieldMotion(s);
  for(const r of s.bots){
   stepStability(r);
   if(hasFourBar(r))stepDr4b(r,r.lift);
   limitLift(s,r);
   if(r.feed?.phase==='drop'){
    // The NOV pin is already falling through its guide. Only the pin
    // can move; freeze the motor-driven return stroke of the flipper.
    const {flip,flipReturn}=r;
    stepFeed(s,r,{});
    r.flip=flip;r.flipReturn=flipReturn;
   }
  }
  // Gravity and sliding continue. No lift or powered grip at the buzzer.
  for(const l of s.loads){
   const d=l.delivery;
   if(d?.y>0)dropLoad(d);
   else if(d&&(d.vx||d.vz))moveExposedLoad(s,l);
  }
  stepTowers(s);
  indexSwitches(s);
 }
 // Robots can coast onto or off a switch after powered mechanisms stop.
 for(const r of s.bots)r.toggleContact=rearSwitch(s,r)?.q??-1;
}
function tick(s,inputs){
 if(s.paused||s.phase==='done')return;
 if(s.mode!=='test')s.time=Math.max(0,s.time-dt);
 s.elapsed+=dt;
 const plans=s.phase==='auto'&&typeof autonRoutes!=='undefined'&&autonRoutes.get(s);
 for(let r of s.bots){
  r.delay=Math.max(0,r.delay-dt);r.ttl-=dt;
  r.prevX=r.x;r.prevZ=r.z;r.prevVx=r.vx;r.prevVz=r.vz;
  const center=gripCenter(r),wrist=inClaw(r,center);
  r.lastGripBottom=center.y-halfPiece;r.lastGripX=wrist.forward;r.lastGripZ=wrist.side;
  // Arm only the cup in front of the claw before the reverse stroke.
  // A changing bearing as the driver backs away cannot qualify a missed cup.
  if(backsForCup(r)&&!r.backing&&!r.cup){
   const p=pickupTarget(s,r);
   r.readyCup=p&&pickupType(r,p)==='cup'?p.id:0;
  }
  const plan=plans?.[r.id];
  drive(s,r,plan?autonStep(s,r,plan):s.phase==='auto'||r.ai?{}:inputs[r.id]||{});
 }
 stepFieldMotion(s);
 const drill=s.collisionDrill;
 if(drill)for(const p of s.parts)if(drill.ids.includes(p.id)){
  drill.peak=Math.max(drill.peak,Math.hypot(p.vx,p.vz));
 }
 for(let r of s.bots){
  const f=Math.cos(r.a),h=Math.sin(r.a);
  r.backing=(r.x-r.prevX)*f+(r.z-r.prevZ)*h<-.25*dt&&r.vx*f+r.vz*h<-.25;
  stepStability(r);
  mechanisms(s,r,plans?.[r.id]?.input??(s.phase==='auto'||r.ai?{}:inputs[r.id]||{}));
  noteDriveTilt(r);
 }
 const tower=s.towerDrill;
 if(tower?.qual86&&tower.approach===undefined&&s.goals[tower.goal].sway){
  // The last free step gives the approach speed even if the chassis has
  // already stopped against the fixed post in the current step.
  const r=s.bots[0];
  tower.approach=Math.hypot(r.prevVx,r.prevVz);
 }
 stepTowers(s);
 stepChutes(s);
 indexSwitches(s);
 if(s.mode!=='test'&&s.time<1e-7){
  if(s.phase==='auto'){
   const v=s.autonResult=autonomousResult(s),diff=v.R-v.B;
   const redFoul=v.awp.R.violation,blueFoul=v.awp.B.violation;
   s.bonus=redFoul||blueFoul?{R:redFoul?0:12,B:blueFoul?0:12}:
    {R:diff>0?12:diff?0:6,B:diff<0?12:diff?0:6};
   if(plans)for(const r of s.bots)if(plans[r.id])endAuton(r,plans[r.id]);
   s.phase='drive';s.time=105;
  }else {
   s.time=0;settleAtBuzzer(s);s.phase='done';
  }
 }
 s.onSkillsTick?.();
}
