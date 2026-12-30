import { useComposition } from "./components/chat/videoSession.js";
import { LanguageMenu } from "./i18n/LanguageMenu.js";
import { useT } from "./i18n/locale.js";
import { useEffect, useState } from "react";
import { useUiStore } from "./store/uiStore.js";
import * as api from "./api/endpoints.js";
import { Editor, ProjectTools } from "./routes/Editor.js";
import { ShortcutsModal } from "./components/modals/ShortcutsModal.js";
import { CommandPalette } from "./components/modals/CommandPalette.js";
import { ErrorBoundary } from "./components/ErrorBoundary.js";

export default function App() {
  const tr = useT();
  const health = useUiStore((s) => s.health);
  const setHealth = useUiStore((s) => s.setHealth);
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed);

  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, [setHealth]);

  const [agent, setAgent] = useState(() => window.innerWidth >= 1024);
  const [timeline, setTimeline] = useState(true);
  const inspectorHidden = useUiStore(s => s.rightPanelCollapsed);
  const hideInspector = useUiStore(s => s.setRightPanelCollapsed);
  const [compact, setCompact] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const query = matchMedia("(max-width: 1023px)");
    const change = () => {
      setCompact(query.matches);
      setAgent(!query.matches);
      hideInspector(query.matches);
      setSidebarCollapsed(true);
    };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, [hideInspector, setSidebarCollapsed]);
  useEffect(() => {
    if (compact && !inspectorHidden) {
      setAgent(false);
      setSidebarCollapsed(true);
    }
  }, [compact, inspectorHidden, setSidebarCollapsed]);
  const closePanels = () => {
    setSidebarCollapsed(true);
    hideInspector(true);
    setAgent(false);
  };
  const showAgent = () => {
    if (compact) closePanels();
    setAgent(true);
  };
  const composing=useComposition(s=>!!s.entry);
  const overlay = !composing && compact && (agent || !inspectorHidden || !sidebarCollapsed);
  useEffect(() => {
    if (!overlay) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) closePanels();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [overlay]);
  const ok = !!health;

  return (
    <ErrorBoundary>
      <div className="studio-shell h-dvh flex flex-col bg-ink text-gray-100">
        <nav className="flex items-center justify-between px-4 py-1.5 border-b border-edge bg-panel flex-shrink-0">
          <div className="flex items-center gap-2">
            {!composing && <button
              onClick={() => { if (compact) closePanels(); setSidebarCollapsed(!sidebarCollapsed); }}
              className="w-7 h-7 rounded-md text-gray-400 hover:text-gray-200 hover:bg-panel2 flex items-center justify-center transition-colors"
              title={sidebarCollapsed ? tr("Show projects") : tr("Hide projects")}
              aria-label={sidebarCollapsed ? tr("Show projects") : tr("Hide projects")}
              aria-expanded={!sidebarCollapsed}
            >
              <svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.5"><rect x="2" y="3" width="16" height="14" rx="3"/><path d="M8 3v14"/></svg>
            </button>}
            <img src="/openmotion-mark.svg" width="30" alt="" /><span className="hidden sm:inline text-sm font-semibold tracking-tight">OpenMotion</span>
          </div>
          <ProjectTools>
            <div className="studio-tools">
              <div className="workspace-switch">
                {[
                  { name: "Agent", active: agent, path: "M7 4v12M4 6h1m-1 3h1", toggle: () => { if (compact && !composing) closePanels(); setAgent(!agent); } },
                  { name: "Timeline", active: timeline, path: "M2 11h16M5 14h5", toggle: () => setTimeline(!timeline) },
                  { name: "Inspector", active: !inspectorHidden, path: "M13 4v12M15 6h1m-1 3h1", toggle: () => { if (compact) closePanels(); hideInspector(!inspectorHidden); } },
                ].filter(item=>!composing || item.name!=="Inspector").map(item => <button key={item.name} title={tr(item.name)} aria-label={tr(item.name)} aria-pressed={item.active} onClick={item.toggle}>
                  <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.5"><rect x="2" y="3" width="16" height="14" rx="3"/><path d={item.path}/></svg>
                  <span>{tr(item.name)}</span>
                </button>)}
              </div>
            <LanguageMenu/>
            </div>
          </ProjectTools>
        </nav>

        {!ok && (
          <div className="bg-red-950/60 border-b border-red-900 px-4 py-1.5 text-xs text-red-300 text-center">
            {tr("Backend unavailable on :7000 — start it with `npm -w @openmotion/server run dev`.")}
          </div>
        )}

        <div className="relative flex-1 min-h-0">
          <Editor agent={agent} timeline={timeline} showAgent={showAgent} />
          {overlay && <button aria-label={tr("Close panel")} className="drawer-shade" onClick={closePanels} />}
        </div>

        <ShortcutsModal />
        <CommandPalette showAgent={showAgent} />
      </div>
    </ErrorBoundary>
  );
}
