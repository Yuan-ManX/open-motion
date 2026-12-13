import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef } from "./helper.js";

// Pendulum: a weighted bob swings on an arc from a fixed pivot with a
// realistic ease-in-out rhythm and a moving shadow — a physics-based emphasis.
export const pendulumTemplate: TemplateDef = {
  id: "tpl-pendulum",
  name: "Pendulum",
  category: "emphasis",
  description:
    "A weighted bob swings on a smooth arc from a fixed pivot with a natural ease-in-out rhythm and a ground shadow that tracks the motion — a physics-based emphasis conveying steady momentum.",
  tags: ["emphasis", "pendulum", "physics", "swing", "arc", "momentum", "rhythm", "bob", "shadow", "clockwork"],
  build: () => [
    // Fixed pivot mount
    draft("Pendulum Pivot", {
      durationMs: 800,
      easing: easingPreset("ease-out"),
      iterationCount: 1,
      keyframes: [
        kf(0, { opacity: 0, scale: 0.5 }),
        kf(1, { opacity: 1, scale: 1 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "18px",
        height: "18px",
        background: "radial-gradient(circle at 35% 30%, #9ca3af 0%, #374151 80%)",
        borderRadius: "50%",
        position: "absolute",
        left: "50%",
        top: "14%",
        transform: "translate(-50%, -50%)",
        boxShadow: "0 2px 6px rgba(0,0,0,0.4)",
        zIndex: "3",
      },
    }),
    // Swinging rod + bob assembly (rotates around the top pivot)
    draft("Pendulum Arm", {
      durationMs: 1800,
      easing: easingPreset("ease-in-out"),
      iterationCount: "infinite",
      direction: "alternate",
      keyframes: [
        kf(0, { rotate: -38 }),
        kf(1, { rotate: 38 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "4px",
        height: "110px",
        background: "linear-gradient(180deg, #6b7280 0%, #374151 100%)",
        position: "absolute",
        left: "50%",
        top: "14%",
        transformOrigin: "center top",
        transform: "translateX(-50%)",
        borderRadius: "2px",
        zIndex: "2",
      },
    }),
    // The bob — swings because it is a child-like layer anchored at the rod tip.
    // We replicate the same rotate on the bob with matching timing.
    draft("Pendulum Bob", {
      durationMs: 1800,
      easing: easingPreset("ease-in-out"),
      iterationCount: "infinite",
      direction: "alternate",
      keyframes: [
        kf(0, { rotate: -38 }),
        kf(1, { rotate: 38 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "32px",
        height: "32px",
        background: "radial-gradient(circle at 35% 30%, #fca5a5 0%, #dc2626 60%, #7f1d1d 100%)",
        borderRadius: "50%",
        position: "absolute",
        left: "50%",
        top: "14%",
        transformOrigin: "center -96px",
        transform: "translateX(-50%)",
        boxShadow: "inset -3px -3px 8px rgba(0,0,0,0.4), 0 4px 12px rgba(220,38,38,0.4)",
        zIndex: "3",
      },
    }),
    // Ground shadow that tracks the swing horizontally
    draft("Pendulum Shadow", {
      durationMs: 1800,
      easing: easingPreset("ease-in-out"),
      iterationCount: "infinite",
      direction: "alternate",
      keyframes: [
        kf(0, { opacity: 0.45, scaleX: 1, translateX: -66 }),
        kf(1, { opacity: 0.45, scaleX: 1, translateX: 66 }),
      ],
      style: {
        _content: "",
        _tag: "div",
        width: "40px",
        height: "10px",
        background: "radial-gradient(ellipse, rgba(0,0,0,0.5) 0%, transparent 70%)",
        borderRadius: "50%",
        position: "absolute",
        left: "50%",
        top: "82%",
        transform: "translateX(-50%)",
        filter: "blur(2px)",
        zIndex: "1",
      },
    }),
  ],
};
