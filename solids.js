'use strict';
// Convex solids shared by the simulator and the CAD exporter. No runtime
// library, network requests or texture files. Coordinates are local to a
// rigid moving group. A circle is a regular polygon with 8 to 20 sides.
function conceptSolids(id,key,detail=true){
 if(id==='liu-wrist'){
  const group=rotatorSolids(key,detail);
  if(group)return group;
 }
 const solids=[],spec=conceptSpecs[id],accent=spec.accent,base=spec.base||id;
 const air=base==='dr4b-air',dr=spec.kind?spec.kind==='DR4B':base.startsWith('dr4b'),claw=base==='clawscade',banshee=base==='banshee',sides=[-1,1];
 const community=!!spec.community,floor=community?spec.floor:banshee||air;
 const through=id==='banshee'||id==='dr4b-air';
 const mirrored=id==='team1509',inno=id==='ak-inno',lobster=id==='botty-d',flex=id==='botty-c';
 const continuous=id==='platt1',powered=id==='gears',prototype=id==='proto929',chain=id==='shree55';
 const alloy=0xd0d8e1,steel=0x92a3b8,bright=0xf5f6f2,black=0x202939,graphite=0x354155,tyre=0x111924;
 const crimson=0xe04046,gold=0xffb942,green=0x2aa075,pink=0xffacbd,bolt=0x758192;
 const rail=mirrored?0x363940:continuous?0x274976:inno||powered?black:flex?0x6437a3:lobster?alloy:air?0x4c5063:alloy;
 const rocker=powered||mirrored?gold:community?accent:crimson;
 const tower=dr?(spec.pivot??2):-.35;
 const add=(p,q)=>p.map((x,i)=>x+q[i]),sub=(p,q)=>p.map((x,i)=>x-q[i]);
 const mul=(p,t)=>p.map(x=>x*t),unit=p=>mul(p,1/Math.hypot(...p));
 const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
 function rod(a,b,w,d,color,count=4,phase=0){
  const n=unit(sub(b,a)),u=unit(cross(Math.abs(n[1])<.99?[0,1,0]:[0,0,1],n)),v=cross(n,u);
  const ring=[],faces=[],points=[];
  for(let i=0;i<count;i++){
   const t=2*pi*i/count+phase,c=count===4?[1,-1,-1,1][i]:Math.cos(t),s=count===4?[1,1,-1,-1][i]:Math.sin(t);
   ring.push(add(mul(u,c*w/2),mul(v,s*d/2)));
   let j=(i+1)%count;
   faces.push([i,j,j+count,i+count]);
  }
  for(const p of [a,b])for(const offset of ring)points.push(add(p,offset));
  const face=ring.map((_,i)=>i);
  faces.push(face.map(i=>i+count),face.reverse());
  solids.push({points,faces,color});
 }
 const bar=(a,b,w,d,c)=>rod(a,b,w,d,c),strut=(a,b,w,c)=>rod(a,b,w,w,c);
 const tube=(a,b,r,c,n=10,phase=0)=>rod(a,b,r*2,r*2,c,n,phase);
 const box=(x,y,z,w,h,d,c)=>bar([x-w/2,y,z],[x+w/2,y,z],d,h,c);
 const drum=(x,y,z,r,d,c,n=12,phase=0)=>tube([x,y,z-d/2],[x,y,z+d/2],r,c,n,phase);
 const pin=(x,y,z,r,h,c,n=10)=>tube([x,y-h/2,z],[x,y+h/2,z],r,c,n);
 function channel(x,y,z,length,color=rail,spots=detail){
  box(x,y,z,length,.71,.35,color);
  for(const s of sides)box(x,y+s*.326,z,length,.08,.58,color===alloy?bright:steel);
  if(spots)for(let k=1;k<length/.64;k++)box(x-length/2+.64*k,y,z,.205,.205,.368,graphite);
 }
 function post(x,y,z,height,color=rail,w=.78){
  box(x,y,z,w,height,.4,color);
  for(const s of sides)box(x+s*(w/2-.034),y,z,.08,height,.61,color===alloy?bright:steel);
  if(detail)for(let i=.45;i<height-.1;i+=.67)box(x,y-height/2+i,z,.21,.215,.42,graphite);
 }
 function gear(r,d,c){
  drum(0,0,0,r-.12,d,c,16);
  if(detail)for(let i=0;i<20;i++){
   const t=pi*i/10,pt=rr=>[Math.cos(t)*rr,Math.sin(t)*rr,0];
   bar(pt(r-.19),pt(r),d,.18,c);
  }
  for(const s of sides){
   drum(0,0,s*d/2,r*.74,.04,graphite,16);
   if(detail)for(let i=0;i<6;i++){
    const t=pi*i/3;
    bar([0,0,s*d/2],[r*.78*Math.cos(t),r*.78*Math.sin(t),s*d/2],.09,.18,c);
   }
  }
  drum(0,0,0,r*.31,d+.18,c);drum(0,0,0,.185,d+.24,alloy,8);
 }
 function motor(x,y,z,w,h,d){
  box(x,y,z,w,h,d,black);box(x,y+h*.39,z,w+.04,.15,d+.04,graphite);
  box(x+w*.25,y,z,w*.087,h+.04,d+.05,crimson);
  if(detail)for(let i=0;i<4;i++)box(x-w*(.09+i*.085),y,z,w*.043,h*.6,d+.02,bolt);
 }
 // Position the chain, side rails and bearing flats from the actual axle
 // stations. The two sides share parts but the outer faces point outwards.
 function driveSide(s){
  const out=spec.track/2+.995,inside=spec.track/2-.945;
  const [rear,center,front]=spec.axles,y=spec.wheelRadius;
  channel(0,1.5,s*out,14.26);
  channel(-.2,1.7,s*inside,13.55,steel,false);
  box(-.16,1.97,s*out,12.81,.18,.38,accent);
  box(-.6,1.1,s*(inside-.31),12.8,.31,.66,graphite);
  for(const x of spec.axles){
   box(x,y,s*(out+.21),.7,.54,.12,graphite);
   drum(x,y,s*(out+.27),.17,.16,bright,8);
   drum(x,y,s*(out+.36),.105,.05,tyre,6);
  }
  if(chain||mirrored||inno){
   const z=s*(spec.track/2+.68);
   for(const x of [rear,front]){
    drum(x,y,z,1.03,.15,tyre,16);drum(x,y,z+s*.07,.85,.06,accent,16);
    drum(x,y,z+s*.12,.6,.06,graphite,12);
   }
   for(const sign of sides){
    box((rear+front)/2,y+sign*1.02,z,front-rear,.14,.22,tyre);
    if(detail)for(let x=rear;x<front;x+=.44)box(x,y+sign*1.02,z,.21,.16,.24,bolt);
   }
  }
  if(prototype){
   // Raised gearbox, intermediate gears and the two outer wheel outputs.
   for(const [x,cy,r] of [[rear,y,1.06],[front,y,1.06],[center-1.49,y+1.1,.86],[center+1.49,y+1.1,.86],[center,y+2.17,.98]]){
    const z=s*(out-.36);
    drum(x,cy,z,r,.31,accent,16);
    drum(x,cy,z+s*.16,r*.78,.08,tyre,12);
    if(detail)for(let i=0;i<5;i++)strut([x,cy,z+s*.2],[x+Math.cos(2*pi*i/5)*r*.84,cy+Math.sin(2*pi*i/5)*r*.84,z+s*.2],.115,accent);
    drum(x,cy,z+s*.29,.23,.35,steel,8);
   }
   for(const t of sides)strut([center+t*2.4,y,s*out],[center,y+2.17,s*out],.33,steel);
   drum(center,y+2.17,s*out,.35,.37,black);
   drum(center,y+2.17,s*(out+.18),.16,.1,bright,8);
  }
  motor(-3.55,2.58,s*3.36,3.45,1.75,1.85);
  if(chain){
   motor(-3.55,4.37,s*3.36,3.45,1.7,1.85);
   motor(2.74,2.5,s*3.39,2.16,1.45,1.67);
  }else if(dr||continuous)motor(.2,2.35,s*3.27,3.45,1.7,1.92);
  // Thin rear panel fixed to the outer rail, with a contrasting slash.
  const width=prototype?2.96:mirrored?5.24:4.25,cx=prototype?-5.18:-4.06;
  box(cx,3.13,s*out,width,2.19,.13,rail);
  box(cx,3.18,s*(out+.075),width-.18,1.74,.07,accent);
  const n=chain?3:inno||prototype||continuous?2:1;
  for(let i=0;i<n;i++){
   const x=cx+width*.5-.92-i*.54;
   bar([x-.52,2.31,s*(out+.113)],[x+.34,4.05,s*(out+.113)],.06,.32,black);
  }
  for(const h of [2.5,3.87])drum(cx-width/2+.34,h,s*(out+.13),.094,.06,steel,6);
 }
 function liftStay(s){
  // Braces in separate planes clear the folding links and moving slides.
  const z=s*(dr?4.4:4.25),rear=[-4.97,2.24,z],front=[4.8,2.19,z];
  const head=[tower,dr?12.74:12.8,z];
  if(inno||powered){
   const foot=[head[0],2.19,z];
   for(const anchor of [rear,front]){
    const joint=[(anchor[0]+head[0])*.5,7.5,z];
    strut(anchor,head,.34,steel);
    strut(foot,joint,.27,accent);
    drum(...joint,.27,.61,graphite,8);
    drum(...joint,.13,.7,bright,6);
   }
  }else if(continuous||mirrored||prototype){
   const joint=[head[0],8.55,z];
   bar(rear,head,.5,.62,rail);
   bar(front,joint,.48,.5,rail);
   bar([rear[0],rear[1],z+s*.27],[head[0],head[1],z+s*.27],.08,.19,accent);
   bar([rear[0],rear[1],z-s*.27],[head[0],head[1],z-s*.27],.08,.19,accent);
   drum(...joint,.32,.76,accent);
   drum(...joint,.16,.92,tyre,8);
   if(prototype||continuous){
    strut([-2.12,2.19,z],joint,.36,steel);
    strut([3.2,2.19,z],head,.32,accent);
   }
  }else{
   strut(rear,head,.47,rail);
   strut(front,[head[0],10.8,z],.41,steel);
   if(lobster||chain){
    const mid=[(rear[0]+head[0])/2,(rear[1]+head[1])/2,z];
    strut(mid,[head[0],6.36,z],.33,accent);
    strut(mid,[head[0],8.65,z],.33,accent);
   }
  }
 }
 switch(key){
 case 'Chassis':{
  for(const s of sides){
   if(community){
    driveSide(s);
    liftStay(s);
   }else{
    channel(0,1.5,s*6.77,14.26);
    channel(-.2,1.7,s*4.83,13.55,steel,false);
    box(-.16,1.97,s*6.78,12.81,.18,.38,accent);
    box(-.6,1.1,s*4.5,12.8,.31,.69,graphite);
   }
   bar([4.65,.85,s*2.14],[8.24,.85,s*4.29],.39,.49,accent);
   bar([6,.85,s*4.76],[8.24,.85,s*4.29],.3,.49,bright);
   pin(8.24,.85,s*4.29,.31,.56,tyre);
   if(!community){
    for(const x of [-5.46,-.45,5.46])drum(x,1.625,s*6.99,.18,.17,black,8);
    if(through)motor(-4.3,3.58,s*3.79,2.39,1.31,1.12);
    else motor(-3.55,2.58,s*3.36,3.45,1.75,1.85);
    if(!claw&&!banshee)motor(.2,2.35,s*3.27,3.45,1.7,1.92);
   }
   if(continuous){
    // Guide skids rise up to the lip of the intake on each side.
    bar([4.65,1.8,s*2.14],[8.24,1.8,s*4.29],.37,.23,rail);
    for(const x of [4.65,8.24])pin(x,1.31,s*(x===4.65?2.14:4.29),.14,1.19,steel);
    pin(8.24,1.45,s*4.29,.29,.47,tyre);
   }
   // Independent back wall mechanism, with diagonal stays inside the tire line.
   post(-5.8,7.62,s*3.6,11.7,claw?alloy:graphite,.58);
   strut([-2.1,2.14,s*3.97],[-5.8,11.15,s*3.6],.31,steel);
   drum(-5.8,13.2,s*3.6,.51,.76,accent);
   box(-6.05,13.2,s*3.6,1.02,.56,.68,steel);
   if(dr){
    post(tower,9.69,s*4.4,15.26,rail,1);
    if(!community){
     bar([-2.97,2.48,s*4.4],[2,12.74,s*4.4],.44,.51,rail);
     bar([5.4,2.19,s*4.4],[2,9.65,s*4.4],.39,.48,graphite);
    }else{
     box(tower-.46,9.6,s*4.4,.11,14.2,.65,accent);
     for(const h of [10,12.5])drum(tower,h,s*4.7,.19,.34,steel,8);
    }
    for(const y of [13.511,16.511]){
     drum(tower,y,s*4.4,.49,.96,accent);drum(tower,y,s*4.4,.19,1.14,tyre,8);
    }
    motor(tower-.02,11.4,s*3.14,1.64,3.15,1.93);
   }else{
    post(-.35,9.57,s*4.31,15.66,rail,1.29);
    post(.46,9.61,s*4.03,15.37,graphite,.38);
    if(!community){
     bar([-4.97,2.13,s*4.25],[-.35,12.8,s*4.25],.52,.48,rail);
     bar([4.14,2.3,s*4.25],[-.35,11.23,s*4.25],.5,.44,steel);
    }else{
     box(-.95,9.6,s*4.31,.13,15.24,.68,accent);
     for(const y of [3.45,8.4,13.35])box(-.35,y,s*4.53,.86,.19,.11,bright);
    }
    motor(-1.47,5.07,s*3.24,1.55,3.12,1.67);
    drum(-.35,16.73,s*4.31,.57,.75,rocker);
    drum(-.35,16.73,s*4.31,.19,.83,steel,8);
    box(-.88,10.17,s*3.88,.085,12.64,.085,tyre);
   }
   if(through){
    // Flared rear mouth. Each pair of bearing plates carries one shaft.
    box(-6.32,1.52,s*5.72,1.49,.69,2.26,rail);
    bar([-7.26,1.34,s*4.51],[-5.03,2.29,s*2.98],.26,.62,accent);
    bar([-6.56,.94,s*2.94],[-6.56,6.02,s*2.94],.3,.48,rail);
    bar([-6.56,6.02,s*2.94],[-5.8,6.02,s*3.6],.4,.53,rail);
    bar([-3.74,8.04,s*2.94],[-5.8,10.65,s*3.6],.39,.38,steel);
    bar([-4.61,1.57,s*2.94],[-4.38,1.52,s*4.83],.41,.34,steel);
    bar([1.05,4.69,s*2.94],[1.62,1.51,s*3.77],.33,.4,graphite);
    let last;
    for(const [x,y,dir] of throughIntakeDrums){
     if(last&&last[2]===dir){
      const [px,py]=last;
      bar([px,py,s*2.94],[x,y,s*2.94],.34,.61,rail);
      for(const off of [-.34,.34])strut([px,py+off,s*3.14],[x,y+off,s*3.14],.085,tyre);
     }
     drum(x,y,s*3.12,.37,.2,dir===1?accent:crimson,10);
     drum(x,y,s*3.25,.145,.18,bright,8);
     last=[x,y,dir];
    }
    // Thin guide edges continue through to the forward end of the bed.
    bar([-6.48,2.09,s*2.64],[-1.48,5.96,s*2.13],.14,.35,steel);
    bar([-1.48,5.96,s*2.13],[2.95,5.96,s*2.13],.14,.35,accent);
    bar([2.95,5.96,s*2.13],[4.28,4.62,s*2.13],.14,.35,steel);
   }else if(floor){
    bar([3.85,.91,s*4.12],[6.92,.89,s*3.99],.36,.55,graphite);
    drum(5.85,1.43,s*4.05,.71,.2,crimson);
    drum(4.26,2.28,s*4.05,.93,.21,graphite);
    strut([3.38,3.64,s*2.17],[6.53,1.65,s*2.17],.15,steel);
    // Inclined return path behind the carriage.
    if(!community||banshee){
     bar([-5.37,3.48,s*2.4],[-1.07,8.07,s*2.4],.45,.55,steel);
     bar([-5.43,3.58,s*2.85],[-1.16,8.16,s*2.85],.79,1.44,black);
    }else{
     bar([3.03,3.28,s*4.05],[6.48,1.28,s*4.05],.23,.49,rail);
     bar([3.03,3.28,s*4.18],[6.48,1.28,s*4.18],.08,.21,accent);
    }
    if(banshee){
     for(let i=0;i<4;i++){
      const x=-5.2+i*1.14,y=4.3+i*1.15;
      drum(x,y,s*1.44,.83,1.11,green,10);
      drum(x,y,s*2.85,.43,.26,crimson,10);
     }
    }
   }
   if(through&&air){
    // Fit the pneumatic bottles under the forward end of the transfer.
    tube([.82,2.43,s*1.34],[4.05,2.43,s*1.34],.57,alloy,12);
    for(const x of [1.04,3.83])tube([x-.12,2.43,s*1.34],[x+.12,2.43,s*1.34],.62,black,12);
    tube([4.03,2.43,s*1.34],[4.36,2.43,s*1.34],.21,gold,8);
   }else if((claw||air||continuous)&&!powered){
    // Pneumatic reservoirs, straps and brass fittings.
    tube([-5.39,4.25,s*2.15],[-1.4,4.25,s*2.15],.67,community?steel:alloy,12);
    for(const x of [-5.23,-1.56])tube([x-.12,4.25,s*2.15],[x+.12,4.25,s*2.15],.71,black,12);
    tube([-5.89,4.25,s*2.15],[-5.32,4.25,s*2.15],.28,gold,8);
   }
  }
  if(!through){
   box(-6.32,1.52,0,1.49,.69,13.7,rail);box(-4.73,1.44,0,3.47,.48,8.91,graphite);
   box(-6.87,2.6,0,.19,2.28,7.4,claw?bright:graphite);box(-6.98,3.36,0,.09,.42,7.36,accent);
  }
  box(-6.12,through?10.65:9.63,0,.32,.38,7.61,steel);
  if(!claw)drum(-6.47,13.2,0,.16,8.28,alloy);
  else drum(-5.48,13.2,0,.17,8.03,crimson);
  const x=tower;
  drum(x,16.88,0,.15,8.94,steel);
  box(x,15.88,0,.48,.61,8.5,rail);
  box(x+.28,15.88,0,.15,.45,5.37,accent);
  for(const s of sides)drum(x,16.88,s*4.5,.255,.25,black);
  // V5 controller, inset display and status lights.
  if(through){
   box(-1.06,.65,0,3.07,.25,9.35,steel);
   box(-1.06,1.35,0,2.96,1.11,4.37,black);
   box(-1.06,1.93,0,2.32,.08,3.42,steel);box(-1.06,1.99,0,2.06,.05,3.21,0x1e466c);
  }else{
   box(-2.31,2.25,0,4.37,1.58,4.44,black);
   box(-2.31,3.08,0,3.67,.08,3.42,steel);box(-2.31,3.13,0,3.36,.05,3.21,0x1e466c);
   if(detail)for(let k=0;k<3;k++)box(-2.99+k*.69,3.17,-.57,.44,.05,1.44,[accent,0x70d3f9,bright][k]);
  }
  box(2.15,1.31,0,2.05,.59,9.68,graphite);
  if(air)box(2.15,1.64,0,1.62,.1,4.75,0x4dccf9);
  break;
 }
 case 'Wheel':{
  drum(0,0,0,1.52,1.04,tyre,16);
  for(let i=0;i<12;i++){
   const t=pi*i/6;
   drum(1.432*Math.cos(t),1.432*Math.sin(t),0,.193,1.14,i%2?graphite:black,8);
  }
  drum(0,0,0,1.13,1.08,bolt);drum(0,0,0,.91,1.11,black);
  for(let j=0;j<6;j++){
   const t=pi*j/3;
   bar([0,0,0],[.93*Math.cos(t),.93*Math.sin(t),0],1.14,.16,steel);
  }
  drum(0,0,0,.39,1.24,accent,10);drum(0,0,0,.155,1.35,bright,8);
  break;
 }
 case 'Traction wheel':
  drum(0,0,0,1.55,1,tyre,24);
  for(let i=0;i<24;i++){
   const t=i*pi/12,pt=r=>[r*Math.cos(t),r*Math.sin(t),0];
   bar(pt(1.51),pt(1.62),1.04,.24,i%2?black:graphite);
  }
  drum(0,0,0,1.15,1.06,steel,16);
  drum(0,0,0,.92,1.1,tyre,16);
  for(let j=0;j<8;j++){
   const t=j*pi/4;
   bar([0,0,0],[Math.cos(t),Math.sin(t),0],1.12,.17,accent);
  }
  drum(0,0,0,.39,1.22,steel);drum(0,0,0,.17,1.32,black,8);
  break;
 case 'Gear':gear(1.75,.38,mirrored?crimson:rocker);break;
 case 'Drive gear':gear(1.02,.18,community?accent:crimson);break;
 case 'Lower four-bar':
 case 'Upper four-bar':{
  const lower=key==='Lower four-bar',length=lower?(spec.lower||NOV.lower):(spec.upper||NOV.upper);
  const color=lower?rail:mirrored?steel:inno?0x437da2:prototype?graphite:air?graphite:alloy;
  channel(length/2,0,0,length,color);
  if(community){
   for(const side of sides){
    box(length*.5,lower?-.28:.28,side*.29,length-.62,.17,.07,lower?accent:steel);
    if(inno||prototype)for(const x of [1.23,length-1.23])box(x,0,side*.21,1.28,.57,.11,accent);
   }
   for(const x of [.3,length-.3])drum(x,0,0,.16,.71,tyre,8);
  }
  break;
 }
 case 'Reversing pivot':
  post(0,4.75,0,10.77,rail,1.07);
  for(const y of [0,3,6.5,9.5]){
   drum(0,y,0,.42,1.37,accent);
   drum(0,y,0,.19,1.83,tyre,8);
  }
  motor(.12,4.73,0,1.64,2.11,1.44);break;
 case 'Lift crossmember':
  box(0,0,0,.59,.52,8.11,steel);
  if(community){
   box(-.31,0,0,.1,.56,7.66,accent);
   if(inno||prototype)for(const t of sides)strut([0,0,0],[0,-4.9,t*3.93],.24,rail);
   if(mirrored)motor(0,.33,0,2.15,1.75,2.77);
  }
  break;
 case 'Flap':
  channel(-1,0,0,2.7,steel,false);
  box(-2.39,0,0,.43,.92,2.6,accent);
  box(-2.62,0,0,.15,.76,2.57,tyre);
  drum(0,0,0,.4,1.04,crimson);
  bar([.14,.18,0],[-1.64,.43,0],.42,.22,bright);
  if(powered||chain){
   for(const s of sides){
    strut([0,.25,0],[-2.4,.25,s*1.18],.24,rail);
    drum(-2.35,.07,s*1.28,.39,.24,accent,8);
   }
   box(-2.73,.08,0,.12,.27,2.46,bright);
  }
  break;
 case 'Toggle wheel':
  drum(0,0,0,1.06,1.07,tyre);
  drum(0,0,0,.72,1.19,accent);
  drum(0,0,0,.34,1.29,alloy);
  for(let j=0;j<6;j++)drum(.94*Math.cos(j*pi/3),.94*Math.sin(j*pi/3),0,.223,1.14,graphite,6);
  break;
 case 'First slide':
 case 'Second slide':
 case 'Third slide':{
  const second=key==='Second slide',third=key==='Third slide';
  const x=third?1.95:second?1.43:.62,z=third?2.67:second?3.07:3.59,top=third?17.26:second?17.19:17.08;
  for(const s of sides){
   post(x,top-7.75,z*s,15.5,third?accent:second?rail:steel,continuous?.58:.79);
   drum(x,top-.54,s*z,.46,.65,accent);
   drum(x,top-.54,s*z,.19,.76,tyre,8);
   box(x-.23,top-7.89,s*(z-.34),.077,14.8,.077,tyre);
   box(x+.23,top-7.89,s*(z-.34),.077,14.8,.077,second?crimson:bright);
   for(const y of [2.17,9.22])box(x,y,z*s,.93,.42,.6,graphite);
   if(community){
    drum(x,top-14.79,s*z,.38,.61,rocker);
    drum(x,top-14.79,s*z,.13,.77,graphite,8);
    box(x+.34,top-7.43,z*s,.09,13.01,.16,second?accent:bright);
   }
  }
  for(const y of [2.86,top-.34])drum(x,y,0,.14,2*z,alloy,8);
  if(second||third)box(x,top-.83,0,.45,.49,2*z,third?rail:accent);
  if((powered&&second)||third)for(const s of sides)strut([x,top-.82,s*z],[x,top-4.33,0],.29,accent);
  break;
 }
 case 'Winch':
  drum(0,0,0,.21,9.86,alloy);
  for(const s of sides){
   drum(0,0,3.02*s,.69,.78,tyre);
   for(const z of [2.59,3.47])drum(0,0,s*z,.87,.16,crimson);
   drum(0,0,4.77*s,1.27,.26,rocker,16);
   drum(0,0,4.93*s,.77,.12,graphite);
   box(0,0,5.01*s,1.69,.17,.09,bright);
  }
  break;

 case 'Carriage':{
  const x=spec.reach-2.75;
  if(dr){
   for(const s of sides){
    post(4.475,3.48,s*3.63,4.46,rail,.78);
    for(const y of [1.98,4.98]){
     drum(4.475,y,s*3.63,.45,.81,accent);
     drum(4.475,y,s*3.63,.175,1,tyre,8);
    }
    strut([4.475,4.98,s*3.63],[x,6.8,s*2.01],.53,steel);
   }
   if(through)box(x,1.69,0,.56,.39,7.3,steel);
   else box(x,6.82,0,.76,.57,4.65,steel);
   if(!air){
    box(4.48,4.61,0,.73,1.1,7.03,graphite);
    box(4.96,5.02,0,.88,.39,3.16,alloy);
    for(const s of sides)pin(NOV.hinge,5.84,s*.75,.22,4.6,steel);
   }
  }else{
   const cx=continuous?2.55:2.17,cz=continuous?2.17:2.58;
   for(const s of sides){
    post(cx,4.93,s*cz,7.14,steel,.68);
    for(const y of [2.17,7.77])drum(cx,y,s*cz,.43,.77,accent);
    bar([cx,7.73,s*cz],[x,4.01,s*2.18],.46,.42,rail);
    bar([cx,3.46,s*cz],[x,3.46,s*2.18],.56,.49,rail);
    if(continuous){
     drum(x,3.24,s*2.42,.91,.38,accent,16);
     drum(x,3.24,s*2.61,.56,.16,graphite);
     drum(x,3.24,s*2.71,.28,.19,bright,8);
     bar([cx,7.33,s*cz],[x,6.62,s*2.07],.43,.42,accent);
    }
   }
   if(!through)box(cx,7.33,0,.68,.66,cz*2+.04,graphite);
   box(cx,3.41,0,.68,.75,cz*2+.04,rail);
   if(powered)motor(x-.47,5.44,0,1.54,2.73,1.86);
   if(banshee)for(const s of sides){
    drum(3.7,4.52,s*2.77,1.19,.24,flex?accent:crimson);
    drum(3.7,4.52,s*2.92,.64,.14,steel);
    if(!flex)motor(3.14,5.74,s*3.36,2.72,1.29,1.06);
   }
  }
  if(base!=='dr4b-roller'){
   for(const s of sides){
    post(x,4.83,s*2.09,4.65,graphite,.49);
    box(x,4.5,s*2.07,.24,3.67,.61,steel);
   }
   if(!through)box(x,6.62,0,.42,.52,4.48,accent);
   drum(x,3.24,0,.23,4.61,steel);
  }
  break;
 }
 case 'Yoke':
  box(-2.72,0,0,.81,1,4.48,graphite);
  if(powered){
   // Spur gears on the vertical axes are carried with the moving fingers.
   box(-2.81,.75,0,1.15,.53,3.42,rail);
   pin(-2.81,.91,0,.3,.82,steel);
  }else if(community){
   const length=.94+(spec.stroke||(mirrored?50:25))/25.4;
   drum(-2.83,.12,0,.38,length,mirrored?crimson:bright);
   for(const s of sides){
    drum(-2.83,.12,s*length*.47,.41,.18,tyre);
    pin(-2.83,.5,s*length*.34,.12,.27,gold,8);
   }
  }else drum(-2.72,0,0,.34,2.38,bright);
  for(const s of sides){
   if(!community)drum(-2.72,0,s*.94,.38,.23,black);
   pin(-2.28,0,s*1.18,.35,1.83,accent);
   drum(-2.72,0,s*2.19,.44,.33,accent);
   drum(-2.72,0,s*2.38,.2,.12,tyre);
  }
  break;
 case 'Piston rod':
  if(community)tube([-.64,.06,0],[.64,.06,0],.12,steel,8);
  else box(0,0,0,1.13,.18,.18,alloy);
  break;
 case 'Jaw R':case 'Jaw L':{
  const s=key==='Jaw R'?1:-1;
  if(community){
   // The fingers wrap around an upright piece. The profile follows two
   // curved plates connected by pins and compliant contact pads.
   const outline=lobster?[[0,0],[.58,.04],[1.18,.47],[1.8,.69],[2.7,.69],[3.42,.42],[3.86,-.23]]:
    mirrored?[[0,0],[.82,.34],[1.27,.7],[3,.7],[3.67,.18],[3.67,-.37]]:
    powered?[[0,0],[.75,.46],[1.6,.71],[2.97,.71],[3.65,.23],[3.97,-.12]]:
    [[0,0],[1.17,.69],[2.19,.78],[3.09,.69],[3.86,-.08]];
   const gap=lobster?.57:mirrored?.82:.66;
   for(let i=1;i<outline.length;i++){
    const [x0,z0]=outline[i-1],[x,z]=outline[i];
    for(const t of sides)bar([x0,t*gap,z0*s],[x,t*gap,z*s],.35,.26,i===outline.length-1?accent:t>0?rail:steel);
    if(i>1&&i<outline.length-1)bar([x0,0,(z0-.08)*s],[x,0,(z-.08)*s],.31,.72,tyre);
    if(i===2||i===outline.length-1||i===outline.length-2){
     pin(x,0,s*z,.19,2*gap+.21,graphite);
     pin(x,0,s*z,.11,2*gap+.43,bright,8);
    }
   }
   if(powered){
    pin(0,1.11,0,1.11,.31,accent,16);
    pin(0,1.29,0,.85,.09,black,16);
    if(detail)for(let i=0;i<16;i++){
     const t=pi*i/8;
     strut([Math.cos(t),1.11,Math.sin(t)],[1.18*Math.cos(t),1.11,1.18*Math.sin(t)],.21,accent);
    }
    pin(0,1.29,0,.28,.33,steel);
   }else{
    strut([0,0,0],[-.54,.06,s*.81],.28,steel);
    pin(-.54,.06,s*.81,.16,.53,accent);
   }
   break;
  }
  for(const t of sides){
   const y=t*.66;
   bar([0,y,0],[1.04,y,s*.65],.36,.29,rail);
   bar([1.04,y,s*.65],[2.96,y,s*.65],.36,.29,air?black:alloy);
   bar([2.96,y,s*.65],[3.78,y,s*.04],.38,.32,accent);
  }
  for(const [x,z] of [[1.19,.6],[2.77,.6],[3.6,.11]]){
   pin(x,0,s*z,.27,1.42,tyre);
   pin(x,0,s*z,.129,1.8,bright,8);
  }
  box(2,0,s*.56,1.97,.93,.41,tyre);
  box(2,0,s*.83,1.48,.57,.15,accent);
  strut([0,0,0],[-.45,0,s*.81],.28,steel);
  break;
 }
 case 'Roller fork':
  if(flex){
   const station=(spec.rollerSpacing||3.3)/2;
   // A horizontal plate with an open center. The roller shafts run
   // across the opening and the side motor tilts with the fork.
   for(const s of sides){
    box(-.23,0,s*1.96,5.21,.18,.77,steel);
    box(-.23,.09,s*2.12,5.13,.48,.33,rail);
    box(-.23,.35,s*2.12,5.12,.12,.34,accent);
    box(s*2.15,-.26,0,.45,.21,3.48,steel);
    for(const t of sides){
     drum(station*t,0,s*2.1,.44,.64,rail);
     drum(station*t,0,s*2.45,.28,.11,crimson,8);
     drum(station*t,0,s*2.55,.13,.14,bright,8);
    }
   }
   motor(-1.57,.04,3.02,2.44,1.3,1.2);
   for(const sign of sides)box(0,sign*.43,-2.44,2*station,.094,.13,tyre);
   break;
  }
  for(const s of sides){
   channel(-.31,.14,s*1.8,5.95,alloy);
   box(.1,.51,s*1.8,4.97,.11,.5,pink);
   motor(-2.51,.22,s*2.48,2.21,1.07,.99);
   bar([-.13,.07,s*1.8],[-2.62,1.28,s*1.8],.22,.2,steel);
   for(const x of [-2.28,2.28])drum(x,0,s*1.87,.39,.35,crimson,10);
  }
  break;
 case 'Band roller':
  if(flex){
   drum(0,0,0,.14,4.89,alloy,8);
   for(const s of sides){
    const z=s*.72;
    drum(0,0,z,.8125,.87,green,16);
    drum(0,0,z,.52,.91,tyre,12);
    drum(0,0,z,.28,1.03,crimson,8);
    if(detail)for(let i=0;i<8;i++){
     const a=pi*i/4,b=a+.42;
     strut([Math.cos(a)*.28,Math.sin(a)*.28,z+s*.47],[Math.cos(b)*.71,Math.sin(b)*.71,z+s*.47],.105,green);
    }
   }
   break;
  }
  drum(0,0,0,.21,4.35,alloy);
  for(const s of sides){
   drum(0,0,s*1.25,.87,.31,crimson,12);
   drum(0,0,s*1.43,.74,.13,bright,12);
   drum(0,0,s*1.54,.36,.13,black,8);
   drum(0,0,s*2.19,.24,.21,steel);
   for(let i=0;i<8;i++){
    const a=i*pi/4,b=a+s*pi/4;
    strut([.82*Math.cos(a),.82*Math.sin(a),-1.29],[.82*Math.cos(b),.82*Math.sin(b),1.29],.123,s===1?pink:bright);
   }
  }
  for(const z of [-.65,0,.65])drum(0,0,z,.76,.33,0x9c364e);
  break;
 case 'Intake drum':
  if(through){
   drum(0,0,0,.17,6.4,alloy);
   for(const s of sides){
    for(const z of [.47,1.39,2.31])drum(0,0,s*z,.82,.79,banshee?green:tyre);
    for(let i=0;i<8;i++){
     const a=pi*i/4,b=a+.35;
     strut([.805*Math.cos(a),.805*Math.sin(a),s*.1],[.805*Math.cos(b),.805*Math.sin(b),s*2.7],.105,banshee?0x8bf5bc:pink);
    }
    drum(0,0,s*2.76,.58,.13,air?pink:accent);
   }
   break;
  }
  drum(0,0,0,.23,2.46,alloy);
  for(const z of [-.65,0,.65])drum(0,0,z,mirrored?1:.92,.54,banshee||mirrored?green:tyre);
  for(let i=0;i<9;i++){
   const a=2*pi*i/9,b=a+.31;
   strut([.89*Math.cos(a),.89*Math.sin(a),-.94],[.89*Math.cos(b),.89*Math.sin(b),.94],.114,banshee?0x74df9c:steel);
  }
  for(const s of sides)drum(0,0,s*.93,.65,.13,community?accent:air?pink:green);
  break;
 // Geometric equivalents of the NOV flex-wheel stacks for standalone CAD.
 case 'jaw R':case 'jaw L':{
  const s=key==='jaw R'?1:-1;
  pin(0,5.77,0,.76,.44,crimson);
  for(const y of [4.11,7.87]){
   bar([0,y,0],[1.15,y,s*2.81],.54,.32,steel);
   bar([1.15,y,s*2.81],[2.88,y,s*2.26],.64,.35,alloy);
   bar([2.88,y,s*2.26],[2.65,y,s*3.63],.47,.27,graphite);
  }
  pin(.55,5.94,s*1.38,.2,3.96,steel);
  box(1.77,6.28,s*3.27,1.63,2.22,1.3,black);
  box(1.77,6.88,s*3.27,1.69,.23,1.35,crimson);
  break;
 }
 case 'roller R':case 'roller L':
  pin(0,4.56,0,.175,6.24,steel);
  for(let i=0;i<6;i++){
   const y=1.93+i*.99;
   pin(0,y,0,1,.77,i===5?crimson:green,12);
   pin(0,y+.39,0,.69,.12,tyre);
  }
  break;
 case 'motor R':case 'motor L':pin(0,4.96,0,.346,2.42,black);break;
 default:throw Error('Missing CAD group '+key);
 }
 return solids;
}
// Emit flat-shaded triangles once per part. Render passes only change its
// transform. Winding is outward even on the undersides of lifted parts.
function conceptMesh(solids){
 const verts=[];
 for(const {color,points,faces} of solids){
  const [r,g,b]=rgb(color);
  for(const face of faces){
   const [p,q,t]=face.map(i=>points[i]);
   const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],a=t[0]-p[0],b0=t[1]-p[1],c=t[2]-p[2];
   const nx=y*c-z*b0,ny=z*a-x*c,nz=x*b0-y*a;
   const l=(.43*nx+.77*ny+.47*nz)/Math.hypot(nx,ny,nz);
   const k=(.76+.32*l+.08*Math.max(0,l))/255;
   const rgba=[Math.min(1,r*k),Math.min(1,g*k),Math.min(1,b*k),1];
   for(let i=2;i<face.length;i++)for(const v of [face[0],face[i-1],face[i]])verts.push(...points[v],...rgba);
  }
 }
 return {verts:new Float32Array(verts)};
}
