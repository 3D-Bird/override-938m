'use strict';
// Footage informs decisions. Chassis and motors use the normal robot models.
// X: Q11, Q56, Q108, Q123, Q138, R16-4. Z: Q27, Q38, Q96, R16-8, QF-4.
// All distances, reaction times and steering inputs below are practice estimates.
const practiceTeams={
 '938X':{name:'Xtra Zesty',model:'tpsmo',style:'Contests toggles early and cuts off the approach to the wall.',
   cruise:.77,think:.16,guard:31,park:4.2,reach:43,patience:1.65,wallFirst:true,track:.84},
 '938Z':{name:'Everytime',model:'tpsmo',style:'Builds on neutral goals, then protects a valuable toggle.',
   cruise:.68,think:.21,guard:18,park:6.8,reach:28,patience:2.3,nest:true,track:.35},
 // Berkeley HS semifinal and finals. Contest the opponent's loaded wall late.
 '10B':{name:'Exothermic Burnout',model:'tpsmo',style:'Cycles loads quickly, takes open neutrals and crosses to contest a loaded wall late.',
   cruise:.83,think:.14,guard:33,park:4.4,reach:41,patience:2.05,nest:true,track:.91,align:true},
 // Use the rebuilt Classic at Cross Border. Ignore the Great Planes chassis.
 '10A':{name:'Exothermic Absolute',model:'classic',style:'Runs short corner cycles, builds high at home and covers the nearby toggle.',
   cruise:.73,think:.16,guard:22,park:3.8,reach:36,patience:2.25,track:.46,align:true},
 // Berkeley MS Q67 and Q80, Cross Border Q70.
 '938A':{name:'Victory',model:'classic',style:'Alternates corner loads with early trips to flip the far toggles.',
   cruise:.76,think:.19,guard:26,park:5.6,reach:33,patience:1.85,wallFirst:true,track:.62,align:true},
 // Alpha and WAVE. A rear approach is required for every pickup.
 '471B':{name:'Moonshot',model:'dr4b-air',style:'Backs into the loader, scores up front and cuts across to pressure a scorer.',
   cruise:.8,think:.15,guard:27,park:5,reach:38,patience:1.8,track:.78,align:true}
};
function practiceProfile(id){return Object.hasOwn(practiceTeams,id)?practiceTeams[id]:null}

// Don't put live target references in the field state. Each restart creates new
// robots, so reservations, temporary detours and contact history reset too.
const practiceMemory=new WeakMap();
// Local Standard opponents share only the closing toggle decisions.
const standardRivals=new WeakSet();
const standardEndgame={park:6,guard:6,think:.18,cruise:.74,reach:34,track:.6,patience:2};
function visibleYellows(g){
 let n=0;
 g.stack.forEach((p,i)=>{
  if(!isPin(p))return;
  if(p[0]==='Y'&&g.stack[i+1]!=='c')n++;
  if(p[1]==='Y'&&g.stack[i-1]==='c')n++;
 });
 return n;
}
// One exposed yellow half is already worth more than a midfield spot.
// Stay with a nearby contest through a change of color or a short run-up.
function closingToggle(s,r,m,profile,enemies,claimed){
 const t=nearest(s.switches,r,bar=>!claimed(bar),40);
 if(!t||!s.goals.some(g=>g.q===t.q&&visibleYellows(g)))return null;
 const prev=m.plan?.t===t?m.plan:null,ours=t.c===r.c;
 const d=dist(r,t);
 if(!prev?.duel&&d>Math.max(21,13+s.time*topSpeed(r)*profile.cruise))return null;
 const challenger=nearest(enemies,t,b=>dist(b,t)<24||
  d<22&&dist(b,r)<r.rad+b.rad+4||
  dist(b,t)<profile.reach&&(t.x-b.x)*b.vx+(t.z-b.z)*b.vz>85);
 const seen=challenger?s.elapsed:(prev?.seen??-Infinity);
 const retry=!ours&&prev?.kind==='ram'&&d<26;
 if(s.elapsed-seen>=1.8&&!retry)return null;
 return {kind:ours?'guard':'ram',t,challenger,duel:true,seen};
}
function practicePlan(s,r,m,profile){
 const driver=s.phase==='drive',x=r.profile==='938X',q=aiHomeQuadrant(r);
 const homeRun=r.profile==='10A',roam=r.profile==='938A',burn=r.profile==='10B',moon=r.profile==='471B';
 const carrying=!!(r.cup||r.pin),time=driver?s.time:Infinity;
 const partner=s.bots.find(b=>b!==r&&b.c===r.c),mate=practiceMemory.get(partner)?.plan;
 const enemies=s.bots.filter(b=>b.c!==r.c);
 const claimed=t=>mate?.t===t&&dist(partner,t)<dist(r,t)+15;
 const crowd=t=>s.bots.some(b=>b!==r&&dist(b,t)<16&&dist(b,t)+2<dist(r,t));
 const blocked=t=>m.blocked===t&&m.retry>s.elapsed;
 const available=t=>!blocked(t)&&!claimed(t);
 const side=r.c==='R'?-1:1;
 const park={kind:'park',t:{x:side*(r.id<2?16:2),z:side*(r.id<2?-2:-16)}};
 const atHome=s.switches[q],homeSet=atHome.c===r.c;
 if(time<=profile.park+3){
  const contest=closingToggle(s,r,m,profile,enemies,claimed);
  if(contest)return contest;
  if(profile===standardEndgame)return {kind:'park',t:{x:9,z:r.id>1?9:-9}};
  if(time<profile.park)return park;
 }
 // The first preload goes on the alliance base. X backs into the wall
 // before that run. Z tries to nest an extra pair first, then takes the bar.
 if(!driver&&profile.nest&&!carrying&&!homeSet&&s.elapsed<6){
  const pair=nearest(s.parts,r,p=>legalSide(s,r,p)&&available(p)&&!crowd(p)&&
   p.stack[1]==='YY'&&aiPickup(r,p)==='stack'&&!p.fall&&!p.rock,39);
  if(pair)return {kind:'field',t:pair};
 }
 if(!homeSet&&!blocked(atHome)&&(profile.wallFirst&&s.elapsed<9||!driver&&!carrying))return {kind:'ram',t:atHome};

 // Finish a crossing before chasing a distant toggle. Recheck both the
 // piece and the far goal in case someone reached either one first.
 if(driver&&time>profile.guard&&m.plan?.kind==='field'&&mixedPin(m.plan.t.stack[1])){
  const t=disruptTarget(s,r,t=>available(t)&&!crowd(t));
  if(t)return {kind:'field',t};
 }
 // Compare the visible yellow halves in the two stacks by each wall.
 // A robot heading for a valuable bar matters more than a distant opponent.
 let wallPlan=null,priority=-Infinity;
 // Let 938A finish a Classic roller pickup once the chute is active.
 const loading=roam&&m.plan?.kind==='load'&&m.plan.t.delivery&&dist(r,m.plan.t)<19&&time>profile.park+3;
 if(driver&&!loading)for(const bar of s.switches){
  if(!available(bar))continue;
  const ours=bar.c===r.c,d=dist(r,bar),homeBar=bar.q===q;
  const yellows=s.goals.reduce((n,g)=>n+(g.q===bar.q?visibleYellows(g):0),0);
  const challenger=nearest(enemies,bar,b=>dist(b,bar)<profile.reach&&
   ((bar.x-b.x)*b.vx+(bar.z-b.z)*b.vz>85||dist(b,bar)<23));
  const urgent=yellows>=2&&challenger;
  const late=time<profile.guard;
  // Take a short raid between loader runs. Re-evaluate after a change of
  // possession, and leave other bars for the partner while crossing.
  const away=home(bar.q)!==r.c;
  const raid=roam&&m.plan?.kind!=='load'&&!ours&&away&&time>33&&(m.raidAfter||0)<=s.elapsed;
  if(!late&&m.coolWall===bar&&s.elapsed<m.coolUntil)continue;
  if(ours&&(!urgent||(!late&&!x&&!roam&&!(homeRun&&homeBar))||m.breakUntil>s.elapsed))continue;
  if(!ours&&!homeBar&&!late&&!(x&&yellows>=3)&&!raid)continue;
  if(!yellows&&!homeBar&&!raid)continue;
  if(carrying&&time>profile.guard&&(!x||!urgent))continue;
  if(carrying&&time>profile.park+4&&d>40&&!urgent)continue;
  const value=10*yellows+(urgent?24:0)+(homeBar?9:0)+(ours?0:12)-d*(late?.28:.5)
   +(bar===m.plan?.t?8:0)+(homeRun&&homeBar?22:0)+(raid?47:0)
   +(burn&&late&&!ours&&away?19:0);
  if(value>priority){
   priority=value;wallPlan={kind:ours?'guard':'ram',t:bar,challenger};
  }
 }
 if(wallPlan&&!mixedPin(r.pin)&&(priority>=(x?14:20)||time<profile.guard&&priority>5))return wallPlan;

 // Moonshot leaves its short scoring loop for a moving interception.
 // Approach the open side of a live scorer, then release and cycle again.
 if(moon&&driver&&!carrying&&time>profile.guard&&time<(mate?.kind==='load'?99:90)&&
    !(m.breakUntil>s.elapsed)&&!(m.nextCut>s.elapsed)){
  const target=nearest(enemies,r,b=>(b.pin||b.cup)&&!midpoint(b)&&
   s.goals.some(g=>g.c===b.c&&dist(b,g)<32));
  if(target)return {kind:'cut',t:target};
 }
 // Score one real assembly at a time. A cup can obscure an exposed rival
 // color. Z prefers successive neutral sockets, X favors protected stacks.
 const fits=(g,n)=>available(g)&&aiFitsGoal(s,r,g,n);
 if(carrying){
  let best=null,value=-Infinity;
  for(const g of s.goals){
   if(!available(g)||!aiCanPlace(s,r,g))continue;
   const danger=g.q!==4&&s.switches[g.q].c!==r.c;
   const cap=r.cup&&!r.pin&&g.stack.at(-1)?.[0]===opposite(r.c);
   const own=g.c===r.c,primary=g.q===q;
   let v=aiStackBias(r,g)-dist(r,g)-(crowd(g)?58:0)+(primary?14:0)+(g===m.plan?.t?9:0);
   if(x){
    v+=own?27:0;
    if(r.pin?.includes('Y')&&danger)v-=24;
    if(!danger&&g.stack.length<10)v+=g.stack.length*3;
   }else if(homeRun){
    if(own)v+=40;
    if(primary)v+=23;
    if(!danger)v+=g.stack.length*4;
    if(g===m.lastGoal)v+=22;
   }else if(roam){
    v+=own?14:0;
    if(awayNeutral(r,g)&&!danger)v+=38;
    if(g.stack.length>=9)v-=22;
   }else if(burn){
    if(driver&&!own)v+=28;
    if(own&&g===m.lastGoal&&g.stack.length<9)v+=31;
    if(g.q===4)v+=time>48?14:-25;
    if(!danger)v+=g.stack.length*2;
    if(cap)v+=35;
   }else if(moon){
    if(!driver||time>79)v+=own?36:0;
    else if(!own)v+=26;
    if(g.stack.length>=8)v-=26;
   }else{
    if(driver&&!own)v+=28;
    if(g.stack.length>=7)v-=39;
    if(g.q===4)v+=time>35?7:-20;
    if(g===m.lastGoal&&g.stack.length<7)v+=15;
   }
   if(v>value){best=g;value=v}
  }
  if(best)return {kind:'score',t:best};
  if(driver)return {kind:'drop',t:r};
  return {kind:'wait',t:r};
 }
 if(!homeSet&&!blocked(atHome)&&!claimed(atHome))return {kind:'ram',t:atHome};
 const pair=s.goals.some(g=>!needsPin(g)&&fits(g,2));
 const disrupt=pair&&disruptTarget(s,r,t=>available(t)&&!crowd(t));
 if(disrupt)return {kind:'field',t:disrupt};
 const pin=s.goals.some(g=>needsPin(g)&&fits(g,1));
 const cup=s.goals.some(g=>!needsPin(g)&&fits(g,1));
 const targetCup=s.goals.some(g=>g.c==='N'&&fits(g,1)&&g.stack.at(-1)?.[0]===opposite(r.c));
 let choice=null,value=-Infinity;
 function consider(kind,t,v){
  if(v>value&&available(t)&&!crowd(t)){choice={kind,t};value=v}
 }
 const threatened=enemies.some(b=>dist(b,atHome)<33)||!homeSet;
 for(const p of s.parts){
  if(!legalSide(s,r,p)||!ordinaryPiece(r,p))continue;
  const type=aiPickup(r,p),d=dist(p,r);
  if(type==='stack'&&pair){
   const yellow=p.stack[1]==='YY';
   consider('field',p,50-d+(yellow?(x&&threatened?-30:burn?25:12):0));
  }else if(type==='pin'&&pin)consider('field',p,(moon?34:18)-d);
  else if(type==='cup'&&cup&&targetCup&&driver&&p.stack[0]==='c')consider('field',p,(x?48:36)-d);
  else if(driver&&isNov(r)&&pin&&r.flip===1&&p.angle!==null&&p.stack.length===1&&p.y<=.12&&
          isPin(p.stack[0])&&p.stack[0].includes(r.c))consider('rear',p,-15-d);
 }
 if(driver)for(const l of s.loads){
  if(l.c!==r.c||l.reset||r.feed)continue;
  const next=l.delivery||loadQueue(s,r.c)?.[loadIndex(s,l)];
  if(!next||next.pin?.includes(opposite(r.c))||!(next.pin?(next.cup?pair:pin):next.cup&&cup))continue;
  // Respect the driver's selected order, orientation and chute assignments.
  const safeColor=next.pin?.[0]===r.c;
  const bias=x?(threatened&&safeColor?46:5):homeRun?54:roam?29:burn?41:moon?(time>79?47:12):23;
  consider('load',l,50-dist(r,l)+bias+(l.delivery?32:0));
 }
 if(choice)return choice;
 if(wallPlan)return wallPlan;
 // The remaining queue can require a socket that is already full or
 // above this lift's reach. Use that time to take an unprotected bar.
 if(driver&&profile.align&&time>profile.park+3){
  const rivals=s.switches.filter(bar=>bar.c!==r.c&&available(bar)&&
   s.goals.some(g=>g.q===bar.q&&visibleYellows(g)>0));
  const target=nearest(rivals,r,()=>true);
  if(target)return {kind:'ram',t:target};
 }
 if(driver&&isNov(r)&&cup&&s.parts.some(p=>p.angle!==null&&isPin(p.stack[0])&&p.stack[0].includes(r.c))){
  const t=nearest(s.parts,r,p=>available(p)&&!crowd(p)&&pickupType(r,p)==='cup'&&p.stack[0]==='o');
  if(t)return {kind:'field',t};
 }
 return driver?park:{kind:'wait',t:r};
}

function contestDrive(s,r,m,profile){
 const {t,challenger}=m.plan,[x,z]=dirs[t.q],d=dist(r,t);
 const across=b=>b.z*x-b.x*z;
 const near=challenger&&dist(r,challenger)<r.rad+challenger.rad+2.5;
 r.liftTarget=0;
 // Give up contact after a sustained block, but keep the wall assignment.
 m.hold=near?m.hold+dt:0;
 if(m.hold>2.4){
  m.hold=0;m.clearUntil=s.elapsed+.7;r.ramRun=false;
  const dx=r.x-challenger.x,dz=r.z-challenger.z;
  // Slide out to the side when backing straight off would hit the wall.
  const side=Math.sign(across(r)-across(challenger)||1);
  m.escape=x*dx+z*dz>6?Math.atan2(x*side,-z*side):Math.atan2(dz,dx);
 }
 if(m.clearUntil>s.elapsed){
  const sign=Math.cos(m.escape-r.a)<0?-1:1;
  return [sign*Math.cos(m.escape),sign*Math.sin(m.escape),.4*Math.cos(m.escape-r.a)];
 }
 // If the opponent already occupies one end, use the other end of the
 // 26-inch bar. A defender stays close enough to answer the next flip.
 const occupied=challenger&&dist(challenger,t)<20;
 const side=occupied?9.5*Math.sign(across(r)-across(challenger)||1):
  challenger?clamp(across(challenger)*profile.track,-8,8):0;
 const range=wall-r.rad-(isNov(r)?ramRunup:5);
 const lane={x:x*range-z*side,z:z*range+x*side};
 // Keep each team's normal reaction delay. Never turn a bar we just won.
 const attack=m.plan.kind==='ram'&&t.c!==r.c&&!t.ram&&!t.delay;
 if(!attack)r.ramRun=false;
 if(!isNov(r)&&rearSwitch(s,r)===t){
  if(t.c===r.c)return [-x,-z,.22];
  if(attack)action(s,r,'q');
  return [0,0];
 }
 if(attack&&Math.abs(across(r))<11.8&&(!occupied||Math.abs(across(r)-side)<4)){
  if(!isNov(r)&&d<19){action(s,r,'q');return [0,0]}
  if(isNov(r)&&r.ramLock!==t.q){
   if(dist(r,lane)<3.5)r.ramRun=true;
   if(r.ramRun&&d<25)return [-x,-z,x*Math.cos(r.a)+z*Math.sin(r.a)<-.98?-.72:0];
  }
 }
 const gap=dist(r,lane);
 if(gap<2.5)return [-x,-z,0];
 if(gap>23)return approachTarget(s,r,lane,'',true,profile);
 const a=Math.atan2(lane.z-r.z,lane.x-r.x),align=Math.cos(a-r.a),sign=align<0?-1:1;
 return [sign*Math.cos(a),sign*Math.sin(a),Math.min(.52,gap*.07)*align];
}
function practiceDrive(s,r,profile=practiceProfile(r.profile)){
 let m=practiceMemory.get(r);
 if(!m){m={next:0,breakUntil:0};practiceMemory.set(r,m)}
 r.aiFeed=false;
 if(r.feed?.phase==='ready')triggerFlipper(r);
 if(r.feed?.phase==='through'){r.rollerPulse=.05;return [0,0]}
 if(r.feed||r.captureLock>0)return [0,0];
 if(!r.pin&&!r.cup)r.liftTarget=0;
 if(m.back>s.elapsed)return [0,0,m.reverse];
 const state=s.phase+r.pin+r.cup;
 if(m.state!==state&&s.phase==='drive'&&(r.pin||r.cup)){
  // Give the driver a beat to confirm a new grip and change direction.
  m.ready=s.elapsed+profile.think;
 }
 if(m.state!==state||s.elapsed>=m.next){
  m.state=state;m.next=s.elapsed+profile.think;
  const old=m.plan;
  m.plan=practicePlan(s,r,m,profile);
  if(old?.t!==m.plan.t||old?.kind!==m.plan.kind){
   if(old?.kind==='ram'&&home(old.t.q)!==r.c)m.raidAfter=s.elapsed+18;
   if(old?.kind==='cut')m.nextCut=s.elapsed+14;
   if(m.plan.kind==='cut')m.cutStart=s.elapsed;
   if(old?.kind==='ram'&&!isNov(r))r.toggleAssist=-1;
   if(!m.plan.duel||old?.t!==m.plan.t)m.hold=0;
   m.progress=null;m.linedUp=false;r.ramRun=false;
  }
 }
 const {kind,t,challenger,duel}=m.plan;
 if(m.ready>s.elapsed)return [0,0];
 if(kind==='ram'||kind==='guard'){
  if(m.wallTarget!==t){m.wallTarget=t;m.wallTime=0}
  m.wallTime+=dt;
  // Reassess a stalled opponent outside flipping range. A live closing
  // contest still takes priority, even when both drivetrains are stopped.
  if(!duel&&kind==='guard'&&m.wallTime>9&&s.time<=profile.guard&&
     dist(challenger,t)>18&&Math.hypot(challenger.vx,challenger.vz)<2){
   m.breakUntil=s.elapsed+1.4;m.next=0;m.wallTime=0;
  }
  // Break away and take a scoring cycle after an extended midfield battle.
  if(m.wallTime>12&&s.phase==='drive'&&s.time>profile.guard&&!t.ram){
   m.coolWall=t;m.coolUntil=s.elapsed+10;m.wallTime=0;m.next=0;
  }
 }else m.wallTime=0;
 if(kind==='wait')return [0,0];
 if(kind==='cut'){
  const goal=nearest(s.goals,t,g=>g.c===t.c);
  if(dist(r,t)<r.rad+t.rad+2)m.hold+=dt;
  if(m.hold>1.55||s.elapsed-m.cutStart>4.5||!goal){
   m.nextCut=s.elapsed+14;m.next=0;m.back=s.elapsed+.38;m.reverse=-.33;
   return [0,0];
  }
  const k=Math.min(.6,12/Math.max(1,dist(t,goal)));
  const lane={x:t.x+(goal.x-t.x)*k,z:t.z+(goal.z-t.z)*k};
  if(dist(r,lane)<5)return [0,0];
  return approachTarget(s,r,lane,'',true,profile);
 }
 if(kind==='drop'){
  r.liftTarget=0;
  if(r.lift<.1&&!r.delay){action(s,r,'x');m.back=s.elapsed+.7;m.reverse=-.4}
  return [0,0];
 }
 if(kind==='park'){
  r.liftTarget=0;
  if(midpoint(r)&&dist(r,t)<10)return [0,0];
  return approachTarget(s,r,t,'',true,profile);
 }
 if(duel)return contestDrive(s,r,m,profile);
 if(kind==='guard'){
  // Cut off the inside lane, keeping the rear clear of our own switch.
  // Release the block briefly so that a single contact can't pin a driver.
  r.liftTarget=0;
  const [x,z]=dirs[t.q],across=clamp(challenger.z*x-challenger.x*z,-10,10);
  const d=wall-r.rad-6,side=across*profile.track;
  const lane={x:d*x-z*side,z:d*z+x*side};
  if(dist(r,challenger)<r.rad+challenger.rad+1.8){
   m.hold+=dt;
   if(m.hold>2.4){m.breakUntil=s.elapsed+1.4;m.next=0;m.hold=0;return [0,0]}
  }else m.hold=0;
  if(dist(r,lane)<4)return [-x,-z,0];
  if(dist(r,lane)<23){
   const a=Math.atan2(lane.z-r.z,lane.x-r.x);
   const sign=Math.cos(a-r.a)>0?1:-1;
   return [sign*Math.cos(a),sign*Math.sin(a),.42*Math.cos(a-r.a)];
  }
  return approachTarget(s,r,lane,'',true,profile);
 }
 // A blocked chute, target pocket or run-up must not trap a bot in a
 // permanent retry. Back off and look for a different lane or goal.
 const d=dist(r,t),p=m.progress;
 if(!p||d<p.d-1.7||Math.abs(r.lift-p.lift)>3){
  m.progress={d,lift:r.lift,time:s.elapsed};
 }else if(s.elapsed-p.time>profile.patience+(kind==='load'?.9:.35)){
  m.blocked=t;m.retry=s.elapsed+6;m.back=s.elapsed+.53;
  m.reverse=inClaw(r,t).forward>0?-.45:.45;
  m.next=0;m.progress=null;r.ramRun=false;
  return [0,0,m.reverse];
 }
 if(kind==='ram'){
  r.liftTarget=0;
  if(t.c===r.c||t.ram||t.delay>0){
   m.next=0;m.progress=null;r.ramRun=false;
   return [0,0];
  }
  if(!isNov(r))return approachTarget(s,r,t,'q',s.phase==='drive',profile);
  const [x,z]=dirs[t.q],range=wall-r.rad-ramRunup,run={x:x*range,z:z*range};
  if(dist(r,run)<3.5)r.ramRun=true;
  if(r.ramRun){
   if(Math.abs(r.x*z-r.z*x)>10||d>25||r.ramLock===t.q)r.ramRun=false;
   else return [-x,-z,x*Math.cos(r.a)+z*Math.sin(r.a)<-.98?-.72:0];
  }
  return approachTarget(s,r,run,'',s.phase==='drive',profile);
 }
 if(kind==='score'){
  if(!aiCanPlace(s,r,t)){m.next=0;return [0,0]}
  if(!isNov(r)&&!r.paired&&r.pin?.[1]===r.c&&r.pin[0]!==r.c)action(s,r,'f');
  const move=approachTarget(s,r,t,' ',s.phase==='drive',profile);
  if(!r.pin&&!r.cup)m.lastGoal=t;
  return move;
 }
 if(kind==='rear'){
  if(!s.parts.includes(t)||t.angle===null){m.next=0;return [0,0]}
  if(d>21)return approachTarget(s,r,t,'',true,profile);
  // Line up the intake with the real fallen pin before powering the belts.
  const a=Math.atan2(r.z-t.z,r.x-t.x);
  r.aiFeed=rearTarget(s,r)===t&&r.lift<=.5;
  const speed=Math.cos(a-r.a)>.97?clamp((9-d)*.085,-.29,.2):0;
  return [Math.cos(a),Math.sin(a),speed];
 }
 if(kind==='field'&&(!s.parts.includes(t)||!aiPickup(r,t))){m.next=0;return [0,0]}
 if(kind==='load'&&profile.align&&d<34){
  // Clear a path across the face of the loader before closing the last
  // few inches. A diagonal approach can trap a loose cup against the rail.
  if(d<19&&!t.delivery)action(s,r,'l');
  const dx=t.x-Math.sign(t.x)*16-r.x,dz=t.z-r.z;
  if(Math.hypot(dx,dz)<3.8||Math.abs(dz)<.18*d)m.linedUp=true;
  if(!m.linedUp){
   const a=Math.atan2(dz,dx);
   return [Math.cos(a),Math.sin(a),Math.cos(a-r.a)>.94?Math.min(.48,Math.hypot(dx,dz)*.067):0];
  }
 }
 return approachTarget(s,r,t,kind==='load'?'l':'e',s.phase==='drive',profile);
}
