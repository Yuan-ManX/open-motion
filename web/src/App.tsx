import { useSceneEdit } from "./store/sceneEdit.js";
import { LanguageMenu } from "./i18n/LanguageMenu.js";
import { useT } from "./i18n/locale.js";
import { useEffect, useState } from "react";
import { useProjectStore } from "./store/projectStore.js";
import { useUiStore } from "./store/uiStore.js";
import * as api from "./api/endpoints.js";
import { modal } from "./components/chat/videoSession.js";
import { useDraftOpen } from "./components/chat/DraftStudio.js";
import { Editor, ProjectTools } from "./routes/Editor.js";
import { ShortcutsModal } from "./components/modals/ShortcutsModal.js";
import { CommandPalette } from "./components/modals/CommandPalette.js";
import { ErrorBoundary } from "./components/ErrorBoundary.js";

export default function App() {
  const tr = useT();
  const health = useUiStore((s) => s.health);
  const settingsOpen = useUiStore(s => s.settingsOpen);
  const [checked, setChecked] = useState(false);
  const setHealth = useUiStore((s) => s.setHealth);
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed);

  useEffect(() => {
    if (settingsOpen) return;
    let active = true;
    api.health()
      .then(value => { if (active) setHealth(value); })
      .catch(() => { if (active) setHealth(null); })
      .finally(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, [setHealth, settingsOpen]);

  const editing=useSceneEdit(s=>!!s.edit);
  const videoOpen = modal(s=>!!s.entry);
  const draftOpen = useDraftOpen();
  const studioOpen = videoOpen || draftOpen;
  const [agent, setAgent] = useState(true);
  const [expanded, setExpanded] = useState(false);
  useEffect(()=>{if (editing) setAgent(true);},[editing]);
  const [timeline, setTimeline] = useState(true);
  useEffect(()=>useUiStore.subscribe((ui,prev)=>{
    if ((ui.curvesOpen && !prev.curvesOpen) || (ui.timelineCommand!==prev.timelineCommand && ui.timelineCommand?.action.startsWith("reveal:"))) setTimeline(true);
  }),[]);
  const inspectorHidden = useUiStore(s => s.rightPanelCollapsed);
  const hideInspector = useUiStore(s => s.setRightPanelCollapsed);
  const [compact, setCompact] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const query = matchMedia("(max-width: 1023px)");
    const change = () => {
      setCompact(query.matches);
      setExpanded(false);
      hideInspector(query.matches);
      setSidebarCollapsed(true);
    };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, [hideInspector, setSidebarCollapsed]);
  useEffect(() => {
    if (compact && !inspectorHidden) {
      setExpanded(false);
      setSidebarCollapsed(true);
    }
  }, [compact, inspectorHidden, setSidebarCollapsed]);
  const closePanels = () => {
    setSidebarCollapsed(true);
    if (compact) hideInspector(true);
    setExpanded(false);
  };
  const showAgent = () => {
    if (compact) closePanels();
    setAgent(true);
    requestAnimationFrame(() => document.getElementById("motion-prompt")?.focus({ preventScroll: true }));
  };
  const newCanvas = () => {
    useProjectStore.getState().reset();
    const ui = useUiStore.getState();
    ui.setCanvasSize({ width: 960, height: 540 });
    ui.resetCanvasView();
    ui.triggerFitToScreen();
    useUiStore.setState({ studyPreview: null, rightPanelTab: "layers", rightPanelCategory: "design" });
    setSidebarCollapsed(true);
    hideInspector(compact);
    setTimeline(true);
    showAgent();
  };
  const overlay = studioOpen ? compact && expanded : !sidebarCollapsed || (compact && (expanded || !inspectorHidden));
  const back = () => document.querySelector<HTMLButtonElement>(".editor-surface .draft-close")?.click();
  useEffect(() => {
    if (!studioOpen) return;
    setAgent(true);
    setExpanded(false);
    setSidebarCollapsed(true);
  }, [studioOpen, setSidebarCollapsed]);
  useEffect(() => {
    if (!studioOpen || expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented ||
          useUiStore.getState().settingsOpen || document.querySelector("dialog[open], [data-drawing=true], [aria-haspopup][aria-expanded=true]")) return;
      e.preventDefault();
      back();
    };
    window.addEventListener("keydown", onKey,true);
    return () => window.removeEventListener("keydown", onKey,true);
  }, [studioOpen, expanded]);
  useEffect(() => {
    if (!overlay) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector('dialog[open], [role="dialog"]')) closePanels();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [overlay, compact]);

  return (
    <ErrorBoundary>
      <div data-studio={studioOpen} className="studio-shell h-dvh flex flex-col bg-ink text-gray-100">
        <nav className="flex items-center justify-between px-4 py-1.5 border-b border-edge bg-panel flex-shrink-0">
          <div className="workspace-brand flex items-center gap-2">
            <img src="/openmotion-mark.svg" width="30" alt="OpenMotion" />
            <span aria-hidden="true" className="text-sm font-semibold tracking-tight">OpenMotion</span>
            {studioOpen ? <button className="library-trigger" onClick={back}>← {tr("Back")}</button> :
            <button
              onClick={() => { if (compact) closePanels(); setSidebarCollapsed(!sidebarCollapsed); }}
              className="library-trigger"
              disabled={editing}
              title={sidebarCollapsed ? tr("Show projects") : tr("Hide projects")}
              aria-label={sidebarCollapsed ? tr("Show projects") : tr("Hide projects")}
              aria-expanded={!sidebarCollapsed}
            >
              <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.5"><path d="M2 6V4h6l2 2h8v10H2zM2 8h16"/></svg>
              {tr("Projects")}
            </button>}
          </div>
          {studioOpen ? <div className="studio-tools studio-focus">
            <LanguageMenu/>
            <button onClick={()=>useUiStore.getState().setSettingsOpen(true)}>{tr("API settings")}</button>
          </div> : <ProjectTools onNew={newCanvas}>
            <div className="studio-tools">
              <div className="workspace-switch">
                {[
                  { name: "Agent", active: agent, path: "M7 4v12M4 6h1m-1 3h1", toggle: () => { if (!agent) showAgent(); else { closePanels(); setAgent(false); } } },
                  { name: "Timeline", active: timeline, path: "M2 11h16M5 14h5", toggle: () => setTimeline(!timeline) },
                  { name: "Inspector", active: !inspectorHidden, path: "M13 4v12M15 6h1m-1 3h1", toggle: () => { if (compact) closePanels(); hideInspector(!inspectorHidden); } },
                ].map(item => <button key={item.name} title={tr(item.name)} aria-label={tr(item.name)} aria-pressed={item.active} onClick={item.toggle}>
                  <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.5"><rect x="2" y="3" width="16" height="14" rx="3"/><path d={item.path}/></svg>
                  <span>{tr(item.name)}</span>
                </button>)}
              </div>
            <LanguageMenu/>
            </div>
          </ProjectTools>}
        </nav>

        {checked && !health && (
          <div className="bg-red-950/60 border-b border-red-900 px-4 py-1.5 text-xs text-red-300 text-center">
            {tr("Backend unavailable on :7000 — start it with `npm -w @openmotion/server run dev`.")}
          </div>
        )}

        <div className="relative flex-1 min-h-0">
          <Editor studioOpen={studioOpen} agent={studioOpen || agent} timeline={timeline} showAgent={showAgent}
            docked={compact && !expanded} toggleSize={compact ? () => setExpanded(!expanded) : undefined} />
          {overlay && <button aria-label={tr("Close panel")} className="drawer-shade"
            onClick={() => compact ? closePanels() : setSidebarCollapsed(true)} />}
        </div>

        <ShortcutsModal />
        <CommandPalette showAgent={showAgent} onNew={newCanvas} />
      </div>
    </ErrorBoundary>
  );
}
