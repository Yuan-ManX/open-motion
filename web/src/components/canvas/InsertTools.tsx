import { useEffect, useRef, useState } from "react";

const shapes = {
  rectangle: "M4 5H20V19H4Z",
  circle: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  triangle: "M12 3 22 20H2Z",
  star: "M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z",
  polygon: "M12 2 22 10 18 21H6L2 10Z",
  line: "M4 20 20 4",
  arrow: "M4 20 20 4M6 4H20V18",
  text: "M4 8V4H20V8M12 4V20M8 20H16",
};
export type Shape = keyof typeof shapes;

export function InsertTools({ insert }: { insert: (shape: Shape) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  async function add(shape: Shape) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await insert(shape);
      setOpen(false);
      trigger.current?.focus();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <div ref={root} className="insert-tools"
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => {
      if (e.key === "Escape" && open) {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} aria-label="Insert layer" aria-expanded={open} title="Insert layer"
      onClick={() => setOpen(!open)}>＋ <span>Insert</span> ▾</button>
    {open && <div role="group" aria-label="Shapes" aria-busy={busy}>
      {(Object.keys(shapes) as Shape[]).map(shape => {
        const name = shape === "polygon" ? "pentagon" : shape;
        return <button key={shape} aria-label={`Add ${name}`} aria-disabled={busy} onClick={() => void add(shape)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
            <path d={shapes[shape]} />
          </svg>
          {name}
        </button>;
      })}
      {error && <span role="alert">Could not insert layer.</span>}
    </div>}
  </div>;
}
