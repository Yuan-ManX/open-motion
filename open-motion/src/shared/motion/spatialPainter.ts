import { sampleSpatial, type Geometry, type Spatial } from "./spatial.js";

// Keep this renderer independent of framework state. Capture and playback sample
// a normalized camera position, including when seeking backwards across cuts.
export function spatialPainter(canvas:HTMLCanvasElement,model:Spatial,accent:string,geometry:Geometry,frames?:number,sample=sampleSpatial) {
  const ctx=canvas.getContext("2d")!;
  const w=canvas.width,h=canvas.height;
  const {vertices,indices}=geometry;
  const projected=new Float32Array(vertices.length);
  const depth=new Float32Array(w*h);
  const frame=ctx.createImageData(w,h);
  const pixels=new Uint32Array(frame.data.buffer);
  const {max,min,cos,sin,sqrt,exp,PI}=Math;
  const rad=PI/180;
  const tint=[1,3,5].map(at=>parseInt(accent.slice(at,at+2),16)/255);
  const base=model.finish==="gold"?[1,.63,.26]:model.finish==="obsidian"?[.24,.26,.34]:[.95,.97,1];
  const porcelain=model.finish==="ceramic";
  // A normal lookup table simulates softboxes, a dark horizon and a colored rim.
  const lut=new Uint32Array(256*256);
  for(let i=0;i<65536;i++){
    const x=((i&255)-127.5)/127.5,y=((i>>8)-127.5)/127.5;
    const z=sqrt(max(0,1-x*x-y*y)),a=x,b=y;
    const u=2*z*a,v=2*z*b;
    const edge=(1-z)**3;
    const key=exp(-(((v-.62+u*.35)/.21)**2))*1.1+exp(-(((u+.76)/.09)**2))*.65;
    const shine=exp(-(((v+.34)/.043)**2))*.48+exp(-(((u-.52+v*.18)/.04)**2))*.68;
    const fill=.06+.16*max(0,v)+.19*max(0,-a)+.14*edge;
    const rim=exp(-(((v+.76-u*.28)/.22)**2))*1.08+edge*.85+max(0,a)**4*.78;
    const matte=.09+.82*max(0,-a*.42+b*.65+z*.52);
    const channel=(c:number)=>min(255,Math.round(255*(porcelain
      ? matte+tint[c]*rim*.29+shine*.17
      : base[c]*(fill+key)+shine*(model.finish==="obsidian"?.68:1)+tint[c]*rim*.88)));
    lut[i]=(255<<24)|(channel(2)<<16)|(channel(1)<<8)|channel(0);
  }
  let last=-1;
  return (progress:number)=>{
    if(progress===last)return;
    last=progress;
    const pose=sample(model,progress,frames);
    const theta=pose.yaw*rad,c=cos(theta),s=sin(theta);
    const ct=cos(pose.tilt*rad),st=sin(pose.tilt*rad);
    const cl=cos(pose.light*rad),sl=sin(pose.light*rad);
    const scale=min(w,h)*.443*pose.zoom/100;
    depth.fill(-Infinity);pixels.fill(0);
    for(let i=0;i<vertices.length;i+=3){
      const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
      const xx=x*c+z*s,zz=z*c-x*s,yy=y*ct-zz*st,d=y*st+zz*ct;
      const k=scale*4.6/(4.6-d);
      const normal=i%6!==0;
      projected[i]=normal?xx*cl-yy*sl:w*.5+k*xx;
      projected[i+1]=normal?yy*cl+xx*sl:h*.5-k*yy;
      projected[i+2]=d;
    }
    const p=projected;
    let remaining=w*h*32;
    for(let f=0;f<indices.length;f+=3){
      const a=indices[f]*6,b=indices[f+1]*6,d=indices[f+2]*6;
      const x=p[a],y=p[a+1],bx=p[b]-x,by=p[b+1]-y,dx=p[d]-x,dy=p[d+1]-y;
      const det=bx*dy-by*dx;
      if(Math.abs(det)<1e-6)continue;
      const left=max(0,Math.floor(min(x,p[b],p[d]))),right=min(w-1,Math.ceil(max(x,p[b],p[d])));
      const top=max(0,Math.floor(min(y,p[b+1],p[d+1]))),bottom=min(h-1,Math.ceil(max(y,p[b+1],p[d+1])));
      remaining-=max(0,right-left+1)*max(0,bottom-top+1);
      if(remaining<0)break;
      const db=dy/det,dd=-by/det;
      for(let row=top;row<=bottom;row++){
        const v=row+.5-y;
        let j=((left+.5-x)*dy-v*dx)/det,k=(v*bx-(left+.5-x)*by)/det;
        let index=row*w+left;
        for(let col=left;col<=right;col++,index++,j+=db,k+=dd){
          const i=1-j-k;
          if(i<-.00001||j<-.00001||k<-.00001)continue;
          const z=i*p[a+2]+j*p[b+2]+k*p[d+2];
          if(z<=depth[index])continue;
          depth[index]=z;
          const nx=i*p[a+3]+j*p[b+3]+k*p[d+3];
          const ny=i*p[a+4]+j*p[b+4]+k*p[d+4];
          const nz=i*p[a+5]+j*p[b+5]+k*p[d+5];
          const norm=(nz<0?-127.49:127.49)/sqrt(nx*nx+ny*ny+nz*nz+.0000001);
          pixels[index]=lut[((128+ny*norm)|0)*256+((128+nx*norm)|0)];
        }
      }
    }
    ctx.putImageData(frame,0,0);
  };
}
