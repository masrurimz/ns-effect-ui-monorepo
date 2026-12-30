import { describe, expect, it } from "vitest";

import { planInit, readTrackedFiles } from "./init.ts";
import type { InitInput, PlanResult, SourceFile } from "./init.ts";

const input: InitInput = {
  name: "acme",
  title: "Acme",
  appId: "com.acme.app",
  dropDesktop: false,
};

const tracked = readTrackedFiles();

const baseFiles = (): SourceFile[] => tracked;

const byPath = (plan: PlanResult) => {
  if (!plan.ok) {
    throw new Error(`expected plan, got errors: ${plan.errors.join("; ")}`);
  }

  const files = new Map(plan.files.map((file) => [file.path, file.text]));

  return files;
};

describe("planInit", () => {
  it("preserves credits, provenance, vendored names and stable binaries", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("LICENSE")).toBeUndefined();
    expect(files.get("PROVENANCE.md")).toBeUndefined();
    expect(files.get("packages/ui-nativescript/VENDORED.md")).toBeUndefined();
    expect(files.get("docs/research/performance.md")).toBeUndefined();
    expect(files.get("packages/ui-nativescript/package.json")).toBeUndefined();
    expect(files.get("README.md")).toContain("nstudio/ns-effect-ui");
    expect(files.get("README.md")).toContain("ns_app");
    expect(files.get("README.md")).toContain("dist/ns-server");
  });

  it("deletes itself, its root script, README section and template job", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("scripts/init.ts")).toBeNull();
    expect(files.get("scripts/init.test.ts")).toBeNull();
    expect(files.get("package.json")).not.toContain('"init"');
    expect(files.get("README.md")).not.toContain("Start a new app");
    expect(files.get("README.md")).toContain("(docs/replace-sample.md)");
    expect(files.get("README.md")).toContain("## Get started");
    expect(files.get(".github/workflows/weekly.yml")).not.toContain("template");
    expect(files.get(".github/workflows/weekly.yml")).toContain("compiled:");
  });

  it("drops desktop apps and every leftover reference", () => {
    const files = byPath(
      planInit({ ...input, dropDesktop: true }, baseFiles())
    );

    expect(files.get("apps/linux/package.json")).toBeNull();
    expect(files.get("apps/macos/src/main.ts")).toBeNull();
    expect(files.get("apps/windows/src/main.ts")).toBeNull();
    expect(
      files.get("packages/ui-nativescript-desktop/package.json")
    ).toBeNull();

    const manifest = files.get("package.json") ?? "";
    expect(manifest).not.toContain('"macos"');
    expect(manifest).not.toContain('"linux"');
    expect(() => {
      JSON.parse(manifest);
    }).not.toThrow();

    for (const path of [
      "README.md",
      "AGENTS.md",
      "oxlint.config.ts",
      "vitest.config.ts",
      "tsconfig.effect.json",
    ]) {
      const text = files.get(path) ?? "";

      expect(text, path).not.toContain("apps/linux");
      expect(text, path).not.toContain("apps/macos");
      expect(text, path).not.toContain("apps/windows");
      expect(text, path).not.toContain("ui-nativescript-desktop");
    }

    expect(files.get("vitest.config.ts")).toContain("defineConfig");
    expect(files.get("tsconfig.effect.json")).toContain("effect/ai");
    expect(() => {
      JSON.parse(files.get("tsconfig.effect.json") ?? "");
    }).not.toThrow();
    const agents = files.get("AGENTS.md") ?? "";
    const readme = files.get("README.md") ?? "";
    const verify = files.get(".agents/skills/verify/SKILL.md") ?? "";

    expect(agents).toContain("@acme/domain");
    expect(agents).toContain("`apps/mobile` hold host entry points only");
    expect(agents).toContain("Never edit it");
    expect(agents).toContain("`.agents/skills/ns-*` skills");
    expect(readme).toContain("vendored from nstudio's Effect branch.");
    expect(readme).not.toMatch(/desktop|Linux|Windows/iu);
    expect(verify).not.toMatch(/desktop hosts/iu);
  });

  it("refuses to drop desktop when a doc sentence has changed", () => {
    const files = baseFiles().map((file) =>
      file.path === "AGENTS.md" ? { ...file, text: "# AGENTS.md\n" } : file
    );

    const plan = planInit({ ...input, dropDesktop: true }, files);

    expect(plan.ok).toBe(false);
  });

  it("writes a title that holds replacement patterns as typed", () => {
    const files = byPath(
      planInit({ ...input, title: "Pay $$ Go" }, baseFiles())
    );

    expect(files.get("apps/web/index.html")).toContain(
      "<title>Pay $$ Go</title>"
    );
  });
});

describe("refusals", () => {
  it.each([
    ["uppercase name", { name: "Acme" }],
    ["template name", { name: "ns-effect-ui" }],
    ["empty title", { title: "   " }],
    ["html title", { title: "<Acme>" }],
  ])("rejects %s and plans no writes", (_label, patch) => {
    const plan = planInit({ ...input, ...patch }, baseFiles());

    expect(plan.ok).toBe(false);

    const errors = plan.ok ? [] : plan.errors;

    expect(errors.length).toBeGreaterThan(0);
  });

  it("rejects an already initialised tree", () => {
    const files = baseFiles().map((file) =>
      file.path === "package.json"
        ? { ...file, text: '{"name":"acme"}\n' }
        : file
    );

    const plan = planInit(input, files);

    expect(plan.ok).toBe(false);
  });
});
