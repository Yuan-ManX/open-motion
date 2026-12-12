import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/open-motion/' : '/',
  server: {
    host: "localhost",
    fs: {
      strict: true,
      deny: ["**/.env*", "**/.git/**", "**/.trae/**", "**/.tmp/**", "**/.npmrc", "**/*.{pem,key,p12,pfx,log,har,sql}", "**/*.db*", "**/*.sqlite*", "**/open-motion/data/**"],
    },
    port: 5000,
  },
  preview: { port: 5000 },
  build: {
    sourcemap: false,
  },
  plugins: [react(), tsconfigPaths()],
})
