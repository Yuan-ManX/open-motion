import { spatialHash } from "../motion/generator/spatial.js";
import express, { type Express } from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { corsMiddleware } from "./middleware/cors.js";
import { errorMiddleware, notFound } from "./middleware/error.js";
import { authMiddleware } from "./middleware/auth.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { requestLog } from "./middleware/requestLog.js";
import { config } from "../config.js";
import { healthRouter } from "./routes/health.js";
import { templatesRouter } from "./routes/templates.js";
import { projectsRouter } from "./routes/projects.js";
import { componentsRouter } from "./routes/components.js";
import { chatRouter } from "./routes/chat.js";
import { skillsRouter } from "./routes/skills.js";
import { previewRouter } from "./routes/preview.js";
import { exportRouter } from "./routes/export.js";
import { agentRouter } from "./routes/agent.js";
import { versionsRouter } from "./routes/versions.js";
import { tokensRouter } from "./routes/tokens.js";
import { pipelinesRouter } from "./routes/pipelines.js";
import { insightsRouter } from "./routes/insights.js";
import { catalogRouter } from "./routes/catalog.js";
import { motionRouter } from "./routes/motion.js";
import { providersRouter } from "./routes/providers.js";
import batchRouter from "./routes/batch.js";
import { plannerRouter } from "./routes/planner.js";
import { qualityRouter } from "./routes/quality.js";
import { analyticsRouter } from "./routes/analytics.js";
import { mountMcpHttp } from "../mcp/transport-http.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDistPath = path.resolve(__dirname,
  path.basename(path.resolve(__dirname, "../..")) === "dist" ? "../../../../web/dist" : "../../../web/dist",
);
const hosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
if (config.PUBLIC_BASE_URL) hosts.add(new URL(config.PUBLIC_BASE_URL).hostname);

/**
 * Assemble the Express application. Kept in one place so the HTTP server and the
 * MCP streamable-http transport can share the same route surface.
 */
export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
    if (!hosts.has(req.hostname)) {
      res.sendStatus(403);
      return;
    }
    if (/^\/api\/(projects\/[^/]+\/preview\/?$|exports\/)/i.test(req.path)) {
      const script=/\/preview\/?$|\.html$/i.test(req.path) ? ` allow-scripts; script-src 'sha256-${spatialHash}'` : "";
      res.setHeader("Content-Security-Policy", `sandbox${script}; default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; media-src https: data:; base-uri 'none'; form-action 'none'`);
    }
    next();
  });
  app.use(corsMiddleware);
  app.use(requestLog);
  app.use(express.json({ limit: "4mb" }));
  app.use(authMiddleware);

  const globalRateLimit = createRateLimiter(config.RATE_LIMIT_MAX, config.RATE_LIMIT_WINDOW_MS);
  app.use(globalRateLimit);

  app.use("/api", healthRouter);
  app.use("/api", templatesRouter);
  app.use("/api", projectsRouter);
  app.use("/api/projects/:id/components", componentsRouter);
  app.use("/api", chatRouter);
  app.use("/api", skillsRouter);
  app.use("/api", previewRouter);
  app.use("/api", exportRouter);
  app.use("/api", agentRouter);
  app.use("/api", versionsRouter);
  app.use("/api", tokensRouter);
  app.use("/api", pipelinesRouter);
  app.use("/api", insightsRouter);
  app.use("/api", catalogRouter);
  app.use("/api", motionRouter);
  app.use("/api", providersRouter);
  app.use("/api/projects/:id/batch", batchRouter);
  app.use("/api", plannerRouter);
  app.use("/api", qualityRouter);
  app.use("/api", analyticsRouter);

  mountMcpHttp(app);

  if (fs.existsSync(webDistPath)) {
    app.use(express.static(webDistPath));
    app.get(/^(?!\/api|\/mcp).*/, (_req, res) => {
      res.sendFile(path.join(webDistPath, "index.html"));
    });
  }

  app.use(notFound());
  app.use(errorMiddleware);
  return app;
}
