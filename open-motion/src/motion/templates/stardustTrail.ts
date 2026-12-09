import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef } from "./helper.js";

// Stardust Trail: luminous particles start offset around the canvas and
// converge inward to the center, igniting a core that reveals the content.
export const stardustTrailTemplate: TemplateDef = {
  id: "tpl-stardust-trail",
  name: "Stardust Trail",
  category: "entrance",
  description:
    "Luminous stardust particles stream inward from every direction and converge at the center, igniting a glowing core that reveals the content — a magical, cosmic entrance effect.",
  tags: ["entrance", "stardust", "particle", "converge", "glow", "cosmic", "sparkle", "magical", "assemble"],
  build: () => {
    // Eight particles, each offset from center by a direction vector (px).
    // Keyframes animate translateX/Y back to 0 so they converge inward.
    const origins: Array<{ label: string; dx: number; dy: number; color: string }> = [
      { label: "N", dx: 0, dy: -130, color: "#60a5fa" },
      { label: "NE", dx: 92, dy: -92, color: "#a78bfa" },
      { label: "E", dx: 130, dy: 0, color: "#f472b6" },
      { label: "SE", dx: 92, dy: 92, color: "#fbbf24" },
      { label: "S", dx: 0, dy: 130, color: "#34d399" },
      { label: "SW", dx: -92, dy: 92, color: "#22d3ee" },
      { label: "W", dx: -130, dy: 0, color: "#818cf8" },
      { label: "NW", dx: -92, dy: -92, color: "#fb7185" },
    ];
    const particles = origins.map((o) =>
      draft(`Stardust ${o.label}`, {
        durationMs: 1100,
        easing: easingPreset("ease-in-cubic"),
        iterationCount: 1,
        keyframes: [
          kf(0, { opacity: 0, scale: 0.4, translateX: o.dx, translateY: o.dy }),
          kf(0.3, { opacity: 1, scale: 1, translateX: o.dx * 0.7, translateY: o.dy * 0.7 }),
          kf(1, { opacity: 0, scale: 0.2, translateX: 0, translateY: 0 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "10px",
          height: "10px",
          background: o.color,
          borderRadius: "50%",
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          boxShadow: `0 0 12px 3px ${o.color}`,
        },
      }),
    );

    return [
      ...particles,
      // Central ignition flash
      draft("Ignition Flash", {
        durationMs: 700,
        delayMs: 900,
        easing: easingPreset("ease-out"),
        iterationCount: 1,
        keyframes: [
          kf(0, { opacity: 0, scale: 0.2 }),
          kf(0.4, { opacity: 1, scale: 1.6 }),
          kf(1, { opacity: 0, scale: 2.4 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "80px",
          height: "80px",
          background: "radial-gradient(circle, #fff 0%, #fde68a 30%, transparent 70%)",
          borderRadius: "50%",
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          zIndex: "2",
        },
      }),
      // Revealed content core
      draft("Revealed Core", {
        durationMs: 800,
        delayMs: 1000,
        easing: easingPreset("back"),
        iterationCount: 1,
        keyframes: [
          kf(0, { opacity: 0, scale: 0.5 }),
          kf(1, { opacity: 1, scale: 1 }),
        ],
        style: {
          _content: "",
          _tag: "div",
          width: "64px",
          height: "64px",
          background: "radial-gradient(circle at 35% 30%, #ffffff 0%, #c4b5fd 50%, #7c3aed 100%)",
          borderRadius: "16px",
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          boxShadow: "0 8px 30px rgba(124,58,237,0.5)",
          zIndex: "3",
        },
      }),
    ];
  },
};
