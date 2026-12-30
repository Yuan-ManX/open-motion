import { layerPrefix, repeatPreset, RepeaterSchema, type DraftTrack, type Finish, type Repeater } from "@openmotion/shared";
import { readBlend } from "./blend.js";

export const layerGuide=`Independent layers can use repeat: {layout:"line"|"grid"|"radial"|"echo",count:2..24,x?,y?,radius?,columns?,twist?,endScale?,endOpacity?,spread?,endColor?}. Line and grid use x,y steps (-320..320), grid columns 1..24, radial radius 0..400 centered on the source. Twist -180..180 degrees per copy, endScale 1..300 percent, endOpacity 0..100 percent, spread 0..75 percent of layer time. Echo trails moving subjects. Keep at most 96 rendered instances per shot. Optional finish: {glow?:{color,blur,opacity},shadow?:{color,blur,opacity,x,y},stroke?:{color,width}}. Use #rrggbb colors, blur 0..64, opacity 0..100, shadow offsets -80..80, width 0.1..16. Only use these fields on independent layers. Preserve unrelated properties.`;
export { layerPrefix };

const layouts:Record<string,Repeater["layout"]>={
  line:"line",直线:"line",直線:"line",직선:"line",línea:"line",
  grid:"grid",网格:"grid",グリッド:"grid",격자:"grid",cuadrícula:"grid",
  radial:"radial",环形:"radial",放射状:"radial",방사형:"radial",
  echo:"echo",拖影:"echo",残像:"echo",잔상:"echo",eco:"echo",
};
const fields:Record<string,keyof Repeater>={
  x:"x",y:"y",radius:"radius",半径:"radius",半径値:"radius",반경:"radius",radio:"radius",
  columns:"columns",列:"columns",열:"columns",columnas:"columns",
  twist:"twist",扭转:"twist",ひねり:"twist",비틀기:"twist",giro:"twist",
  scale:"endScale",缩放:"endScale",スケール:"endScale",배율:"endScale",escala:"endScale",
  fade:"endOpacity",透明度:"endOpacity",不透明度:"endOpacity",불투명도:"endOpacity",opacidad:"endOpacity",
  spread:"spread",错峰:"spread",時間差:"spread",시차:"spread",desfase:"spread",
  color:"endColor",末色:"endColor",終色:"endColor",끝색:"endColor",
};
export class LayerCommandError extends Error {}

// Explicit commands are atomic. Only return a patch after every part is understood.
export function layerCommand(text:string,track:DraftTrack){
  const command=text.normalize("NFKC").trim().replace(layerPrefix,"").trim().toLowerCase();
  const parts=command.split("+").map(p=>p.trim());
  if(parts.length>8 || track.kind==="target")throw new LayerCommandError();
  const patch:{repeat?:Repeater|null;finish?:Finish|null;blend?:DraftTrack["blend"]}={};
  for(const part of parts){
    if(/^(?:no repeat|取消重复|繰り返し解除|반복 해제|sin repetición)$/.test(part)){patch.repeat=null;continue;}
    if(/^(?:clear styles|清空样式|スタイル解除|스타일 지우기|borrar estilos)$/.test(part)){patch.finish=null;continue;}
    const blend=readBlend(part);
    if(blend?.token===part){patch.blend=blend.mode;continue;}
    const style=part.match(/^(glow|发光|外发光|光彩|광선|brillo|shadow|投影|シャドウ|그림자|sombra|stroke|描边|境界線|윤곽선|trazo)\s*(#[0-9a-f]{6})?\s*(\d+(?:\.\d+)?)?(?:px)?$/u);
    if(style){
      const [,name,color,amount]=style;
      const finish={...(patch.finish===undefined?track.finish:patch.finish)};
      if(/^(stroke|描边|境界線|윤곽선|trazo)$/.test(name)){
        finish.stroke={color:color??finish.stroke?.color??"#ffffff",width:amount?Number(amount):finish.stroke?.width??2};
      }else if(/^(shadow|投影|シャドウ|그림자|sombra)$/.test(name)){
        finish.shadow={x:4,y:8,opacity:65,...finish.shadow,color:color??finish.shadow?.color??"#000000",blur:amount?Number(amount):finish.shadow?.blur??8};
      }else{
        finish.glow={opacity:80,...finish.glow,color:color??finish.glow?.color??track.color!,blur:amount?Number(amount):finish.glow?.blur??8};
      }
      patch.finish=finish;
      continue;
    }
    const tokens=part.replace(/^(?:repeat|重复|繰り返し|반복|repetir)\s*/u,"").split(/\s+/);
    if(!Object.hasOwn(layouts,tokens[0]))throw new LayerCommandError();
    const layout=layouts[tokens[0]];
    const existing=patch.repeat===undefined?track.repeat:patch.repeat;
    const next={...(existing?.layout===layout?existing:repeatPreset(layout))};
    if(!/^\d{1,2}$/.test(tokens[1]))throw new LayerCommandError();
    next.count=Number(tokens[1]);
    for(let i=2;i<tokens.length;i+=2){
      const k=tokens[i],v=tokens[i+1];
      if(!v || !Object.hasOwn(fields,k))throw new LayerCommandError();
      if(fields[k]==="endColor")next.endColor=v;
      else{
        if(!/^-?\d+(?:\.\d+)?(?:%|°|px)?$/.test(v))throw new LayerCommandError();
        Object.assign(next,{[fields[k]]:parseFloat(v)});
      }
    }
    patch.repeat=RepeaterSchema.parse(next);
  }
  return patch;
}
