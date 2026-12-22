import { useT } from "../../i18n/locale.js";
import { useState, useEffect } from "react";
import {
  getProjectDocs,
  importMotionMarkdown,
  diffMotionSpec,
  type MotionDocResponse,
  type SpecDiffResponse,
} from "../../api/endpoints.js";

/**
 * Motion Spec Document panel — view, copy, and download a portable Markdown
 * spec of the current project, import a pasted spec to recreate its motion,
 * and diff the current project against a reference spec to see exactly which
 * components were added, removed, or modified. The Markdown embeds a lossless
 * component source block so the round-trip and the diff are both exact.
 */
export function SpecDocPanel({ projectId }: { projectId: string | null }) {
  const tr = useT();
  const [doc, setDoc] = useState<MotionDocResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [diffText, setDiffText] = useState("");
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffResult, setDiffResult] = useState<SpecDiffResponse | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);

  const load = async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getProjectDocs(projectId);
      setDoc(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed to load document");
    } finally {
      setLoading(false);
    }
  };

  // Auto-generate the document when the panel opens or the project changes.
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const copy = async () => {
    if (!doc) return;
    try {
      await navigator.clipboard.writeText(doc.content);
      setResult("copied to clipboard");
      setTimeout(() => setResult(null), 1500);
    } catch {
      setError("clipboard unavailable");
    }
  };

  const download = () => {
    if (!doc) return;
    const blob = new Blob([doc.content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(doc.projectName ?? "motion").replace(/[^a-z0-9-_]+/gi, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doImport = async () => {
    if (!projectId || !importText.trim()) return;
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const res = await importMotionMarkdown(projectId, importText);
      setResult(
        `imported ${res.imported} component(s)${res.warnings.length ? `, ${res.warnings.length} warning(s)` : ""}`,
      );
      setImportText("");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "import failed");
    } finally {
      setImporting(false);
    }
  };

  const runDiff = async () => {
    if (!projectId || !diffText.trim()) return;
    setDiffLoading(true);
    setDiffError(null);
    try {
      const res = await diffMotionSpec(projectId, { markdown: diffText });
      setDiffResult(res);
    } catch (e) {
      setDiffError(e instanceof Error ? e.message : "diff failed");
      setDiffResult(null);
    } finally {
      setDiffLoading(false);
    }
  };

  if (!projectId) {
    return (
      <div className="p-3 text-[10px] text-gray-600">
        Open a project to view and import its motion spec document.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 p-3 text-gray-200">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Motion Spec Document</h3>
        <div className="flex gap-1">
          <button
            onClick={load}
            disabled={loading}
            className="px-2 py-0.5 text-[10px] border border-edge rounded hover:bg-panel2 disabled:opacity-50"
          >
            {loading ? "..." : tr("Refresh")}
          </button>
          <button
            onClick={copy}
            disabled={!doc}
            className="px-2 py-0.5 text-[10px] border border-edge rounded hover:bg-panel2 disabled:opacity-50"
          >
            {tr("Copy")}
          </button>
          <button
            onClick={download}
            disabled={!doc}
            className="px-2 py-0.5 text-[10px] border border-edge rounded hover:bg-panel2 disabled:opacity-50"
          >
            {tr("Download")}
          </button>
        </div>
      </div>

      <p className="text-[10px] text-gray-500 leading-snug">
        Portable Markdown spec with a lossless component source block. Copy it to
        share, or paste a spec below to recreate the motion in this project.
      </p>

      {error && <p className="text-[10px] text-red-400">{error}</p>}
      {result && <p className="text-[10px] text-green-400">{result}</p>}

      {doc ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-gray-500">
            <span>
              {doc.projectName ?? "Untitled"} · {doc.contentLength} chars
            </span>
            <span className="font-mono">{doc.format}</span>
          </div>
          <pre className="max-h-64 overflow-auto text-[10px] leading-snug font-mono text-gray-300 bg-panel border border-edge rounded p-2 whitespace-pre-wrap break-all">
            {doc.content}
          </pre>
        </div>
      ) : (
        <p className="text-[10px] text-gray-600">Generating spec document…</p>
      )}

      <div className="mt-2 border-t border-edge pt-2">
        <label className="text-[10px] text-gray-400 block mb-1">
          Import spec (paste Markdown)
        </label>
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder={
            "# My Motion\n\n## Component Source (lossless)\n```json\n[ ... ]\n```"
          }
          className="w-full h-24 text-[10px] font-mono bg-panel border border-edge rounded p-1.5 text-gray-300 resize-none focus:outline-none"
        />
        <button
          onClick={doImport}
          disabled={importing || !importText.trim()}
          className="mt-1 px-2 py-0.5 text-[10px] border border-edge rounded hover:bg-panel2 disabled:opacity-50"
        >
          {importing ? "Importing..." : "Import into project"}
        </button>
      </div>

      <div className="mt-2 border-t border-edge pt-2">
        <label className="text-[10px] text-gray-400 block mb-1">
          Diff against reference (paste a Motion spec Markdown)
        </label>
        <textarea
          value={diffText}
          onChange={(e) => setDiffText(e.target.value)}
          placeholder={
            "Paste a spec doc (with '## Component Source (lossless)') to compare against the current project..."
          }
          className="w-full h-20 text-[10px] font-mono bg-panel border border-edge rounded p-1.5 text-gray-300 resize-none focus:outline-none"
        />
        <button
          onClick={runDiff}
          disabled={diffLoading || !diffText.trim()}
          className="mt-1 px-2 py-0.5 text-[10px] border border-edge rounded hover:bg-panel2 disabled:opacity-50"
        >
          {diffLoading ? "Diffing..." : "Run diff"}
        </button>
        {diffError && <p className="text-[10px] text-red-400 mt-1">{diffError}</p>}

        {diffResult && (
          <div className="mt-2 border border-edge rounded p-2 bg-panel2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] text-gray-300 font-medium">
                Diff result{diffResult.referenceProjectName ? ` · ${diffResult.referenceProjectName}` : ""}
              </span>
              <span className="text-[10px] text-gray-500 font-mono">
                {diffResult.diff.summary}
              </span>
            </div>
            {diffResult.warnings?.length ? (
              <div className="text-[9px] text-amber-400 mb-1">
                {diffResult.warnings.join("; ")}
              </div>
            ) : null}
            <div className="space-y-1 max-h-64 overflow-auto">
              {diffResult.diff.added.map((c) => (
                <div key={`a-${c.name}`} className="text-[10px]">
                  <span className="text-green-400">+ added</span>{" "}
                  <span className="text-gray-200">{c.name}</span>
                </div>
              ))}
              {diffResult.diff.removed.map((c) => (
                <div key={`r-${c.name}`} className="text-[10px]">
                  <span className="text-gray-500">− removed</span>{" "}
                  <span className="text-gray-400">{c.name}</span>
                </div>
              ))}
              {diffResult.diff.modified.map((c) => (
                <div key={`m-${c.name}`} className="text-[10px]">
                  <span className="text-amber-400">~ modified</span>{" "}
                  <span className="text-gray-200">{c.name}</span>
                  <div className="ml-3 mt-0.5 space-y-0.5">
                    {c.changes.map((ch) => (
                      <div key={ch.field} className="text-[9px] text-gray-400 font-mono">
                        {ch.field}:{" "}
                        <span className="text-gray-600">
                          {ch.from && typeof ch.from === "object"
                            ? JSON.stringify(ch.from)
                            : String(ch.from)}
                        </span>{" "}
                        →{" "}
                        <span className="text-gray-200">
                          {ch.to && typeof ch.to === "object"
                            ? JSON.stringify(ch.to)
                            : String(ch.to)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {diffResult.diff.added.length === 0 &&
                diffResult.diff.removed.length === 0 &&
                diffResult.diff.modified.length === 0 && (
                  <div className="text-[10px] text-gray-500">
                    No changes — specs are identical.
                  </div>
                )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
