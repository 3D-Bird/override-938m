'use strict';
// Chassis rocking at 120 Hz, in inches and seconds. Wheel locations come
// from the 938M export. Mass fractions and damping are practice estimates.
function wheelSupport(spec){
 const axles=spec.wheels.map(([x,side])=>[x,side*spec.track/2]);
 const frontAxle=(Math.max(...axles.filter(w=>w[1]>0).map(w=>w[0]))+
                  Math.max(...axles.filter(w=>w[1]<0).map(w=>w[0])))/2;
 const rearAxle=-Math.min(...axles.map(w=>w[0]));
 return {axles,rearAxle,frontAxle,wheelRadius:spec.wheelRadius||1.625};
}
const standardSupport=wheelSupport(ROBOT),{axles}=standardSupport;
const novSupport=typeof NOV==='undefined'?null:wheelSupport(NOV);
// Cap the lower half at the original response. Retain the upper half
// of the existing curve, which levels out at half gain by 75% travel.
function chassisTiltGain(r){
 const extension=r.lift/robotSpec(r).liftMax;
 const t=clamp((extension-.25)*2,0,1);
 const blend=t*t*(3-2*t);
 return 3*2**Math.min(0,1-2*blend);
}
function localTiltPoint(r,x,y,z){
 const cp=Math.cos(r.pitch),sp=Math.sin(r.pitch),cr=Math.cos(r.roll),sr=Math.sin(r.roll);
 const up=x*sp+y*cp;
 const u=x*cp-y*sp+r.shiftX,w=z*cr-up*sr+r.shiftZ;
 return {x:u,y:up*cr+z*sr+r.rise,z:w};
}
function chassisPoint(r,x,y,z){
 const f=Math.cos(r.a),h=Math.sin(r.a),p=localTiltPoint(r,x,y,z);
 return {x:r.x+p.x*f-p.z*h,y:p.y,z:r.z+p.x*h+p.z*f};
}
function rockAxis(){
 return {a:0,angle:0,rate:0,air:false};
}
function rock(r,axis,acc,h,back,front){
 // The tire and frame absorb a short collision impulse over several steps.
 axis.a+=(clamp(acc,-2500,2500)-axis.a)*(1-Math.exp(-dt/.019));
 if(Math.abs(axis.a)<.01)axis.a=0;
 const dir=Math.sign(axis.angle||axis.a)||1;
 const b=dir>0?back:front;
 const a=axis.a*dir,theta=Math.abs(axis.angle);
 const critical=Math.atan2(b,h),c=Math.cos(theta),s=Math.sin(theta);
 // Accelerating the contact patch generates an overturning moment.
 // Until it exceeds the restoring moment, all tires stay loaded.
 const torque=a*(h*c+b*s)-386*(b*c-h*s);
 if(theta>0||torque>0){
  // A taller lift changes both the height and the distribution of mass.
  // Lower the damping progressively, keeping small stowed motions quiet.
  const extension=clamp(r.lift/robotSpec(r).liftMax,0,1);
  const inertia=(2.15-.74*extension)*h*h+b*b+14;
  const fraction=theta/critical;
  // Free contact trials in Bullet can roll the raised chassis right over.
  // Apply a progressive restoring torque only near the balance point to
  // keep the near-tip recoverable, even if reverse is held throughout.
  const recovery=386*b*.73*clamp((fraction-.65)/.31,0,1)**2;
  const brake=axis.rate*dir<0 ? 1.1 : 4.3-2.6*extension+7.8*clamp((fraction-.6)/.3,0,1);
  axis.rate+=dt*(dir*(torque-recovery)/inertia-brake*axis.rate);
  axis.angle+=dt*axis.rate;
  if(axis.angle*dir<=0){
   if(axis.air&&Math.abs(axis.rate)>.3)r.landCount++;
   axis.angle=axis.rate=0;axis.air=false;
  }else{
   if(Math.abs(axis.angle)>.035)axis.air=true;
   if(Math.abs(axis.angle)>.965*critical){
    axis.angle=dir*.965*critical;
    if(axis.rate*dir>0)axis.rate=0;
   }
  }
 }
 // Limit tire flex to about 0.57 degrees before a wheel comes off the tile.
 return axis.angle+.010*clamp(axis.a*h/(386*b),-1,1);
}
function stepStability(r){
 const f=Math.cos(r.a),u=Math.sin(r.a);
 const dx=(r.vx-r.prevVx)/dt,dz=(r.vz-r.prevVz)/dt;
 // Estimate the rise of the combined mass of the cascaded stages,
 // carriage and payload. The carried pieces also shift it toward the claw.
 const spec=robotSpec(r);
 const {axles,rearAxle,frontAxle,wheelRadius}=isNov(r)?novSupport:isConcept(r)?(spec.support??=wheelSupport(spec)):standardSupport;
 const transit=r.feed?.phase==='through';
 const pin=r.pin||!transit&&isPin(r.feed?.item) ? .027 : 0,cup=r.cup||!transit&&r.feed&&!isPin(r.feed.item) ? .019 : 0;
 const moving=transit?r.feed.stack.reduce((m,item)=>m+(isPin(item)?.027:.019),0):0;
 const pos=transit?throughPose(r):{x:0,y:0};
 const load=pin+cup,mass=1+load+moving;
 const h=(4.9+.27*r.lift+moving*pos.y+load*(r.lift+3.24)+(r.cup?pin*3.25:0))/mass;
 const reach=isNov(r)?novReach(r.lift):gripReach(r);
 const bias=(.05+moving*pos.x+load*reach-(r.feed?.phase==='ready'?reach*.027:0))/mass;
 // Estimated contact patch inset under lateral load. Match the turn
 // response from the six-wheel hull trial without moving the CAD wheels.
 const half=robotSpec(r).track/2-.14;
 const fore=r.foreRock??=rockAxis(),side=r.sideRock??=rockAxis();
 const pitch=rock(r,fore,dx*f+dz*u,h,rearAxle+bias,frontAxle-bias);
 const roll=rock(r,side,dz*f-dx*u,h,half,half);
 r.balance=clamp(Math.hypot(Math.tan(pitch)*h/(pitch>0?rearAxle+bias:frontAxle-bias),
                            Math.tan(roll)*h/half),0,1);
 // Apply once after traction and recovery, before seating the wheels.
 const gain=chassisTiltGain(r);
 r.pitch=gain*pitch;
 r.roll=gain*roll;
 if(!r.pitch&&!r.roll){r.rise=r.shiftX=r.shiftZ=0;return}
 const cp=Math.cos(r.pitch),sp=Math.sin(r.pitch),cr=Math.cos(r.roll),sr=Math.sin(r.roll);
 r.peakTilt=Math.max(r.peakTilt,Math.acos(cp*cr));
 // Roll about the lowest axle until the outer rail touches the tile.
 let lowest=Infinity;
 for(const [x,z] of axles){
  const up=x*sp+wheelRadius*cp,y=up*cr+z*sr;
  if(y>=lowest)continue;
  lowest=y;
  r.shiftX=x*(1-cp)+wheelRadius*sp;
  r.shiftZ=z*(1-cr)+up*sr;
 }
 r.rise=wheelRadius-lowest;
 for(const [x,y,z] of robotSpec(r).contacts){
  const height=(x*sp+y*cp)*cr+z*sr;
  if(height+r.rise<0)r.rise=-height;
 }
}
