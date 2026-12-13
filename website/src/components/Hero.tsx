import { useEffect, useRef, useState } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { studio, repository, useCopy } from "@/lib/studio";

function KineticBloom() {
  const text = useCopy();
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const motion = useRef({ x: 0, y: 0, folds: 5 });
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [folds, setFolds] = useState(5);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d");
    if (!context) return;
    const ctx = context;
    let frame = 0;
    let last = 0;
    function draw(now: number) {
      if (last && playing) phase.current += Math.min(50, now - last) / 2300;
      last = now;
      const pose = motion.current;
      const ease = playing ? .075 : 1;
      pose.x += (pointer.current.x - pose.x) * ease;
      pose.y += (pointer.current.y - pose.y) * ease;
      pose.folds += (folds - pose.folds) * ease;
      const t = phase.current + pose.x * .9;
      ctx.setTransform(2, 0, 0, 2, 600, 600);
      ctx.clearRect(-300, -300, 600, 600);
      ctx.translate(pose.x * 17, pose.y * 17);
      ctx.rotate(pose.x * .28 + pose.y * .16);
      ctx.globalCompositeOperation = "lighter";
      const ink = ctx.createLinearGradient(-210, -190, 180, 220);
      ink.addColorStop(0, "#ffddb1");
      ink.addColorStop(.36, "#ff7040");
      ink.addColorStop(.68, "#ed3122");
      ink.addColorStop(1, "#99204c");
      ctx.strokeStyle = ink;
      ctx.lineWidth = .85;
      // Sweep a family of closed curves around the same moving center.
      for (let i = 0; i < 104; i++) {
        const u = i / 103;
        ctx.globalAlpha = .28 + .35 * Math.pow(Math.cos(u * Math.PI * 3), 8);
        ctx.beginPath();
        for (let j = 0; j <= 360; j++) {
          const a = j * Math.PI / 180;
          const low = Math.floor(pose.folds);
          const blend = pose.folds - low;
          const angle = low * a + 2.9 * u + t;
          const ripple = Math.sin(angle) * (1 - blend) + Math.sin(angle + a) * blend;
          const radius = 116 + 70 * u + (56 + pose.y * 13) * ripple + 29 * Math.cos(3 * a - t + u * 4);
          const theta = a + .6 * u + .24 * Math.sin(2 * a + t + u * 5);
          ctx.lineTo(radius * Math.cos(theta), radius * Math.sin(theta));
        }
        ctx.closePath();
        ctx.stroke();
      }
      if (playing) frame = requestAnimationFrame(draw);
    }
    draw(0);
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && playing) frame = requestAnimationFrame(draw);
    });
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [playing, folds]);

  return <div className="relative">
    <canvas ref={canvas} width={1200} height={1200} className="w-full touch-pan-y" aria-hidden="true"
      onPointerMove={event => {
        if (!playing) return;
        const rect = event.currentTarget.getBoundingClientRect();
        pointer.current = {
          x: 2 * (event.clientX - rect.left) / rect.width - 1,
          y: 2 * (event.clientY - rect.top) / rect.height - 1,
        };
      }}
      onPointerLeave={() => { pointer.current = { x: 0, y: 0 }; }} />
    <div className="flex items-center justify-center gap-4 font-mono text-xs text-paper">
      <button className="p-3 rounded-full border border-edge2" aria-label={playing ? text.pause : text.play} onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={15}/> : <Play size={15}/>}
      </button>
      <label className="flex items-center gap-3">{text.folds}
        <input type="range" min="2" max="9" value={folds} onChange={event => setFolds(Number(event.target.value))} className="accent-[#ff7956] w-28"/>
        {folds}
      </label>
    </div>
  </div>;
}

export function Hero() {
  const text = useCopy();
  return <section className="max-w-6xl mx-auto px-6 pt-8 pb-16 md:pt-6 md:pb-24 grid md:grid-cols-2 items-center gap-5">
    <div className="relative z-10">

      <h1 className="font-display font-semibold tracking-[-.065em] text-[clamp(2rem,10.7vw,4rem)] leading-[1.1] md:text-[min(6.4vw,5rem)] mt-6">
        {text.title[0]}<br/>{text.title[1]}<br/><em className="font-serif font-normal text-[#ff8059]">{text.title[2]}</em>
      </h1>
      <p className="text-lg leading-relaxed max-w-md text-[#bab8b4] mt-7">{text.intro}</p>
      <div className="flex flex-wrap items-center gap-6 mt-8 text-sm font-semibold">
        <a href={studio || repository} className="inline-flex gap-3 items-center rounded-full px-6 py-3.5 bg-paper text-ink hover:bg-[#ffab87]">{studio ? text.open : "GitHub"}<ArrowRight size={17}/></a>
        <a href="#studio" className="hover:text-[#ff956c]">{text.explore} ↓</a>
      </div>
    </div>
    <KineticBloom/>
  </section>;
}
