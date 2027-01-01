import { useEffect, useState } from "react";

type Panel = "agent" | "inspector" | "timeline";
type Sizes = Partial<Record<Panel, number>>;
const key = "openmotion.panelSizes.v1";
const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

function readSizes(): Sizes {
  const sizes: Sizes = {};
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const name of ["agent", "inspector", "timeline"] as const) {
      const value = stored?.[name];
      if (Number.isSafeInteger(value) && value > 0) sizes[name] = value;
    }
  } catch { /* Storage is optional in private windows. */ }
  return sizes;
}

export function usePanelSizes() {
  const [preferred, setPreferred] = useState(readSizes);
  const [{ width, height }, setViewport] = useState(viewport);
  useEffect(() => {
    const update = () => setViewport(viewport());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  useEffect(() => {
    const save = () => {
      try { localStorage.setItem(key, JSON.stringify(preferred)); } catch { /* Use session state only. */ }
    };
    const timer = window.setTimeout(save, 180);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [preferred]);

  // Keep the user's desktop sizes intact when the viewport temporarily shrinks.
  const compact = width < 1024;
  function panel(name: Panel, min: number, limit: number, fallback: number) {
    const max = Math.max(min, Math.floor(limit));
    const size = Math.max(min, Math.min(max, Math.round((!compact && preferred[name]) || fallback)));
    return {
      size, min, max,
      onResize: (next?: number) => setPreferred(prev => ({ ...prev, [name]: next })),
    };
  }

  return {
    compact,
    agent: panel("agent", 288, compact ? 360 : Math.min(560, width * .34), compact ? 360 : Math.min(360, width * .25)),
    inspector: panel("inspector", 264, compact ? 360 : Math.min(480, width * .29), compact ? 340 : Math.min(304, width * .21)),
    timeline: panel("timeline", 112, Math.min(420, height * .4), Math.min(224, height * .26)),
  };
}
