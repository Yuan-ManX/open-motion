/**
 * Curated starter prompts shown in the chat empty-state gallery. Each card
 * carries an icon, label, hint, and the exact prompt sent on click.
 *
 * Cards with `showcase` exercise the multi-step plan-then-execute path
 * (create a component from scratch, then tune / choreograph it). They are
 * visually distinguished so first-time users discover the agent's
 * orchestration capability instead of only trying single-step starters.
 */
export interface ChatStarter {
  icon: string;
  label: string;
  hint: string;
  prompt: string;
  /** Marks a multi-step showcase that runs through structured plan mode. */
  showcase?: boolean;
}

export const CHAT_EMPTY_STARTERS: ChatStarter[] = [
  {
    icon: "◉",
    label: "Bounce in",
    hint: "Elastic spring entrance",
    prompt: "create a bounce in animation",
  },
  {
    icon: "▾",
    label: "Fade in",
    hint: "Gentle opacity reveal",
    prompt: "create a fade in animation",
  },
  {
    icon: "✦",
    label: "Build a hero scene",
    hint: "Plan: create, animate, then tune",
    prompt:
      "create a hero title, animate it in, apply a bounce easing and set the duration to 700ms",
    showcase: true,
  },
  {
    icon: "≡",
    label: "Layer cascade",
    hint: "Plan: add two layers, choreograph",
    prompt:
      "first add a title layer, then add a subtitle layer, then apply a wave cascade across them",
    showcase: true,
  },
];
