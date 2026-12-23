import { describe, expect, it } from "vitest";

import { decodeArgs, isDirtyTree, planInit } from "./init.ts";
import type { InitInput, PlanResult, SourceFile } from "./init.ts";

const input: InitInput = {
  name: "acme",
  title: "Acme",
  appId: "com.acme.app",
  dropDesktop: false,
};

const rootManifest = `{
  "name": "ns-effect-ui-monorepo",
  "scripts": {
    "init": "bun run scripts/init.ts",
    "macos": "bun --filter @ns-effect-ui/macos start",
    "linux": "bun --filter @ns-effect-ui/linux start",
    "bench:android": "bun scripts/bench-android.ts"
  }
}
`;

const baseFiles = (): SourceFile[] => [
  { path: "package.json", text: rootManifest },
  { path: "scripts/init.ts", text: "export const marker = true;\n" },
  { path: "scripts/init.test.ts", text: "export const testMarker = true;\n" },
  {
    path: "packages/web/package.json",
    text: '{ "name": "@ns-effect-ui/web", "dep": "@ns-effect-ui/domain" }\n',
  },
  {
    path: "packages/contracts/src/api.ts",
    text: 'export const Api = HttpApi.make("ns-effect-ui");\n',
  },
  {
    path: "packages/shared-app/src/shared/ui/app-title.ts",
    text: 'export const APP_TITLE = "App";\n',
  },
  { path: "apps/web/index.html", text: "<title>App</title>\n" },
  {
    path: "apps/mobile/App_Resources/Android/src/main/AndroidManifest.xml",
    text: '<application android:label="Tasks" />\n',
  },
  {
    path: "apps/mobile/App_Resources/iOS/Info.plist",
    text: "<key>CFBundleDisplayName</key>\n\t<string>Tasks</string>\n",
  },
  {
    path: "apps/mobile/nativescript.config.ts",
    text: 'export default { id: "org.nativescript.effectui" };\n',
  },
  {
    path: "scripts/bench-android.ts",
    text: 'const PACKAGE_NAME = "org.nativescript.effectui";\n',
  },
  {
    path: "packages/verify/src/drivers/android.ts",
    text: 'const app = "org.nativescript.effectui";\n',
  },
  {
    path: "README.md",
    text: [
      "# ns-effect-ui-monorepo",
      "",
      "## Start a new app",
      "",
      "Run the init script.",
      "",
      "## Get started",
      "",
      "Based on [nstudio/ns-effect-ui](https://github.com/nstudio/ns-effect-ui).",
      "The database role is ns_app and the binary is dist/ns-server.",
      "Desktop apps use apps/linux and packages/ui-nativescript-desktop.",
      "| `bun run linux` | Start the Linux desktop app. |",
      "  ui-nativescript-desktop/ Vendored desktop hosts",
      "",
    ].join("\n"),
  },
  {
    path: "AGENTS.md",
    text: [
      "- `@ns-effect-ui/domain` stays.",
      "- Keep `apps/linux`, `apps/macos`, `apps/windows` and `packages/ui-nativescript-desktop` passing.",
      "- `packages/ui-nativescript/` and `packages/ui-nativescript-desktop/` are vendored.",
      "- The desktop hosts live in apps/linux/src/main.ts.",
      "",
    ].join("\n"),
  },
  { path: "LICENSE", text: "ns-effect-ui credit stays in LICENSE.\n" },
  {
    path: "PROVENANCE.md",
    text: "ns-effect-ui bans comments in code.\n",
  },
  {
    path: "packages/ui-nativescript/VENDORED.md",
    text: "Upstream: https://github.com/nstudio/ns-effect-ui\n",
  },
  {
    path: "docs/research/performance.md",
    text: "ns-effect-ui host costs and org.nativescript.effectui notes.\n",
  },
  {
    path: "packages/ui-nativescript/package.json",
    text: '{ "name": "@effect/ui-nativescript" }\n',
  },
  {
    path: "apps/linux/package.json",
    text: '{ "name": "@ns-effect-ui/linux" }\n',
  },
  {
    path: "apps/macos/src/main.ts",
    text: 'import { MacosHost } from "@effect/ui-nativescript-desktop";\n',
  },
  {
    path: "apps/windows/src/main.ts",
    text: 'import { WindowsHost } from "@effect/ui-nativescript-desktop";\n',
  },
  {
    path: "packages/ui-nativescript-desktop/package.json",
    text: '{ "name": "@effect/ui-nativescript-desktop" }\n',
  },
  {
    path: "oxlint.config.ts",
    text: 'export const ignore = ["packages/ui-nativescript-desktop/**"];\n',
  },
  {
    path: "vitest.config.ts",
    text: [
      "export const alias = [",
      "  {",
      "    find: /^@effect\\/ui-nativescript-desktop\\/internal\\/(?<path>.*)$/u,",
      '    replacement: "packages/ui-nativescript-desktop/src/internal/$1",',
      "  },",
      "];",
      "",
    ].join("\n"),
  },
  {
    path: "tsconfig.effect.json",
    text: '{\n  "allowedExperimentalApis": [\n          "@effect/ui-nativescript-desktop",\n          "effect/ai"\n        ]\n}\n',
  },
  {
    path: "scripts/deps.test.ts",
    text: 'expect(dependencies["@ns-effect-ui/access"]).toEqual([]);\n',
  },
  {
    path: "scripts/tsconfig.json",
    text: '{\n  "include": [\n    "bench-android.ts",\n    "init.ts",\n    "init.test.ts"\n    ]\n}\n',
  },
  {
    path: ".github/workflows/ci.yml",
    text: [
      "jobs:",
      "  test:",
      "    runs-on: ubuntu-latest",
      "  template:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - run: bun run init",
      "",
    ].join("\n"),
  },
];

const byPath = (plan: PlanResult) => {
  if (!plan.ok) {
    throw new Error(`expected plan, got errors: ${plan.errors.join("; ")}`);
  }

  const files = new Map(plan.files.map((file) => [file.path, file.text]));

  return files;
};

describe("planInit", () => {
  it("renames scope, root name and identity uses", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("package.json")).toContain('"name": "acme"');
    expect(files.get("packages/web/package.json")).toContain(
      '"name": "@acme/web"'
    );
    expect(files.get("packages/contracts/src/api.ts")).toContain(
      'HttpApi.make("acme")'
    );
    expect(files.get("scripts/deps.test.ts")).toContain("@acme/access");
    expect(files.get("README.md")).toContain("# acme");
  });

  it("sets the title in shared, web and native display names", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(
      files.get("packages/shared-app/src/shared/ui/app-title.ts")
    ).toContain('APP_TITLE = "Acme"');
    expect(files.get("apps/web/index.html")).toContain("<title>Acme</title>");
    expect(
      files.get(
        "apps/mobile/App_Resources/Android/src/main/AndroidManifest.xml"
      )
    ).toContain('android:label="Acme"');
    expect(files.get("apps/mobile/App_Resources/iOS/Info.plist")).toContain(
      "<string>Acme</string>"
    );
  });

  it("replaces the app id everywhere it is used", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("apps/mobile/nativescript.config.ts")).toContain(
      "com.acme.app"
    );
    expect(files.get("scripts/bench-android.ts")).toContain("com.acme.app");
    expect(files.get("packages/verify/src/drivers/android.ts")).toContain(
      "com.acme.app"
    );
  });

  it("preserves credits, provenance, vendored names and stable binaries", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("LICENSE")).toBeUndefined();
    expect(files.get("PROVENANCE.md")).toBeUndefined();
    expect(files.get("packages/ui-nativescript/VENDORED.md")).toBeUndefined();
    expect(files.get("docs/research/performance.md")).toBeUndefined();
    expect(files.get("packages/ui-nativescript/package.json")).toBeUndefined();
    expect(files.get("README.md")).toContain(
      "Based on [nstudio/ns-effect-ui](https://github.com/nstudio/ns-effect-ui)."
    );
    expect(files.get("README.md")).toContain("ns_app");
    expect(files.get("README.md")).toContain("dist/ns-server");
  });

  it("deletes itself, its root script, README section and template job", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("scripts/init.ts")).toBeNull();
    expect(files.get("scripts/init.test.ts")).toBeNull();
    expect(files.get("package.json")).not.toContain('"init"');
    expect(files.get("README.md")).not.toContain("Start a new app");
    expect(files.get("README.md")).toContain("## Get started");
    expect(files.get(".github/workflows/ci.yml")).not.toContain("template:");
    expect(files.get(".github/workflows/ci.yml")).toContain("test:");
    expect(files.get("scripts/tsconfig.json")).not.toContain('"init.ts"');
    expect(files.get("scripts/tsconfig.json")).not.toContain("init.test.ts");
  });

  it("keeps desktop apps when dropDesktop is false", () => {
    const files = byPath(planInit(input, baseFiles()));

    expect(files.get("apps/linux/package.json")).toContain("@acme/linux");
    expect(
      files.get("packages/ui-nativescript-desktop/package.json")
    ).not.toBeNull();
    expect(files.get("README.md")).toContain("apps/linux");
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

    expect(files.get("vitest.config.ts")).toContain("export const alias");
    expect(files.get("tsconfig.effect.json")).toContain("effect/ai");
    expect(() => {
      JSON.parse(files.get("tsconfig.effect.json") ?? "");
    }).not.toThrow();
    expect(files.get("AGENTS.md")).toContain("@acme/domain");
  });
});

describe("refusals", () => {
  it.each([
    ["uppercase name", { name: "Acme" }],
    ["leading dash name", { name: "-acme" }],
    ["double dash name", { name: "acme--x" }],
    ["one letter name", { name: "a" }],
    ["template name", { name: "ns-effect-ui" }],
    ["single segment app id", { appId: "acme" }],
    ["empty app id segment", { appId: "com..app" }],
    ["digit-led app id segment", { appId: "1com.acme.app" }],
    ["empty title", { title: "   " }],
    ["html title", { title: "<Acme>" }],
    ["quote title", { title: 'Ac"me' }],
  ])("rejects %s and plans no writes", (_label, patch) => {
    const plan = planInit({ ...input, ...patch }, baseFiles());

    expect(plan.ok).toBe(false);

    if (!plan.ok) {
      expect(plan.errors.length).toBeGreaterThan(0);
    }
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

describe("decodeArgs", () => {
  it("decodes the documented flags", () => {
    expect(
      decodeArgs([
        "--name",
        "acme",
        "--title",
        "Acme",
        "--app-id",
        "com.acme.app",
        "--drop-desktop",
      ])
    ).toEqual({ ...input, dropDesktop: true });
  });

  it("rejects unknown flags and missing values", () => {
    expect(() => decodeArgs(["--bogus"])).toThrow();
    expect(() => decodeArgs(["--name"])).toThrow();
    expect(() => decodeArgs(["positional"])).toThrow();
  });
});

describe("isDirtyTree", () => {
  it("treats empty porcelain output as clean", () => {
    expect(isDirtyTree("")).toBe(false);
    expect(isDirtyTree(" M package.json\n")).toBe(true);
  });
});
