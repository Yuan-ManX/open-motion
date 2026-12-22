import { z } from "zod";

export const spatialDefaults = {
  shape:"knot", finish:"chrome", orbit:360, tilt:18, zoom:100, light:32,
} as const;

const optics={
  tilt:z.number().int().min(-90).max(90),
  zoom:z.number().int().min(40).max(160),
  light:z.number().int().min(-180).max(180),
};
const waypoint=z.strictObject({
  ...optics,at:z.number().int().min(10).max(100),
  ease:z.enum(["linear","smooth","out"]),
});
export type Waypoint=z.infer<typeof waypoint>;

export const SpatialSchema = z.strictObject({
  shape:z.enum(["knot","coil","halo","mesh"]),
  finish:z.enum(["chrome","gold","ceramic","obsidian"]),
  orbit:z.number().int().min(-720).max(720),
  yaw:z.number().int().min(-180).max(180).optional(),
  ...optics,
  path:z.array(waypoint).max(8).refine(keys=>keys.every((key,i)=>!i || key.at-keys[i-1].at>=10),
    "Keep camera keys at least 10% apart and in time order.").optional(),
  mesh:z.string().max(256000).optional(),
}).superRefine((value,ctx)=>{
  if(value.shape!=="mesh") {
    if(value.mesh!==undefined) ctx.addIssue({code:"custom",message:"Only imported shapes can contain a mesh."});
    return;
  }
  try {
    if(!value.mesh || value.mesh.length>256000) throw Error();
    spatialGeometry("mesh",value.mesh);
  } catch {
    ctx.addIssue({code:"custom",message:"Import a valid static mesh."});
  }
});
export type Spatial=z.infer<typeof SpatialSchema>;
export type Geometry={vertices:Float32Array;indices:Uint16Array};

// Vertices interleave position and normal. Both the viewport and GLB writer use this mesh.
export function spatialGeometry(shape:Spatial["shape"],mesh?:string):Geometry {
  if(shape==="mesh") {
    if(!mesh || mesh.length>256000) throw Error("Invalid mesh length");
    const raw=atob(mesh);
    const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    const view=new DataView(bytes.buffer);
    const count=view.getUint16(0,true),start=2+count*12;
    if(count<3 || bytes.length<start+6 || (bytes.length-start)%6) throw Error("Invalid mesh buffers");
    const vertices=new Float32Array(count*6);
    for(let i=0;i<vertices.length;i++) vertices[i]=view.getInt16(2+i*2,true)/32767;
    const indices=new Uint16Array((bytes.length-start)/2);
    for(let i=0;i<indices.length;i++) {
      indices[i]=view.getUint16(start+i*2,true);
      if(indices[i]>=count) throw Error("Invalid vertex index");
    }
    return {vertices,indices};
  }
  const vertices:number[]=[],indices:number[]=[];
  const {cos,sin,PI,hypot}=Math;
  const tau=2*PI;
  const rings=shape==="halo"?5:1,steps=rings===1?200:88,sides=rings===1?32:18;
  for(let ring=0;ring<rings;ring++) {
    const offset=vertices.length/6;
    function point(t:number) {
      if(shape==="halo") {
        const a=(ring-2)*.53;
        return [cos(t)*cos(a),sin(t),cos(t)*sin(a)];
      }
      const waves=shape==="coil"?11:3;
      const a=shape==="coil"?t:2*t;
      const r=1+(shape==="coil"?.27:.41)*cos(t*waves);
      return [cos(a)*r,sin(a)*r,(shape==="coil"?.29:.52)*sin(t*waves)];
    }
    for(let i=0;i<steps;i++){
      const t=i*tau/steps,[x,y,z]=point(t),b=point(t+.001),a=point(t-.001);
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      const len=hypot(dx,dy,dz),h=hypot(dx,dy);
      const ux=dy/h,uy=-dx/h,vx=-uy*dz/len,vy=ux*dz/len,vz=-h/len;
      const r=shape==="halo"?.048:shape==="coil"?.098:.265;
      for(let j=0;j<sides;j++) {
        const u=cos(j*tau/sides),v=sin(j*tau/sides);
        const nx=u*ux+v*vx,ny=u*uy+v*vy,nz=v*vz;
        vertices.push(x+nx*r,y+ny*r,z+nz*r,nx,ny,nz);
        const row=offset+i*sides,next=offset+((i+1)%steps)*sides,k=(j+1)%sides;
        indices.push(row+j,row+k,next+j,next+j,row+k,next+k);
      }
    }
  }
  let radius=0;
  for(let i=0;i<vertices.length;i+=6)radius=Math.max(radius,hypot(vertices[i],vertices[i+1],vertices[i+2]));
  for(let i=0;i<vertices.length;i+=6)for(let j=0;j<3;j++)vertices[i+j]/=radius;
  return {vertices:Float32Array.from(vertices),indices:Uint16Array.from(indices)};
}

export function readSpatial(value:unknown) {
  if(typeof value!=="string" || value.length>258000) return;
  try {
    return z.strictObject({model:SpatialSchema,frames:z.number().int().min(12).max(900).optional(),accent:z.string().regex(/^#[\da-f]{6}$/i)}).parse(JSON.parse(value));
  } catch { return; }
}

// Sample the shot in local time. Orbit spans the full duration for a seamless
// loop. Lens keys snap to visible frames, including the last frame of the shot.
export function sampleSpatial(model:Spatial,progress:number,frames?:number) {
  const yaw=(model.yaw??0)+model.orbit*progress;
  const time=frames?progress*frames:progress;
  let start=0;
  let prev:Pick<Spatial,"tilt"|"zoom"|"light">=model;
  for(const point of model.path??[]){
    const end=frames?Math.round((frames-1)*point.at/100):point.at/100;
    if(time<end){
      const t=Math.max(0,(time-start)/(end-start));
      const k=point.ease==="smooth"?t*t*(3-2*t):point.ease==="out"?1-(1-t)**3:t;
      return {yaw,tilt:prev.tilt+(point.tilt-prev.tilt)*k,
        light:prev.light+(point.light-prev.light)*k,zoom:prev.zoom+(point.zoom-prev.zoom)*k};
    }
    prev=point;start=end;
  }
  return {yaw,tilt:prev.tilt,light:prev.light,zoom:prev.zoom};
}

export type CameraMove="push"|"reveal"|"sweep";
export function cameraMove(model:Spatial,move:CameraMove):Spatial {
  const {tilt,zoom,light}=model;
  const key={at:100,tilt,zoom,light,ease:"smooth" as const};
  if(move==="reveal")return {...model,zoom:Math.max(40,Math.round(zoom*.64)),tilt:-35,light:-80,path:[{...key,ease:"out"}]};
  if(move==="push")return {...model,path:[{...key,zoom:Math.min(160,Math.round(zoom*1.28)),tilt:Math.round(tilt*.3)}]};
  return {...model,path:[{...key,at:50,light:light>0?-135:135,zoom:Math.max(40,Math.round(zoom*.84))},key]};
}

// Include exact camera keys in the crop check, even between the regular samples.
export function inspectSpatial(model:Spatial,frames:number) {
  const {vertices,indices}=spatialGeometry(model.shape,model.mesh);
  const rad=Math.PI/180;
  const times=new Set(Array.from({length:Math.min(17,frames)},(_,i)=>
    Math.round(i*(frames-1)/(Math.min(17,frames)-1))));
  for(const key of model.path??[])times.add(Math.round(key.at*(frames-1)/100));
  const samples=Array.from(times).sort((a,b)=>a-b).map(frame=>{
    const pose=sampleSpatial(model,frame/frames,frames);
    const ct=Math.cos(pose.tilt*rad),st=Math.sin(pose.tilt*rad);
    const angle=rad*pose.yaw,c=Math.cos(angle),s=Math.sin(angle);
    let edge=0;
    for(let i=0;i<vertices.length;i+=6){
      const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
      const depth=z*c-x*s;
      edge=Math.max(edge,Math.max(Math.abs(x*c+z*s),Math.abs(y*ct-depth*st))*4.6/(4.6-y*st-depth*ct));
    }
    return {frame,extent:edge*.886*pose.zoom/100};
  });
  const peak=samples.reduce((a,b)=>a.extent>b.extent?a:b);
  const scale=(zoom:number)=>Math.max(40,Math.min(160,Math.floor(.94*zoom/Math.max(.01,peak.extent))));
  const fit=scale(model.zoom);
  const fitted={...model,zoom:fit};
  if(model.path)fitted.path=model.path.map(point=>({...point,zoom:scale(point.zoom)}));
  return {samples,peak,faces:indices.length/3,fit,fitted};
}
