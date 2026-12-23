'use strict';
// One picture every five physics steps (24 Hz). Replaying the measured poses
// keeps collisions, pickup timing and the final score independent of input
// devices, frame rate and any future changes to the physics engine.
const skillsHistoryKey='override-skills-runs-v1',skillsHistorySize=5;
const replayAxes=['x','z','a','lift','claw','wheelL','wheelR','rollerAngle','toggleAngle',
 'pitch','roll','rise','shiftX','shiftZ','flip','feedAngle','scoop'];
let skillsRuns=[],skillsSaved=true;
function validSkillsRun(run){
 const track=t=>Array.isArray(t)&&t.length&&t.every(row=>Array.isArray(row)&&Number.isFinite(row[0]));
 return isSelectorModel(run?.model)&&Number.isFinite(run.savedAt)&&Number.isFinite(run.score)&&
  Number.isFinite(run.duration)&&run.duration>=0&&run.duration<=61&&
  track(run.frames)&&run.frames[0][0]===0&&run.frames.at(-1)[0]===run.duration&&
  run.frames.every(([,score,pose])=>Number.isFinite(score)&&Array.isArray(pose)&&
   pose.length===replayAxes.length+3&&pose.every(Number.isFinite))&&
  track(run.hand)&&run.parts&&Object.values(run.parts).every(track)&&
  [run.goals,run.switches,run.loads].every(list=>Array.isArray(list)&&list.every(track));
}
try{
 const saved=JSON.parse(localStorage.getItem(skillsHistoryKey)||'[]');
 if(Array.isArray(saved))skillsRuns=saved.filter(validSkillsRun).slice(0,skillsHistorySize);
}catch{}
function beginSkillsRun(field){
 const robot=field.bots[0];
 const run={model:robot.model,frames:[],hand:[],parts:{},goals:[],switches:[],loads:[]};
 const previous=new Map();
 let ticks=0,alive=new Set();
 // Field objects have independent, sparse timelines. A stationary piece
 // costs just its starting pose. A null entry removes a picked-up piece.
 function record(track,time,value){
  const signature=JSON.stringify(value);
  if(previous.get(track)===signature)return;
  previous.set(track,signature);
  if(track.at(-1)?.[0]===time)track.pop();
  track.push([time,value]);
 }
 const round=x=>Math.round(x*1000)/1000;
 function sample(){
  const time=Math.round(field.elapsed*1e6)/1e6;
  const pose=replayAxes.map(key=>round(robot[key]??0));
  for(const k of ['x','y','z'])pose.push(Math.round((robot.liftFlex?.[k]||0)*1e6)/1e6);
  if(run.frames.at(-1)?.[0]===time)run.frames.pop();
  run.frames.push([time,scores(field).R.total,pose]);
  record(run.hand,time,{pin:robot.pin,cup:robot.cup,...(robotSpec(robot).rotator?{wristTarget:robot.wristTarget||0,wristRotation:round(robot.wristRotation||0)}:{}),feed:robot.feed?{...robot.feed}:null});
  const now=new Set();
  for(const p of field.parts){
   alive.delete(p.id);now.add(p.id);
   const part={id:p.id,x:round(p.x),z:round(p.z),y:round(p.y),angle:p.angle===null?null:round(p.angle),stack:p.stack.slice()};
   if(p.air)part.air={lean:round(p.air.lean),yaw:round(p.air.yaw)};
   if(p.fall)part.fall={theta:round(p.fall.theta)};
   if(p.rock)part.rock={theta:round(p.rock.theta),angle:round(p.rock.angle)};
   if(p.righting)part.righting={theta:round(p.righting.theta),rise:round(p.righting.rise||0)};
   record(run.parts[p.id]??=[],time,part);
  }
  for(const id of alive)record(run.parts[id],time,null);
  alive=now;
  field.goals.forEach((g,i)=>record(run.goals[i]??=[],time,{stack:g.stack.slice(),
   sway:g.sway?{from:g.sway.from,theta:g.sway.theta,angle:g.sway.angle}:null}));
  field.switches.forEach((sw,i)=>record(run.switches[i]??=[],time,{c:sw.c,delay:sw.delay,travel:sw.travel}));
  field.loads.forEach((l,i)=>record(run.loads[i]??=[],time,{rise:l.rise,
   delivery:l.delivery?{pin:l.delivery.pin,cup:l.delivery.cup,y:l.delivery.y,
    x:round(l.delivery.x??l.x),z:round(l.delivery.z??l.z),robot:l.delivery.robot}:null}));
 }
 sample();
 field.onSkillsTick=()=>{if(++ticks%5===0)sample()};
 field.finishRecording=()=>{
  delete field.onSkillsTick;
  delete field.finishRecording;
  sample(); // Include an early stop between samples, even on the first tick.
  [run.duration,run.score]=run.frames.at(-1);
  run.savedAt=Date.now();
  skillsRuns=[run,...skillsRuns.slice(0,skillsHistorySize-1)];
  // A browser with storage blocked or full can still review all five in memory.
  try{localStorage.setItem(skillsHistoryKey,JSON.stringify(skillsRuns));skillsSaved=true}
  catch{skillsSaved=false}
 };
}
// Find the last change at or before the playhead. This also supports
// backward and random seeks without mutating any recorded data.
function replayIndex(track,time){
 let lo=0,hi=track.length;
 while(lo<hi){
  const mid=(lo+hi)>>1;
  if(track[mid][0]<=time)lo=mid+1;else hi=mid;
 }
 return lo-1;
}
function restoreSkillsFrame(review){
 const {run,state,time}=review,robot=state.bots[0];
 const i=replayIndex(run.frames,time);
 const [start,score,a]=run.frames[i],[end,,b]=run.frames[i+1]||run.frames[i];
 const f=end>start?(time-start)/(end-start):0;
 const blend=j=>a[j]+(b[j]-a[j])*f;
 replayAxes.forEach((key,j)=>robot[key]=blend(j));
 const n=replayAxes.length;
 robot.liftFlex={x:blend(n),y:blend(n+1),z:blend(n+2)};
 const at=track=>track[replayIndex(track,time)]?.[1];
 Object.assign(robot,at(run.hand));
 state.parts=Object.values(run.parts).map(at).filter(Boolean);
 for(const key of ['goals','loads','switches']){
  run[key].forEach((track,j)=>Object.assign(state[key][j],at(track)));
 }
 state.elapsed=time;state.time=Math.max(0,60-time);
 review.score=score;
}
function skillsRoute(run){
 return run.frames.map(([t,,[x,z]])=>({t,x,z}));
}
function skillsDistance(route){
 let inches=0;
 for(let i=1;i<route.length;i++)inches+=dist(route[i-1],route[i]);
 return (inches/12).toFixed(1)+' ft';
}
