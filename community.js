'use strict';
// Practice builds based on published mechanism descriptions and dimensions.
// All mesh construction is local. No model downloads at run time.
// Axis convention: +X toward the gripper. Distances in inches, stroke in mm.
// Speeds are practice settings, not tournament performance measurements.
const communityBots={
 'team1509':{
  name:'1509R Concept',kind:'DR4B',source:'Reconstruction',base:'dr4b-air',
  equipment:'50 mm pneumatic claw and floor intake',
  credit:'Team 1509R · May 7 Override Concept Bot. The mirrored lift, 50 mm cylinder and intake follow the Onshape concept. The gearing uses 36 and 60 tooth gears with a 600 rpm cartridge.',
  url:'https://cad.onshape.com/documents/1adbd9bc1c73c2427d1771a0/w/e842d6b7500cc3935959ca32/e/81926a82865b6a8e4a280499',
  reach:7.18,rate:1.06,liftMax:NOV.liftMax,accent:0xef3a44,stroke:50,
  track:11.8,axles:[-5.38,0,5.38],rpm:600*36/60,accel:1.06,traction:true,floor:true,tilt:-.39
 },
 'botty-d':{
  name:'Botty DR4B',kind:'DR4B',source:'CAD dimensions',base:'dr4b-air',
  equipment:'Equal 14 in links and a 25 mm claw',
  credit:'Botty Override 26–27 · Assembly 3. Wheel centers, channel lengths and cylinder stroke come from measurements of the public Onshape build documented by AaravHEHE. The linkage and mounts are reconstructed.',
  url:'https://github.com/AaravHEHE/robotics-sim/blob/main/data/builds/dr4b.build.json',
  reach:7.4,rate:.96,liftMax:34.9,accent:0x85cd41,stroke:25,
  track:12.90,axles:[-5.5,1,4.5],rpm:320,accel:.97,floor:false,lower:14,upper:14,pivot:4.475,tilt:0
 },
 'botty-c':{
  name:'Botty Banshee',kind:'Cascade',source:'CAD dimensions',base:'banshee',
  equipment:'Three stages and twin flex rollers',
  credit:'Botty Override Rework · Cascade. Wheel positions follow the published Onshape measurements. The Banshee wrist uses 1.625 in flex wheels on 3.3 in centers, inspired by Caleb Hunter’s gripper and the builds documented by AaravHEHE.',
  url:'https://github.com/AaravHEHE/robotics-sim/blob/main/docs/onshape-import.md',
  reach:7.32,rate:30,liftMax:37,accent:0xad68fa,rollerSpacing:3.30,
  track:10.78,axles:[-4.39,-.5,4.89],rpm:360,accel:1.13,floor:true
 },
 'ak-inno':{
  name:'AK Inno',kind:'DR4B',source:'Hybrid',base:'dr4b-roller',
  equipment:'Roller claw with the 938M jaw assembly',
  credit:'Inspired by the roller claw in BryanOlsen2025x’s AK Dr4B Cad. This practice build pairs a reconstructed four-bar with the simulator’s 938M NOV roller and motor meshes.',
  url:'https://github.com/AaravHEHE/robotics-sim/blob/main/docs/onshape-import.md',
  reach:NOV.reach,rate:1.18,liftMax:NOV.liftMax,accent:0x30bde5,
  track:11.55,axles:[-5.1,-.45,5.1],rpm:375,accel:1,floor:false
 },
 'platt1':{
  name:'PLATT1 Driftless',kind:'Continuous',source:'Reconstruction',base:'dr4b-air',
  equipment:'Sequential slides, wrist and low intake',
  credit:'PLATT1 Driftless · VEX U. Inspired by its continuous lift, grabber and guides. Adapted to this field with estimated V5 dimensions, a tilting wrist and rear toggle wheels.',
  url:'https://github.com/Driftless-VexU/Override26-27/tree/main/Override%20CAD',
  reach:7.26,rate:27,liftMax:39.2,accent:0xff8534,stroke:25,tilt:-.58,
  track:11.92,axles:[-5.6,-.45,5.55],rpm:340,accel:.93,floor:true
 },
 'gears':{
  name:'3134G GEARS',kind:'Cascade',source:'Reconstruction',base:'clawscade',
  equipment:'Motorized claw and twin toggle flaps',
  credit:'Team 3134G GearShift · GEARS. The multi-stage cascade and motorized gripper follow the team’s published overview. Toggle flaps and drive settings are practice additions.',
  url:'https://www.3134g.com/',
  reach:7.16,rate:35,liftMax:37.5,accent:0xf4bc36,motorJaw:true,
  track:11.45,axles:[-5.14,-.45,5.14],rpm:400,accel:.94,floor:false
 },
 'proto929':{
  name:'929K Prototype VI',kind:'DR4B',source:'Hybrid',base:'dr4b-roller',
  equipment:'Mixed wheels and 938M roller claw',
  credit:'Team 929K · Prototype VI chassis and gear assemblies. A practice drivetrain with center traction wheels carries the simulator’s DR4B and 938M roller claw. The team published drivetrain files only.',
  url:'https://github.com/papson0/929K-RobotCAD/tree/main/2025-2026%20OVERRIDE/CAD%20Prototype%20VI',
  reach:NOV.reach,rate:.91,liftMax:NOV.liftMax,accent:0x4f84f6,
  track:12.1,axles:[-5.44,0,5.44],rpm:300,accel:1.19,traction:true,floor:false
 },
 'liu-wrist':{
  name:'Liu Rotator',kind:'Cascade',source:'Hybrid',base:'clawscade',
  equipment:'Rotating wrist with a 180° flip',
  credit:'Inspired by Ken Liu’s Lift Arm and Rotating Claw concept. The wrist, travel and cascade base are original practice geometry. Flip a single pin with F or a single cup with R to turn the wrist.',
  url:'https://github.com/AaravHEHE/robotics-sim/blob/main/docs/onshape-import.md',
  reach:7.25,rate:29.5,liftMax:38,accent:0x16c9bc,stroke:25,rotator:true,
  track:11.55,axles:[-5.46,-.45,5.46],rpm:345,accel:1.09,floor:false
 },
 'shree55':{
  name:'Shree 55W',kind:'Cascade',source:'Hybrid',base:'clawscade',
  equipment:'Six-motor base and Clawscade lift',
  credit:'Shreesinha · 55 watt drivetrain. Four 11 W motors and two 5.5 W motors drive 3.25 in wheels. This build interprets 5:3 as a speed increase from 200 rpm and adds the Clawscade superstructure.',
  url:'https://www.vexforum.com/t/55-watt-drivetrain-cad-design/146874',
  reach:7.3,rate:31,liftMax:38,accent:0xff6ca4,stroke:25,
  track:11.5,axles:[-5.45,0,5.45],rpm:200*5/3,accel:1.14,traction:true,floor:false
 }
};
function communitySpec(id,base,def){
 const {track,axles,reach}=def,side=track/2+.99;
 const wheels=[-1,1].flatMap(s=>axles.map(x=>[x,s]));
 const contacts=[-1,1].flatMap(s=>[[-7.12,.65,s*side],[7.12,.65,s*side],[8.24,.62,s*4.26]]);
 // Fit the guide and moving assembly in the start-zone preview as well.
 const nose=def.base==='banshee'?reach+2.73:def.base==='dr4b-roller'?9.55:reach+1.73;
 const hull=[[-7.2,side+.26],[-7.03,3.91],[7.2,side+.26],[8.56,4.61],[nose,3.6]];
 return {...base,lower:NOV.lower,upper:NOV.upper,pivot:2,...def,id,community:true,wheels,contacts,
   hull,goalSeat:reach,radius:Math.max(7.55,side+.09)};
}
// Sequential winching. The innermost stage extends before it pulls the
// preceding one along. Keep all stages nested when reversing partway.
function continuousSlides(h,max){
 const step=max/4;
 return [Math.max(0,h-3*step),Math.max(0,h-2*step),Math.max(0,h-step)];
}
function linkageAngle(spec,h){
 // Vertical offset between the fixed shoulder and the lower carriage joint.
 return Math.asin((h-18.031)/(spec.lower+spec.upper));
}
function advanceCommunityLift(spec,h,target,power){
 const a=linkageAngle(spec,h),end=linkageAngle(spec,target),step=novLiftRate*power*dt;
 if(Math.abs(end-a)<=step)return target;
 return 18.031+(spec.lower+spec.upper)*Math.sin(a+Math.sign(end-a)*step);
}
function communityInstructions(id){
 const r={model:id},spec=robotSpec(r);
 if(hasFixedRollers(r))return 'Lower the cascade and hold '+keyText('e')+' or RT. The two flex rollers pull in an upright stack or right a loose pin or cup. Reverse them with RB.';
 if(jawOnly(r)){
  const type=spec.motorJaw?'motorized':'pneumatic';
  const flip=spec.rotator?' With one piece held, '+keyText('f')+' flips a pin and '+keyText('r')+' flips a cup.':'';
  return 'Lower the lift and center an upright piece or stack between the open jaws. Close the '+type+' claw with '+keyText('p')+' or D-pad down, or hold '+keyText('e')+' or RT for automatic grip.'+flip;
 }
 if(hasFloorFeed(r))return 'Lower the wrist and hold '+keyText('e')+' or RT. The intake takes an upright stack or lifts a tipped pin or cup. Keep the intake running until the wrist levels.'+
   (spec.kind==='Continuous'?' The innermost slide extends first.':'');
 return 'Lower the roller claw and hold '+keyText('e')+' or RT to take an upright pin, cup or stack. Use RB to eject. Stop the rollers between pickups.';
}
function communityCredit(id){
 const m=communityBots[id];
 return `<details class="buildSource"><summary>Design and practice settings</summary>
 <p>${safe(m.credit)}</p>
 <p>${safe(m.kind)} lift · ${m.liftMax.toFixed(1)} in travel · ${m.track.toFixed(2)} in track · ${Math.round(m.rpm)} rpm at the wheels. Speeds and handling are estimates.</p>
 <p><a href="${safe(m.url)}" target="_blank" rel="noopener noreferrer">View source</a></p></details>`;
}
