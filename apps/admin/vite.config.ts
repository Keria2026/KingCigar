import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react-runtime";
          if (id.includes("/node_modules/@ui-sdk/")) return "ui-sdk";
          if (/\/liquid-glass\/(engine|glass-layer|glass-popup)\.[tj]sx?$/.test(id))
            return "glass-renderer";
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5175,
    strictPort: true,
  },
  preview: {
    port: 4175,
    strictPort: true,
  },
});
