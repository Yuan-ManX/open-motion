import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ["@openmotion/shared"],
  },
  server: {
    host: "localhost",
    fs: {
      strict: true,
      deny: ["**/.env*", "**/.git/**", "**/.trae/**", "**/.tmp/**", "**/.npmrc", "**/*.{pem,key,p12,pfx,log,har,sql}", "**/*.db*", "**/*.sqlite*", "**/open-motion/data/**"],
    },
    port: 4000,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:7000",
        changeOrigin: true,
      },
    },
  },
});
