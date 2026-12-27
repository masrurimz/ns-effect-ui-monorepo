import path from "node:path";
import { fileURLToPath } from "node:url";

import { mergeConfig } from "vitest/config";

import base from "../../../../vitest.config.ts";
import { instrumentSource, root } from "./instrument.ts";

const source = process.env["MUTANTS_SOURCE"] ?? "";

export default mergeConfig(base, {
  plugins: [
    {
      enforce: "pre",
      name: "mutants",
      transform: (_code: string, id: string) =>
        id === path.join(root, source)
          ? { code: instrumentSource(source).code, map: null }
          : undefined,
    },
  ],
  test: {
    setupFiles: [fileURLToPath(new URL("setup.ts", import.meta.url))],
  },
});
