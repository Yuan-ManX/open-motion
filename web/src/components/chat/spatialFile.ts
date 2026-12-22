import { sampleSpatial, SpatialSchema, spatialGeometry, type Spatial } from "@openmotion/shared";

const glb=0x46546c67,json=0x4e4f534a,bin=0x004e4942;
const integer=(n:number)=>Number.isSafeInteger(n)&&n>=0;
class ImportError extends Error {}
const reject=(message="Use a GLB 2.0 file with uncompressed static triangles."):never=>{throw new ImportError(message);};

type NodeTransform={
  matrix?:number[];translation?:number[];rotation?:number[];scale?:number[];
  mesh?:number;children?:number[];skin?:number;extensions?:Record<string,unknown>;
};
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function vector(raw:number[]|undefined,fallback:number[]){
  if(raw===undefined)return fallback;
  if(!Array.isArray(raw)||raw.length!==fallback.length||!raw.every(Number.isFinite))reject();
  return raw;
}

// glTF matrices are column-major. Child transforms operate in their parent's space.
function worldMatrix(node:NodeTransform,parent:number[]){
  let local=vector(node.matrix,identity);
  if(!node.matrix){
    const [a,b,c]=vector(node.scale,[1,1,1]);
    const [x,y,z,w]=vector(node.rotation,[0,0,0,1]);
    if(Math.abs(Math.hypot(x,y,z,w)-1)>.001)reject();
    local=[
      a*(1-2*(y*y+z*z)),a*2*(x*y+z*w),a*2*(x*z-y*w),0,
      b*2*(x*y-w*z),b*(1-2*(x*x+z*z)),b*2*(y*z+x*w),0,
      c*2*(x*z+y*w),c*2*(y*z-x*w),c*(1-2*(x*x+y*y)),0,
      ...vector(node.translation,[0,0,0]),1,
    ];
  } else if(node.translation||node.rotation||node.scale||local[3]||local[7]||local[11]||local[15]!==1)reject();
  const result=new Array<number>(16);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    result[4*i+j]=parent[j]*local[4*i]+parent[4+j]*local[4*i+1]+parent[8+j]*local[4*i+2]+parent[12+j]*local[4*i+3];
  }
  if(!result.every(Number.isFinite))reject();
  return result;
}

// The cofactor matrix transforms normals under non-uniform and mirrored scales.
function normalMatrix(m:number[]){
  const n:number[]=[];
  for(let col=0;col<3;col++){
    const a=4*((col+1)%3),b=4*((col+2)%3);
    for(let row=0;row<3;row++){
      const r=(row+1)%3,s=(row+2)%3;
      n.push(m[a+r]*m[b+s]-m[a+s]*m[b+r]);
    }
  }
  const determinant=m[0]*n[0]+m[1]*n[1]+m[2]*n[2];
  if(!determinant||!Number.isFinite(determinant))reject("A mesh has a singular transform.");
  return {flip:determinant<0,n:determinant<0?n.map(v=>-v):n};
}

// Read geometry only. Do not load external URIs, extras, images or executable extensions.
export async function readGlb(file:File) {
  if(file.size>12*1024*1024) reject("Choose a GLB up to 12 MB.");
  try {
    const bytes=await file.arrayBuffer(),data=new DataView(bytes);
    const u32=(at:number)=>data.getUint32(at,true);
    if(u32(0)!==glb||u32(4)!==2||u32(8)!==bytes.byteLength||u32(16)!==json||u32(12)>2000000) reject();
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,u32(12))));
    const start=28+u32(12);
    if(u32(start-4)!==bin||start+u32(start-8)>bytes.byteLength||doc.buffers.length!==1||doc.buffers[0].uri||
      !Array.isArray(doc.meshes)||doc.skins?.length||doc.asset?.version!=="2.0") reject();
    let motion:Omit<Spatial,"shape"|"mesh">|undefined;
    if(doc.animations?.length){
      const metadata=doc.animations[0]?.extras?.openMotion;
      if(doc.animations.length!==1 || doc.asset.generator!=="OpenMotion" || !metadata)
        reject("Bake the model to a static GLB before importing skeletal or third-party animation.");
      const {shape,mesh,...rest}=SpatialSchema.parse({...metadata,shape:"knot"});
      motion=rest;
    }
    const accessor=(id:number,width:number)=>{
      if(!integer(id))reject();
      const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
      const size=a.componentType===5121?1:a.componentType===5123?2:4;
      const offset=a.byteOffset??0,base=v.byteOffset??0,stride=v.byteStride??size*width;
      if(a.sparse||v.buffer!==0||v.extensions||!integer(stride)||stride<size*width||
        !integer(offset)||!integer(base)||!integer(v.byteLength)||!integer(a.count)||a.count<3||
        base+v.byteLength>u32(start-8)||offset+stride*(a.count-1)+width*size>v.byteLength||
        (width===3 ? a.type!=="VEC3"||a.componentType!==5126 : a.type!=="SCALAR"||![5121,5123,5125].includes(a.componentType)))reject();
      return {count:a.count,get:(i:number,j=0)=>{
        const addr=start+base+offset+i*stride+j*size;
        return width===3?data.getFloat32(addr,true):size===4?u32(addr):size===2?data.getUint16(addr,true):data.getUint8(addr);
      }};
    };
    const v:number[]=[],indices:number[]=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    let valid=0,parts=0;
    function append(mesh:number,m:number[]){
      const primitives=doc.meshes[mesh]?.primitives;
      if(!integer(mesh)||!Array.isArray(primitives)||!primitives.length)reject();
      const {n,flip}=normalMatrix(m);
      for(const part of primitives){
        if(++parts>512 || (part.mode??4)!==4 || part.targets || part.extensions?.KHR_draco_mesh_compression)reject();
        const pos=accessor(part.attributes.POSITION,3);
        const normal=part.attributes.NORMAL==null?null:accessor(part.attributes.NORMAL,3);
        const faces=part.indices==null?{count:pos.count,get:(i:number)=>i}:accessor(part.indices,1);
        const offset=v.length/6;
        if(2+(offset+pos.count)*12+(indices.length+faces.count)*2>192000)
          reject("Simplify the scene first. Try 6,000 vertices and 12,000 triangles in total.");
        if(faces.count%3 || (normal && normal.count!==pos.count))reject();
        for(let i=0;i<pos.count;i++){
          const x=pos.get(i,0),y=pos.get(i,1),z=pos.get(i,2);
          for(let j=0;j<3;j++){
            const value=m[j]*x+m[4+j]*y+m[8+j]*z+m[12+j];
            if(!Number.isFinite(value))reject();
            v.push(value);
            lo[j]=Math.min(lo[j],value);hi[j]=Math.max(hi[j],value);
          }
          for(let j=0;j<3;j++){
            const value=normal?n[j]*normal.get(i,0)+n[j+3]*normal.get(i,1)+n[j+6]*normal.get(i,2):0;
            if(!Number.isFinite(value))reject();
            v.push(value);
          }
        }
        for(let i=0;i<faces.count;i+=3){
          const ids=[faces.get(i),faces.get(i+(flip?2:1)),faces.get(i+(flip?1:2))];
          if(ids.some(id=>id>=pos.count))reject();
          const [a,b,c]=ids.map(id=>(id+offset)*6);
          const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2];
          const dx=v[c]-v[a],dy=v[c+1]-v[a+1],dz=v[c+2]-v[a+2];
          const cross=[y*dz-z*dy,z*dx-x*dz,x*dy-y*dx];
          if(!Math.hypot(...cross))continue;
          valid++;
          indices.push(offset+ids[0],offset+ids[1],offset+ids[2]);
          if(!normal)for(const id of [a,b,c])for(let j=0;j<3;j++)v[id+3+j]+=cross[j];
        }
      }
    }
    const nodes:NodeTransform[]=doc.nodes??[];
    const visited=new Set<number>();
    function visit(id:number,parent:number[],depth:number){
      if(!integer(id)||visited.has(id)||visited.size>=512||depth>64||!nodes[id])reject();
      visited.add(id);
      const node=nodes[id];
      if(node.skin!==undefined || node.extensions?.EXT_mesh_gpu_instancing)reject();
      const matrix=worldMatrix(node,parent);
      if(node.mesh!==undefined)append(node.mesh,matrix);
      if(node.children!==undefined && !Array.isArray(node.children))reject();
      for(const child of node.children??[])visit(child,matrix,depth+1);
    }
    if(doc.scenes?.length){
      const roots=doc.scenes[doc.scene??0]?.nodes;
      if(!Array.isArray(roots))reject();
      for(const root of roots)visit(root,identity,0);
    }else if(nodes.length){
      const children=new Set(nodes.flatMap(node=>node.children??[]));
      nodes.forEach((_,i)=>{if(!children.has(i))visit(i,identity,0);});
      if(visited.size!==nodes.length)reject();
    }else{
      for(let i=0;i<doc.meshes.length;i++)append(i,identity);
    }
    const count=v.length/6;
    const packed=new Uint8Array(2+count*12+indices.length*2),view=new DataView(packed.buffer);
    view.setUint16(0,count,true);
    indices.forEach((id,i)=>view.setUint16(2+12*count+2*i,id,true));
    if(!valid)reject("The mesh has no visible triangles.");
    let radius=0;
    for(let i=0;i<v.length;i+=6){
      for(let j=0;j<3;j++)v[i+j]-=motion?0:(lo[j]+hi[j])/2;
      radius=Math.max(radius,Math.hypot(v[i],v[i+1],v[i+2]));
    }
    if(!radius || !Number.isFinite(radius))reject();
    for(let i=0;i<v.length;i+=6){
      const norm=Math.hypot(v[i+3],v[i+4],v[i+5])||1;
      for(let j=0;j<6;j++)view.setInt16(2+2*(i+j),Math.round(v[i+j]*32767/(j<3?radius:norm)),true);
    }
    let raw="";
    for(let i=0;i<packed.length;i+=8192)raw+=String.fromCharCode(...packed.subarray(i,i+8192));
    return {mesh:btoa(raw),motion,parts};
  } catch(error){if(error instanceof ImportError)throw error;throw new ImportError("Could not read this GLB. Check the mesh and file format.");}
}

type OutputAccessor={
  bufferView:number;componentType:number;count:number;type:string;byteOffset?:number;
  min?:number[];max?:number[];
};
type OutputView={buffer:number;byteLength:number;byteOffset?:number;byteStride?:number;target?:number};

export function saveGlb(model:Spatial,shot?:{frames:number;fps:number}) {
  const {vertices,indices}=spatialGeometry(model.shape,model.mesh);
  const count=vertices.length/6,offset=vertices.byteLength,length=offset+indices.byteLength;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<count;i++)for(let j=0;j<3;j++){
    const x=vertices[6*i+j];min[j]=Math.min(x,min[j]);max[j]=Math.max(x,max[j]);
  }
  const color={chrome:[.75,.78,.82],gold:[.95,.53,.15],ceramic:[.88,.86,.8],obsidian:[.04,.04,.06]}[model.finish];
  const doc={
    asset:{version:"2.0",generator:"OpenMotion"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:model.finish==="ceramic"?0:1,roughnessFactor:.24},doubleSided:true}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0}]}],
    buffers:[{byteLength:length}],
    bufferViews:[{buffer:0,byteLength:offset,byteStride:24,target:34962},{buffer:0,byteOffset:offset,byteLength:indices.byteLength,target:34963}] as OutputView[],
    accessors:[{bufferView:0,componentType:5126,count,type:"VEC3",min,max},
      {bufferView:0,byteOffset:12,componentType:5126,count,type:"VEC3"},
      {bufferView:1,componentType:5123,count:indices.length,type:"SCALAR"}] as OutputAccessor[],
  };
  const chunks:Float32Array[]=[];
  let byteLength=Math.ceil(length/4)*4;
  if(shot){
    const {fps,frames}=shot;
    const time:number[]=[],rotation:number[]=[],camera:number[]=[],light:number[]=[];
    // Bake at every frame, including a closing sample for a looping turntable.
    for(let i=0;i<=frames;i++){
      const pose=sampleSpatial(model,i/frames,frames);
      const half=Math.PI/360,x=pose.tilt*half,y=pose.yaw*half,z=-pose.light*half;
      const {sin,cos}=Math;
      time.push(i/fps);
      rotation.push(sin(x)*cos(y),cos(x)*sin(y),sin(x)*sin(y),cos(x)*cos(y));
      // glTF camera FOV is static. Translate the camera to match scale at the subject center.
      camera.push(0,0,4.6*100/pose.zoom);
      const pitch=32*half;
      light.push(cos(z)*sin(pitch),sin(z)*sin(pitch),sin(z)*cos(pitch),cos(z)*cos(pitch));
    }
    const add=(values:number[],type:"VEC3"|"VEC4"|"SCALAR")=>{
      const floats=new Float32Array(values);
      const bufferView=doc.bufferViews.length;
      const accessor=doc.accessors.length;
      chunks.push(floats);
      doc.bufferViews.push({buffer:0,byteOffset:byteLength,byteLength:floats.byteLength});
      doc.accessors.push({bufferView,type,componentType:5126,count:frames+1,
        ...(type==="SCALAR"?{min:[0],max:[floats[frames]]}:{})});
      byteLength+=floats.byteLength;
      return accessor;
    };
    const input=add(time,"SCALAR");
    const {shape,mesh,...openMotion}=model;
    Object.assign(doc,{
      scenes:[{nodes:[0,1,2]}],
      nodes:[{name:"Subject",mesh:0,rotation:rotation.slice(0,4)},
        {name:"Lens",camera:0,translation:camera.slice(0,3)},
        {name:"Key light",rotation:light.slice(0,4),extensions:{KHR_lights_punctual:{light:0}}}],
      cameras:[{type:"perspective",perspective:{yfov:2*Math.atan(1/(.886*4.6)),znear:.05,zfar:100,aspectRatio:1}}],
      extensionsUsed:["KHR_lights_punctual"],
      extensions:{KHR_lights_punctual:{lights:[{type:"directional",intensity:3,color:[1,.96,.91]}]}},
      animations:[{name:"OpenMotion",extras:{openMotion},
        samplers:[add(rotation,"VEC4"),add(camera,"VEC3"),add(light,"VEC4")].map(output=>({input,output,interpolation:"LINEAR"})),
        channels:["rotation","translation","rotation"].map((path,node)=>({sampler:node,target:{node,path}})),
      }],
    });
    doc.buffers[0].byteLength=byteLength;
  }
  const text=JSON.stringify(doc),encoded=new TextEncoder().encode(text.padEnd(Math.ceil(text.length/4)*4));
  const start=encoded.length+28;
  const out=new Uint8Array(start+byteLength),data=new DataView(out.buffer);
  [glb,2,out.length,encoded.length,json].forEach((n,i)=>data.setUint32(i*4,n,true));
  out.set(encoded,20);data.setUint32(start-8,out.length-start,true);data.setUint32(start-4,bin,true);
  out.set(new Uint8Array(vertices.buffer),start);out.set(new Uint8Array(indices.buffer),start+offset);
  let cursor=start+Math.ceil(length/4)*4;
  for(const chunk of chunks){
    out.set(new Uint8Array(chunk.buffer),cursor);
    cursor+=chunk.byteLength;
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([out],{type:"model/gltf-binary"}));
  link.download="OpenMotion-"+model.shape+(shot?"-motion":"")+".glb";link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
