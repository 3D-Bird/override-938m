'use strict';
// A scored tower can rock at the socket just below a blow. The first pin
// is supported by the fixed goal. Heights are measured at piece centers.
// The rigid goal absorbs most of a bump below the lip. A strike above
// it transfers motion directly through the exposed stack.
function strikeTower(g,nx,nz,speed,height,bot,transfer=.52){
 speed*=height<g.h ? .08 : transfer;
 if(g.stack.length<2||speed<4)return;
 const from=clamp(Math.floor((height-g.h)/nestingPitch),1,g.stack.length-1);
 const n=g.stack.length-from;
 const center=(n+1)*nestingPitch/2;
 // Mean squared distance of the centers from the rim, plus each body's
 // transverse inertia. More weight higher up lowers the balance angle.
 const inertia=(n+1)*(2*n+1)*nestingPitch**2/6+1.25*rimRadius**2+halfPiece**2/3;
 const w=Math.min(70,speed)*center/inertia;
 const prev=g.sway;
 // A rail and a raised roller may arrive in the same 120 Hz step. Keep
 // the stronger blow from that robot once, independent of solver order.
 const simultaneous=prev&&prev.age===0&&prev.theta===0&&prev.bot===bot;
 if(simultaneous&&w<=Math.abs(prev.omega))return;
 if(prev&&!simultaneous){
  // Repeated solver passes and resting pressure cannot pump the joint.
  if(prev.age<.065||prev.theta>Math.atan2(rimRadius,prev.center))return;
  if(prev.from===from){
   const along=nx*Math.cos(prev.angle)+nz*Math.sin(prev.angle);
   if(Math.abs(along)>.7){
    prev.omega+=w*along;prev.age=0;prev.bot=bot;
    return;
   }
  }
  if(w<Math.abs(prev.omega))return;
 }
 g.sway={from,center,inertia,angle:Math.atan2(nz,nx),theta:0,omega:w,age:0,bot};
}
function towerPose(g,i){
 const q=g.sway;
 const along=nestingPitch*(i-q.from+1);
 const c=Math.cos(q.theta),s=Math.sin(q.theta);
 const offset=along*s+rimRadius*(1-c);
 return {x:g.x+offset*Math.cos(q.angle),z:g.z+offset*Math.sin(q.angle),
  y:g.h+(q.from-1)*nestingPitch+along*c+rimRadius*s,angle:q.angle,tilt:q.theta};
}
function stepTowers(s){
 for(const g of s.goals){
  const q=g.sway;
  if(!q)continue;
  q.age+=dt;
  const lever=q.center*Math.sin(q.theta)-rimRadius*Math.cos(q.theta);
  q.omega+=dt*(gravity*lever/q.inertia-.36*q.omega);
  q.theta+=q.omega*dt;
  if(q.theta<=0){
   // The trailing lip hits its seat, dissipating energy on each return.
   q.theta=0;q.angle+=pi;q.omega*=-.42;
   if(q.omega<.28)delete g.sway;
   continue;
  }
  // Once clear of the lip, release each body with the velocity of its
  // own center on the arc. No piece can be counted twice or auto-reseat.
  if(q.theta<.58)continue;
  const pieces=g.stack.splice(q.from);
  const f=Math.cos(q.angle),h=Math.sin(q.angle),c=Math.cos(q.theta),t=Math.sin(q.theta);
  for(let i=0;i<pieces.length;i++){
   const pose=towerPose(g,q.from+i),along=(i+1)*nestingPitch;
   const speed=q.omega*(along*c+rimRadius*t);
   const y=pose.y-halfPiece*c-rimRadius*t;
   // Adjacent lips kick in opposite directions when they separate.
   // Equal and opposite impulses break the symmetry of head-on falls.
   const left=i?Math.sin(i*2.4):0,right=i+1<pieces.length?Math.sin((i+1)*2.4):0;
   const side=(left-right)*Math.min(4,1.2*q.omega);
   loose(s,pose.x,pose.z,[pieces[i]],null,y,speed*f-side*h,speed*h+side*f);
   const p=s.parts.at(-1);
   p.vy=q.omega*(rimRadius*c-along*t);
   p.air={yaw:q.angle,lean:q.theta,tumble:q.omega,shed:true};
  }
  const r=s.bots.find(b=>b.id===q.bot);
  // SG9/10. Record the robot that actually dislodged a placed object.
  // A rocking tower or a loss on the robot's own alliance goal is legal.
  if(s.phase==='auto'&&r&&g.c!==r.c)(s.autonViolations??={})[r.c]=true;
  if(r)tell(r,'Tower hit · '+pieces.length+(pieces.length===1?' piece fell':' pieces fell'));
  delete g.sway;
 }
}

// Loose game pieces. The base rocks around its leading rim, with gravity
// first resisting the tilt and then accelerating it past the balance point.
// Lengths are inches. A tilted piece's x,z track the lower object's center.
// NOV's front rollers catch the low end of a horizontal cup. During the
// pullback the cup is still a field body. A staged pin can wait above it.
function tippedCupTarget(s,r){
 if(!isNov(r)||r.cup||r.pin||r.captureLock||r.pickupLock||r.ai||s.phase!=='drive')return null;
 if(r.righting)return s.parts.find(p=>p.id===r.righting);
 if(r.feed&&r.feed.phase!=='ready'&&r.feed.phase!=='intake')return null;
 return nearest(s.parts,r,p=>{
  if(p.angle===null||p.fall||p.righting||p.y>.05||p.stack.length!==1||isPin(p.stack[0])||!legalSide(s,r,p))return false;
  const {forward,side}=inClaw(r,p);
  // Project the long axis into the opening. A broadside cup must be
  // approached from closer in than one entering the rollers end first.
  const along=Math.abs(Math.cos(p.angle-r.a));
  return forward>=NOV.reach-.25&&forward<=NOV.reach+1.7+halfPiece*along&&Math.abs(side)<=2.55;
 },12.5);
}
function letGoOfCup(r,p){
 const {theta,rise}=p.righting;
 p.y+=rise||0;
 delete p.righting;
 r.righting=0;
 r.captureLock=.22;
 if(theta>=pi/2)return;
 // Return an interrupted stroke to gravity on the same rim. Beyond the
 // balance point it settles upright, otherwise it falls back on its side.
 const center=halfPiece,inertia=4*center*center/3+1.25*rimRadius*rimRadius;
 p.fall={theta,omega:.01,center,inertia};
}
function rightCup(s,r,u,rollers){
 const running=rollers>0&&(u.intake>0||r.rollerMotor>0)&&!u.release&&!(u.jaw>0);
 const gripping=running&&r.lift<=.65&&!r.captureLock&&!r.cup&&!r.pin&&!r.ai;
 if(!r.righting&&!gripping)return false;
 let p;
 if(r.righting){
  p=s.parts.find(part=>part.id===r.righting);
  if(!p){r.righting=0;return false}
  const {forward,side}=inClaw(r,p);
  if(!gripping||Math.abs(side)>3.1||forward<5.5||forward>12.8){
   letGoOfCup(r,p);
   return true;
  }
 }else{
  p=tippedCupTarget(s,r);
  if(!p)return false;
  const upright=pickupTarget(s,r);
  if(upright&&dist(upright,r)<dist(p,r))return false;
  // Encode the far end as the top half without changing the visible pose.
  if(Math.cos(p.angle-r.a)<0){p.angle+=pi;p.stack[0]=flip(p.stack[0])}
  p.righting={theta:pi/2,pull:0};
  r.righting=p.id;r.rollerPulse=0;r.ttl=0;
 }
 const grip=p.righting,f=Math.cos(r.a),h=Math.sin(r.a);
 const {forward,side}=inClaw(r,p);
 const travel=(r.x-r.prevX)*f+(r.z-r.prevZ)*h;
 // Use real ground travel. Spinning the rollers at rest or pressing
 // reverse against a wall cannot complete the pickup.
 if(r.backing||travel>0)grip.pull=clamp(grip.pull-travel,0,4.5);
 const t=grip.pull/4.5;
 const tilt=grip.theta=approach(grip.theta,pi/2*(1-t*t*(3-2*t)),6.5);
 const lean=Math.sin(tilt);
 const yaw=Math.atan2(Math.sin(p.angle-r.a),Math.cos(p.angle-r.a));
 p.angle=r.a+approach(yaw,0,5.5);
 const reach=novReach(novTravel(r));
 const treadSpeed=rollerRate(r)*pickupMouth(r).radius;
 const x=approach(forward,reach+halfPiece*lean,treadSpeed),z=approach(side,0,19);
 p.x=r.x+f*x-h*z;p.z=r.z+h*x+f*z;
 p.vx=r.vx;p.vz=r.vz;p.spin=0;
 p.rad=rimRadius+(2.35-rimRadius)*lean;
 grip.rise=novTravel(r)*(1-lean);
 r.guiding=p.id;r.clawTarget=.12+.43*lean;
 if(tilt===0&&Math.abs(x-reach)<.12&&Math.abs(z)<.12&&r.claw<.35){
  delete p.righting;
  p.angle=null;r.righting=0;
  capture(s,r,p);
  tell(r,'Cup upright in claw');
 }
 return true;
}
// Both powered floor intakes can feed a single horizontal pin or cup.
// The item stays on the field, reserved by one robot, until it has rotated
// upright. Releasing the controls early returns it to the normal fall solver.
function floorTarget(s,r){
 if(!hasFloorFeed(r))return null;
 if(r.righting)return s.parts.find(p=>p.id===r.righting);
 if(r.captureLock||r.pickupLock||r.cup&&r.pin)return null;
 const reach=robotSpec(r).reach;
 return nearest(s.parts,r,p=>{
  if(p.air||p.fall||p.righting||p.angle===null||p.y>.05||p.stack.length!==1||!legalSide(s,r,p))return false;
  if(isPin(p.stack[0])?r.pin:r.cup)return false;
  const {forward,side}=inClaw(r,p);
  const along=Math.abs(Math.cos(p.angle-r.a));
  return Math.abs(side)<2.05&&forward>=reach-.32&&forward<=reach+2.4+along*1.72;
 },reach+4.5);
}
function stepScoop(s,r,u,rollers){
 const p=floorTarget(s,r),ready=rollers>0&&(u.intake>0||r.rollerMotor>0)&&!u.release&&!(u.jaw>0)&&r.lift<.7&&!r.captureLock;
 r.scoop=approach(r.scoop||0,0,4);
 if(!p){r.righting=0;return false}
 const {forward,side}=inClaw(r,p),reach=gripReach(r);
 if(!ready||Math.abs(side)>2.95||forward<reach-1||forward>reach+5.1){
  if(r.righting){letGoOfCup(r,p);return true}
  return false;
 }
 if(!r.righting){
  const upright=pickupTarget(s,r);
  if(upright&&dist(r,upright)<dist(r,p))return false;
  if(Math.cos(p.angle-r.a)<0){p.angle+=pi;p.stack[0]=flip(p.stack[0])}
  r.righting=p.id;p.righting={theta:pi/2,time:0};r.ttl=0;
 }
 const q=p.righting;
 const t=clamp((q.time+=dt)/(hasFixedRollers(r)?.46:.54),0,1);
 const tilt=q.theta=pi/2*(1-t*t*(3-2*t));
 const f=Math.cos(r.a),h=Math.sin(r.a);
 const x=approach(forward,reach+1.67*Math.sin(tilt),22),z=approach(side,0,17);
 const err=Math.atan2(Math.sin(p.angle-r.a),Math.cos(p.angle-r.a));
 p.angle=r.a+approach(err,0,6);
 p.x=r.x+x*f-z*h;p.z=r.z+x*h+z*f;p.spin=0;p.vx=r.vx;p.vz=r.vz;
 p.rad=rimRadius+(2.35-rimRadius)*Math.sin(tilt);q.rise=r.lift*(1-Math.sin(tilt));
 r.scoop=Math.sin(pi*t);r.guiding=p.id;
 r.clawTarget=pneumatic(r)&&t<.80&&!r.cup&&!r.pin?1:.12;
 if(t===1&&Math.abs(x-reach)<.13&&Math.abs(z)<.13&&r.claw<.35){
  delete p.righting;r.righting=0;p.angle=null;
  capture(s,r,p);
  tell(r,(isPin(p.stack[0])?'Pin':'Cup')+(hasFixedRollers(r)?' secured in rollers':' upright in claw'));
 }
 return true;
}
function rimPivot(p,ratio){
 const center=halfPiece+(p.stack.length-1)*nestingPitch/2;
 const inertia=4*center*center/3+1.25*rimRadius*rimRadius;
 const rise=Math.hypot(center,rimRadius)-center;
 const critical=Math.sqrt(2*gravity*rise/inertia);
 return {theta:0,omega:critical*ratio,center,inertia};
}
function rockInClaw(p,angle,ratio){
 // Stay below the balance point. Repeated touches cannot pump the tilt.
 if(!p.rock)p.rock={...rimPivot(p,Math.min(.85,ratio)),angle};
}
function startFall(p,dx,dz,ratio){
 if(p.inv<=1||p.angle!==null||p.y>.15||ratio<1)return;
 delete p.rock;
 p.angle=Math.atan2(dz,dx);
 p.fall=rimPivot(p,1.12+.6*Math.min(ratio-1,2));
 p.spin=0;
}
function tipImpact(a,b,nx,nz,speed){
 if(speed<18)return;
 // Use the normal component before restitution. A glancing brush or a
 // slow intake is less likely to unseat a pin than a square chassis hit.
 if(a.inv>1)startFall(a,-nx,-nz,speed/(a.stack.length>1?18:26));
 if(b.inv>1)startFall(b,nx,nz,speed/(b.stack.length>1?18:26));
}
function tipLanding(p,downSpeed){
 if(downSpeed<85||p.angle!==null)return;
 const moving=Math.hypot(p.vx,p.vz)>.5;
 // A nearly vertical drop needs a repeatable small bias, shared by peers.
 const bias=p.id*2.39996323;
 startFall(p,moving?p.vx:Math.cos(bias),moving?p.vz:Math.sin(bias),
           downSpeed/(p.stack.length>1?85:100));
}
function tipPitch(theta){
 // The pin slips out of the socket during the latter half of the fall.
 // Its two ends must be fully clear of the cup by the time it lands.
 const u=clamp((theta-.55)/(pi/2-.55),0,1);
 return nestingPitch+(2*halfPiece+.08-nestingPitch)*u*u*(3-2*u);
}
function tipPose(p,index=0){
 if(p.air){
  const {lean:tilt,yaw:angle}=p.air,along=index*nestingPitch;
  const offset=along*Math.sin(tilt);
  return {x:p.x+offset*Math.cos(angle),z:p.z+offset*Math.sin(angle),
   y:p.y+(halfPiece+along)*Math.cos(tilt)+rimRadius*Math.sin(tilt),angle,tilt};
 }
 const angle=p.angle??p.rock?.angle??0,tilt=p.righting?.theta??p.fall?.theta??p.rock?.theta??(p.angle===null?0:pi/2);
 const along=index*tipPitch(tilt),offset=along*Math.sin(tilt);
 return {x:p.x+offset*Math.cos(angle),z:p.z+offset*Math.sin(angle),
  y:p.y+(p.righting?.rise||0)+(halfPiece+along)*Math.cos(tilt)+rimRadius*Math.sin(tilt),angle,tilt};
}
// The upper pin shares the cup body until it slips free. Keep the far end
// out of goals and chassis so splitting cannot create a deep overlap
// and launch a bouncing pin. Preserve the opening between the rollers.
function deflectPin(s,p,length){
 if(length<.01)return;
 for(const g of [...s.goals,...s.bots]){
  const dx=g.x-p.x,dz=g.z-p.z,clear=g.rad+p.rad;
  if(Math.abs(dx)>clear+length||Math.abs(dz)>clear+length)continue;
  const d=Math.hypot(dx,dz);
  if(d<.001||d>=clear+length)continue;
  if(g.inv===1){
   const end={id:p.id,x:p.x+length*Math.cos(p.angle),z:p.z+length*Math.sin(p.angle)};
   if(inRollers(g,end)&&inClaw(g,end).forward>=robotSpec(g).reach-.18)continue;
  }
  const bearing=Math.atan2(dz,dx);
  const a=p.angle-bearing,offset=Math.atan2(Math.sin(a),Math.cos(a));
  const limit=Math.acos(clamp((d*d+length*length-clear*clear)/(2*d*length),-1,1));
  if(Math.abs(offset)<limit)p.angle=bearing+(offset<0?-limit:limit);
 }
}
function advancePivot(q,drag){
 const lever=q.center*Math.sin(q.theta)-rimRadius*Math.cos(q.theta);
 q.omega+=dt*(gravity*lever/q.inertia-drag*q.omega);
 q.theta=clamp(q.theta+dt*q.omega,0,pi/2);
}
function stepTipping(s){
 for(let i=s.parts.length-1;i>=0;i--){
  const p=s.parts[i],fall=p.fall;
  if(p.rock){
   advancePivot(p.rock,6);
   if(p.rock.theta===0)delete p.rock;
  }
  if(!fall){
   if(p.angle!==null&&p.y===0&&!p.vy&&(p.vx||p.vz)){
    // The field drag already damps rolling. Sliding along the axle loses
    // speed faster than rolling across it.
    const f=Math.cos(p.angle),h=Math.sin(p.angle);
    const slide=(p.vx*f+p.vz*h)*(1-Math.exp(-pieceSurface(p).axial*dt));
    p.vx-=f*slide;p.vz-=h*slide;
   }
   continue;
  }
  const t=fall.theta;
  advancePivot(fall,.24);
  const q=fall.theta;
  const travel=halfPiece*(Math.sin(q)-Math.sin(t))+rimRadius*(Math.cos(t)-Math.cos(q));
  p.x+=Math.cos(p.angle)*travel;p.z+=Math.sin(p.angle)*travel;
  p.rad=rimRadius+(2.35-rimRadius)*Math.sin(q);
  const length=(p.stack.length-1)*tipPitch(q)*Math.sin(q);
  if(length)deflectPin(s,p,length);
  const f=Math.cos(p.angle),h=Math.sin(p.angle);
  // Keep both ends of the falling assembly inside the perimeter, including
  // the instant just before the pin becomes a separate collision body.
  const w=wall-p.rad;
  p.x=clamp(p.x,-w-Math.min(0,f*length),w-Math.max(0,f*length));
  p.z=clamp(p.z,-w-Math.min(0,h*length),w-Math.max(0,h*length));
  if(q===0){delete p.fall;p.angle=null;p.spin=0;continue}
  if(q<pi/2)continue;
  delete p.fall;
  p.vx*=.7;p.vz*=.7;
  if(p.stack.length===2){
   const pin=p.stack.pop(),kick=Math.min(7,fall.omega*.42);
   loose(s,p.x+length*f,p.z+length*h,[pin],p.angle,p.y,p.vx+kick*f,p.vz+kick*h);
   s.parts.at(-1).vy=p.vy;
   p.vx-=kick*f;p.vz-=kick*h;
  }
 }
}
