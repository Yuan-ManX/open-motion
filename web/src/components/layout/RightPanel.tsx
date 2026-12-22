import { useT } from "../../i18n/locale.js";
import { useEffect, useRef } from "react";
import { useUiStore } from "../../store/uiStore.js";
import { useProjectStore } from "../../store/projectStore.js";
import { LayersPanel } from "../inspector/LayersPanel.js";
import { ComponentInspector } from "../inspector/ComponentInspector.js";
import { EffectsPanel } from "../inspector/EffectsPanel.js";
import { TemplatesPanel } from "../inspector/TemplatesPanel.js";
import { SkillsPanel } from "../inspector/SkillsPanel.js";
import { StateMachinePanel } from "../inspector/StateMachinePanel.js";
import { MemoryPanel } from "../inspector/MemoryPanel.js";
import { VersionHistoryPanel } from "../inspector/VersionHistoryPanel.js";
import { GenerationHistory } from "../inspector/GenerationHistory.js";
import { NodeGraphPanel } from "../inspector/NodeGraphPanel.js";
import { CodeMirrorPanel } from "../inspector/CodeMirrorPanel.js";
import { ShaderStudioPanel } from "../inspector/ShaderStudioPanel.js";
import { RecipePanel } from "../inspector/RecipePanel.js";
import { BrandPackPanel } from "../inspector/BrandPackPanel.js";
import { MotionCapturePanel } from "../inspector/MotionCapturePanel.js";
import { ExportPresetsPanel } from "../inspector/ExportPresetsPanel.js";
import { SessionLineagePanel } from "../inspector/SessionLineagePanel.js";
import { SpecDocPanel } from "../inspector/SpecDocPanel.js";
import { StoryboardPanel } from "../inspector/StoryboardPanel.js";
import { HealthDashboard } from "../inspector/HealthDashboard.js";
import { VariantComparison } from "../inspector/VariantComparison.js";
import { TimelineSequencer } from "../inspector/TimelineSequencer.js";
import { MotionSandbox } from "../inspector/MotionSandbox.js";
import { MotionIntelligencePanel } from "../inspector/MotionIntelligencePanel.js";
import { CausalInferencePanel } from "../inspector/CausalInferencePanel.js";
import { BudgetPanel } from "../inspector/BudgetPanel.js";
import { StateGraphPanel } from "../inspector/StateGraphPanel.js";
import { NarrativePanel } from "../inspector/NarrativePanel.js";
import { AnalysisEnginesPanel } from "../inspector/AnalysisEnginesPanel.js";
import { StorytellingPanel } from "../inspector/StorytellingPanel.js";
import { AdaptivePanel } from "../inspector/AdaptivePanel.js";
import { AccessibilityPanel } from "../inspector/AccessibilityPanel.js";
import { PerformancePanel } from "../inspector/PerformancePanel.js";
import { ScenePacksPanel } from "../inspector/ScenePacksPanel.js";
import { ColorPalettesPanel } from "../inspector/ColorPalettesPanel.js";
import { PlatformPresetsPanel } from "../inspector/PlatformPresetsPanel.js";
import { CursorChoreographyPanel } from "../inspector/CursorChoreographyPanel.js";
import { CognitionPanel } from "../inspector/CognitionPanel.js";
import { SmartTimelinePanel, type TimelineEasing } from "../inspector/SmartTimelinePanel.js";
import * as api from "../../api/endpoints.js";

type TabId =
  | "layers" | "inspector" | "effects" | "graph" | "code" | "shader" | "recipe" | "brand"
  | "capture" | "export" | "lineage" | "specdoc" | "a11y" | "perf"
  | "storyboard" | "health" | "variants" | "sequencer" | "sandbox"
  | "intelligence" | "causal" | "budget" | "stategraph" | "engines" | "storytelling" | "adaptive" | "templates" | "skills"
  | "states" | "memory" | "versions" | "scenes" | "palette" | "platform" | "cursor" | "narrative"
  | "cognition" | "smarttimeline";

type CategoryId = "design" | "motion" | "intel" | "assets" | "output";

interface TabDef {
  id: TabId;
  label: string;
  icon: string;
}

interface CategoryDef {
  id: CategoryId;
  label: string;
  icon: string;
  tabs: TabDef[];
}

// Inspector panels organised into five functional groups. Low-value panels
// are pruned so each group stays focused and legible.
const CATEGORIES: CategoryDef[] = [
  {
    id: "design",
    label: "Design",
    icon: "▣",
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
    icon: "◈",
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
    icon: "◊",
    tabs: [
      { id: "intelligence", label: "Intel", icon: "◊" },
      { id: "causal", label: "Causal", icon: "◇" },
      { id: "budget", label: "Budget", icon: "⊘" },
      { id: "stategraph", label: "States", icon: "⇄" },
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
    icon: "▦",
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
    icon: "↗",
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

/** Resolve which category owns a given tab id. */
function categoryOfTab(tabId: TabId): CategoryId {
  for (const c of CATEGORIES) {
    if (c.tabs.some((t) => t.id === tabId)) return c.id;
  }
  return "design";
}

/**
 * Grouped right sidebar. Panels are organised into five functional
 * categories displayed as a vertical icon rail on the left edge, with
 * sub-tabs in a horizontal strip. Collapsible via the toggle at the top.
 * Templates and Skills are always available; Layers, Inspector, States,
 * and Memory require an open project.
 */
export function RightPanel() {
  const tr = useT();
  const tab = useUiStore((s) => s.rightPanelTab);
  const strip = useRef<HTMLDivElement>(null);
  const setTab = useUiStore((s) => s.setRightPanelTab);
  const setCategory = useUiStore((s) => s.setRightPanelCategory);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const componentCount = useProjectStore((s) => s.components.length);
  const projectId = useProjectStore((s) => s.projectId);
  const collapsed = useUiStore((s) => s.rightPanelCollapsed);
  const setCollapsed = useUiStore((s) => s.setRightPanelCollapsed);
  const components = useProjectStore((s) => s.components);
  const patchComponentLocal = useProjectStore((s) => s.patchComponentLocal);

  // One-click corrections from the Smart Timeline panel: optimistically update
  // the local store for instant canvas feedback, then persist to the backend.
  const applyTimelineDuration = (componentId: string, durationMs: number) => {
    if (!projectId) return;
    patchComponentLocal(componentId, { durationMs });
    void api.patchComponent(projectId, componentId, { durationMs }).catch(() => {});
  };
  const applyTimelineEasing = (componentId: string, name: TimelineEasing) => {
    if (!projectId) return;
    const easing = { type: "preset" as const, name };
    patchComponentLocal(componentId, { easing });
    void api.patchComponent(projectId, componentId, { easing }).catch(() => {});
  };

  const activeCategory = categoryOfTab(tab as TabId);
  const currentCategory = CATEGORIES.find((c) => c.id === activeCategory) ?? CATEGORIES[0];

  useEffect(() => {
    const row = strip.current;
    const active = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (active && row) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [tab, collapsed]);

  // Collapsed state: thin vertical icon rail — click any icon to expand and jump to that category
  if (collapsed) {
    return (
      <div className="w-8 border-l border-edge flex flex-col items-center py-2 flex-shrink-0 bg-panel">
        <button
          onClick={() => setCollapsed(false)}
          className="text-gray-500 hover:text-gray-200 transition-colors text-sm mb-2"
          title={tr("Show panel")}
          aria-label={tr("Show right panel")}
          aria-expanded={false}
        >
          ◀
        </button>
        <div className="flex flex-col items-center gap-1">
          {CATEGORIES.map((c) => {
            const isActive = activeCategory === c.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setCategory(c.id);
                  setTab(c.tabs[0].id);
                  setCollapsed(false);
                }}
                className={`w-7 h-7 flex items-center justify-center text-sm rounded transition-colors ${
                  isActive
                    ? "text-gray-100 bg-panel3"
                    : "text-gray-700 hover:text-gray-300 hover:bg-panel2"
                }`}
                title={tr(c.label)}
                aria-label={tr(c.label)}
              >
                {c.icon}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="inspector-panel w-72 border-l border-edge flex flex-col flex-shrink-0 bg-panel">
      {/* Sub-tab row — panels within the active category, with collapse toggle */}
      <div className="flex items-stretch border-b border-edge flex-shrink-0 bg-panel2/50">
        <div ref={strip} className="tool-strip relative flex flex-1 min-w-0 overflow-x-auto scrollbar-thin">
          {currentCategory.tabs.map((t) => {
            const isActive = tab === t.id;
            const showBadge = t.id === "layers" && componentCount > 0;
            const showDot = t.id === "inspector" && !!selectedId;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-2 text-xs font-medium transition-colors relative flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
                  isActive
                    ? "text-gray-100"
                    : "text-gray-500 hover:text-gray-300"
                }`}
                aria-pressed={isActive}
                title={tr(t.label)}
              >
                <span className="text-sm">{t.icon}</span>
                <span>{tr(t.label)}</span>
                {showBadge && (
                  <span className="text-[9px] text-gray-600 font-mono bg-panel2 rounded px-1">{componentCount}</span>
                )}
                {showDot && (
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent" />
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-accent rounded-full" />
                )}
              </button>
            );
          })}
        </div>
        <label className="tool-picker" title={tr("All tools")}>
          <span aria-hidden="true">⌄</span>
          <select aria-label={tr("All tools")} value={tab} onChange={e => setTab(e.target.value as TabId)}>
            {CATEGORIES.map(group => <optgroup key={group.id} label={tr(group.label)}>
              {group.tabs.map(tool => <option key={tool.id} value={tool.id}>{tr(tool.label)}</option>)}
            </optgroup>)}
          </select>
        </label>
        <button
          onClick={() => setCollapsed(true)}
          className="flex-shrink-0 w-8 flex items-center justify-center text-gray-500 hover:text-gray-100 hover:bg-panel3 transition-colors border-l border-edge"
          title={tr("Hide panel")}
          aria-label={tr("Hide right panel")}
          aria-expanded={true}
        >
          ▶
        </button>
      </div>

      {/* Category rail — five large icons in a horizontal strip */}
      <div className="tool-groups flex border-b border-edge flex-shrink-0">
        {CATEGORIES.map((c) => {
          const isActive = activeCategory === c.id;
          return (
            <button
              key={c.id}
              onClick={() => {
                setCategory(c.id);
                if (!c.tabs.some((t) => t.id === (tab as TabId))) {
                  setTab(c.tabs[0].id);
                }
              }}
              className={`flex-1 py-2.5 transition-colors relative flex flex-col items-center gap-1 ${
                isActive
                  ? "text-gray-100"
                  : "text-gray-600 hover:text-gray-400"
              }`}
              aria-pressed={isActive}
              title={tr(c.label)}
            >
              <span className="text-base">{c.icon}</span>
              <span className="text-[10px] font-medium tracking-wide">{tr(c.label)}</span>
              {isActive && (
                <span className="absolute top-0 left-3 right-3 h-0.5 bg-accent rounded-full" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {tab === "templates" ? (
          <TemplatesPanel />
        ) : tab === "skills" ? (
          <SkillsPanel />
        ) : tab === "code" ? (
          <CodeMirrorPanel />
        ) : tab === "shader" ? (
          <ShaderStudioPanel />
        ) : tab === "recipe" ? (
          <RecipePanel />
        ) : tab === "brand" ? (
          <BrandPackPanel />
        ) : tab === "capture" ? (
          <MotionCapturePanel />
        ) : tab === "export" ? (
          <ExportPresetsPanel />
        ) : tab === "lineage" ? (
          <SessionLineagePanel />
        ) : tab === "specdoc" ? (
          <SpecDocPanel projectId={projectId} />
        ) : tab === "a11y" ? (
          <AccessibilityPanel />
        ) : tab === "perf" ? (
          <PerformancePanel />
        ) : tab === "storyboard" ? (
          <StoryboardPanel />
        ) : tab === "health" ? (
          <HealthDashboard />
        ) : tab === "variants" ? (
          <VariantComparison />
        ) : tab === "sequencer" ? (
          <TimelineSequencer />
        ) : tab === "sandbox" ? (
          <MotionSandbox />
        ) : tab === "intelligence" ? (
          <MotionIntelligencePanel />
        ) : tab === "causal" ? (
          <CausalInferencePanel />
        ) : tab === "budget" ? (
          <BudgetPanel />
        ) : tab === "stategraph" ? (
          <StateGraphPanel />
        ) : tab === "engines" ? (
          <AnalysisEnginesPanel />
        ) : tab === "storytelling" ? (
          <StorytellingPanel />
        ) : tab === "narrative" ? (
          <NarrativePanel />
        ) : tab === "adaptive" ? (
          <AdaptivePanel />
        ) : tab === "scenes" ? (
          <ScenePacksPanel />
        ) : tab === "palette" ? (
          <ColorPalettesPanel />
        ) : tab === "platform" ? (
          <PlatformPresetsPanel />
        ) : tab === "cursor" ? (
          <CursorChoreographyPanel />
        ) : tab === "cognition" ? (
          <CognitionPanel />
        ) : tab === "smarttimeline" ? (
          <SmartTimelinePanel
            components={components}
            selectedId={selectedId}
            onApplyDuration={applyTimelineDuration}
            onApplyEasing={applyTimelineEasing}
          />
        ) : !projectId && tab === "layers" ? (
          <div className="tool-launch">
            {CATEGORIES.flatMap(group => group.tabs).filter(tool =>
              ["shader", "palette", "recipe", "templates", "skills", "brand"].includes(tool.id)
            ).map(tool => (
              <button key={tool.id} onClick={() => setTab(tool.id)}>
                <span aria-hidden="true" className={`swatch-${tool.id}`} />
                {tr(tool.label)}
              </button>
            ))}
          </div>
        ) : !projectId ? (
          <div className="px-4 py-8 text-center text-xs text-gray-600">
            {tab === "states" || tab === "memory" || tab === "versions" || tab === "graph" || tab === "effects"
              ? tr("No project loaded.")
              : tr("Open a project to inspect layers.")}
          </div>
        ) : tab === "layers" ? (
          <LayersPanel />
        ) : tab === "effects" ? (
          <EffectsPanel />
        ) : tab === "graph" ? (
          <NodeGraphPanel />
        ) : tab === "states" ? (
          <StateMachinePanel />
        ) : tab === "memory" ? (
          <MemoryPanel projectId={projectId} />
        ) : tab === "versions" ? (
          <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
            <div style={{ flex: "0 0 auto", maxHeight: "45%", overflow: "hidden", borderBottom: "1px solid var(--border)" }}>
              <GenerationHistory />
            </div>
            <div style={{ flex: 1, overflow: "auto" }}>
              <VersionHistoryPanel key={projectId} projectId={projectId} />
            </div>
          </div>
        ) : (
          <ComponentInspector />
        )}
      </div>
    </div>
  );
}
