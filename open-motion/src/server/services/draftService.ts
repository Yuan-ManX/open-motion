import { directSequence, SequenceError } from "../../agent/sequenceDirector.js";
import { z } from "zod";
import { type SequenceRequest, compileDraft, matchesDraftSource, readDraftSource, MotionDraftSchema, MotionSpecSchema, type MotionSpec } from "@openmotion/shared";
import { directMotion, validateScope } from "../../agent/motionDraft.js";
import { layerPrefix } from "../../agent/layerDirection.js";
import { clearMemory } from "../../agent/memory/store.js";
import { providerMode } from "../../config.js";
import { getDb } from "../../db/index.js";
import { addMessage } from "../../db/repositories/messages.js";
import { createProject, getProjectSpec } from "../../db/repositories/projects.js";
import { restoreSnapshot, saveVersion } from "../../db/repositories/versions.js";
import { HttpError } from "../middleware/error.js";
import { isChatActive, resolveProvider } from "./chatService.js";

const scope = z.strictObject({
  prompt: z.string().trim().min(1).max(2400),
  projectId: z.string().min(1).max(128).optional(),
  targetIds: z.array(z.string().min(1).max(128)).max(16).refine(ids => new Set(ids).size === ids.length),
});
export const DraftRequest = scope.extend({
  previous: MotionDraftSchema.optional(),
  trackIndex:z.number().int().min(0).max(31).optional(),
  poseIndex:z.number().int().min(0).max(15).optional(),
  model: z.string().max(160).optional(),
});
export const ApplyDraft = scope.extend({
  revise:z.boolean().optional(),
  draft: MotionDraftSchema,
  expected: MotionSpecSchema.optional(),
});

function readScope(input: z.infer<typeof scope>,revise=false) {
  const { projectId, targetIds } = input;
  const spec = projectId ? getProjectSpec(projectId) : null;
  if (projectId && !spec) throw new HttpError(404,"Project not found.");
  if (projectId && isChatActive(projectId)) throw new HttpError(409,"Wait for the active Agent turn.");
  if(revise){
    const source=spec && readDraftSource(spec.project.tokens);
    if(!spec || targetIds.length || !source || !matchesDraftSource(spec,source))
      throw new HttpError(409,"The canvas changed. Close and reopen the draft.");
  }else if (spec?.components.length && !targetIds.length) throw new HttpError(409,"Select layers or create a separate project.");
  const targets = targetIds.map(id => {
    const layer = spec?.components.find(item => item.id === id);
    if (!layer) throw new HttpError(409,"Selection changed. Reopen the draft.");
    return layer;
  });
  return {spec,targets};
}

export async function planSequence(input:SequenceRequest,signal:AbortSignal) {
  const provider=providerMode()==="mock" ? null : await resolveProvider(input.model);
  try {
    return await directSequence(provider,input,signal);
  } catch(error) {
    if(signal.aborted) throw new HttpError(408,"Sequence cancelled or timed out.");
    throw new HttpError(422,error instanceof SequenceError ? error.message : "Could not plan the sequence.");
  }
}

export async function generateDraft(input: z.infer<typeof DraftRequest>, signal: AbortSignal) {
  const { targets } = readScope(input);
  const track=input.trackIndex===undefined?undefined:input.previous?.tracks[input.trackIndex];
  if(input.trackIndex!==undefined && !track) throw new HttpError(400,"Select an existing track.");
  if(input.poseIndex!==undefined && !track?.frames[input.poseIndex]) throw new HttpError(400,"Select an existing keyframe.");
  const layerEdit=!!track && input.poseIndex===undefined && layerPrefix.test(input.prompt);
  const provider = layerEdit || providerMode() === "mock" ? null : await resolveProvider(input.model);
  try {
    return await directMotion(provider,input.prompt,targets,input.previous,signal,input.trackIndex,input.poseIndex);
  } catch(err) {
    if (signal.aborted) throw new HttpError(408,"Draft cancelled or timed out.");
    if(layerEdit){
      if(err instanceof Error && err.message.startsWith("No changes."))throw new HttpError(422,"No changes. Try another direction.");
      throw new HttpError(422,"Try Layer: Radial 12 radius 90 + Glow 6. Use 2–24 copies and up to 96 layers per scene.");
    }
    if(!provider && track) throw new HttpError(422,input.poseIndex!==undefined
      ? "Use a new pose such as X 40, Y -20, scale 1.2, opacity 80%. Keep at least one layer moving."
      : "Try Reverse, Pulse, Spin or Smooth. Keep at least one layer moving.");
    throw new HttpError(422,provider ? "The model did not return a usable draft. Check the model settings or simplify the prompt." : "Could not compose this study.");
  }
}

export function applyDraft(input: z.infer<typeof ApplyDraft>) {
  const { spec } = readScope(input,input.revise);
  const {draft,targetIds,expected} = input;
  if (spec && expected?.project.id !== spec.project.id) throw new HttpError(409,"Review the current project first.");
  try {
    validateScope(draft,targetIds.length);
  } catch {
    throw new HttpError(400,"Draft does not match the selected layers.");
  }
  const db = getDb();
  db.exec("SAVEPOINT apply_motion_draft");
  let result: MotionSpec;
  let original: MotionSpec;
  try {
    original = spec ?? {project:createProject({name:draft.title}), components:[]};
    const { project, components } = original;
    const width = Number(project.tokens.artboardWidth) || 640;
    const height = Number(project.tokens.artboardHeight) || 360;
    const layers = compileDraft(draft,project.id,input.revise?[]:components,targetIds,width,height);
    if(input.revise){
      saveVersion(project.id,"Before layer revision");
      const prior=components.slice();
      for(const layer of layers){
        const index=prior.findIndex(c=>c.name===layer.name);
        if(index<0)continue;
        const [match]=prior.splice(index,1);
        layer.id=match.id;
        layer.createdAt=match.createdAt;
      }
    }
    const tokens = {...project.tokens,artboardWidth:width,artboardHeight:height,
      ...(!targetIds.length && !project.tokens.videoSource?{draftSource:JSON.stringify(draft)}:{})};
    const saved = restoreSnapshot(project.id,{project:{...project,tokens},components:layers},spec ? expected : original);
    if (!saved) throw new HttpError(409,"Project changed since preview. Reopen the draft to continue.");
    result = saved;
    if(!input.revise)addMessage(project.id,{role:"user",content:input.prompt});
    addMessage(project.id,{role:"assistant",content:`Applied “${draft.title}” · ${targetIds.length || layers.length} ${targetIds.length ? "animated" : input.revise ? "updated" : "new"} layers · ${draft.durationMs}ms`});
    db.exec("RELEASE apply_motion_draft");
  } catch (err) {
    db.exec("ROLLBACK TO apply_motion_draft");
    db.exec("RELEASE apply_motion_draft");
    throw err;
  }
  clearMemory(result.project.id);
  return {spec:result, original:spec ? undefined : original};
}
