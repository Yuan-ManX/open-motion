import { BlendModeSchema, blendLabels, type SceneEffect } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";

type Blend = NonNullable<SceneEffect["blend"]>;

export function BlendControl({value,change}:{value?:Blend;change:(mode:Blend)=>void}) {
  const tr=useT();
  return <label className="blend-control">{tr("Blend mode")}
    <select aria-label={tr("Blend mode")} value={value??"normal"}
      onChange={e=>change(BlendModeSchema.parse(e.target.value))}>
      {BlendModeSchema.options.map(mode=><option key={mode} value={mode}>{tr(blendLabels[mode])}</option>)}
    </select>
  </label>;
}
