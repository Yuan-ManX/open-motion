import { easingPreset } from "@openmotion/shared";
import { draft, kf, type TemplateDef, type ComponentDraft } from "./helper.js";

/**
 * Crystal Cascade — faceted crystal shards cascade down in staggered order
 * with prismatic flashes, stacking into a gemstone-like composition. A
 * premium, geometric entrance for hero sections and feature panels.
 */
export const crystalCascadeTemplate: TemplateDef = {
  id: "tpl-crystal-cascade",
  name: "Crystal Cascade",
  category: "entrance",
  description:
    "Faceted crystal shards cascade down in staggered order with prismatic flashes, stacking into a gemstone-like composition — a premium, geometric entrance.",
  tags: ["crystal", "cascade", "gem", "shards", "entrance", "premium", "geometric", "stagger"],
  build: () => {
    const shards: ReturnType<typeof draft>[] = [];
    const colors = ["#7DD3FC", "#A5B4FC", "#C4B5FD", "#F0ABFC", "#99F6E4"];
    for (let i = 0; i < 9; i += 1) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const angle = (i % 2 === 0 ? 1 : -1) * (12 + i * 4);
      shards.push(
        draft(`Crystal Shard ${i + 1}`, {
          durationMs: 900 + (row + col) * 110,
          delayMs: col * 120 + row * 80,
          easing: easingPreset("ease-out-cubic"),
          iterationCount: 1,
          keyframes: [
            kf(0, { opacity: 0, translateY: -90 - row * 20, rotateZ: angle * 1.6, scale: 0.4, blur: 6 }),
            kf(0.55, { opacity: 1, translateY: 14, rotateZ: angle * 0.6, scale: 1.06 }),
            kf(0.8, { opacity: 1, translateY: -2, rotateZ: angle, scale: 0.98 }),
            kf(1, { opacity: 1, translateY: 0, rotateZ: angle, scale: 1, blur: 0 }),
          ],
          style: {
            _content: "",
            _tag: "div",
            width: `${34 + col * 6}px`,
            height: `${80 + row * 12}px`,
            background: `linear-gradient(135deg, ${colors[i % colors.length]} 0%, rgba(15,23,42,0.35) 85%)`,
            clipPath: "polygon(50% 0%, 100% 25%, 82% 100%, 18% 100%, 0% 25%)",
            boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
            borderRadius: "2px",
            position: "absolute",
            top: `${40 + row * 78}px`,
            left: `${40 + col * 64}px`,
          } as ComponentDraft["style"],
        }),
      );
    }

    // Gemstone base plinth that crystallizes under the shards.
    shards.push(
      draft("Crystal Base", {
        durationMs: 1000,
        delayMs: 200,
        easing: easingPreset("ease-out"),
        iterationCount: 1,
        keyframes: [kf(0, { opacity: 0, scale: 0.6, blur: 10 }), kf(1, { opacity: 1, scale: 1, blur: 0 })],
        style: {
          _content: "",
          _tag: "div",
          width: "240px",
          height: "60px",
          borderRadius: "16px",
          background: "linear-gradient(90deg, #0F172A 0%, #334155 50%, #0F172A 100%)",
          boxShadow: "0 0 40px rgba(125,211,252,0.25)",
          position: "absolute",
          top: "290px",
          left: "40px",
        } as ComponentDraft["style"],
      }),
    );

    return shards;
  },
};