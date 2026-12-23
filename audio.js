'use strict';
// Everything is synthesized locally. The audio clock keeps the score in time
// even when a CAD frame takes longer to draw than a simulation step.
function createRobotAudio(){
 const unit=x=>Math.min(1,Math.max(0,Number(x)||0));
 let ctx,master,music,fx,sounds,motors,previous,hidden=false,failed=false;
 let musicLevel=.24,fxLevel=.55,beatAt=0,step=0,lastHit=-1;
 const beat=60/88,pi2=Math.PI*2,sin=Math.sin;
 function gain(parent,level){
  const g=ctx.createGain();g.gain.value=level;g.connect(parent);return g;
 }
 function volumes(m,e){
  musicLevel=unit(m/100);fxLevel=unit(e/100);
  if(!music||failed)return;
  music.gain.setTargetAtTime(musicLevel,ctx.currentTime,.025);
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
   keys:synth(3.7,(t,p)=>{
    const a=261.626*p+.04*sin(4*p);
    return (1-decay(t,95))*decay(t,1.37)*(.59*sin(a)+.18*sin(1.003*a)+
     .12*sin(2*a)+.14*decay(t,5)*sin(3.012*a));
   }),
   mallet:synth(2,(t,p)=>{
    const a=p*523.25;
    return (1-decay(t,180))*decay(t,2.9)*(.8*sin(a)+decay(t,8)*(.14*sin(2*a)+.17*sin(3.96*a)));
   }),
   bass:synth(1.8,(t,p)=>(1-decay(t,90))*decay(t,2.6)*(.68*sin(82.407*p)+.22*sin(164.814*p)+.1*sin(247.221*p))),
   kick:synth(.36,(t,p)=>decay(t,13)*sin(51*p+7*(1-decay(t,44)))),
   brush:synth(.16,(t,p,n,low)=>decay(t,25)*(.5*low+.23*n+.27*sin(183*p))),
   shaker:synth(.09,(t,p,n,low)=>decay(t,52)*(n-low)),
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
    master=gain(limit,hidden?0:1);music=gain(master,musicLevel);fx=gain(master,fxLevel);
    sounds=instruments();
    motors=[sounds.drive,sounds.lift,sounds.roller,sounds.lift,sounds.roller]
     .map(buf=>voice(fx,buf,ctx.currentTime,1,0,0,true));
   }
   if(!hidden&&ctx.state!=='running')ctx.resume()?.catch(()=>{});
  }catch{failed=true;ctx?.close?.()?.catch(()=>{})}
 }

 // A 32-bar electric piano arrangement. Bass and close upper voices are
 // separated so the bass can move under sustained common tones.
 const chords=[
  [43,54,57,59,62],[42,52,57,62,66],[35,54,57,61,62],[45,52,54,59,61],
  [40,55,59,62,66],[38,54,57,61,64],[42,52,57,61,64],[45,52,55,59,62]
 ];
 const form=[0,1,2,3,0,6,4,7, 0,1,2,3,4,6,0,7, 2,6,0,5,4,1,0,7, 0,1,2,3,4,7,5,5];
 // Melody entries are pairs of eighth-note offset and MIDI pitch.
 const melody=[
  [3,74,5,69,7,71],[2,69,6,66],[1,66,4,69,5,73],[2,71],
  [3,74,5,78,7,76],[3,73],[0,71,3,69,6,66],[2,64],
  [1,71,3,74,6,78],[1,76,4,74],[3,73,4,69,7,66],[],
  [1,67,4,71],[0,69,3,73,6,76],[0,74,6,71],[3,69],
  [2,66,4,69,7,73],[0,76,4,73],[2,71,5,69],[1,66],
  [3,67,5,71],[0,69,3,66,6,64],[1,62,5,66],[3,64,7,69],
  [2,71,5,74,7,78],[2,76,4,74],[3,73,5,69],[0,71],
  [2,71,5,67],[0,69,4,64],[1,66,3,69,6,74],[]
 ];
 function score(now){
  if(!musicLevel)return;
  const eighth=beat/2;
  if(!beatAt)beatAt=now+.04;
  if(beatAt<now){
   const skip=Math.ceil((now-beatAt)/eighth);
   step=(step+skip)%256;beatAt+=skip*eighth;
  }
  while(beatAt<now+.9){
   const bar=step>>3,k=step%8,chord=chords[form[bar]],line=melody[bar];
   const at=beatAt+(k%2?.024:0),drums=bar>=4&&bar<30&&bar!==15;
   if(!k){
    for(let i=1;i<5;i++)voice(music,sounds.keys,at+.017*i,2**((chord[i]-60)/12),.119-.006*i,(i-2.5)*.24);
    voice(music,sounds.bass,at,2**((chord[0]-40)/12),.21);
   }
   if(k===5&&drums){
    voice(music,sounds.keys,at,2**((chord[2]-60)/12),.071,-.3);
    voice(music,sounds.bass,at,2**((chord[0]-40+(bar%2?7:12))/12),.1);
   }
   for(let j=0;j<line.length;j+=2)if(line[j]===k){
    const rate=2**((line[j+1]-72)/12);
    voice(music,sounds.mallet,at,rate,.104,.19);
    voice(music,sounds.mallet,at+beat*.75,rate,.023,-.43);
   }
   if(drums){
    if(k===0||k===(bar%2?5:4))voice(music,sounds.kick,at,1,.155);
    if(k===2||k===6)voice(music,sounds.brush,at+.009,1,.092,-.15);
    if(k%2)voice(music,sounds.shaker,at,.94+.02*k,k===7?.028:.042,.34);
   }
   beatAt+=eighth;step=(step+1)%256;
  }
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
  const lift=change('lift',24),claw=change('claw',3.2),roller=Math.max(change('intake',pi2*3.5),change('feed',pi2*4)),toggle=Math.max(change('toggle',pi2*3),change('flip',4));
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
  score(now);
  if(active&&r&&fxLevel)robot(s,r,now);else idle();
 }
 return {unlock,volumes,update,suspend};
}
