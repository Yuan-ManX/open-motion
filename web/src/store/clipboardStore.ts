import { apiPost } from "../api/client.js";
import { useProjectStore } from "./projectStore.js";
import { useUiStore } from "./uiStore.js";
import { create } from "zustand";
import type { MotionComponent } from "@openmotion/shared";

interface ClipboardEntry {
  name: string;
  easing: MotionComponent["easing"];
  durationMs: number;
  delayMs: number;
  iterationCount: number | "infinite";
  direction: MotionComponent["direction"];
  fillMode: MotionComponent["fillMode"];
  playState: MotionComponent["playState"];
  keyframes: MotionComponent["keyframes"];
  style: Record<string, string | number>;
  trigger: MotionComponent["trigger"];
}

interface ClipboardState {
  entries: ClipboardEntry[];
  copy: (components: MotionComponent[]) => void;
  hasContent: () => boolean;
}

export const useClipboardStore = create<ClipboardState>((set, get) => ({
  entries: [],
  copy: (components) => {
    set({
      entries: components.map((c) => ({
        name: c.name,
        easing: c.easing,
        durationMs: c.durationMs,
        delayMs: c.delayMs,
        iterationCount: c.iterationCount,
        direction: c.direction,
        fillMode: c.fillMode,
        playState: c.playState,
        keyframes: c.keyframes,
        style: { ...(c.style as Record<string, string | number>) },
        trigger: c.trigger,
      })),
    });
  },
  hasContent: () => get().entries.length > 0,
}));

function offset(value: string | number | undefined, amount: number) {
  if (typeof value === "string" && /%$/.test(value)) return `calc(${value} + ${amount}px)`;
  return (parseFloat(String(value)) || 0) + amount;
}

export async function pasteLayers(projectId: string, dx = 20, dy = 20) {
  const entries = useClipboardStore.getState().entries;
  if (!entries.length || useProjectStore.getState().projectId !== projectId) return;
  const layers = entries.map(entry => ({
    ...entry,
    name: `${entry.name} (paste)`,
    style: {
      ...entry.style,
      left: offset(entry.style.left, dx),
      top: offset(entry.style.top, dy),
    },
  }));
  try {
    const created = await apiPost<MotionComponent[]>(`/projects/${projectId}/components/paste`, { layers });
    const store = useProjectStore.getState();
    if (store.projectId !== projectId) return;
    store.applySpecUpdate([...store.components, ...created]);
    useUiStore.getState().selectComponent(created[created.length - 1].id);
  } catch (error) {
    if (useProjectStore.getState().projectId === projectId) {
      useProjectStore.setState({ historyError: error instanceof Error ? error.message : "Paste failed" });
    }
  }
}
