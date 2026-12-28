import { addMotionScene, openVideoScene } from "../components/chat/videoSession.js";
import { useSceneTarget } from "../components/layout/SceneContext.js";
import { useT } from "../i18n/locale.js";
import { VideoStudio, openVideoAt } from "../components/chat/VideoStudio.js";
import { DraftStudio, openDraft } from "../components/chat/DraftStudio.js";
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
import { useKeyboard } from "../hooks/useKeyboard.js";

import { useState, type ReactNode } from "react";

export function ProjectTools({children}:{children:ReactNode}){
  const tr=useT();
  const target=useSceneTarget();
  const selection=useUiStore(s=>s.selectedIds.size>0);
  const append=target && !selection && target.scenes.length<8;
  const motionLabel=tr(append?"Add motion":"Motion drafts");
  const chatStreaming=useChatStore(s=>s.isStreaming);
  const projectId = useProjectStore((s) => s.projectId);
  const project = useProjectStore((s) => s.project);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const historyBusy = useProjectStore((s) => s.historyBusy);
  const historyError = useProjectStore((s) => s.historyError);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const setExportOpen = useUiStore((s) => s.setExportOpen);
  const loading = useProjectStore(s=>s.loading);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  return <div className="work-tools">
    <span className="project-title">{project?.name}</span>
          <button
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

          <div className="creation-tools" role="group" aria-label={tr("Motion")}>
            <button className="draft-trigger" title={motionLabel} aria-label={motionLabel} disabled={loading || chatStreaming || historyBusy} onClick={()=>append?addMotionScene(target.index):openDraft()}>
              <span aria-hidden="true">✦</span> <span>{motionLabel}</span>
            </button>
            <button className="video-trigger" title={tr("Code to video")} aria-label={tr("Code to video")} disabled={loading || historyBusy || chatStreaming} onClick={()=>{
              const ui=useUiStore.getState();
              ui.setIsPlaying(false);
              if(target)openVideoScene(target.index);
              else openVideoAt(ui.playheadMs);
            }}>
              <span aria-hidden="true">&lt;/&gt; </span><span>{tr(project?.tokens.videoSource?"Scenes":"Code to video")}</span>
            </button>
          </div>
          {historyError && <span role="alert" className="text-xs text-red-400">{historyError}</span>}
          {historyBusy && <span role="status" className="text-xs text-gray-400">{tr("Saving…")}</span>}
          {projectId && (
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
              disabled={!projectId}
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

export function Editor({agent, timeline, showAgent}: {agent: boolean; timeline: boolean; showAgent:()=>void}) {
  const tr = useT();
  const [height, setHeight] = useState(204);
  const hasLayers = useProjectStore(s => s.components.length > 0);
  const projectId = useProjectStore((s) => s.projectId);
  const reset = useProjectStore((s) => s.reset);
  const triggerReplay = useUiStore(s=>s.triggerReplay);
  const chatWidth = useUiStore((s) => s.chatWidth);
  const setChatWidth = useUiStore((s) => s.setChatWidth);
  const chatMessages = useChatStore((s) => s.messages);
  const chatStreaming = useChatStore((s) => s.isStreaming);
  const clearChat = useChatStore((s) => s.clear);

  useKeyboard();

  return (
    <div className="editor-layout flex h-full">
      <DraftStudio />
      <VideoStudio />
      {/* Project library */}
      <ConversationSidebar showAgent={showAgent} />

      {/* Agent Chat (resizable) */}
      <aside
        className={agent ? "agent-panel bg-panel flex flex-col flex-shrink-0" : "hidden"}
        style={{ width: chatWidth }}
      >
        <div className="px-4 py-2.5 border-b border-edge flex items-center gap-2 flex-shrink-0">
          {projectId && (
            <button
              onClick={() => reset()}
              className="text-xs text-gray-400 hover:text-accent transition-colors"
              title={tr("Close project")}
              aria-label={tr("Close project")}
            >
              ←
            </button>
          )}
          <span className="text-sm font-semibold text-gray-200 tracking-tight">{tr("Agent")}</span>
          {chatMessages.length > 0 && !chatStreaming && (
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
        <div className="flex-1 min-h-0">
          <ChatPanel />
        </div>
      </aside>

      {/* Resizable divider */}
      {agent && <ResizableDivider
        size={chatWidth}
        onResize={setChatWidth}
        min={280}
        max={560}
        side="left"
      />}

      {/* Motion Editor */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Editor body: Canvas | Right Panel */}
        <div className="stage-layout flex-1 min-h-0 flex">
          <div className="stage-wrap flex-1 min-w-0 p-2">
            <MotionCanvas />
          </div>
          <RightPanel />
        </div>


        {timeline && hasLayers && <ResizableDivider orientation="vertical" side="right" size={height} min={112} max={420} onResize={setHeight}/>}
        <div className="timeline-dock" hidden={!timeline || !hasLayers} style={{ height: hasLayers ? height : 44 }}>
          <TimelineBar onReplay={triggerReplay} />
        </div>

        {/* Status bar — project info, zoom, fps, playback, provider */}
        <StatusBar />
      </main>

      <ExportDialog />
      <PreviewOverlay />
      <ContextMenu />
      <ApiSettingsDialog />
    </div>
  );
}
