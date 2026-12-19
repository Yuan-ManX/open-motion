import { useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { useChatStore } from "../../store/chatStore.js";
import * as api from "../../api/endpoints.js";

interface QuickStart {
  prompt: string;
  label: string;
  icon: string;
  hint: string;
}

const QUICK_STARTS: QuickStart[] = [
  { prompt: "create a fade in animation", label: "Fade In", icon: "▾", hint: "Gentle opacity entrance" },
  { prompt: "create a bounce in animation", label: "Bounce In", icon: "◉", hint: "Elastic spring entrance" },
  { prompt: "create a slide up animation", label: "Slide Up", icon: "△", hint: "Vertical motion entrance" },
  { prompt: "create a spin entrance animation", label: "Spin In", icon: "↻", hint: "Rotating reveal" },
  { prompt: "create a scale up animation", label: "Scale Up", icon: "⤢", hint: "Growing entrance" },
  { prompt: "create a spring entrance animation", label: "Spring", icon: "〰", hint: "Physics-based motion" },
];

const EXAMPLE_PROMPTS: QuickStart[] = [
  { prompt: "create a bouncy fade in with 200ms delay, blue background", label: "Compound request", icon: "✦", hint: "Multiple properties in one sentence" },
  { prompt: "apply a cinematic style", label: "Style preset", icon: "◐", hint: "Coordinated aesthetic across project" },
  { prompt: "stagger all components by 150ms", label: "Choreography", icon: "≡", hint: "Sequential cascade entrance" },
  { prompt: "add a glitch shader effect", label: "Shader effect", icon: "▓", hint: "WebGL visual effect" },
  { prompt: "create a hero title, animate it in, apply a bounce easing and set the duration to 700ms", label: "Hero scene plan", icon: "✦", hint: "Multi-step plan: create, animate, tune" },
  { prompt: "first add a title layer, then add a subtitle layer, then apply a wave cascade across them", label: "Layer cascade plan", icon: "≡", hint: "Multi-step plan: two layers, choreograph" },
];

export function CanvasEmptyState() {
  const projectId = useProjectStore((s) => s.projectId);
  const loadProject = useProjectStore((s) => s.loadProject);
  const send = useChatStore((s) => s.send);
  const [busy, setBusy] = useState(false);

  const [examples, setExamples] = useState(false);
  const [error, setError] = useState(false);
  const streaming = useChatStore(s => s.isStreaming);
  const handleQuickStart = async (prompt: string) => {
    if (busy || streaming) return;
    setBusy(true);
    setError(false);
    try {
      const id = projectId ?? (await api.createProject({ name: "Untitled motion" })).id;
      if (!projectId) await loadProject(id);
      await send(id, prompt);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return <div data-empty-state className="motion-start" onMouseDown={e => e.stopPropagation()} onWheel={e => e.stopPropagation()}>
    <section>
      <svg viewBox="-160 -64 320 128" aria-hidden="true" className="orbit-mark">
        <defs><linearGradient id="orbit-spectrum" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ff795b"/><stop offset=".48" stopColor="#ffdfa9"/><stop offset="1" stopColor="#ff573a"/>
        </linearGradient></defs>
        {Array.from({length:56}, (_, i) => <ellipse key={i} style={{animationDelay: `-${i * .065}s`}} rx="38" ry="17" stroke="url(#orbit-spectrum)" fill="none"
          transform={`translate(${(i-27.5)*4} ${Math.sin(i/8.75)*20}) rotate(${i*4-20})`}/>)}
      </svg>
      <h2>Start creating motion</h2>
      <div className="motion-presets">
        {(examples ? EXAMPLE_PROMPTS : QUICK_STARTS).map((item,i) =>
          <button key={item.label} title={item.hint} disabled={busy || streaming} onClick={() => handleQuickStart(item.prompt)}>
            <span aria-hidden="true" className={examples ? "" : "sample-"+i}>{item.icon}</span>
            {item.label}
          </button>)}
      </div>
      {error && <p role="alert">Could not start. Try again.</p>}
      <button className="starter-toggle" aria-pressed={examples} onClick={() => setExamples(!examples)}>
        {examples ? "← Quick starts" : "More examples →"}
      </button>
    </section>
  </div>;
}
