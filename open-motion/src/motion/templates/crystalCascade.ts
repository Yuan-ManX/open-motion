import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef } from "./helper.js";

// Crystal cascade: faceted shards drop and lock into a staggered vertical
// stack, each one snapping into place with a crystalline chime feel.
export const crystalCascadeTemplate: TemplateDef = {
  id: "tpl-crystal-cascade",
  name: "Crystal Cascade",
  category: "entrance",
  description: "Faceted crystal shards drop in sequence and lock into a staggered vertical stack, each snapping into place with a crystalline precision — a structured, layered reveal.",
  tags: ["entrance", "crystal", "cascade", "stack", "stagger", "faceted", "layered"],
  build: () => [
    draft("Shard One", {
      durationMs: 900,
      delayMs: 0,
      easing: easingPreset("ease-out-cubic"),
      iterationCount: 1,
      keyframes: [
        kf(0, { opacity: 0, translateY: -80, rotate: -15, scale: 0.6 }),
        kf(0.7, { opacity: 1, translateY: 6, rotate: 2, scale: 1.03 }),
        kf(1, { opacity: 1, translateY: 0, rotate: 0, scale: 1 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "120px",
        height: "40px",
        clipPath: "polygon(10% 0, 100% 0, 90% 100%, 0 100%)",
        background: "linear-gradient(135deg, #A5F3FC 0%, #22D3EE 50%, #0891B2 100%)",
        boxShadow: "0 4px 16px rgba(34,211,238,0.4)",
      },
    }),
    draft("Shard Two", {
      durationMs: 900,
      delayMs: 120,
      easing: easingPreset("ease-out-cubic"),
      iterationCount: 1,
      keyframes: [
        kf(0, { opacity: 0, translateY: -80, rotate: 12, scale: 0.6 }),
        kf(0.7, { opacity: 1, translateY: 6, rotate: -2, scale: 1.03 }),
        kf(1, { opacity: 1, translateY: 0, rotate: 0, scale: 1 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "140px",
        height: "40px",
        clipPath: "polygon(0 0, 90% 0, 100% 100%, 10% 100%)",
        background: "linear-gradient(135deg, #C7D2FE 0%, #818CF8 50%, #4F46E5 100%)",
        boxShadow: "0 4px 16px rgba(129,140,248,0.4)",
      },
    }),
    draft("Shard Three", {
      durationMs: 900,
      delayMs: 240,
      easing: easingPreset("ease-out-cubic"),
      iterationCount: 1,
      keyframes: [
        kf(0, { opacity: 0, translateY: -80, rotate: -10, scale: 0.6 }),
        kf(0.7, { opacity: 1, translateY: 6, rotate: 2, scale: 1.03 }),
        kf(1, { opacity: 1, translateY: 0, rotate: 0, scale: 1 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "110px",
        height: "40px",
        clipPath: "polygon(15% 0, 100% 0, 85% 100%, 0 100%)",
        background: "linear-gradient(135deg, #FBCFE8 0%, #F472B6 50%, #DB2777 100%)",
        boxShadow: "0 4px 16px rgba(244,114,182,0.4)",
      },
    }),
  ],
};
