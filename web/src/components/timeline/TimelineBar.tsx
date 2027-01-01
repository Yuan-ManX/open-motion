import { CurveButton } from "./CurveDock.js";
import { easingCurve } from "../../motion/curves.js";
import { useT } from "../../i18n/locale.js";
import { StarterClips } from "../canvas/CanvasEmptyState.js";
import { openSceneEffects, openVideoScene } from "../chat/videoSession.js";
import { useChatStore } from "../../store/chatStore.js";
import { LayerIcon, useLayerSelection } from "../common/LayerControls.js";
import { useMemo, useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import { TrackTiming } from "./TrackTiming.js";
import { commitTrackTiming, saveLayerKeys, useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { pasteLayers, useClipboardStore } from "../../store/clipboardStore.js";
import { buildMotionDna } from "../../motion/dna.js";
import * as api from "../../api/endpoints.js";
import type { MotionComponent } from "@openmotion/shared";

function componentSpan(durationMs: number, delayMs: number, iterationCount: number | "infinite"): number {
  const iters = iterationCount === "infinite" ? 1 : Number(iterationCount) || 1;
  return delayMs + durationMs * iters;
}

/** Map a Motion DNA easing token to a Tailwind color class for the timeline bar. */
function dnaEasingColor(dna: string): string {
  const easing = dna.split("|")[0];
  const colorMap: Record<string, string> = {
    BOUNCE: "bg-white/40 border-white/50",
    SMOOTH: "bg-white/25 border-white/30",
    SNAPPY: "bg-white/35 border-white/40",
    SPRING: "bg-white/20 border-white/25",
    BEZIER: "bg-white/15 border-white/20",
    LINEAR: "bg-white/10 border-white/15",
  };
  return colorMap[easing] ?? "bg-accent2/30 border-edge";
}

const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
const ZOOM_LEVELS = [1, 2, 4, 8] as const;

type TimeFormat = "ms" | "s" | "frames";

/** Format a millisecond value for the timeline ruler and status display. */
function formatTime(ms: number, fmt: TimeFormat, fps: number): string {
  if (fmt === "s") {
    return ms >= 1000 ? `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 2)}s` : `${Math.round(ms)}ms`;
  }
  if (fmt === "frames") {
    return `${Math.round((ms / 1000) * fps)}f`;
  }
  return `${Math.round(ms)}ms`;
}

function ToolIcon({ path }: { path: string }) {
  return <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={path} />
  </svg>;
}

function TimelineTools({ children }: { children: ReactNode }) {
  const tr = useT();
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = strip.current!;
    const measure = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges(prev => prev.left === left && prev.right === right ? prev : { left, right });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    el.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, []);
  function scroll(direction: number) {
    const el = strip.current!;
    el.scrollBy({ left: direction * el.clientWidth * .75, behavior: "auto" });
  }
  return <div className="track-tools" role="group" aria-label={tr("Timeline")}>
    {edges.left && <button className="track-back" onClick={() => scroll(-1)} aria-label={tr("Scroll left")}>
      <ToolIcon path="m12 4-6 6 6 6"/>
    </button>}
    <div ref={strip} className="track-scroll">
      <div className="track-strip">{children}</div>
    </div>
    {edges.right && <button className="track-next" onClick={() => scroll(1)} aria-label={tr("Scroll right")}>
      <ToolIcon path="m8 4 6 6-6 6"/>
    </button>}
  </div>;
}

interface Props {
  onReplay: () => void;
}

export function TimelineBar({ onReplay }: Props) {
  const tr = useT();
  const components = useProjectStore((s) => s.components);
  const projectId = useProjectStore((s) => s.projectId);
  const loadProject = useProjectStore((s) => s.loadProject);
  const project = useProjectStore((s) => s.project);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const selectComponent = useUiStore((s) => s.selectComponent);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const selectLayer = useLayerSelection();
  const speed = useUiStore((s) => s.playbackSpeed);
  const setSpeed = useUiStore((s) => s.setPlaybackSpeed);

  const playbackRange = useUiStore((s) => s.playbackRange);
  const setPlaybackRange = useUiStore((s) => s.setPlaybackRange);
  const autoKeyframe = useUiStore((s) => s.autoKeyframe);
  const setAutoKeyframe = useUiStore((s) => s.setAutoKeyframe);
  const setPlayheadMs = useUiStore((s) => s.setPlayheadMs);
  const timelineCommand = useUiStore((s) => s.timelineCommand);
  const hiddenIds = useUiStore((s) => s.hiddenIds);
  const toggleHidden = useUiStore((s) => s.toggleHidden);
  const lockedIds = useUiStore((s) => s.lockedIds);
  const toggleLock = useUiStore((s) => s.toggleLock);
  const soloedId = useUiStore((s) => s.soloedId);
  const setSoloedId = useUiStore((s) => s.setSoloedId);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const setSnapToGrid = useUiStore((s) => s.setSnapToGrid);

  const isPlaying = useUiStore((s) => s.isPlaying);
  const setIsPlaying = useUiStore((s) => s.setIsPlaying);
  const currentTime = useUiStore(s => s.playheadMs);
  const [fps, setFps] = useState(60);
  useEffect(() => {
    setFps(Number(project?.tokens.videoFps) || 60);
  }, [projectId, project?.tokens.videoFps]);
  const loop = useUiStore(s => s.loopPlayback);
  const [zoom, setZoom] = useState(1);
  const [timeFormat, setTimeFormat] = useState<TimeFormat>("ms");
  const [draggingKf, setDraggingKf] = useState<{ compId: string; kfIndex: number; barLeft: number; barWidth: number; original: MotionComponent } | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [draggingRange, setDraggingRange] = useState<"in" | "out" | null>(null);
  const [expandedTracks, setExpandedTracks] = useState<Set<string>>(new Set());
  const [reveal, setReveal] = useState<{id:string; properties:string[]}|null>(null);
  const [graphMode, setGraphMode] = useState(false);
  // Non-linear edit drag state — move, trim-left, trim-right on component bars
  const [draggingBar, setDraggingBar] = useState<{
    compId: string;
    mode: "move" | "trim-left" | "trim-right";
    startClientX: number;
    span: number;
    iterations: number;
    trackWidth: number;
    origDelayMs: number;
    origDurationMs: number;
    before: MotionComponent[];
    members: Set<string>;
    minDelay: number;
    preview?: Map<string, {delayMs:number;durationMs:number}>;
  } | null>(null);
  // Right-click context menu on component bars
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; compId: string } | null>(null);
  // Inline rename state for component names
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const trackInnerRef = useRef<HTMLDivElement | null>(null);

  const toggleExpand = useCallback((compId: string) => {
    setReveal(null);
    setExpandedTracks((prev) => {
      const next = new Set(prev);
      if (next.has(compId)) next.delete(compId);
      else next.add(compId);
      return next;
    });
  }, []);

  /** Drag-to-reorder state: which component ID is being dragged. */
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  /** Handle drag start on a component row. */
  const handleDragStart = useCallback((e: React.DragEvent, compId: string) => {
    setDraggingId(compId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", compId);
  }, []);

  /** Handle drag over a component row — allow drop. */
  const handleDragOver = useCallback((e: React.DragEvent, compId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverId !== compId) setDragOverId(compId);
  }, [dragOverId]);

  /** Handle drop on a component row — reorder tracks. */
  const handleDrop = useCallback((e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = draggingId ?? e.dataTransfer.getData("text/plain");
    setDraggingId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;

    const orderedIds = [...components]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((c) => c.id);
    const fromIdx = orderedIds.indexOf(sourceId);
    const toIdx = orderedIds.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    orderedIds.splice(fromIdx, 1);
    orderedIds.splice(toIdx, 0, sourceId);

    useProjectStore.getState().reorderComponentsLocal(orderedIds);
    if (projectId) {
      void api.reorderComponents(projectId, orderedIds).catch(() => {});
    }
  }, [draggingId, components, projectId]);

  const { maxSpan, rows } = useMemo(() => {
    const sorted = [...components].sort((a, b) => a.orderIndex - b.orderIndex);
    const spans = sorted.map((c) => componentSpan(c.durationMs, c.delayMs, c.iterationCount));
    const max = Math.max(1, ...spans);
    return {
      maxSpan: max,
      rows: sorted.map(layer => {
        const preview = draggingBar?.preview?.get(layer.id);
        const c = preview ? {...layer,...preview} : layer;
        const span = componentSpan(c.durationMs, c.delayMs, c.iterationCount);
        const leftPct = (c.delayMs / max) * 100;
        const widthPct = ((span - c.delayMs) / max) * 100;
        const keyframes = c.keyframes.map((kf) => ({
          offset: kf.offset,
          leftPct: ((c.delayMs + kf.offset * c.durationMs) / max) * 100,
          properties: kf.properties as Record<string, string | number>,
        }));
        const dna = buildMotionDna(c);
        const isLoop = c.iterationCount === "infinite" || (typeof c.iterationCount === "number" && c.iterationCount > 1);
        const propNames = Array.from(new Set(c.keyframes.flatMap((kf) => Object.keys(kf.properties as Record<string, unknown>))));
        const propTracks = propNames.map((prop) => ({
          name: prop,
          keyframes: c.keyframes
            .map((kf, idx) => ({ kf, idx }))
            .filter(({ kf }) => prop in (kf.properties as Record<string, unknown>))
            .map(({ kf, idx }) => ({
              offset: kf.offset,
              leftPct: ((c.delayMs + kf.offset * c.durationMs) / max) * 100,
              kfIndex: idx,
            })),
        }));
        return { component: c, leftPct, widthPct, keyframes, dna, isLoop, propTracks };
      }),
    };
  }, [components, draggingBar]);

  // Parse timeline markers from project tokens
  const markers = useMemo(() => {
    const raw = project?.tokens?.markers;
    if (typeof raw !== "string") return [];
    try {
      const parsed = JSON.parse(raw) as { markers: Array<{ id: string; timeMs: number; label: string }> };
      return parsed.markers ?? [];
    } catch {
      return [];
    }
  }, [project?.tokens?.markers]);

  // Parse timeline clips from project tokens
  const clips = useMemo(() => {
    const raw = project?.tokens?.clips;
    if (typeof raw !== "string") return [];
    try {
      const parsed = JSON.parse(raw) as Array<{ id: string; name: string; startMs: number; endMs: number; color?: string }>;
      return parsed ?? [];
    } catch {
      return [];
    }
  }, [project?.tokens?.clips]);

  const effectScenes=useMemo(()=>new Set(components.filter(c=>c.name.startsWith("FX · ")).map(c=>c.sceneId)),[components]);
  const videoLocked=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  const handlePlayClip = useCallback((clipId: string) => {
    const clip = clips.find((c) => c.id === clipId);
    if (!clip) return;
    useUiStore.getState().clearSelection();
    setPlaybackRange({ startMs: clip.startMs, endMs: clip.endMs });
    setPlayheadMs(clip.startMs);

    setIsPlaying(true);
  }, [clips, setPlaybackRange, setPlayheadMs, onReplay]);

  const handleRemoveClip = useCallback(async (clipId: string) => {
    if (!projectId || !project) return;
    const remaining = clips.filter((c) => c.id !== clipId);
    const tokens = { ...project.tokens, clips: JSON.stringify(remaining) };
    useProjectStore.setState((s) => ({ project: s.project ? { ...s.project, tokens } : s.project }));
    try {
      await api.updateProject(projectId, { tokens });
    } catch { /* ignore */ }
  }, [projectId, project, clips]);

  const handleAddMarker = useCallback(async () => {
    if (!projectId || !project) return;
    const timeMs = Math.round(currentTime);
    const tokens = { ...project.tokens };
    let data: { markers: Array<{ id: string; timeMs: number; label: string }> };
    try {
      data = typeof tokens.markers === "string" ? JSON.parse(tokens.markers) : { markers: [] };
    } catch {
      data = { markers: [] };
    }
    data.markers.push({ id: `mk_${Date.now().toString(36)}`, timeMs, label: `Marker ${data.markers.length + 1}` });
    data.markers.sort((a, b) => a.timeMs - b.timeMs);
    tokens.markers = JSON.stringify(data);
    useProjectStore.setState((s) => ({ project: s.project ? { ...s.project, tokens } : s.project }));
    try {
      await api.updateProject(projectId, { tokens });
    } catch { /* ignore */ }
  }, [projectId, project, currentTime]);

  const handleRemoveMarker = useCallback(async (markerId: string) => {
    if (!projectId || !project) return;
    const tokens = { ...project.tokens };
    let data: { markers: Array<{ id: string }> };
    try {
      data = typeof tokens.markers === "string" ? JSON.parse(tokens.markers) : { markers: [] };
    } catch {
      data = { markers: [] };
    }
    data.markers = data.markers.filter((m) => m.id !== markerId);
    tokens.markers = JSON.stringify(data);
    useProjectStore.setState((s) => ({ project: s.project ? { ...s.project, tokens } : s.project }));
    try {
      await api.updateProject(projectId, { tokens });
    } catch { /* ignore */ }
  }, [projectId, project]);

  /** Split the selected component at the playhead position. */
  const handleSplitAtPlayhead = useCallback(async () => {
    if (!projectId || !selectedId) return;
    const comp = components.find((c) => c.id === selectedId);
    if (!comp) return;
    // Calculate the split offset within the component's timeline
    const splitMs = currentTime - comp.delayMs;
    if (splitMs <= 0 || splitMs >= comp.durationMs) return;
    const splitOffset = splitMs / comp.durationMs;

    // Patch the original: shorten duration to the split point
    const firstDuration = splitMs;
    const firstKeyframes = comp.keyframes
      .filter((kf) => kf.offset <= splitOffset)
      .map((kf) => ({ ...kf, offset: kf.offset / splitOffset }));

    try {
      await api.patchComponent(projectId, comp.id, {
        durationMs: firstDuration,
        keyframes: firstKeyframes.length > 0 ? firstKeyframes : comp.keyframes,
      });

      // Create the second half
      const clone = await api.createComponent(projectId, { name: `${comp.name} (split)` });
      const secondDuration = comp.durationMs - splitMs;
      const secondKeyframes = comp.keyframes
        .filter((kf) => kf.offset >= splitOffset)
        .map((kf) => ({ ...kf, offset: (kf.offset - splitOffset) / (1 - splitOffset) }));
      await api.patchComponent(projectId, clone.id, {
        easing: comp.easing,
        durationMs: secondDuration,
        delayMs: comp.delayMs + splitMs,
        iterationCount: comp.iterationCount,
        direction: comp.direction,
        keyframes: secondKeyframes.length > 0 ? secondKeyframes : comp.keyframes,
        style: comp.style,
        trigger: comp.trigger,
      });
      await loadProject(projectId);
    } catch { /* ignore */ }
  }, [projectId, selectedId, components, currentTime, loadProject]);

  /** Ripple delete — remove selected component and shift subsequent components left. */
  const handleRippleDelete = useCallback(async () => {
    if (!projectId || !selectedId) return;
    const comp = components.find((c) => c.id === selectedId);
    if (!comp) return;
    const removedSpan = componentSpan(comp.durationMs, comp.delayMs, comp.iterationCount);
    const removedDelay = comp.delayMs;

    // Shift components that start after the removed component's delay
    const toShift = components.filter((c) => c.id !== selectedId && c.delayMs >= removedDelay);
    try {
      await api.removeComponent(projectId, selectedId);
      for (const c of toShift) {
        const newDelay = Math.max(0, c.delayMs - removedSpan);
        await api.patchComponent(projectId, c.id, { delayMs: newDelay });
      }
      useProjectStore.getState().removeComponentLocal(selectedId);
      selectComponent(null);
      await loadProject(projectId);
    } catch { /* ignore */ }
  }, [projectId, selectedId, components, loadProject, selectComponent]);

  /** Duplicate the selected component via the API. */
  const handleDuplicate = useCallback(async () => {
    if (!projectId || !selectedId) return;
    const comp = components.find((c) => c.id === selectedId);
    if (!comp) return;
    try {
      const clone = await api.createComponent(projectId, { name: `${comp.name} (copy)` });
      await api.patchComponent(projectId, clone.id, {
        easing: comp.easing,
        durationMs: comp.durationMs,
        delayMs: comp.delayMs + comp.durationMs,
        iterationCount: comp.iterationCount,
        direction: comp.direction,
        keyframes: comp.keyframes,
        style: comp.style,
        trigger: comp.trigger,
      });
      await loadProject(projectId);
      selectComponent(clone.id);
    } catch { /* ignore */ }
  }, [projectId, selectedId, components, loadProject, selectComponent]);

  /** Commit an inline rename of a component. */
  const commitRename = useCallback(async () => {
    if (!projectId || !renamingId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    const comp = components.find((c) => c.id === renamingId);
    if (comp && comp.name !== trimmed) {
      try {
        await api.patchComponent(projectId, renamingId, { name: trimmed });
        await loadProject(projectId);
      } catch { /* ignore */ }
    }
    setRenamingId(null);
    setRenameValue("");
  }, [projectId, renamingId, renameValue, components, loadProject]);

  /** Start inline rename for a component. */
  const startRename = useCallback((compId: string) => {
    const comp = components.find((c) => c.id === compId);
    if (!comp) return;
    setRenamingId(compId);
    setRenameValue(comp.name);
    // Focus the input on the next tick after it renders
    setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 0);
  }, [components]);

  /** Simple delete without rippling — just remove the component. */
  const handleDelete = useCallback(async (compId: string) => {
    if (!projectId) return;
    try {
      await api.removeComponent(projectId, compId);
      useProjectStore.getState().removeComponentLocal(compId);
      if (selectedId === compId) selectComponent(null);
      await loadProject(projectId);
    } catch { /* ignore */ }
  }, [projectId, selectedId, selectComponent, loadProject]);

  /** Open the context menu at the cursor position for a component. */
  const openContextMenu = useCallback((e: React.MouseEvent, compId: string) => {
    e.preventDefault();
    e.stopPropagation();
    selectComponent(compId);
    setContextMenu({ x: e.clientX, y: e.clientY, compId });
  }, [selectComponent]);

  /** Run a context menu action and close the menu. */
  const runMenuAction = useCallback((action: () => void) => {
    setContextMenu(null);
    action();
  }, []);

  /** Copy the selected component(s) to the clipboard. */
  const handleCopy = useCallback(() => {
    const ids = selectedIds.size > 0 ? Array.from(selectedIds) : (selectedId ? [selectedId] : []);
    const selectedComps = components.filter((c) => ids.includes(c.id));
    if (selectedComps.length > 0) {
      useClipboardStore.getState().copy(selectedComps);
    }
  }, [selectedIds, selectedId, components]);

  /** Paste clipboard contents as new components. */
  const handlePaste = useCallback(async () => {
    if (!projectId) return;
    await pasteLayers(projectId);
  }, [projectId, selectComponent]);

  /** Whether the clipboard has content to paste. */
  const canPaste = useClipboardStore((s) => s.entries.length > 0);

  // Video frames are discrete. Keep the playback clock continuous, but land
  // scrubs, pauses and frame steps on the same sample as the video renderer.
  const frameProject=!!project?.tokens.videoSource;
  const seekTime=useCallback((ms:number)=>{
    const start=playbackRange?.startMs??0;
    const end=playbackRange?.endMs??maxSpan;
    if(!frameProject)return Math.max(start,Math.min(end,ms));
    const first=Math.round(start*fps/1000);
    const last=Math.max(first,Math.round(end*fps/1000)-1);
    const sample=Math.max(first,Math.min(last,Math.round(ms*fps/1000)));
    return Math.max(start,Math.min(end,sample*1000/fps));
  },[playbackRange,maxSpan,frameProject,fps]);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTsRef.current = null;
    setIsPlaying(false);
  }, []);

  const tick = useCallback(
    (ts: number) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const delta = (ts - lastTsRef.current) * speed;
      lastTsRef.current = ts;
      const rangeStart = playbackRange?.startMs ?? 0;
      const rangeEnd = playbackRange?.endMs ?? maxSpan;
      const next = useUiStore.getState().playheadMs + delta;
      if (next >= rangeEnd && !loop) {
        setPlayheadMs(seekTime(rangeEnd));
        stop();
        return;
      }
      const span = Math.max(1, rangeEnd - rangeStart);
      setPlayheadMs(next >= rangeEnd ? rangeStart + (next - rangeStart) % span : Math.max(rangeStart, next));
      rafRef.current = requestAnimationFrame(tick);
    },
    [maxSpan, speed, loop, onReplay, stop, playbackRange, seekTime],
  );

  const play = useCallback(() => {
    const rangeStart = playbackRange?.startMs ?? 0;
    const rangeEnd = playbackRange?.endMs ?? maxSpan;
    const time = useUiStore.getState().playheadMs;
    setPlayheadMs(time >= seekTime(rangeEnd) || time < rangeStart ? seekTime(rangeStart) : time);
    setIsPlaying(true);

  }, [maxSpan, onReplay, playbackRange, seekTime]);

  const pause = useCallback(() => {
    stop();
    if(frameProject)setPlayheadMs(seekTime(useUiStore.getState().playheadMs));
  }, [stop, frameProject, seekTime, setPlayheadMs]);

  useEffect(() => {
    if (!isPlaying) return;
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTsRef.current = null;
    };
  }, [isPlaying, tick]);

  useEffect(() => {
    if (currentTime > maxSpan) setPlayheadMs(maxSpan);
    if (isPlaying && currentTime >= maxSpan) stop();
  }, [maxSpan]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(()=>{
    if (selectedId!==reveal?.id) setReveal(null);
  },[selectedId]);

  // Handle keyboard commands from useKeyboard
  useEffect(() => {
    if (!timelineCommand) return;
    const { action, nonce } = timelineCommand;
    if (nonce === 0) return;
    // Do not replay the last shortcut when returning from a scene preview.
    useUiStore.setState({timelineCommand:null});
    const rangeStart = playbackRange?.startMs ?? 0;
    const rangeEnd = playbackRange?.endMs ?? maxSpan;
    if (action.startsWith("reveal:") && selectedId) {
      const prop=action.slice(7);
      const properties=prop==="position"?["translateX","translateY"]:prop==="all"?[]:[prop];
      setGraphMode(false);
      setExpandedTracks(prev=>new Set([...prev, selectedId]));
      setReveal({id:selectedId,properties});
      requestAnimationFrame(()=>{
        const track=trackRef.current;
        const row=track?.querySelector<HTMLElement>('[data-layer-row="'+CSS.escape(selectedId)+'"]');
        if(track && row)track.scrollTop=Math.max(0,row.offsetTop-32);
      });
      return;
    }
    if (action === "play") play();
    else if (action === "pause") pause();
    else if (action === "togglePlay") {
      if (isPlaying) pause();
      else play();
    } else if (["stepForward", "stepBackward", "skipForward", "skipBackward"].includes(action)) {
      stop();
      const frames = action.startsWith("skip") ? 10 : 1;
      const delta = (action.endsWith("Forward") ? frames : -frames) * 1000 / fps;
      setPlayheadMs(seekTime(currentTime + delta));
    } else if (action === "jumpStart") {
      stop();
      setPlayheadMs(seekTime(rangeStart));
    } else if (action === "jumpEnd") {
      stop();
      setPlayheadMs(seekTime(rangeEnd));
    } else if (action === "addMarker") {
      void handleAddMarker();
    } else if (action === "fitView") {
      setZoom(1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timelineCommand]);

  const guide = useRef<HTMLDivElement>(null);
  const rulerTime = useCallback((x: number) => {
    const rect = trackInnerRef.current?.getBoundingClientRect();
    if (!rect?.width) return 0;
    const ms = ((x - rect.left) / rect.width) * maxSpan;
    return seekTime(ms);
  }, [maxSpan, seekTime]);

  /** Start a drag-scrub on the timeline track. */
  const startScrub = useCallback(
    (e: React.MouseEvent) => {
      if (draggingKf || e.button !== 0 || (e.target as Element).closest("button,input,select")) return;
      if (trackInnerRef.current && e.clientX < trackInnerRef.current.getBoundingClientRect().left) return;
      e.preventDefault();
      stop();
      setIsScrubbing(true);
      setPlayheadMs(rulerTime(e.clientX));
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    },
    [draggingKf, rulerTime, setPlayheadMs, stop],
  );

  /** Handle drag-scrub movement and release. */
  useEffect(() => {
    if (!isScrubbing) return;

    const onMouseMove = (e: MouseEvent) => {
      setPlayheadMs(rulerTime(e.clientX));
    };

    const onMouseUp = () => {
      setIsScrubbing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    window.addEventListener("blur", onMouseUp);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("blur", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [isScrubbing, rulerTime, setPlayheadMs]);

  /** Handle range marker dragging. */
  useEffect(() => {
    if (!draggingRange) return;

    const onMouseMove = (e: MouseEvent) => {
      const el = trackInnerRef.current;
      if (!el || !playbackRange) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ms = Math.round(ratio * maxSpan);
      if (draggingRange === "in") {
        setPlaybackRange({ startMs: Math.min(ms, playbackRange.endMs - 1), endMs: playbackRange.endMs });
      } else {
        setPlaybackRange({ startMs: playbackRange.startMs, endMs: Math.max(ms, playbackRange.startMs + 1) });
      }
    };

    const onMouseUp = () => {
      setDraggingRange(null);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [draggingRange, playbackRange, maxSpan, setPlaybackRange]);

  /** Start dragging a keyframe diamond to retime it. */
  const startKfDrag = useCallback(
    (e: React.MouseEvent, compId: string, kfIndex: number) => {
      e.stopPropagation();
      e.preventDefault();
      const original = components.find(layer => layer.id === compId);
      const ruler = trackInnerRef.current;
      if (!original || !ruler || lockedIds.has(compId) || useChatStore.getState().isStreaming || useProjectStore.getState().historyBusy) return;
      stop();
      selectComponent(compId);
      setPlayheadMs(original.delayMs + original.keyframes[kfIndex].offset * original.durationMs);
      const rect = ruler.getBoundingClientRect();
      const barLeft = rect.left + rect.width * original.delayMs / maxSpan;
      const barWidth = rect.width * original.durationMs / maxSpan;
      setDraggingKf({ compId, kfIndex, barLeft, barWidth, original });
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    },
    [components, lockedIds, maxSpan, stop, selectComponent, setPlayheadMs],
  );

  /** Handle keyframe drag — updates offset in real-time, persists on mouseup. */
  useEffect(() => {
    if (!draggingKf) return;

    const onMouseMove = (e: MouseEvent) => {
      const { barLeft, barWidth, compId, kfIndex } = draggingKf;
      const ratio = Math.max(0, Math.min(1, (e.clientX - barLeft) / barWidth));
      const comp = draggingKf.original;
      const lower = comp.keyframes[kfIndex - 1]?.offset ?? 0;
      const upper = comp.keyframes[kfIndex + 1]?.offset ?? 1;
      const offset = Math.max(lower, Math.min(upper, Math.round(ratio * 10000) / 10000));
      setPlayheadMs(comp.delayMs + offset * comp.durationMs);
      const keyframes = comp.keyframes.map((kf, i) => i === kfIndex ? { ...kf, offset } : kf);
      useProjectStore.setState(state => ({
        components: state.components.map(layer => layer.id === compId ? { ...layer, keyframes } : layer),
      }));
    };

    const onMouseUp = async () => {
      const { compId, original, kfIndex } = draggingKf;
      setDraggingKf(null);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      const store = useProjectStore.getState();
      const layer = store.components.find(c => c.id === compId);
      if (!layer || !projectId || store.projectId !== projectId || !store.project) return;
      if (layer.keyframes[kfIndex]?.offset === original.keyframes[kfIndex].offset) return;
      const before = store.components.map(c => c.id === compId ? original : c);
      useProjectStore.setState({components:before});
      await saveLayerKeys(original,layer.keyframes);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [draggingKf, projectId, setPlayheadMs]);

  // Close the context menu on any outside click or Escape key
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    // Defer one tick so the opening right-click doesn't immediately close it
    const t = setTimeout(() => {
      window.addEventListener("mousedown", onDown);
      window.addEventListener("keydown", onKey);
    }, 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  // Escape cancels inline rename; Enter commits it
  useEffect(() => {
    if (!renamingId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setRenamingId(null);
        setRenameValue("");
      } else if (e.key === "Enter") {
        e.preventDefault();
        void commitRename();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [renamingId, commitRename]);

  /** Start dragging a component bar — mode controls move vs trim. */
  const startBarDrag = useCallback(
    (e: React.MouseEvent, compId: string, mode: "move" | "trim-left" | "trim-right") => {
      e.stopPropagation();
      if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || useProjectStore.getState().historyBusy) return;
      e.preventDefault();
      const comp = components.find((c) => c.id === compId);
      if (!comp || lockedIds.has(compId) || videoLocked || streaming) return;
      const trackEl = trackInnerRef.current;
      if (!trackEl) return;
      const rect = trackEl.getBoundingClientRect();
      if (!rect.width) return;
      stop();
      const moveGroup = mode === "move" && selectedIds.has(compId);
      const targets = moveGroup ? components.filter(c => selectedIds.has(c.id) && !lockedIds.has(c.id)) : [comp];
      setDraggingBar({
        before:components,
        members:new Set(targets.map(c => c.id)),
        minDelay:Math.min(...targets.map(c => c.delayMs)),
        compId,
        mode,
        startClientX: e.clientX,
        span: maxSpan,
        iterations: comp.iterationCount === "infinite" ? 1 : comp.iterationCount,
        trackWidth: rect.width,
        origDelayMs: comp.delayMs,
        origDurationMs: comp.durationMs,
      });
    },
    [components, maxSpan, lockedIds, selectedIds, videoLocked, streaming, stop],
  );

  /** Snap a millisecond value to nearby edges when snap-to-grid is on. */
  const snapMs = useCallback(
    (ms: number, excluded: Set<string>, thresholdMs = 80): number => {
      if (!snapToGrid) return ms;
      const snapPoints: number[] = [0, currentTime, maxSpan];
      for (const c of components) {
        if (excluded.has(c.id)) continue;
        const span = componentSpan(c.durationMs, c.delayMs, c.iterationCount);
        snapPoints.push(c.delayMs, span);
      }
      for (const m of markers) snapPoints.push(m.timeMs);
      let best = ms;
      let bestDist = thresholdMs;
      for (const p of snapPoints) {
        const d = Math.abs(p - ms);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      return best;
    },
    [snapToGrid, currentTime, maxSpan, components, markers],
  );

  /** Handle component bar drag — move, trim-left, trim-right with snap. */
  useEffect(() => {
    if (!draggingBar) return;
    const { compId, mode, startClientX, span, iterations, trackWidth, origDelayMs, origDurationMs,
      members, minDelay, before } = draggingBar;
    const end = origDelayMs + origDurationMs * iterations;
    const timing = (event: MouseEvent) => {
      const delta = (event.clientX - startClientX) * span / trackWidth;
      const snap = (value: number) => Math.round(event.altKey ? value : snapMs(value, members, 7 * span / trackWidth));
      if (Math.abs(event.clientX - startClientX) < 2) return { delayMs: origDelayMs, durationMs: origDurationMs };
      if (mode === "move") return { delayMs: Math.max(origDelayMs - minDelay, snap(origDelayMs + delta)), durationMs: origDurationMs };
      if (mode === "trim-right") {
        return { delayMs: origDelayMs, durationMs: Math.max(1, Math.round((snap(end + delta) - origDelayMs) / iterations)) };
      }
      const delayMs = Math.min(end - iterations, Math.max(origDelayMs - minDelay, snap(origDelayMs + delta)));
      return { delayMs, durationMs: Math.max(1, Math.round((end - delayMs) / iterations)) };
    };
    const changes = (event: MouseEvent) => {
      const patch = timing(event);
      const delta = patch.delayMs - origDelayMs;
      const preview = new Map<string, {delayMs:number;durationMs:number}>();
      for (const c of before) {
        if (members.has(c.id)) preview.set(c.id, c.id === compId ? patch
          : {delayMs:c.delayMs + delta,durationMs:c.durationMs});
      }
      return preview;
    };
    const onMouseMove = (event: MouseEvent) => {
      setDraggingBar({ ...draggingBar, preview: changes(event) });
    };
    const cancel = () => setDraggingBar(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    const onMouseUp = (event: MouseEvent) => {
      cancel();
      if (useChatStore.getState().isStreaming || [...members].some(id => useUiStore.getState().lockedIds.has(id))) return;
      const patches = changes(event);
      void commitTrackTiming(before,before.map(c => patches.has(c.id) ? {...c,...patches.get(c.id)} : c));
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [draggingBar, snapMs, projectId]);

  useEffect(() => {
    if (!draggingBar) return;
    document.body.style.cursor = draggingBar.mode === "move" ? "grabbing" : "ew-resize";
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [draggingBar?.mode]);

  const renderGraphEditor = (): React.ReactNode => {
    if (!selectedId) return <div className="px-3 py-4 text-center text-[10px] text-gray-600">Select a component to view its animation graph.</div>;
    const comp = components.find((c) => c.id === selectedId);
    if (!comp || comp.keyframes.length === 0) return <div className="px-3 py-4 text-center text-[10px] text-gray-600">Select a component with keyframes to view graph.</div>;
    const allProps = Array.from(new Set(comp.keyframes.flatMap((kf) => Object.keys(kf.properties as Record<string, unknown>))));
    if (allProps.length === 0) return <div className="px-3 py-4 text-center text-[10px] text-gray-600">No animatable properties.</div>;
    const GRAPH_W = 600;
    const GRAPH_H = 100;
    const PAD_L = 40;
    const PAD_R = 10;
    const PAD_T = 10;
    const PAD_B = 15;
    const plotW = GRAPH_W - PAD_L - PAD_R;
    const plotH = GRAPH_H - PAD_T - PAD_B;
    const propData: { prop: string; kfs: { offset: number; value: number }[]; opacity: number }[] = [];
    allProps.forEach((prop, pi) => {
      const kfs = comp.keyframes
        .filter((kf) => prop in (kf.properties as Record<string, unknown>))
        .map((kf) => ({ offset: kf.offset, value: Number((kf.properties as Record<string, unknown>)[prop]) }))
        .filter((k) => !isNaN(k.value));
      if (kfs.length > 0) propData.push({ prop, kfs, opacity: Math.max(.38,1 - pi * 0.1) });
    });
    if (propData.length === 0) return <div className="px-3 py-4 text-center text-[10px] text-gray-600">No numeric properties.</div>;
    const allValues = propData.flatMap((p) => p.kfs.map((k) => k.value));
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const valRange = maxVal - minVal || 1;
    const xFor = (offset: number) => PAD_L + offset * plotW;
    const yFor = (val: number) => PAD_T + plotH - ((val - minVal) / valRange) * plotH;
    return (
      <div className="px-3 py-2">
        <svg width="100%" viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`} className="bg-panel2 rounded border border-edge">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line key={`h${t}`} x1={PAD_L} y1={PAD_T + t * plotH} x2={GRAPH_W - PAD_R} y2={PAD_T + t * plotH} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line key={`v${t}`} x1={PAD_L + t * plotW} y1={PAD_T} x2={PAD_L + t * plotW} y2={GRAPH_H - PAD_B} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          ))}
          <text x={PAD_L - 4} y={PAD_T + 3} textAnchor="end" fill="rgba(255,255,255,0.3)" style={{ fontSize: 7, fontFamily: "monospace" }}>{maxVal.toFixed(0)}</text>
          <text x={PAD_L - 4} y={GRAPH_H - PAD_B} textAnchor="end" fill="rgba(255,255,255,0.3)" style={{ fontSize: 7, fontFamily: "monospace" }}>{minVal.toFixed(0)}</text>
          <text x={PAD_L} y={GRAPH_H - 3} textAnchor="middle" fill="rgba(255,255,255,0.3)" style={{ fontSize: 7, fontFamily: "monospace" }}>0</text>
          <text x={GRAPH_W - PAD_R} y={GRAPH_H - 3} textAnchor="middle" fill="rgba(255,255,255,0.3)" style={{ fontSize: 7, fontFamily: "monospace" }}>{comp.durationMs}ms</text>
          {propData.map(({ prop, kfs, opacity }) => {
            const pathD = kfs.map((kf,i)=>{
              if(!i)return "M"+xFor(kf.offset)+" "+yFor(kf.value);
              const prev=kfs[i-1];
              const [x1,y1,x2,y2]=easingCurve(comp.keyframes.find(k=>k.offset===prev.offset)?.easing??comp.easing);
              const point=(x:number,y:number)=>xFor(prev.offset+x*(kf.offset-prev.offset))+" "+yFor(prev.value+y*(kf.value-prev.value));
              return "C"+point(x1,y1)+" "+point(x2,y2)+" "+point(1,1);
            }).join(" ");
            return (
              <g key={prop}>
                <path d={pathD} fill="none" stroke={`rgba(255,255,255,${opacity * 0.6})`} strokeWidth="1.5" />
                {kfs.map((kf, i) => (
                  <circle key={i} cx={xFor(kf.offset)} cy={yFor(kf.value)} r="3" fill={`rgba(255,255,255,${opacity})`} stroke="rgba(0,0,0,0.5)" strokeWidth="0.5" className="cursor-pointer" onClick={()=>{stop();setPlayheadMs(comp.delayMs+kf.offset*comp.durationMs);}}>
                    <title>{prop} @ {Math.round(kf.offset * 100)}% = {kf.value}</title>
                  </circle>
                ))}
                <text x={xFor(kfs[0].offset)} y={yFor(kfs[0].value) - 6} fill={`rgba(255,255,255,${opacity * 0.5})`} style={{ fontSize: 7, fontFamily: "monospace" }}>{prop}</text>
              </g>
            );
          })}
          {maxSpan > 0 && (
            <line x1={xFor((currentTime-comp.delayMs)/comp.durationMs)} y1={PAD_T} x2={xFor((currentTime-comp.delayMs)/comp.durationMs)} y2={GRAPH_H - PAD_B} stroke="rgba(255,255,255,0.8)" strokeWidth="1" strokeDasharray="2 2" />
          )}
        </svg>
      </div>
    );
  };

  const hasTracks = rows.length > 0;
  const [rulerWidth, setRulerWidth] = useState(0);
  useEffect(() => {
    const ruler = trackInnerRef.current;
    if (!ruler || !hasTracks) return;
    const observer = new ResizeObserver(([entry]) => setRulerWidth(entry.contentRect.width));
    observer.observe(ruler);
    return () => observer.disconnect();
  }, [hasTracks]);

  if (!hasTracks) {
    if (!projectId) return <div className="empty-timeline">
      <header>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2 4h16M2 9h9m2 0h5M2 14h6m2 0h8M6 2v16"/>
        </svg>
        <strong>{tr("Timeline")}</strong>

        <span>{tr("Motion studies")}</span>
      </header>
      <StarterClips/>
    </div>;
    return (
      <div className="bg-panel border-t border-edge flex flex-col" style={{ height: "100%" }}>
        {/* Toolbar — transport controls grouped with separators */}
        <TimelineTools>
          <div className="flex items-center gap-1">
            <button className="w-7 h-7 flex items-center justify-center rounded-md bg-panel2 text-gray-700 text-xs" disabled title={tr("Play")}>▶</button>
            <button className="w-7 h-7 flex items-center justify-center rounded-md bg-panel2 text-gray-700 text-xs" disabled title={tr("Loop")}><ToolIcon path="M4 6h10l-3-3m3 3-3 3M16 6v6a3 3 0 0 1-3 3H6m0 0 3-3m-3 3 3 3M4 14V8"/></button>
          </div>
          <div className="w-0.5 h-5 bg-white/20" />
          <div className="hidden sm:flex bg-panel2 rounded-md border border-edge overflow-hidden">
            {SPEEDS.map((s) => (
              <span key={s} className={`px-2 py-0.5 text-[10px] ${s === 1 ? "text-gray-400" : "text-gray-700"}`}>{s}×</span>
            ))}
          </div>
          <div className="w-0.5 h-5 bg-white/20" />
          <span className="text-[9px] text-gray-700 font-mono w-7 text-center">1×</span>
          <div className="ml-auto flex items-center gap-1">
            <span className="text-[10px] uppercase tracking-wide text-gray-600">{tr("Timeline")}</span>
            <span className="text-[10px] text-gray-700 bg-panel2 px-1.5 py-0.5 rounded font-mono">{tr("0 layers")}</span>
            <button
              onClick={onReplay}
              className="px-2.5 py-1 rounded-md text-xs text-gray-400 bg-panel2 border border-edge hover:border-accent hover:text-gray-300 transition-colors"
              title={tr("Replay (Shift+R)")}
              aria-label={tr("Replay")}
            >
              ↻
            </button>
          </div>
        </TimelineTools>
      </div>
    );
  }

  const keyTimes = rows.flatMap(({ component }) => {
    if (selectedIds.size && !selectedIds.has(component.id)) return [];
    return component.keyframes.map(frame => component.delayMs + frame.offset * component.durationMs);
  }).filter(ms => !playbackRange || (ms >= playbackRange.startMs && ms <= playbackRange.endMs));
  const previousKey = Math.max(...keyTimes.filter(ms => ms < currentTime - .001));
  const nextKey = Math.min(...keyTimes.filter(ms => ms > currentTime + .001));
  const playheadPct = maxSpan > 0 ? (currentTime / maxSpan) * 100 : 0;
  const tickSpacing = Math.max(56, formatTime(maxSpan, timeFormat, fps).length * 7 + 16);
  const rulerTickCount = [40, 32, 16, 8, 4, 2].find(n =>
    n <= 8 * zoom && (n + 1) * tickSpacing <= rulerWidth) ?? 1;
  const rulerTicks = Array.from({ length: rulerTickCount + 1 }, (_, i) => i);
  const zoomIndex = ZOOM_LEVELS.indexOf(zoom as typeof ZOOM_LEVELS[number]);

  return (
    <div className="bg-panel border-t border-edge flex flex-col" style={{ height: "100%" }}>
      <TimelineTools>
        {/* Transport group: play / loop / auto-keyframe */}
        <div className="flex items-center gap-1">
          <button
            onClick={isPlaying ? pause : play}
            className="w-7 h-7 flex items-center justify-center rounded-md bg-accent hover:bg-accent2 text-black text-xs"
            title={isPlaying ? tr("Pause") : tr("Play")}
            aria-label={isPlaying ? tr("Pause animation") : tr("Play animation")}
          >
            {isPlaying ? "⏸" : "▶"}
          </button>
          {[previousKey, nextKey].map((ms, index) => (
            <button key={index} disabled={!Number.isFinite(ms)}
              aria-label={index ? tr("Next keyframe") : tr("Previous keyframe")}
              title={index ? tr("Next keyframe") : tr("Previous keyframe")}
              className="px-1.5 py-1 text-xs text-amber-300 rounded hover:bg-panel2 disabled:opacity-30"
              onClick={() => { stop(); setPlayheadMs(ms); }}>
              {index ? "◆›" : "‹◆"}
            </button>
          ))}
          <button
            onClick={() => useUiStore.setState({ loopPlayback: !loop })}
            className={`w-7 h-7 flex items-center justify-center rounded-md text-xs ${
              loop ? "bg-accent2/30 text-accent2" : "bg-panel2 text-gray-500 hover:text-gray-300"
            }`}
            title={tr("Loop")}
            aria-label={tr("Toggle loop")}
            aria-pressed={loop}
          >
            <ToolIcon path="M4 6h10l-3-3m3 3-3 3M16 6v6a3 3 0 0 1-3 3H6m0 0 3-3m-3 3 3 3M4 14V8"/>
          </button>
          <button
            onClick={() => setAutoKeyframe(!autoKeyframe)}
            className={`w-7 h-7 flex items-center justify-center rounded-md text-xs ${
              autoKeyframe ? "bg-accent2/30 text-accent2" : "bg-panel2 text-gray-500 hover:text-gray-300"
            }`}
            title={tr("Toggle auto-keyframe mode")}
            aria-label={tr("Toggle auto-keyframe mode")}
            aria-pressed={autoKeyframe}
          >
            ●
          </button>
        </div>
        <div className="w-0.5 h-5 bg-white/20" />
        {selectedIds.size > 1 && <TrackTiming layers={components} selected={selectedIds} locked={lockedIds}
          disabled={videoLocked || streaming || !!draggingBar} stop={stop} />}
        {/* Speed group */}
        <select className="speed-select" aria-label={tr("Playback speed")} value={speed}
          onChange={event => setSpeed(Number(event.target.value))}>
          {SPEEDS.map(rate => <option key={rate} value={rate}>{rate}×</option>)}
        </select>
        <div className="speed-buttons flex bg-panel2 rounded-md border border-edge overflow-hidden">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => {
                setSpeed(s);
              }}
              className={`px-2 py-0.5 text-[10px] ${
                speed === s ? "bg-accent text-black font-medium" : "text-gray-500 hover:text-gray-300"
              }`}
              title={tr("Playback speed")+" · "+s+"×"}
              aria-label={tr("Playback speed")+" · "+s+"×"}
              aria-pressed={speed === s}
            >
              {s}×
            </button>
          ))}
        </div>
        <div className="w-0.5 h-5 bg-white/20" />
        {/* Zoom group */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setZoom(ZOOM_LEVELS[Math.max(0, zoomIndex - 1)])}
            disabled={zoomIndex <= 0}
            className="w-5 h-5 flex items-center justify-center text-[10px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded disabled:opacity-30"
            title={tr("Zoom out timeline")}
            aria-label={tr("Zoom out timeline")}
          >
            −
          </button>
          <span className="text-[9px] text-gray-600 font-mono w-7 text-center">{zoom}×</span>
          <button
            onClick={() => setZoom(ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, zoomIndex + 1)])}
            disabled={zoomIndex >= ZOOM_LEVELS.length - 1}
            className="w-5 h-5 flex items-center justify-center text-[10px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded disabled:opacity-30"
            title={tr("Zoom in timeline")}
            aria-label={tr("Zoom in timeline")}
          >
            +
          </button>
          <button
            onClick={() => setZoom(1)}
            disabled={zoom === 1}
            className="w-5 h-5 flex items-center justify-center text-[9px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded disabled:opacity-30"
            title={tr("Fit to view (F)")}
            aria-label={tr("Fit timeline to view")}
          >
            <ToolIcon path="M3 8V3h5m4 0h5v5m0 4v5h-5M8 17H3v-5"/>
          </button>
        </div>
        <div className="w-0.5 h-5 bg-white/20" />
        {/* Edit group: graph / range / markers */}
        {selectedId && components.some(c=>c.id===selectedId && c.keyframes.length>1) && <CurveButton/>}
        <button
          onClick={() => {setGraphMode(!graphMode);if(!graphMode)useUiStore.setState({curvesOpen:true});}}
          className={`px-1.5 py-0.5 text-[10px] rounded ${graphMode ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300 bg-panel2 border border-edge"}`}
          title={tr("Value graph")}
          aria-label={tr("Value graph")}
          aria-pressed={graphMode}
        >
          <ToolIcon path="M3 3v14h14M5 13c8 0 3-9 12-9"/>
        </button>
        <button
          onClick={() => setSnapToGrid(!snapToGrid)}
          className={`px-1.5 py-0.5 text-[10px] rounded ${snapToGrid ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300 bg-panel2 border border-edge"}`}
          title={tr("Toggle snap to grid")}
          aria-label={tr("Toggle snap to grid")}
          aria-pressed={snapToGrid}
        >
          <ToolIcon path="M3 3h14v14H3zM10 3v14M3 10h14"/>
        </button>
        {/* Non-linear edit tools: split / ripple delete / duplicate */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleSplitAtPlayhead}
            disabled={!selectedId}
            className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded disabled:opacity-30 disabled:cursor-not-allowed"
            title={tr("Split at playhead (S)")}
            aria-label={tr("Split at playhead")}
          >
            <ToolIcon path="M7 4H2v12h5m6-12h5v12h-5M10 2v16"/>
          </button>
          <button
            onClick={handleRippleDelete}
            disabled={!selectedId}
            className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-red-400 bg-panel2 border border-edge rounded disabled:opacity-30 disabled:cursor-not-allowed"
            title={tr("Ripple delete (Shift+Del)")}
            aria-label={tr("Ripple delete selected component")}
          >
            <ToolIcon path="M4 6h12M7 3h6M6 6l1 11h6l1-11M10 9v5"/>
          </button>
          <button
            onClick={handleDuplicate}
            disabled={!selectedId}
            className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded disabled:opacity-30 disabled:cursor-not-allowed"
            title={tr("Duplicate (Cmd+D)")}
            aria-label={tr("Duplicate selected component")}
          >
            <ToolIcon path="M7 7h10v10H7zM4 13H3V3h10v1"/>
          </button>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => {
              const endMs = playbackRange?.endMs ?? maxSpan;
              setPlaybackRange({ startMs: Math.min(currentTime, endMs - 1), endMs });
            }}
            className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded"
            title={tr("Set in point at playhead")}
            aria-label={tr("Set in point at playhead")}
          >
            <ToolIcon path="M12 3H6v14h6M6 10h10"/>
          </button>
          <button
            onClick={() => {
              const startMs = playbackRange?.startMs ?? 0;
              setPlaybackRange({ startMs, endMs: Math.max(currentTime, startMs + 1) });
            }}
            className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded"
            title={tr("Set out point at playhead")}
            aria-label={tr("Set out point at playhead")}
          >
            <ToolIcon path="M8 3h6v14H8m6-7H4"/>
          </button>
          {playbackRange && (
            <button
              onClick={() => setPlaybackRange(null)}
              className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-red-400 bg-panel2 border border-edge rounded"
              title={tr("Clear playback range")}
              aria-label={tr("Clear playback range")}
            >
              ×
            </button>
          )}
        </div>
        <button
          onClick={handleAddMarker}
          className="px-1.5 py-0.5 text-[9px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded"
          title={tr("Add marker at playhead")}
          aria-label={tr("Add marker at playhead")}
        >
          <ToolIcon path="M5 18V3c4-3 7 3 12 0v9c-5 3-8-3-12 0"/>
        </button>
        {/* Info group: label + time */}
        <div className="track-info ml-auto flex items-center gap-1">
          {snapToGrid && (
            <span
              className="text-[9px] text-accent bg-accent/10 border border-accent/30 px-1 py-0.5 rounded font-mono uppercase tracking-wide"
              title="Snap to grid is enabled"
            >
              {tr("Snap")}
            </span>
          )}
          <span className="text-[10px] uppercase tracking-wide text-gray-500">{tr("Timeline")}</span>
          <span className="text-[10px] text-gray-600 bg-panel2 px-1.5 py-0.5 rounded font-mono">
            {rows.length} {rows.length === 1 ? tr("layer") : tr("layers")}
          </span>
          {(["stepBackward", "stepForward"] as const).map((action, index) => (
            <button key={action} className="px-1.5 py-1 rounded hover:bg-panel2 text-xs"
              aria-label={index ? tr("Next frame") : tr("Previous frame")}
              title={index ? tr("Next frame") : tr("Previous frame")}
              onClick={e => useUiStore.getState().setTimelineCommand(e.shiftKey ? action.replace("step", "skip") : action)}>
              <ToolIcon path={index ? "M5 4l8 6-8 6zM16 4v12" : "M15 4l-8 6 8 6zM4 4v12"}/>
            </button>
          ))}
          <select aria-label={tr("Timeline frame rate")} className="bg-panel2 text-gray-300 text-xs rounded p-1"
            value={fps} onChange={event => setFps(Number(event.target.value))}>
            {[12, 24, 25, 30, 50, 60].map(rate => <option key={rate} value={rate}>{rate} fps</option>)}
          </select>
          <button
            onClick={() => setTimeFormat((f) => f === "ms" ? "s" : f === "s" ? "frames" : "ms")}
            className="text-[10px] text-gray-600 font-mono hover:text-gray-300 transition-colors bg-panel2 px-1.5 py-0.5 rounded"
            title={tr("Toggle time format")}
            aria-label={tr("Toggle time format")}
          >
            <span className="text-gray-300">{formatTime(currentTime, timeFormat, fps)}</span>
            <span className="text-gray-700"> / {formatTime(maxSpan, timeFormat, fps)}</span>
          </button>
        </div>
      </TimelineTools>

      <div ref={trackRef} className="flex-1 overflow-auto relative" onMouseDown={startScrub} style={{ cursor: isScrubbing ? "grabbing" : "text" }}>
        <div
          className="relative"
          style={{ minWidth: "100%", width: `${zoom * 100}%` }}
        >
          {/* Time ruler with labels */}
          <div className="timeline-ruler flex items-center px-3 py-0.5 border-b border-edge/50 select-none">
            <div className="w-36 flex-shrink-0 pl-2 font-mono text-[11px] text-accent">
              {formatTime(currentTime, timeFormat, fps)}
            </div>
            <div ref={trackInnerRef} data-time-ruler className="flex-1 h-6 relative"
              onPointerMove={e => {
                if (e.pointerType !== "mouse" && e.currentTarget.hasPointerCapture(e.pointerId)) {
                  setPlayheadMs(rulerTime(e.clientX));
                }
                const node = guide.current;
                if (!node || !maxSpan) return;
                const time = rulerTime(e.clientX);
                const pct = time / maxSpan * 100;
                node.style.left = pct + "%";
                node.style.setProperty("--offset", pct > 85 ? "-100%" : pct < 15 ? "0%" : "-50%");
                node.dataset.time = formatTime(time, timeFormat, fps);
                node.hidden = false;
              }}
              onPointerLeave={() => { if (guide.current) guide.current.hidden = true; }}
              onPointerDown={e => {
                if (e.pointerType === "mouse" || !e.isPrimary) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                stop();
                setPlayheadMs(rulerTime(e.clientX));
              }}>
              <div ref={guide} hidden className="time-guide" aria-hidden="true" />
              {rulerTicks.map((i) => {
                const pct = (i / rulerTickCount) * 100;
                const ms = Math.round((i / rulerTickCount) * maxSpan);
                const label = formatTime(ms, timeFormat, fps);
                return (
                  <div key={i} className="ruler-tick" style={{ left: `${pct}%` }}>
                    {(i !== 0 || rulerWidth >= tickSpacing * 2) && <span className="font-mono"
                      style={{ transform: `translateX(-${i === 0 ? 0 : i === rulerTickCount ? 100 : 50}%)` }}>{label}</span>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="absolute inset-y-0 left-[156px] right-3 pointer-events-none z-10">
          <div
            className="timeline-needle absolute bottom-0 pointer-events-none z-10"
            style={{ left: `${playheadPct}%`, top: "21px" }}
          >
            <div />
          </div>

          {/* Timeline markers */}
          {markers.map((m) => {
            const pct = maxSpan > 0 ? (m.timeMs / maxSpan) * 100 : 0;
            return (
              <div
                key={m.id}
                className="group absolute top-0 bottom-0 pointer-events-auto z-15"
                style={{ left: `${pct}%` }}
              >
                <div className="w-0.5 h-full bg-accent2/60" />
                <div
                  className="absolute top-0 -left-6 w-12 text-center cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPlayheadMs(m.timeMs);
                  }}
                >
                  <span className="text-[8px] text-accent2 font-mono bg-panel2 px-0.5 rounded group-hover:bg-accent2/20">
                    {m.label.length > 6 ? m.label.slice(0, 5) + "…" : m.label}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRemoveMarker(m.id);
                    }}
                    className="block mx-auto text-[8px] text-gray-600 hover:text-red-400 opacity-0 group-hover:opacity-100"
                    aria-label={tr("Remove marker")}
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}

          {/* Playback range highlight + markers */}
          {playbackRange && (
            <>
              <div
                className="absolute top-0 bottom-0 bg-white/5 pointer-events-none border-l border-r border-white/20"
                style={{
                  left: `${(playbackRange.startMs / maxSpan) * 100}%`,
                  width: `${((playbackRange.endMs - playbackRange.startMs) / maxSpan) * 100}%`,
                }}
              />
              <div
                className="absolute top-0 bottom-0 w-1 bg-white/60 pointer-events-auto cursor-ew-resize z-20 hover:bg-white"
                style={{ left: `${(playbackRange.startMs / maxSpan) * 100}%`, marginLeft: "-2px" }}
                onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); setDraggingRange("in"); }}
                title={`In: ${Math.round(playbackRange.startMs)}ms`}
              />
              <div
                className="absolute top-0 bottom-0 w-1 bg-white/60 pointer-events-auto cursor-ew-resize z-20 hover:bg-white"
                style={{ left: `${(playbackRange.endMs / maxSpan) * 100}%`, marginLeft: "-2px" }}
                onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); setDraggingRange("out"); }}
                title={`Out: ${Math.round(playbackRange.endMs)}ms`}
              />
            </>
          )}

          </div>
          {/* Clips track — colored bands showing animation segments */}
          {clips.length > 0 && !graphMode && (
            <div className="flex items-center gap-1 px-3 py-0.5 border-b border-edge/30">
              <div className="w-4 flex-shrink-0" />
              <div className="w-[120px] flex-shrink-0 text-[8px] text-gray-600 uppercase tracking-wide">{tr("Clips")}</div>
              <div className="flex-1 h-5 relative">
                {clips.map((clip) => {
                  const index=project?.tokens.videoSource ? project.scenes.findIndex(s=>s.id===clip.id) : -1;
                  const leftPct = maxSpan > 0 ? (clip.startMs / maxSpan) * 100 : 0;
                  const widthPct = maxSpan > 0 ? ((clip.endMs - clip.startMs) / maxSpan) * 100 : 0;
                  return (
                    <div
                      key={clip.id}
                      className="group absolute top-0 bottom-0 rounded-sm border border-white/30 bg-white/15 hover:bg-white/25 cursor-pointer flex items-center justify-center overflow-hidden transition-colors"
                      style={{ left: `${leftPct}%`, width: `${widthPct}%`, borderTopColor:clip.color }}
                    >
                      <button type="button" className="flex-1 min-w-0 truncate text-[10px] text-white/80 font-mono px-1"
                        aria-label={`Play clip ${clip.name}`}
                        title={`${clip.name} (${clip.startMs}ms–${clip.endMs}ms) — click to play`}
                        onClick={e=>{e.stopPropagation();handlePlayClip(clip.id);}}>
                        {clip.name}
                      </button>
                      {index>=0 && <button type="button" disabled={videoLocked||streaming}
                        className={"scene-fx h-full px-1 text-[10px] font-mono hover:bg-black/40 "+
                          (effectScenes.has(clip.id)?"text-orange-300":"text-white/50")}
                        title={tr("Scene effects")+" · "+clip.name} aria-label={tr("Scene effects")+" "+(index+1)}
                        onClick={e=>{e.stopPropagation();openSceneEffects(index);}}>FX</button>}
                      {index>=0 ? <button type="button" disabled={videoLocked||streaming}
                        aria-label={`Edit scene ${index+1}`} title={`Edit scene ${index+1} · ${clip.name}`}
                        className="h-full flex items-center justify-center w-5 text-white/60 hover:text-accent hover:bg-black/40"
                        onClick={e=>{e.stopPropagation();setIsPlaying(false);openVideoScene(index);}}>
                        <svg aria-hidden="true" width="11" height="11" viewBox="0 0 20 20" fill="none"
                          stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                          <path d="M3 17l1-4L14 3l3 3L7 16zM12 5l3 3"/>
                        </svg>
                      </button> : <button type="button"
                        onClick={e=>{e.stopPropagation();void handleRemoveClip(clip.id);}}
                        className="w-3 h-3 flex items-center justify-center text-[8px] text-gray-400 hover:text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100"
                        aria-label={`Remove clip ${clip.name}`}
                      >×</button>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {graphMode && renderGraphEditor()}

          {!graphMode && rows.map(({ component, leftPct, widthPct, keyframes, dna, isLoop, propTracks }) => {
            const isSelected = selectedIds.has(component.id) || component.id === selectedId;
            const isExpanded = expandedTracks.has(component.id);
            const requested=reveal?.id===component.id ? reveal.properties : [];
            const tracks=requested.length ? requested.map(name=>propTracks.find(track=>track.name===name)??{name,keyframes:[]}) : propTracks;
            const hasKeyframes = tracks.length > 0;
            const barColor = isSelected ? "bg-accent/50 border-accent/60" : dnaEasingColor(dna);
            const isHidden = hiddenIds.has(component.id);
            const isLocked = lockedIds.has(component.id);
            const isSoloed = soloedId === component.id;
            const isDimmed = soloedId !== null && !isSoloed;
            return (
              <div data-layer-row={component.id} data-chosen={isSelected} key={component.id} className={isDimmed ? "opacity-30" : ""}>
                <div
                  className={`flex items-center gap-1 px-3 py-1 cursor-pointer transition-colors ${isSelected ? "bg-panel2" : "hover:bg-panel2/50"} ${dragOverId === component.id && draggingId !== component.id ? "border-t-2 border-accent" : ""} ${draggingId === component.id ? "opacity-50" : ""}`}
                  draggable
                  onDragStart={(e) => handleDragStart(e, component.id)}
                  onDragOver={(e) => handleDragOver(e, component.id)}
                  onDrop={(e) => handleDrop(e, component.id)}
                  onDragEnd={() => { setDraggingId(null); setDragOverId(null); }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (selectedIds.size > 1 && selectedIds.has(component.id) && !e.shiftKey && !e.metaKey &&
                        !e.ctrlKey && (e.target as Element).closest("[data-track-bar]")) return;
                    selectLayer(e, component.id, rows.map(row => row.component.id));
                  }}
                  onContextMenu={(e) => openContextMenu(e, component.id)}
                >
                  {/* Drag handle for reordering tracks */}
                  <span className="w-2 text-[10px] text-gray-600 hover:text-gray-400 cursor-grab active:cursor-grabbing flex-shrink-0 select-none" title={tr("Drag to reorder")}>⠿</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleExpand(component.id); }}
                    className={`w-3 flex items-center justify-center text-[10px] text-gray-500 hover:text-accent flex-shrink-0 ${hasKeyframes ? "" : "opacity-30"}`}
                    title={hasKeyframes ? (isExpanded ? "Collapse tracks" : "Expand tracks") : tr("No keyframes")}
                    aria-label={isExpanded ? tr("Collapse tracks") : tr("Expand tracks")}
                  >
                    {hasKeyframes ? (isExpanded ? "▾" : "▸") : ""}
                  </button>
                  {/* Solo / Mute / Lock controls */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setSoloedId(isSoloed ? null : component.id); }}
                    className={`w-3.5 flex items-center justify-center text-[9px] flex-shrink-0 ${isSoloed ? "text-accent" : "text-gray-700 hover:text-gray-400"}`}
                    title={isSoloed ? tr("Un-solo") : tr("Solo this layer")}
                    aria-label={tr("Solo layer")}
                    aria-pressed={isSoloed}
                  >
                    {/* eye icon — use a filled circle when soloed */}
                    {isSoloed ? "◉" : "○"}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleHidden(component.id); }}
                    className={`w-3.5 flex items-center justify-center text-[9px] flex-shrink-0 ${isHidden ? "text-gray-600" : "text-gray-500 hover:text-gray-300"}`}
                    title={isHidden ? tr("Show layer") : tr("Hide layer")}
                    aria-label={isHidden ? tr("Show layer") : tr("Hide layer")}
                    aria-pressed={isHidden}
                  >
                    <LayerIcon kind="hide" active={isHidden} />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleLock(component.id); }}
                    className={`w-3.5 flex items-center justify-center text-[9px] flex-shrink-0 ${isLocked ? "text-accent" : "text-gray-700 hover:text-gray-400"}`}
                    title={isLocked ? tr("Unlock layer") : tr("Lock layer")}
                    aria-label={isLocked ? tr("Unlock layer") : tr("Lock layer")}
                    aria-pressed={isLocked}
                  >
                    <LayerIcon kind="lock" active={isLocked} />
                  </button>
                  <div className="w-[58px] text-[10px] text-gray-400 truncate font-mono flex items-center gap-0.5 flex-shrink-0">
                    {isLoop && <span className="text-white/70 flex-shrink-0" title="loops">↻</span>}
                    {renamingId === component.id ? (
                      <input
                        ref={renameInputRef}
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => void commitRename()}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="flex-1 min-w-0 bg-panel2 border border-accent text-gray-200 text-[10px] font-mono px-0.5 py-0 outline-none rounded"
                        aria-label={`Rename ${component.name}`}
                      />
                    ) : (
                      <span
                        className="truncate cursor-text"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startRename(component.id);
                        }}
                        title={tr("Double-click to rename")}
                      >
                        {component.name}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 h-7 bg-panel2 rounded relative overflow-hidden border border-edge">
                    <div
                      data-track-bar={component.id}
                      data-active={isSelected}
                      data-muted={isHidden}
                      className={`absolute top-0 bottom-0 rounded border ${barColor} ${isLocked ? "" : "cursor-grab"} group/bar`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={`${component.durationMs}ms × ${component.iterationCount} — DNA: ${dna}${isLocked ? "" : " — drag to move"}`}
                      onMouseDown={(e) => {
                        if (isLocked) return;
                        startBarDrag(e, component.id, "move");
                      }}
                    >
                      <span className="track-caption">{component.name} · {formatTime(component.durationMs, timeFormat, fps)}</span>
                      {/* Left trim handle — drag to adjust delay/duration from the start */}
                      {!isLocked && (
                        <div
                          className="absolute top-0 bottom-0 left-0 w-1.5 cursor-ew-resize bg-white/0 hover:bg-white/40 transition-colors z-20"
                          onMouseDown={(e) => startBarDrag(e, component.id, "trim-left")}
                          title={tr("Drag to trim start")}
                        />
                      )}
                      {/* Right trim handle — drag to adjust duration from the end */}
                      {!isLocked && (
                        <div
                          className="absolute top-0 bottom-0 right-0 w-1.5 cursor-ew-resize bg-white/0 hover:bg-white/40 transition-colors z-20"
                          onMouseDown={(e) => startBarDrag(e, component.id, "trim-right")}
                          title={tr("Drag to trim end")}
                        />
                      )}
                    </div>
                    {draggingBar?.preview?.has(component.id) && (
                      <span className="trim-readout">{component.delayMs}ms → {componentSpan(component.durationMs, component.delayMs, component.iterationCount)}ms</span>
                    )}
                    {keyframes.map((kf, i) => (
                      <div
                        key={i}
                        className={`absolute top-1/2 w-2.5 h-2.5 border rotate-45 -translate-y-1/2 -translate-x-1/2 cursor-grab hover:scale-125 hover:z-20 ${
                          isSelected
                            ? "bg-accent border-white"
                            : "bg-accent border-white/60"
                        }`}
                        style={{ left: `${kf.leftPct}%` }}
                        title={`keyframe @ ${Math.round(kf.offset * 100)}% — drag to retime`}
                        onMouseDown={(e) => startKfDrag(e, component.id, i)}
                      />
                    ))}
                  </div>
                </div>
                {isExpanded && hasKeyframes && tracks.map((pt) => (
                  <div
                    key={pt.name} data-property={pt.name}
                    className="flex items-center gap-2 px-3 py-0.5 bg-ink/30"
                  >
                    <div className="w-4 flex-shrink-0" />
                    <div className="w-28 text-[9px] text-gray-600 truncate font-mono flex-shrink-0 pl-2">
                      {tr(({translateX:"X",translateY:"Y",scale:"Scale",rotate:"Rotation",opacity:"Opacity"} as Record<string,string>)[pt.name]??pt.name)}
                    </div>
                    <div className="flex-1 h-4 relative">
                      {pt.keyframes.map((kf, i) => (
                        <div
                          key={i}
                          className="absolute top-1/2 w-2 h-2 border rotate-45 -translate-y-1/2 -translate-x-1/2 bg-white/80 border-white cursor-grab hover:scale-150 hover:bg-white hover:z-20 transition-transform"
                          style={{ left: `${kf.leftPct}%` }}
                          title={`${pt.name} @ ${Math.round(kf.offset * 100)}% — drag to retime, click to jump`}
                          onMouseDown={(e) => startKfDrag(e, component.id, kf.kfIndex)}
                          onClick={(e) => {
                            e.stopPropagation();
                            const ms = component.delayMs + kf.offset * component.durationMs;
                            setPlayheadMs(ms);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {/* Right-click context menu for component bars */}
      {contextMenu && (
        <div
          className="fixed z-50 min-w-[170px] bg-panel border border-edge rounded-md shadow-xl py-1 text-[11px] text-gray-300 font-mono"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 190),
            top: Math.min(contextMenu.y, window.innerHeight - 340),
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          role="menu"
        >
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(() => void handleSplitAtPlayhead())}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">S</span> {tr("Split at playhead")}
          </button>
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(() => void handleDuplicate())}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">D</span> {tr("Duplicate")}
          </button>
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(handleCopy)}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">C</span> {tr("Copy")}
          </button>
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed"
            onClick={() => runMenuAction(() => void handlePaste())}
            disabled={!canPaste}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">V</span> {tr("Paste")}
          </button>
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(() => startRename(contextMenu.compId))}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">R</span> {tr("Rename")}
          </button>
          <div className="my-1 border-t border-edge" />
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(() => toggleLock(contextMenu.compId))}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">L</span> {lockedIds.has(contextMenu.compId) ? tr("Unlock") : tr("Lock")}
          </button>
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(() => toggleHidden(contextMenu.compId))}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">H</span> {hiddenIds.has(contextMenu.compId) ? tr("Show") : tr("Hide")}
          </button>
          <div className="my-1 border-t border-edge" />
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 text-gray-300"
            onClick={() => runMenuAction(() => void handleRippleDelete())}
            role="menuitem"
          >
            <span className="inline-block w-4 text-gray-600">⌫</span> {tr("Ripple delete")}
          </button>
          <button
            className="w-full text-left px-3 py-1 hover:bg-panel2 hover:text-red-400 text-red-400/90"
            onClick={() => runMenuAction(() => void handleDelete(contextMenu.compId))}
            role="menuitem"
          >
            <span className="inline-block w-4 text-red-400/60">×</span> {tr("Delete")}
          </button>
        </div>
      )}
    </div>
  );
}
