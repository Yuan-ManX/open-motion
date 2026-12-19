import { useRef, type MouseEvent } from "react";
import { useUiStore } from "../../store/uiStore.js";

export function useLayerSelection() {
  const anchor = useRef<string | null>(null);
  return (event: MouseEvent, id: string, order: string[]) => {
    const ui = useUiStore.getState();
    const additive = event.metaKey || event.ctrlKey;
    const start = anchor.current && ui.selectedIds.has(anchor.current) ? anchor.current : ui.selectedComponentId;
    if (event.shiftKey && start && order.includes(start)) {
      anchor.current = start;
      const a = order.indexOf(start);
      const b = order.indexOf(id);
      const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
      if (a > b) range.reverse();
      const retained = additive ? [...ui.selectedIds].filter(key => !range.includes(key)) : [];
      ui.setSelectedIds([...retained, ...range]);
    } else {
      anchor.current = id;
      if (additive) ui.toggleSelection(id);
      else ui.selectComponent(id);
    }
  };
}

export function LayerIcon({ kind, active }: { kind: "lock" | "hide"; active: boolean }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {kind === "lock" ? (
        <>
          <rect x="4" y="8" width="12" height="10" rx="2" />
          <path d={active ? "M6 8V6a4 4 0 0 1 8 0v2" : "M6 8V6a4 4 0 0 1 8 0"} />
          {active && <path d="M10 12v2" />}
        </>
      ) : active ? (
        <path d="m2 2 16 16M6 5Q13 2 19 10l-3 3M3 7l-2 3q5 8 13 5" />
      ) : (
        <><path d="M1 10q9-13 18 0-9 13-18 0Z" /><circle cx="10" cy="10" r="2.6" /></>
      )}
    </svg>
  );
}
