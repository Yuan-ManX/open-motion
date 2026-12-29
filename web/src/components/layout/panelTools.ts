import type { useUiStore } from "../../store/uiStore.js";

type TabId=ReturnType<typeof useUiStore.getState>["rightPanelTab"];
type CategoryId = "design" | "motion" | "intel" | "assets" | "output";

interface TabDef {
  id: TabId;
  label: string;
  icon: string;
}

interface CategoryDef {
  id: CategoryId;
  label: string;
  tabs: TabDef[];
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: "design",
    label: "Design",
    tabs: [
      { id: "layers", label: "Layers", icon: "≡" },
      { id: "inspector", label: "Inspect", icon: "◐" },
      { id: "effects", label: "Effects", icon: "◈" },
      { id: "graph", label: "Graph", icon: "⬡" },
      { id: "code", label: "Code", icon: "</>" },
      { id: "shader", label: "Shader", icon: "◉" },
      { id: "brand", label: "Brand", icon: "▣" },
      { id: "palette", label: "Palette", icon: "◐" },
    ],
  },
  {
    id: "motion",
    label: "Motion",
    tabs: [
      { id: "recipe", label: "Recipes", icon: "◈" },
      { id: "capture", label: "Capture", icon: "✎" },
      { id: "sequencer", label: "Sequence", icon: "▤" },
      { id: "sandbox", label: "Sandbox", icon: "◇" },
      { id: "smarttimeline", label: "Smart", icon: "◷" },
      { id: "states", label: "States", icon: "⚙" },
      { id: "platform", label: "Platform", icon: "⊞" },
      { id: "cursor", label: "Cursor", icon: "◉" },
    ],
  },
  {
    id: "intel",
    label: "Intel",
    tabs: [
      { id: "intelligence", label: "Intel", icon: "◊" },
      { id: "causal", label: "Causal", icon: "◇" },
      { id: "budget", label: "Budget", icon: "⊘" },
      { id: "stategraph", label: "State graph", icon: "⇄" },
      { id: "engines", label: "Engines", icon: "✷" },
      { id: "storytelling", label: "Arc", icon: "★" },
      { id: "narrative", label: "Narrative", icon: "❖" },
      { id: "adaptive", label: "Adapt", icon: "⬡" },
      { id: "storyboard", label: "Story", icon: "▤" },
      { id: "health", label: "Health", icon: "♥" },
      { id: "cognition", label: "Cognition", icon: "◊" },
    ],
  },
  {
    id: "assets",
    label: "Assets",
    tabs: [
      { id: "templates", label: "Templates", icon: "▦" },
      { id: "skills", label: "Skills", icon: "✦" },
      { id: "memory", label: "Memory", icon: "◆" },
      { id: "variants", label: "Variants", icon: "⇄" },
      { id: "scenes", label: "Scenes", icon: "▤" },
    ],
  },
  {
    id: "output",
    label: "Output",
    tabs: [
      { id: "export", label: "Export", icon: "↗" },
      { id: "lineage", label: "Lineage", icon: "⬥" },
      { id: "specdoc", label: "Spec Doc", icon: "❖" },
      { id: "versions", label: "History", icon: "⌛" },
      { id: "a11y", label: "A11y", icon: "♿" },
      { id: "perf", label: "Perf", icon: "⚡" },
    ],
  },
];

export const panelTools=CATEGORIES.flatMap(group=>group.tabs.map(tool=>({
  ...tool,category:group.id,group:group.label,
})));
export const mainTools=panelTools.filter(t=>["layers","inspector","effects"].includes(t.id));
