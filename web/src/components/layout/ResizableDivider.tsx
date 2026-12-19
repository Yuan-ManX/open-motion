import { useRef } from "react";

interface ResizableDividerProps {
  size: number;
  onResize: (size: number) => void;
  min: number;
  max: number;
  orientation?: "horizontal" | "vertical";
  side?: "left" | "right";
}

export function ResizableDivider({ size, onResize, min, max, orientation = "horizontal", side = "left" }: ResizableDividerProps) {
  const origin = useRef(0);
  const row = orientation === "vertical";
  const direction = side === "left" ? 1 : -1;
  const resize = (value: number) => onResize(Math.round(Math.max(min, Math.min(max, value))));
  return <div
    className="studio-divider" role="separator" tabIndex={0}
    aria-orientation={row ? "horizontal" : "vertical"} aria-label={row ? "Timeline height" : "Agent width"}
    aria-valuenow={size} aria-valuemin={min} aria-valuemax={max}
    onDoubleClick={() => resize(row ? 204 : 328)}
    onPointerDown={e => {
      if (e.button !== 0) return;
      origin.current = size - direction * (row ? e.clientY : e.clientX);
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(origin.current + direction * (row ? e.clientY : e.clientX));
    }}
    onKeyDown={e => {
      const keys = row ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      resize(size + (e.key === keys[0] ? -1 : 1) * direction * 16);
    }}
  />;
}
