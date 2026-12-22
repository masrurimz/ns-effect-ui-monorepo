import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";

const root = fileURLToPath(new URL("../", import.meta.url));

it("regenerates the committed effectcn files from the pinned snapshot", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/effectcn-import.ts", "--check"],
    { cwd: root, encoding: "utf-8", timeout: 180_000 }
  );

  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
}, 190_000);
