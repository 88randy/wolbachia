import { mergeConfig } from "vite";
import { fileURLToPath } from "node:url";
import base from "./vite.config.mjs";

// Isolate map UI from unrelated native capture-screen imports in the main preview.
export default mergeConfig(base, {
  define: { __DEV__: false, global: "globalThis" },
  optimizeDeps: { entries: ["day-map.html"] },
  resolve: {
    alias: [
      {
        find: /^.*\/MapViewport\.tsx$/,
        replacement: fileURLToPath(new URL("./day-map-preview-runtime.js", import.meta.url)),
      },
      {
        find: /^.*\/(?:sync\/use-organization-time-zone\.ts|navigation\/android-navigation\.ts)$/,
        replacement: fileURLToPath(new URL("./day-map-preview-runtime.js", import.meta.url)),
      },
    ],
  },
});
