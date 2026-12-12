#!/usr/bin/env node
import { ensureDirs } from "../src/db/index.js";
import { migrate } from "../src/db/migrate.js";
import { createMcpServer } from "../src/mcp/server.js";
import { startStdio } from "../src/mcp/transport-stdio.js";
import { logger } from "../src/utils/logger.js";

async function main(): Promise<void> {
  ensureDirs();
  migrate();

  const server = createMcpServer();
  await startStdio(server);
  logger.info("openmotion-mcp ready on stdio");
}

main().catch((err) => {
  logger.error("fatal mcp-stdio startup error", { stack: err?.stack ?? String(err) });
  process.exit(1);
});
