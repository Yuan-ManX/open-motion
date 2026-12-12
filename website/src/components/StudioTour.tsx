import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Pause, Play, Sparkles, StepBack, StepForward, Maximize, Minimize, RotateCcw } from "lucide-react";
import { studio, useCopy } from "@/lib/studio";

// Landmark frames for the title fade, ring orbit and grain envelope.
const landmarks = [[0, 15, 165, 180], [0, 45, 90, 135, 180], [0, 46, 134, 180]];
const dust = Array.from({ length: 1700 }, (_, i) => [
  (Math.sin(i * 324.13) * 4182) % 500, (Math.cos(i * 42.7) * 3219) % 240,
]);

function renderPoster(ctx: CanvasRenderingContext2D, phase: number, layers: boolean[]) {
  ctx.shadowBlur = 0;
  const beat = Math.sin(Math.PI * phase);
  ctx.setTransform(1.5, 0, 0, 1.5, 750, 360);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  const sky = ctx.createLinearGradient(-480, -200, 470, 230);
  sky.addColorStop(0, "#020714");
  sky.addColorStop(.46, "#1b1624");
  sky.addColorStop(1, "#03040b");
  ctx.fillStyle = sky;
  ctx.fillRect(-500, -240, 1000, 480);
  if (layers[2]) {
    ctx.fillStyle = "#ffe9cc";
    for (let i = 0; i < dust.length; i++) {
      const [x, y] = dust[i];
      const depth = 1 + beat * (i % 11) / 18;
      ctx.globalAlpha = (.12 + .65 * (i % 13) / 13) * beat;
      ctx.fillRect(x * depth, y * depth, depth, depth);
    }
  }
  if (layers[1]) {
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(-.17 + .12 * Math.sin(phase * Math.PI * 2));
    const radius = 65 + beat * 66;
    const halo = ctx.createRadialGradient(0, 0, radius - 3, 0, 0, radius * 2.9);
    halo.addColorStop(0, "#ffffdc");
    halo.addColorStop(.022, "#ffb675");
    halo.addColorStop(.11, "#dc532580");
    halo.addColorStop(.45, "#81496c33");
    halo.addColorStop(1, "#24173800");
    ctx.globalAlpha = 1;
    ctx.fillStyle = halo;
    ctx.fillRect(-500, -350, 1000, 700);
    const ring = ctx.createLinearGradient(-430, 0, 430, 0);
    ring.addColorStop(0, "#396bbd00");
    ring.addColorStop(.24, "#9cbfff");
    ring.addColorStop(.45, "#fff1b5");
    ring.addColorStop(.69, "#ff7431");
    ring.addColorStop(1, "#ff451000");
    ctx.strokeStyle = ring;
    for (const front of [false, true]) {
      if (front) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#05050b";
        ctx.beginPath();
        ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 128; i++) {
        const r = radius * 1.12 + i * 2.5;
        ctx.globalAlpha = (.12 + .64 * Math.pow(Math.cos(i * .14 + phase * Math.PI * 2), 8)) * (1 - i / 135);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * .17, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }
  if (layers[0]) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = Math.min(1, beat * 4);
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#fff8ec";
    ctx.font = "500 62px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("E C H O", 0, 165 + 60 * (1 - Math.min(1, beat * 2)) ** 3);
  }
}

export function StudioTour() {
  const text = useCopy();
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [speed, setSpeed] = useState(1);
  function seek(seconds: number) {
    setPlaying(false);
    setTime(Math.max(0, Math.min(6, Math.round(seconds * 30) / 30)));
  }
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const [layers, setLayers] = useState([true, true, true]);
  const [time, setTime] = useState(2.5);
  const currentFrame = Math.min(180, Math.floor(time * 30 + 1e-7));
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) renderPoster(ctx, time / 6, layers);
  }, [layers, time]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = 0;
    function tick(now: number) {
      const dt = Math.min(100, now - last);
      if (dt >= 30) {
        last = now;
        setTime(value => (value + dt * speed / 1000) % 6);
      }
      frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    observer.observe(canvas.current!);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [playing, speed]);
  return <section id="studio" className="max-w-6xl mx-auto px-5 py-14 scroll-mt-16">
    <h2 className="font-display text-4xl md:text-5xl tracking-tight">{text.studio}</h2>
    <p className="mt-4 mb-8 text-paper/70">{text.hint}</p>
    <div ref={player} className="cinema" style={{ "--progress": `${time / 6 * 100}%` } as React.CSSProperties}>

      <div className="flex gap-3 items-center px-5 py-4 text-sm text-paper/80"><Sparkles className="shrink-0 text-[#ff956c]" size={18}/>{text.prompt}</div>
      <canvas ref={canvas} width="1500" height="720" className="block w-full cursor-ew-resize touch-pan-y" aria-label="ECHO"
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setPlaying(false);
        }}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const rect = event.currentTarget.getBoundingClientRect();
          seek(6 * (event.clientX - rect.left) / rect.width);
        }}/>
      <div className="cinema-deck">
        <div className="cinema-transport">
          <button aria-label={text.reset} onClick={() => seek(0)}><RotateCcw size={16}/></button>
          <button aria-label={text.prev} onClick={() => seek((currentFrame - 1) / 30)}><StepBack size={16}/></button>
          <button aria-label={playing ? text.pause : text.play} className="cinema-play" onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}
          </button>
          <button aria-label={text.next} onClick={() => seek((currentFrame + 1) / 30)}><StepForward size={16}/></button>
          <output className="font-mono text-xs text-[#ffad86]">{String(Math.floor(currentFrame / 30)).padStart(2,"0")}:{String(currentFrame % 30).padStart(2,"0")} <span className="text-mist hidden sm:inline"> / 06:00 · 30 fps</span></output>
          <select className="ml-auto bg-ink2 text-xs rounded-lg p-1" aria-label={text.speed} value={speed} onChange={e => setSpeed(+e.target.value)}>
            {[.25,.5,1,1.5,2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
          </select>
          {document.fullscreenEnabled && <button aria-label={full ? text.exit : text.full}
            onClick={() => full ? document.exitFullscreen() : player.current?.requestFullscreen()}>
            {full ? <Minimize size={16}/> : <Maximize size={16}/>}
          </button>}
        </div>
        <div className="cinema-tracks">
          <div className="cinema-labels">
            {text.layers.map((label, i) => <button key={i} aria-pressed={layers[i]} onClick={() => setLayers(layers.map((v,j) => i === j ? !v : v))}>
              {layers[i] ? <Eye size={14}/> : <EyeOff size={14}/>}{label}
            </button>)}
          </div>
          <div className="cinema-rail">
            <div className="flex justify-between font-mono text-[10px] text-mist">{[0,1,2,3,4,5,6].map(s => <span key={s}>{s}s</span>)}</div>
            {layers.map((visible,i) => <div className="cinema-strip" key={i} style={{opacity:visible ? 1 : .18}}>
              {landmarks[i].map(frame => <button key={frame} aria-label={`${text.layers[i]} · ${(frame / 30).toFixed(2)}s`}
                style={{left:`${frame / 180 * 100}%`}} onClick={() => seek(frame / 30)}/>)}
            </div>)}
            <div className="cinema-needle"/>
            <input type="range" aria-label={text.time} min="0" max="6" step="0.03333333333333333" value={time} onChange={e=>seek(+e.target.value)}/>
          </div>
        </div>
      </div>
    </div>
    {studio && <a href={studio + "#demo=bounce"} className="inline-block mt-6 text-[#ff956c]">{text.try} →</a>}
  </section>;
}
