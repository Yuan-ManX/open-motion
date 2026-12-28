import { useT } from "../../i18n/locale.js";
import { mainTools, panelTools } from "./panelTools.js";
import { SceneContext } from "./SceneContext.js";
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

export function RightPanel() {
  const tr = useT();
  const tab = useUiStore((s) => s.rightPanelTab);
  const search=useUiStore(s=>s.setCommandPaletteOpen);
  const setTab = useUiStore((s) => s.setRightPanelTab);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const projectId = useProjectStore((s) => s.projectId);
  const collapsed = useUiStore((s) => s.rightPanelCollapsed);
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

  if(collapsed)return null;
  const active=panelTools.find(tool=>tool.id===tab);
  const home=!projectId && mainTools.some(t=>t.id===tab);
  const extra=active && !home && !mainTools.some(t=>t.id===tab);
  return (
    <aside className="inspector-panel w-72 border-l border-edge flex flex-col flex-shrink-0 bg-panel" aria-label={tr("Inspector")}>
      <div className="tool-strip">
        {projectId?mainTools.map(tool=><button key={tool.id} title={tr(tool.label)}
          aria-pressed={tab===tool.id} onClick={()=>setTab(tool.id)}>{tr(tool.label)}</button>):
          <button aria-pressed={home} onClick={()=>setTab("layers")}>{tr("Library")}</button>}
        <button className="tool-search" aria-label={tr("All tools")} title={tr("All tools")} onClick={()=>search(true,true)}>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="2" y="2" width="6" height="6" rx="1"/><rect x="12" y="2" width="6" height="6" rx="1"/>
            <rect x="2" y="12" width="6" height="6" rx="1"/><path d="M12 15h6m-3-3v6"/>
          </svg>{!projectId && tr("All tools")}
        </button>
      </div>
      {extra?<div className="panel-crumb">
        <button onClick={()=>setTab("layers")} aria-label={tr("Back")}>←</button>
        <span>{tr(active.group)}</span> / <strong>{tr(active.label)}</strong>
      </div>:<SceneContext/>}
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
        ) : home ? (
          <div className="tool-launch">
            {panelTools.filter(tool =>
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
    </aside>
  );
}
