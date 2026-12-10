import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith("/three.core.js")) return "three-core";
          if (id.endsWith("/three.module.js")) return "three-renderer";
          if (id.includes("/three-stdlib/")) return "three-addons";
          if (id.includes("/node_modules/react-dom/")) return "react-dom";
          if (id.includes("/@react-three/fiber/")) return "react-three";
          if (id.includes("/src/data/") && id.endsWith(".json"))
            return "knowledge";
        },
      },
    },
  },
});
