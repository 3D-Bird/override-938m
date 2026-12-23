'use strict';
// Clip a projected polygon at Z + W = 0. Interpolate the homogeneous
// coordinates first so even a large floor triangle can cross the eye.
function clipNearFace(points){
 const out=[];
 let a=points.at(-1),da=(1+a[2])*a[3];
 for(const b of points){
  const db=(1+b[2])*b[3];
  if((da<0)!==(db<0)){
   const t=da/(da-db),left=(1-t)*a[3],right=t*b[3],w=left+right;
   out.push([(a[0]*left+b[0]*right)/w,(a[1]*left+b[1]*right)/w,-1,w]);
  }
  if(db>=0)out.push(b);
  a=b;da=db;
 }
 return out;
}
// Depth-buffered fallback for the CAD viewer on machines without WebGL.
function softwareView(ctx,canvas){
 let frame,depth,w,h;
 function clear(){
  w=canvas.width;h=canvas.height;
  if(!frame||frame.width!==w||frame.height!==h){
   frame=ctx.createImageData(w,h);depth=new Float32Array(w*h)
  }
  frame.data.fill(0);depth.fill(1)
 }
 const coords=new Float32Array(65536*4),behind=new Uint8Array(65536),clipped=new Float32Array(16);
 function mesh(obj,m,x,y,z,f,g,c,d){
  let raw=obj.verts,indices=obj.indices,idx=!!indices;
  let v=idx?new Int16Array(raw.buffer,raw.byteOffset,raw.length/2):raw;
  let stride=idx?5:7,scale=idx?1/256:1,n=v.length/stride;
  if(n>65536)throw Error('Unexpected batch size');
  const perspective=m[3]!==0||m[7]!==0||m[11]!==0;
  for(let i=0,j=0;i<n;i++,j+=stride){
   let a=(c*v[j]-d*v[j+1])*scale,b=(d*v[j]+c*v[j+1])*scale+y,l=v[j+2]*scale;
   let px=x+f*a-g*l,pz=z+g*a+f*l;
   const W=perspective?(px*m[3]+b*m[7]+pz*m[11]+m[15]||1e-8):1;
   const inv=1/W,Z=px*m[2]+b*m[6]+pz*m[10]+m[14];
   coords[i*4]=(1+(px*m[0]+b*m[4]+pz*m[8]+m[12])*inv)*w*.5;
   coords[i*4+1]=(1-(px*m[1]+b*m[5]+pz*m[9]+m[13])*inv)*h*.5;
   coords[i*4+2]=Z*inv;coords[i*4+3]=W;
   behind[i]=Z+W<0;
  }
  for(let i=0;i<(idx?indices.length:n);i+=3){
   const a=idx?indices[i]:i,b=idx?indices[i+1]:i+1,c=idx?indices[i+2]:i+2;
   const j=idx?a*10+6:i*7+3,k=idx?1:255;
   if(behind[a]||behind[b]||behind[c]){
    if(behind[a]&&behind[b]&&behind[c])continue;
    const poly=clipNearFace([a,b,c].map(p=>coords.subarray(p*4,p*4+4)));
    for(let p=0;p<poly.length;p++)clipped.set(poly[p],p*4);
    for(let p=2;p<poly.length;p++)triangle(clipped,0,p*4-4,p*4,raw,j,k);
   }else triangle(coords,a*4,b*4,c*4,raw,j,k);
  }
 }
 function triangle(pts,a,b,c,raw,j,k){
   const pixels=frame.data;
   let x0=pts[a],y0=pts[a+1],x1=pts[b],y1=pts[b+1],x2=pts[c],y2=pts[c+1];
   let startX=Math.max(0,Math.ceil(Math.min(x0,x1,x2)-.5)),endX=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)-.5));
   if(endX<startX)return;
   let startY=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5)),endY=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)-.5));
   if(endY<startY)return;
   let det=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if(Math.abs(det)<1e-7)return;
   let R=raw[j]*k,G=raw[j+1]*k,B=raw[j+2]*k,A=raw[j+3]*k/255;
   for(let py=startY;py<=endY;py++)for(let px=startX;px<=endX;px++){
    let dx=px+.5-x0,dy=py+.5-y0;
    let u=(dx*(y2-y0)-dy*(x2-x0))/det;if(u<0||u>1)continue;
    let v=(dy*(x1-x0)-dx*(y1-y0))/det;if(v<0||u+v>1)continue;
    let p=py*w+px,dep=pts[a+2]*(1-u-v)+pts[b+2]*u+pts[c+2]*v;
    if(dep< -1||dep>depth[p])continue;
    depth[p]=dep;
    let off=p*4,base=pixels[off+3]/255*(1-A),opacity=base+A;
    pixels[off]=(R*A+pixels[off]*base)/opacity;
    pixels[off+1]=(G*A+pixels[off+1]*base)/opacity;
    pixels[off+2]=(B*A+pixels[off+2]*base)/opacity;
    pixels[off+3]=opacity*255
   }
 }
 return {clear,mesh,finish:()=>ctx.putImageData(frame,0,0)};
}
