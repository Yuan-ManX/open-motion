import { useT } from "../../i18n/locale.js";
import type { ComponentBox } from "./MultiSelectGizmo.js";
import { LayerIcon } from "../common/LayerControls.js";
import { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import * as api from "../../api/endpoints.js";
import type { MagicSuggestion } from "../../api/endpoints.js";


/**
 * Floating quick-action toolbar that appears above the selected component.
 * Provides one-click access to AI magic improvements, duplicate, delete,
 * lock, z-order, and solo.
 */
export function QuickActionBar({ box, showAgent }: { box: ComponentBox; showAgent: () => void }) {
  const tr = useT();
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const components = useProjectStore((s) => s.components);
  const projectId = useProjectStore((s) => s.projectId);
  const canvasSize = useUiStore(s => s.canvasSize);
  const canvasZoom = useUiStore((s) => s.canvasZoom);
  const lockedIds = useUiStore((s) => s.lockedIds);
  const toggleLock = useUiStore((s) => s.toggleLock);
  const soloedId = useUiStore((s) => s.soloedId);
  const setSoloedId = useUiStore((s) => s.setSoloedId);
  const selectComponent = useUiStore((s) => s.selectComponent);
  const patchComponentLocal = useProjectStore((s) => s.patchComponentLocal);

  const [magicOpen, setMagicOpen] = useState(false);
  const [magic, setMagic] = useState<MagicSuggestion[] | null>(null);
  const [magicLoading, setMagicLoading] = useState(false);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);
  const magicRef = useRef<HTMLDivElement | null>(null);

  // Close the magic popover on outside click / Escape.
  useEffect(() => {
    if (!magicOpen) return;
    const onDown = (e: MouseEvent) => {
      if (magicRef.current && !magicRef.current.contains(e.target as Node)) {
        setMagicOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMagicOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [magicOpen]);

  if (!selectedId || !projectId) return null;

  const component = components.find((c) => c.id === selectedId);
  if (!component) return null;

  const { left, top, width, height } = box;
  const margin = Math.min(canvasSize.width / 2, 169 / canvasZoom);
  const barLeft = Math.max(margin, Math.min(left + width / 2, canvasSize.width - margin));
  const above = top * canvasZoom >= 44;
  const effectiveTop = above ? top - 10 / canvasZoom : top + height + 8 / canvasZoom;

  const isLocked = lockedIds.has(selectedId);
  const isSoloed = soloedId === selectedId;

  const handleDuplicate = async () => {
    if (!projectId || !selectedId) return;
    try {
      const dup = await api.duplicateComponent(projectId, selectedId);
      const store = useProjectStore.getState();
      if (store.projectId !== projectId) return;
      store.addComponentLocal(dup);
      if (useUiStore.getState().selectedComponentId === selectedId) selectComponent(dup.id);
    } catch {
      if (useProjectStore.getState().projectId === projectId) useProjectStore.setState({ historyError: "Could not duplicate layer." });
    }
  };

  const handleDelete = async () => {
    if (!projectId || !selectedId) return;
    try {
      await api.removeComponent(projectId, selectedId);
      const store = useProjectStore.getState();
      if (store.projectId === projectId) store.removeComponentLocal(selectedId);
    } catch {
      if (useProjectStore.getState().projectId === projectId) useProjectStore.setState({ historyError: "Could not delete layer." });
    }
  };

  const handleZOrder = async (action: "to-front" | "to-back" | "forward" | "backward") => {
    if (!projectId || !selectedId) return;
    const ids = components.map((c) => c.id);
    const idx = ids.indexOf(selectedId);
    if (idx === -1) return;

    let newIds = [...ids];
    if (action === "to-front") {
      newIds = newIds.filter((id) => id !== selectedId);
      newIds.push(selectedId);
    } else if (action === "to-back") {
      newIds = newIds.filter((id) => id !== selectedId);
      newIds.unshift(selectedId);
    } else if (action === "forward" && idx < ids.length - 1) {
      [newIds[idx], newIds[idx + 1]] = [newIds[idx + 1], newIds[idx]];
    } else if (action === "backward" && idx > 0) {
      [newIds[idx], newIds[idx - 1]] = [newIds[idx - 1], newIds[idx]];
    }

    try {
      const updated = await api.reorderComponents(projectId, newIds);
      const store = useProjectStore.getState();
      if (store.projectId === projectId) store.applySpecUpdate(updated);
    } catch {
      if (useProjectStore.getState().projectId === projectId) useProjectStore.setState({ historyError: "Could not reorder layers." });
    }
  };

  const openMagic = async () => {
    if (!projectId || !selectedId) return;
    setMagicOpen((v) => !v);
    if (magicOpen) return;
    setMagic(null);
    setMagicLoading(true);
    try {
      const res = await api.getComponentMagic(projectId, selectedId);
      setMagic(res.suggestions ?? []);
    } catch {
      setMagic([]);
    } finally {
      setMagicLoading(false);
    }
  };

  const applyMagic = async (suggestion: MagicSuggestion) => {
    if (!projectId || !selectedId) return;
    // Optimistic local update so the canvas reflects the change instantly and
    // the edit lands on the undo stack, then persist to the backend.
    patchComponentLocal(selectedId, suggestion.patch);
    setAppliedLabel(suggestion.label);
    setMagicOpen(false);
    window.setTimeout(() => setAppliedLabel((cur) => (cur === suggestion.label ? null : cur)), 1400);
    try {
      await api.patchComponent(projectId, selectedId, suggestion.patch);
    } catch {
      // Reconcile with the server on failure so the optimistic state does not drift.
      if (useProjectStore.getState().projectId === projectId) void useProjectStore.getState().loadProject(projectId);
    }
  };

  const buttonClass =
    "w-6 h-6 flex items-center justify-center text-[10px] text-gray-400 hover:text-gray-100 hover:bg-panel2 rounded transition-colors";

  return (
    <div
      className="layer-quickbar absolute z-50 flex items-center gap-0.5 bg-panel border border-edge rounded-md px-1 py-0.5 shadow-lg pointer-events-auto"
      style={{
        left: `${barLeft}px`,
        top: `${effectiveTop}px`,
        transform: `translate(-50%, ${above ? "-100%" : "0%"}) scale(${1 / canvasZoom})`,
        transformOrigin: above ? "center bottom" : "center top",
      }}
      ref={magicRef}
    >
      <button type="button" className="layer-agent" onClick={() => { setMagicOpen(false); showAgent(); }}
        title={tr("AI Agent")} aria-controls="motion-prompt">
        {tr("Agent")}
      </button>
      <button
        className={`${buttonClass} ${magicOpen ? "text-black bg-accent hover:bg-accent2" : ""}`}
        onClick={() => void openMagic()}
        title={tr("AI improvements")}
        aria-label="Show AI improvement suggestions"
        aria-expanded={magicOpen}
      >
        <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          <path d="m8 3 2 6 6 2-6 2-2 6-2-6-5-2 5-2zM15 1v6m-3-3h6"/>
        </svg>
      </button>
      <div className="w-px h-4 bg-edge mx-0.5" />
      <button
        className={buttonClass}
        onClick={handleDuplicate}
        title={tr("Duplicate")}
        aria-label={tr("Duplicate component")}
      >
        ⧉
      </button>
      <button
        className={`${buttonClass} ${isLocked ? "text-gray-100 bg-panel2" : ""}`}
        onClick={() => toggleLock(selectedId)}
        title={isLocked ? tr("Unlock") : tr("Lock")}
        aria-label={isLocked ? "Unlock component" : "Lock component"}
        aria-pressed={isLocked}
      >
        <LayerIcon kind="lock" active={isLocked} />
      </button>
      <button
        className={`${buttonClass} ${isSoloed ? "text-gray-100 bg-panel2" : ""}`}
        onClick={() => setSoloedId(isSoloed ? null : selectedId)}
        title={isSoloed ? tr("Un-solo") : tr("Solo")}
        aria-label={isSoloed ? "Un-solo component" : "Solo component"}
        aria-pressed={isSoloed}
      >
        ⊙
      </button>
      <div className="w-px h-4 bg-edge mx-0.5" />
      <button
        className={buttonClass}
        onClick={() => void handleZOrder("forward")}
        title={tr("Bring forward")}
        aria-label={tr("Bring forward")}
      >
        ▲
      </button>
      <button
        className={buttonClass}
        onClick={() => void handleZOrder("backward")}
        title={tr("Send backward")}
        aria-label={tr("Send backward")}
      >
        ▼
      </button>
      <button
        className={buttonClass}
        onClick={() => void handleZOrder("to-front")}
        title={tr("Bring to front")}
        aria-label={tr("Bring to front")}
      >
        ⤒
      </button>
      <button
        className={buttonClass}
        onClick={() => void handleZOrder("to-back")}
        title={tr("Send to back")}
        aria-label={tr("Send to back")}
      >
        ⤓
      </button>
      <div className="w-px h-4 bg-edge mx-0.5" />
      <button
        className={`${buttonClass} hover:text-red-400`}
        onClick={handleDelete}
        title={tr("Delete")}
        aria-label={tr("Delete component")}
      >
        ✕
      </button>

      {magicOpen && (
        <div
          className="absolute left-1/2 top-full mt-1 w-60 rounded-md border border-edge bg-panel shadow-xl p-1 text-xs"
          style={{ transform: `translateX(-50%) scale(${canvasZoom})`, transformOrigin: "top center" }}
        >
          <div className="px-2 py-1.5 flex items-center justify-between">
            <span className="font-semibold text-gray-100">{tr("AI improvements")}</span>
            {magic && magic.length > 0 && (
              <span className="text-[10px] text-gray-400">{magic.length} suggested</span>
            )}
          </div>
          <div className="border-t border-edge my-0.5" />
          {magicLoading ? (
            <div className="px-2 py-2 text-gray-400">{tr("Analyzing…")}</div>
          ) : magic && magic.length === 0 ? (
            <div className="px-2 py-2 text-gray-400">
              No improvements suggested — this component looks polished.
            </div>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {magic?.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => void applyMagic(s)}
                    className="w-full text-left rounded px-2 py-1.5 hover:bg-panel2 transition-colors"
                  >
                    <div className="text-gray-100">{s.label}</div>
                    <div className="text-[10px] text-gray-400 leading-tight">{s.description}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {appliedLabel && !magicOpen && (
        <div
          className="absolute left-1/2 -top-7 whitespace-nowrap rounded bg-accent px-2 py-0.5 text-[10px] font-medium text-black shadow"
          style={{ transform: `translateX(-50%) scale(${canvasZoom})`, transformOrigin: "bottom center" }}
        >
          Applied: {appliedLabel}
        </div>
      )}
    </div>
  );
}
