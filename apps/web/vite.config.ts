import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

import { kitUsagePlugin } from "./kit-usage-plugin.ts";

const apiBaseUrl = process.env.API_BASE_URL ?? "http://localhost:3000";

const kitHtmlPlugin = (): Plugin => ({
  name: "kit-html",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = req.url ?? "";

      if (url === "/kit" || url.startsWith("/kit/")) {
        req.url = "/kit.html";
      }

      next();
    });
  },
});

export default defineConfig({
  plugins: [tailwindcss(), kitUsagePlugin(), kitHtmlPlugin()],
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
