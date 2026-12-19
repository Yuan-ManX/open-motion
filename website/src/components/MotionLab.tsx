import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, RotateCcw } from "lucide-react";
import { useCopy } from "@/lib/studio";

const tau = Math.PI * 2;
const palettes = [
  ["#ff5785", "#ffce6d", "#944cff"], ["#2d63ff", "#53f4ff", "#aefff1"],
  ["#ff3313", "#ff9b36", "#ffec9d"], ["#447aff", "#ec91ff", "#6efbff"],
  ["#6529ff", "#ff42ad", "#ffc9ee"], ["#166aff", "#45ffb5", "#a7edff"],
  ["#758fff", "#ffdcc0", "#fc7951"], ["#395aff", "#8ec9ff", "#74fff7"],
  ["#ff9f54", "#ed4d89", "#7e5cff"],
];

function paint(ctx: CanvasRenderingContext2D, mode: number, t: number, power: number) {
  ctx.setTransform(2, 0, 0, 2, 360, 240);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#060609";
  ctx.fillRect(-180, -120, 360, 240);
  ctx.globalCompositeOperation = "lighter";
  const gradient = ctx.createLinearGradient(-110, -70, 110, 70);
  palettes[mode].forEach((color, i) => gradient.addColorStop(i / 2, color));
  ctx.strokeStyle = gradient;
  ctx.fillStyle = gradient;
  ctx.lineWidth = .8;
  if (mode === 6) {
    for (let i = 0; i < 520; i++) {
      const angle = i * 2.39996 + t * .07;
      const z = (i * .618 + t * .35) % 1;
      const distance = 7 + 215 * z ** 3;
      const tail = distance * (1 - power * z * .21);
      ctx.globalAlpha = z;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * tail, Math.sin(angle) * tail);
      ctx.lineTo(Math.cos(angle) * distance, Math.sin(angle) * distance);
      ctx.stroke();
    }
    return;
  }
  if (mode === 7) {
    ctx.rotate(.45);
    for (let i = 1; i < 52; i++) {
      const latitude = Math.PI * i / 52;
      const r = 92 * Math.sin(latitude);
      ctx.globalAlpha = .65;
      ctx.beginPath();
      ctx.ellipse(0, 86 * Math.cos(latitude), r, r * .34, .16 * power * Math.sin(t + i / 6), 0, tau);
      ctx.stroke();
    }
    return;
  }
  if (mode === 8) {
    for (let i = 0; i < 62; i++) {
      ctx.rotate(.025 * power + .014 * Math.sin(t));
      ctx.globalAlpha = .42;
      ctx.beginPath();
      const radius = 112 - i * 1.48;
      for (let j = 0; j < 3; j++) {
        const a = tau * j / 3 + t * .32;
        ctx.lineTo(radius * Math.cos(a), radius * Math.sin(a));
      }
      ctx.closePath();
      ctx.stroke();
    }
    return;
  }
  if (mode === 1 || mode === 5) {
    for (let row = 0; row < 32; row++) {
      const z = row / 32;
      ctx.globalAlpha = .15 + .65 * z;
      ctx.beginPath();
      for (let x = -184; x <= 184; x += mode === 1 ? 5 : 3) {
        const wave = Math.sin(x / 49 + t + z * 4) * 31 + Math.cos(x / 25 - t + z * 3) * 18;
        const y = (z - .5) * 95 + wave * power;
        if (mode === 1) ctx.fillRect(x, y, .6 + z, .6 + z);
        else ctx.lineTo(x, y + 19 * Math.sin(z * 4 + x / 40));
      }
      ctx.stroke();
    }
    return;
  }
  for (let i = 0; i < 96; i++) {
    const u = i / 96;
    const a = u * tau + t;
    ctx.globalAlpha = .16 + .58 * u;
    ctx.beginPath();
    if (mode === 0) {
      ctx.ellipse(53 * Math.cos(a), 41 * Math.sin(a), 55, 13 + 19 * power, a * 1.5 + t, 0, tau);
    } else if (mode === 2) {
      for (let j = 0; j <= 200; j++) {
        const angle = j * tau / 200;
        const turbulence = Math.sin(angle * 7 + t + u * 5) + .6 * Math.cos(angle * 13 - t * 2 + u * 9);
        const radius = 58 + u * 19 + power * 13 * turbulence;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
    } else if (mode === 3) {
      ctx.ellipse(240 * u - 120, 30 * Math.sin(2 * a) * power, 16, 54, .65 * Math.cos(a * 2), 0, tau);
    } else {
      ctx.translate(85 * Math.sin(t + u * 2), 50 * Math.cos(2 * t + u * 4));
      ctx.rotate(t + u * power * 2);
      ctx.roundRect(-39, -39, 78, 78, 13);
      ctx.setTransform(2, 0, 0, 2, 360, 240);
    }
    ctx.stroke();
  }
}

export function MotionLab() {
  const text = useCopy();
  const grid = useRef<HTMLDivElement>(null);
  const clock = useRef(1);
  const lastStudy = useRef<HTMLButtonElement | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setFocus(null);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const step = (delta: number) => setFocus(index => index === null ? null : (index + delta + text.effects.length) % text.effects.length);
  useEffect(() => {
    if (focus === null) {
      lastStudy.current?.scrollIntoView({block:"nearest"});
      return;
    }
    const active = grid.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    lastStudy.current = active ?? null;
    active?.focus({preventScroll: true});
    grid.current?.scrollIntoView({block: "nearest"});
  }, [focus]);
  const [speed, setSpeed] = useState(1);
  const [power, setPower] = useState(1);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const contexts = Array.from(grid.current!.querySelectorAll("canvas"), canvas => canvas.getContext("2d"));
    let frame = 0;
    let last = 0;
    function render(now: number) {
      if (!last || now - last >= 33) {
        if (last && now > last) clock.current += Math.min(100, now - last) * speed / 1000;
        last = now;
        contexts.forEach((ctx, i) => { if (ctx && (focus === null || focus === i)) paint(ctx, i, clock.current, power); });
      }
      if (playing) frame = requestAnimationFrame(render);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) render(0);
    });
    observer.observe(grid.current!);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [speed, power, playing, focus]);
  return <section id="lab" className="max-w-6xl mx-auto px-5 pt-20 pb-28 scroll-mt-14">
    <h2 className="font-display text-4xl md:text-5xl tracking-tight">{text.lab}</h2>
    <div className="lab-controls flex flex-wrap items-center gap-5 my-8 text-sm">
      <button className="bg-paper text-ink p-3 rounded-full" aria-label={playing ? text.pause : text.play} onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={16}/> : <Play size={16}/>}
      </button>
      <label className="flex gap-3 items-center">{text.speed}<input type="range" min=".25" max="2" step=".05" value={speed} onChange={e => setSpeed(+e.target.value)}/>{speed.toFixed(2)}×</label>
      <label className="flex gap-3 items-center">{text.intensity}<input type="range" min=".2" max="1.4" step=".01" value={power} onChange={e => setPower(+e.target.value)}/>{Math.round(power * 100)}%</label>
      <button className="flex items-center gap-2" onClick={() => {setSpeed(1); setPower(1);}}><RotateCcw size={15}/>{text.reset}</button>
    </div>
    {focus !== null && <div className="lab-navigation">
      <button aria-label={text.effects[(focus+text.effects.length-1)%text.effects.length]} onClick={() => step(-1)}><ChevronLeft size={18}/></button>
      <span aria-live="polite">{focus+1} / {text.effects.length}　{text.effects[focus]}</span>
      <button aria-label={text.effects[(focus+1)%text.effects.length]} onClick={() => step(1)}><ChevronRight size={18}/></button>
    </div>}
    <div ref={grid} onKeyDown={event => {
      if (focus === null || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }} className="lab-grid grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {text.effects.map((name, i) => <figure key={i} hidden={focus !== null && focus !== i}
        className={`overflow-hidden border border-edge rounded-2xl bg-ink2 ${focus === i ? "col-span-full" : i % 3 === 0 ? "lg:col-span-2" : ""}`}>
        <button className="relative block w-full group" aria-label={(focus === i ? text.exit : text.expand) + " " + name}
          aria-pressed={focus === i} onClick={() => setFocus(focus === i ? null : i)}>
          <span className="absolute top-4 right-4 rounded-full bg-black/50 p-2 text-white/80">
            {focus === i ? <Minimize2 size={18}/> : <Maximize2 size={18}/>}
          </span>
        <canvas width="720" height="480" className={`w-full block object-contain bg-[#060609] ${focus === i ? "max-h-[65vh]" : "lg:h-[255px]"}`} aria-label={name}/>
        </button>
        <figcaption className="px-5 py-4 text-sm tracking-wide border-t border-white/5">{name}</figcaption>
      </figure>)}
    </div>
  </section>;
}
