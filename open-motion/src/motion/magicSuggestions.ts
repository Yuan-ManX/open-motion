import type { MotionComponent, MotionSpec } from "@openmotion/shared";

/**
 * A single, concrete improvement the platform proposes for one component.
 * Each suggestion carries a `patch` that is a valid ComponentInput partial,
 * so applying it is a single PATCH against the existing component endpoint —
 * no bespoke apply path is needed.
 */
export interface MagicSuggestion {
  id: string;
  kind:
    | "easing"
    | "duration"
    | "iteration"
    | "stagger"
    | "trigger"
    | "direction";
  label: string;
  description: string;
  /** A valid ComponentInput partial that the frontend can PATCH directly. */
  patch: Record<string, unknown>;
}

const PRESET_EASE_OUT = { type: "preset", name: "ease-out" } as const;

/**
 * Inspect a component against its sibling context and surface a small set of
 * apply-able improvements. The rules are deterministic motion heuristics —
 * they run instantly in mock mode and give the AI-native editor a
 * context-aware "magic wand" on the canvas. Every emitted patch is shaped to
 * satisfy the component patch Zod schema, so applying it cannot 400.
 */
export function suggestComponentImprovements(
  spec: MotionSpec,
  componentId: string,
): MagicSuggestion[] {
  const comp = spec.components.find((c) => c.id === componentId);
  if (!comp) return [];

  const index = spec.components.findIndex((c) => c.id === componentId);
  const out: MagicSuggestion[] = [];

  const easingName =
    comp.easing && comp.easing.type === "preset" ? comp.easing.name : undefined;

  // Flat or missing easing rarely feels intentional — offer a natural curve.
  if (!comp.easing || !easingName || easingName === "linear") {
    out.push({
      id: "smooth-easing",
      kind: "easing",
      label: "Smooth to ease-out",
      description:
        "Replace the flat linear curve with a natural ease-out for a softer finish.",
      patch: { easing: { ...PRESET_EASE_OUT } },
    });
  }

  // Long single-element motions feel sluggish; tighten toward a snappy target.
  if (typeof comp.durationMs === "number" && comp.durationMs > 1800) {
    out.push({
      id: "tighten-duration",
      kind: "duration",
      label: "Tighten to 1200 ms",
      description: `Shorter motion feels more responsive (currently ${comp.durationMs} ms).`,
      patch: { durationMs: 1200 },
    });
  }

  // Very short motions are easy to miss; lengthen toward a perceivable target.
  if (typeof comp.durationMs === "number" && comp.durationMs < 350) {
    out.push({
      id: "lengthen-duration",
      kind: "duration",
      label: "Lengthen to 600 ms",
      description: `Very short motion is hard to perceive (currently ${comp.durationMs} ms).`,
      patch: { durationMs: 600 },
    });
  }

  // Infinite loops are an accessibility red flag — cap to a bounded count.
  if (comp.iterationCount === "infinite") {
    out.push({
      id: "cap-loops",
      kind: "iteration",
      label: "Cap at 3 loops",
      description:
        "Infinite loops can reduce accessibility; cap the animation at 3 iterations.",
      patch: { iterationCount: 3 },
    });
  }

  // With two or more siblings, a non-first element with no delay reads as a
  // block — offer a sequential stagger based on its position in the stack.
  if (spec.components.length >= 2 && index > 0 && (comp.delayMs ?? 0) === 0) {
    const step = 120;
    const delay = step * index;
    out.push({
      id: "stagger-delay",
      kind: "stagger",
      label: `Stagger by ${delay} ms`,
      description: `Offset this element by ${delay} ms so siblings enter one after another.`,
      patch: { delayMs: delay },
    });
  }

  // On-load autoplay is the default; offering an interactive trigger broadens
  // how the motion can be used without changing its look.
  if (comp.trigger === "onLoad") {
    out.push({
      id: "hover-trigger",
      kind: "trigger",
      label: "Trigger on hover",
      description:
        "Play the animation when the pointer enters the element instead of on page load.",
      patch: { trigger: "onHover" },
    });
  }

  // A looping normal-direction animation reads as a hard reset each cycle;
  // alternate produces a natural back-and-forth.
  if (
    (comp.iterationCount === "infinite" ||
      (typeof comp.iterationCount === "number" && comp.iterationCount > 1)) &&
    comp.direction === "normal"
  ) {
    out.push({
      id: "alternate-direction",
      kind: "direction",
      label: "Bounce back (alternate)",
      description: "Reverse each loop so the motion glides back and forth.",
      patch: { direction: "alternate" },
    });
  }

  // Cap the surface area so the popover stays scannable.
  return out.slice(0, 6);
}

/**
 * Convenience helper used by route handlers to guard the component lookup.
 * Returns null when the component does not exist in the spec.
 */
export function findComponent(
  spec: MotionSpec,
  componentId: string,
): MotionComponent | null {
  return spec.components.find((c) => c.id === componentId) ?? null;
}
