'use strict';
// Driver-only state. A fresh robot on restart has no previous opponent or
// contact timer, and these references never enter the field snapshot.
const partnerDefenseMemory=new WeakMap();

function partnerIntercept(s,r,m){
 // Prefer a loaded rival and give the current pursuit some continuity.
 // Leave a scoring lane clear for Red 1 even if an opponent is in it.
 let best=Infinity,mark;
 for(const b of s.bots)if(b.c!==r.c){
  const cost=dist(r,b)-(b.pin||b.cup||b.feed?22:0)-(b===m.mark?12:0)+
   (dist(s.bots[0],b)<23?26:0);
  if(cost<best){best=cost;mark=b}
 }
 m.mark=mark;
 if(!mark)return null;
 // Meet the approach to the socket, not the robot's current position.
 const speed=Math.hypot(mark.vx,mark.vz);
 const goal=nearest(s.goals,mark,g=>g.c!==r.c&&placement(mark,g).length);
 const moving=speed>8;
 const a=moving?Math.atan2(mark.vz,mark.vx):goal?Math.atan2(goal.z-mark.z,goal.x-mark.x):mark.a;
 const lead=clamp(speed*.5,17,25);
 return {x:clamp(mark.x+lead*Math.cos(a),-57,57),z:clamp(mark.z+lead*Math.sin(a),-57,57)};
}

// A goal and a stationary teammate can close off the direct approach.
// Find a way around them on the tile grid, rechecking as the driver moves.
function partnerWaypoint(s,r,m,target){
 if(s.elapsed<m.next&&dist(target,m.target)<10)return m.waypoint||target;
 m.next=s.elapsed+.25;m.target=target;m.waypoint=null;
 const blocked=(a,b)=>m.fixed.some(o=>{
  const x=b.x-a.x,z=b.z-a.z;
  const t=clamp(((o.x-a.x)*x+(o.z-a.z)*z)/(x*x+z*z||1),0,1);
  const clearance=r.rad+o.rad+(o.inv?3:1);
  return t>0&&Math.hypot(o.x-a.x-t*x,o.z-a.z-t*z)<clearance;
 });
 if(!blocked(r,target))return target;
 const cells=new Set(),queue=[{x:r.x,z:r.z}];
 let closest=queue[0];
 for(let i=0;i<queue.length;i++){
  const here=queue[i];
  if(dist(here,target)<dist(closest,target))closest=here;
  if(dist(closest,target)<5)break;
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   const x=Math.round(here.x/7.5)+dx,z=Math.round(here.z/7.5)+dz,id=z*17+x;
   if(Math.abs(x)>8||Math.abs(z)>8||cells.has(id))continue;
   const p={x:x*7.5,z:z*7.5,prev:here};
   if(blocked(here,p))continue;
   cells.add(id);queue.push(p);
  }
 }
 if(!closest.prev)return target;
 while(closest.prev.prev&&blocked(r,closest))closest=closest.prev;
 m.waypoint=closest;
 return closest;
}

// Compare short straight approaches against the actual posts and chassis.
// Reverse when that saves a half-turn. Ease off before entering contact.
function partnerSteer(s,r,m,target,limit){
 const d=dist(target,r);
 if(d<1.8)return [0,0];
 const bearing=Math.atan2(target.z-r.z,target.x-r.x),reach=Math.min(d,22);
 let best=-Infinity,aim=bearing;
 for(let i=-10;i<=10;i++){
  const a=bearing+i*pi/12,x=Math.cos(a),z=Math.sin(a);
  let value=Math.cos(a-bearing)+.2*Math.cos(a-(m.aim??bearing));
  if(Math.abs(r.x+reach*x)>62||Math.abs(r.z+reach*z)>62)value-=3;
  for(const o of m.obstacles){
   const dx=o.x-r.x,dz=o.z-r.z;
   const along=clamp(dx*x+dz*z,0,reach);
   if(!along)continue;
   const gap=Math.hypot(dx-along*x,dz-along*z);
   const safe=r.rad+o.rad+(o.c===r.c&&o.inv===1?6:2);
   if(gap<safe)value-=.55*(safe-gap);
  }
  if(value>best){best=value;aim=a}
 }
 m.aim=aim;
 const align=Math.cos(aim-r.a),sign=align<0?-1:1;
 let power=Math.min(limit,d*.07);
 for(const b of s.bots)if(b!==r){
  const along=(b.x-r.x)*Math.cos(aim)+(b.z-r.z)*Math.sin(aim);
  if(along>0)power=Math.min(power,clamp((dist(r,b)-r.rad-b.rad-1)*.06,0,limit));
 }
 return [sign*Math.cos(aim),sign*Math.sin(aim),power*align];
}

function partnerDefenseDrive(s,r,press){
 let m=partnerDefenseMemory.get(r);
 if(!m){
  m={contact:0,fixed:[...s.goals,s.bots[0]],obstacles:[...s.goals,...s.bots.filter(b=>b!==r)]};
  partnerDefenseMemory.set(r,m);
 }
 r.liftTarget=0;
 const near=nearest(s.bots,r,b=>b!==r&&dist(r,b)<r.rad+b.rad+2);
 m.contact=near?m.contact+dt:0;
 // Yield to a teammate immediately. Leave space after a sustained block,
 // including when a rival pushes us back against the perimeter.
 if(near&&(near.c===r.c||m.contact>1.1)&&!(m.until>s.elapsed)){
  const a=Math.atan2(r.z-near.z,r.x-near.x);
  m.yield={x:r.x+14*Math.cos(a),z:r.z+14*Math.sin(a)};
  m.until=s.elapsed+.75;m.contact=0;
 }
 if(m.until>s.elapsed)return partnerSteer(s,r,m,m.yield,.38);
 if(press){
  const target=partnerIntercept(s,r,m);
  if(target)return partnerSteer(s,r,m,partnerWaypoint(s,r,m,target),.72);
 }
 const q=r.partnerWall??1,bar=s.switches[q],[x,z]=dirs[q];
 // After a retake, face inward and ease the bumper back to the guard
 // lane. Keep the shaft clear without turning across the opponent's path.
 const standOff=2;
 if(bar.c===r.c&&Math.abs(r.z*x-r.x*z)<12){
  const gap=wall-r.x*x-r.z*z-r.rad;
  if(gap<standOff+2&&x*Math.cos(r.a)+z*Math.sin(r.a)<-.9)
   return [-x,-z,clamp((standOff-gap)*.18,-.1,.22)];
 }
 // Let the powered rear shaft do the work. Only issue the normal toggle
 // command once the chassis is inside the usable span of the bar.
 if(bar.c!==r.c&&!bar.delay&&!bar.ram&&dist(r,bar)<19&&Math.abs(r.z*x-r.x*z)<12){
  action(s,r,'q');return [0,0];
 }
 const rival=nearest(s.bots,bar,b=>b.c!==r.c,40);
 const across=rival?rival.z*x-rival.x*z:0;
 const side=bar.c===r.c?clamp(across*.5,-5,5):rival&&dist(rival,bar)<24?Math.sign(-across||1)*10:0;
 const depth=wall-r.rad-standOff;
 const lane={x:depth*x-side*z,z:depth*z+side*x};
 if(dist(r,lane)<2.5)return [-x,-z,0];
 return partnerSteer(s,r,m,partnerWaypoint(s,r,m,lane),.72);
}
