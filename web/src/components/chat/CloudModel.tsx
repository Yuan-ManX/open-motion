import { useT } from "../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { apiGet, apiPost } from "../../api/client.js";
import { rememberModel, useModelJobs, type ModelJob } from "../../store/modelJobs.js";

type Result=ModelJob & {assetUrl:string};
export function CloudModel({project,prompt,disabled,load}:{
  project:string; prompt:string; disabled:boolean;load:(file:File)=>void;
}) {
  const tr = useT();
  const [providers,setProviders]=useState<string[]>([]);
  const [chosen,setChosen]=useState("");
  const [active,setActive]=useState("");
  const [waiting,setWaiting]=useState(false);
  const [pause,setPause]=useState(false);
  const [error,setError]=useState("");
  const [url,setUrl]=useState("");
  const [fetching,setFetching]=useState(false);
  const request=useRef<AbortController|null>(null);
  const items=useModelJobs(s=>s.items[project]);
  const job=items?.find(e=>e.jobId===active)??items?.[0];
  const id=job?.jobId;
  useEffect(()=>{
    void apiGet<{specs:Array<{envVar:string;configured:boolean}>}>("/providers/keys").then(({specs})=>{
      setProviders(specs.filter(s=>s.configured&&["MESHY_API_KEY","TRIPO_API_KEY"].includes(s.envVar)).map(s=>s.envVar.split("_")[0].toLowerCase()));
    }).catch(()=>{});
    return ()=>request.current?.abort();
  },[]);
  useEffect(()=>{
    if(!id||pause)return;
    let disposed=false,timer:ReturnType<typeof setTimeout>;
    const start=Date.now();
    setUrl("");setError("");
    async function poll() {
      try{
        const data=await apiGet<Result>("/providers/3d/"+id);
        if(disposed)return;
        if(!rememberModel(project,data))throw Error();
        if(data.status==="ready"){setUrl(data.assetUrl);return;}
        if(data.status==="failed"||data.status==="cancelled")return;
        if(Date.now()-start>600000){setPause(true);return;}
        timer=setTimeout(poll,5000);
      }catch{
        if(!disposed){setPause(true);setError("Status unavailable. Check again or open the provider dashboard.");}
      }
    }
    void poll();
    return ()=>{disposed=true;clearTimeout(timer);};
  },[project,id,pause]);
  if(!providers.length&&!job)return null;
  const running=job?.status==="running"||job?.status==="queued";
  const model=chosen||providers[0];
  async function create(){
    if(waiting||running||!model||!prompt.trim())return;
    setWaiting(true);setError("");
    try {
      const result=await apiPost<Result>("/providers/generate",{modality:"text-to-3d",model,prompt:prompt.trim()});
      const created=rememberModel(project,result);
      if(!created)throw Error("No task returned.");
      setActive(created.jobId);setPause(false);setUrl("");
    } catch(e){setError(e instanceof Error?e.message:"Could not submit request.");}
    finally{setWaiting(false);}
  }
  async function importResult(){
    const controller=new AbortController();
    request.current=controller;setFetching(true);setError("");
    try {
      const response=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),
        credentials:"omit",referrerPolicy:"no-referrer"});
      const reader=response.body?.getReader();
      if(!response.ok||!reader)throw Error();
      const parts:BlobPart[]=[];
      let size=0;
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>12*1024*1024){await reader.cancel();throw Error();}
        parts.push(new Uint8Array(value));
      }
      if(!controller.signal.aborted)load(new File(parts,"asset.glb"));
    } catch{if(!controller.signal.aborted)setError("Direct import unavailable. Download the GLB and import simplified static meshes.");}
    finally{setFetching(false);}
  }
  return <details className="model-jobs" open={!!id}>
    <summary>{tr("Cloud model")} {job?"· "+tr(job.status)+" "+job.progress+"%":""}</summary>
    <div>
      {items && items.length>1 && <select disabled={fetching} aria-label={tr("3D jobs")} value={id} onChange={e=>{
        setUrl("");setActive(e.target.value);setPause(false);
      }}>{items.map((j,i)=><option key={j.jobId} value={j.jobId}>{items.length-i} · {j.provider} · {tr(j.status)}</option>)}</select>}
      {job && (running||pause) && <button onClick={()=>setPause(!pause)}>{pause?tr("Resume checks"):tr("Pause checks")}</button>}
      {url&&<><a href={url} target="_blank" rel="noreferrer">{tr("Get GLB ↗")}</a>
        <button onClick={()=>void importResult()} disabled={fetching||disabled}>{fetching?tr("Loading…"):tr("Use mesh")}</button></>}
    </div>
    {running?<small>{tr("Pausing checks does not cancel the provider task.")}</small>:!!providers.length && <>
      <small>{tr("Send only the prompt above to a paid 3D provider. Charges may apply.")}</small>
      <div><select aria-label={tr("3D provider")} disabled={waiting} value={model} onChange={e=>setChosen(e.target.value)}>
        {providers.map(p=><option key={p} value={p}>{p}</option>)}</select>
      <button disabled={waiting||fetching||disabled||!prompt.trim()} onClick={()=>void create()}>{waiting?tr("Sending…"):tr("Generate GLB")}</button></div>
    </>}
    {error&&<small role="alert">{error}</small>}
  </details>;
}
