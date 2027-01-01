import { useState, type ReactNode } from "react";
import { movingTrack, instanceCount, layouts, maxCopies, maxInstances, repeatPreset,
  type DraftTrack, type Finish, type Repeater } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";

const layoutNames={line:"Line",grid:"Grid",radial:"Radial",echo:"Echo"};
const styleNames={glow:"Outer glow",shadow:"Drop shadow",stroke:"Stroke"};
const shapes={ring:"Ring",bar:"Bar",orb:"Orb",glow:"Glow",panel:"Panel",text:"Text"};
export type Shape=keyof typeof shapes;

export function AddLayer({disabled,add}:{disabled:boolean;add:(kind:Shape)=>void}){
  const tr=useT();
  return <select className="layer-add" disabled={disabled} aria-label={tr("Add layer")}
    value="" onChange={e=>add(e.target.value as Shape)}>
    <option value="" disabled>＋ {tr("Add layer")}</option>
    {Object.entries(shapes).map(([value,name])=><option key={value} value={value}>{tr(name)}</option>)}
  </select>;
}

export function makeLayer(kind:Shape,tracks:DraftTrack[]):DraftTrack {
  const boxes:Record<Shape,[number,number]>={
    text:[210,66],orb:[48,48],bar:[9,62],panel:[110,78],glow:[154,154],ring:[66,108],
  };
  const [w,h]=boxes[kind];
  let name=shapes[kind],i=1;
  while(tracks.some(t=>t.name===name))name=shapes[kind]+" "+(++i);
  return {
    kind,name,box:[320-w/2,180-h/2,w,h],ease:"smooth",
    ...(kind==="text"?{text:"Motion",weight:700,font:58,color:"#fff5e8"}:{color:"#ff9965",accent:"#fff2d8"}),
    frames:[[0,0,20,.58,-20,0],[35,0,0,1,0,1],[100,0,0,1,0,1]],
  };
}

export function arrangeTracks(items:DraftTrack[],focus:number,action:"forward"|"backward"|"duplicate"|"remove") {
    const spare=maxInstances-instanceCount(items);
    const track=items[focus];
    const tracks=items.slice();
    let next=focus;
    if(action==="duplicate"){
      if(tracks.length>=32 || spare<instanceCount([track]))return;
      const base=track.name.replace(/ \d+$/,"").slice(0,79);
      let n=2;
      while(tracks.some(t=>t.name===base+" "+n))n++;
      next++;
      tracks.splice(next,0,{...track,name:base+" "+n});
    }else if(action==="remove"){
      if(tracks.length===1)return;
      tracks.splice(focus,1);
      if(!tracks.some(movingTrack))return;
      next=Math.min(focus,tracks.length-1);
    }else{
      next+=action==="forward"?1:-1;
      if(!tracks[next])return;
      [tracks[focus],tracks[next]]=[tracks[next],tracks[focus]];
    }
    return {tracks,next};
}

function Pattern({layout}:{layout:Repeater["layout"]}){
  return <svg viewBox="0 0 56 30" width="56" height="30" aria-hidden="true" fill="currentColor">
    {layout==="line"?[0,1,2,3,4].map(i=><rect key={i} x={10+i*8} y={5} width="4" height="20" rx="2" opacity={1-i*.13}/>):
      layout==="grid"?Array.from({length:15},(_,i)=><circle key={i} cx={12+i%5*8} cy={7+8*Math.floor(i/5)} r="2.1"/>):
      layout==="radial"?Array.from({length:12},(_,i)=><rect key={i} x="26.8" y="1" width="2.4" height="7" rx="1.2" transform={"rotate("+i*30+" 28 15)"}/>):
      [0,1,2,3,4].map(i=><circle key={i} cx={12+i*7} cy="15" r={4+i*1.3} opacity={.14+i*.2}/>)}
  </svg>;
}

type Update=(track:DraftTrack,field?:string)=>void;
function Patterns({track,capacity,change}:{track:DraftTrack;capacity:number;change:Update}){
  const tr=useT(),r=track.repeat;
  const patch=(data:Partial<Repeater>,field?:string)=>r && change({...track,repeat:{...r,...data}},field);
  function param(key:keyof Repeater,label:string,min:number,max:number,base:number,unit=""){
    const value=Number(r?.[key]??base);
    return <label className="layer-slider">
      <span>{tr(label)}</span>
      <input data-param={key} aria-label={tr(label)} type="range" min={min} max={max}
        value={value} onChange={e=>patch({[key]:e.target.valueAsNumber},key)}/>
      <output>{value}{unit}</output>
    </label>;
  }
  return <>
    <div className="repeat-layouts">{layouts.map(layout=>
      <button key={layout} type="button" data-layout={layout} disabled={capacity<2} aria-pressed={layout===r?.layout}
        onClick={()=>{
          if(r?.layout===layout)return;
          const preset=repeatPreset(layout);
          change({...track,repeat:{...preset,count:Math.min(capacity,preset.count)}});
        }}><Pattern layout={layout}/>{tr(layoutNames[layout])}</button>)}</div>
    {capacity<2?<small>{tr("Use up to 96 layers including copies.")}</small>:!r?
      <small>{tr("Choose a pattern. All copies follow this layer’s keyframes.")}</small>:<>
      {param("count","Copies",2,capacity,2)}
      {r.layout==="grid" && param("columns","Columns",1,maxCopies,4)}
      {(r.layout==="line" || r.layout==="grid") && <>
        {param("x","X spacing",-320,320,r.layout==="line"?42:66)}
        {param("y","Y spacing",-320,320,r.layout==="line"?0:62)}
      </>}
      {r.layout==="radial" && param("radius","Radius",0,400,100)}
      {param("twist","Twist",-180,180,0,"°")}
      {param("spread","Stagger",0,75,r.layout==="echo"?38:0,"%")}
      {param("endScale","End scale",1,300,100,"%")}
      {param("endOpacity","End opacity",0,100,100,"%")}
      <div className="layer-ramp">
        <label>{tr("End color")}
          <input type="color" aria-label={tr("End color")} value={r.endColor??track.color}
            onChange={e=>patch({endColor:e.target.value},"endColor")}/>
        </label>
        {r.endColor && <button type="button" onClick={()=>patch({endColor:undefined})}>{tr("Reset")}</button>}
        <button type="button" className="remove-repeat" onClick={()=>change({...track,repeat:undefined})}>{tr("Remove repeat")}</button>
      </div>
    </>}
  </>;
}

function Styles({track,change}:{track:DraftTrack;change:Update}){
  const tr=useT(),style=track.finish;
  const defaults={
    glow:{color:track.color!,blur:8,opacity:80},
    shadow:{color:"#000000",blur:8,opacity:65,x:4,y:8},
    stroke:{color:"#fff0da",width:2},
  };
  function set(key:keyof Finish,value?:Finish[keyof Finish],field?:string){
    const next={...style};
    if(!value)delete next[key];
    else Object.assign(next,{[key]:value});
    change({...track,finish:Object.keys(next).length?next:undefined},field && key+"-"+field);
  }
  return (Object.keys(defaults) as (keyof Finish)[]).map(key=>{
    const current=style?.[key];
    const label=tr(styleNames[key]);
    const slider=(property:string,name:string,value:number,min:number,max:number,step=1)=>
      <label className="layer-slider"><span>{tr(name)}</span>
        <input type="range" min={min} max={max} step={step} value={value}
          aria-label={label+" · "+tr(name)} data-param={key+"-"+property}
          onChange={e=>current && set(key,{...current,[property]:e.target.valueAsNumber},property)}/>
        <output>{value}{property==="opacity"?"%":""}</output></label>;
    return <div key={key} className="layer-style">
      <div><label><input type="checkbox" data-finish={key} checked={!!current}
        onChange={()=>set(key,current?undefined:defaults[key])}/>{label}</label>
        {current && <input type="color" value={current.color} aria-label={label+" · "+tr("Color")}
          onChange={e=>set(key,{...current,color:e.target.value},"color")}/>}</div>
      {current && ("width" in current ? slider("width","Width",current.width,.1,16,.1):<>
        {"x" in current && <>{slider("x","X",current.x,-80,80)}{slider("y","Y",current.y,-80,80)}</>}
        {slider("blur","Blur",current.blur,0,64)}
        {slider("opacity","Opacity",current.opacity,0,100)}
      </>)}
    </div>;
  });
}

export function LayerInspector({track,tracks,change,children}:{
  track:DraftTrack;tracks:DraftTrack[];change:Update;children:ReactNode;
}){
  const tr=useT();
  const [tab,setTab]=useState(track.repeat?"Repeater":"Transform");
  const capacity=Math.min(maxCopies,maxInstances-instanceCount(tracks)+(track.repeat?.count??1));
  if(!track.box || track.kind==="target")return children;
  return <>
    <div className="layer-tabs">
      {["Transform","Repeater","Layer styles"].map(name=><button key={name} type="button"
        data-panel={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>
        {tr(name)}{name==="Repeater" && track.repeat?" ×"+track.repeat.count:name==="Layer styles" && track.finish?" •":""}
      </button>)}
    </div>
    {tab==="Repeater"?<Patterns track={track} capacity={capacity} change={change}/>:
      tab==="Layer styles"?<Styles track={track} change={change}/>:<>
        <div className="layer-box">
          {track.box.map((v,i)=>{
            const text=tr(["X","Y","Width","Height"][i]);
            return <label key={i}><span>{text}</span>
              <input type="number" aria-label={text} key={v} defaultValue={Number(v.toFixed(2))}
                min={i<2?-1600:1} max={i<2?1600:1920}
                onKeyDown={e=>{
                  if(e.key==="Escape")e.currentTarget.value=String(v);
                  if(e.key==="Enter" || e.key==="Escape")e.currentTarget.blur();
                }}
                onBlur={e=>{
                  const input=e.currentTarget,n=input.valueAsNumber;
                  input.value=String(Number(v.toFixed(2)));
                  if(!Number.isFinite(n) || n===Number(v.toFixed(2)))return;
                  const box=track.box!.slice() as NonNullable<DraftTrack["box"]>;
                  box[i]=Math.max(+input.min,Math.min(+input.max,n));
                  change({...track,box});
                }}/>
            </label>;
          })}
        </div>
        {children}
      </>}
  </>;
}
