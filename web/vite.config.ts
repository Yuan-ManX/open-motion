import { connect, createServer } from "node:net";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Browsers block HTTP on the X11 port. Forward HTTP and HMR on loopback only.
function browserEntry(): Plugin {
  return {
    name: "editor-browser-entry",
    apply: "serve",
    configureServer(server) {
      if (!server.httpServer || server.config.server.port !== 6000) return;
      const entry = createServer(client => {
        const upstream = connect(6000, "127.0.0.1");
        const close = () => { client.destroy(); upstream.destroy(); };
        for (const stream of [client, upstream]) {
          stream.on("error", close);
          stream.on("close", close);
        }
        client.pipe(upstream).pipe(client);
      });
      entry.on("error", () => server.config.logger.error("Cannot open the browser entry on port 6001."));
      server.httpServer.once("listening", () => {
        entry.listen(6001, "127.0.0.1", () => server.config.logger.info("Editor → http://localhost:6001/"));
      });
      server.httpServer.once("close", () => entry.close());
    },
  };
}

export default defineConfig({
  plugins: [react(), browserEntry()],
  optimizeDeps: {
    exclude: ["@openmotion/shared"],
  },
  server: {
    host: "127.0.0.1",
    fs: {
      strict: true,
      deny: ["**/.env*", "**/.git/**", "**/.trae/**", "**/.tmp/**", "**/.npmrc", "**/*.{pem,key,p12,pfx,log,har,sql}", "**/*.db*", "**/*.sqlite*", "**/open-motion/data/**"],
    },
    strictPort: true,
    port: 6000,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:7000",
        changeOrigin: true,
      },
    },
  },
});
