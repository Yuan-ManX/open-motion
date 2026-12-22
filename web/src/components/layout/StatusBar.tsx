import { useT } from "../../i18n/locale.js";
import { useEffect, useState, useMemo } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import * as api from "../../api/endpoints.js";

/**
 * Thin status bar pinned to the bottom of the editor main area.
 * Surfaces project info, zoom, FPS, selection, playback and provider mode.
 */
export function StatusBar() {
  const tr = useT();
  const project = useProjectStore((s) => s.project);
  const videoFps=Number(project?.tokens.videoFps);
  const components = useProjectStore((s) => s.components);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const locked=useUiStore(s=>s.lockedIds.size);
  const hidden=useUiStore(s=>s.hiddenIds.size);
  const speed=useUiStore(s=>s.playbackSpeed);
  const canvasZoom = useUiStore((s) => s.canvasZoom);
  const isPlaying = useUiStore((s) => s.isPlaying);
  const playheadMs = useUiStore((s) => s.playheadMs);

  const [fps, setFps] = useState(0);
  const [providerMode, setProviderMode] = useState<string>("");

  // Fetch provider mode once on mount.
  useEffect(() => {
    let cancelled = false;
    api
      .listProviders()
      .then((status) => {
        if (!cancelled) setProviderMode(status.mode);
      })
      .catch(() => {
        /* ignore — status bar is non-critical */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Only measure display refresh for projects without a fixed frame rate.
  useEffect(() => {
    if(videoFps) return;
    let frameCount = 0;
    let lastTime = performance.now();
    let rafId = 0;
    const loop = (now: number) => {
      frameCount++;
      const elapsed = now - lastTime;
      if (elapsed >= 1000) {
        setFps(Math.round((frameCount * 1000) / elapsed));
        frameCount = 0;
        lastTime = now;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [videoFps]);

  const selectedComponent = useMemo(()=>components.find(c=>c.id===selectedId),[components,selectedId]);

  // Compute total animation duration across all components
  const totalDuration = useMemo(()=>components.reduce((max, c) => {
    const iters = c.iterationCount === "infinite" ? 1 : Number(c.iterationCount) || 1;
    return Math.max(max, c.delayMs + c.durationMs * iters);
  }, 0),[components]);

  return (
    <div className="h-6 bg-panel border-t border-edge text-[10px] text-gray-500 font-mono flex items-center gap-2 px-3 flex-shrink-0 whitespace-nowrap overflow-hidden">
      <span>{components.length} {components.length===1?tr("layer"):tr("layers")}</span>
      {hidden>0 && <span>{hidden} {tr("hidden")}</span>}
      {locked>0 && <span>{locked} {tr("locked")}</span>}
      <Sep />
      <span>{Math.round(canvasZoom * 100)}%</span>
      <Sep />
      <span title={videoFps?tr("Video frame rate"):tr("Display refresh rate")}>{videoFps||fps} fps</span>
      <Sep />
      <span className={isPlaying ? "text-accent" : "text-gray-500"}>
        {isPlaying ? tr("▶ playing") : tr("⏸ paused")}
      </span>
      {speed!==1 && <span>{speed}×</span>}
      {playheadMs != null && (
        <>
          <Sep />
          <span className="text-gray-400">{Math.round(playheadMs)}ms</span>
        </>
      )}
      {totalDuration > 0 && (
        <>
          <Sep />
          <span className="text-gray-700">/ {Math.round(totalDuration)}ms</span>
        </>
      )}
      {selectedIds.size > 1 && (
        <>
          <Sep />
          <span className="text-accent">{selectedIds.size} {tr("selected")}</span>
        </>
      )}
      {selectedComponent && (
        <>
          <Sep />
          <span className="truncate max-w-[140px]" title={selectedComponent.name}>
            {selectedComponent.name}
          </span>
        </>
      )}
      <div className="ml-auto flex items-center gap-3">
        {providerMode && (
          <span className="uppercase tracking-wide text-gray-500">{providerMode}</span>
        )}
      </div>
    </div>
  );
}

function Sep() {
  return <span className="text-gray-700">·</span>;
}
