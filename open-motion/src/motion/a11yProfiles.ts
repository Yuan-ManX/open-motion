/**
 * Motion Accessibility Profiles — pre-calibrated motion configuration sets
 * for different accessibility and environmental contexts.
 *
 * Each profile tunes three axes:
 *   - Motion intensity (how visually "loud" the animations are)
 *   - Iteration limits (hard caps on looping per WCAG 2.3.3)
 *   - Duration constraints (minimum per WCAG 2.2.1, maximum for clarity)
 *
 * Profiles are designed to be applied at project level: the agent can
 * instantly reconfigure every component in a spec by computing a new
 * component patch from the profile's transformation rules.
 */

export type A11yProfileId =
  | "standard"
  | "reduced"
  | "no-motion"
  | "vestibular-safe"
  | "photosensitive-safe"
  | "cognitive-friendly"
  | "elder-friendly"
  | "mobile-save-battery";

export interface A11yProfile {
  id: A11yProfileId;
  name: string;
  description: string;
  /** Applicable WCAG success criteria */
  wcagCriteria: string[];
  /** Multiplier applied to any component duration (clamped by min/max below) */
  durationMultiplier: number;
  /** Absolute minimum ms per component (prevents flash-like micro-bursts) */
  minDurationMs: number;
  /** Absolute maximum ms per component (prevents lingering) */
  maxDurationMs: number;
  /** Hard cap on iterations; "infinite" is always replaced with this number */
  maxIterations: number;
  /** Allowed easing families — any easing not listed here is mapped to the first option */
  allowedEasingFamilies: string[];
  /** Disabled property categories — e.g. "rotate" disabled for vestibular users */
  disabledPropertyKinds: Array<"translate" | "scale" | "rotate" | "skew" | "opacity" | "composite">;
  /** Tag vocab for catalog search */
  tags: string[];
}

export const A11Y_PROFILES: A11yProfile[] = [
  {
    id: "standard",
    name: "Standard Motion",
    description: "Default profile — balanced animations with common-sense performance limits. Suitable for users without specific accessibility needs.",
    wcagCriteria: [],
    durationMultiplier: 1.0,
    minDurationMs: 150,
    maxDurationMs: 2000,
    maxIterations: 5,
    allowedEasingFamilies: ["ease-out", "ease-in-out", "ease-in", "spring", "elastic", "bounce", "linear"],
    disabledPropertyKinds: [],
    tags: ["default", "standard", "balanced"],
  },
  {
    id: "reduced",
    name: "Reduced Motion",
    description: "Honors prefers-reduced-motion: non-essential animations removed, remaining effects shortened and softened. Meets WCAG 2.3.3.",
    wcagCriteria: ["2.3.3 (Animation from Interaction)"],
    durationMultiplier: 0.6,
    minDurationMs: 200,
    maxDurationMs: 800,
    maxIterations: 1,
    allowedEasingFamilies: ["ease-out", "ease-in-out", "linear"],
    disabledPropertyKinds: ["rotate", "skew"],
    tags: ["reduced-motion", "wcag", "prefers-reduced-motion", "calm"],
  },
  {
    id: "no-motion",
    name: "No Motion",
    description: "All animations replaced with instant state changes. For users who want zero visual motion — respects prefers-reduced-motion: reduce strict.",
    wcagCriteria: ["2.3.1 (Three Flashes)", "2.3.3"],
    durationMultiplier: 0.01,
    minDurationMs: 0,
    maxDurationMs: 50,
    maxIterations: 0,
    allowedEasingFamilies: ["linear"],
    disabledPropertyKinds: ["translate", "scale", "rotate", "skew", "composite"],
    tags: ["no-motion", "static", "disable-animation", "strict"],
  },
  {
    id: "vestibular-safe",
    name: "Vestibular Safe",
    description: "Eliminates disorienting motion: no rotation, skew, parallax perspective, or simultaneous multi-axis movement. For users with vestibular disorders.",
    wcagCriteria: ["2.3.3", "2.3.1"],
    durationMultiplier: 0.85,
    minDurationMs: 250,
    maxDurationMs: 1500,
    maxIterations: 2,
    allowedEasingFamilies: ["ease-out", "ease-in-out"],
    disabledPropertyKinds: ["rotate", "skew", "composite"],
    tags: ["vestibular", "vertigo", "balance", "dizziness", "safe"],
  },
  {
    id: "photosensitive-safe",
    name: "Photosensitive Safe",
    description: "No high-contrast flashing, no rapid contrast shifts, no luminance sweeps faster than 3Hz. Compliant with WCAG 2.3.1.",
    wcagCriteria: ["2.3.1 (Three Flashes / General Flashing)", "2.3.2 (Three Flashes / Below Threshold)"],
    durationMultiplier: 1.0,
    minDurationMs: 380, // ≥ 250ms pause → minimum single cycle ≈ 380ms for ≤3 Hz
    maxDurationMs: 2000,
    maxIterations: 3,
    allowedEasingFamilies: ["ease-out", "ease-in-out"],
    disabledPropertyKinds: [], // All properties allowed but duration-paced
    tags: ["photosensitive", "epilepsy", "seizure", "flashing", "wcag-2.3.1"],
  },
  {
    id: "cognitive-friendly",
    name: "Cognitive Friendly",
    description: "One motion at a time, slow pacing, clear start/end states, no distraction overlays. Designed for neurodivergent users with attention differences.",
    wcagCriteria: ["2.2.1 (Timing Adjustable)", "2.4.7 (Focus Visible)"],
    durationMultiplier: 1.2,
    minDurationMs: 350,
    maxDurationMs: 1500,
    maxIterations: 1,
    allowedEasingFamilies: ["ease-out", "ease-in-out"],
    disabledPropertyKinds: ["composite"],
    tags: ["neurodivergent", "adhd", "autism", "cognitive", "attention", "focus"],
  },
  {
    id: "elder-friendly",
    name: "Age-Friendly Motion",
    description: "Slower pacing, clear feedback, no sudden jumps — tuned for declining visual processing speed common in elderly users. No opacity alone (use transforms for affordance).",
    wcagCriteria: ["2.2.1", "3.3.2 (Labels or Instructions)"],
    durationMultiplier: 1.35,
    minDurationMs: 450,
    maxDurationMs: 2000,
    maxIterations: 2,
    allowedEasingFamilies: ["ease-in-out", "ease-out"],
    disabledPropertyKinds: ["skew", "composite"],
    tags: ["elderly", "senior", "age-friendly", "slow", "affordance"],
  },
  {
    id: "mobile-save-battery",
    name: "Mobile Battery Saver",
    description: "Minimizes GPU work: shorter animations, simpler easings, no infinite loops. Reduces battery drain on power-constrained mobile devices.",
    wcagCriteria: [],
    durationMultiplier: 0.5,
    minDurationMs: 120,
    maxDurationMs: 500,
    maxIterations: 1,
    allowedEasingFamilies: ["ease-out", "linear"],
    disabledPropertyKinds: ["skew", "composite"],
    tags: ["battery", "mobile", "power-saver", "performance", "lite"],
  },
];

export function listA11yProfiles(): A11yProfile[] {
  return A11Y_PROFILES;
}

export function getA11yProfile(id: A11yProfileId): A11yProfile | undefined {
  return A11Y_PROFILES.find((p) => p.id === id);
}

/**
 * Compute the patch required to transform a component's motion settings
 * to match a given accessibility profile. Returns the partial patch the
 * caller can apply to the live DB component (null if nothing needs to change).
 */
export function a11yPatchForComponent(
  component: { id: string; durationMs?: number; iterationCount?: number | "infinite"; easing?: unknown; keyframes?: unknown[] },
  profile: A11yProfile,
): { componentId: string; patch: { durationMs?: number; iterationCount?: number; easing?: unknown; keyframes?: unknown[] }; reasons: string[] } | null {
  const reasons: string[] = [];
  const patch: { durationMs?: number; iterationCount?: number; easing?: unknown; keyframes?: unknown[] } = {};

  // Duration clamp + multiplier
  if (component.durationMs != null) {
    const mult = Math.max(component.durationMs * profile.durationMultiplier, profile.minDurationMs);
    const clamped = Math.min(Math.max(mult, profile.minDurationMs), profile.maxDurationMs);
    if (Math.abs(clamped - component.durationMs) >= 1) {
      patch.durationMs = Math.round(clamped);
      reasons.push(`duration: ${component.durationMs}ms → ${patch.durationMs}ms (profile bounds [${profile.minDurationMs},${profile.maxDurationMs}] × ${profile.durationMultiplier})`);
    }
  }

  // Iteration cap
  const cur = component.iterationCount;
  if (cur === "infinite" || (typeof cur === "number" && cur > profile.maxIterations)) {
    patch.iterationCount = profile.maxIterations;
    reasons.push(`iterations: ${String(cur)} → ${profile.maxIterations} cap`);
  }

  // Easing family whitelist
  if (component.easing && typeof component.easing === "object" && "type" in (component.easing as object)) {
    const e = component.easing as { type?: string; name?: string };
    let family = e.name?.toLowerCase() ?? "ease-out";
    if (family.includes("spring")) family = "spring";
    else if (family.includes("elastic")) family = "elastic";
    else if (family.includes("bounce")) family = "bounce";
    else if (family.startsWith("ease-in-out")) family = "ease-in-out";
    else if (family.startsWith("ease-in")) family = "ease-in";
    else if (family.startsWith("ease-out")) family = "ease-out";
    if (!profile.allowedEasingFamilies.includes(family)) {
      const fallback = profile.allowedEasingFamilies[0] ?? "ease-out";
      patch.easing = { type: "preset", name: fallback };
      reasons.push(`easing: ${family} → ${fallback} (profile whitelist)`);
    }
  }

  // Disabled property kinds → strip those properties from every keyframe and replace with opacity-only fade
  if (profile.disabledPropertyKinds.length > 0 && component.keyframes && component.keyframes.length > 0) {
    const orig = component.keyframes as Array<{ properties?: Record<string, unknown> }>;
    let changed = false;
    const newKfs = orig.map((kf) => {
      if (!kf.properties) return kf;
      const filteredProps: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(kf.properties)) {
        let kind: string | null = null;
        if (k.startsWith("translate")) kind = "translate";
        else if (k.startsWith("scale")) kind = "scale";
        else if (k.startsWith("rotate")) kind = "rotate";
        else if (k.startsWith("skew")) kind = "skew";
        else if (k === "opacity") kind = "opacity";
        else kind = "composite";
        if (profile.disabledPropertyKinds.includes(kind as never)) {
          changed = true;
          continue;
        }
        filteredProps[k] = v;
      }
      // If all properties were stripped, fall back to opacity fade
      if (Object.keys(filteredProps).length === 0) {
        const first = orig[0];
        const last = orig[orig.length - 1];
        if (kf === first) filteredProps.opacity = 0;
        else if (kf === last) filteredProps.opacity = 1;
        else filteredProps.opacity = 0.5;
        changed = true;
      }
      return { ...kf, properties: filteredProps };
    });
    if (changed) {
      patch.keyframes = newKfs;
      reasons.push(`keyframes: stripped disabled property kinds [${profile.disabledPropertyKinds.join(",")}]`);
    }
  }

  if (reasons.length === 0) return null;
  return { componentId: component.id, patch, reasons };
}
