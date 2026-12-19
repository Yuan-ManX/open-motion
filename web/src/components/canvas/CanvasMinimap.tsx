import { parsePx } from "../../motion/smartGuides.js";
import { useEffect, useState, type RefObject } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";


const MINIMAP_SIZE = 120;

/**
 * Canvas minimap — shows a scaled overview of all components and the current viewport.
 * Click to navigate. Renders in the bottom-right corner of the canvas area.
 */
export function CanvasMinimap({area}: {area: RefObject<HTMLDivElement | null>}) {
  const components = useProjectStore((s) => s.components);
  const projectId = useProjectStore((s) => s.projectId);
  const canvasSize = useUiStore((s) => s.canvasSize);
  const canvasZoom = useUiStore((s) => s.canvasZoom);
  const canvasPan = useUiStore((s) => s.canvasPan);
  const setCanvasPan = useUiStore((s) => s.setCanvasPan);
  const selectedId = useUiStore((s) => s.selectedComponentId);

  const [bounds, setBounds] = useState({width: 0, height: 0});
  useEffect(() => {
    if (!area.current) return;
    const observer = new ResizeObserver(([entry]) => setBounds(entry.contentRect));
    observer.observe(area.current);
    return () => observer.disconnect();
  }, [area]);

  const scale = MINIMAP_SIZE / Math.max(canvasSize.width, canvasSize.height);
  const viewportW = bounds.width / canvasZoom;
  const viewportH = bounds.height / canvasZoom;
  const viewportX = (canvasSize.width - viewportW) / 2 - canvasPan.x / canvasZoom;
  const viewportY = (canvasSize.height - viewportH) / 2 - canvasPan.y / canvasZoom;
  if (!projectId || !components.length || !bounds.width) return null;
  if (viewportX <= 0 && viewportY <= 0 &&
      viewportX + viewportW >= canvasSize.width && viewportY + viewportH >= canvasSize.height) return null;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    // Center the viewport on the clicked point
    setCanvasPan({
      x: -(x - canvasSize.width / 2) * canvasZoom,
      y: -(y - canvasSize.height / 2) * canvasZoom,
    });
  };

  return (
    <div
      className="absolute bottom-2 right-2 z-20 bg-panel/90 border border-edge rounded-md overflow-hidden pointer-events-auto"
      onMouseDown={e => e.stopPropagation()}
      style={{ width: canvasSize.width * scale + 2, height: canvasSize.height * scale + 2 }}
    >
      <div
        className="relative w-full h-full cursor-pointer"
        onClick={handleClick}
        title="Click to navigate"
      >
        {/* Components */}
        {components.map((c) => {
          const left = parsePx(c.style.left, 0, canvasSize.width);
          const top = parsePx(c.style.top, 0, canvasSize.height);
          const width = parsePx(c.style.width, 50, canvasSize.width);
          const height = parsePx(c.style.height, 50, canvasSize.height);
          const isSelected = c.id === selectedId;

          return (
            <div
              key={c.id}
              className={`absolute ${isSelected ? "border border-white" : "border border-gray-600"}`}
              style={{
                left: `${(left) * scale}px`,
                top: `${(top) * scale}px`,
                width: `${Math.max(2, width * scale)}px`,
                height: `${Math.max(2, height * scale)}px`,
                backgroundColor: isSelected ? "rgba(255,255,255,0.3)" : "rgba(128,128,128,0.2)",
              }}
            />
          );
        })}

        {/* Viewport rectangle */}
        <div
          className="absolute border border-white/60 pointer-events-none"
          style={{
            left: `${(viewportX) * scale}px`,
            top: `${(viewportY) * scale}px`,
            width: `${viewportW * scale}px`,
            height: `${viewportH * scale}px`,
          }}
        />
      </div>
    </div>
  );
}
