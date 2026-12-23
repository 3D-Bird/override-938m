'use strict';
// Low-poly mechanisms. Distances in inches, +X forward, Y up.
// These are practice envelopes inferred from the references. Reuse NOV's
// measured link lengths and pivot axes on the two double reverse four-bars.
const conceptSpecs=(()=>{
 const result={};
 for(const [id,reach,rate,liftMax,accent] of [
   ['clawscade',7.3,32,38,0xf56027],['banshee',7.1,28,36,0x20c5a1],
   ['dr4b-air',7.22,1.12,NOV.liftMax,0xa980fc],['dr4b-roller',NOV.reach,1,NOV.liftMax,0xf4b532]
 ]){
  const track=11.55,axles=[-5.46,-.45,5.46],sides=[-1,1];
  const wheels=sides.flatMap(sign=>axles.map(x=>[x,sign]));
  const contacts=sides.flatMap(sign=>[[-7.12,.65,sign*6.8],[7.12,.65,sign*6.8],[8.24,.62,sign*4.26]]);
  result[id]={id,reach,rate,liftMax,accent,track,wheels,contacts,wheelRadius:1.625,
   radius:7.55,rear:7.25,guideSlope:1.44,guideClearance:1.4,goalSeat:reach,
   hull:[[-7.2,7.08],[-7.03,3.91],[7.2,7.08],[8.56,4.61],[id==='banshee'?10.27:id==='clawscade'?8.92:9.5,3.6]]};
 }
 for(const [id,def] of Object.entries(communityBots)){
  result[id]=communitySpec(id,result[def.base],def);
 }
 return result;
})();
function conceptHeight(r,lift){
 const spec=robotSpec(r);
 if(hasFourBar(r)){
  const {lower=NOV.lower,upper=NOV.upper}=spec;
  return Math.max(17.32,15.87+lift*lower/(lower+upper),
    lift+(mechanism(r.model)==='dr4b-roller'?8.23:7.155));
 }
 if(spec.kind==='Continuous'){
  const [a,b,c]=continuousSlides(lift,spec.liftMax);
  return Math.max(17.4,17.08+a,17.19+b,17.2+c,8.5+lift);
 }
 return Math.max(17.4,17.08+lift/3,17.19+lift*2/3,8.5+lift);
}
// The wrist pitches around the contact line. A short slide joins the
// trunnion to the carriage, allowing the load to remain plumb.
function wristAngle(r){
 const spec=robotSpec(r);
 if(spec.rotator)return r.wristRotation||0;
 if(mechanism(r.model)==='dr4b-air')return (spec.tilt??-.48)*(1-clamp(r.lift/3,0,1))-.145*(r.scoop||0);
 if(hasFixedRollers(r))return -.68*(r.scoop||0);
 return 0;
}
// Lower shafts carry a piece toward +X over a stepped bed. Upper pinch
// rollers turn the other way so the surfaces on both sides move forward.
// Share these centers with the bearing plates and rails on the fixed frame.
const throughIntakeDrums=[
 [-6.56,.94,-1],[-4.61,1.57,-1],[-2.96,2.84,-1],[-1.32,4.11,-1],[1.05,4.69,-1],
 [-6.56,6.02,1],[-3.74,8.04,1]
];
function conceptPose(r,place,flex=()=>{},wrist=()=>{},originalJaw=null){
 const id=mechanism(r.model),spec=robotSpec(r),dr=hasFourBar(r),banshee=hasFixedRollers(r),flaps=hasFlaps(r);
 const h=dr?novTravel(r):r.lift,reach=gripReach(r),rollers=r.rollerAngle||0;
 const open=clamp(r.claw??.12,0,1),toggle=r.toggleAngle||0;
 place('Chassis');
 spec.wheels.forEach(([x,side],i)=>place(spec.traction&&i%3===1?'Traction wheel':'Wheel',x,spec.wheelRadius,side*spec.track/2,0,-((side>0?r.wheelR:r.wheelL)||0)));
 if(r.model==='banshee'||r.model==='dr4b-air'){
  const feed=r.feedAngle??rollers;
  for(const [x,y,direction] of throughIntakeDrums)place('Intake drum',x,y,0,0,direction*feed);
 }
 for(const sign of [-1,1]){
  place('Drive gear',spec.axles?.[1]??-.45,spec.wheelRadius,sign*(spec.community?spec.track/2+.69:6.46),0,-((sign>0?r.wheelR:r.wheelL)||0));
  if(hasFloorFeed(r)&&spec.community){
   place('Intake drum',5.85,1.43,sign*3.1,0,rollers);
   place('Intake drum',4.26,2.28,sign*3.1,0,-rollers);
  }
  if(flaps)place('Flap',-5.48,13.2,sign*3.6,0,toggle);
  else place('Toggle wheel',-6.47,13.2,sign*3.6,0,toggle);
 }
 flex();
 const dx=reach-spec.reach;
 if(dr){
  const {pivot=2,lower=NOV.lower}=spec;
  const angle=spec.lower===spec.upper&&spec.community?linkageAngle(spec,h):novAngle(h);
  const turn=angle-(spec.lower===spec.upper&&spec.community?linkageAngle(spec,0):-pi/4);
  const back=pivot-lower*Math.cos(angle),base=13.511+lower*Math.sin(angle);
  for(const side of [-1,1]){
   for(const y of [0,3]){
    place('Lower four-bar',pivot,13.511+y,side*4.4,0,pi-angle);
    place('Upper four-bar',back,base+6.5+y,side*3.63,0,angle);
   }
   place('Reversing pivot',back,base,side*4.02);
   place('Gear',back,base+3,side*4.99,0,-turn);
   place('Gear',back,base+6.5,side*4.99,0,turn);
  }
  place('Lift crossmember',back,base+8.12);
 }else{
  const [one,two,three]=spec.kind==='Continuous'?continuousSlides(h,spec.liftMax):[h/3,2*h/3];
  place('First slide',0,one);
  place('Second slide',0,two);
  if(three!==undefined)place('Third slide',0,three);
  place('Winch',-.35,3.8,0,0,-h/2.6);
 }
 place('Carriage',dx,h);
 if(id==='dr4b-roller'&&originalJaw){
  drawNovJaw(r,dx,h,originalJaw);
  return;
 }
 // Positions after this callback are relative to the same tilting wrist
 // frame for both the renderer and the standalone CAD export.
 wrist(reach,h+3.24,wristAngle(r));
 if(spec.rotator)place('Rotator',reach,h+3.24);
 if(banshee){
  place('Roller fork',reach,h+3.24);
  for(const side of [-1,1])place('Band roller',reach+side*(spec.rollerSpacing??4.56)/2,h+3.24,0,0,-side*rollers);
 }else if(id==='dr4b-roller'){
  // Lightweight solid proxies for the supplied NOV triangle meshes in STEP.
  drawNovJaw(r,dx,h,(key,...args)=>place(key.replace(/\d$/,str=>str==='0'?' R':' L'),...args));
 }else{
  place('Yoke',reach,h+3.24);
  for(const side of [-1,1]){
   const yaw=r.model==='botty-d'?22*pi/180/.88:.51;
   place(side>0?'Jaw R':'Jaw L',reach-2.28,h+3.24,side*1.18,side*(open-.12)*yaw);
   if(!spec.motorJaw)place('Piston rod',reach-2.68,h+3.24,side*(spec.stroke===50?1.44+.86*open:1.35+.46*open),pi/2);
  }
 }
}
