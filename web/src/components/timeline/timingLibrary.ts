import { z } from "zod";
import { SequencePlanSchema, sequenceSteps } from "@openmotion/shared";

export const libraryLimit = 24;
export const storageKey = "openmotion.timingPresets.v1";
const preset = SequencePlanSchema.pick({origin:true,curve:true}).extend({
  name:z.string().trim().min(1).max(40).regex(/^[^\p{Cc}\u202A-\u202E\u2066-\u2069]+$/u),
  gap:z.number().min(0).max(75000),
});
export type Preset = z.infer<typeof preset>;
export type TimingPattern = Omit<Preset,"name">;
const key = (name:string) => name.trim().normalize("NFC").toLowerCase();
export const library = z.array(preset).max(libraryLimit).refine(items =>
  new Set(items.map(item=>key(item.name))).size===items.length);
const pack = z.strictObject({
  type:z.literal("openmotion.timing"), version:z.literal(1),
  presets:library.refine(items=>items.length>0),
});

export function readLibrary() {
  try {
    return library.parse(JSON.parse(localStorage.getItem(storageKey)??"[]"));
  } catch {
    return null;
  }
}

export function findPreset(items:Preset[],name:string) {
  return items.find(item=>key(item.name)===key(name));
}

export function requestedPreset(prompt:string) {
  return prompt.trim().match(/^(?:use preset\b|(?:使用|应用)预设|プリセットを使用|프리셋 사용|usar preajuste\b)\s*[:：]?\s*(.+)$/i)?.[1]
    .trim().replace(/^["“「](.*)["”」]$/u,"$1");
}

export function resolvePreset(name:string,count:number) {
  const item=findPreset(readLibrary()??[],name);
  if(!item) return "Preset not found in this browser.";
  if(sequenceSteps(item.origin,count)<1) return "Center and edges need at least three tracks.";
  return item;
}

export function packData(items:Preset[]) {
  return JSON.stringify(pack.parse({type:"openmotion.timing",version:1,presets:items}),null,2);
}

export async function readPack(file:File) {
  if(file.size>32768) throw new Error("File too large");
  return pack.parse(JSON.parse(await file.text())).presets;
}

// Keep both versions when a name collides. Reimporting the same pack is idempotent.
export function importRows(saved:Preset[],incoming:Preset[]) {
  const reserved=[...saved];
  return incoming.map(item=>{
    let name=item.name;
    for(let i=2;;i++) {
      const existing=findPreset(reserved,name);
      if(!existing) break;
      if(existing.origin===item.origin && existing.curve===item.curve && existing.gap===item.gap)
        return {preset:existing,duplicate:true};
      const suffix=" ("+i+")";
      const stem=item.name.slice(0,40-suffix.length).replace(/[\uD800-\uDBFF]$/,"").trimEnd();
      name=stem+suffix;
    }
    const next={...item,name};
    reserved.push(next);
    return {preset:next,duplicate:false};
  });
}
