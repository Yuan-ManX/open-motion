import { z } from "zod";
import { cameraMove, sampleSpatial, inspectSpatial, spatialDefaults, SpatialSchema, type Spatial } from "@openmotion/shared";

export const spatialGuide=`spatial: 3D product shot, title and caption plus a model object.
model fields: shape (knot, coil, halo), finish (chrome, ceramic, gold, obsidian),
yaw (starting angle, -180..180), orbit (signed rotation in degrees, -720..720), tilt (-90..90), zoom (40..160 percent),
light (key light angle, -180..180). Use integer numbers. Example: ${JSON.stringify(spatialDefaults)}.
The input can include framing observations measured from the current geometry. Subjects above 100% extent
may clip. For a fit request use the suggested zoom values when keeping the same pose. Do not emit observations.
The initial zoom, tilt and light are the first pose. To animate them use a path array with up to 8
ordered points {at,tilt,light,zoom,ease}. at is integer percent 10..100, at least 10 apart.
ease controls travel into the point: smooth, linear or out. After the last point hold the pose.
Use path:[] to clear camera keys. Orbit continues independently. Example push-in and light sweep:
"path":[{"at":50,"tilt":10,"light":-90,"zoom":90,"ease":"smooth"},{"at":100,"tilt":5,"light":55,"zoom":105,"ease":"out"}].
For a partial edit, return only changed model fields under model. Never include mesh bytes.
An imported shape "mesh" must stay on the same shot. Use zoom <=100 to keep the entire subject in frame.`;

// Describe camera fit without sending vertex buffers or local asset identifiers.
export function framingObservation(model:Spatial,frames:number){
  const {samples,peak,faces,fitted}=inspectSpatial(model,frames);
  return {triangles:faces,samples:samples.length,peakFrame:peak.frame,
    peakPercent:Math.ceil(peak.extent*100),clipped:peak.extent>1,
    fitZoom:fitted.zoom,fitKeys:fitted.path?.map(({at,zoom})=>({at,zoom}))};
}

const patch=SpatialSchema.shape;
const parameters=z.strictObject({
  shape:patch.shape,finish:patch.finish,orbit:patch.orbit,yaw:patch.yaw,tilt:patch.tilt,light:patch.light,zoom:patch.zoom,path:patch.path,
}).partial();

export function changeSpatial(previous:Spatial,raw:unknown) {
  const edits=parameters.parse(raw);
  const next={...previous,...edits};
  if(next.shape!=="mesh")delete next.mesh;
  return SpatialSchema.parse(next);
}

export function spatialCommand(text:string,model:Spatial,frames:number) {
  const sections=text.split(/(?:^|[,，;；\n\s]+)(中段|中间|中間|중간|mitad|结尾|结束时|最後|끝|final|midpoint|end\b|(?:at\s*)?\d{1,3}%(?=[:：]))\s*[:：]?\s*/i);
  const original=text;
  text=sections[0];
  const edits:Partial<Spatial>={};
  const shape=/coil|spring|螺旋|弹簧|コイル|코일|espiral/i.test(text)?"coil":/halo|\brings?\b|圆环|光环|リング|고리/i.test(text)?"halo":
    /knot|扭结|纽结|绳结|結び目|매듭|nudo/i.test(text)?"knot":undefined;
  const finish=/obsidian|black metal|黑曜石|黒曜石|흑요석|黑色金属/i.test(text)?"obsidian":/ceramic|porcelain|陶瓷|陶器|セラミック|세라믹|cerámica/i.test(text)?"ceramic":
    /gold|金色|黄金|ゴールド|금색|dorad[oa]|\boro\b/i.test(text)?"gold":/chrome|silver|镀铬|银色|液态金属|クロム|크롬|cromo/i.test(text)?"chrome":undefined;
  if(shape)edits.shape=shape;
  if(finish)edits.finish=finish;
  const specs=[
    ["orbit",/(?:orbit|spin|rotate|rotation|环绕|旋转|转动|绕转|回転|회전|giro(?: de)?|órbita)\s*(?:by|to|为|到|[:：])?\s*(-?\d+)/i],
    ["yaw",/(?:yaw|start angle|起始角度?|初始角度?|朝向)\s*(?:to|为|到|[:：])?\s*(-?\d+)/i],
    ["tilt",/(?:tilt|pitch|俯仰|倾斜|倾角|傾き|기울기|inclinación)\s*(?:by|to|为|到|[:：])?\s*(-?\d+)/i],
    ["zoom",/(?:zoom|缩放|放大|推近|ズーム|확대)\s*(?:to|为|到|[:：])?\s*(\d+)/i],
    ["light",/(?:light|主光|光照|灯光|主光源|주 조명|luz clave)\s*(?:to|为|到|[:：])?\s*(-?\d+)/i],
  ] as const;
  for(const [field,re] of specs){
    const number=text.match(re)?.[1];
    if(number)edits[field]=Number(number);
  }
  const rotation=text.match(/(-?\d+)\s*(?:度\s*回転|도\s*회전)/);
  if(rotation)edits.orbit=Number(rotation[1]);
  if(/reverse|反转|反向|逆时针/i.test(text))edits.orbit=-(edits.orbit??model.orbit);
  if(/still camera|固定镜头|停止旋转/i.test(text))edits.orbit=0;
  let changed=Object.keys(edits).length>0;
  let next=changeSpatial(model,edits);
  const move=/reveal|登場|등장|revelar|揭幕|渐显运镜/i.test(text)?"reveal":/light sweep|扫光|追光|光を走らせる|光の走査|조명 스윕|barrido de luz/i.test(text)?"sweep":
    /push[ -]?in|寄り|줌 인|acercar|推镜|推进|推近(?!\s*\d)/i.test(text)?"push":undefined;
  if(move)next=cameraMove(next,move);
  const clear=/clear (?:camera )?keys|清除运镜|清空关键帧/i.test(text);
  if(clear)next.path=[];
  for(let i=1;i<sections.length;i+=2){
    const label=sections[i],values=sections[i+1];
    const at=/中段|中间|中間|중간|mitad|midpoint/i.test(label)?50:/结尾|结束时|最後|끝|final|end/i.test(label)?100:Number(label.match(/\d+/)?.[0]);
    const pose=sampleSpatial(next,Math.round(at*(frames-1)/100)/frames,frames);
    const key={at,zoom:Math.round(pose.zoom),tilt:Math.round(pose.tilt),light:Math.round(pose.light),
      ease:(/linear|线性/i.test(values)?"linear":/ease.out|减速/i.test(values)?"out":"smooth") as "linear"|"smooth"|"out"};
    let found=false;
    for(const [field,re] of specs){
      if(field==="orbit"||field==="yaw")continue;
      const number=values.match(re)?.[1];
      if(number){key[field]=Number(number);found=true;}
    }
    if(!found)continue;
    changed=true;
    next=changeSpatial(next,{path:[...(next.path??[]).filter(k=>k.at!==at),key].sort((a,b)=>a.at-b.at)});
  }
  const fit=/fit (?:to )?(?:frame|view)|适配画面|完整入镜|避免裁切|自动构图|全体表示|화면에 맞추기|ajustar encuadre/i.test(original);
  if(fit)return inspectSpatial(next,frames).fitted;
  return move||clear||changed?next:undefined;
}
