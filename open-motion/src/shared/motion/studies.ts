import type { DraftTrack, MotionDraft, Pose } from "./draft.js";

export const studies = ["Orbit", "Pulse", "Eclipse", "Bloom"] as const;
type Study = typeof studies[number];

const still: Pose[] = [[0,0,0,1,0,1],[100,0,0,1,0,1]];
const typeIn: Pose[] = [[0,0,22,.97,0,0],[22,0,0,1,0,1],[85,0,0,1,0,1],[100,0,0,1,0,1]];

export const studyColors = {Orbit:"#ff7946",Pulse:"#b5fc6e",Eclipse:"#718cff",Bloom:"#66f4de"};

export function study(name: Study, title: string = name, tint?: string, context:"sample"|"scene"="sample"): MotionDraft {
  const tracks: DraftTrack[] = [];
  const color = tint ?? studyColors[name];
  const layer = (kind: DraftTrack["kind"], label: string, box: DraftTrack["box"], fill: string,
    frames: Pose[], accent?: string) => tracks.push({name:label, kind, box, color:fill, accent, frames, ease:"ease-in-out"});
  const text = (label: string, x: number, y: number, size: number, fill: string, frames = still) => {
    tracks.push({name:label, text:label, kind:"text", box:[x,y,640-x,size*1.22], color:fill,
      font:size, weight:size>30 ? 800 : 600, frames, ease:"ease-out-cubic"});
  };
  layer("panel","Backdrop",[0,0,640,360],"#080910",still,name==="Orbit" ? "#20100f" : "#121425");
  layer("glow","Atmosphere",[134,-156,662,688],color,
    [[0,-42,0,.9,0,.14],[50,54,12,1.3,0,.32],[100,-42,0,.9,0,.14]]);
  if (name === "Orbit") {
    // A stack of tilted luminous ellipses expands through the focal plane.
    for (let i=0; i<20; i++) {
      const k = i/19;
      const a = -53 + k*98;
      layer("ring",`Orbit ${i+1}`,[338+k*72,39+k*10,152-k*26,281-k*21],
        i%4 === 0 ? "#ffddba" : color,
        [[0,0,0,.91,a,.64],[39,-4,0,1.06,a+42,.98],[72,20,3,1.03,a+117,.84],[100,0,0,.91,a+180,.64]],
        i%3 === 0 ? "#fff0cf" : "#c94a2c");
    }
    layer("orb","Satellite",[487,70,22,22],"#ffe3ac",
      [[0,-70,-27,.6,0,.8],[32,39,18,1.25,45,1],[58,46,155,1,100,1],[82,-108,147,.65,150,.6],[100,-70,-27,.6,180,.8]],color);
  } else if(name==="Bloom"){
    tracks.push({
      kind:"ring",name:"Petals",box:[422,76,68,208],color,accent:"#9891ff",blend:"screen",ease:"ease-in-out",
      repeat:{layout:"radial",count:24,radius:63,twist:0,endColor:"#fb87de",spread:0},
      frames:[[0,0,0,.62,-28,.56],[38,0,0,1,42,1],[73,0,0,.88,119,.9],[100,0,0,.62,152,.56]],
    },{
      kind:"bar",name:"Filaments",box:[455,163,2,34],color:"#fffadc",accent:color,blend:"screen",ease:"smooth",
      repeat:{layout:"radial",count:24,radius:40,spread:24,endColor:"#ff7ee2"},
      finish:{glow:{color,opacity:76,blur:3}},
      frames:[[0,0,0,.26,0,.52],[40,0,0,1.7,38,1],[100,0,0,.26,180,.52]],
    });
    layer("orb","Pearl",[441,165,30,30],"#faffdf",[[0,0,0,.7,0,1],[50,0,0,1.14,90,1],[100,0,0,.7,0,1]],color);
  } else if (name === "Pulse") {
    for(let i=0;i<23;i++){
      const phases: Pose[] = Array.from({length:9},(_,j)=>{
        const v = .56+.42*Math.sin(j*Math.PI/4 - i*.49);
        return [j*12.5,0,0,v,0,.56+.44*v];
      });
      layer("bar",`Wave ${i+1}`,[315+i*12,50,10,260],color,phases,i%2 ? "#55cec7" : "#f7ffb0");
    }
  } else {
    layer("orb","Primary",[317,40,280,280],color,[[0,0,0,.89,0,1],[55,0,0,1,65,1],[100,0,0,.89,0,1]],"#291856");
    layer("orb","Shadow",[325,45,272,272],"#16152a",[[0,112,-12,1,0,1],[48,-3,1,.97,0,1],[100,-95,26,1,0,1]],"#06060f");
    for (let i=0;i<6;i++) layer("ring",`Orbit ${i+1}`,[267,145-i*4,365,75+i*8],color,
      [[0,0,0,1,-19-i,.45],[55,0,0,1,9+i*3,.92],[100,0,0,1,-19-i,.45]],"#e3eaff");
  }
  if(context==="sample"){
    text("O P E N M O T I O N",36,35,9,"#fff5ed");
    text("0"+(studies.indexOf(name)+1)+"   /   0"+studies.length,540,35,10,"#fff5ed");
    text("MOTION STUDY",36,108,10,color,typeIn);
  }
  const units = Array.from(title).reduce((n,c)=>n+(/[^\x00-\x7F]/.test(c) ? 1 : .59),0);
  text(title,32,126,Math.min(96,275/units),"#fff5ed",typeIn);
  layer("bar","Accent",[36,272,94,3],color,[[0,-26,0,.1,0,0],[25,0,0,1,0,1],[100,0,0,1,0,1]],"#fff2cb");
  if(context==="sample")text(name==="Orbit" ? "KINETIC TYPE" : name==="Pulse" ? "WAVE STUDY" : name==="Bloom" ? "RADIAL FORMS" : "LIGHT & SHADOW",36,307,9,"#eee2d8");
  return {title, durationMs:4000, tracks};
}
