'use strict';
function createRobotAudio(){
 const unit=x=>Math.min(1,Math.max(0,Number(x)||0));
 let ctx,master,fx,sounds,motors,previous,hidden=false,failed=false;
 let fxLevel=.55,warningPlayed=false,lastHit=-1;
 const pi2=Math.PI*2,sin=Math.sin;
 function gain(parent,level){
  const g=ctx.createGain();g.gain.value=level;g.connect(parent);return g;
 }
 function volume(e){
  fxLevel=unit(e/100);
  if(!fx||failed)return;
  fx.gain.setTargetAtTime(fxLevel,ctx.currentTime,.025);
 }
 // Make short, reusable instrument samples once, including a few milliseconds
 // of fade at each boundary. Periodic motor samples use integer cycles instead.
 function synth(seconds,fn,loop=false){
  const hz=24000,n=Math.round(seconds*hz);
  const sample=ctx.createBuffer(1,n,hz),data=sample.getChannelData(0);
  let seed=531,low=0;
  for(let i=0;i<n;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const noise=seed/2147483648-1;
   low+=.24*(noise-low);
   data[i]=fn(i/hz,pi2*i/hz,noise,low)*(loop?1:Math.min(1,i/35,(n-1-i)/360));
  }
  return sample;
 }
 function instruments(){
  const decay=(t,k)=>Math.exp(-k*t);
  const gear=(hz,teeth)=>synth(1,(t,p,n,low)=>{
   const shaft=hz*p+.26*sin(7*p)+.07*sin(17*p);
   const tooth=teeth*p+.3*sin(3*p);
   return (.38*sin(shaft)+.13*sin(2*shaft)+.14*sin(4.5*shaft)+.09*sin(6*shaft)+
    .5*low+.09*n)*(.75+.13*sin(tooth)+.12*sin(2*tooth));
  },true);
  return {
   buzzer:synth(.55,(t,p)=>{
    const tone=hz=>sin(hz*p)+.32*sin(3*hz*p)+.16*sin(5*hz*p);
    return .32*(tone(330)+tone(440))*Math.min(1,t/.008,(.55-t)/.045);
   }),
   mallet:synth(2,(t,p)=>{
    const a=p*523.25;
    return (1-decay(t,180))*decay(t,2.9)*(.8*sin(a)+decay(t,8)*(.14*sin(2*a)+.17*sin(3.96*a)));
   }),
   drive:gear(122,29),lift:gear(184,18),roller:gear(84,12),
   contact:synth(.18,(t,p,n,low)=>decay(t,30)*(.63*sin(114*p)+.18*sin(383*p)+low)+.34*n*decay(t,84)),
   click:synth(.11,(t,p,n,low)=>decay(t,60)*(.54*sin(505*p)+.17*sin(931*p)+.48*n+.55*low))
  };
 }
 function voice(bus,buffer,at,rate,level,pan=0,loop=false){
  const source=ctx.createBufferSource();
  source.buffer=buffer;source.playbackRate.value=rate;source.loop=loop;
  if(pan&&ctx.createStereoPanner){
   const p=ctx.createStereoPanner();p.pan.value=pan;p.connect(bus);bus=p;
  }
  const levelNode=gain(bus,level);
  source.connect(levelNode);source.start(at);
  if(loop)return {rate:source.playbackRate,volume:levelNode.gain};
 }
 function unlock(){
  if(failed)return;
  try{
   if(!ctx){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)return;
    ctx=new Audio();
    const limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-9;limit.knee.value=6;limit.ratio.value=6;limit.connect(ctx.destination);
    master=gain(limit,hidden?0:1);fx=gain(master,fxLevel);
    sounds=instruments();
    motors=[sounds.drive,sounds.lift,sounds.roller,sounds.lift,sounds.roller]
     .map(buf=>voice(fx,buf,ctx.currentTime,1,0,0,true));
   }
   if(!hidden&&ctx.state!=='running')ctx.resume()?.catch(()=>{});
  }catch{failed=true;ctx?.close?.()?.catch(()=>{})}
 }

 function motor(id,now,rate,level){
  const m=motors[id];
  if(m.level===level&&m.pitch===rate)return;
  m.volume.setTargetAtTime(level,now,level?.024:.047);
  m.rate.setTargetAtTime(rate,now,.043);
  m.level=level;m.pitch=rate;
 }
 function idle(){
  if(previous)motors.forEach((_,id)=>motor(id,ctx.currentTime,.5,0));
  previous=null;
 }
 function robot(s,r,now){
  const old=previous;
  if(old&&s.elapsed===old.t)return; // Repeated frame or network snapshot.
  const delta=old?s.elapsed-old.t:0;
  const sample={t:s.elapsed,vx:r.vx,vz:r.vz,l:r.wheelL,r:r.wheelR,
   lift:r.lift,claw:r.claw,intake:r.rollerAngle,toggle:r.toggleAngle,feed:r.feedAngle||0,flip:r.flip||0,
   landed:r.landCount||0,held:Number(!!r.pin)+Number(!!r.cup),goals:s.goals.reduce((n,g)=>n+g.stack.length,0),
   wall:s.switches[r.toggleContact]?.c,fall:s.parts.find(p=>p.fall&&Math.hypot(p.x-r.x,p.z-r.z)<15)?.id};
  if(delta<=0||delta>.35){idle();previous=sample;return}
  previous=sample;
  const change=(key,full)=>unit(Math.abs(sample[key]-old[key])/(delta*full));
  const drive=(change('l',pi2*6)+change('r',pi2*6))/2;
  const lift=change('lift',24),claw=change('claw',jawControlRate(r)),roller=Math.max(change('intake',rollerRate(r)),change('feed',pi2*4)),toggle=Math.max(change('toggle',pi2*3),change('flip',4));
  motor(0,now,.49+1.25*drive,.18*Math.sqrt(drive));
  motor(1,now,.6+lift*(sample.lift>old.lift?.92:.64),.125*lift);
  motor(2,now,.71+.64*roller,.13*roller);
  motor(3,now,1+.96*claw,.095*claw);
  motor(4,now,1+1.12*toggle,.13*toggle);
  const loss=Math.hypot(old.vx,old.vz)-Math.hypot(r.vx,r.vz);
  if(sample.landed>old.landed){
   voice(fx,sounds.contact,now,.71,.235);voice(fx,sounds.click,now+.024,.72,.09);
   lastHit=now;
  }else if(now-lastHit>.14&&(loss>11+delta*300||sample.fall&&sample.fall!==old.fall)){
   voice(fx,sounds.contact,now,.87,.13+.17*unit(loss/55));lastHit=now;
  }
  if(sample.wall&&old.wall&&sample.wall!==old.wall){
   voice(fx,sounds.click,now,.8,.39);voice(fx,sounds.click,now+.05,1.1,.21);
  }
  if(sample.held!==old.held){
   voice(fx,sounds.click,now,sample.held>old.held?1.21:.92,.31);
   if(sample.held<old.held&&sample.goals>old.goals){
    voice(fx,sounds.contact,now+.045,1.6,.24);
    voice(fx,sounds.mallet,now+.05,1.12246,.12);
    voice(fx,sounds.mallet,now+.16,1.68179,.09);
   }
  }
 }
 function suspend(){
  hidden=true;
  if(!master||failed)return;
  idle();master.gain.setTargetAtTime(0,ctx.currentTime,.012);
 }
 function update(s,r,active){
  if(failed||!ctx||hidden&&globalThis.document?.hidden)return;
  if(hidden){hidden=false;master.gain.setTargetAtTime(1,ctx.currentTime,.06)}
  if(ctx.state!=='running')return;
  const now=ctx.currentTime;
  // Latch across pauses and repeated network frames. A fresh clock rearms it.
  if(s.phase!=='drive'||s.time>10)warningPlayed=false;
  else if(active&&s.mode!=='test'&&s.time>0&&!warningPlayed){
   warningPlayed=true;
   if(fxLevel)voice(fx,sounds.buzzer,now,1,.8);
  }
  if(active&&r&&fxLevel)robot(s,r,now);else idle();
 }
 return {unlock,volume,update,suspend};
}
