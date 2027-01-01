import { useT } from "../../i18n/locale.js";
import { SpatialCanvas } from "../canvas/SpatialCanvas.js";
import { InsertTools, type Shape } from "./InsertTools.js";
import { useLayoutEffect, useMemo, useState, useEffect, useCallback, useRef } from "react";
import { commitCanvasEdit, ensureCanvasProject, useFrameCue, useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { useChatStore } from "../../store/chatStore.js";
import { renderSpec } from "../../motion/cssRenderer.js";
import { useLayoutFlip } from "../../hooks/useMotionValue.js";
import { canvasFlipRegistry } from "../../motion/layoutAnimations.js";
import * as api from "../../api/endpoints.js";
import type { Keyframe } from "@openmotion/shared";
import { AlignmentToolbar } from "./AlignmentToolbar.js";
import { SelectionOverlay } from "./SelectionOverlay.js";
import { QuickActionBar } from "./QuickActionBar.js";
import { CanvasMinimap } from "./CanvasMinimap.js";
import { MultiSelectGizmo, type ComponentBox } from "./MultiSelectGizmo.js";
import { MotionPathOverlay } from "./MotionPathOverlay.js";
import { PerformanceMonitor } from "./PerformanceMonitor.js";
import { CanvasEmptyState, StudyPreview, StudyControls, clips } from "./CanvasEmptyState.js";
import { RuntimeLayer } from "./RuntimeLayer.js";
import { computeGuides, parsePx } from "../../motion/smartGuides.js";

const MIN_DIM = 64;
const MAX_DIM = 4096;

// Anchor guides to the composition. At low zoom, show every second, fourth, etc. snap line.
function CanvasGuides({width,height,zoom,step,grid,rulers}:{
  width:number; height:number; zoom:number; step:number; grid:boolean; rulers:boolean;
}) {
  const unit=Math.max(1,step);
  const spacing=unit * 2 ** Math.max(0, Math.ceil(Math.log2(12 / (unit * zoom))));
  const tick=spacing * 4;
  return <div aria-hidden="true" className="composition-guides" style={{
    width:width*zoom,height:height*zoom,transform:"scale(" + (1/zoom) + ")",
  }}>
    {grid && <div className="composition-grid" style={{backgroundSize:spacing*zoom+"px "+spacing*zoom+"px"}}/>}
    {rulers && (["x","y"] as const).map(axis=>{
      const size=axis==="x"?width:height;
      return <div key={axis} className={"composition-ruler ruler-"+axis}>
        {Array.from({length:Math.ceil(size/tick)},(_,i)=>
          <span key={i} style={axis==="x"?{left:i*tick*zoom}:{top:i*tick*zoom}}>{i*tick}</span>)}
      </div>;
    })}
  </div>;
}

function keyframeTransform(kf: Keyframe): string {
  const props = kf.properties as Record<string, string | number>;
  const parts: string[] = [];
  if (props.translateX != null) parts.push(`translateX(${props.translateX})`);
  if (props.translateY != null) parts.push(`translateY(${props.translateY})`);
  if (props.scale != null) parts.push(`scale(${props.scale})`);
  if (props.scaleX != null) parts.push(`scaleX(${props.scaleX})`);
  if (props.scaleY != null) parts.push(`scaleY(${props.scaleY})`);
  if (props.rotate != null) parts.push(`rotate(${props.rotate}deg)`);
  if (props.skewX != null) parts.push(`skewX(${props.skewX}deg)`);
  if (props.skewY != null) parts.push(`skewY(${props.skewY}deg)`);
  return parts.join(" ");
}

function keyframeOpacity(kf: Keyframe): number {
  const props = kf.properties as Record<string, string | number>;
  return typeof props.opacity === "number" ? props.opacity : 1;
}

export function MotionCanvas({showAgent}: {showAgent: () => void}) {
  const tr = useT();
  const components = useProjectStore((s) => s.components);
  const loading = useProjectStore((s) => s.loading);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const projectId = useProjectStore((s) => s.projectId);
  const project = useProjectStore((s) => s.project);
  const loadProject = useProjectStore((s) => s.loadProject);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const selectComponent = useUiStore((s) => s.selectComponent);
  const toggleSelection = useUiStore((s) => s.toggleSelection);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const triggerReplay = useUiStore((s) => s.triggerReplay);
  const replayTrigger = useUiStore((s) => s.replayTrigger);
  const hiddenIds = useUiStore((s) => s.hiddenIds);
  const soloedId = useUiStore((s) => s.soloedId);
  const lockedIds = useUiStore((s) => s.lockedIds);
  const canvasSize = useUiStore((s) => s.canvasSize);
  const previewName = useUiStore(s => s.studyPreview);
  const preview = !projectId && !loading && !isStreaming ? clips.find(c => c.title===previewName) : undefined;
  const setArtboard = useProjectStore((s) => s.setArtboard);
  const playbackSpeed = useUiStore((s) => s.playbackSpeed);
  const onionSkin = useUiStore((s) => s.onionSkin);
  const setOnionSkin = useUiStore((s) => s.setOnionSkin);
  const setPreviewOpen = useUiStore((s) => s.setPreviewOpen);
  const canvasPan = useUiStore((s) => s.canvasPan);
  const canvasZoom = useUiStore((s) => s.canvasZoom);
  const setCanvasPan = useUiStore((s) => s.setCanvasPan);
  const setCanvasZoom = useUiStore((s) => s.setCanvasZoom);
  const spaceHeld = useUiStore((s) => s.spaceHeld);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const setSnapToGrid = useUiStore((s) => s.setSnapToGrid);
  const showRulers = useUiStore((s) => s.showRulers);
  const setShowRulers = useUiStore((s) => s.setShowRulers);
  const setContextMenu = useUiStore((s) => s.setContextMenu);
  const setMarqueeRect = useUiStore((s) => s.setMarqueeRect);
  const marqueeRect = useUiStore((s) => s.marqueeRect);
  const smartGuides = useUiStore((s) => s.smartGuides);
  const showMotionPaths = useUiStore((s) => s.showMotionPaths);
  const setShowMotionPaths = useUiStore((s) => s.setShowMotionPaths);
  const showPerformanceMonitor = useUiStore((s) => s.showPerformanceMonitor);
  const setShowPerformanceMonitor = useUiStore((s) => s.setShowPerformanceMonitor);
  const fitToScreenTrigger = useUiStore((s) => s.fitToScreenTrigger);
  const hoveredId = useUiStore((s) => s.hoveredComponentId);
  const setHoveredId = useUiStore((s) => s.setHoveredComponentId);
  const generationFlashTrigger = useUiStore((s) => s.generationFlashTrigger);
  const marqueeRef = useRef<{ startX: number; startY: number } | null>(null);
  // Track in-progress component drag-to-move so we can update live and commit on release.
  const componentDragRef = useRef<{
    componentId: string;
    before: typeof components;
    startMouseX: number;
    startMouseY: number;
    startLeft: number;
    startTop: number;
    moved: boolean;
  } | null>(null);
  const CANVAS_W = canvasSize.width;
  const CANVAS_H = canvasSize.height;

  const cue=useFrameCue(s=>s.cue);
  const visibleComponents = useMemo(
    () => components.filter(c => !hiddenIds.has(c.id) && (soloedId === null || c.id === soloedId)),
    [components, hiddenIds, soloedId],
  );
  const stage = useRef<HTMLDivElement>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [showGrid, setShowGrid] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const canvasAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setReplayKey((k) => k + 1);
  }, [replayTrigger]);

  const { css, nodes, boardFilter } = useMemo(
    () => renderSpec(cue ? visibleComponents.map(c=>c===cue.layer?cue.proposal:c) : visibleComponents, playbackSpeed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleComponents, replayKey, playbackSpeed, cue],
  );

  // Measure in unscaled layout coordinates. A normal-flow layer may have
  // neither an explicit origin nor a fixed size in the motion spec.
  const [boxes, setBoxes] = useState<ComponentBox[]>([]);
  useLayoutEffect(() => {
    if (!stage.current || !selectedIds.size) {
      setBoxes(previous => previous.length ? [] : previous);
      return;
    }
    const elements = Array.from(stage.current.querySelectorAll<HTMLElement>("[data-om-component-id]"));
    const measure = () => {
      const next = elements.flatMap(el => {
        const id = el.dataset.omComponentId;
        if (!id || !selectedIds.has(id)) return [];
        return [{ id, left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }];
      });
      setBoxes(previous => previous.length === next.length && previous.every((box, i) =>
        box.id === next[i].id && box.left === next[i].left && box.top === next[i].top &&
        box.width === next[i].width && box.height === next[i].height) ? previous : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    elements.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [selectedIds, nodes, canvasSize]);
  const selectedBox = boxes.find(box => box.id === selectedId);

  const previousAnimations=useRef<Animation[]>([]);
  // Seek only authored layer animations. Selection and UI transitions keep their own clocks.
  useLayoutEffect(() => {
    const animations = stage.current?.getAnimations({ subtree: true }).filter(
      animation => animation instanceof CSSAnimation && animation.animationName.startsWith("om-anim-"),
    ) ?? [];
    const video=!!useProjectStore.getState().project?.tokens.videoSource;
    // getAnimations omits finished clips without forwards fill. Retain paused
    // handles across style edits so a backwards seek can reveal them again.
    if (video) {
      const live=new Set(animations);
      for(const a of previousAnimations.current) {
        if(!live.has(a) && a.playState==="paused" && a.effect instanceof KeyframeEffect &&
            a.effect.target && stage.current?.contains(a.effect.target)) animations.push(a);
      }
    }
    previousAnimations.current=video ? animations : [];
    const tracks=animations.map(animation=>{
      const effect=animation.effect;
      const timing=effect?.getComputedTiming();
      return {animation, node:video && effect instanceof KeyframeEffect && effect.target instanceof HTMLElement ? effect.target : null,
        start:timing?.fill==="both" || timing?.fill==="backwards" ? -Infinity : timing?.delay??0,
        end:timing?.fill==="none" || timing?.fill==="backwards" ? Number(timing.endTime??Infinity) : Infinity};
    });
    const sync = () => {
      const { timelineActive, playheadMs } = useUiStore.getState();
      if (!timelineActive) return;
      const time=playheadMs/playbackSpeed;
      for(const {animation,node,start,end} of tracks) {
        if (animation.playState !== "paused") animation.pause();
        animation.currentTime=time;
        if(node) {
          const inactive=time<start || time>=end;
          if(node.inert!==inactive) node.inert=inactive;
        }
      }
    };
    sync();
    return useUiStore.subscribe((state, previous) => {
      if (state.playheadMs !== previous.playheadMs || state.timelineActive !== previous.timelineActive) sync();
    });
  }, [css, replayKey, playbackSpeed, projectId]);

  // FLIP layout animations: when the component list changes (reorder,
  // insert, remove, resize), animate the position/size transition instead
  // of letting the DOM jump. The trigger is the ordered id list so the
  // hook captures the "first" rect before the browser paints the new layout.
  const flipTrigger = useMemo(
    () => nodes.map((n) => n.componentId).join("|"),
    [nodes],
  );
  useLayoutFlip(flipTrigger, { duration: 220, enterNew: true });

  // 3D camera: when project tokens carry a camera config, apply perspective
  // + perspective-origin to the canvas viewport. Layers with translateZ in
  // their transform automatically receive parallax via CSS 3D.
  const cameraStyle = useMemo<React.CSSProperties>(() => {
    const raw = project?.tokens?.camera;
    if (typeof raw !== "string") return {};
    try {
      const cam = JSON.parse(raw) as {
        positionX: number; positionY: number; positionZ: number;
        focalLength: number; rotateX?: number; rotateY?: number; rotateZ?: number;
      };
      // Perspective distance scales with camera Z and focal length. Higher
      // focal length = more zoomed-in feel (smaller perspective distance).
      const perspective = Math.max(100, cam.positionZ * (50 / Math.max(20, cam.focalLength)));
      const style: React.CSSProperties = {
        perspective: `${perspective}px`,
        perspectiveOrigin: `${50 + (cam.positionX / 10)}% ${50 + (cam.positionY / 10)}%`,
        transformStyle: "preserve-3d",
      };
      if (cam.rotateX || cam.rotateY || cam.rotateZ) {
        style.transform = `rotateX(${cam.rotateX ?? 0}deg) rotateY(${cam.rotateY ?? 0}deg) rotateZ(${cam.rotateZ ?? 0}deg)`;
      }
      return style;
    } catch {
      return {};
    }
  }, [project?.tokens?.camera]);

  // Parse listeners from project tokens
  const listeners = useMemo(() => {
    const raw = project?.tokens?.listeners;
    if (typeof raw !== "string") return [];
    try {
      const parsed = JSON.parse(raw) as { listeners: Array<Record<string, unknown>> };
      return parsed.listeners ?? [];
    } catch {
      return [];
    }
  }, [project?.tokens?.listeners]);

  const listenersByComponent = useMemo(() => {
    const map = new Map<string, typeof listeners>();
    for (const l of listeners) {
      const cid = String(l.componentId);
      if (!map.has(cid)) map.set(cid, []);
      map.get(cid)!.push(l);
    }
    return map;
  }, [listeners]);

  const executeListenerAction = useCallback(
    (action: Record<string, unknown>) => {
      const type = String(action.type);
      const target = String(action.target);
      if (type === "playAnimation") {
        triggerReplay();
      } else if (type === "setProperty") {
        const prop = String(action.property ?? "opacity");
        const val = action.value as string | number;
        const comp = useProjectStore.getState().components.find((c) => c.id === target);
        if (comp && projectId) {
          const newStyle = { ...comp.style, [prop]: val };
          void api.patchComponent(projectId, target, { style: newStyle }).then(() => {
            if (projectId) void loadProject(projectId);
          });
        }
      } else if (type === "applyState") {
        const tokens = project?.tokens;
        const smRaw = tokens?.stateMachine;
        if (typeof smRaw === "string") {
          try {
            const sm = JSON.parse(smRaw) as { states: Array<{ id: string; components: Record<string, { style: Record<string, string | number> }> }> };
            const state = sm.states.find((s) => s.id === target);
            if (state) {
              for (const [compId, data] of Object.entries(state.components)) {
                useProjectStore.getState().updateComponentLive(compId, data.style);
                if (projectId) void api.patchComponent(projectId, compId, { style: data.style }).catch(() => {});
              }
            }
          } catch { /* ignore */ }
        }
      }
    },
    [triggerReplay, projectId, project?.tokens, loadProject],
  );


  const zoomIn = useCallback(() => setCanvasZoom(canvasZoom + 0.25), [canvasZoom, setCanvasZoom]);
  const zoomOut = useCallback(() => setCanvasZoom(canvasZoom - 0.25), [canvasZoom, setCanvasZoom]);

  const previousFit=useRef(1);
  const fitToScreen = useCallback(() => {
    const area = canvasAreaRef.current;
    if (!area) return;
    const rect = area.getBoundingClientRect();
    const padding = Math.min(64, Math.min(rect.width, rect.height) * .12);
    const scaleW = (rect.width - padding) / CANVAS_W;
    const scaleH = (rect.height - padding) / CANVAS_H;
    const scale = Math.min(scaleW, scaleH, 1);
    setCanvasZoom(scale);
    previousFit.current=useUiStore.getState().canvasZoom;
    setCanvasPan({ x: 0, y: 0 });
  }, [CANVAS_W, CANVAS_H, setCanvasZoom, setCanvasPan]);

  useEffect(() => {
    const area = canvasAreaRef.current;
    if (!area) return;

    const observer = new ResizeObserver(() => {
      const { canvasZoom, canvasPan } = useUiStore.getState();
      if (canvasPan.x || canvasPan.y || Math.abs(canvasZoom - previousFit.current) > .001) return;
      fitToScreen();

    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [fitToScreen]);

  const frameSelected = useCallback(() => {
    if (!selectedId) { fitToScreen(); return; }
    const comp = components.find((c) => c.id === selectedId);
    if (!comp) { fitToScreen(); return; }
    const w = parsePx(comp.style.width, CANVAS_W, CANVAS_W);
    const h = parsePx(comp.style.height, CANVAS_H, CANVAS_H);
    const area = canvasAreaRef.current;
    if (!area) return;
    const rect = area.getBoundingClientRect();
    const padding = 80;
    const scale = Math.min((rect.width - padding) / w, (rect.height - padding) / h, 3);
    setCanvasZoom(scale);
    const centerX = parsePx(comp.style.left, 0, CANVAS_W) + w / 2;
    const centerY = parsePx(comp.style.top, 0, CANVAS_H) + h / 2;
    setCanvasPan({ x: (CANVAS_W / 2 - centerX) * scale, y: (CANVAS_H / 2 - centerY) * scale });
  }, [selectedId, components, CANVAS_W, CANVAS_H, setCanvasZoom, setCanvasPan, fitToScreen]);

  // Auto-fit canvas to center generated content after AI generation.
  useEffect(() => {
    fitToScreen();
  }, [projectId, fitToScreenTrigger, fitToScreen]);

  // Generation flash — when a spec_update lands with new components,
  // trigger a brief CSS animation on the canvas to draw the eye. The
  // flash class is applied for the animation duration then removed.
  const [flashKey, setFlashKey] = useState(0);
  useEffect(() => {
    if (generationFlashTrigger > 0) setFlashKey((k) => k + 1);
  }, [generationFlashTrigger]);

  // Pan + marquee handlers
  const onCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 2) return; // right-click handled by onContextMenu
    if (spaceHeld || e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, panX: canvasPan.x, panY: canvasPan.y };
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    } else if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains("canvas-area-bg")) {
      clearSelection();
      // Start marquee selection
      const rect = canvasAreaRef.current?.getBoundingClientRect();
      if (rect) {
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        marqueeRef.current = { startX: x, startY: y };
        setMarqueeRect({ x, y, w: 0, h: 0 });
      }
    }
  }, [spaceHeld, canvasPan, clearSelection, setMarqueeRect]);

  // Marquee drag handler
  useEffect(() => {
    if (!marqueeRef.current) return;
    const onMouseMove = (e: MouseEvent) => {
      const rect = canvasAreaRef.current?.getBoundingClientRect();
      if (!rect || !marqueeRef.current) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const sx = marqueeRef.current.startX;
      const sy = marqueeRef.current.startY;
      setMarqueeRect({
        x: Math.min(sx, x),
        y: Math.min(sy, y),
        w: Math.abs(x - sx),
        h: Math.abs(y - sy),
      });
    };
    const onMouseUp = () => {
      const mr = marqueeRef.current;
      const rect = useUiStore.getState().marqueeRect;
      if (mr && rect && rect.w > 3 && rect.h > 3) {
        // Compute which components intersect the marquee (in canvas coordinates)
        const canvasEl = document.querySelector("[data-om-canvas]") as HTMLElement | null;
        if (canvasEl) {
          const cRect = canvasEl.getBoundingClientRect();
          // Marquee is in screen coords relative to canvas area; convert to canvas coords
          const scaleX = CANVAS_W / cRect.width;
          const scaleY = CANVAS_H / cRect.height;
          const mx = (rect.x - (cRect.left - (canvasAreaRef.current?.getBoundingClientRect().left ?? 0))) * scaleX;
          const my = (rect.y - (cRect.top - (canvasAreaRef.current?.getBoundingClientRect().top ?? 0))) * scaleY;
          const mw = rect.w * scaleX;
          const mh = rect.h * scaleY;
          const intersected = Array.from(canvasEl.querySelectorAll<HTMLElement>("[data-om-component-id]")).flatMap(el => {
            const id = el.dataset.omComponentId;
            if (!id || el.inert || useUiStore.getState().lockedIds.has(id)) return [];
            return el.offsetLeft < mx + mw && el.offsetLeft + el.offsetWidth > mx &&
              el.offsetTop < my + mh && el.offsetTop + el.offsetHeight > my ? [id] : [];
          });
          if (intersected.length > 0) {
            useUiStore.getState().setSelectedIds(intersected);
          }
        }
      }
      marqueeRef.current = null;
      setMarqueeRect(null);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [CANVAS_W, CANVAS_H, components, setMarqueeRect]);

  // Component drag-to-move: when a component drag is in progress, update its
  // position live via updateComponentLive (no history entries during drag),
  // then commit the final position on mouseup as one edit.
  // Smart alignment guides snap the dragged box to sibling edges/centers and
  // artboard midlines for a Figma-like feel.
  const gridStep = useUiStore((s) => s.snapSize);
  useEffect(() => {

    const onMouseMove = (e: MouseEvent) => {
      const drag = componentDragRef.current;
      if (!drag) return;
      const dx = (e.clientX - drag.startMouseX) / canvasZoom;
      const dy = (e.clientY - drag.startMouseY) / canvasZoom;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && !drag.moved) return;
      drag.moved = true;
      let newLeft = drag.startLeft + dx;
      let newTop = drag.startTop + dy;
      if (snapToGrid) {
        newLeft = Math.round(newLeft / gridStep) * gridStep;
        newTop = Math.round(newTop / gridStep) * gridStep;
      }
      // Smart guides: snap to sibling edges/centers and artboard midlines.
      const comp = useProjectStore.getState().components.find((c) => c.id === drag.componentId);
      if (comp) {
        const s = comp.style as Record<string, string | number>;
        const w = parsePx(s.width, 100, canvasSize.width);
        const h = parsePx(s.height, 100, canvasSize.height);
        const guideResult = computeGuides(
          drag.componentId,
          { left: newLeft, top: newTop, width: w, height: h },
          useProjectStore.getState().components,
          CANVAS_W,
          CANVAS_H,
        );
        newLeft += guideResult.snapDx;
        newTop += guideResult.snapDy;
        useUiStore.getState().setSmartGuides(guideResult.guides);
      }
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
      useProjectStore.getState().updateComponentLive(drag.componentId, { left: newLeft, top: newTop });
    };
    const onMouseUp = () => {
      const drag = componentDragRef.current;
      componentDragRef.current = null;
      useUiStore.getState().setSmartGuides([]);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (drag?.moved) void commitCanvasEdit(drag.before, [drag.componentId]);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [canvasZoom, snapToGrid, gridStep, projectId, CANVAS_W, CANVAS_H]);

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    // Determine if right-clicked on a component
    const target = e.target as HTMLElement;
    const node = target.closest("[data-om-component-id]");
    const matchedId = node?.getAttribute("data-om-component-id") ?? null;
    if (matchedId && !useUiStore.getState().selectedIds.has(matchedId)) selectComponent(matchedId);
    setContextMenu({ x: e.clientX, y: e.clientY, componentId: matchedId });
  }, [components, selectComponent, setContextMenu]);

  useEffect(() => {
    if (!isPanning) return;
    const onMouseMove = (e: MouseEvent) => {
      if (!panStartRef.current) return;
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setCanvasPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
    };
    const onMouseUp = () => {
      setIsPanning(false);
      panStartRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [isPanning, setCanvasPan]);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    // Exponential zoom so each wheel notch scales by a constant factor
    // instead of adding a fixed step. Feels linear to the eye and works
    // across zoom ranges (10%–500%) without becoming jerky at the extremes.
    // Touchpads fire many small deltaY events; mice fire a few large ones.
    // A 0.0015 factor keeps touchpads smooth while mice still jump by ~15%.
    const factor = Math.exp(-e.deltaY * 0.0015);
    setCanvasZoom(canvasZoom * factor);
  }, [canvasZoom, setCanvasZoom]);

  const handleAddShape = useCallback(async (shape: Shape) => {
    const target = projectId ?? await ensureCanvasProject();
    const names: Record<string, string> = {
      rectangle: "Rectangle", circle: "Circle", text: "Text",
      triangle: "Triangle", star: "Star", polygon: "Pentagon",
      line: "Line", arrow: "Arrow",
    };
    const baseStyle: Record<string, string | number> = { position: "absolute" };
    if (shape === "rectangle") {
      baseStyle.left = "40%"; baseStyle.top = "40%"; baseStyle.width = 120; baseStyle.height = 80;
      baseStyle.backgroundColor = "#e5e5e5"; baseStyle.borderRadius = "8px";
    } else if (shape === "circle") {
      baseStyle.left = "42%"; baseStyle.top = "40%"; baseStyle.width = 80; baseStyle.height = 80;
      baseStyle.backgroundColor = "#e5e5e5"; baseStyle.borderRadius = "50%";
    } else if (shape === "text") {
      baseStyle.left = "40%"; baseStyle.top = "45%"; baseStyle._content = "Text";
      baseStyle.fontSize = 24; baseStyle.color = "#f4f6fb"; baseStyle.fontWeight = 600;
    } else if (shape === "triangle") {
      baseStyle.left = "42%"; baseStyle.top = "40%"; baseStyle.width = 90; baseStyle.height = 80;
      baseStyle.backgroundColor = "#e5e5e5";
      baseStyle.clipPath = "polygon(50% 0%, 0% 100%, 100% 100%)";
    } else if (shape === "star") {
      baseStyle.left = "42%"; baseStyle.top = "40%"; baseStyle.width = 90; baseStyle.height = 90;
      baseStyle.backgroundColor = "#e5e5e5";
      baseStyle.clipPath = "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)";
    } else if (shape === "polygon") {
      baseStyle.left = "42%"; baseStyle.top = "40%"; baseStyle.width = 90; baseStyle.height = 90;
      baseStyle.backgroundColor = "#e5e5e5";
      baseStyle.clipPath = "polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%)";
    } else if (shape === "line") {
      baseStyle.left = "30%"; baseStyle.top = "48%"; baseStyle.width = 180; baseStyle.height = 2;
      baseStyle.backgroundColor = "#e5e5e5";
    } else if (shape === "arrow") {
      baseStyle.left = "35%"; baseStyle.top = "45%"; baseStyle.width = 120; baseStyle.height = 40;
      baseStyle.backgroundColor = "#e5e5e5";
      baseStyle.clipPath = "polygon(0% 40%, 60% 40%, 60% 0%, 100% 50%, 60% 100%, 60% 60%, 0% 60%)";
    }
    const comp = await api.createComponent(target, { name: names[shape], style: baseStyle });
    if (useProjectStore.getState().projectId !== target) return;
    useProjectStore.getState().addComponentLocal(comp);
    selectComponent(comp.id);
  }, [projectId, selectComponent]);

  function resizeBoard(size: {width:number; height:number}) {
    if (CANVAS_W === size.width && CANVAS_H === size.height) return;
    if (!projectId) useUiStore.setState({canvasSize:size, studyPreview:null});
    else void setArtboard(size).catch(() => {
      if (useProjectStore.getState().projectId === projectId) {
        useProjectStore.setState({ historyError: "Canvas size could not be saved." });
      }
    });
    setCanvasZoom(1);
    setCanvasPan({x:0,y:0});
  }

  const cursorStyle = isPanning ? "grabbing" : spaceHeld ? "grab" : "default";
  const artboardBg = String(project?.tokens?.artboardBackground ?? "");
  const canvasBg = artboardBg || artboardBg === "transparent"
    ? artboardBg
    : "radial-gradient(120% 120% at 50% 0%, #161616 0%, #000000 60%)";

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="canvas-header">
      <InsertTools insert={handleAddShape} disabled={loading || isStreaming}/>
      <div className="canvas-tools px-3 py-1.5 border-b border-edge flex items-center gap-2 bg-panel flex-shrink-0">
        <span className="text-[10px] uppercase tracking-wide text-gray-500">{tr("Canvas")}</span>
        <div className="flex items-center gap-1">
          {(["width","height"] as const).map(axis => (
            <label key={axis} className="canvas-dimension">
              {axis === "height" && <span>×</span>}
              <input key={canvasSize[axis]} type="number" min={MIN_DIM} max={MAX_DIM}
                aria-label={`Canvas ${axis} in pixels`} defaultValue={canvasSize[axis]}
                onFocus={event => event.currentTarget.select()}
                onKeyDown={event => {
                  if (event.key === "Escape") event.currentTarget.value = String(canvasSize[axis]);
                  if (event.key === "Enter" || event.key === "Escape") {
                    event.stopPropagation();
                    event.currentTarget.blur();
                  }
                }}
                onBlur={event => {
                  const value = event.currentTarget.valueAsNumber;
                  const next = Number.isFinite(value) ? Math.min(MAX_DIM, Math.max(MIN_DIM, Math.round(value))) : canvasSize[axis];
                  event.currentTarget.value = String(next);
                  resizeBoard({...canvasSize, [axis]: next});
                }}/>
            </label>
          ))}
          <label className="tool-picker" title={tr("Artboard presets")}>
            ▾
            <select aria-label={tr("Artboard presets")} value="" onChange={event => {
              const [width,height] = event.target.value.split("x").map(Number);
              resizeBoard({width,height});
            }}>
              <option value="" disabled>{tr("Canvas")}</option>
              {["640x360","1280x720","1920x1080","1080x1920","1080x1080","1080x1350"].map(value =>
                <option key={value} value={value}>{value.replace("x"," × ")}</option>)}
            </select>
          </label>
        </div>
        {preview ? <StudyControls clip={preview} insert={handleAddShape}/> :
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setShowGrid((v) => !v)} className={`px-2 py-0.5 text-[10px] rounded ${showGrid ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300"}`} title={tr("Toggle grid")} aria-label={tr("Toggle grid")} aria-pressed={showGrid}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M4 4h16v16H4ZM4 12h16M12 4v16"/></svg></button>
          <button onClick={() => setSnapToGrid(!snapToGrid)} className={`px-2 py-0.5 text-[10px] rounded ${snapToGrid ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300"}`} title={tr("Snap to grid")} aria-label={tr("Toggle snap to grid")} aria-pressed={snapToGrid}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M4 4v9a8 8 0 0 0 16 0V4h-5v9a3 3 0 0 1-6 0V4ZM4 8h5m6 0h5"/></svg></button>
          <button onClick={() => setShowRulers(!showRulers)} className={`px-2 py-0.5 text-[10px] rounded ${showRulers ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300"}`} title={tr("Toggle rulers")} aria-label={tr("Toggle rulers")} aria-pressed={showRulers}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 6h18v12H3ZM7 6v6m5-6v3m5-3v6"/></svg></button>
          <button onClick={() => setOnionSkin({ enabled: !onionSkin.enabled })} className={`px-2 py-0.5 text-[10px] rounded ${onionSkin.enabled ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300"}`} title={tr("Toggle onion skin")} aria-label={tr("Toggle onion skin")} aria-pressed={onionSkin.enabled}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M15 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M21 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0"/></svg></button>
          <button onClick={() => setShowMotionPaths(!showMotionPaths)} className={`px-2 py-0.5 text-[10px] rounded ${showMotionPaths ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300"}`} title={tr("Toggle motion paths")} aria-label={tr("Toggle motion paths")} aria-pressed={showMotionPaths}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M2 18C8 -14 16 38 22 6"/></svg></button>
          <button onClick={() => setShowPerformanceMonitor(!showPerformanceMonitor)} className={`px-2 py-0.5 text-[10px] rounded ${showPerformanceMonitor ? "bg-accent/20 text-accent" : "text-gray-500 hover:text-gray-300"}`} title={tr("Toggle performance monitor")} aria-label={tr("Toggle performance monitor")} aria-pressed={showPerformanceMonitor}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M2 12H7L10 4l4 16 3-8h5"/></svg></button>
          <button onClick={() => setPreviewOpen(true)} className="px-2 py-0.5 text-[10px] text-gray-500 hover:text-accent bg-panel2 border border-edge rounded" title={tr("Fullscreen preview")} aria-label={tr("Open fullscreen preview")}><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/></svg></button>
          <div className="flex items-center border border-edge rounded overflow-hidden">
            <button onClick={zoomOut} className="w-6 h-6 flex items-center justify-center text-xs text-gray-400 hover:text-accent bg-panel2" title={tr("Zoom out")} aria-label={tr("Zoom out")}>−</button>
            <span className="text-[10px] text-gray-500 font-mono w-10 text-center bg-panel border-l border-r border-edge py-0.5">{Math.round(canvasZoom * 100)}%</span>
            <button onClick={zoomIn} className="w-6 h-6 flex items-center justify-center text-xs text-gray-400 hover:text-accent bg-panel2" title={tr("Zoom in")} aria-label={tr("Zoom in")}>+</button>
          </div>
          <button onClick={fitToScreen} className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-accent bg-panel2 border border-edge rounded" title={tr("Fit to screen")} aria-label={tr("Fit to screen")}>{tr("Fit")}</button>
          <button onClick={frameSelected} className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-accent bg-panel2 border border-edge rounded" title={tr("Frame selected")} aria-label={tr("Frame selected")}>▤</button>
          <button onClick={triggerReplay} className="ml-1 px-2.5 py-0.5 text-[10px] rounded bg-accent hover:bg-accent2 text-black font-medium" title={tr("Replay (Shift+R)")} aria-label={tr("Replay animation")}>{tr("▶ Replay")}</button>
        </div>}
      </div>

      </div>
      {/* Canvas area */}
      <div
        ref={canvasAreaRef}
        className="flex-1 overflow-hidden flex items-center justify-center relative canvas-area-bg"
        style={{ cursor: cursorStyle }}
        onMouseDown={onCanvasMouseDown}
        onContextMenu={onContextMenu}
        onWheel={preview ? undefined : onWheel}
      >
        <style>{css}</style>
        {isStreaming && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 2,
              background: "linear-gradient(90deg, transparent, var(--text), transparent)",
              backgroundSize: "200% 100%",
              animation: "om-agent-scan 1.5s linear infinite",
              zIndex: 100,
              pointerEvents: "none",
            }}
          />
        )}
        {isStreaming && (
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 12,
              zIndex: 101,
              pointerEvents: "none",
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 10,
              fontFamily: "var(--mono)",
              color: "var(--text)",
              background: "rgba(0,0,0,0.6)",
              border: "1px solid var(--border)",
              borderRadius: 4,
              padding: "2px 8px",
              letterSpacing: "0.04em",
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--text)",
                animation: "om-pulse 1.2s ease-in-out infinite",
              }}
            />
            {tr("AGENT WORKING")}
          </div>
        )}
        <style>{`
          @keyframes om-agent-scan {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
          }
          @keyframes om-pulse {
            0%, 100% { opacity: 0.4; }
            50% { opacity: 1; }
          }
        `}</style>
        <AlignmentToolbar />
        {/* Marquee selection rectangle */}
        {marqueeRect && marqueeRect.w > 0 && (
          <div
            className="absolute pointer-events-none border border-white/30 bg-white/5"
            style={{
              left: marqueeRect.x,
              top: marqueeRect.y,
              width: marqueeRect.w,
              height: marqueeRect.h,
            }}
          />
        )}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-gray-500 text-sm animate-pulse">{tr("Loading project…")}</div>
          </div>
        )}
        {preview ? <StudyPreview key={preview.title} clip={preview}/> : !loading && !isStreaming && components.length === 0 && (
          <CanvasEmptyState insert={handleAddShape} />
        )}
        <div
          key={replayKey}
          ref={stage}
          data-om-canvas
          className={`relative composition-frame ${flashKey > 0 ? "gen-flash" : ""}`}
          style={{
            width: CANVAS_W,
            flexShrink: 0,
            visibility: loading || preview ? "hidden" : "visible",
            height: CANVAS_H,
            transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})`,
            transformOrigin: "center center",
            background: canvasBg,
            filter: boardFilter,
          }}
          onMouseLeave={() => setHoveredId(null)}
        >
          {/* Rendered components */}
          <div className="absolute inset-0 overflow-hidden" style={cameraStyle}>
            {nodes.map((node) => {
              const Tag = node.tag as React.ElementType;
              const isSelected = selectedIds.has(node.componentId);
              const isLocked = lockedIds.has(node.componentId);
              const compListeners = listenersByComponent.get(node.componentId) ?? [];
              const findListener = (evt: string) => compListeners.find((l) => l.eventType === evt);
              const isMediaTag = node.tag === "img" || node.tag === "video" || node.tag === "audio";
              const isVoidTag = node.tag === "img" || node.tag === "input" || node.tag === "br" || node.tag === "hr";
              // JS-driven layers (particle emitters, audio bindings, live
              // expressions) delegate to <RuntimeLayer> instead of a plain
              // tag — the runtime owns the RAF loop and DOM mutations.
              if (node.runtime) {
                return (
                  <RuntimeLayer
                    key={node.componentId}
                    node={node}
                    className={`${node.className} ${isSelected ? "selection-outline" : ""}`}
                  />
                );
              }
              const mediaProps = isMediaTag ? {
                src: node.src ?? undefined,
                poster: node.poster ?? undefined,
                loop: node.loop || undefined,
                muted: node.muted || undefined,
                autoPlay: node.autoplay || undefined,
                controls: node.controls || undefined,
                playsInline: true,
              } : {};
              const eventHandlers = {
                onClick: (e: React.MouseEvent) => {
                  e.stopPropagation();
                  if (isLocked) return;
                  const cl = findListener("click");
                  if (cl && cl.action) executeListenerAction(cl.action as Record<string, unknown>);
                  if (e.shiftKey || e.metaKey || e.ctrlKey) {
                    toggleSelection(node.componentId);
                  } else {
                    selectComponent(isSelected && selectedIds.size === 1 ? null : node.componentId);
                  }
                },
                onMouseEnter: (e: React.MouseEvent) => {
                  e.stopPropagation();
                  setHoveredId(node.componentId);
                  const cl = findListener("pointerEnter");
                  if (cl && cl.action) executeListenerAction(cl.action as Record<string, unknown>);
                },
                onMouseLeave: (e: React.MouseEvent) => {
                  e.stopPropagation();
                  setHoveredId(null);
                  const cl = findListener("pointerLeave");
                  if (cl && cl.action) executeListenerAction(cl.action as Record<string, unknown>);
                },
                onMouseDown: (e: React.MouseEvent) => {
                  const cl = findListener("pointerDown");
                  if (cl && cl.action) executeListenerAction(cl.action as Record<string, unknown>);
                  // Initiate drag-to-move when: left button, not space-panning,
                  // not shift-multiselecting, and component is not locked.
                  if (e.button === 0 && !spaceHeld && !e.shiftKey && !e.metaKey && !e.ctrlKey && !isLocked && !useProjectStore.getState().historyBusy) {
                    const comp = components.find((c) => c.id === node.componentId);
                    if (comp) {
                      const startLeft = (e.currentTarget as HTMLElement).offsetLeft;
                      const startTop = (e.currentTarget as HTMLElement).offsetTop;
                      componentDragRef.current = {
                        componentId: node.componentId,
                        before: components,
                        startMouseX: e.clientX,
                        startMouseY: e.clientY,
                        startLeft,
                        startTop,
                        moved: false,
                      };
                      // Select the component on drag start
                      selectComponent(node.componentId);
                    }
                  }
                },
                onMouseUp: () => {
                  const cl = findListener("pointerUp");
                  if (cl && cl.action) executeListenerAction(cl.action as Record<string, unknown>);
                },
              };
              const isHovered = hoveredId === node.componentId;
              const outlineClass = isSelected
                ? "selection-outline"
                : isHovered && !isLocked
                ? "canvas-hover-outline"
                : "";
              if (isVoidTag) {
                return (
                  <Tag
                    key={node.componentId}
                    ref={(el: HTMLElement | null) => { canvasFlipRegistry.register(node.componentId, el); }}
                    className={`${node.className} ${isLocked ? "cursor-not-allowed" : "cursor-pointer"} ${outlineClass}`}
                    data-om-name={node.name}
                    data-om-component-id={node.componentId}
                    {...mediaProps}
                    {...eventHandlers}
                  />
                );
              }
              return (
                <Tag
                  key={node.componentId}
                  ref={(el: HTMLElement | null) => { canvasFlipRegistry.register(node.componentId, el); }}
                  className={`${node.className} ${isLocked ? "cursor-not-allowed" : "cursor-pointer"} ${outlineClass}`}
                  data-om-name={node.name}
                  data-om-component-id={node.componentId}
                  {...mediaProps}
                  {...eventHandlers}
                >
                  {isMediaTag ? null : node.spatial ? <SpatialCanvas value={node.spatial}/> : node.content}
                </Tag>
              );
            })}
          </div>

          {(showGrid || showRulers) && !preview && (
            <CanvasGuides width={CANVAS_W} height={CANVAS_H} zoom={canvasZoom}
              step={gridStep} grid={showGrid} rulers={showRulers}/>
          )}

          {/* Smart alignment guides */}
          {smartGuides.length > 0 && (
            <svg className="absolute inset-0 pointer-events-none" width={CANVAS_W} height={CANVAS_H} style={{ overflow: "visible" }}>
              {smartGuides.map((g, i) =>
                g.axis === "x" ? (
                  <line key={i} x1={g.position} y1={g.start} x2={g.position} y2={g.start + g.length} stroke="white" strokeWidth={1} />
                ) : (
                  <line key={i} x1={g.start} y1={g.position} x2={g.start + g.length} y2={g.position} stroke="white" strokeWidth={1} />
                ),
              )}
            </svg>
          )}

          {/* Motion path visualization overlay (all components, easing-colored) */}
          <MotionPathOverlay />

          {/* Real-time performance overlay (FPS, animations, memory) */}
          <PerformanceMonitor />

          {/* Selection overlay with resize/rotate handles (single selection) */}
          {selectedBox && selectedIds.size === 1 && !lockedIds.has(selectedBox.id) && <SelectionOverlay box={selectedBox} />}

          {/* Multi-select group gizmo (2+ selected) */}
          {selectedIds.size > 1 && <MultiSelectGizmo boxes={boxes.filter(box => !lockedIds.has(box.id))} />}

          {/* Onion skin ghost frames */}
          {onionSkin.enabled && selectedId && (() => {
            const comp = components.find((c) => c.id === selectedId);
            if (!comp || comp.keyframes.length < 2) return null;
            const ghostKfs = comp.keyframes.slice(0, onionSkin.frames + 1);
            return (
              <div className="absolute inset-0 flex items-center justify-center flex-wrap gap-4 p-8 pointer-events-none">
                {ghostKfs.map((kf, i) => {
                  const transform = keyframeTransform(kf);
                  const opacity = keyframeOpacity(kf) * onionSkin.opacity * (1 - i / (ghostKfs.length + 1));
                  const style: React.CSSProperties = { transform, opacity, ...comp.style };
                  const Tag = "div" as keyof JSX.IntrinsicElements;
                  return <Tag key={`ghost-${i}`} className="rounded-lg border border-edge" style={style}>{comp.name}</Tag>;
                })}
              </div>
            );
          })()}

          {/* Reserve the top edge for ruler labels when measurements are active. */}
          {selectedId && !showRulers && (
            <div className="absolute -top-5 right-0 text-[9px] text-accent font-mono bg-ink/80 px-1.5 py-0.5 rounded" style={{ pointerEvents: "none" }}>
              {selectedIds.size > 1 ? `${selectedIds.size} selected` : (components.find((c) => c.id === selectedId)?.name ?? "selected")}
            </div>
          )}

          {/* Quick action floating toolbar */}
          {selectedBox && selectedIds.size === 1 && <QuickActionBar key={selectedBox.id} box={selectedBox} showAgent={showAgent} />}
        </div>
        <CanvasMinimap area={canvasAreaRef} />
      </div>
    </div>
  );
}
