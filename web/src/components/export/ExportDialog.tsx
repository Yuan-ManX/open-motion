import { reviewId } from "./reviewNotes.js";
import { useT } from "../../i18n/locale.js";
import { RenderReview, type RenderSource } from "./RenderReview.js";
import { authHeaders, getApiKey } from "../../api/auth.js";
import { ExportVideoInputSchema, previewTiming, videoExportDefaults, videoDurationMs } from "@openmotion/shared";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import * as api from "../../api/endpoints.js";

type VideoStatus = "idle" | "pending" | "running" | "done" | "failed";
type Format = "mp4" | "gif" | "webm";
type CodeFormat = "css" | "json" | "react" | "framer";

export function ExportDialog() {
  const tr = useT();
  const dialog=useRef<HTMLDialogElement>(null);
  const open = useUiStore((s) => s.exportOpen);
  const setOpen = useUiStore((s) => s.setExportOpen);
  const health = useUiStore((s) => s.health);
  const projectId = useProjectStore((s) => s.projectId);
  const hasLayers = useProjectStore(s=>s.components.length>0);

  useEffect(() => {
    if (!open) return;
    const defaults=videoExportDefaults(useProjectStore.getState().project?.tokens);
    setWidth(defaults.width);
    setHeight(defaults.height);
    setFps(defaults.fps);
  },[open,projectId]);

  const [htmlResult, setHtmlResult] = useState<{ url: string; filename: string } | null>(null);
  const [htmlBusy, setHtmlBusy] = useState(false);
  const [htmlError, setHtmlError] = useState<string | null>(null);

  const [format, setFormat] = useState<Format>("mp4");
  const [fps, setFps] = useState(30);
  const [width, setWidth] = useState(640);
  const [height, setHeight] = useState(360);
  const [videoStatus, setVideoStatus] = useState<VideoStatus>("idle");

  const [videoError, setVideoError] = useState<string | null>(null);
  const [render, setRender] = useState<RenderSource | null>(null);
  const [review, setReview] = useState(false);
  const pollRef = useRef<ReturnType<typeof setTimeout>>();
  const request = useRef<AbortController>();

  const [codeFormat, setCodeFormat] = useState<CodeFormat>("css");
  const [codeResult, setCodeResult] = useState<api.CodeExport | null>(null);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [lottieFps, setLottieFps] = useState(60);
  const [lottieResult, setLottieResult] = useState<api.CodeExport | null>(null);
  const [lottieBusy, setLottieBusy] = useState(false);
  const [lottieError, setLottieError] = useState<string | null>(null);
  const [lottieCopied, setLottieCopied] = useState(false);

  const [skillName, setSkillName] = useState("");
  const [skillDesc, setSkillDesc] = useState("");
  const [skillTags, setSkillTags] = useState("");
  const [skillBusy, setSkillBusy] = useState(false);
  const [skillError, setSkillError] = useState<string | null>(null);
  const [skillResult, setSkillResult] = useState<{ id: string; name: string } | null>(null);

  const videoAvailable = !!(health?.puppeteer && health?.ffmpeg);

  const videoOptions = { format, fps, width, height };
  const validOptions = ExportVideoInputSchema.safeParse(videoOptions).success;
  const optionError = validOptions ? "" : format === "mp4" && (width % 2 || height % 2)
    ? "MP4 requires even dimensions." : "Use 1–60 fps and dimensions from 1 to 4096 px.";

  useEffect(() => {
    if (!open) {
      setHtmlResult(null);
      setHtmlError(null);
      setHtmlBusy(false);
      setCodeResult(null);
      setCodeError(null);
      setCodeBusy(false);
      setCopied(false);
      setLottieResult(null);
      setLottieError(null);
      setLottieBusy(false);
      setLottieCopied(false);
      setSkillName("");
      setSkillDesc("");
      setSkillTags("");
      setSkillBusy(false);
      setSkillError(null);
      setSkillResult(null);
    }
  }, [open]);

  useEffect(() => {
    setRender(null);
    setReview(false);
    setVideoStatus("idle");
    setVideoError(null);
    return () => {
      request.current?.abort();
      clearTimeout(pollRef.current);
    };
  }, [open, projectId]);

  useEffect(() => () => {
    if (render?.url.startsWith("blob:")) URL.revokeObjectURL(render.url);
  }, [render]);

  const exportHtml = async () => {
    if (!projectId) return;
    setHtmlBusy(true);
    setHtmlError(null);
    setHtmlResult(null);
    const popup = window.open("", "_blank");
    try {
      const result = await api.exportHtml(projectId);
      setHtmlResult({ url: result.url, filename: result.filename });
      if (popup) popup.location.href = result.url;
    } catch (e) {
      if (popup) popup.close();
      setHtmlError(e instanceof Error ? e.message : String(e));
    } finally {
      setHtmlBusy(false);
    }
  };

  const exportVideo = async () => {
    const { project, components } = useProjectStore.getState();
    if (!projectId || !project || !validOptions) return;
    const snapshot = {
      ...videoOptions, layers: components, size: useUiStore.getState().canvasSize,
      duration: videoDurationMs(components, project),
      background: String(project.tokens.artboardBackground || ""),
    };
    request.current?.abort();
    clearTimeout(pollRef.current);
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setVideoStatus("pending");
    setVideoError(null);
    setRender(null);
    setReview(false);

    const fail = (message: string) => {
      if (signal.aborted) return;
      setVideoStatus("failed");
      setVideoError(message);
    };
    try {
      const { jobId } = await api.exportVideo(projectId, videoOptions, signal);
      const poll = async () => {
        if (signal.aborted) return;
        try {
          const job = await api.getVideoJob(jobId, signal);
          if (signal.aborted) return;
          if (job.status === "failed") return fail(job.error ?? "export failed");
          if (job.status !== "done") {
            setVideoStatus("running");
            pollRef.current = setTimeout(poll, 1200);
            return;
          }
          if (!job.filePath) return fail("export failed");
          let url = "/api/exports/files/" + encodeURIComponent(job.filePath);
          // A video element cannot add authorization headers to range requests.
          if (getApiKey()) {
            const response = await fetch(url, { headers: authHeaders(), signal });
            if (!response.ok) return fail("export failed");
            const file = await response.blob();
            if (signal.aborted) return;
            url = URL.createObjectURL(file);
          }
          const id=await reviewId({projectId,...snapshot});
          if(signal.aborted) {
            if(url.startsWith("blob:"))URL.revokeObjectURL(url);
            return;
          }
          setRender({ ...snapshot, reviewId:id, url, filename: job.filePath });
          setVideoStatus("done");
        } catch {
          fail("Could not check video job. Check your connection.");
        }
      };
      if (!signal.aborted) pollRef.current = setTimeout(poll, 700);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  };

  const exportCode = async () => {
    if (!projectId) return;
    setCodeBusy(true);
    setCodeError(null);
    setCodeResult(null);
    setCopied(false);
    try {
      const result =
        codeFormat === "css"
          ? await api.exportCss(projectId)
          : codeFormat === "json"
            ? await api.exportJson(projectId)
            : codeFormat === "framer"
              ? await api.exportFramer(projectId)
              : await api.exportReact(projectId);
      setCodeResult(result);
    } catch (e) {
      setCodeError(e instanceof Error ? e.message : String(e));
    } finally {
      setCodeBusy(false);
    }
  };

  const copyCode = async () => {
    if (!codeResult) return;
    try {
      await navigator.clipboard.writeText(codeResult.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCodeError("clipboard unavailable");
    }
  };

  const downloadCode = () => {
    if (!codeResult) return;
    const blob = new Blob([codeResult.code], {
      type:
        codeResult.language === "json"
          ? "application/json"
          : codeResult.language === "css"
            ? "text/css"
            : "text/plain",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = codeResult.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportLottie = async () => {
    if (!projectId) return;
    setLottieBusy(true);
    setLottieError(null);
    setLottieResult(null);
    setLottieCopied(false);
    try {
      const result = await api.exportLottie(projectId, lottieFps);
      setLottieResult(result);
    } catch (e) {
      setLottieError(e instanceof Error ? e.message : String(e));
    } finally {
      setLottieBusy(false);
    }
  };

  const copyLottie = async () => {
    if (!lottieResult) return;
    try {
      await navigator.clipboard.writeText(lottieResult.code);
      setLottieCopied(true);
      setTimeout(() => setLottieCopied(false), 1800);
    } catch {
      setLottieError("clipboard unavailable");
    }
  };

  const downloadLottie = () => {
    if (!lottieResult) return;
    const blob = new Blob([lottieResult.code], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = lottieResult.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const packageSkill = async () => {
    if (!projectId) return;
    const name = skillName.trim();
    const description = skillDesc.trim();
    if (!name || !description) {
      setSkillError("name and description are required");
      return;
    }
    setSkillBusy(true);
    setSkillError(null);
    setSkillResult(null);
    try {
      const tags = skillTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const skill = await api.createSkill({ projectId, name, description, tags });
      setSkillResult({ id: skill.id, name: skill.name });
      setSkillName("");
      setSkillDesc("");
      setSkillTags("");
    } catch (e) {
      setSkillError(e instanceof Error ? e.message : String(e));
    } finally {
      setSkillBusy(false);
    }
  };

  useLayoutEffect(()=>{
    const el=dialog.current;
    if(!el || !open)return;
    el.showModal();
    return ()=>el.close();
  },[open]);
  if (!open) return null;

  const inputCls =
    "w-full bg-panel2 border border-edge rounded px-2 py-1 text-sm text-gray-100 focus:outline-none focus:border-accent";

  const tabCls = (active: boolean) =>
    `px-3 py-1 text-xs rounded transition-colors ${
      active
        ? "bg-accent text-black"
        : "bg-panel2 border border-edge text-gray-400 hover:text-gray-200"
    }`;

  return (
    <dialog ref={dialog} aria-label={tr("Export")}
      className="fixed inset-0 m-0 h-full w-full max-h-none max-w-none p-0 border-0 text-inherit flex items-center justify-center bg-black/60"
      onCancel={e=>{e.preventDefault();setOpen(false);}}
      onClick={() => setOpen(false)}
    >
      <div
        className="bg-panel border border-edge rounded-xl w-full max-w-lg mx-4 shadow-2xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-edge">
          <h2 className="text-sm font-semibold text-gray-200">{tr("Export")}</h2>
          <button
            onClick={() => setOpen(false)}
            className="text-gray-500 hover:text-gray-300 text-lg leading-none"
            aria-label={tr("Close export dialog")}
          >
            ×
          </button>
        </div>

        <div className="px-4 py-4 space-y-5 overflow-y-auto">
          {/* Video export */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs uppercase tracking-wide text-gray-500">{tr("Video")}</div>
              {!videoAvailable && (
                <span className="text-[10px] text-gray-500">{tr("requires puppeteer + ffmpeg")}</span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 mb-2">
              <div>
                <label className="text-[10px] text-gray-500">{tr("Format")}</label>
                <select
                  className={inputCls}
                  value={format}
                  onChange={(e) => setFormat(e.target.value as Format)}
                  disabled={!videoAvailable}
                >
                  <option value="mp4">mp4</option>
                  <option value="webm">webm</option>
                  <option value="gif">gif</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-gray-500">FPS</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  className={inputCls}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  disabled={!videoAvailable}
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-500">{tr("Width")}</label>
                <input
                  type="number"
                  min={format === "mp4" ? 2 : 1}
                  max={4096}
                  step={format === "mp4" ? 2 : 1}
                  className={inputCls}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  disabled={!videoAvailable}
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-500">{tr("Height")}</label>
                <input
                  type="number"
                  min={format === "mp4" ? 2 : 1}
                  max={4096}
                  step={format === "mp4" ? 2 : 1}
                  className={inputCls}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  disabled={!videoAvailable}
                />
              </div>
            </div>

            <button
              onClick={exportVideo}
              disabled={
                !projectId ||
                !videoAvailable || !validOptions ||
                videoStatus === "pending" ||
                videoStatus === "running"
              }
              className="w-full px-3 py-2 rounded-lg bg-panel2 border border-edge hover:border-accent disabled:opacity-40 text-gray-200 text-sm font-medium transition-colors"
            >
              {videoStatus === "pending" || videoStatus === "running"
                ? tr("Exporting…")
                : tr("Export Video")}
            </button>

            {(optionError || videoError) && <p role="alert" className="text-xs text-red-400 mt-2">
              {tr(optionError || videoError || "")}
            </p>}
            {videoStatus === "done" && render && (
              <div className="mt-2 text-xs text-gray-400">
                {tr("Ready:")}{" "}
                <a href={render.url} download={render.filename} className="text-accent2 underline">
                  {tr("download")}
                </a>
                {render.format !== "gif" && <button type="button" className="review-export"
                  onClick={() => setReview(true)}>{tr("Compare export")} ↗</button>}
                {review && <RenderReview source={render} close={() => setReview(false)} />}
              </div>
            )}
          </section>

          <div className="border-t border-edge" />

          {/* HTML export */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs uppercase tracking-wide text-gray-500">{tr("Standalone HTML")}</span>
              {hasLayers && <button className="text-xs text-accent hover:underline" onClick={()=>{
                const {project,components}=useProjectStore.getState();
                if (!project) return;
                setOpen(false);
                useUiStore.getState().setPreviewOpen(true,previewTiming(components,project).poster);
              }}>{tr("Compare reduced motion")} ↗</button>}
            </div>
            <button
              onClick={exportHtml}
              disabled={!projectId || htmlBusy}
              className="w-full px-3 py-2 rounded-lg bg-accent hover:bg-accent2 disabled:opacity-40 text-black text-sm font-medium transition-colors"
            >
              {htmlBusy ? tr("Exporting…") : tr("Export HTML")}
            </button>
            {htmlError && <p className="text-xs text-red-400 mt-2">{htmlError}</p>}
            {htmlResult && (
              <div className="mt-2 text-xs text-gray-400">
                {tr("Generated")}{" "}
                <a
                  href={htmlResult.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent2 underline"
                >
                  {htmlResult.filename}
                </a>
              </div>
            )}
          </section>

          <div className="border-t border-edge" />

          {/* Code export */}
          <section>
            <div className="text-xs uppercase tracking-wide text-gray-500 mb-2">{tr("Code")}</div>
            <div className="flex gap-1 mb-2">
              <button className={tabCls(codeFormat === "css")} onClick={() => setCodeFormat("css")}>
                CSS
              </button>
              <button className={tabCls(codeFormat === "json")} onClick={() => setCodeFormat("json")}>
                JSON
              </button>
              <button
                className={tabCls(codeFormat === "react")}
                onClick={() => setCodeFormat("react")}
              >
                React
              </button>
              <button
                className={tabCls(codeFormat === "framer")}
                onClick={() => setCodeFormat("framer")}
              >
                Framer
              </button>
            </div>
            <button
              onClick={exportCode}
              disabled={!projectId || codeBusy}
              className="w-full px-3 py-2 rounded-lg bg-panel2 border border-edge hover:border-accent disabled:opacity-40 text-gray-200 text-sm font-medium transition-colors"
            >
              {codeBusy ? tr("Generating…") : `Export ${codeFormat.toUpperCase()}`}
            </button>
            {codeError && <p className="text-xs text-red-400 mt-2">{codeError}</p>}
            {codeResult && (
              <div className="mt-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] text-gray-500 font-mono">{codeResult.filename}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={copyCode}
                      className="text-[10px] px-2 py-0.5 rounded bg-panel2 border border-edge text-gray-300 hover:border-accent"
                    >
                      {copied ? tr("Copied ✓") : tr("Copy")}
                    </button>
                    <button
                      onClick={downloadCode}
                      className="text-[10px] px-2 py-0.5 rounded bg-panel2 border border-edge text-gray-300 hover:border-accent"
                    >
                      {tr("Download")}
                    </button>
                  </div>
                </div>
                <pre className="bg-black/40 border border-edge rounded p-2 text-[10px] leading-relaxed text-gray-300 font-mono max-h-56 overflow-auto whitespace-pre">
                  {codeResult.code}
                </pre>
              </div>
            )}
          </section>

          <div className="border-t border-edge" />

          {/* Lottie export */}
          <section>
            <div className="text-xs uppercase tracking-wide text-gray-500 mb-2">Lottie JSON</div>
            <p className="text-[10px] text-gray-600 mb-2">
              {tr("Industry-standard animation format for web, mobile, and animation tools.")}
            </p>
            <div className="flex items-center gap-2 mb-2">
              <label className="text-[10px] text-gray-500">FPS</label>
              <input
                type="number"
                min={1}
                max={120}
                className="w-20 bg-panel2 border border-edge rounded px-2 py-1 text-sm text-gray-100 focus:outline-none focus:border-accent"
                value={lottieFps}
                onChange={(e) => setLottieFps(Number(e.target.value))}
                disabled={!projectId || lottieBusy}
              />
            </div>
            <button
              onClick={exportLottie}
              disabled={!projectId || lottieBusy}
              className="w-full px-3 py-2 rounded-lg bg-panel2 border border-edge hover:border-accent disabled:opacity-40 text-gray-200 text-sm font-medium transition-colors"
            >
              {lottieBusy ? tr("Generating…") : tr("Export Lottie")}
            </button>
            {lottieError && <p className="text-xs text-red-400 mt-2">{lottieError}</p>}
            {lottieResult && (
              <div className="mt-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] text-gray-500 font-mono">{lottieResult.filename}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={copyLottie}
                      className="text-[10px] px-2 py-0.5 rounded bg-panel2 border border-edge text-gray-300 hover:border-accent"
                    >
                      {lottieCopied ? tr("Copied ✓") : tr("Copy")}
                    </button>
                    <button
                      onClick={downloadLottie}
                      className="text-[10px] px-2 py-0.5 rounded bg-panel2 border border-edge text-gray-300 hover:border-accent"
                    >
                      {tr("Download")}
                    </button>
                  </div>
                </div>
                <pre className="bg-black/40 border border-edge rounded p-2 text-[10px] leading-relaxed text-gray-300 font-mono max-h-40 overflow-auto whitespace-pre">
                  {lottieResult.code.slice(0, 500)}{lottieResult.code.length > 500 ? "\n…" : ""}
                </pre>
              </div>
            )}
          </section>

          <div className="border-t border-edge" />

          {/* Skill packaging */}
          <section>
            <div className="text-xs uppercase tracking-wide text-gray-500 mb-2">{tr("Skill")}</div>
            <p className="text-[10px] text-gray-600 mb-2">
              {tr("Package the current project as a reusable Skill unit.")}
            </p>
            <div className="space-y-2">
              <input
                type="text"
                placeholder={tr("Skill name")}
                className={inputCls}
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                disabled={!projectId || skillBusy}
              />
              <textarea
                placeholder={tr("Description")}
                className={inputCls}
                rows={2}
                value={skillDesc}
                onChange={(e) => setSkillDesc(e.target.value)}
                disabled={!projectId || skillBusy}
              />
              <input
                type="text"
                placeholder={tr("tags (comma-separated)")}
                className={inputCls}
                value={skillTags}
                onChange={(e) => setSkillTags(e.target.value)}
                disabled={!projectId || skillBusy}
              />
            </div>
            <button
              onClick={packageSkill}
              disabled={!projectId || skillBusy}
              className="w-full mt-2 px-3 py-2 rounded-lg bg-panel2 border border-edge hover:border-accent disabled:opacity-40 text-gray-200 text-sm font-medium transition-colors"
            >
              {skillBusy ? tr("Packaging…") : tr("Package Skill")}
            </button>
            {skillError && <p className="text-xs text-red-400 mt-2">{skillError}</p>}
            {skillResult && (
              <div className="mt-2 text-xs text-gray-400">
                {tr("Packaged")}{" "}
                <span className="text-accent2 font-mono">{skillResult.name}</span> (id: {skillResult.id}{tr("). Find it in the Skills panel.")}
              </div>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}
