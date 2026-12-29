import { useStudioActions } from "../layout/SceneContext.js";
import { panelTools } from "../layout/panelTools.js";
import { useT } from "../../i18n/locale.js";
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useUiStore } from "../../store/uiStore.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useChatStore } from "../../store/chatStore.js";
import * as api from "../../api/endpoints.js";

interface Command {
  id: string;
  label: string;
  hint: string;
  group: string;
  shortcut?: string;
  icon?:string;
  action: () => void;
  disabled?: boolean;
}

/** Quick-access command palette opened with Cmd/Ctrl+K. */
export function CommandPalette({showAgent}:{showAgent:()=>void}) {
  const studio=useStudioActions();
  const tr = useT();
  const toolsOnly=useUiStore(s=>s.toolsOnly);
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setExportOpen = useUiStore((s) => s.setExportOpen);
  const setRightPanelTab = useUiStore((s) => s.setRightPanelTab);
  const setRightPanelCategory = useUiStore((s) => s.setRightPanelCategory);
  const setRightPanelCollapsed = useUiStore((s) => s.setRightPanelCollapsed);
  const rightPanelCollapsed = useUiStore((s) => s.rightPanelCollapsed);
  const setTemplatesBrowseMode = useUiStore((s) => s.setTemplatesBrowseMode);
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed);
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const triggerReplay = useUiStore((s) => s.triggerReplay);
  const selectComponent = useUiStore((s) => s.selectComponent);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const setSnapToGrid = useUiStore((s) => s.setSnapToGrid);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const setAutoKeyframe = useUiStore((s) => s.setAutoKeyframe);
  const autoKeyframe = useUiStore((s) => s.autoKeyframe);
  const setShowMotionPaths = useUiStore((s) => s.setShowMotionPaths);
  const showMotionPaths = useUiStore((s) => s.showMotionPaths);
  const resetCanvasView = useUiStore((s) => s.resetCanvasView);
  const setTimelineCommand = useUiStore((s) => s.setTimelineCommand);

  const projectId = useProjectStore((s) => s.projectId);
  const loadProject = useProjectStore((s) => s.loadProject);
  const reset = useProjectStore((s) => s.reset);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const components = useProjectStore((s) => s.components);
  const removeComponentLocal = useProjectStore((s) => s.removeComponentLocal);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleNewProject = useCallback(async () => {
    const p = await api.createProject({ name: "Untitled motion" });
    await loadProject(p.id);
  }, [loadProject]);

  const handleDuplicate = useCallback(async () => {
    if (!selectedId || !projectId) return;
    const clone = await api.duplicateComponent(projectId, selectedId);
    const current = useProjectStore.getState();
    if (current.projectId !== projectId) return;
    current.addComponentLocal(clone);
    selectComponent(clone.id);
  }, [selectedId, projectId, selectComponent]);

  const handleDelete = useCallback(async () => {
    if (!selectedId || !projectId) return;
    await api.removeComponent(projectId, selectedId);
    removeComponentLocal(selectedId);
    selectComponent(null);
  }, [selectedId, projectId, removeComponentLocal, selectComponent]);

  // Quick-prompt dispatch: sends a prompt to the agent and surfaces the chat
  // panel so the user sees the streamed response. Used by the Agent group in
  // the command palette for one-click common requests.
  const handleAgentPrompt = useCallback((prompt: string) => {
    if (!projectId) return;
    showAgent();
    useChatStore.getState().send(projectId, prompt);
  }, [projectId, showAgent]);

  const commands = useMemo<Command[]>(() => {
    const hasProject = !!projectId;
    const hasSelection = !!selectedId;
    return [
      // --- Project ---
      { id: "new-project", label: "New Project", hint: "Create a blank motion project", group: "Project", action: () => void handleNewProject(), disabled: false },
      { id: "edit-video", label: studio.videoLabel, hint: studio.videoLabel==="Scenes"?"Code to video":"", group: "Project", action: studio.video, disabled: studio.disabled },
      { id: "edit-motion", label: studio.motionLabel, hint: "", group: "Project", action: studio.motion, disabled: studio.disabled },
      { id: "browse-templates", label: "Browse Templates", hint: "Open the template gallery", group: "Project", action: () => { setRightPanelCategory("assets"); setRightPanelTab("templates"); setTemplatesBrowseMode("templates"); if (rightPanelCollapsed) setRightPanelCollapsed(false); } },
      { id: "search-catalog", label: "Search Catalog", hint: "Search recipes, styles, shaders, themes, arcs across every resource", group: "Project", action: () => { setRightPanelCategory("assets"); setRightPanelTab("templates"); setTemplatesBrowseMode("catalog"); if (rightPanelCollapsed) setRightPanelCollapsed(false); } },
      { id: "skills", label: "Open Skills", hint: "Browse AI-callable skills", group: "Project", action: () => { setRightPanelCategory("assets"); setRightPanelTab("skills"); } },
      { id: "export", label: "Export Project", hint: "Export as HTML, CSS, JSON, or React", group: "Project", shortcut: "⌘E", action: () => setExportOpen(true), disabled: !hasProject },
      { id: "close-project", label: "Close Project", hint: "Return to the home panel", group: "Project", action: () => reset(), disabled: !hasProject },

      ...panelTools.map(tool=>({
        id:"goto-"+tool.id,label:tool.label,hint:"",group:tool.group,icon:tool.icon,
        action:()=>{setRightPanelCategory(tool.category);setRightPanelTab(tool.id);},
      })),

      // --- View ---
      { id: "toggle-sidebar", label: "Toggle Sidebar", hint: sidebarCollapsed ? "Show the left sidebar" : "Hide the left sidebar", group: "View", action: () => setSidebarCollapsed(!sidebarCollapsed) },
      { id: "toggle-right-panel", label: "Toggle Right Panel", hint: rightPanelCollapsed ? "Expand the right panel" : "Collapse the right panel", group: "View", action: () => setRightPanelCollapsed(!rightPanelCollapsed) },
      { id: "toggle-snap", label: snapToGrid ? "Disable Snap to Grid" : "Enable Snap to Grid", hint: "Align drags to playhead and edges", group: "View", action: () => setSnapToGrid(!snapToGrid) },
      { id: "toggle-auto-keyframe", label: autoKeyframe ? "Disable Auto-Keyframe" : "Enable Auto-Keyframe", hint: "Record property changes as keyframes", group: "View", action: () => setAutoKeyframe(!autoKeyframe) },
      { id: "toggle-motion-paths", label: showMotionPaths ? "Hide Motion Paths" : "Show Motion Paths", hint: "Visualize motion trajectories on canvas", group: "View", action: () => setShowMotionPaths(!showMotionPaths) },
      { id: "reset-canvas", label: "Reset Canvas View", hint: "Reset zoom and pan to default", group: "View", action: () => resetCanvasView() },

      // --- Playback ---
      { id:"compare-motion", label:"Compare reduced motion", hint:"Use current frame", group:"Playback",
        action:()=>{const ui=useUiStore.getState();ui.setPreviewOpen(true,ui.playheadMs);}, disabled:!hasProject || !components.length },
      { id: "replay", label: "Replay Animation", hint: "Replay the current motion", group: "Playback", shortcut: "⇧R", action: () => triggerReplay(), disabled: !hasProject },
      { id: "play-pause", label: "Play / Pause", hint: "Toggle timeline playback", group: "Playback", shortcut: "P", action: () => setTimelineCommand("togglePlay"), disabled: !hasProject },
      { id: "step-forward", label: "Step Forward", hint: "Advance one frame", group: "Playback", shortcut: ".", action: () => setTimelineCommand("stepForward"), disabled: !hasProject },
      { id: "step-backward", label: "Step Backward", hint: "Go back one frame", group: "Playback", shortcut: ",", action: () => setTimelineCommand("stepBackward"), disabled: !hasProject },
      { id: "jump-start", label: "Jump to Start", hint: "Move playhead to beginning", group: "Playback", shortcut: "Home", action: () => setTimelineCommand("jumpStart"), disabled: !hasProject },
      { id: "jump-end", label: "Jump to End", hint: "Move playhead to end", group: "Playback", shortcut: "End", action: () => setTimelineCommand("jumpEnd"), disabled: !hasProject },
      { id: "fit-view", label: "Fit Timeline", hint: "Reset timeline zoom to fit", group: "Playback", shortcut: "F", action: () => setTimelineCommand("fitView"), disabled: !hasProject },
      { id: "add-marker", label: "Add Marker", hint: "Place a marker at the playhead", group: "Playback", shortcut: "M", action: () => setTimelineCommand("addMarker"), disabled: !hasProject },

      // --- Edit ---
      { id: "undo", label: "Undo", hint: "Undo the last change", group: "Edit", shortcut: "⌘Z", action: () => undo(), disabled: !canUndo },
      { id: "redo", label: "Redo", hint: "Redo the last undone change", group: "Edit", shortcut: "⌘⇧Z", action: () => redo(), disabled: !canRedo },

      // --- Component ---
      { id: "duplicate", label: "Duplicate Component", hint: "Clone the selected component", group: "Component", shortcut: "⌘D", action: () => void handleDuplicate(), disabled: !hasSelection },
      { id: "delete", label: "Delete Component", hint: "Remove the selected component", group: "Component", shortcut: "⌫", action: () => void handleDelete(), disabled: !hasSelection },
      { id: "deselect", label: "Deselect", hint: "Clear the current selection", group: "Component", shortcut: "Esc", action: () => selectComponent(null), disabled: !hasSelection },

      // --- Agent (quick prompts) ---
      // One-click prompts that dispatch a chat message to the agent. Each
      // chip maps to a common request the agent already understands, so the
      // user can act without typing. Disabled when no project is loaded.
      { id: "agent-analyze", label: "Agent: Analyze Motion", hint: "Ask the agent to critique the current motion", group: "Agent", action: () => handleAgentPrompt("Analyze the current motion for quality, restraint, and rhythm. Suggest improvements."), disabled: !hasProject },
      { id: "agent-bouncy", label: "Agent: Make It Bouncy", hint: "Apply a bouncy easing to the scene", group: "Agent", action: () => handleAgentPrompt("Make the motion feel bouncy and playful."), disabled: !hasProject },
      { id: "agent-calm", label: "Agent: Make It Calmer", hint: "Soften the scene and reduce motion density", group: "Agent", action: () => handleAgentPrompt("Make the scene calmer — soften easing, lengthen durations, and reduce simultaneous starts."), disabled: !hasProject },
      { id: "agent-stagger", label: "Agent: Add Stagger", hint: "Stagger component entrances", group: "Agent", action: () => handleAgentPrompt("Add a staggered cascade entrance across all components."), disabled: !hasProject },
      { id: "agent-variant", label: "Agent: Generate Variant", hint: "Produce an alternative version of the motion", group: "Agent", action: () => handleAgentPrompt("Generate an alternative variant of the current motion."), disabled: !hasProject },
      { id: "agent-a11y", label: "Agent: Check Accessibility", hint: "Audit motion for vestibular risks", group: "Agent", action: () => handleAgentPrompt("Check the motion for accessibility and vestibular risks, and gate risky motion behind prefers-reduced-motion."), disabled: !hasProject },
      { id: "agent-surprise", label: "Agent: Surprise Me", hint: "Generate a divergent creative motion idea", group: "Agent", action: () => handleAgentPrompt("Surprise me with a creative, unexpected motion variation."), disabled: !hasProject },
      { id: "agent-export-html", label: "Agent: Export as HTML", hint: "Export the project as standalone HTML", group: "Agent", action: () => handleAgentPrompt("Export the project as a standalone HTML file."), disabled: !hasProject },

      // --- Help ---
      { id: "shortcuts", label: "Keyboard Shortcuts", hint: "Show the shortcut reference", group: "Help", shortcut: "⌘/", action: () => setShortcutsOpen(true) },
    ];
  }, [studio, projectId, selectedId, components.length, canUndo, canRedo, handleNewProject, handleAgentPrompt, setRightPanelTab, setRightPanelCategory, setExportOpen, triggerReplay, undo, redo, handleDuplicate, handleDelete, selectComponent, reset, setShortcutsOpen, sidebarCollapsed, setSidebarCollapsed, rightPanelCollapsed, setRightPanelCollapsed, setTemplatesBrowseMode, snapToGrid, setSnapToGrid, autoKeyframe, setAutoKeyframe, showMotionPaths, setShowMotionPaths, resetCanvasView, setTimelineCommand]);

  const filtered = useMemo(() => {
    const pool=toolsOnly?commands.filter(c=>c.id.startsWith("goto-")):commands;
    if (!query.trim()) return pool;
    const q = query.toLowerCase();
    return pool.filter(
      (c) => [c.label,c.hint,c.group].some(text => text.toLowerCase().includes(q) || tr(text).toLowerCase().includes(q)),
    );
  }, [commands, query, tr, toolsOnly]);

  useEffect(() => {
    setActiveIndex(Math.max(0,filtered.findIndex(c=>!c.disabled)));
  }, [query,toolsOnly]);
  useEffect(()=>{
    if(open)inputRef.current?.parentElement?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({block:"nearest"});
  },[activeIndex,open,query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.focus();
    }
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0,Math.min(i + 1, filtered.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const cmd = filtered[activeIndex];
      if (cmd && !cmd.disabled) {
        cmd.action();
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  if (!open) return null;

  let lastGroup = "";

  return (
    <div
      role="dialog" aria-label={tr(toolsOnly?"All tools":"Command palette search")}
      className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12dvh] bg-black/60 backdrop-blur-sm"
      onKeyDown={e=>{e.stopPropagation();if(e.key==="Escape")setOpen(false);}}
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg bg-panel border border-edge rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={tr(toolsOnly?"All tools":"Type a command…")}
          className="w-full px-4 py-3 bg-transparent border-b border-edge text-sm text-gray-100 placeholder-gray-600 focus:outline-none"
          aria-label={tr("Command palette search")}
        />
        <div className="command-list overflow-y-auto py-1">
          {filtered.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-gray-600">{tr("No commands found.")}</div>
          )}
          {filtered.map((cmd, i) => {
            const showGroup = cmd.group !== lastGroup;
            lastGroup = cmd.group;
            return (
              <div key={cmd.id}>
                {showGroup && (
                  <div className="px-3 pt-2 pb-0.5 text-[9px] uppercase tracking-wide text-gray-600">
                    {tr(cmd.group)}
                  </div>
                )}
                <button
                  onClick={() => {
                    if (!cmd.disabled) {
                      cmd.action();
                      setOpen(false);
                    }
                  }}
                  aria-current={i===activeIndex}
                  disabled={cmd.disabled}
                  className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${
                    i === activeIndex && !cmd.disabled
                      ? "bg-accent/15 text-accent"
                      : cmd.disabled
                        ? "text-gray-700 cursor-not-allowed"
                        : "text-gray-300 hover:bg-panel2"
                  }`}
                >
                  {cmd.icon && <span aria-hidden="true" className="tool-glyph">{cmd.icon}</span>}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm">{tr(cmd.label)}</div>
                    {cmd.hint && <div className="text-[10px] text-gray-600 truncate">{tr(cmd.hint)}</div>}
                  </div>
                  {cmd.shortcut && (
                    <span className="text-[10px] text-gray-600 font-mono bg-panel2 px-1.5 py-0.5 rounded border border-edge">
                      {cmd.shortcut}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="px-4 py-1.5 border-t border-edge flex items-center gap-3 text-[9px] text-gray-600">
          <span>{tr("↑↓ navigate")}</span>
          <span>{tr("↵ select")}</span>
          <span>{tr("esc close")}</span>
        </div>
      </div>
    </div>
  );
}
