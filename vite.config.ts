import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  // Dual hosting: "/" for the root deployment, "/bikehelper/" for a
  // sub-directory one. The SW manifest script re-derives the same prefix.
  base: process.env.VITE_BASE_PATH || "/",
  resolve: { alias: { "virtual:h1-assets": resolve("src/v4/integration/assets.json") } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Scope model code to the on-demand 3D entry. Keep the aid reader independent.
          if (id.endsWith("/src/v4/integration/assets.json") || id.endsWith("/src/assets/systems/drive/rest.json")) return "bike-parts";
          if (id.endsWith("/three.core.js")) return "three-core";
          if (id.endsWith("/three.module.js")) return "three-renderer";
          if (id.includes("/three-stdlib/")) return "three-addons";
          if (id.includes("/node_modules/react-dom/")) return "react-dom";
          if (id.includes("/@react-three/fiber/")) return "react-three";
          // Knowledge packs stay out of the entry chunk; the safety pack and
          // the chapter markdown are only ever pulled in on demand.
          if (id.includes("/src/data/safety/chapters/")) return "safety-chapters";
          if (id.includes("/src/data/safety/")) return "safety-data";
          if (id.includes("/src/data/") && id.endsWith(".json"))
            return "knowledge";
        },
      },
    },
  },
});
