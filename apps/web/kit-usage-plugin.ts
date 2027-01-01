import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Plugin, ViteDevServer } from "vite";

import { computeKitUsage } from "../../scripts/kit-usage.ts";

const virtualId = "virtual:kit-usage";
const resolvedId = "\0virtual:kit-usage";

const loadModule = (): string =>
  `export default ${JSON.stringify(computeKitUsage(readSharedSources()))};`;

const readSharedSources = () => {
  const sharedRoot = fileURLToPath(
    new URL("../../packages/shared-app/src/", import.meta.url)
  );

  const found: Record<string, string> = {};

  const walk = (dir: string, rel: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const next = `${rel}${entry.name}`;
      const full = `${dir}/${entry.name}`;

      if (entry.isDirectory()) {
        walk(full, `${next}/`);
      } else if (entry.name.endsWith(".ts")) {
        found[next] = readFileSync(full, "utf-8");
      }
    }
  };

  walk(sharedRoot, "");

  return found;
};

const sharedRootUrl = new URL(
  "../../packages/shared-app/src/",
  import.meta.url
);

export const kitUsagePlugin = (): Plugin => {
  let server: ViteDevServer | undefined;

  return {
    name: "kit-usage",
    configureServer: (viteServer) => {
      server = viteServer;
      viteServer.watcher.add(fileURLToPath(sharedRootUrl));
    },
    handleHotUpdate: ({ file }) => {
      if (file.startsWith(fileURLToPath(sharedRootUrl))) {
        const moduleNode = server?.moduleGraph.getModuleById(resolvedId);

        if (moduleNode !== undefined) {
          server?.moduleGraph.invalidateModule(moduleNode);
        }
      }
    },
    load: (id) => (id === resolvedId ? loadModule() : null),
    resolveId: (id) => (id === virtualId ? resolvedId : null),
  };
};
