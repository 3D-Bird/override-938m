'use strict';
// Red 2 keeps its strategy and reservations on the host. The chute still
// owns every dropped load until the normal roller contact solver seats it.
const partnerLoaderMemory=new WeakMap();
function partnerLoaderDrive(s,r){
 if(s.phase!=='drive'||s.time<6||r.id!==2||!r.ai)return null;
 let m=partnerLoaderMemory.get(r);
 if(!m){
  m={orders:new WeakSet(),blocked:new Map(),until:0};
  partnerLoaderMemory.set(r,m);
 }
 const now=s.elapsed,carrying=r.pin||r.cup;
 if(!carrying)r.liftTarget=0;
 if(now<m.until)return [0,0,m.back];
 if(!carrying&&r.captureLock>0)return [0,0];
 const open=t=>!(m.blocked.get(t)>now);
 const mate=s.bots[0];
 const occupied=t=>s.bots.some(b=>b!==r&&dist(b,t)<16&&dist(b,t)<dist(r,t)+2);
 const queue=loadQueue(s,r.c);
 const item=l=>l.delivery||queue?.[loadIndex(s,l)];
 // A requested delivery has an owner even while the pin is still falling.
 // Leave the human's last request alone if they drive away from the chute.
 const usable=l=>l.c===r.c&&!l.reset&&open(l)&&dist(mate,l)>23&&!occupied(l)&&
   (!l.delivery||m.orders.has(l.delivery))&&roomFor(r,item(l));
 const fits=g=>aiCanPlace(s,r,g);
 const canStack=row=>row&&s.goals.some(g=>aiCanPlace(s,r,g,row));
 const valid=t=>t&&(carrying?t.stack&&fits(t):t.chute!==undefined&&usable(t)&&canStack(item(t)));
 if(!valid(m.target)){
  let target=null,best=-Infinity,waiting=false;
  function choose(t,value){
   if(value>best){target=t;best=value}
  }
  if(carrying){
   for(const g of s.goals){
    if(!fits(g))continue;
    waiting=true;
    if(open(g)&&!occupied(g))choose(g,(g.c===r.c?40:0)+(g.q===(r.partnerWall??1)?12:0)+
     (g===m.lastGoal?10:0)+(s.switches[g.q]?.c===r.c?8:0)-dist(r,g));
   }
  }else{
   for(const l of s.loads){
    if(l.c!==r.c)continue;
    const row=item(l);
    if(!canStack(row))continue;
    waiting=true;
    if(usable(l))choose(l,(l.delivery?45:0)-dist(r,l));
   }
  }
  m.target=target;m.progress=null;
  // A blocked supply is temporary. Keep the normal driver (including
  // disruption runs) out of the loop until no usable pairing remains.
  if(!target)return waiting?[0,0]:null;
 }
 const t=m.target,d=dist(r,t),p=m.progress;
 if(!p||d<p.d-1||Math.abs(r.lift-p.lift)>2)m.progress={d,lift:r.lift,time:now};
 else if(now-p.time>2){
  // Clear the contact and retry this route after trying the other side.
  m.blocked.set(t,now+5);m.target=null;
  m.back=inClaw(r,t).forward>0?-.37:.37;m.until=now+.48;
  return [0,0,m.back];
 }
 if(carrying){
  if(!r.paired&&r.pin?.[1]===r.c&&r.pin[0]!==r.c)action(s,r,'f');
  if(!r.paired&&r.cup==='c'&&t.stack.at(-1)?.[0]!==opposite(r.c))action(s,r,'r');
  const move=approachTarget(s,r,t,' ',true);
  if(!r.pin&&!r.cup){
   m.lastGoal=t;m.target=null;
   m.back=-.32;m.until=now+.47;
  }
  return move;
 }
 // approachTarget operates the real loader button and powered intake.
 // Save only the identity of a delivery made by this robot's own call.
 const order=t.delivery;
 const move=approachTarget(s,r,t,'l',true);
 if(!order&&t.delivery)m.orders.add(t.delivery);
 return move;
}
