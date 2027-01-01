import { linkedPose } from "../motion/pose.js";
import { create } from "zustand";
import type { MotionComponent, MotionProject, MotionSpec, VideoScript } from "@openmotion/shared";
import { apiPost } from "../api/client.js";
import * as api from "../api/endpoints.js";
import { useUiStore } from "./uiStore.js";

let loadRequestId = 0;

const HISTORY_LIMIT = 50;

interface Snapshot {
  selection?: string[];
  components: MotionComponent[];
  project: MotionProject | null;
}

interface ProjectState {
  // Remount the composer on an explicit switch, never during the first edit.
  session: number;
  projectId: string | null;
  project: MotionProject | null;
  components: MotionComponent[];
  loading: boolean;
  historyBusy: boolean;
  historyError: string;
  past: Snapshot[];
  future: Snapshot[];

  loadProject: (id: string) => Promise<void>;
  setArtboard: (size: { width: number; height: number }, background?: string) => Promise<void>;
  applySpecUpdate: (components: MotionComponent[], project?: MotionProject) => void;
  addComponentLocal: (component: MotionComponent) => void;
  patchComponentLocal: (componentId: string, patch: Partial<MotionComponent>) => void;
  updateComponentLive: (componentId: string, stylePatch: Record<string, string | number>) => void;
  removeComponentLocal: (componentId: string) => void;
  reorderComponentsLocal: (orderedIds: string[]) => void;
  groupComponentsLocal: (componentIds: string[], groupId: string) => void;
  ungroupComponentsLocal: (groupId: string) => void;
  ungroupComponentLocal: (componentId: string) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
}

function snapshot(state: ProjectState): Snapshot {
  return { components: state.components, project: state.project, selection: [...useUiStore.getState().selectedIds] };
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  session: 0,
  projectId: null,
  project: null,
  components: [],
  loading: false,
  historyBusy: false,
  historyError: "",
  past: [],
  future: [],

  loadProject: async (id) => {
    const myRequestId = ++loadRequestId;
    set({ loading: true, historyBusy: false, historyError: "" });
    try {
      const resp = await api.getProject(id);
      if (myRequestId !== loadRequestId) return;
      const spec = resp.spec as MotionSpec;
      const project = spec.project ?? (resp as unknown as MotionProject);
      const tokens = project.tokens ?? {};
      const w = Number(tokens.artboardWidth) || 640;
      const h = Number(tokens.artboardHeight) || 360;
      useUiStore.getState().setCanvasSize({ width: w, height: h });
      set({
        session: get().session + Number(id !== get().projectId),
        projectId: id,
        project,
        components: spec.components ?? [],
        loading: false,
        past: [],
        future: [],
      });
    } catch {
      if (myRequestId !== loadRequestId) return;
      set({ loading: false });
    }
  },

  setArtboard: async (size, background) => {
    const state = get();
    if (!state.projectId || !state.project) return;
    const tokens = { ...state.project.tokens };
    tokens.artboardWidth = size.width;
    tokens.artboardHeight = size.height;
    if (background) tokens.artboardBackground = background;
    useUiStore.getState().setCanvasSize(size);
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    set({ project: { ...state.project, tokens }, past, future: [] });
    await api.updateProject(state.projectId, { tokens });
  },

  applySpecUpdate: (components, project) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    set(project ? { components, project, past, future: [] } : { components, past, future: [] });
  },

  addComponentLocal: (component) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    set({ components: [...state.components, component], past, future: [] });
  },

  patchComponentLocal: (componentId, patch) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    const components = state.components.map((c) =>
      c.id === componentId ? { ...c, ...patch } : c,
    );
    set({ components, past, future: [] });
  },

  updateComponentLive: (componentId, stylePatch) => {
    const state = get();
    const components = state.components.map(c => {
      if (c.id !== componentId) return c;
      const style = { ...c.style, ...stylePatch };
      if (("left" in stylePatch || "top" in stylePatch) && (!style.position || style.position === "static")) {
        style.position = "absolute";
      }
      return { ...c, style };
    });
    set({ components });
  },

  removeComponentLocal: (componentId) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    set({ components: state.components.filter((c) => c.id !== componentId), past, future: [] });
  },

  reorderComponentsLocal: (orderedIds) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    const idToIndex = new Map(orderedIds.map((id, i) => [id, i]));
    const reordered = [...state.components]
      .map((c) => ({ ...c, orderIndex: idToIndex.get(c.id) ?? c.orderIndex }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
    set({ components: reordered, past, future: [] });
  },

  groupComponentsLocal: (componentIds, groupId) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    const idSet = new Set(componentIds);
    const components = state.components.map((c) =>
      idSet.has(c.id) ? { ...c, parentId: groupId } : c,
    );
    set({ components, past, future: [] });
  },

  ungroupComponentsLocal: (groupId) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    const components = state.components.map((c) =>
      c.parentId === groupId ? { ...c, parentId: null } : c,
    );
    set({ components, past, future: [] });
  },

  ungroupComponentLocal: (componentId) => {
    const state = get();
    const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
    const components = state.components.map((c) =>
      c.id === componentId ? { ...c, parentId: null } : c,
    );
    set({ components, past, future: [] });
  },

  undo: () => void moveHistory("undo"),
  redo: () => void moveHistory("redo"),

  reset: () => {
    ++loadRequestId;
    set({
      session: get().session + 1,
      projectId: null,
      project: null,
      components: [],
      loading: false,
      historyBusy: false,
      historyError: "",
      past: [],
      future: [],
    });
  },
}));

// The first edit and the first Agent turn can arrive in the same frame.
// Share their project, and never replace a project opened while awaiting the API.
let creating: { request: number; promise: Promise<string> } | undefined;

export function ensureCanvasProject(sample?: VideoScript): Promise<string> {
  const state = useProjectStore.getState();
  if (state.projectId && !sample) return Promise.resolve(state.projectId);
  if (creating?.request === loadRequestId && !sample) return creating.promise;
  if (state.loading || state.projectId) return Promise.reject(new Error("Project changed."));

  const request = ++loadRequestId;
  const artboard = useUiStore.getState().canvasSize;
  useProjectStore.setState({ loading: true, historyError: "" });
  const promise = (async () => {
    try {
      const spec = sample
        ? await apiPost<MotionSpec>("/chat/video/create", sample)
        : (await api.createProject({ name: "Untitled motion", artboard })).spec as MotionSpec;
      if (request !== loadRequestId || useProjectStore.getState().projectId) {
        throw new Error("Project changed.");
      }
      const { project, components } = spec;
      const ui = useUiStore.getState();
      useProjectStore.setState({ projectId: project.id, project, components, past: [], future: [] });
      if (sample) {
        ui.setCanvasSize({
          width: Number(project.tokens.artboardWidth),
          height: Number(project.tokens.artboardHeight),
        });
        useUiStore.setState({ rightPanelTab: "layers", rightPanelCategory: "design" });
        ui.triggerFitToScreen();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
          ui.setPlayheadMs(Math.round(Number(project.globalTiming.totalDurationMs) * .65));
        } else ui.triggerReplay();
      }
      return project.id;
    } finally {
      if (request === loadRequestId) useProjectStore.setState({ loading: false });
      if (creating?.request === request) creating = undefined;
    }
  })();
  creating = { request, promise };
  return promise;
}

// Keep the active target valid across project loads, undo and Agent deletions.
useProjectStore.subscribe((current, previous) => {
  const ui = useUiStore.getState();
  if (current.projectId !== previous.projectId) {
    ui.clearSelection();
    ui.setSoloedId(null);
    useUiStore.setState({
      studyPreview:null, trackTimingPrompt:undefined, previewOpen:false, previewPosterMs:undefined, playheadMs:0, timelineActive:!!current.project?.tokens.videoSource,
      loopPlayback:false, isPlaying:false, playbackRange:null, playbackSpeed:1,
    });
    return;
  }
  if (current.components === previous.components) return;
  if (!ui.selectedIds.size && !ui.soloedId) return;
  const existing = new Set(current.components.map(layer => layer.id));
  if (ui.soloedId && !existing.has(ui.soloedId)) ui.setSoloedId(null);
  const retained = [...ui.selectedIds].filter(id => existing.has(id));
  if (retained.length !== ui.selectedIds.size) ui.setSelectedIds(retained);
});

async function moveHistory(direction: "undo" | "redo") {
  const state = useProjectStore.getState();
  const { projectId, project, components, past, future } = state;
  const undo = direction === "undo";
  const target = undo ? past.at(-1) : future[0];
  if (!projectId || !project || !target?.project || state.loading || state.historyBusy) return;
  const request = loadRequestId;
  useProjectStore.setState({ historyBusy: true, historyError: "" });
  try {
    const restored = await api.restoreHistory(projectId, { project, components }, {
      project: target.project, components: target.components,
    });
    const latest = useProjectStore.getState();
    if (request !== loadRequestId || latest.projectId !== projectId) return;
    if (latest.components !== components || latest.project !== project) {
      await latest.loadProject(projectId);
      return;
    }
    useProjectStore.setState({
      ...restored,
      past: undo ? past.slice(0, -1) : [...past, snapshot(state)],
      future: undo ? [snapshot(state), ...future] : future.slice(1),
    });
    if (target.selection) {
      const ids = new Set(restored.components.map(layer => layer.id));
      useUiStore.getState().setSelectedIds(target.selection.filter(id => ids.has(id)));
    }
    const tokens = restored.project.tokens;
    useUiStore.getState().setCanvasSize({
      width: Number(tokens.artboardWidth) || 640,
      height: Number(tokens.artboardHeight) || 360,
    });
  } catch (error) {
    if (request === loadRequestId && useProjectStore.getState().projectId === projectId) {
      useProjectStore.setState({ historyError: error instanceof Error ? error.message : "History update failed" });
    }
  } finally {
    if (request === loadRequestId) useProjectStore.setState({ historyBusy: false });
  }
}

// A gesture can produce hundreds of preview frames but only one history entry.
export async function commitCanvasEdit(before: MotionComponent[], ids: string[]) {
  const state = useProjectStore.getState();
  if (!state.projectId || state.historyBusy) return;
  const selected = new Set(ids);
  const originals = new Map(before.map(layer => [layer.id, layer]));
  const updates = state.components.flatMap(layer => {
    const original = originals.get(layer.id);
    if (!selected.has(layer.id) || !original || JSON.stringify(original.style) === JSON.stringify(layer.style)) return [];
    return [{ componentId: layer.id, expectedStyle: original.style, patch: { style: layer.style } }];
  });
  if (!updates.length) return;
  const request = loadRequestId;
  const previous = state.components.map(layer => selected.has(layer.id) ? originals.get(layer.id) ?? layer : layer);
  useProjectStore.setState({ historyBusy: true, historyError: "" });
  try {
    const saved = await api.batchUpdateComponents(state.projectId, updates);
    if (request !== loadRequestId) return;
    const latest = useProjectStore.getState();
    if (latest.components !== state.components) {
      await latest.loadProject(state.projectId);
      return;
    }
    const byId = new Map(saved.map(layer => [layer.id, layer]));
    useProjectStore.setState({
      components: state.components.map(layer => byId.get(layer.id) ?? layer),
      past: [...state.past, { ...snapshot(state), components: previous }].slice(-HISTORY_LIMIT),
      future: [],
    });
  } catch (error) {
    if (request !== loadRequestId) return;
    useProjectStore.setState(latest => ({
      components: latest.components === state.components ? previous : latest.components,
      historyError: error instanceof Error ? error.message : "Could not save canvas changes",
    }));
  } finally {
    if (request === loadRequestId) useProjectStore.setState({ historyBusy: false });
  }
}

// One drag or timing pass is one compare-and-swap operation and one undo step.
export async function commitTrackTiming(before: MotionComponent[], next: MotionComponent[]) {
  const state = useProjectStore.getState();
  const { projectId, project } = state;
  if (!projectId || !project || state.components !== before || state.loading || state.historyBusy) return;
  if (!next.some((c,i) => c.delayMs !== before[i].delayMs || c.durationMs !== before[i].durationMs)) return;
  return commitTimelineSnapshot({project,components:before},{project,components:next});
}

export function saveProjectPoster(project: MotionProject, components: MotionComponent[], ms?: number) {
  const tokens = {...project.tokens};
  if (ms === undefined) delete tokens.reducedMotionPosterMs;
  else tokens.reducedMotionPosterMs = ms;
  return commitTimelineSnapshot({project,components},{project:{...project,tokens},components});
}

async function commitTimelineSnapshot(expected: MotionSpec, target: MotionSpec) {
  const {project,components:before}=expected;
  const state=useProjectStore.getState();
  const projectId=project.id;
  if (state.project !== project || state.components !== before || state.loading || state.historyBusy) return false;
  const request = loadRequestId;
  useProjectStore.setState({historyBusy:true,historyError:""});
  try {
    const saved = await api.restoreHistory(projectId, expected, target);
    if (request !== loadRequestId) return;
    const current = useProjectStore.getState();
    if (current.components !== before || current.project !== project) {
      await current.loadProject(projectId);
      return;
    }
    current.applySpecUpdate(saved.components, saved.project);
    return true;
  } catch (error) {
    if (request === loadRequestId) useProjectStore.setState({
      historyError: error instanceof Error ? error.message : "Timing edit failed",
    });
  } finally {
    if (request === loadRequestId) useProjectStore.setState({historyBusy:false});
  }
}

// Save the entire pose atomically, including sibling transform channels.
export function saveLayerKeys(layer:MotionComponent, keyframes:MotionComponent["keyframes"]) {
  const {project,components}=useProjectStore.getState();
  if (!project || !components.includes(layer) || useUiStore.getState().lockedIds.has(layer.id)) return;
  const before={project,components};
  const target=linkedPose(before,layer,keyframes) ?? {
    project,components:components.map(c=>c===layer?{...layer,keyframes}:c),
  };
  return commitTimelineSnapshot(before,target);
}

type FrameCue = {layer:MotionComponent; proposal:MotionComponent; time:number};
export const useFrameCue = create<{cue:FrameCue|null}>(()=>({cue:null}));

// A preview is ephemeral and never enters undo history, export or autosave.
useUiStore.subscribe(ui=>{
  const {cue}=useFrameCue.getState();
  if(cue && (ui.selectedComponentId!==cue.layer.id || ui.selectedIds.size!==1 || ui.lockedIds.has(cue.layer.id) ||
    ui.playheadMs!==cue.time || ui.isPlaying || ui.exportOpen)) useFrameCue.setState({cue:null});
});
useProjectStore.subscribe(state=>{
  const {cue}=useFrameCue.getState();
  if(cue && (!state.components.includes(cue.layer) || state.loading))useFrameCue.setState({cue:null});
});
