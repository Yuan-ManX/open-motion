import { effectAtFrame, directEffects, directEffectStack, EffectLimitError } from "../../agent/effectDirection.js";
import { directType } from "../../agent/typeDirector.js";
import { z } from "zod";
import { VideoScriptSchema, MotionSpecSchema, matchesVideoSource, compileVideo, type VideoScript, type MotionSpec } from "@openmotion/shared";
import { directVideo } from "../../agent/videoDirector.js";
import { providerMode } from "../../config.js";
import { getDb } from "../../db/index.js";
import { createProject, getProjectSpec } from "../../db/repositories/projects.js";
import { addMessage } from "../../db/repositories/messages.js";
import { restoreSnapshot, saveVersion } from "../../db/repositories/versions.js";
import { HttpError } from "../middleware/error.js";
import { clearMemory } from "../../agent/memory/store.js";
import { resolveProvider, isChatActive } from "./chatService.js";

export const VideoBrief = z.strictObject({
  effectTarget:z.strictObject({effectIndex:z.number().int().min(0).max(5),frame:z.number().int().nonnegative()}).optional(),
  effectsOnly:z.boolean().optional(),
  textTarget:z.enum(["title","caption"]).optional(),
  sceneIndex:z.number().int().min(0).max(7).optional(),
  previous:VideoScriptSchema, prompt:z.string().trim().min(1).max(2400),model:z.string().max(160).optional(),
});

export async function generateVideo(input:z.infer<typeof VideoBrief>,signal:AbortSignal) {
  if(input.sceneIndex!==undefined && !input.previous.scenes[input.sceneIndex]) throw new HttpError(400,"Unknown scene.");
  if(input.textTarget && (input.sceneIndex===undefined || input.previous.scenes[input.sceneIndex].kind==="motion"))
    throw new HttpError(400,"Select a text layer.");
  if(input.effectsOnly && (input.textTarget || input.sceneIndex===undefined))throw new HttpError(400,"Unknown scene.");
  const local=providerMode()==="mock";
  if(input.effectTarget){
    const {effectIndex,frame}=input.effectTarget;
    const index=input.sceneIndex;
    if(!input.effectsOnly || index===undefined) throw new HttpError(400,"Select an effect.");
    const scene=input.previous.scenes[index];
    const effect=scene.effects?.[effectIndex];
    if(!effect || frame>=scene.frames)throw new HttpError(400,"Unknown effect or frame.");
    try {
      const patch=effectAtFrame(effect,frame,scene.frames-1,input.prompt);
      if(patch){
        const effects=scene.effects!.map((fx,i)=>i===effectIndex?patch:fx);
        const scenes=input.previous.scenes.map((s,i)=>i===index?{...s,effects}:s);
        return {script:VideoScriptSchema.parse({...input.previous,scenes}),source:"effects"};
      }
      if(!local)return await directEffectStack(await resolveProvider(input.model),input.prompt,input.previous,index,signal,input.effectTarget);
    } catch {
      if(signal.aborted)throw new HttpError(408,"Video generation timed out.");
    }
    throw new HttpError(422,"Try Strength 65% or X 60%, Y 40%.");
  }
  if(!input.textTarget){
    try {
      const script=directEffects(input.prompt,input.previous,input.sceneIndex) ??
        (input.effectsOnly && local?directEffects("FX: "+input.prompt,input.previous,input.sceneIndex):undefined);
      if(script)return {script,source:"effects"};
    } catch(error) {
      if(error instanceof EffectLimitError)throw new HttpError(422,"Six effects per scene. Remove one or start with FX: Clear.");
      throw new HttpError(422,"Try FX: Sweep 80% + Grid 25% or FX: Aurora.");
    }
  }
  try {
    const provider=local?null:await resolveProvider(input.model);
    if(input.effectsOnly && input.sceneIndex!==undefined){
      if(!provider)throw new Error("Unknown effect");
      return await directEffectStack(provider,input.prompt,input.previous,input.sceneIndex,signal);
    }
    if(input.textTarget && input.sceneIndex!==undefined)
      return await directType(provider,input.prompt,input.previous,input.sceneIndex,input.textTarget,signal);
    return await directVideo(provider,input.prompt,input.previous,signal,input.sceneIndex);
  } catch(error) {
    if(signal.aborted) throw new HttpError(408,"Video generation timed out.");
    if(input.effectsOnly)throw new HttpError(422,"Try FX: Sweep 80% + Grid 25% or FX: Aurora.");
    if(input.textTarget)throw new HttpError(422,"Try quoted text, a hex color or a size from 10 to 160 px.");
    if(local && error instanceof z.ZodError) {
      const path=error.issues[0].path;
      const prefix=typeof path[1]==="number" ? "Scene "+(path[1]+1)+": " : "";
      if(["zoom","tilt","light","orbit","yaw"].includes(String(path.at(-1)))) throw new HttpError(422,"Use orbit ±720°, tilt ±90°, yaw/light ±180° and zoom 40–160%.");
      if(path.includes("path"))throw new HttpError(422,"Use up to 8 camera keys, 10–100%, at least 10% apart.");
      if(path.includes("caption")) throw new HttpError(422,"Keep captions within 72 characters.");
      if(path.includes("values")) throw new HttpError(422,prefix+"Use 2–14 chart values between 0 and 100.");
      if(path.includes("lines")) throw new HttpError(422,prefix+"Use 1–8 code lines of up to 72 characters each.");
    }
    if(local && input.sceneIndex!==undefined) throw new HttpError(422,"Use a title up to 48 characters, Caption:, or a field matching the scene layout.");
    throw new HttpError(422,local?"Use up to 8 titles, each 1–48 characters.":"Could not generate a valid sequence. Check your model or simplify the brief.");
  }
}

export const VideoRevision=z.strictObject({script:VideoScriptSchema,expected:MotionSpecSchema});

export function createVideoProject(script:VideoScript,expected?:MotionSpec) {
  const db=getDb();
  db.exec("SAVEPOINT create_video");
  try {
    const current=expected ? getProjectSpec(expected.project.id) : null;
    let previous:VideoScript|undefined;
    if(expected) {
      if(!current) throw new HttpError(404,"Project no longer exists.");
      if(isChatActive(current.project.id)) throw new HttpError(409,"Wait for the active Agent turn.");
      try { previous=VideoScriptSchema.parse(JSON.parse(String(current.project.tokens.videoSource))); }
      catch { throw new HttpError(409,"This project has no valid video source."); }
      if(!matchesVideoSource(current,previous)) throw new HttpError(409,"Canvas edits detected. Save a copy to preserve them.");
      saveVersion(current.project.id,"Before video revision");
    }
    const base=current?.project ?? createProject({name:script.title});
    const {components,scenes,width,height,durationMs}=compileVideo(script,base.id);
    // Preserve scene and layer identities across moves, including duplicated clips.
    if(current && previous) {
      const available=new Set(previous.scenes.map((_,i)=>i));
      const matched=script.scenes.map(scene=>{
        const match=[...available].find(i=>JSON.stringify(previous!.scenes[i])===JSON.stringify(scene));
        if(match!==undefined) available.delete(match);
        return match;
      });
      scenes.forEach((scene,i)=>{
        const original=matched[i] ?? (available.has(i) && previous!.scenes[i].kind===script.scenes[i].kind ? i : undefined);
        if(original===undefined) return;
        const old=current.project.scenes[original];
        const prior=current.components.filter(c=>c.sceneId===old.id);
        components.filter(c=>c.sceneId===scene.id).forEach((c,index)=>{
          c.sceneId=old.id;
          if(prior[index]?.name===c.name) {
            c.id=prior[index].id;
            c.createdAt=prior[index].createdAt;
            c.updatedAt=prior[index].updatedAt;
          }
        });
        scene.id=old.id;
      });
    }
    let start=0;
    const clips=scenes.map((scene,i)=>{
      const startMs=start;
      start+=scene.durationMs!;
      return {id:scene.id,name:scene.name,startMs,endMs:start,color:script.scenes[i].accent};
    });
    const project={...base,name:previous?.title===script.title?base.name:script.title,scenes,globalTiming:{...base.globalTiming,totalDurationMs:durationMs},
      tokens:{...base.tokens,artboardWidth:width,artboardHeight:height,videoFps:script.fps,clips:JSON.stringify(clips),videoSource:JSON.stringify(script)}};
    const saved=restoreSnapshot(base.id,{project,components},expected??{project:base,components:[]});
    if (!saved) throw new HttpError(409,"The project changed. Reopen the script or save a copy.");
    addMessage(base.id,{role:"assistant",content:`${current?"Updated":"Created"} “${script.title}” · ${scenes.length} scenes · ${script.fps} fps · ${durationMs}ms`});
    db.exec("RELEASE create_video");
    if(current) clearMemory(base.id);
    return saved;
  } catch (e) {
    db.exec("ROLLBACK TO create_video");
    db.exec("RELEASE create_video");
    throw e;
  }
}
