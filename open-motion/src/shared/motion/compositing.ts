import { z } from "zod";

// Only pass named compositing operations from a project or agent to CSS.
export const BlendModeSchema=z.enum([
  "normal","screen","multiply","overlay","lighten","darken","color-dodge","color-burn",
  "soft-light","hard-light","difference","exclusion","hue","saturation","color","luminosity",
]);
export const blendLabels:Record<z.infer<typeof BlendModeSchema>,string>={
  normal:"Normal",screen:"Screen",multiply:"Multiply",overlay:"Overlay",lighten:"Lighten",
  darken:"Darken","color-dodge":"Color dodge","color-burn":"Color burn","soft-light":"Soft light",
  "hard-light":"Hard light",difference:"Difference",exclusion:"Exclusion",hue:"Hue",
  saturation:"Saturation",color:"Color",luminosity:"Luminosity",
};
