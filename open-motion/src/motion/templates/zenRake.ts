import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef } from "./helper.js";

// Zen Rake: parallel curved rake lines sweep across a sand-toned field in a
// slow, meditative flow — a calming organic transition between states.
export const zenRakeTemplate: TemplateDef = {
  id: "tpl-zen-rake",
  name: "Zen Rake",
  category: "transition",
  description:
    "Parallel curved rake lines sweep slowly across a warm sand-toned field in a meditative flow — a calming, organic transition that evokes a zen garden.",
  tags: ["transition", "zen", "rake", "sand", "garden", "flow", "calm", "meditative", "organic", "japanese"],
  build: () => {
    // Nine rake lines stacked vertically, each sweeping horizontally with a
    // slight wave and staggered phase for an organic, raked-sand feel.
    const lines = Array.from({ length: 9 }, (_, i) => {
      const top = `${8 + i * 10}%`;
      const delay = i * 120;
      return draft(`Rake Line ${i + 1}`, {
        durationMs: 2600,
        delayMs: delay,
        easing: easingPreset("ease-in-out"),
        iterationCount: "infinite",
        direction: "alternate",
        keyframes: [
          kf(0, { opacity: 0.25, translateX: -60 }),
          kf(0.5, { opacity: 0.9, translateX: 20 }),
          kf(1, { opacity: 0.25, translateX: 60 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "120%",
          height: `${2 + (i % 3)}px`,
          background: `linear-gradient(90deg, transparent 0%, rgba(180,140,90,0.55) 30%, rgba(180,140,90,0.7) 50%, rgba(180,140,90,0.55) 70%, transparent 100%)`,
          borderRadius: "50%",
          position: "absolute",
          left: "-10%",
          top,
          transform: `rotate(${(i % 2 === 0 ? 1 : -1) * 0.6}deg)`,
          filter: "blur(0.4px)",
        },
      });
    });

    return [
      // Sand field backdrop
      draft("Sand Field", {
        durationMs: 4000,
        easing: easingPreset("ease-in-out"),
        iterationCount: "infinite",
        direction: "alternate",
        keyframes: [
          kf(0, { opacity: 0.85 }),
          kf(1, { opacity: 1 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "100%",
          height: "100%",
          background: "linear-gradient(160deg, #f5e6d3 0%, #e8d4b8 40%, #d9bf9a 100%)",
          position: "absolute",
          inset: "0",
          borderRadius: "12px",
        },
      }),
      ...lines,
      // A smooth river stone resting in the garden
      draft("Garden Stone", {
        durationMs: 1600,
        delayMs: 400,
        easing: easingPreset("back"),
        iterationCount: 1,
        keyframes: [
          kf(0, { opacity: 0, scale: 0.6, translateY: 20 }),
          kf(1, { opacity: 0.9, scale: 1, translateY: 0 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "36px",
          height: "22px",
          background: "radial-gradient(circle at 35% 30%, #b8a07a 0%, #6b5b45 80%)",
          borderRadius: "50% 45% 48% 52% / 55% 50% 50% 45%",
          position: "absolute",
          left: "50%",
          top: "62%",
          transform: "translate(-50%, -50%)",
          boxShadow: "0 4px 10px rgba(80,60,40,0.35)",
        },
      }),
    ];
  },
};
