import { VideoScriptSchema, type VideoScript } from "@openmotion/shared";
import { create } from "zustand";
import { z } from "zod";

// Store only explicitly retained scripts in this tab, never prompts or credentials.
const key="openmotion:video-drafts:v1";
const DraftSchema=z.object({
  original:VideoScriptSchema,
  script:VideoScriptSchema,
  active:z.number().int().min(0).max(7),
  copy:z.boolean(),
  updated:z.number(),
});
type Draft=z.infer<typeof DraftSchema>;
type Drafts=Record<string,Draft>;

function readDrafts():Drafts {
  try {
    const stored=JSON.parse(sessionStorage.getItem(key)??"{}");
    const entries=Object.entries(stored).flatMap(([id,raw])=>{
      const result=DraftSchema.safeParse(raw);
      return result.success ? [[id,result.data]] : [];
    });
    return Object.fromEntries(entries);
  } catch { return {}; }
}

export const useVideoDrafts=create<{items:Drafts}>(()=>({items:readDrafts()}));
export const draftKey=(projectId:string|null,spatial=false)=>(spatial?"3d:":"")+(projectId ? "project:"+projectId : "scratch");

function persist(items:Drafts) {
  try {
    if(Object.keys(items).length) sessionStorage.setItem(key,JSON.stringify(items));
    else sessionStorage.removeItem(key);
    useVideoDrafts.setState({items});
    return true;
  } catch { return false; }
}

export function retainDraft(id:string,original:VideoScript,script:VideoScript,active:number,copy:boolean) {
  const draft={original,script,active,copy,updated:Date.now()};
  return persist({...useVideoDrafts.getState().items,[id]:draft});
}

export function removeDraft(id:string) {
  const items={...useVideoDrafts.getState().items};
  if(!items[id]) return;
  delete items[id];
  if(!persist(items)) useVideoDrafts.setState({items});
}
