import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const apiBaseUrl = process.env.API_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [tailwindcss()],
  preview: {
    proxy: {
      "/api": apiBaseUrl,
      "/rpc": apiBaseUrl,
    },
  },
  server: {
    fs: {
      allow: ["../.."],
    },
    proxy: {
      "/api": apiBaseUrl,
      "/rpc": apiBaseUrl,
    },
    strictPort: true,
  },
});
