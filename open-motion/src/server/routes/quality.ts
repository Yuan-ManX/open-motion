import { Router } from "express";
import { getProjectSpec } from "../../db/repositories/projects.js";
import { runQualityPipeline } from "../../agent/qualityPipeline.js";
import { analyzePrinciples, PRINCIPLES } from "../../motion/principles.js";
import { analyzeRestraint } from "../../motion/restraint.js";

export const qualityRouter = Router();

// Shared dimension metadata — the static catalog of supported quality axes.
// Kept in one place so the dimensions endpoint and the live overview endpoint
// agree on names, descriptions, and pass thresholds.
const DIMENSION_META = [
  {
    key: "performance",
    name: "Performance",
    description: "Keyframe count, filter usage, infinite loop cost, GPU layer overhead",
    threshold: 70,
  },
  {
    key: "a11y",
    name: "Accessibility",
    description: "Seizure-risk flash detection, infinite-loop WCAG 2.2.2, baseline contrast risk",
    threshold: 75,
  },
  {
    key: "cross_browser",
    name: "Cross-browser",
    description: "Animating clipPath/blur on engines that may render or perform differently",
    threshold: 80,
  },
  {
    key: "rhythm",
    name: "Rhythm Coherence",
    description: "Alignment of durations to a shared rhythm grid and easing-energy variance",
    threshold: 80,
  },
  {
    key: "brand",
    name: "Brand Consistency",
    description: "Easing family consistency and brand palette coverage in components",
    threshold: 85,
  },
  {
    key: "physics",
    name: "Physics Stability",
    description: "Spring damping ratio (zeta) — avoid underdamped ringing and overdamped lag",
    threshold: 80,
  },
] as const;

// POST /api/projects/:id/quality — run the full quality pipeline on a project
// and return the aggregate grade, per-dimension findings, and autofix hints.
qualityRouter.post("/projects/:id/quality", (req, res) => {
  const projectId = req.params.id;
  const spec = getProjectSpec(projectId);
  if (!spec) {
    res.status(404).json({ error: "project not found" });
    return;
  }
  const report = runQualityPipeline(spec.components);
  const componentsOnly = Array.isArray(req.body?.components) ? req.body.components : undefined;
  const scoped = componentsOnly
    ? spec.components.filter((c) => componentsOnly.includes(c.id))
    : spec.components;
  const scopedReport = componentsOnly ? runQualityPipeline(scoped) : report;
  res.json({
    ok: true,
    projectId,
    scope: componentsOnly ? "component_subset" : "project",
    scopedComponentCount: scoped.length,
    report: scopedReport,
  });
});

// GET /api/projects/:id/quality/overview — a lightweight live health snapshot.
// Runs the quality pipeline plus principle and restraint analyzers against the
// current project spec and returns computed scores for every dimension. Designed
// for cheap polling from the dashboard so users see live numbers without a chat
// round-trip; the full findings stay available via POST /quality.
qualityRouter.get("/projects/:id/quality/overview", (req, res) => {
  const projectId = req.params.id;
  const spec = getProjectSpec(projectId);
  if (!spec) {
    res.status(404).json({ error: "project not found" });
    return;
  }
  const components = spec.components ?? [];
  const report = runQualityPipeline(components);

  // Aggregate the 12-principles analysis across components: average overall
  // score and count how many principle instances are present in total.
  const principleReports = components.map((c) => analyzePrinciples(c));
  const principlesScore =
    principleReports.length > 0
      ? Math.round(
          principleReports.reduce((s, r) => s + (r.overallScore ?? 0), 0) / principleReports.length,
        )
      : 0;
  const principlesPresent = principleReports.reduce((s, r) => s + (r.presentCount ?? 0), 0);

  // Restraint analysis needs the full spec (timing windows, overlap detection).
  const restraint = analyzeRestraint(spec);
  const restraintWarningCount = restraint.warnings.length;

  // Merge live scores into the shared dimension metadata so the response carries
  // name/description/threshold alongside the computed score and pass flag.
  const dimMap = new Map(report.dimensions.map((d) => [d.key, d]));
  const dimensions = DIMENSION_META.map((meta) => {
    const live = dimMap.get(meta.key);
    const findings = live?.findings ?? [];
    return {
      key: meta.key,
      name: meta.name,
      description: meta.description,
      threshold: meta.threshold,
      score: live?.score ?? 0,
      passed: live?.passed ?? true,
      findingCount: findings.length,
      warningCount: findings.filter((f) => f.severity === "warn").length,
      errorCount: findings.filter((f) => f.severity === "error").length,
    };
  });

  res.json({
    ok: true,
    projectId,
    componentCount: components.length,
    overall: report.overall,
    grade: report.grade,
    pass: report.pass,
    dimensions,
    principles: {
      score: principlesScore,
      presentCount: principlesPresent,
      total: PRINCIPLES.length,
    },
    restraint: {
      score: restraint.score,
      peakSimultaneous: restraint.peakSimultaneous,
      warningCount: restraintWarningCount,
    },
  });
});

// GET /api/projects/:id/quality/dimensions — describe supported quality dimensions
qualityRouter.get("/projects/:id/quality/dimensions", (_req, res) => {
  res.json({
    ok: true,
    dimensions: DIMENSION_META,
  });
});
