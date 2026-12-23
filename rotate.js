'use strict';
// Practice adaptation of Ken Liu's rotating claw concept. All dimensions
// here are estimates in inches. The fixed carriage supports two short
// trunnions, leaving the space between the jaws free for the game piece.
function rotatorSolids(key,detail=true){
 if(!['Carriage','Rotator','Yoke','Jaw R','Jaw L','Piston rod'].includes(key))return null;
 const solids=[],sides=[-1,1],spec=conceptSpecs['liu-wrist'];
 const teal=spec.accent,ink=0x162639,metal=0xc8d4dd,edge=0xefefe7,
  slate=0x54687c,brass=0xffac35,pad=0x111721,sea=0x117c83;
 // Extrude a counterclockwise profile in XY or XZ. X cross Z points
 // down, so the XZ plates are extruded from their top faces.
 function extrude(profile,center,depth,color,xz=false){
  const n=profile.length,points=[],faces=[],cap=[];
  for(const sign of sides){
   const level=center+(xz?-sign:sign)*depth/2;
   for(const [x,v] of profile)points.push(xz?[x,level,v]:[x,v,level]);
  }
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   cap.push(i);faces.push([i,j,n+j,n+i]);
  }
  faces.push(cap.map(i=>n+i),cap.reverse());
  solids.push({points,faces,color});
 }
 function beam(x,y,u,v,z,h,d,color,xz=false){
  const k=h/(2*Math.hypot(u-x,v-y)),a=(v-y)*k,b=(x-u)*k;
  extrude([[x+a,y+b],[u+a,v+b],[u-a,v-b],[x-a,y-b]],z,d,color,xz);
 }
 const box=(x,y,z,w,h,d,c)=>beam(x-w/2,y,x+w/2,y,z,h,d,c);
 function disk(x,y,z,r,d,c,n=12,xz=false){
  const ring=[];
  for(let j=0;j<n;j++){
   const a=2*Math.PI*j/n;
   ring.push([x+r*Math.cos(a),y+r*Math.sin(a)]);
  }
  extrude(ring,z,d,c,xz);
 }
 const pin=(x,y,z,r,h,c,n=10)=>disk(x,z,y,r,h,c,n,true);
 const axle=spec.reach,hub=3.24;
 if(key==='Carriage'){
  // A triangulated fork takes the load from the inner slide and carries
  // the wrist bearings outside the swept volume of the pneumatic fingers.
  for(const s of sides){
   const z=3.94*s;
   box(2.17,4.93,2.58*s,.65,7.14,.42,slate);
   box(2.47,4.93,2.58*s,.13,7.14,.56,metal);
   for(const y of [2.17,7.77]){
    disk(2.17,y,2.58*s,.4,.84,teal);
    disk(2.17,y,2.58*s,.15,.9,ink,8);
   }
   beam(2.17,7.67,axle,hub,z,.55,.29,ink);
   beam(2.17,7.67,axle,hub,z+.16*s,.19,.06,teal);
   beam(2.17,3.45,axle,hub,z,.54,.31,metal);
   beam(2.17,3.45,4.64,5.52,z,.32,.25,slate);
   beam(4.64,5.52,5.57,3.34,z,.31,.25,slate);
   for(const [x,y] of [[2.17,7.67],[2.17,3.45],[4.64,5.52],[5.57,3.34],[axle,hub]]){
    disk(x,y,z,.36,.44,sea);
    disk(x,y,z+.23*s,.21,.09,edge,8);
    disk(x,y,z+.29*s,.12,.07,ink,6);
   }
   if(detail)for(let j=1;j<=8;j++)box(2.45+j*.48,3.44-j*.02,z+.16*s,.18,.19,.03,ink);
   // Reduction drive under a two-tone casing.
   box(5.29,4.05,z+.38*s,1.8,1.03,.62,ink);
   box(5.29,4.05,z+.7*s,1.57,.8,.11,slate);
   box(5.93,4.05,z+.77*s,.15,.8,.08,brass);
   if(detail)for(let j=0;j<4;j++)box(4.75+j*.24,4.05,z+.77*s,.11,.51,.08,ink);
   disk(axle,hub,z,.46,.42,ink,16);
   disk(axle,hub,z+.23*s,.33,.11,teal,12);
   disk(axle,hub,z+.31*s,.15,.1,edge,6);
  }
  for(const y of [3.45,7.67])box(2.17,y,0,.56,.55,8.02,ink);
  box(2.48,7.67,0,.12,.31,7.72,teal);
 }else if(key==='Rotator'){
  for(const s of sides){
   const z=s*3.48;
   // The brass witness mark follows the drive wheel through the flip.
   disk(0,0,z,1.21,.24,sea,24);
   disk(0,0,z+s*.13,1.1,.06,teal,24);
   disk(0,0,z+s*.17,.88,.04,ink,20);
   disk(0,0,z+s*.11,.41,.42,metal);
   for(let j=0;j<6;j++){
    const a=j*Math.PI/3,c=Math.cos(a),d=Math.sin(a);
    beam(.29*c,.29*d,.95*c,.95*d,z+s*.2,.19,.08,teal);
    if(detail)disk(.75*c,.75*d,z+s*.25,.08,.06,edge,6);
   }
   if(detail)for(let j=0;j<24;j++){
    const a=j*Math.PI/12,c=Math.cos(a),d=Math.sin(a);
    beam(1.16*c,1.16*d,1.32*c,1.32*d,z,.16,.24,teal);
   }
   disk(0,1,z+s*.2,.155,.11,brass,8);
   for(const t of sides){
    beam(-2.48,t*.45,0,t*.27,s*3.51,.23,.25,metal);
    beam(-2.46,t*.45,-1.26,0,s*3.51,.19,.17,slate);
   }
   disk(-2.43,0,s*3.31,.58,.33,ink);
   disk(-2.43,0,s*3.49,.31,.11,teal);
   disk(-2.43,0,s*3.57,.16,.08,brass,6);
  }
 }else if(key==='Yoke'){
  for(const t of sides){
   box(-2.39,t*.45,0,.34,.23,6.73,slate);
   box(-2.39,t*.575,0,.27,.05,4.38,teal);
   pin(-2.28,0,t*1.18,.23,1.96,metal);
   for(const s of sides)pin(-2.28,s*1.02,t*1.18,.16,.09,brass,6);
   disk(-2.68,.06,t*.89,.31,.15,ink);
  }
  disk(-2.68,.06,0,.26,1.79,metal);
  disk(-2.68,.06,0,.27,.52,teal);
 }else if(key==='Piston rod'){
  // Local X becomes the cylinder axis when mounted with 90 degrees yaw.
  box(0,.06,0,1.15,.16,.16,edge);
 }else{
  const s=key==='Jaw R'?1:-1;
  // Mirrored paired hooks share compliant pads at two contact stations.
  const outline=[[0,0],[.95,.62],[1.62,.74],[2.91,.74],[3.53,.46],[3.82,-.12]];
  for(let i=1;i<outline.length;i++){
   const [x,z]=outline[i-1],[u,v]=outline[i];
   for(const t of sides)beam(x,z*s,u,v*s,t*.76,.34,.24,i===5?brass:t>0?teal:metal,true);
   if(i===2||i===4)pin(u,0,v*s,.18,1.54,slate);
   if(i===1||i===3||i===5){
    pin(u,0,v*s,.24,1.34,pad);
    pin(u,0,v*s,.12,1.94,edge,8);
   }
  }
  box(2.27,0,s*.63,1.57,1.24,.31,pad);
  if(detail)for(let i=0;i<5;i++)box(1.75+i*.26,0,s*.81,.105,1.17,.085,sea);
  for(const t of sides)pin(0,t*.76,0,.32,.24,ink);
  beam(0,0,-.36,s*.64,.06,.27,.28,slate,true);
  pin(-.36,.06,s*.64,.145,.5,brass,8);
 }
 return solids;
}
