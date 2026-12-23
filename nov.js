'use strict';
// NOV's double reverse four-bar has equal gear pairs but unequal arm lengths.
// Both start at -45 degrees. Their vertical travels add and their fore/aft
// travels subtract, putting the jaw roughly one inch farther out at mid-lift.
function novAngle(lift){
 return Math.asin(lift/(NOV.lower+NOV.upper)-Math.SQRT1_2);
}
// The lift's 12-tooth input pinion turns the 84-tooth arm gear. Advance
// the linkage at constant shaft speed and derive the carriage height.
const novLiftInputRpm=100,novLiftRatio=84/12;
const novLiftRate=novLiftInputRpm*2*Math.PI/(60*novLiftRatio);
// 938M has 1:1 drives on the opposing jaws and on the side rollers.
// Each jaw sweeps 0.65 radians between its stops. The roller spins
// relative to the jaw, independently of the opening command.
const novClawRpm=200,novJawTravel=.65;
const novClawSpeed=novClawRpm*2*Math.PI/60;
const novJawRate=novClawSpeed/novJawTravel;
const novJawAngle=opening=>NOV.gripAngle+novJawTravel*(opening-.12);

function advanceNovLift(lift,target,power){
 if(lift===target)return target;
 const angle=novAngle(lift),remaining=novAngle(target)-angle;
 const step=novLiftRate*power*dt;
 if(Math.abs(remaining)<=step)return target;
 const next=angle+Math.sign(remaining)*step;
 return (NOV.lower+NOV.upper)*(Math.sin(next)+Math.SQRT1_2);
}
function novReach(lift){
 return NOV.reach+(NOV.upper-NOV.lower)*(Math.cos(novAngle(lift))-Math.SQRT1_2);
}
// Lift travel follows the commanded linkage. Flex is the motion
// of the DR4B relative to the chassis. Integrate it only on the 120 Hz host
// clock so a guest, a paused match and a slow renderer see the same pose.
const dr4bWobbleGain=3;
function stepDr4b(r,lastLift){
 const q=r.liftFlex??={x:0,y:0,z:0,vx:0,vy:0,vz:0,liftSpeed:0,yaw:0,pitchRate:0,rollRate:0};
 const ext=r.lift/robotSpec(r).liftMax;
 const load=Number(!!(r.pin||r.feed?.phase==='ready'||r.feed?.phase==='swing'))+Number(!!r.cup);
 const speed=(r.lift-lastLift)/dt,change=speed-q.liftSpeed;
 const f=Math.cos(r.a),h=Math.sin(r.a),dx=r.vx-r.prevVx,dz=r.vz-r.prevVz;
 // Use the unscaled spring rates. The arm and chassis gains are independent.
 const pitchRate=r.foreRock?.rate||0,rollRate=r.sideRock?.rate||0;
 // Local velocity impulses include turning about the drive center and
 // the change in mast velocity as the chassis rocks back onto its wheels.
 const forward=f*dx+h*dz-24*(pitchRate-q.pitchRate);
 const momentArm=robotSpec(r).reach+(novReach(r.lift)-NOV.reach);
 const side=f*dz-h*dx+(r.omega-q.yaw)*momentArm-24*(rollRate-q.rollRate);
 q.liftSpeed=speed;q.yaw=r.omega;q.pitchRate=pitchRate;q.rollRate=rollRate;
 const gain=ext*(.31+.03*load);
 q.vx+=gain*(clamp(forward,-16,16)+change*.38)/24;
 q.vz+=gain*clamp(side,-16,16)/24;
 q.vy-=(.035+.115*ext)*change;
 // A loaded, extended four-bar has a lower natural frequency. Estimate
 // damping for a brief settling motion with no artificial idle vibration.
 const w=2*pi*(4.8-1.25*ext)/(1+.045*load);
 const damp=Math.exp(-2*.245*w*dt);
 q.vx=(q.vx-w*w*q.x*dt)*damp;
 q.vz=(q.vz-w*w*q.z*dt)*damp;
 q.vy=(q.vy-1.32*w*w*q.y*dt)*damp;
 q.x+=q.vx*dt;q.z+=q.vz*dt;q.y+=q.vy*dt;
 if(Math.abs(q.x)+Math.abs(q.vx)/w<.000008)q.x=q.vx=0;
 if(Math.abs(q.z)+Math.abs(q.vz)/w<.000008)q.z=q.vz=0;
 if(Math.abs(q.y)+Math.abs(q.vy)/w<.0002)q.y=q.vy=0;
}
function novTravel(r){
 const bounce=.115*Math.tanh((r.liftFlex?.y||0)/.115);
 return clamp(r.lift+dr4bWobbleGain*bounce,0,robotSpec(r).liftMax);
}
// Limit the combined angular flex to 1.20 degrees about the middle of
// the lower hinge pair. Keep the wheels, rear intake and frame fixed.
function dr4bFrame(r){
 const q=r.liftFlex;
 if(!q||(!q.x&&!q.z))return null;
 const length=Math.hypot(q.x,q.z);
 const scale=dr4bWobbleGain*.007*Math.tanh(length/.007)/length;
 const pitch=q.x*scale,roll=q.z*scale;
 const [origin,bottom]=NOV.axes.lowerBottom,x=robotSpec(r).pivot??origin,y=(bottom+NOV.axes.lowerTop[1])/2;
 const c=Math.cos(pitch),s=Math.sin(pitch),up=x*s+y*c;
 return {x:r.x,z:r.z,a:r.a,pitch,roll,shiftX:x*(1-c)+y*s,
         rise:y-up*Math.cos(roll),shiftZ:up*Math.sin(roll)};
}
function dr4bPoint(r,x,y,z=0){
 const frame=dr4bFrame(r);
 return frame?localTiltPoint(frame,x,y,z):{x,y,z};
}
function novFlipper(lift,flip=0){
 const angle=flip*130*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const x=NOV.pinX-NOV.flipX,y=NOV.pinY-NOV.flipY;
 return {x:novReach(lift)-NOV.reach+NOV.flipX+c*x-s*y,
  y:lift+NOV.flipY+s*x+c*y,angle,lean:-angle-19*Math.PI/180};
}
function novHeight(lift,flip=0){
 const {angle}=novFlipper(lift,flip),c=Math.cos(angle),s=Math.sin(angle);
 let top=NOV.carriageTop;
 for(const [x,y] of NOV.contour)top=Math.max(top,NOV.flipY+s*x+c*y);
 return Math.max(NOV.height,NOV.backTop+lift*NOV.lower/(NOV.lower+NOV.upper),top+lift);
}
function drawNov(r,detailed,mount,beginLift){
 const {axes,lower,upper}=NOV;
 const lift=novTravel(r),theta=novAngle(lift),turn=theta+Math.PI/4;
 const swing=Math.cos(theta)-Math.SQRT1_2;
 const backX=-lower*swing,backY=lift*lower/(lower+upper),dx=(upper-lower)*swing;
 const rollers=r.rollerAngle||0,feed=r.feedAngle??rollers;
 function axle(key,angle,x=0,y=0){
  const [u,v]=axes[key];
  mount(key,x+u,y+v,0,0,angle);
 }
 mount('frame');
 NOV.wheels.forEach(([,side],i)=>axle('wheel'+i,-((side>0?r.wheelR:r.wheelL)||0)));
 // The rear intake is fixed to the chassis. Its two 36T gears reverse
 // the lower drive, and 16T sprockets drive the two 8T shafts.
 axle('rearRoller',-feed);
 axle('floorRoller',feed);
 axle('feed',-feed/2);
 axle('reverse',feed/2);
 for(let i=0;i<2;i++){
  const phase=(i?r.wheelL:r.wheelR)||0;
  NOV.gears.forEach(([,teeth],j)=>axle('gear'+i+j,(j%2?-1:1)*phase*84/teeth));
 }

 beginLift();
 axle('lowerBottom',-turn);
 axle('lowerTop',-turn);
 if(detailed){
  const band=clamp(Math.round(turn*NOV.bandSteps*2/Math.PI),0,NOV.bandSteps);
  mount('band'+band,...axes.lowerTop,0,0,-turn);
 }
 mount('back',backX,backY);
 axle('liftMotor',turn*novLiftRatio,backX,backY);
 axle('upperBottom',turn,backX,backY);
 axle('upperTop',turn,backX,backY);
 mount('carriage',dx,lift);
 const angle=novFlipper(lift,r.flip).angle;
 axle('flipper',angle,dx,lift);
 mount('shroud',dx+NOV.flipX,lift+NOV.flipY,0,0,angle);

 drawNovJaw(r,dx,lift,mount);
}
function drawNovJaw(r,dx,lift,mount){
 const {hinge,hingeOffset,axes}=NOV,rollers=r.rollerAngle||0;
 // The CAD shows the jaws slightly open. Rotate both gears about their
 // bearing centres, then orbit each roller and its motor sprocket together.
 for(let i=0;i<2;i++){
  const sign=i?-1:1;
  const open=sign*novJawAngle(r.claw??.12),c=Math.cos(open),s=Math.sin(open);
  const x=dx+hinge,z=sign*hingeOffset;
  mount('jaw'+i,x,lift,z,open);
  for(const key of ['roller'+i,'motor'+i]){
   const [u,,v]=axes[key],a=u-hinge,b=v-z;
   mount(key,x+c*a-s*b,lift,z+s*a+c*b,open-sign*rollers);
  }
 }
}
