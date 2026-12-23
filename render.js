'use strict';
// Lightweight 3-D mesh renderer. Positive Y up, Z toward the audience.
// Meshes store baked diffuse lighting and soft radial floor contact shadows.
const palette={R:0xff3543,B:0x2382ff,Y:0xffcf21,N:0x303744},metal=0xabb6c6,rubber=0x171e29,white=0xf7faff;
const rgb=c=>[c>>16&255,c>>8&255,c&255];
// Three equal cascade increments. The taller of the second slide and the
// moving claw assembly determines the actual height above the drive tread.
function robotHeight(lift,r){
 if(isNov(r))return novHeight(lift,r.flip);
 if(isConcept(r))return conceptHeight(r,lift);
 return Math.max(ROBOT.height+lift*2/3,ROBOT.carriageTop+lift);
}
// Compose the camera with a rigid motion of the entire CAD assembly. All
// mechanism poses are already in world space, so rotate about the chassis
// origin and express the pitch and roll in its own forward and side axes.
function chassisView(view,r){
 if(!r.pitch&&!r.roll&&!r.rise&&!r.shiftX&&!r.shiftZ)return view;
 const f=Math.cos(r.a),h=Math.sin(r.a);
 const cp=Math.cos(r.pitch||0),sp=Math.sin(r.pitch||0);
 const cr=Math.cos(r.roll||0),sr=Math.sin(r.roll||0);
 const m=view.slice();
 // Perspective also transforms clip W as the chassis and lift tilt.
 for(let i=0;i<4;i++){
  const x=view[i],y=view[i+4],z=view[i+8];
  const forward=f*x+h*z,side=f*z-h*x;
  // Multiply the projection row by yaw, roll, pitch, then inverse yaw.
  const up=cr*y-sr*side,across=sr*y+cr*side,along=cp*forward+sp*up;
  m[i]=f*along-h*across;
  m[i+4]=cp*up-sp*forward;
  m[i+8]=h*along+f*across;
  m[i+12]+=(x-m[i])*r.x+(z-m[i+8])*r.z
    +forward*(r.shiftX||0)+side*(r.shiftZ||0)+y*(r.rise||0);
 }
 return m;
}
function model(construct){
 const faces=[],verts=[];
 const paint=(points,col,k=1,alpha=1)=>{
  const [r,g,b]=rgb(col).map(n=>clamp(Math.round(n*k),0,255));
  for(let j=2;j<points.length;j++)for(let i of [0,j-1,j])verts.push(...points[i],r/255,g/255,b/255,alpha);
  faces.push([points,'rgba('+[r,g,b,alpha].join(',')+')']);
 };
 function box(x,y,z,w,h,d,c,k=1){
  let a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2,u=y+h/2,v=y-h/2;
  let top=[[a,u,l],[b,u,l],[b,u,r],[a,u,r]],bottom=top.map(([x,y,z])=>[x,v,z]);
  for(let j=0;j<4;j++){let n=(j+1)%4;paint([top[j],top[n],bottom[n],bottom[j]],c,[.62,.72,.82,.94][j]*k)}
  paint(top,c,k*1.08);
 }
 function band(x,y,z,r,t,h,c,n=12,cap=true,bias=0){
  let top=[],bottom=[];
  for(let i=0;i<n;i++){let a=2*pi*(i+.5)/n+bias;
   top.push([x+Math.cos(a)*t,y+h,z+Math.sin(a)*t]);bottom.push([x+Math.cos(a)*r,y,z+Math.sin(a)*r])}
  for(let i=0;i<n;i++){let j=(i+1)%n;
   paint([bottom[i],top[i],top[j],bottom[j]],c,.81+.22*Math.sin(2*pi*(i+1)/n+bias-.7))}
  if(cap)paint(top,c,1.08);
 }
 function ring(x,y,z,r,t,c,n=24,alpha=1){
  const pt=(i,d)=>[x+Math.cos(i*2*pi/n)*d,y,z+Math.sin(i*2*pi/n)*d];
  for(let i=0;i<n;i++)paint([pt(i,r),pt(i+1,r),pt(i+1,t),pt(i,t)],c,1,alpha);
 }
 function shadow(x,z,r){
  for(let i=0;i<8;i++)ring(x+.35,.08+i*.006,z,r*(1.44-i*.085),0,0x050810,24,.055);
 }
 construct({box,band,paint,ring,shadow});
 return {verts:new Float32Array(verts),faces};
}
function stadium(){
 const field=model(({box,paint,band,shadow})=>{
  box(0,-1.5,0,143,2.7,143,0x192538);
  for(let i=-3;i<3;i++)for(let j=-3;j<3;j++){
   let p=wall/3,x=(i+.5)*p,z=(j+.5)*p;
   box(x,-.18,z,p-.1,.36,p-.1,(i+j)%2===0?0x838c99:0x87909b);
   for(let k=-4;k<=4;k++){
    box(x+k*2.5,.005,z+p/2,1.23,.01,.65,0x848e9a);
    box(x+p/2,.005,z+k*2.5,.65,.01,1.23,0x848e9a)
   }
  }
  function stripe(x,z,u,v,w,c){
   let l=Math.hypot(u-x,v-z),a=(v-z)/l*w/2,b=(x-u)/l*w/2;
   paint([[x-a,.04,z-b],[x+a,.04,z+b],[u+a,.04,v+b],[u-a,.04,v-b]],c);
  }
  for(let k of [-1,1]){
   stripe(-70,-70*k,70,70*k,2.45,white);
   for(let j of [-1,1]){
    stripe(CAD.p*k,0,0,CAD.p*j,1.97,white);
    let c=palette[k<0?'R':'B'];
    stripe(58*k,47*j,70*k,47*j,1.8,c);
    stripe(58*k,46.1*j,58*k,70*j,1.8,c);
   }
  }
 });
 const rail=model(({box,paint})=>{
  // Modular polycarbonate perimeter, steel rails and bolt heads
  box(0,.7,71.2,144,1.4,2,0x161e29);
  box(0,10.8,71.2,144,1.36,2,0x1c222c);
  box(0,11.51,71.15,144,.09,.75,0x636f80);
  for(let i=-3;i<=3;i++){
   let x=i*23.6;
   box(x,5.7,71.2,1.45,10,1.84,0x232c39);
   for(let k of [-1,1])box(x,10.82,71.2+k*1.02,.38,.38,.09,metal);
   if(i<3){
    paint([[x,1.3,71],[x+23.6,1.3,71],[x+23.6,10.2,71],[x,10.2,71]],0x566982,1,.22);
    for(let j=0;j<4;j++)box(x+2.95+j*5.9,2.85,71,5.9,3.05,.2,(i*4+j)%2?0x323948:0xd0d6df)
   }
  }
 });
 const goals={};
 for(let c of ['N','R','B','M']){
  let h=c==='M'?8.77:c==='N'?5.77:3.25,col=palette[c]||palette.N;
  goals[c]=model(({band,box,shadow,ring})=>{
   shadow(0,0,4.4);
   if(h>4){
    band(0,0,0,4,3.83,h-3.25,0x1c2330,8);
    band(0,.16,0,4.09,4.09,.38,0x323e49,8);
    for(let j of [-1,1])for(let i of [-1,1])box(2.66*i,(h-3.25)/2,2.66*j,.53,h-3.25,.53,0x49505c);
   }
   band(0,h-3.25,0,4.03,4.02,.42,col,8);
   band(0,h-2.83,0,3.67,2.61,2.83,col,8);
   band(0,h,0,1.33,1.33,.045,0x12141c,18);
   ring(0,h+.056,0,1.57,1.32,metal,16);
   for(let k of [-1,1]){
    box(0,h-1.45,3.01*k,1.62,1.38,.42,white);
    box(0,h-1.45,3.26*k,1.04,1,.1,rubber);
    box(0,h-1.36,3.33*k,.48,.4,.1,white);
    box(k*3.01,h-1.45,0,.42,1.38,1.62,white);
    box(k*3.26,h-1.45,0,.1,1,1.04,rubber);
    box(k*3.33,h-1.36,0,.1,.4,.48,white)
   }
  });
 }
 const pin={},cup={},markers={},loader={},toggle={};
 for(let c of ['R','B','Y']){
  let col=palette[c];
  pin[c]=model(({band})=>{
   band(0,0,0,1.56,1.56,.27,col,10);band(0,.27,0,1.28,.79,2.48,col,8);
   band(0,2.75,0,.79,.79,.5,col,8);
  });
  toggle[c]=model(({box})=>{
   box(0,13.18,0,25.99,1.98,2.12,col);
   for(let k of [-1,1]){box(13.6*k,12.4,0,1.5,4.7,2.9,rubber);box(13.6*k,13.21,0,1.67,.69,3.1,metal)}
  });
  if(c==='Y')continue;
  loader[c]=model(({box,shadow})=>{
   shadow(0,0,2.3);
   for(let k of [-1,1]){
    box(k*1.82,7.5,0,.31,14.5,3.99,rubber);
    box(k*1.68,7.5,1.91,.46,14.5,.43,metal)
   }
   for(let y of [1,3.8,14])for(let k of [-1,1]){
    box(0,y,k*1.95,4.1,1.24,.38,col);box(1.9*k,y,0,.4,1.24,4,col)
   }
  });
  markers[c]=model(({ring,shadow})=>{
   shadow(0,0,8.4);ring(0,.13,0,9,8.48,col,44)
  });
 }
 for(let c of ['o','c'])cup[c]=model(({band,ring,box})=>{
  let col=c==='o'?0x515b6a:0xd5edf6;
  if(c==='o')band(0,0,0,.9,1.51,3.05,col,10,false);
  else {
   for(let k=0;k<6;k++){
    let a=k*pi/3;
    for(let j=0;j<2;j++)box(Math.cos(a)*(1+j*.34),.81+1.47*j,Math.sin(a)*(1+j*.34),.16,1.65,.16,0xd4edf6);
   }
   band(0,.05,0,.92,.91,.22,col,10)
  }
  band(0,3.02,0,1.56,1.56,.22,col,12,false);ring(0,3.24,0,1.56,1.35,col,12);
 });
 const shade=model(({shadow})=>shadow(0,0,2));
 const focus=model(({ring})=>ring(0,.14,0,10,9.36,0xffa11c,40));
 const target=model(({ring})=>ring(0,.17,0,5.5,5,0x45ffdf,24));
 const goalAim=model(({ring})=>ring(0,.12,0,3.85,3.62,0xffc566,48));
 const seated=model(({ring})=>ring(0,.12,0,3.85,3.48,0x55f3ae,48));
 const arrow=model(({paint})=>paint([[13,.16,0],[9,.16,2.2],[9,.16,-2.2]],0xffa11c));
 return {field,rail,goals,markers,loader,pin,cup,toggle,shade,focus,target,goalAim,seated,arrow};
}
async function unpackCAD(packed){
 // Published builds fetch the compressed meshes in parallel. The offline
 // copy retains its embedded data so it can still launch directly from disk.
 let bytes;
 if(packed.parts){
  const blocks=await Promise.all(packed.parts.map(async part=>{
   const res=await fetch(part);
   if(!res.ok)throw Error('Could not load field geometry');
   return res.arrayBuffer();
  }));
  bytes=new Blob(blocks);
 }else{
  const binary=atob(packed.data);bytes=new Uint8Array(binary.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
 }
 const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 let result={};
 for(let [name,start,size,count,bounds] of packed.meta){
  const part={verts:new Uint8Array(raw,start,size),indices:new Uint16Array(raw,start+size,count/2),bounds};
  (result[name]??=[]).push(part)
 }
 return result;
}
function renderer(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
 let ctx,program,cam,origin,frame,unit,stash=[],actual=null;
 if(gl){
  program=gl.createProgram();
  function compile(type,code){
   let shader=gl.createShader(type);gl.shaderSource(shader,code);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader)
  }
  compile(gl.VERTEX_SHADER,`attribute vec3 position;attribute vec4 color;
   uniform mat4 cam;uniform vec3 origin;uniform vec4 frame;uniform float unit;varying mediump vec4 paint;
   void main(){
    vec3 v=position*unit;
    vec3 p=vec3(frame.z*v.x-frame.w*v.y,frame.w*v.x+frame.z*v.y,v.z);
    vec3 world=origin+vec3(frame.x*p.x-frame.y*p.z,p.y,frame.y*p.x+frame.x*p.z);
    gl_Position=cam*vec4(world,1.);paint=color;
   }`);
  compile(gl.FRAGMENT_SHADER,`precision mediump float;varying vec4 paint;void main(){gl_FragColor=paint;}`);
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);unit=gl.getUniformLocation(program,'unit');
  cam=gl.getUniformLocation(program,'cam');origin=gl.getUniformLocation(program,'origin');frame=gl.getUniformLocation(program,'frame');
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 }else ctx=canvas.getContext('2d');
 const m=stadium(),sw=gl?null:softwareView(ctx,canvas);let matrix;
 const ground=model(({box})=>box(0,-1,0,141,1.1,141,0x50555a));
 const goalShadow=model(({shadow})=>shadow(0,0,3.8));
 const robotShadow=model(({shadow})=>shadow(0,0,8.4));
 const locPos=gl&&gl.getAttribLocation(program,'position'),locColor=gl&&gl.getAttribLocation(program,'color');
 function setView(view){
  if(matrix===view)return;
  matrix=view;
  if(gl)gl.uniformMatrix4fv(cam,false,matrix);
 }
 function batch(key,...args){for(let obj of actual[key])draw(obj,...args)}
 function inView(x,y,z,rx,ry,rz){
  const m=matrix;
  // Test each box against the six clip planes W +/- X,Y,Z. No division
  // here: a visible batch may extend across the camera's near plane.
  for(let i=0;i<3;i++)for(let sign=-1;sign<=1;sign+=2){
   const a=m[3]+sign*m[i],b=m[7]+sign*m[i+4],c=m[11]+sign*m[i+8];
   if(a*x+b*y+c*z+m[15]+sign*m[i+12]+Math.abs(a)*rx+Math.abs(b)*ry+Math.abs(c)*rz<0)return false;
  }
  return true;
 }
 function draw(obj,x=0,y=0,z=0,a=0,b=0){
  if(obj.bounds&&!inView(...obj.bounds))return;
  let f=Math.cos(a),h=Math.sin(a),c=Math.cos(b),d=Math.sin(b);
  if(gl){
   if(!obj.buffer){
    obj.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);gl.bufferData(gl.ARRAY_BUFFER,obj.verts,gl.STATIC_DRAW)
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
   gl.enableVertexAttribArray(locPos);gl.enableVertexAttribArray(locColor);
   gl.uniform3f(origin,x,y,z);gl.uniform4f(frame,f,h,c,d);
   if(obj.indices){
    if(!obj.elements){
     obj.elements=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,obj.elements);
     gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,obj.indices,gl.STATIC_DRAW)
    }else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,obj.elements);
    gl.uniform1f(unit,1/256);
    gl.vertexAttribPointer(locPos,3,gl.SHORT,false,10,0);gl.vertexAttribPointer(locColor,4,gl.UNSIGNED_BYTE,true,10,6);
    gl.drawElements(gl.TRIANGLES,obj.indices.length,gl.UNSIGNED_SHORT,0)
   }else{
    gl.uniform1f(unit,1);
    gl.vertexAttribPointer(locPos,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(locColor,4,gl.FLOAT,false,28,12);
    gl.drawArrays(gl.TRIANGLES,0,obj.verts.length/7)
   }
  }else if(actual)sw.mesh(obj,matrix,x,y,z,f,h,c,d);
  else{
   for(let [vertices,col] of obj.faces){
    let depth=0,pts=[],clip=false;
    for(let [u,v,w] of vertices){
     let i=c*u-d*v,p=project(x+f*i-h*w,y+d*u+c*v,z+h*i+f*w);
     if(p[3]<=0||p[2]<-1)clip=true;
     depth+=p[2];pts.push(p);
    }
    if(clip){
     pts=clipNearFace(pts);
     if(pts.length<3)continue;
     depth=pts.reduce((sum,p)=>sum+p[2],0);
    }
    const layer=obj===m.field?vertices[0][1]<0?8:vertices[0][1]===0?7:vertices[0][1]<.03?6:5:obj===m.shade||obj===m.focus||obj===m.target||obj===m.arrow?3:0;
    stash.push([layer+depth/pts.length,pts,col]);
   }
  }
 }
 function project(x,y,z){
  const a=matrix,w=x*a[3]+y*a[7]+z*a[11]+a[15]||1e-8,inv=1/w;
  return [(1+(x*a[0]+y*a[4]+z*a[8]+a[12])*inv)*canvas.width/2,
          (1-(x*a[1]+y*a[5]+z*a[9]+a[13])*inv)*canvas.height/2,
          (x*a[2]+y*a[6]+z*a[10]+a[14])*inv,w];
 }
 let transparent=[];
 function piece(p,x,y,z,a=0,lean=0){
  let set=isPin(p)?m.pin:m.cup,top=isPin(p)?p[0]:p,bot=isPin(p)?p[1]:flip(p);
  if(actual){
   for(let [half,tilt] of [[top,-lean],[bot,pi-lean]]){
    let key=(isPin(p)?'pin':'cup')+half;
    if(half==='c')transparent.push([matrix,key,x,y,z,a||0,tilt]);
    else batch(key,x,y,z,a||0,tilt)
   }
   return;
  }
  draw(set[top],x,y,z,a,-lean);
  draw(set[bot],x,y,z,a,pi-lean)
 }
 // The exported assembly is split into rigid moving groups, sharing one set of
 // GPU buffers for every instance. Angles are local to the moving chassis.
 const fleetMeshes=new Map();
 function drawConcept(r,detailed){
  const base=matrix,f=Math.cos(r.a),g=Math.sin(r.a);
  const args=(x=0,y=0,z=0,a=0,b=0)=>[r.x+f*x-g*z,y,r.z+g*x+f*z,r.a+a,b];
  const mount=(key,...pose)=>{
   const tag=r.model+'/'+key+'/'+detailed;
   if(!fleetMeshes.has(tag))fleetMeshes.set(tag,conceptMesh(conceptSolids(r.model,key,detailed)));
   draw(fleetMeshes.get(tag),...args(...pose));
  };
  const jaw=(key,...pose)=>batch((detailed?'nov.':'novFar.')+key,...args(...pose));
  let liftView=base;
  conceptPose(r,mount,()=>{
   const flex=hasFourBar(r)&&dr4bFrame(r);
   if(flex)setView(liftView=chassisView(base,flex));
  },(x,y,pitch)=>{
   if(!pitch)return;
   const [cx,,cz]=args(x,y),dy=y*(1-Math.cos(pitch));
   setView(chassisView(liftView,{x:cx,z:cz,a:r.a,pitch,shiftX:y*Math.sin(pitch),rise:dy}));
  },jaw);
  setView(liftView);
  const [x,y,z]=args(gripReach(r),3.24+(hasFourBar(r)?novTravel(r):r.lift));
  // Piece color is swapped as the flip command arrives. Keep the
  // cylinder aligned with its moving wrist until it reaches the stop.
  const lean=robotSpec(r).rotator&&!(r.pin&&r.cup)?(r.wristTarget||0)-(r.wristRotation||0):0;
  if(r.cup)piece(r.cup,x,y,z,r.a,lean);
  const conveyor=r.feed?.phase==='through'?r.feed:null;
  // Lift a waiting pin just enough to slip the incoming cup underneath.
  const split=conveyor&&!isPin(conveyor.item)?feedEase(clamp((conveyor.t-.5)/.29,0,1)):0;
  if(r.pin)piece(r.pin,x,y+nestingPitch*(r.cup?1:split),z,r.a,lean);
  setView(base);
  if(conveyor){
   const pose=throughPose(r),yaw=r.a+pose.yaw;
   const [bx,by,bz]=args(pose.x,pose.y,pose.z);
   conveyor.stack.forEach((item,i)=>{
    const offset=i*nestingPitch,along=offset*Math.sin(pose.lean);
    piece(item,bx+along*Math.cos(yaw),by+offset*Math.cos(pose.lean),bz+along*Math.sin(yaw),yaw,pose.lean);
   });
  }
 }
 function drawRobot(r,detailed){
  if(isConcept(r))return drawConcept(r,detailed);
  if(!isNov(r))return draw938(r,detailed);
  const prefix=detailed?'nov.':'novFar.',f=Math.cos(r.a),h=Math.sin(r.a);
  const mount=(key,x=0,y=0,z=0,yaw=0,roll=0)=>{
   const pose=[prefix+key,r.x+f*x-h*z,y,r.z+h*x+f*z,r.a+yaw,roll];
   if(key==='shroud')transparent.push([matrix,...pose]);
   else batch(...pose);
  };
  const base=matrix,flex=dr4bFrame(r),lift=novTravel(r);
  drawNov(r,detailed,mount,()=>{if(flex)setView(chassisView(base,flex))});
  const reach=gripReach(r),gx=r.x+f*reach,gz=r.z+h*reach;
  if(r.cup)piece(r.cup,gx,lift+3.24,gz);
  if(r.pin)piece(r.pin,gx,lift+3.24+(r.cup?3.25:0),gz);
  if(r.feed){
   // A staged pin follows the flipper. At the rear intake and in free
   // fall its positions are already in chassis coordinates.
   if(r.feed.phase==='intake'||r.feed.phase==='drop')setView(base);
   const {x,y,z,lean,yaw}=feedPose(r);
   piece(r.feed.item,r.x+f*x-h*z,y,r.z+h*x+f*z,r.a+yaw,lean);
  }
  setView(base);
 }
 function flushTransparent(){
  for(const [pose,...args] of transparent){setView(pose);batch(...args)}
  transparent=[];
 }
 function draw938(r,detailed){
  const prefix=detailed?'938.':'far.',f=Math.cos(r.a),h=Math.sin(r.a);
  const mount=(key,x=0,y=0,z=0,yaw=0,roll=0)=>
   batch(prefix+key,r.x+f*x-h*z,y,r.z+h*x+f*z,r.a+yaw,roll);
  mount('frame');
  ROBOT.wheels.forEach(([x,side],id)=>mount('wheel'+id,x,wheelRadius,0,0,-(side>0?r.wheelR:r.wheelL)));
  // The 8T sprockets on the lower shaft drive the two 16T sprockets above.
  mount('shaft',-ROBOT.rear,ROBOT.toggleY,0,0,r.toggleAngle);
  mount('driveShaft',-5.25,5.39,0,0,2*r.toggleAngle);
  // At full travel each slide still has at least 1.54 in of rail overlap.
  mount('stage1',0,r.lift/3);
  mount('stage2',0,r.lift*2/3);
  mount('carriage',0,r.lift);
  const opening=r.claw*.56,p=ROBOT.hinge,z=ROBOT.hingeOffset;
  mount('left',p,r.lift,-z,-opening);
  mount('right',p,r.lift,z,opening);
  // The opposite flex wheel stack mirrors both the hinge motion and the roller
  // rotation. Each inner tread moves toward the robot during intake.
  const x=ROBOT.rollerX-p,d=ROBOT.rollerZ-z,c=Math.cos(opening),s=Math.sin(opening);
  const axisX=p+c*x-s*d,axisZ=z+s*x+c*d,spin=opening-r.rollerAngle;
  mount('rollers',axisX,r.lift,axisZ,spin);
  mount('rollersLeft',axisX,r.lift,-axisZ,-spin);
  const reach=gripReach(r),gripX=r.x+reach*f,gripZ=r.z+reach*h;
  if(r.cup)piece(r.cup,gripX,3.24+r.lift,gripZ);
  if(r.pin)piece(r.pin,gripX,3.24+r.lift+(r.cup?3.25:0),gripZ)
 }
 function camera({az,el,zoom,cx,cy,eye,fov=1.30}){
  let w=canvas.width,h=canvas.height;
  let f=Math.cos(az),g=Math.sin(az),u=Math.cos(el),v=Math.sin(el),j=2*zoom/w,k=2*zoom/h;
  if(eye){
   // Fixed driver eye, in field inches. Positive elevation looks down.
   // The right and up basis is shared with the overhead controls.
   const right=[f,0,-g],up=[-g*v,u,-f*v],forward=[-g*u,-v,-f*u];
   const sy=1/Math.tan(fov/2),sx=sy*h/w,ox=cx*2/w-1,oy=1-cy*2/h;
   const near=3,far=360,depth=(far+near)/(far-near),m=[];
   for(let i=0;i<3;i++){
    const d=forward[i];
    m.push(sx*right[i]+ox*d,sy*up[i]+oy*d,depth*d,d);
   }
   for(let i=0;i<4;i++)m.push(-m[i]*eye.x-m[i+4]*eye.y-m[i+8]*eye.z);
   m[14]-=2*far*near/(far-near);
   return m;
  }
  return [f*j,-g*v*k,-g*u/300,0,0,u*k,-v/300,0,-g*j,-f*v*k,-f*u/300,0,cx*2/w-1,1-cy*2/h,0,1];
 }
 // Reuse the installed mesh buffers and render a still into each card.
 // The next animation frame restores the field behind the modal.
 function robotPreview(target,id){
  if(!actual)return false;
  const w=canvas.width,h=canvas.height;
  const cw=Math.min(w,h*target.width/target.height),ch=cw*target.height/target.width;
  const bot={model:id,x:0,z:0,a:0,lift:0,claw:.42,...(id==='tpsmo'?startingLoad(id,'R'):{}),wheelL:0,wheelR:0,rollerAngle:0,toggleAngle:0};
  const rear=hasThroughIntake(bot);
  setView(camera({az:rear?-.82:.74,el:rear?.41:.34,zoom:ch/25.5,cx:w*.5,cy:h*.5+ch*.314}));
  if(gl){gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}
  else sw.clear();
  drawRobot(bot,true,null);
  flushTransparent();
  if(!gl)sw.finish();
  const image=target.getContext('2d');
  image.clearRect(0,0,target.width,target.height);
  image.drawImage(canvas,(w-cw)/2,(h-ch)/2,cw,ch,0,0,target.width,target.height);
  return true;
 }
 function render(s,view,player){
  const {zoom}=view,w=canvas.width,h=canvas.height,fieldView=camera(view);
  setView(fieldView);
  if(gl){gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}
  else if(actual)sw.clear();
  else ctx.clearRect(0,0,w,h);
  if(actual){
   draw(ground);batch('solid');
   if(view.stations)batch('stations');
  }else draw(m.field);
  for(let g of s.goals){
   const span=g.sway?6+g.stack.length*nestingPitch*Math.sin(g.sway.theta):6;
   if(!inView(g.x,topHeight(g)/2,g.z,span,topHeight(g)/2+4,span))continue;
   if(!actual)draw(m.goals[g.q===4?'M':g.c],g.x,0,g.z);
   else draw(goalShadow,g.x,0,g.z);
   g.stack.forEach((p,i)=>{
    if(!g.sway||i<g.sway.from)return piece(p,g.x,g.h+i*nestingPitch,g.z);
    const {x,y,z,angle,tilt}=towerPose(g,i);
    piece(p,x,y,z,angle,tilt);
   });
  }
  for(let p of s.parts){
   const extent=p.fall?11:4;
   if(!inView(p.x,p.y/2+4,p.z,extent,p.y/2+p.stack.length*3.25+4,extent))continue;
   draw(m.shade,p.x,0,p.z);
   p.stack.forEach((v,i)=>{
    const {x,y,z,angle,tilt}=tipPose(p,i);
    if(i&&p.fall)draw(m.shade,x,0,z);
    piece(v,x,y,z,angle,tilt);
   })
  }
  for(const l of s.loads){
   if(actual)batch('chute'+l.chute,0,l.rise,0);
   else draw(m.loader[l.c],l.x,l.rise,l.z);
   const d=l.delivery;
   if(!d)continue;
   const x=d.x??l.x,z=d.z??l.z;
   if(d.cup)piece(d.cup,x,d.y+halfPiece,z);
   if(d.pin)piece(d.pin,x,d.y+halfPiece+(d.cup?nestingPitch:0),z);
   const bot=s.bots[player];
   if(bot&&bot.c===l.c)draw(d.robot===bot.id?m.seated:m.goalAim,x,0,z);
  }
  if(!view.hideRobots)for(let r of s.bots){
   if(s.mode!=='test')draw(m.markers[r.c],r.x,0,r.z,r.a);
   else draw(robotShadow,r.x,0,r.z);
   if(actual){
    setView(chassisView(fieldView,r));
    const near=view.eye&&Math.hypot(r.x-view.eye.x,r.z-view.eye.z)<68;
    drawRobot(r,s.mode==='test'||near||zoom>13);
    setView(fieldView);
   }
   if(r.id===player){
    if(s.mode!=='test')draw(m.focus,r.x,0,r.z);
    draw(m.arrow,r.x,0,r.z,r.a)
   }
  }
  if(s.bots[player]){
   let {goal,part}=targets(s,s.bots[player]);
   if(part&&!goal)draw(m.target,part.x,0,part.z);
  }
  for(let i=0;i<4;i++){
   let t=s.switches[i],a=(1-i)*-pi/2;
   if(actual){
    const [x,z]=dirs[i],angle=('YRB'.indexOf(t.c)+t.travel)*toggleOrientation(t)*2*pi/3;
    batch('switch'+i,x*71.55,13.2,z*71.55,Math.atan2(z,x),angle);continue
   }
   draw(m.rail,0,0,0,-a);
   draw(m.toggle[t.delay>0?'Y':t.c],t.x*CAD.toggle/wall,0,t.z*CAD.toggle/wall,a)
  }
  if(actual){
   // A clear cup on a moving claw needs the same pose as its solid half.
   flushTransparent();setView(fieldView);
   for(const l of s.loads)batch('tube'+l.chute,0,l.rise,0);
   batch('glass')
  }
  if(!gl&&actual)sw.finish();
  else if(!gl){
   stash.sort((a,b)=>b[0]-a[0]);ctx.lineWidth=.45;
   for(let [,pts,col] of stash){
    ctx.fillStyle=ctx.strokeStyle=col;ctx.beginPath();for(let p of pts)ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fill();ctx.stroke()
   }stash=[];
  }
 }
 return {render,project,gl,robotPreview,install(data){actual=data}};
}
