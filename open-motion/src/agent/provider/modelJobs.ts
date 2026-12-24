import { randomUUID } from "node:crypto";
import { z } from "zod";
import { config } from "../../config.js";
import type { GenerationRequest } from "./generation.js";

type Provider="meshy"|"tripo";
type Status="queued"|"running"|"ready"|"failed"|"cancelled";
type Task={provider:Provider;id:string;model:string;expires:number;state:{status:Status;progress:number;assetUrl:string}};
const jobs=new Map<string,Task>();
const bases={meshy:"https://api.meshy.ai/openapi/v2",tripo:"https://openapi.tripo3d.ai/v3"};
const credential=(provider:Provider)=>provider==="meshy"?config.MESHY_API_KEY:config.TRIPO_API_KEY;
const reply=z.object({
  id:z.string().optional(),task_id:z.string().optional(),progress:z.number().optional(),status:z.string().optional(),
  output:z.object({model_url:z.string().nullish(),model_urls:z.object({glb:z.string().nullish()}).nullish()}).nullish(),
});
const tripoEnvelope=z.object({code:z.literal(0),data:reply});

export class ModelTaskError extends Error {}
export function resetModelJobs(){jobs.clear();}

function reference(url:string) {
  try {
    const parsed=new URL(url);
    return parsed.protocol==="https:"&&!parsed.username&&!parsed.password&&url.length<=8192;
  } catch {return false;}
}

async function request(provider:Provider,path:string,body?:object){
  const key=credential(provider);
  if(!key)throw new ModelTaskError("Configure the selected 3D provider first.");
  try {
    // Never retry a paid creation request or redirect its credentials.
    const response=await fetch(bases[provider]+path,{
      method:body?"POST":"GET",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:body?JSON.stringify(body):undefined,redirect:"error",signal:AbortSignal.timeout(20000),
    });
    if(!response.ok)throw new ModelTaskError("3D provider request failed (HTTP "+response.status+").");
    const json=await response.json();
    return provider==="tripo"?tripoEnvelope.parse(json).data:reply.parse(json);
  } catch(e) {
    if(e instanceof ModelTaskError)throw e;
    throw new ModelTaskError("3D provider did not return a valid task response.");
  }
}

function state(value:z.infer<typeof reply>):Task["state"] {
  const code=value.status?.toLowerCase();
  const progress=Math.max(0,Math.min(99,Math.round(value.progress??0)));
  if(code==="succeeded"||code==="success"){
    const url=value.output?.model_urls?.glb??value.output?.model_url;
    if(url && reference(url))return {status:"ready",assetUrl:url,progress:100};
    return {status:"failed",assetUrl:"",progress};
  }
  const status=code==="cancelled"||code==="canceled"?"cancelled":
    code==="running"||code==="in_progress"?"running":
    code==="queued"||code==="pending"||code===undefined?"queued":"failed";
  return {status,assetUrl:"",progress};
}

function result(jobId:string,job:Task){
  return {modality:"text-to-3d" as const,provider:job.provider,model:job.model,jobId,...job.state};
}

export async function submitModel(req:GenerationRequest) {
  const {sourceImage,model}=req;
  const provider:Provider=model?.startsWith("tripo")?"tripo":model?.startsWith("meshy")?"meshy":config.MESHY_API_KEY?"meshy":"tripo";
  if(model && !/^(meshy|tripo)(?:-(text|image)-to-3d(?:-v2)?)?$/.test(model))throw new ModelTaskError("Select Meshy or Tripo.");
  if(sourceImage!==undefined && !reference(sourceImage))throw new ModelTaskError("Supply an HTTPS image URL.");
  if(typeof req.prompt!=="string"||!req.prompt.trim()||req.prompt.length>(provider==="tripo"?1024:600))
    throw new ModelTaskError("Use a shorter 3D prompt (Meshy up to 600, Tripo up to 1024 characters).");
  for(const [id,job] of jobs) if(job.expires<=Date.now())jobs.delete(id);
  if(jobs.size>=256)throw new ModelTaskError("The 3D job queue is full.");
  const kind=sourceImage?"image":"text";
  const response=provider==="meshy"
    ? await request(provider,"/"+kind+"-to-3d",{
        ...(sourceImage?{image_url:sourceImage}:{prompt:req.prompt}),
        should_texture:false,should_remesh:true,target_polycount:6000,topology:"triangle",
      })
    : await request(provider,"/generation/"+kind+"-to-model",{...(sourceImage?{input:sourceImage}:{prompt:req.prompt}),face_limit:8000,texture:false});
  const id=response.id??response.task_id;
  if(!id||!/^[a-zA-Z0-9_-]{1,160}$/.test(id))throw new ModelTaskError("Missing provider task ID.");
  const jobId=randomUUID();
  const job:Task={id,provider,model:provider+"-"+kind+"-to-3d",expires:Date.now()+3600000,state:state(response)};
  jobs.set(jobId,job);
  setTimeout(()=>jobs.delete(jobId),3600000).unref();
  return result(jobId,job);
}

export async function readModelJob(jobId:string) {
  const job=jobs.get(jobId);
  if(!job||job.expires<=Date.now()){jobs.delete(jobId);return null;}
  if(job.state.status==="queued"||job.state.status==="running"){
    const response=await request(job.provider,"/tasks/"+job.id);
    if(jobs.get(jobId)!==job)return null;
    if((response.id??response.task_id)!==job.id || !response.status)throw new ModelTaskError("Unexpected 3D task response.");
    if(job.state.status==="queued"||job.state.status==="running")job.state=state(response);
  }
  return result(jobId,job);
}
