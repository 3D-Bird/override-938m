'use strict';
// Practice on a separate match field. Only the display clock is accelerated.
function createAutonPreview({mode,models,spots,teams,steps,partner}){
 const field=newState(mode,false,models);
 placeRobots(field,spots,steps,partner);
 for(const r of field.bots){
  r.ai=r.id!==0;
  if(r.ai&&teams[r.id])r.profile=teams[r.id];
 }
 attachAuton(field,0,steps);
 if(partner)attachAuton(field,2,partner.steps);
 const point=i=>field.bots[i].x.toFixed(2)+','+field.bots[i].z.toFixed(2);
 const points=[point(0)],partnerPoints=partner?[point(2)]:null;
 let pending=0,ticks=0;
 const run={field,advance(seconds){
  pending+=seconds;
  while(pending+1e-10>=dt&&field.phase==='auto'){
   tick(field,{});
   pending-=dt;
   // Record at 20 Hz regardless of the preview playback rate.
   if(++ticks%6===0){
    if(point(0)!==points.at(-1))points.push(point(0));
    if(partnerPoints&&point(2)!==partnerPoints.at(-1))partnerPoints.push(point(2));
   }
  }
  run.time=ticks*dt;
  run.ended=field.phase!=='auto';
  run.progress=autonProgress(field,0);
  run.trace=points.join(' ');
  if(partnerPoints){
   run.partnerTrace=partnerPoints.join(' ');
   run.partnerProgress=autonProgress(field,2);
  }
  if(run.ended){
   const {R,B}=field.autonResult;
   run.totals={R,B};
  }else{
   const score=scores(field);
   run.totals={R:score.R.total,B:score.B.total};
  }
 }};
 run.advance(0);
 return run;
}

// Overlay the same top view used for starting positions. Leave the route
// handles clickable even when the robot covers one.
function autonRobotArt(field){
 const color={R:'#ff6377',B:'#67b1ff',Y:'#ffda55',c:'#d9f4fa',o:'#96a4b5'};
 let svg='<g pointer-events="none" text-anchor="middle" font-family="Ethnocentric, sans-serif" font-weight="800">';
 for(const t of field.switches)if(t.c!=='Y'&&!t.delay){
  svg+='<rect x="-13" y="-71.5" width="26" height="2.8" fill="'+color[t.c]+'" transform="rotate('+Math.atan2(t.x,-t.z)*180/pi+')"/>';
 }
 for(const g of field.goals)if(g.stack.length){
  const top=g.stack.at(-1);
  svg+='<circle cx="'+g.x+'" cy="'+g.z+'" r="1.65" fill="'+color[top[0]]+'"/>';
  if(g.stack.length>(g.c==='N'?1:0)){
   svg+='<g transform="translate('+(g.x+3.5)+' '+(g.z-3.5)+')"><circle r="2.65" fill="#101c2c" stroke="#79f2d1" stroke-width=".45"/><text y="1.3" font-size="3.8" fill="white">'+g.stack.length+'</text></g>';
  }
 }
 for(const r of field.bots){
  const active=r.id===0,trim=active?'#ffb875':'#d9e5ef',jaw=2.1+r.claw*1.45;
  const load=r.pin||r.cup,feed=r.feed?.stack?.at(-1)||r.feed?.item;
  svg+='<g transform="translate('+r.x+' '+r.z+')" opacity="'+(active?1:.68)+'"><g transform="rotate('+r.a*180/pi+')">'+
   '<rect x="-7.4" y="-6.8" width="13.6" height="13.6" rx="2" fill="#0b1826" stroke="'+trim+'" stroke-width="'+(active?1:.5)+'"/>'+
   '<path d="M-6 -5.4H5M-6 5.4H5" stroke="#94a7bb" stroke-width="1.3" stroke-dasharray="2 1"/>'+
   '<rect x="-6.3" y="-4.3" width="11" height="8.6" rx="1.2" fill="'+(r.c==='R'?'#c53849':'#236bc4')+'"/>'+
   '<path d="M5 -'+jaw+'h4M5 '+jaw+'h4" stroke="'+trim+'" stroke-width="1.15" stroke-linecap="round"/>'+
   '<path d="M10 -2.6L13.7 0 10 2.6Z" fill="'+trim+'"/>'+
   (load?'<circle cx="'+gripReach(r)+'" r="1.65" fill="'+color[load[0]]+'" stroke="'+(r.cup?'white':'#101b2a')+'" stroke-width=".5"/>':'')+
   (feed?'<circle cx="-5.6" r="1.4" fill="'+color[feed[0]]+'" stroke="#101b2a" stroke-width=".5"/>':'')+
   '</g><text y="1.55" font-size="4.4" fill="white">'+r.c+(r.id<2?1:2)+'</text></g>';
 }
 return svg+'</g>';
}
