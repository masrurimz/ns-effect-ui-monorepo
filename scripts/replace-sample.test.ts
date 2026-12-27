import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));

const guide = await Bun.file(path.join(root, "docs/replace-sample.md")).text();

const pathsOf = (text: string): string[] => {
  const spans = text.matchAll(/`(?<span>[^`\n]+)`/gu);
  const paths: string[] = [];

  for (const span of spans) {
    const value = span.groups?.["span"] ?? "";

    if (
      /^(?:packages|apps|scripts|docs)\//u.test(value) &&
      !/[\s<>{}|*]/u.test(value)
    ) {
      paths.push(value.replace(/[,.:;]+$/u, ""));
    }
  }

  return paths;
};

describe("docs/replace-sample.md", () => {
  it("names only paths that exist", () => {
    const paths = pathsOf(guide);

    expect(paths.length).toBeGreaterThan(10);

    for (const candidate of paths) {
      expect(existsSync(path.join(root, candidate)), candidate).toBe(true);
    }
  });
});
