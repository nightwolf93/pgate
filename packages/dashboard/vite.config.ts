import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  base: "/_dashboard/",
  build: {
    outDir: "dist",
  },
  server: {
    proxy: {
      "/_api": "http://localhost:3100",
    },
  },
});
