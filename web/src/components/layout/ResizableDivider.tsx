import { useRef, useState } from "react";
import { useT } from "../../i18n/locale.js";

interface ResizableDividerProps {
  size: number;
  onResize: (size?: number) => void;
  min: number;
  max: number;
  panel: "agent" | "inspector" | "timeline";
}

export function ResizableDivider({ size, onResize, min, max, panel }: ResizableDividerProps) {
  const tr = useT();
  const origin = useRef(0);
  const [dragging, setDragging] = useState(false);
  const row = panel === "timeline";
  const direction = panel === "agent" ? 1 : -1;
  const label = tr(row ? "Timeline height" : panel === "agent" ? "Agent width" : "Inspector width");
  const resize = (value: number) => onResize(Math.round(Math.max(min, Math.min(max, value))));
  return <div
    className="studio-divider" role="separator" tabIndex={0} data-panel={panel} data-dragging={dragging}
    aria-orientation={row ? "horizontal" : "vertical"} aria-label={label}
    title={label + " · " + tr("Drag to resize, double-click to reset")}
    aria-valuenow={size} aria-valuemin={min} aria-valuemax={max} aria-valuetext={size + " px"}
    onDoubleClick={() => onResize()}
    onPointerDown={e => {
      if (e.button !== 0 || !e.isPrimary) return;
      origin.current = size - direction * (row ? e.clientY : e.clientX);
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }}
    onLostPointerCapture={() => setDragging(false)}
    onPointerMove={e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(origin.current + direction * (row ? e.clientY : e.clientX));
    }}
    onKeyDown={e => {
      const keys = row ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
      if (![...keys, "Home", "End", "Enter"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Enter") onResize();
      else if (e.key === "Home") resize(min);
      else if (e.key === "End") resize(max);
      else resize(size + (e.key === keys[0] ? -1 : 1) * direction * (e.shiftKey ? 1 : 12));
    }}
  >{dragging && <span aria-hidden>{size} px</span>}</div>;
}
