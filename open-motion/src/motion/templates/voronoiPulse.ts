import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef } from "./helper.js";

// Voronoi Pulse: organic cell-like blobs morph their borders and pulse in a
// slow asynchronous rhythm, evoking living tissue or cellular division.
export const voronoiPulseTemplate: TemplateDef = {
  id: "tpl-voronoi-pulse",
  name: "Voronoi Pulse",
  category: "transition",
  description:
    "Organic cell-like blobs morph their irregular borders and pulse in a slow asynchronous rhythm — a living, biological transition evoking cellular tissue and gentle division.",
  tags: ["transition", "voronoi", "cell", "pulse", "organic", "morph", "biological", "tissue", "blob", "division"],
  build: () => {
    // Six organic cells, each with a unique border-radius, position, color,
    // and pulse phase so the field feels alive and asynchronous.
    const cells: Array<{
      label: string;
      x: string;
      y: string;
      size: number;
      color: string;
      radius: string;
      delay: number;
    }> = [
      { label: "Cell A", x: "28%", y: "35%", size: 70, color: "#a7f3d0", radius: "63% 37% 54% 46% / 55% 48% 52% 45%", delay: 0 },
      { label: "Cell B", x: "62%", y: "30%", size: 58, color: "#bae6fd", radius: "42% 58% 39% 61% / 63% 41% 59% 37%", delay: 350 },
      { label: "Cell C", x: "45%", y: "60%", size: 80, color: "#ddd6fe", radius: "56% 44% 60% 40% / 47% 53% 47% 53%", delay: 700 },
      { label: "Cell D", x: "78%", y: "62%", size: 52, color: "#fbcfe8", radius: "38% 62% 49% 51% / 58% 39% 61% 42%", delay: 1050 },
      { label: "Cell E", x: "18%", y: "68%", size: 64, color: "#fef08a", radius: "61% 39% 44% 56% / 40% 56% 44% 60%", delay: 1400 },
      { label: "Cell F", x: "55%", y: "82%", size: 46, color: "#bbf7d0", radius: "47% 53% 58% 42% / 61% 44% 56% 39%", delay: 1750 },
    ];
    const layers = cells.map((c) =>
      draft(c.label, {
        durationMs: 3000,
        delayMs: c.delay,
        easing: easingPreset("ease-in-out"),
        iterationCount: "infinite",
        direction: "alternate",
        keyframes: [
          kf(0, { opacity: 0.55, scale: 0.92, borderRadius: c.radius }),
          kf(1, { opacity: 0.95, scale: 1.12, borderRadius: "50%" }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: `${c.size}px`,
          height: `${c.size}px`,
          background: `radial-gradient(circle at 30% 25%, ${c.color} 0%, rgba(255,255,255,0.08) 70%, transparent 100%)`,
          border: "1.5px solid rgba(255,255,255,0.35)",
          position: "absolute",
          left: c.x,
          top: c.y,
          transform: "translate(-50%, -50%)",
          boxShadow: "inset 0 0 12px rgba(255,255,255,0.25)",
        },
      }),
    );

    // A thin dividing membrane that sweeps vertically, suggesting mitosis
    const membrane = draft("Division Membrane", {
      durationMs: 3200,
      easing: easingPreset("ease-in-out"),
      iterationCount: "infinite",
      direction: "alternate",
      keyframes: [
        kf(0, { opacity: 0, scaleY: 0.2, translateY: -30 }),
        kf(0.5, { opacity: 0.8, scaleY: 1, translateY: 0 }),
        kf(1, { opacity: 0.3, scaleY: 0.6, translateY: 30 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "1px",
        height: "70%",
        background: "linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.7) 50%, transparent 100%)",
        position: "absolute",
        left: "50%",
        top: "15%",
        transform: "translateX(-50%)",
        boxShadow: "0 0 8px rgba(255,255,255,0.5)",
      },
    });

    return [
      // Deep backdrop for contrast
      draft("Cell Field", {
        durationMs: 4000,
        easing: easingPreset("ease-in-out"),
        iterationCount: "infinite",
        direction: "alternate",
        keyframes: [
          kf(0, { opacity: 0.9 }),
          kf(1, { opacity: 1 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "100%",
          height: "100%",
          background: "radial-gradient(circle at 50% 40%, #1e3a5f 0%, #0f1f3a 70%, #0a1628 100%)",
          position: "absolute",
          inset: "0",
          borderRadius: "12px",
        },
      }),
      ...layers,
      membrane,
    ];
  },
};
