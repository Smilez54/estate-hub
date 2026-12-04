import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiTarget = process.env.VITE_PROXY_TARGET || "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  // Never ship source maps: they would expose the original, readable source code.
  build: { sourcemap: false },
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": apiTarget,
      "/media": apiTarget,
      // Live updates: forward WebSocket connections to Django Channels.
      "/ws": { target: apiTarget.replace(/^http/, "ws"), ws: true },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.js",
  },
});
