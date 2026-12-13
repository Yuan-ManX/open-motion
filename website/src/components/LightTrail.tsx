import { useEffect, useRef } from "react";

export function LightTrail() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current!;
    const ctx = surface.getContext("2d");
    if (!ctx) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const points: { x: number; y: number; time: number }[] = [];
    let frame = 0;
    function resize() {
      surface.width = innerWidth;
      surface.height = innerHeight;
      points.length = 0;
    }
    function draw(now: number) {
      ctx!.clearRect(0, 0, surface.width, surface.height);
      while (points.length && now - points[0].time > 360) points.shift();
      frame = 0;
      if (!points.length || reduced.matches) return;
      const head = points[points.length - 1];
      const glow = ctx!.createRadialGradient(head.x, head.y, 0, head.x, head.y, 115);
      glow.addColorStop(0, "#ff713832");
      glow.addColorStop(1, "#ff713800");
      ctx!.globalAlpha = Math.max(0, 1 - (now - head.time) / 360);
      ctx!.fillStyle = glow;
      ctx!.fillRect(head.x - 115, head.y - 115, 230, 230);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const life = 1 - (now - b.time) / 360;
        ctx!.globalAlpha = life * .85;
        ctx!.lineWidth = 1.8 * life;
        ctx!.strokeStyle = life > .75 ? "#ffe2b6" : "#ff754d";
        ctx!.beginPath();
        ctx!.moveTo(a.x, a.y);
        ctx!.lineTo(b.x, b.y);
        ctx!.stroke();
      }
      frame = requestAnimationFrame(draw);
    }
    function move(event: PointerEvent) {
      if (reduced.matches || event.pointerType !== "mouse") return;
      points.push({ x: event.clientX, y: event.clientY, time: performance.now() });
      if (!frame) frame = requestAnimationFrame(draw);
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
    };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="fixed inset-0 pointer-events-none z-[60] mix-blend-screen"/>;
}
