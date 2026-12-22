import { z } from "zod";
import { useRef, useState } from "react";

export const noteLimit = 100;
const note = z.strictObject({
  frame:z.number().int().nonnegative(),
  text:z.string().trim().min(1).max(500),
  resolved:z.boolean().default(false),
});
export type FrameNote = z.infer<typeof note>;

export async function reviewId(source:unknown) {
  // The same edit and timebase can receive feedback after another render.
  if(!crypto.subtle) return "temp-"+crypto.getRandomValues(new Uint32Array(4)).join("-");
  const bytes=new TextEncoder().encode(JSON.stringify(source));
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
}

export function useFrameNotes(id:string,last:number) {
  const key="openmotion.review.v1."+id;
  const schema=z.array(note.extend({frame:note.shape.frame.max(last)})).max(noteLimit);
  function read(){
    if(id.startsWith("temp-")) return null;
    try { return schema.parse(JSON.parse(localStorage.getItem(key)??"[]")); }
    catch { return null; }
  }
  const [initial]=useState(read);
  const [saved,setSaved]=useState(initial!==null);
  const [notes,setNotes]=useState<FrameNote[]>(initial??[]);
  const latest=useRef(notes);
  const [status,setStatus]=useState("");
  function store(next:FrameNote[]){
    if(next.length>noteLimit) { setStatus("Up to 100 notes per review.");return false; }
    if(saved){
      const previous=read();
      if(previous && JSON.stringify(previous)!==JSON.stringify(latest.current)){
        setStatus("Notes changed in another tab. Reopen the review.");
        return false;
      }
      try {
        if(!previous) setSaved(false);
        else if(next.length) localStorage.setItem(key,JSON.stringify(next));
        else localStorage.removeItem(key);
      } catch { setSaved(false); }
    }
    latest.current=next;
    setNotes(next);
    setStatus("");
    return true;
  }
  async function receive(file:File){
    try {
      if(file.size>320000)throw new Error();
      const feedback=z.strictObject({type:z.literal("openmotion.notes"),version:z.literal(1),
        review:z.string(),notes:schema}).parse(JSON.parse(await file.text()));
      if(feedback.review!==id) return setStatus("These notes belong to a different render.");
      const merged=[...latest.current];
      for(const entry of feedback.notes){
        if(!merged.some(n=>n.frame===entry.frame && n.text===entry.text))
          merged.push({...entry,resolved:false});
      }
      if(merged.length===latest.current.length) return setStatus("No new notes.");
      if(store(merged))setStatus("Feedback imported.");
    } catch {setStatus("Choose a valid feedback file.");}
  }
  return {notes,store,receive,saved,status};
}
