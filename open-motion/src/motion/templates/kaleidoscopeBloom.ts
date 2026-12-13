import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef } from "./helper.js";

// Kaleidoscope Bloom: six mirrored petals rotate around a center and bloom
// outward in a symmetrical radial pattern — a hypnotic emphasis effect.
export const kaleidoscopeBloomTemplate: TemplateDef = {
  id: "tpl-kaleidoscope-bloom",
  name: "Kaleidoscope Bloom",
  category: "emphasis",
  description:
    "Six mirrored petals rotate around a luminous center and bloom outward in perfect radial symmetry — a hypnotic, colorful emphasis that conveys infinite pattern and wonder.",
  tags: ["emphasis", "kaleidoscope", "mirror", "radial", "symmetry", "bloom", "spiral", "hypnotic", "colorful"],
  build: () => [
    // Central glowing hub
    draft("Kaleidoscope Hub", {
      durationMs: 1400,
      easing: easingPreset("back"),
      iterationCount: 1,
      keyframes: [
        kf(0, { opacity: 0, scale: 0.2 }),
        kf(0.6, { opacity: 1, scale: 1.15 }),
        kf(1, { opacity: 1, scale: 1 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "40px",
        height: "40px",
        background: "radial-gradient(circle, #fff 0%, #fbbf24 40%, transparent 70%)",
        borderRadius: "50%",
        position: "absolute",
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        boxShadow: "0 0 30px rgba(251,191,36,0.7)",
        zIndex: "2",
      },
    }),
    // Six mirrored petals, each rotated 60deg apart
    ...Array.from({ length: 6 }, (_, i) =>
      draft(`Petal ${i + 1}`, {
        durationMs: 1300,
        delayMs: 100 + i * 90,
        easing: easingPreset("ease-out-cubic"),
        iterationCount: "infinite",
        direction: "alternate",
        keyframes: [
          kf(0, { opacity: 0, scale: 0.3, rotate: i * 60 }),
          kf(0.5, { opacity: 0.9, scale: 1, rotate: i * 60 + 15 }),
          kf(1, { opacity: 0.7, scale: 0.95, rotate: i * 60 + 30 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "60px",
          height: "110px",
          background: `linear-gradient(180deg, ${["#f472b6", "#a78bfa", "#60a5fa", "#34d399", "#fbbf24", "#fb7185"][i]} 0%, transparent 100%)`,
          borderRadius: "50% 50% 0 0 / 60% 60% 0 0",
          position: "absolute",
          left: "50%",
          top: "50%",
          transformOrigin: "center bottom",
          transform: `translate(-50%, -100%) rotate(${i * 60}deg)`,
          filter: "blur(0.3px)",
        },
      }),
    ),
    // Outer rotating ring of light
    draft("Kaleidoscope Ring", {
      durationMs: 8000,
      easing: easingPreset("linear"),
      iterationCount: "infinite",
      keyframes: [
        kf(0, { rotate: 0, opacity: 0.4 }),
        kf(1, { rotate: 360, opacity: 0.4 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "180px",
        height: "180px",
        background: "conic-gradient(from 0deg, transparent, #c084fc, transparent, #22d3ee, transparent, #f472b6, transparent)",
        borderRadius: "50%",
        position: "absolute",
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        filter: "blur(6px)",
        opacity: "0.5",
      },
    }),
  ],
};
