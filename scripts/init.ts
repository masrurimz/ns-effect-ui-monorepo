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
  name: Schema.String.pipe(
    Schema.check(Schema.isPattern(namePattern), Schema.isMinLength(2))
  ),
  title: Schema.String.pipe(
    Schema.check(
      Schema.isPattern(/^\S/u),
      Schema.isMaxLength(60),
      Schema.isPattern(/^[^<>&"\\]*$/u)
    )
  ),
  appId: Schema.String.pipe(
    Schema.check(Schema.isPattern(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/u))
  ),
  dropDesktop: Schema.Boolean,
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

const desktopLineFiles = {
  "README.md": true,
  "AGENTS.md": true,
  "package.json": true,
  "oxlint.config.ts": true,
  "oxfmt.config.ts": true,
  "tsconfig.effect.json": true,
  "scripts/deps.test.ts": true,
} as const;

const desktopLinePattern = (name: string): RegExp =>
  new RegExp(
    `apps/(linux|macos|windows)|ui-nativescript-desktop|@(${name}|effect)/(linux|macos|windows)|bun run (linux|macos|windows)|"(linux|macos|windows)":`,
    "u"
  );

const withoutDesktopLines = (
  path: string,
  lines: readonly string[],
  input: InitInput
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

  if (!Object.hasOwn(desktopLineFiles, path)) {
    return [...lines];
  }

  const pattern = desktopLinePattern(input.name);

  return lines.filter((line) => !pattern.test(line));
};

const applyTitle = (path: string, text: string, title: string): string => {
  if (path === "packages/shared-app/src/shared/ui/app-title.ts") {
    return text.replace(/APP_TITLE = "[^"]*"/u, `APP_TITLE = "${title}"`);
  }

  if (path === "apps/web/index.html") {
    return text.replace(/<title>[^<]*<\/title>/u, `<title>${title}</title>`);
  }

  if (path.endsWith("AndroidManifest.xml")) {
    return text.replaceAll(
      /android:label="[^"]*"/gu,
      `android:label="${title}"`
    );
  }

  if (path.endsWith("Info.plist")) {
    return text.replaceAll(
      "<string>Tasks</string>",
      `<string>${title}</string>`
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

    for (const line of lines) {
      if (line.startsWith("## Start a new app")) {
        skipping = true;
        continue;
      }

      if (skipping && line.startsWith("## ")) {
        skipping = false;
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

  if (path === "scripts/tsconfig.json") {
    return lines.filter(
      (line) => !line.includes('"init.ts"') && !line.includes('"init.test.ts"')
    );
  }

  return [...lines];
};

const transformText = (
  path: string,
  text: string,
  input: InitInput
): string => {
  let lines = text.split("\n").map((line) => {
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
    lines = withoutDesktopLines(path, lines, input);
  }

  return applyTitle(path, lines.join("\n"), input.title);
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

  if (input.dropDesktop && !files.some((file) => isDesktopPath(file.path))) {
    errors.push(
      "init: --drop-desktop given but no desktop apps are present; already initialised"
    );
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

const readTrackedFiles = (): SourceFile[] => {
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
      "  bun install",
      "  bun run check",
      "  cp .env.example .env  # then fill in the values",
      "  bun run db:migrate",
      "  bun run dev:api",
      "  bun run dev:web",
    ].join("\n")
  );
};

if (import.meta.main) {
  main();
}
