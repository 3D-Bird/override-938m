'use strict';
// Draw on the transparent layer above the field. Project after the 3-D pass
// so zoom, orbit and the seated camera use exactly the field's current view.
function drawSkillsPath(canvas,route,time,painter,dpr){
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 ctx.clearRect(0,0,canvas.width,canvas.height);
 if(!route.length)return;
 const scale=dpr*clamp(Math.min(canvas.width,canvas.height)/dpr/610,.8,1.12);
 const width=canvas.width/scale,height=canvas.height/scale;
 const mint='#52f5d0',white='#edf5ff',orange='#ffa15d',ink='#081728';
 function project({x,z}){
  const [u,v,depth,w]=painter.project(x,0,z);
  return w>0&&Math.abs(depth)<=1?{x:u/scale,y:v/scale}:null;
 }
 const points=route.map(project),start=points[0],finish=points.at(-1);
 let i=0;
 while(i+1<route.length&&route[i+1].t<=time)i++;
 const a=route[i],b=route[i+1];
 const t=b?clamp((time-a.t)/(b.t-a.t),0,1):0;
 // Interpolate before projecting. A seated perspective is not linear.
 const here=b?project({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}):finish;
 ctx.save();
 ctx.setTransform(scale,0,0,scale,0,0);
 ctx.lineCap=ctx.lineJoin='round';
 function stroke(color,size){
  ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
 }
 function trace(played){
  ctx.beginPath();
  let drawing=false;
  function visit(p){
   if(!p){drawing=false;return}
   if(drawing)ctx.lineTo(p.x,p.y);
   else ctx.moveTo(p.x,p.y);
   drawing=true;
  }
  // Anchor the dashes at the finish so they stay put while scrubbing.
  if(played)for(let j=0;j<=i;j++)visit(points[j]);
  else for(let j=points.length-1;j>i;j--)visit(points[j]);
  visit(here);
  ctx.setLineDash(played?[]:[7,9]);
  stroke('rgba(6,19,33,.78)',played?6.4:5.4);
  stroke(played?mint:white,played?3.4:2.4);
 }
 if(b)trace(false);
 trace(true);

 // Keep both flags readable on a round trip or a stationary run. Their
 // short leaders point to the actual start and finish positions.
 const side=start&&finish&&start.x>finish.x?1:-1;
 function flag(p,dir){
  if(!p||p.x<0||p.x>width||p.y<0||p.y>height)return null;
  // When zoomed to an edge, leave room for the other flag on that side.
  const x=clamp(p.x+dir*15,dir>0?35:11,width-(dir<0?35:11));
  return {x,y:p.y<31?p.y+19:p.y-19};
 }
 const first=flag(start,side),last=flag(finish,-side);
 const occupied=[start,finish,first,last,here].filter(Boolean);
 // Space arrows by screen distance, skipping closely retraced sections.
 let next=42;
 for(let j=1;j<points.length;j++){
  const p=points[j-1],q=points[j];
  if(!p||!q)continue;
  const dx=q.x-p.x,dy=q.y-p.y,length=Math.hypot(dx,dy);
  if(length<next){next-=length;continue}
  const x=p.x+dx*next/length,y=p.y+dy*next/length;
  next=92-(length-next)%92;
  if(x<0||x>width||y<0||y>height||occupied.some(o=>(o.x-x)**2+(o.y-y)**2<26**2))continue;
  occupied.push({x,y});
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
  ctx.beginPath();ctx.moveTo(-3.5,-4.5);ctx.lineTo(2.5,0);ctx.lineTo(-3.5,4.5);
  stroke(ink,5.5);stroke(j<=i?mint:white,2.5);ctx.restore();
 }
 function circle(p,r){
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);
 }
 function mark(p,label,letter,color){
  if(!label)return;
  ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(label.x,label.y);
  stroke(ink,4);stroke(color,1.8);
  ctx.fillStyle=color;circle(p,3);ctx.fill();stroke(ink,1.5);
  circle(label,9.5);ctx.fill();stroke(ink,2);
  ctx.fillStyle=ink;ctx.font='bold 12px Ethnocentric,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(letter,label.x,label.y+.5);
 }
 mark(start,first,'S',mint);mark(finish,last,'F',orange);
 if(here){circle(here,5.5);stroke(ink,4.5);stroke('#fff',2.2)}
 ctx.restore();
}
