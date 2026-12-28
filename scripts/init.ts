import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import nodePath from "node:path";
import { fileURLToPath } from "node:url";

import { Schema } from "effect";

export interface InitInput {
  readonly name: string;
  readonly title: string;
  readonly appId: string;
  readonly dropDesktop: boolean;
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

export interface PlannedFile {
  readonly path: string;
  readonly text: string | null;
}

export type PlanResult =
  | { readonly ok: true; readonly files: readonly PlannedFile[] }
  | { readonly ok: false; readonly errors: readonly string[] };

const root = fileURLToPath(new URL("..", import.meta.url));

const namePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

const appIdSegmentPattern = /^[a-z][a-z0-9_]*$/u;

const titleForbiddenPattern = /[<>&"\\]/u;

const InitArgsSchema = Schema.Struct({
  appId: Schema.String,
  dropDesktop: Schema.Boolean,
  name: Schema.String,
  title: Schema.String,
});

export const decodeArgs = (argv: readonly string[]): InitInput => {
  const values: Record<string, string | boolean> = {};

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index] ?? "";

    if (flag === "--drop-desktop") {
      values.dropDesktop = true;
      continue;
    }

    if (flag === "--name" || flag === "--title" || flag === "--app-id") {
      const value = argv[index + 1];

      if (value === undefined || value.startsWith("--")) {
        throw new Error(`init: ${flag} needs a value`);
      }

      let key: "name" | "title" | "appId" = "appId";

      if (flag === "--name") {
        key = "name";
      } else if (flag === "--title") {
        key = "title";
      }

      values[key] = value;
      index += 1;
      continue;
    }

    throw new Error(`init: unknown argument ${flag}`);
  }

  return Schema.decodeUnknownSync(InitArgsSchema)({
    name: values.name ?? "",
    title: values.title ?? "",
    appId: values.appId ?? "",
    dropDesktop: values.dropDesktop ?? false,
  });
};

export const isDirtyTree = (porcelain: string): boolean =>
  porcelain.trim().length > 0;

const preservedPath = (path: string): boolean =>
  path === "LICENSE" ||
  path === "PROVENANCE.md" ||
  path.endsWith("/VENDORED.md") ||
  path === "VENDORED.md" ||
  path.startsWith("docs/research/");

const preservedLine = (line: string): boolean =>
  line.includes("nstudio/ns-effect-ui") ||
  line.includes("@effect/ui-nativescript");

const desktopPathPrefixes = [
  "apps/linux/",
  "apps/macos/",
  "apps/windows/",
  "packages/ui-nativescript-desktop/",
];

const isDesktopPath = (path: string): boolean =>
  desktopPathPrefixes.some((prefix) => path.startsWith(prefix));

const desktopLineFiles = new Set([
  "oxfmt.config.ts",
  "oxlint.config.ts",
  "package.json",
  "tsconfig.effect.json",
]);

const desktopLinePattern =
  /ui-nativescript-desktop|"(?:linux|macos|windows)":/u;

interface TextEdit {
  readonly path: string;
  readonly from: string;
  readonly to: string;
}

const desktopEdits: readonly TextEdit[] = [
  {
    path: "knip.json",
    from: `"packages/ui-nativescript",\n    "packages/ui-nativescript-desktop"`,
    to: `"packages/ui-nativescript"`,
  },
  {
    path: "knip.json",
    from: `"ignoreBinaries": ["preview", "compile", "start"]`,
    to: `"ignoreBinaries": ["preview", "compile"]`,
  },
  {
    path: "README.md",
    from: "One Effect UI app runs on the web, iOS, Android, macOS, Windows, and Linux.",
    to: "One Effect UI app runs on the web, iOS, and Android.",
  },
  {
    path: "README.md",
    from: "The web mounts it with `BrowserHost`, iOS and Android use NativeScript and MasonKit with `MasonHost`, and desktop apps use their platform hosts.",
    to: "The web mounts it with `BrowserHost`, and iOS and Android use NativeScript and MasonKit with `MasonHost`.",
  },
  {
    path: "README.md",
    from: "| `bun run macos` | Start the macOS desktop app. |\n| `bun run windows` | Start the Windows desktop app. |\n| `bun run linux` | Start the Linux desktop app. |\n",
    to: "",
  },
  {
    path: "README.md",
    from: "  linux/                   Linux desktop app\n  macos/                   macOS desktop app\n  windows/                 Windows desktop app\n",
    to: "",
  },
  {
    path: "README.md",
    from: "  ui-nativescript-desktop/ Vendored desktop hosts\n",
    to: "",
  },
  {
    path: "README.md",
    from: "The mobile and desktop host packages are vendored from nstudio's Effect branches. Delete each vendored package and use its published package when it becomes available. The source commits and removal conditions are in the [mobile vendoring note](packages/ui-nativescript/VENDORED.md) and [desktop vendoring note](packages/ui-nativescript-desktop/VENDORED.md).",
    to: "The mobile host package is vendored from nstudio's Effect branch. Delete it and use the published package when it becomes available. The source commit and removal conditions are in the [vendoring note](packages/ui-nativescript/VENDORED.md).",
  },
  {
    path: "AGENTS.md",
    from: "Native phones come later. Desktop apps are frozen.",
    to: "Native phones come later.",
  },
  {
    path: "AGENTS.md",
    from: "| Linux, macOS, Windows | Frozen. Keep `apps/linux`, `apps/macos`, `apps/windows` and `packages/ui-nativescript-desktop` passing `bun run check`, and write no other code for them. A shared app change may shift how they look, and that is accepted. Desktop users get the web app. |\n",
    to: "",
  },
  {
    path: "AGENTS.md",
    from: "`apps/web`, `apps/mobile`, `apps/linux`, `apps/macos` and `apps/windows` hold host entry points only. Desktop apps mount the shared app.",
    to: "`apps/web` and `apps/mobile` hold host entry points only.",
  },
  {
    path: "AGENTS.md",
    from: "`packages/ui-nativescript/` and `packages/ui-nativescript-desktop/` are vendored upstream code. See their `VENDORED.md`. Never edit them. Never import them outside the apps that need them.",
    to: "`packages/ui-nativescript/` is vendored upstream code. See its `VENDORED.md`. Never edit it. Never import it outside the apps that need it.",
  },
  {
    path: "AGENTS.md",
    from: "`apps/mobile`, `apps/linux`, `apps/macos`, `apps/windows` or `packages/ui-nativescript*`",
    to: "`apps/mobile` or `packages/ui-nativescript`",
  },
  {
    path: ".agents/skills/verify/SKILL.md",
    from: "iOS and desktop hosts have no driver. A proof says nothing about native or desktop behavior.",
    to: "iOS has no driver. A proof says nothing about native behavior.",
  },
  {
    path: ".agents/skills/verify/SKILL.md",
    from: "Desktop hosts get no visual run while they are frozen. `bun run check` covers them.\n\n",
    to: "",
  },
  {
    path: ".agents/skills/verify/SKILL.md",
    from: "iOS and desktop hosts have no driver.",
    to: "iOS has no driver.",
  },
];

const desktopEditsFor = (path: string): readonly TextEdit[] =>
  desktopEdits.filter((edit) => edit.path === path);

const withoutDesktopLines = (
  path: string,
  lines: readonly string[]
): string[] => {
  if (path === "vitest.config.ts") {
    const kept: string[] = [];

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";

      if (line.includes("ui-nativescript-desktop")) {
        while (kept.length > 0 && (kept.at(-1) ?? "").trim() !== "{") {
          kept.pop();
        }

        kept.pop();

        while (
          index < lines.length &&
          !(lines[index] ?? "").trim().startsWith("},")
        ) {
          index += 1;
        }

        continue;
      }

      kept.push(line);
    }

    return kept;
  }

  if (!desktopLineFiles.has(path)) {
    return [...lines];
  }

  return lines.filter((line) => !desktopLinePattern.test(line));
};

const applyTitle = (path: string, text: string, title: string): string => {
  if (path === "packages/shared-app/src/shared/ui/blocks/app-title.ts") {
    return text.replace(/APP_TITLE = "[^"]*"/u, () => `APP_TITLE = "${title}"`);
  }

  if (path === "apps/web/index.html") {
    return text.replace(
      /<title>[^<]*<\/title>/u,
      () => `<title>${title}</title>`
    );
  }

  if (path.endsWith("AndroidManifest.xml")) {
    return text.replaceAll(
      /android:label="[^"]*"/gu,
      () => `android:label="${title}"`
    );
  }

  if (path.endsWith("Info.plist")) {
    return text.replaceAll(
      "<string>Tasks</string>",
      () => `<string>${title}</string>`
    );
  }

  return text;
};

const withoutOwnFootprint = (
  path: string,
  lines: readonly string[]
): string[] => {
  if (path === "README.md") {
    const kept: string[] = [];
    let skipping = false;
    let guideLink: string | undefined;

    for (const line of lines) {
      if (line.startsWith("## Start a new app")) {
        skipping = true;
        continue;
      }

      if (skipping && line.includes("(docs/replace-sample.md)")) {
        guideLink = line;
        continue;
      }

      if (skipping && line.startsWith("## ")) {
        skipping = false;

        if (guideLink !== undefined) {
          kept.push(guideLink, "");
        }
      }

      if (!skipping) {
        kept.push(line);
      }
    }

    return kept;
  }

  if (path === "package.json") {
    return lines.filter((line) => !line.includes('"init":'));
  }

  if (path === ".github/workflows/ci.yml") {
    const kept: string[] = [];
    let skipping = false;

    for (const line of lines) {
      if (line === "      - template") {
        continue;
      }

      if (/^ {2}template:$/u.test(line)) {
        skipping = true;
        continue;
      }

      if (skipping && /^ {2}[A-Za-z]/u.test(line)) {
        skipping = false;
      }

      if (!skipping) {
        kept.push(line);
      }
    }

    return kept;
  }

  return [...lines];
};

const transformText = (
  path: string,
  text: string,
  input: InitInput
): string => {
  let source = text;

  for (const edit of input.dropDesktop ? desktopEditsFor(path) : []) {
    source = source.replace(edit.from, () => edit.to);
  }

  let lines = source.split("\n").map((line) => {
    if (preservedLine(line)) {
      return line;
    }

    return line
      .replaceAll("@ns-effect-ui/", `@${input.name}/`)
      .replaceAll("ns-effect-ui-monorepo", input.name)
      .replaceAll("org.nativescript.effectui", input.appId)
      .replaceAll("ns-effect-ui", input.name);
  });

  lines = withoutOwnFootprint(path, lines);

  if (input.dropDesktop) {
    lines = withoutDesktopLines(path, lines);
  }

  return applyTitle(path, lines.join("\n"), input.title);
};

const desktopErrors = (files: readonly SourceFile[]): string[] => {
  if (!files.some((file) => isDesktopPath(file.path))) {
    return ["init: --drop-desktop given but no desktop apps are present"];
  }

  return desktopEdits.flatMap((edit) =>
    files.some(
      (file) => file.path === edit.path && file.text.includes(edit.from)
    )
      ? []
      : [
          `init: ${edit.path} no longer contains "${edit.from.slice(0, 60)}". Update desktopEdits in scripts/init.ts`,
        ]
  );
};

const validateInput = (
  input: InitInput,
  files: readonly SourceFile[]
): string[] => {
  const errors: string[] = [];

  if (!namePattern.test(input.name) || input.name.length < 2) {
    errors.push(
      "init: --name must be kebab-case with at least two characters, like acme or acme-app"
    );
  }

  if (input.name === "ns-effect-ui") {
    errors.push("init: --name must differ from the template name ns-effect-ui");
  }

  const segments = input.appId.split(".");

  if (
    segments.length < 2 ||
    segments.some((segment) => !appIdSegmentPattern.test(segment))
  ) {
    errors.push("init: --app-id must be reverse-DNS like com.acme.app");
  }

  let titleHasControl = false;

  for (const character of input.title) {
    if ((character.codePointAt(0) ?? 0) < 32) {
      titleHasControl = true;
    }
  }

  if (
    input.title.trim().length === 0 ||
    input.title.length > 60 ||
    titleForbiddenPattern.test(input.title) ||
    titleHasControl
  ) {
    errors.push(
      'init: --title must be 1 to 60 characters with no <>&" or control characters'
    );
  }

  const manifest = files.find((file) => file.path === "package.json");

  if (
    manifest === undefined ||
    !/"name"\s*:\s*"ns-effect-ui-monorepo"/u.test(manifest.text)
  ) {
    errors.push(
      "init: this tree is already initialised (root package is not ns-effect-ui-monorepo)"
    );
  }

  if (!files.some((file) => file.path === "scripts/init.ts")) {
    errors.push("init: scripts/init.ts is missing; already initialised");
  }

  if (input.dropDesktop) {
    errors.push(...desktopErrors(files));
  }

  return errors;
};

export const planInit = (
  input: InitInput,
  files: readonly SourceFile[]
): PlanResult => {
  const errors = validateInput(input, files);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const planned: PlannedFile[] = [];

  for (const file of files) {
    if (
      file.path === "scripts/init.ts" ||
      file.path === "scripts/init.test.ts"
    ) {
      planned.push({ path: file.path, text: null });
      continue;
    }

    if (input.dropDesktop && isDesktopPath(file.path)) {
      planned.push({ path: file.path, text: null });
      continue;
    }

    if (preservedPath(file.path)) {
      continue;
    }

    const text = transformText(file.path, file.text, input);

    if (text !== file.text) {
      planned.push({ path: file.path, text });
    }
  }

  return { ok: true, files: planned };
};

const run = (command: string, args: readonly string[]): number => {
  const result = spawnSync(command, [...args], {
    cwd: root,
    stdio: "inherit",
  });

  return result.status ?? 1;
};

const gitOutput = (args: readonly string[]): string => {
  const result = spawnSync("git", [...args], { cwd: root, encoding: "utf-8" });

  if (result.status !== 0) {
    throw new Error(`init: git ${args.join(" ")} failed`);
  }

  return result.stdout;
};

export const readTrackedFiles = (): SourceFile[] => {
  const paths = gitOutput(["ls-files", "-z"]).split("\0").filter(Boolean);
  const files: SourceFile[] = [];

  for (const path of paths) {
    if (path === "bun.lock") {
      continue;
    }

    let text: string;

    try {
      text = readFileSync(nodePath.resolve(root, path), "utf-8");
    } catch {
      continue;
    }

    if (!text.includes("\0")) {
      files.push({ path, text });
    }
  }

  return files;
};

const main = (): void => {
  let input: InitInput;

  try {
    input = decodeArgs(Bun.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  if (isDirtyTree(gitOutput(["status", "--porcelain"]))) {
    console.error(
      "init: refusing to run on a dirty git tree; commit or stash first"
    );
    process.exit(1);
  }

  const plan = planInit(input, readTrackedFiles());

  if (!plan.ok) {
    for (const error of plan.errors) {
      console.error(error);
    }

    process.exit(1);
  }

  for (const file of plan.files) {
    const target = nodePath.resolve(root, file.path);

    if (file.text === null) {
      rmSync(target, { recursive: true, force: true });
    } else {
      mkdirSync(nodePath.dirname(target), { recursive: true });
      writeFileSync(target, file.text);
    }
  }

  if (run("bun", ["install"]) !== 0) {
    console.error("init: bun install failed");
    process.exit(1);
  }

  if (run("bun", ["run", "fmt:write"]) !== 0) {
    console.error("init: formatter failed");
    process.exit(1);
  }

  console.log(
    [
      `init: renamed this project to ${input.name} (${input.title}).`,
      "Next steps:",
      "  bun run check",
      "  Commit the result",
      "  Follow Get started in README.md to run the app",
    ].join("\n")
  );
};

if (import.meta.main) {
  main();
}
