'use strict';
// cannon-es runs on the host at the same fixed 120 Hz as the motors.
// Use inches, seconds and chassis-relative masses throughout. Keep the
// engine graph out of saved states, replays and WebRTC snapshots.
const fieldWorlds=new WeakMap();
const chassisGroup=1,partGroup=2,fixtureGroup=4,flightGroup=8;
// The solver applies this rate over the fixed step. Dry friction finishes
// the slide at low speed without reversing it or damping free flight.
function stopSlide(p,side){
 if(!p.vx&&!p.vz&&!p.spin)return;
 const surface=pieceSurface(p),speed=Math.hypot(p.vx,p.vz);
 const drag=dt*(side?surface.rollingDry:surface.dry);
 const keep=speed>drag?1-drag/speed:0;
 p.vx*=keep;p.vz*=keep;
 if(side&&Math.abs(p.spin)<.01)p.spin=0;
}
const upAxis=new CANNON.Vec3(0,1,0);

// A chassis disc would close off the gap between the intake rollers.
// Inside that gap the moving throat is the only contact surface.
function inRollers(r,p){
 const {forward,side}=inClaw(r,p);
 if(hasThroughIntake(r)&&forward<0)return Math.abs(side)<2.35;
 return forward>0&&(Math.abs(side)<3.9||r.guiding===p.id&&alignedForPickup(r,p));
}
class FieldBroadphase extends CANNON.SAPBroadphase {
 intersectionTest(a,b,listA,listB){
  if(a.collisionFilterGroup===chassisGroup&&b.collisionFilterGroup===partGroup&&inRollers(a.item,b.item))return;
  if(b.collisionFilterGroup===chassisGroup&&a.collisionFilterGroup===partGroup&&inRollers(b.item,a.item))return;
  super.intersectionTest(a,b,listA,listB);
 }
}
// The roller/loose-piece contacts keep their circular envelope. Opposing
// drivetrains meet the side rails instead. Use the outer contact points
// already extracted from each frame, excluding the projecting center guides.
function chassisShapes(body,r){
 const spec=robotSpec(r),outline=spec.hull??spec.contacts.map(([x,,z])=>[x,Math.abs(z)]);
 const outer=outline.filter(([,z])=>z>=spec.track/2);
 const front=Math.max(...outer.map(([x])=>x)),back=Math.min(...outer.map(([x])=>x));
 const halfWidth=Math.max(...outer.map(([,z])=>z)),halfLength=(front-back)/2,offset=(front+back)/2;
 // Extrude the planar footprint so even a deep initial overlap resolves
 // horizontally. The rail shape never participates in vertical contacts.
 const disc=new CANNON.Sphere(r.rad),rails=new CANNON.Box(new CANNON.Vec3(halfLength,halfLength,halfWidth));
 disc.collisionFilterMask=partGroup;
 rails.collisionFilterMask=chassisGroup;
 body.addShape(disc);
 body.addShape(rails,new CANNON.Vec3(offset,0,0));
 // Rectangular plate about the drive center, unit chassis mass.
 body.yawInv=1/((halfLength*halfLength+halfWidth*halfWidth)/3+offset*offset);
}
class FieldNarrowphase extends CANNON.Narrowphase {
 sphereSphere(si,sj,xi,xj,qi,qj,bi,bj,rsi,rsj,justTest){
  const hit=super.sphereSphere(si,sj,xi,xj,qi,qj,bi,bj,rsi,rsj,justTest);
  if(!justTest&&(bi.collisionFilterGroup|bj.collisionFilterGroup)===(chassisGroup|partGroup)){
   // A pin leaving the roller opening can already overlap the round
   // bumper when contact resumes. Limit only the penetration correction
   // to 5 in/s. Restitution and the actual closing velocity still apply.
   const c=this.result.at(-1),depth=si.radius+sj.radius-xi.distanceTo(xj);
   if(depth>0)c.a=Math.min(c.a,5/depth);
  }
  return hit;
 }
 boxBox(...args){
  const start=this.result.length,first=this.frictionResult.length;
  const hit=super.boxBox(...args),count=this.result.length-start;
  if(!count)return hit;
  // Enable yaw only for robot contact. A solo driver gets exactly the
  // same motor response and piece interactions as with the disc alone.
  const {bi,bj,ni}=this.result[start];
  const closing=bi.velocity.dot(ni)-bj.velocity.dot(ni);
  noteDriveImpact(bi.item,ni.x,ni.z,closing);
  noteDriveImpact(bj.item,-ni.x,-ni.z,closing);
  for(const b of [bi,bj]){
   b.invInertia.y=b.yawInv;
   b.updateInertiaWorld(true);
   b.angularVelocity.y=-b.item.omega;
  }
  // Cannon's default friction limit is based on the entire weight. At a
  // vertical rail contact, cap it by the estimated normal impulse instead.
  // Split the limit between the corners so a grazing pass can slide.
  const cm=this.currentContactMaterial;
  let depth=0;
  for(let i=0;i<count;i++){
   const c=this.result[start+i],speed=Math.max(0,c.getImpactVelocityAlongNormal());
   depth=Math.max(depth,ni.dot(bi.position)+ni.dot(c.ri)-ni.dot(bj.position)-ni.dot(c.rj));
   if(!cm.friction)continue;
   const limit=cm.friction*(1+cm.restitution)*speed/((bi.invMass+bj.invMass)*count);
   for(let j=0;j<2;j++){
    const friction=this.frictionResult[first+2*i+j];
    friction.minForce=-limit;friction.maxForce=limit;
   }
  }
  // Resolve penetration separately from velocity. A rotated setup or a
  // wedge against the wall shouldn't inject kinetic energy at rest.
  bi.position.addScaledVector(-depth/2,ni,bi.position);
  bj.position.addScaledVector(depth/2,ni,bj.position);
  return hit;
 }
}
function makeFieldWorld(){
 const world=new CANNON.World({gravity:new CANNON.Vec3(0,-gravity,0),broadphase:new FieldBroadphase()});
 world.narrowphase=new FieldNarrowphase(world);
 world.solver.iterations=12;
 Object.assign(world.defaultContactMaterial,{friction:.22,restitution:.18,contactEquationRelaxation:4});
 const tread=new CANNON.Material('tread');
 world.addContactMaterial(new CANNON.ContactMaterial(tread,tread,{friction:.22,restitution:.03}));
 return {world,tread,bodies:new Map(),frame:0};
}

// The pre-solve normal speed includes rotation at the point of impact.
// Cannon owns the impulse. Only the transition over the rim is game-specific.
function pieceImpact(event){
 const p=this.item,c=event.contact;
 if(p.air||p.angle!==null||p.y>.15)return;
 const sign=c.bi===this?-1:1,n=c.ni;
 const speed=c.getImpactVelocityAlongNormal();
 if(speed<18)return;
 const length=Math.hypot(n.x,n.z);
 const threshold=p.stack.length>1?18:26;
 if(length>.1)startFall(p,sign*n.x/length,sign*n.z/length,speed/threshold);
 else if(event.body.item.air){
  // A blow on the unsupported top rim can rock a standing piece even
  // when the centers line up exactly. Use the same tie-break as a drop.
  const yaw=length>1e-5?Math.atan2(sign*n.z,sign*n.x):p.id*2.39996323;
  startFall(p,Math.cos(yaw),Math.sin(yaw),speed/threshold);
 }
}
function fieldBody(sim,o,group,shape){
 const robot=group===chassisGroup,obstacle=group===fixtureGroup;
 const horizontal=shape==='side',flying=group===flightGroup;
 const body=new CANNON.Body({
  mass:obstacle?0:robot?1:o.stack.length/o.inv,
  fixedRotation:!horizontal,angularFactor:new CANNON.Vec3(0,1,0),
  linearDamping:0,angularDamping:0,
  collisionFilterGroup:group,
  collisionFilterMask:robot?chassisGroup|partGroup:obstacle?partGroup:
   flying?partGroup|flightGroup:partGroup|chassisGroup|fixtureGroup|flightGroup
 });
 body.item=o;body.pose=shape;
 if(robot){body.material=sim.tread;chassisShapes(body,o)}
 else if(obstacle)body.addShape(new CANNON.Sphere(o.rad));
 else {
  body.addEventListener('collide',pieceImpact);
  body.addShape(new CANNON.Sphere(rimRadius));
  if(horizontal){
   // Tapered ends leave the original 4.6265 inch pin/cup starting gap
   // intact. Multiple contact points let off-center blows spin the pin.
   for(const x of [-1.47,1.47])body.addShape(new CANNON.Sphere(rimRadius),new CANNON.Vec3(x,0,0));
  }else if(shape==='upright'||shape==='pair'){
   // Upper rims catch a falling piece. Keep a single planar contact
   // between neighbors on the tile, even when both are tall stacks.
   for(let i=1;i<=o.stack.length;i++){
    const cap=new CANNON.Sphere(rimRadius);
    if(!flying)cap.collisionFilterMask=flightGroup;
    body.addShape(cap,new CANNON.Vec3(0,i*nestingPitch,0));
   }
  }
 }
 for(const collider of body.shapes)collider.collisionFilterGroup=group;
 sim.world.addBody(body);
 sim.bodies.set(o,body);
 return body;
}
function syncBody(sim,o,group,shape){
 let b=sim.bodies.get(o);
 if(!b||b.pose!==shape||b.collisionFilterGroup!==group){
  if(b)sim.world.removeBody(b);
  b=fieldBody(sim,o,group,shape);
 }
 b.frame=sim.frame;
 const part=group===partGroup||group===flightGroup;
 const free=part&&(o.air||o.y>0||o.vy!==0);
 const side=shape==='side';
 // A shed tower starts with neighboring pieces only one nesting pitch
 // apart. Use each one's center until the separated pieces touch down.
 const height=shape==='tumble'?halfPiece*Math.cos(o.air.lean)+rimRadius*Math.sin(o.air.lean):rimRadius;
 b.position.set(o.x,(o.y||0)+height,o.z);
 b.aabbNeedsUpdate=true;
 if(group===fixtureGroup)return;
 b.linearFactor.y=free?1:0;
 if(part){
  const surface=pieceSurface(o);
  b.linearDamping=free?0:1-Math.exp(-(side?surface.roll:surface.slide));
  b.angularDamping=side&&!free?1-Math.exp(-surface.spin):0;
 }
 // Center the gravity kick on the step. The swept socket test uses
 // bottom height and the velocity at the end of the full interval.
 b.velocity.set(o.vx,free?o.vy+gravity*dt/2:0,o.vz);
 if(group===chassisGroup){
  // drive() already advanced the motor heading. Solve contacts from the
  // same initial pose as the linear motion, then add only the yaw impulse.
  b.quaternion.setFromAxisAngle(upAxis,-o.a+o.omega*dt);
  if(b.invInertia.y){
   b.invInertia.y=0;b.updateInertiaWorld(true);b.angularVelocity.y=0;
  }
 }else if(side){
  b.quaternion.setFromAxisAngle(upAxis,-o.angle);
  b.angularVelocity.set(0,-o.spin,0);
 }
 if(group===flightGroup)b.collisionFilterMask=o.air.seat===undefined?partGroup|flightGroup:0;
}
function stepDynamics(s){
 let sim=fieldWorlds.get(s);
 if(!sim){sim=makeFieldWorld();fieldWorlds.set(s,sim)}
 sim.frame++;
 for(const g of s.goals)syncBody(sim,g,fixtureGroup,'goal');
 for(const l of s.loads)syncBody(sim,l,fixtureGroup,'loader');
 for(const r of s.bots)syncBody(sim,r,chassisGroup,'chassis');
 for(const p of s.parts){
  const shape=p.air?.tumble?'tumble':p.fall||p.righting?'pivot':p.angle!==null?'side':
   p.stack.length===2?'pair':'upright';
  syncBody(sim,p,p.air?flightGroup:partGroup,shape);
 }
 // A capture, seating, or preset can remove an item between ticks.
 for(const [o,b] of sim.bodies)if(b.frame!==sim.frame){
  sim.world.removeBody(b);sim.bodies.delete(o);
 }
 sim.world.step(dt);
 for(const [o,b] of sim.bodies){
  if(!o.inv)continue;
  o.x=b.position.x;o.z=b.position.z;
  o.vx=b.velocity.x;o.vz=b.velocity.z;
  if(o.inv===1){
   if(b.invInertia.y){
    o.a+=(-b.angularVelocity.y-o.omega)*dt;
    o.omega=-b.angularVelocity.y;
   }
   continue;
  }
  if(b.pose==='side'){
   o.spin=clamp(-b.angularVelocity.y,-25,25);
   o.angle+=o.spin*dt;
  }
  if(!b.linearFactor.y){stopSlide(o,b.pose==='side');continue}
  const oldY=o.y;
  o.y+=b.position.y-b.previousPosition.y;
  o.vy=b.velocity.y-gravity*dt/2;
  if(o.air)stepDrop(s,o,oldY);
  else if(o.y<=0){
   o.y=0;tipLanding(o,-o.vy);tileRebound(o);
  }
 }
}
