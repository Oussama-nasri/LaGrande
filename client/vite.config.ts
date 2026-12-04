import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  worker: { format: "es" },
  // PixiJS + React make one ~210 kB (gzipped) bundle; that is expected.
  build: { chunkSizeWarningLimit: 900 },
  server: { port: 5173 },
});
