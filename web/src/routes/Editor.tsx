import { clips, StarterClips } from "../components/canvas/CanvasEmptyState.js";
import { CurveDock } from "../components/timeline/CurveDock.js";
import { useSceneEdit } from "../store/sceneEdit.js";
import { SceneBar, SceneStage, SceneTracks } from "../components/layout/SceneWorkspace.js";
import { useStudioActions } from "../components/layout/SceneContext.js";
import { useT } from "../i18n/locale.js";
import { VideoStudio } from "../components/chat/VideoStudio.js";
import { DraftStudio } from "../components/chat/DraftStudio.js";
import { useProjectStore } from "../store/projectStore.js";
import { useUiStore } from "../store/uiStore.js";
import { useChatStore } from "../store/chatStore.js";
import { MotionCanvas } from "../components/canvas/MotionCanvas.js";
import { TimelineBar } from "../components/timeline/TimelineBar.js";
import { ChatPanel } from "../components/chat/ChatPanel.js";
import { ConversationSidebar } from "../components/chat/ConversationSidebar.js";
import { RightPanel } from "../components/layout/RightPanel.js";
import { ResizableDivider } from "../components/layout/ResizableDivider.js";
import { StatusBar } from "../components/layout/StatusBar.js";
import { ExportDialog } from "../components/export/ExportDialog.js";
import { PreviewOverlay } from "../components/canvas/PreviewOverlay.js";
import { ContextMenu } from "../components/canvas/ContextMenu.js";
import { ApiSettingsDialog } from "../components/settings/ApiSettingsDialog.js";
import { usePanelSizes } from "../hooks/usePanelSizes.js";
import { useKeyboard } from "../hooks/useKeyboard.js";

import { AgentSlot, StudioSession } from "../components/chat/StudioAgent.js";
import { ModelSelector } from "../components/chat/ModelSelector.js";
import { useState, type ReactNode } from "react";

export function ProjectTools({children,onNew}:{children:ReactNode;onNew:()=>void}){
  const tr=useT();
  const studio=useStudioActions();
  const inline=useSceneEdit(s=>!!s.edit);
  const projectId = useProjectStore((s) => s.projectId);
  const project = useProjectStore((s) => s.project);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const historyBusy = useProjectStore((s) => s.historyBusy);
  const historyError = useProjectStore((s) => s.historyError);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const setExportOpen = useUiStore((s) => s.setExportOpen);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  return <div className="work-tools">
    <button className="new-canvas" aria-label={tr("New project")} title={tr("New project")}
      disabled={studio.disabled || inline} onClick={onNew}>＋ {tr("New")}</button>
    {project && <span className="project-title" title={project.name}>{project.name}</span>}
    <button data-search disabled={inline}
      onClick={() => setCommandPaletteOpen(true)}
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-gray-500 bg-panel2 border border-edge hover:border-accent hover:text-gray-300 transition-colors"
      title={tr("Command palette (Cmd+K)")}
      aria-label={tr("Open command palette")}
    >
      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
        <circle cx="8" cy="8" r="5.5"/><path d="m12 12 5 5"/>
      </svg>

      <span className="text-[9px] font-mono text-gray-600 border border-edge rounded px-1 py-0.5">⌘K</span>
    </button>

    {historyError && <span role="alert" className="text-xs text-red-400">{historyError}</span>}
    {historyBusy && <span role="status" className="text-xs text-gray-400">{tr("Saving…")}</span>}
    {projectId && !inline && (
      <div className="project-history flex items-center border border-edge rounded-md overflow-hidden">
        <button
          onClick={undo}
          disabled={!canUndo || historyBusy}
          className="px-2 py-1 text-xs text-gray-300 bg-panel2 hover:bg-panel disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          title={tr("Undo (Cmd+Z)")}
          aria-label={tr("Undo")}
        >
          ↶
        </button>
        <button
          onClick={redo}
          disabled={!canRedo || historyBusy}
          className="px-2 py-1 text-xs text-gray-300 bg-panel2 hover:bg-panel disabled:opacity-30 disabled:cursor-not-allowed transition-colors border-l border-edge"
          title={tr("Redo (Cmd+Shift+Z)")}
          aria-label={tr("Redo")}
        >
          ↷
        </button>
      </div>
    )}
    {children}
    <button
      onClick={() => setExportOpen(true)}
      disabled={!projectId || inline}
      className="project-export px-3 py-1 rounded-md bg-accent hover:bg-accent2 disabled:opacity-30 disabled:cursor-not-allowed text-black text-xs font-medium transition-colors"
    >
      {tr("Export")}
    </button>
    <button
      onClick={() => setSettingsOpen(true)}
      className="px-2 py-1 rounded-md text-xs text-gray-400 bg-panel2 border border-edge hover:border-accent transition-colors flex items-center gap-1"
      title={tr("API settings — configure all model providers")}
      aria-label={tr("API settings")}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>

    </button>
    <button
      onClick={() => setShortcutsOpen(true)}
      className="project-help px-2 py-1 rounded-md text-xs text-gray-400 bg-panel2 border border-edge hover:border-accent transition-colors"
      title={tr("Keyboard shortcuts (Cmd+/)")}
      aria-label={tr("Keyboard shortcuts")}
    >
      ?
    </button>
  </div>;
}

function EditorTools() {
  const tr = useT();
  const studio = useStudioActions();
  const select = useUiStore(s=>s.setRightPanelTab);
  const canvas = useUiStore(s=>s.rightPanelTab!=="code" || s.rightPanelCollapsed);
  const openTools = useUiStore(s=>s.setCommandPaletteOpen);
  return (
    <div className="editor-top">
    <div className="workspace-tools" role="group" aria-label={tr("Composition")}>
      <button data-open="canvas" aria-pressed={canvas} onClick={()=>{ useUiStore.setState({studyPreview:null}); if (!canvas) select("layers"); else useUiStore.getState().triggerFitToScreen(); }}>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><rect x="2" y="4" width="16" height="12" rx="2"/><path d="m6 8 5 2-2 1-1 2z"/></svg>
        {tr("Canvas")}
      </button>
      {([
        ["scenes",studio.videoLabel,studio.video,"M2 4h16v12H2zM7 4v12m6-12v12"],
        ["animate",studio.motionLabel,studio.motion,"M1 10h3l3-7 5 14 3-7h4"],
        ["spatial","3D",studio.spatial,"m10 2 8 4.5v7L10 18l-8-4.5v-7zM2 6.5l8 4 8-4m-8 4V18"],
        ["code","Code",studio.code,"m6 6-4 4 4 4m8-8 4 4-4 4m-3-11-2 14"],
      ] as const).map(([id,label,action,path])=>
        <button key={id} data-open={id} aria-pressed={id==="code" && !canvas} disabled={studio.disabled} onClick={action}
          title={tr(id==="spatial"?"3D stage":label)}>
          <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5"
            fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={path}/></svg>
          {tr(label)}
        </button>)}
    </div>

    <button className="tool-launcher" onClick={()=>openTools(true,true)} title={tr("All tools")} aria-label={tr("All tools")}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2" y="2" width="6" height="6" rx="1"/><rect x="12" y="2" width="6" height="6" rx="1"/>
        <rect x="2" y="12" width="6" height="6" rx="1"/><path d="M12 15h6m-3-3v6"/>
      </svg><span>{tr("All tools")}</span>
    </button>
    </div>
  );
}

interface EditorProps {
  studioOpen: boolean;
  agent: boolean;
  timeline: boolean;
  showAgent: () => void;
  docked: boolean;
  toggleSize?: () => void;
}

export function Editor({studioOpen, agent, timeline, showAgent, docked, toggleSize}: EditorProps) {
  const tr = useT();
  const panels = usePanelSizes();
  const inspectorHidden = useUiStore(s => s.rightPanelCollapsed);
  const curves=useUiStore(s=>s.curvesOpen);
  const hasLayers = useProjectStore(s => s.components.length > 0);
  const projectId = useProjectStore((s) => s.projectId);
  const triggerReplay = useUiStore(s=>s.triggerReplay);
  const preview = useUiStore(s=>s.studyPreview);
  const session = useProjectStore(s => s.session);
  const chatMessages = useChatStore((s) => s.messages);
  const chatStreaming = useChatStore((s) => s.isStreaming);
  const clearChat = useChatStore((s) => s.clear);

  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const inline=useSceneEdit(s=>!!s.edit);
  const sample=!projectId && !inline && clips.find(c=>c.title===preview);
  useKeyboard(studioOpen || inline);

  return (
    <div className="editor-layout flex h-full" data-docked={agent && docked} data-empty={!hasLayers} data-editing={inline}>

      {/* Project library */}
      {!studioOpen && <ConversationSidebar showAgent={showAgent} />}

      {/* Agent Chat (resizable) */}
      <aside
        className={agent ? "agent-panel bg-panel flex flex-col flex-shrink-0" : "hidden"}
        style={{ width: panels.agent.size }}
      >
        <div className="chat-heading px-4 py-2.5 border-b border-edge flex items-center gap-2 flex-shrink-0">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M2 9v2m4-6v10m4-13v16m4-12v8m4-6v4"/>
          </svg>
          <span className="text-sm font-semibold text-gray-200 tracking-tight">{tr("AI Agent")}</span>
          {toggleSize && <button type="button" className="agent-expand" aria-expanded={!docked}
            onClick={toggleSize}>{tr(docked ? "Expand" : "Collapse")}</button>}
          <ModelSelector />
          {!studioOpen && !inline && chatMessages.length > 0 && !chatStreaming && (
            <button
              onClick={() => {
                if (projectId) void clearChat(projectId);
              }}
              className="ml-auto text-gray-500 hover:text-red-400 transition-colors p-1 rounded hover:bg-panel2"
              title={tr("Clear conversation")}
              aria-label={tr("Clear conversation")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
              </svg>
            </button>
          )}
        </div>
        <div hidden={studioOpen} className="flex-1 min-h-0">
          <ChatPanel key={session} visible={agent && !studioOpen} />
        </div>
        <div className="studio-agent-slot flex-1 min-h-0" hidden={!studioOpen} ref={setSlot} />
      </aside>

      {agent && <ResizableDivider panel="agent" {...panels.agent} />}

      {/* Motion Editor */}
      <main className="editor-surface flex-1 flex flex-col min-w-0 min-h-0" aria-label={tr("Editor")}>
        {studioOpen ? <AgentSlot.Provider value={slot}>
          <StudioSession>
            <DraftStudio />
            <VideoStudio />
          </StudioSession>
        </AgentSlot.Provider> : <>
        {inline ? <SceneBar/> : <EditorTools />}
        {/* Editor body: Canvas | Right Panel */}
        <div className="stage-layout flex-1 min-h-0 flex">
          <div className="stage-wrap flex-1 min-w-0">
            {inline ? <SceneStage/> : <MotionCanvas showAgent={showAgent} />}
          </div>
          {!panels.compact && !inspectorHidden && <>
            <ResizableDivider panel="inspector" {...panels.inspector} />
            <RightPanel width={panels.inspector.size} />
          </>}
        </div>


        {timeline && (hasLayers || inline || sample) && <ResizableDivider panel="timeline" {...panels.timeline} />}
        <div className="timeline-dock" hidden={!timeline} style={{ height: hasLayers || inline || sample ? panels.timeline.size : projectId ? 44 : undefined }}>
          <div className="timeline-content">
            {inline || sample ? <SceneTracks preview={sample?{script:sample,index:0}:undefined}/> : <TimelineBar onReplay={triggerReplay} />}
          </div>
          {sample && <section className="timeline-studies">
            <header>{tr("Motion studies")}<small>{sample.title}</small></header>
            <StarterClips/>
          </section>}
          {timeline && curves && <CurveDock/>}
        </div>

        {/* Status bar — project info, zoom, fps, playback, provider */}
        {!preview && !inline && <StatusBar />}
        </>}
      </main>

      {panels.compact && !studioOpen && !inspectorHidden && <RightPanel width={panels.inspector.size} drawer />}
      <ExportDialog />
      <PreviewOverlay />
      <ContextMenu />
      <ApiSettingsDialog />
    </div>
  );
}
