import { useT } from "../../i18n/locale.js";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  SHADER_PRESETS,
  SHADER_CATEGORIES,
  getShaderPreset,
} from "../../motion/shaderPresets.js";
import { createShaderRenderer, type ShaderRenderer } from "../../motion/webglRenderer.js";
import { useUiStore } from "../../store/uiStore.js";
import { useProjectStore } from "../../store/projectStore.js";
import { applyComponentShader } from "../../api/endpoints.js";

import { getShaderCss, getShaderEffect } from "../../../../open-motion/src/motion/shaders.js";

export function ShaderStudioPanel() {
  const targetId = useUiStore((s) => s.selectedComponentId);
  const style = useProjectStore((s) => s.components.find((c) => c.id === targetId)?.style);
  return <ShaderControls key={targetId} layerStyle={style} />;
}

function ShaderControls({ layerStyle }: { layerStyle?: Record<string, string | number> }) {
  const tr = useT();
  const savedId = String(layerStyle?._shaderId ?? "");
  const [selectedId, setSelectedId] = useState(getShaderPreset(savedId)?.id ?? SHADER_PRESETS[0].id);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [params, setParams] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyStatus, setApplyStatus] = useState("");
  const [showGL, setShowGL] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ShaderRenderer | null>(null);

  const selectedComponentId = useUiStore((s) => s.selectedComponentId);
  const projectId = useProjectStore((s) => s.projectId);

  const selected = useMemo(() => getShaderPreset(selectedId) ?? SHADER_PRESETS[0], [selectedId]);

  const filteredPresets = useMemo(() => {
    if (activeCategory === "all") return SHADER_PRESETS;
    return SHADER_PRESETS.filter((s) => s.category === activeCategory);
  }, [activeCategory]);

  const defaultParams = useMemo(() => {
    const dp: Record<string, number> = {};
    for (const [name, spec] of Object.entries(getShaderEffect(selected.id)!.parameters)) {
      const saved = Number(layerStyle?.[`_shaderParam_${name}`]);
      dp[name] = selected.id === savedId && saved >= spec.min && saved <= spec.max ? saved : spec.default;
    }
    return dp;
  }, [selected, savedId, layerStyle]);

  useEffect(() => {
    setParams(defaultParams);
  }, [defaultParams]);

  useEffect(() => {
    if (!canvasRef.current) return;
    setError(null);
    if (rendererRef.current) {
      rendererRef.current.destroy();
      rendererRef.current = null;
    }
    try {
      const canvas = canvasRef.current;
      const w = canvas.clientWidth * (window.devicePixelRatio || 1);
      const h = canvas.clientHeight * (window.devicePixelRatio || 1);
      canvas.width = Math.max(64, Math.floor(w));
      canvas.height = Math.max(64, Math.floor(h));
      rendererRef.current = createShaderRenderer(canvas, selected.glslSource, defaultParams);
    } catch (e) {
      setError(e instanceof Error ? e.message : "WebGL initialization failed");
    }
    return () => {
      if (rendererRef.current) {
        rendererRef.current.destroy();
        rendererRef.current = null;
      }
    };
  }, [selected, defaultParams, showGL]);

  useEffect(() => {
    if (!rendererRef.current) return;
    for (const [name, value] of Object.entries(params)) {
      rendererRef.current.setParameter(name, value);
    }
  }, [params, showGL]);

  const handleApply = async (remove = false) => {
    if (!projectId || !selectedComponentId || applying) return;
    setApplying(true);
    setApplyStatus("");
    try {
      const updated = await applyComponentShader(projectId, selectedComponentId, remove ? "none" : selected.id, remove ? {} : parameters);
      const store = useProjectStore.getState();
      if (store.projectId === projectId) store.patchComponentLocal(selectedComponentId, { style: updated.style });
      setApplyStatus(remove ? "Shader removed." : `${selected.name} applied as a CSS effect.`);
    } catch (error) {
      setApplyStatus(error instanceof Error ? error.message : "Could not apply this effect.");
    } finally {
      setApplying(false);
    }
  };

  const paramEntries = Object.entries(getShaderEffect(selected.id)!.parameters);

  const parameters = Object.fromEntries(paramEntries.map(([key, spec]) => [key, params[key] ?? defaultParams[key] ?? spec.default]));
  const outputStyle = getShaderCss(selected.id, parameters) ?? {};
  return (
    <div className="flex flex-col h-full">
      {/* Live WebGL preview */}
      <div className="relative border-b border-edge flex-shrink-0" style={{ height: 140 }}>
        {showGL ? <canvas ref={canvasRef} className="w-full h-full block" /> :
          <div className="grid h-full place-items-center overflow-hidden">
            <div aria-label={tr("Layer effect sample")} className="grid h-16 w-20 place-items-center rounded-md bg-indigo-600 text-2xl text-white" style={outputStyle}>M</div>
          </div>}
        <button className="absolute right-2 top-1 text-[10px] rounded bg-black/70 px-2 text-white" onClick={() => setShowGL(!showGL)}>
          {showGL ? tr("Show output") : tr("Explore GLSL")}
        </button>
        {showGL && error && (
          <div className="absolute inset-0 flex items-center justify-center bg-panel2/80">
            <div className="text-center px-3">
              <div className="text-[10px] text-red-400 mb-1">{tr("Shader Error")}</div>
              <div className="text-[9px] text-gray-500 font-mono break-all">{error}</div>
            </div>
          </div>
        )}
        <div className="absolute bottom-1 left-2 text-[9px] text-white/60 font-mono pointer-events-none">
          {selected.name}
        </div>
      </div>

      {/* Parameter sliders */}
      {paramEntries.length > 0 && (
        <div className="px-3 py-2 border-b border-edge flex-shrink-0 space-y-1.5">
          {paramEntries.map(([name, spec]) => (
            <div key={name} className="flex items-center gap-2">
              <label className="text-[10px] text-gray-500 w-16 flex-shrink-0 capitalize">{name}</label>
              <input
                type="range"
                aria-label={name}
                min={spec.min}
                max={spec.max}
                step={0.001}
                value={params[name] ?? defaultParams[name] ?? spec.default}
                onChange={(e) => setParams((p) => ({ ...p, [name]: Number(e.target.value) }))}
                className="flex-1 h-1 accent-white"
              />
              <span className="text-[9px] text-gray-600 font-mono w-8 text-right">
                {(params[name] ?? defaultParams[name] ?? spec.default).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Apply button */}
      <div className="px-3 py-2 border-b border-edge flex-shrink-0">
        <button
          onClick={() => handleApply()}
          disabled={!projectId || !selectedComponentId || applying}
          className="w-full text-[10px] py-1.5 rounded border border-edge bg-panel2 text-gray-300 hover:text-white hover:border-accent transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          title={!projectId ? tr("Open a project first") : !selectedComponentId ? tr("Select a component first") : `Apply ${selected.name} to selected component`}
        >
          {applying ? tr("Applying…") : selectedComponentId ? tr("Apply CSS Effect") : tr("Select a Component")}
        </button>
        {savedId && (
          <button className="w-full py-1 text-xs text-gray-300 hover:text-white" disabled={applying}
            onClick={() => handleApply(true)}>
            {tr("Remove")} {getShaderPreset(savedId)?.name ?? tr("shader")}
          </button>
        )}
        <p className="mt-1 text-[10px] text-gray-400">{showGL ? tr("GLSL study · Apply uses the layer output") : tr("Layer output · Canvas and HTML export")}</p>
        {applyStatus && <p role="status" className="mt-1 text-xs text-gray-300">{applyStatus}</p>}
      </div>

      {/* Category filter */}
      <div className="flex gap-1 px-2 py-1.5 border-b border-edge flex-shrink-0 overflow-x-auto">
        <button
          onClick={() => setActiveCategory("all")}
          className={`text-[9px] px-1.5 py-0.5 rounded-full border whitespace-nowrap transition-colors ${
            activeCategory === "all"
              ? "border-accent text-accent"
              : "border-edge text-gray-500 hover:text-gray-300"
          }`}
        >
          {tr("All (")}{SHADER_PRESETS.length})
        </button>
        {SHADER_CATEGORIES.map((cat) => {
          const count = SHADER_PRESETS.filter((s) => s.category === cat).length;
          return (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`text-[9px] px-1.5 py-0.5 rounded-full border whitespace-nowrap capitalize transition-colors ${
                activeCategory === cat
                  ? "border-accent text-accent"
                  : "border-edge text-gray-500 hover:text-gray-300"
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Shader gallery */}
      <div className="flex-1 min-h-0 overflow-auto p-2 space-y-1">
        {filteredPresets.map((shader) => (
          <button
            key={shader.id}
            onClick={() => { setParams({}); setApplyStatus(""); setSelectedId(shader.id); }}
            className={`w-full text-left rounded-lg border p-2 transition-colors ${
              selectedId === shader.id
                ? "border-accent bg-panel2"
                : "border-edge bg-panel2/50 hover:border-gray-600"
            }`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] font-medium text-gray-200">{shader.name}</span>
              <span className="text-[8px] text-gray-600 uppercase tracking-wider">{shader.category}</span>
            </div>
            <p className="text-[9px] text-gray-500 leading-tight">{shader.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
