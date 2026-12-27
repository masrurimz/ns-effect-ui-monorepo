import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

const root = fileURLToPath(new URL("..", import.meta.url));

const origin = "https://www.effectcn.com/r";

const snapshotPath = path.resolve(root, "scripts/effectcn-snapshot.json");

const uiDirectory = path.resolve(
  root,
  "packages/shared-app/src/shared/ui/effectcn"
);

const tokensPath = path.resolve(
  root,
  "packages/shared-app/src/app/styles/tokens.css"
);

const baseCssPath = path.resolve(root, "apps/web/src/effectcn-base.css");

const update = process.argv.includes("--update");

const check = process.argv.includes("--check");

const offline = check || process.argv.includes("--offline");

const runStep = async (
  command: string,
  args: readonly string[]
): Promise<void> => {
  const result = await $`${command} ${[...args]}`.cwd(root).nothrow().quiet();

  if (result.exitCode !== 0) {
    throw new Error(
      `${command} failed:\n${result.stdout.toString()}${result.stderr.toString()}`
    );
  }
};

const replaceAllChecked = (
  input: string,
  pattern: string | RegExp,
  replacement: string,
  label: string
): string => {
  const matches =
    pattern instanceof RegExp
      ? [...input.matchAll(pattern)].length
      : input.split(pattern).length - 1;

  if (matches === 0) {
    throw new Error(
      `effectcn-import: ${label} matched nothing; the pinned snapshot changed shape, so update the fix or repin the snapshot deliberately`
    );
  }

  return input.replaceAll(pattern, replacement);
};

const checkDirectory = check
  ? await mkdtemp(
      path.join(path.dirname(uiDirectory), "effectcn-import-check-")
    )
  : undefined;

const outUiDirectory = checkDirectory ?? uiDirectory;

const outTokensPath =
  checkDirectory === undefined
    ? tokensPath
    : path.join(checkDirectory, "tokens.css");

const outBaseCssPath =
  checkDirectory === undefined
    ? baseCssPath
    : path.join(checkDirectory, "effectcn-base.css");

const effectcnTarget =
  checkDirectory === undefined
    ? "packages/shared-app/src/shared/ui/effectcn"
    : path.relative(root, outUiDirectory);

const tokensTarget =
  checkDirectory === undefined
    ? "packages/shared-app/src/app/styles/tokens.css"
    : path.relative(root, outTokensPath);

const baseCssTarget =
  checkDirectory === undefined
    ? "apps/web/src/effectcn-base.css"
    : path.relative(root, outBaseCssPath);

const RegistryFileSchema = Schema.Struct({
  content: Schema.String,
  path: Schema.String,
  target: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
});

const RegistryItemSchema = Schema.Struct({
  css: Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
  cssVars: Schema.optional(
    Schema.Struct({ theme: Schema.Record(Schema.String, Schema.String) })
  ),
  dependencies: Schema.optional(Schema.Array(Schema.String)),
  description: Schema.optional(Schema.String),
  files: Schema.Array(RegistryFileSchema),
  name: Schema.String,
  registryDependencies: Schema.optional(Schema.Array(Schema.String)),
  type: Schema.optional(Schema.String),
});

const SnapshotSchema = Schema.Struct({
  fetched: Schema.String,
  githubHead: Schema.String,
  hashes: Schema.Record(Schema.String, Schema.String),
  items: Schema.Array(RegistryItemSchema),
  note: Schema.String,
  source: Schema.String,
});

type RegistryItem = typeof RegistryItemSchema.Type;

type Snapshot = typeof SnapshotSchema.Type;

const digest = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

const decodeJson = async <A>(
  url: string,
  schema: Schema.Decoder<A>
): Promise<A> => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`);
  }

  const decoded = Schema.decodeUnknownExit(schema)(await response.json());

  if (Exit.isFailure(decoded)) {
    throw new Error(`${url}: unexpected registry payload`);
  }

  return decoded.value;
};

interface ScannerState {
  braceDepth: number;
  inClass: boolean;
  index: number;
  lastToken: string;
  mode: "code" | "double" | "regex" | "single" | "template";
  result: string;
  templateDepths: number[];
}

const skipLineComment = (state: ScannerState, source: string): void => {
  while (state.index < source.length && source[state.index] !== "\n") {
    state.index += 1;
  }
};

const skipBlockComment = (state: ScannerState, source: string): void => {
  state.index += 2;

  while (
    state.index < source.length &&
    !(source[state.index] === "*" && source[state.index + 1] === "/")
  ) {
    if (source[state.index] === "\n") {
      state.result += "\n";
    }

    state.index += 1;
  }

  state.index += 2;
};

const stepCode = (state: ScannerState, source: string): void => {
  const char = source[state.index] ?? "";
  const next = source[state.index + 1] ?? "";

  if (char === "/" && next === "/") {
    skipLineComment(state, source);

    return;
  }

  if (char === "/" && next === "*") {
    skipBlockComment(state, source);

    return;
  }

  if (char === "'") {
    state.mode = "single";
  } else if (char === '"') {
    state.mode = "double";
  } else if (char === "`") {
    state.mode = "template";
  } else if (
    char === "/" &&
    (state.lastToken === "" || "(,=:[!&|?{};+-*%<>~^".includes(state.lastToken))
  ) {
    state.mode = "regex";
    state.inClass = false;
  } else if (char === "{") {
    state.braceDepth += 1;
  } else if (char === "}") {
    state.braceDepth -= 1;

    if (
      state.templateDepths.length > 0 &&
      state.braceDepth < (state.templateDepths.at(-1) ?? 0)
    ) {
      state.templateDepths.pop();
      state.mode = "template";
    }
  }

  state.result += char;

  if (char.trim() !== "") {
    state.lastToken = char;
  }

  state.index += 1;
};

const stepQuoted = (state: ScannerState, source: string): void => {
  const char = source[state.index] ?? "";
  const quote = state.mode === "single" ? "'" : '"';

  state.result += char;
  state.index += 1;

  if (char === "\\") {
    state.result += source[state.index] ?? "";
    state.index += 1;
  } else if (char === quote) {
    state.mode = "code";
    state.lastToken = quote;
  }
};

const stepTemplate = (state: ScannerState, source: string): void => {
  const char = source[state.index] ?? "";
  const next = source[state.index + 1] ?? "";

  if (char === "\\") {
    state.result += char + next;
    state.index += 2;

    return;
  }

  if (char === "$" && next === "{") {
    state.templateDepths.push(state.braceDepth + 1);
    state.braceDepth += 1;
    state.result += "${";
    state.index += 2;
    state.mode = "code";
    state.lastToken = "{";

    return;
  }

  state.result += char;
  state.index += 1;

  if (char === "`") {
    state.mode = "code";
    state.lastToken = "`";
  }
};

const stepRegex = (state: ScannerState, source: string): void => {
  const char = source[state.index] ?? "";

  state.result += char;
  state.index += 1;

  if (char === "\\") {
    state.result += source[state.index] ?? "";
    state.index += 1;
  } else if (char === "[") {
    state.inClass = true;
  } else if (char === "]") {
    state.inClass = false;
  } else if (char === "/" && !state.inClass) {
    state.mode = "code";
    state.lastToken = "/";
  }
};

const stripComments = (source: string): string => {
  const state: ScannerState = {
    braceDepth: 0,
    inClass: false,
    index: 0,
    lastToken: "",
    mode: "code",
    result: "",
    templateDepths: [],
  };

  while (state.index < source.length) {
    if (state.mode === "code") {
      stepCode(state, source);
    } else if (state.mode === "single" || state.mode === "double") {
      stepQuoted(state, source);
    } else if (state.mode === "template") {
      stepTemplate(state, source);
    } else {
      stepRegex(state, source);
    }
  }

  return state.result;
};

const paginationRangeSource = `export const paginationRange = (
  page: number,
  total: number,
  siblings = 1
): readonly (number | "ellipsis-start" | "ellipsis-end")[] => {
  const window = siblings * 2 + 5

  if (total <= window) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  const start = Math.max(2, Math.min(page - siblings, total - siblings * 2 - 2))

  const end = Math.min(total - 1, Math.max(page + siblings, siblings * 2 + 3))
  const pages: (number | "ellipsis-start" | "ellipsis-end")[] = [1]

  if (start === 3) {
    pages.push(2)
  } else if (start > 3) {
    pages.push("ellipsis-start")
  }

  pages.push(...Array.from({ length: end - start + 1 }, (_, index) => start + index))

  if (end === total - 2) {
    pages.push(total - 1)
  } else if (end < total - 2) {
    pages.push("ellipsis-end")
  }

  pages.push(total)

  return pages
}`;

const applyLocalFixes = (name: string, content: string): string => {
  const fix = (
    input: string,
    pattern: string | RegExp,
    replacement: string,
    label: string
  ): string =>
    replaceAllChecked(
      input,
      pattern,
      replacement,
      `local fix "${label}" in ${name}`
    );

  let result = content;

  if (name === "skeleton.ts") {
    result = fix(
      result,
      /\bSkeletonShape\b/gu,
      "SkeletonForm",
      "SkeletonShape rename"
    );
    result = fix(result, /\bshapes\b/gu, "forms", "shapes rename");
    result = fix(result, /\bshape\b/gu, "form", "shape rename");
  }

  if (name === "avatar.ts") {
    result = fix(
      result,
      /\bAvatarShape\b/gu,
      "AvatarCorner",
      "AvatarShape rename"
    );
    result = fix(result, /\bshapes\b/gu, "corners", "shapes rename");
    result = fix(result, /\bshape\b/gu, "corner", "shape rename");
  }

  if (name === "timeline.ts") {
    result = fix(result, /\bshapes\b/gu, "markers", "shapes rename");
    result = fix(
      result,
      'const tone = options.tone ?? "default"',
      'const tone = options.tone ?? "default"\n\n  let toneClass = ""\n\n  if (variant === "dot") {\n    toneClass = tones.dot[tone]\n  } else if (variant === "icon") {\n    toneClass = tones.icon[tone]\n  }',
      "toneClass setup"
    );
    result = fix(
      result,
      'variant === "dot" ? tones.dot[tone] : variant === "icon" ? tones.icon[tone] : ""',
      "toneClass",
      "toneClass use"
    );
  }

  if (name === "context-menu.ts") {
    result = fix(
      result,
      /import \{[^}]*\} from "\.\/menu\.ts"/gu,
      'import { MenuSubTrigger } from "./menu.ts"',
      "menu import trim"
    );
    result = fix(
      result,
      /^export const (?<name>ContextMenu\w+) = (?<source>Menu\w+);?$/gmu,
      'export { $<source> as $<name> } from "./menu.ts"',
      "context menu re-export"
    );
  }

  if (name === "pagination.ts") {
    const start = result.indexOf("export const paginationRange");
    const end = result.indexOf("\n}\n", start);

    if (start === -1 || end <= start) {
      throw new Error(
        `effectcn-import: local fix "paginationRange replacement" in ${name} matched nothing; the pinned snapshot changed shape, so update the fix or repin the snapshot deliberately`
      );
    }

    result =
      result.slice(0, start) + paginationRangeSource + result.slice(end + 2);
  }

  if (name === "stepper.ts") {
    result = fix(
      result,
      /export const stepperStatus[\s\S]*?"upcoming"/gu,
      'export const stepperStatus = (index: number, current: number): StepperStatus => {\n  if (index < current) {\n    return "complete"\n  }\n\n  return index === current ? "current" : "upcoming"\n}',
      "stepperStatus body"
    );
  }

  if (name === "toast.ts") {
    result = fix(
      result,
      "const icons: Record<string, { readonly class: string; readonly path: string }> = {",
      "interface ToastIconEntry {\n  readonly class: string\n  readonly path: string\n}\n\nconst icons = {",
      "icons record type"
    );
    result = fix(
      result,
      "}\n\n\nexport const ToastIcon",
      '} as const satisfies Record<\n  string,\n  ToastIconEntry\n>\n\nconst iconFor = (type: string | undefined): ToastIconEntry | undefined => {\n  if (type === "error" || type === "info" || type === "success" || type === "warning") {\n    return icons[type]\n  }\n\n  return undefined\n}\n\nexport const ToastIcon',
      "iconFor insertion"
    );
    result = fix(
      result,
      "const icon = toast.type === undefined ? undefined : icons[toast.type]",
      "const icon = iconFor(toast.type)",
      "icon lookup"
    );
  }

  if (name === "navigation-links.ts") {
    result = fix(
      result,
      '.attrs({ href: options.href, "aria-disabled": options.disabled === true ? "true" : undefined })',
      '.attrs({ "aria-disabled": options.disabled === true ? "true" : undefined, href: options.href })',
      "attrs order"
    );
  }

  if (name === "select.ts") {
    result = fix(
      result,
      "const triggerSizes",
      "const ignorePointerEvent = (_payload: Html.PointerPayload): undefined =>\n  undefined;\n\nconst triggerSizes",
      "ignorePointerEvent setup"
    );
    result = fix(
      result,
      "() => undefined",
      "ignorePointerEvent",
      "ignorePointerEvent use"
    );
  }

  if (name === "combobox.ts") {
    result = fix(
      result,
      /import type \{ Combobox \} from "effect\/ui\/kit";?/gu,
      'import type { Combobox } from "effect/ui/kit";\nimport { ChevronDown, ChevronsUpDown, Search, X } from "lucide";',
      "lucide import"
    );
    result = fix(
      result,
      /import \{ cn \} from "\.\/cn\.ts";?/gu,
      'import { cn } from "./cn.ts";\nimport { LucideIcon } from "../lucide-icon.ts";',
      "LucideIcon import"
    );
    result = fix(
      result,
      /const icon = <Msg>\(h: Html\.H<Msg>, path: string\) =>[\s\S]*?\.children\(h\.el\("path"\)\.attr\("d", path\)\);?/gu,
      "",
      "icon helper removal"
    );
    result = fix(
      result,
      'icon(h, "M18 6L6 18M6 6l12 12")',
      "LucideIcon(h, X)",
      "X icon"
    );
    result = fix(
      result,
      'icon(h, "M6 9l6 6 6-6")',
      "LucideIcon(h, ChevronDown)",
      "chevron-down icon"
    );
    result = fix(
      result,
      'icon(h, "M7 15l5 5 5-5M7 9l5-5 5 5")',
      "LucideIcon(h, ChevronsUpDown)",
      "chevrons-up-down icon"
    );
    result = fix(
      result,
      'icon(h, "M21 21l-4.3-4.3M11 18a7 7 0 100-14 7 7 0 000 14z")',
      "LucideIcon(h, Search)",
      "search icon"
    );
  }

  if (name === "autocomplete.ts") {
    result = fix(
      result,
      /import type \{ Autocomplete \} from "effect\/ui\/kit";?/gu,
      'import type { Autocomplete } from "effect/ui/kit";\nimport { ChevronDown, Search, X } from "lucide";',
      "lucide import"
    );
    result = fix(
      result,
      /import \{ cn \} from "\.\/cn\.ts";?/gu,
      'import { cn } from "./cn.ts";\nimport { LucideIcon } from "../lucide-icon.ts";',
      "LucideIcon import"
    );
    result = fix(
      result,
      /const icon = <Msg>\(h: Html\.H<Msg>, path: string\) =>[\s\S]*?\.children\(h\.el\("path"\)\.attr\("d", path\)\);?/gu,
      "",
      "icon helper removal"
    );
    result = fix(
      result,
      'icon(h, "M18 6L6 18M6 6l12 12")',
      "LucideIcon(h, X)",
      "X icon"
    );
    result = fix(
      result,
      'icon(h, "M6 9l6 6 6-6")',
      "LucideIcon(h, ChevronDown)",
      "chevron-down icon"
    );
    result = fix(
      result,
      'icon(h, "M21 21l-4.3-4.3M11 18a7 7 0 100-14 7 7 0 000 14z")',
      "LucideIcon(h, Search)",
      "search icon"
    );
  }

  if (name === "calendar.ts") {
    result = fix(
      result,
      /import type \{ Calendar \} from "effect\/ui\/kit";?/gu,
      'import type { Calendar } from "effect/ui/kit";\nimport { ChevronLeft, ChevronRight } from "lucide";',
      "lucide import"
    );
    result = fix(
      result,
      /import \{ cn \} from "\.\/cn\.ts";?/gu,
      'import { cn } from "./cn.ts";\nimport { LucideIcon } from "../lucide-icon.ts";',
      "LucideIcon import"
    );
    result = fix(
      result,
      /const Chevron = <Msg>\(h: Html\.H<Msg>, d: string\) =>[\s\S]*?\.children\(h\.el\("path"\)\.attr\("d", d\)\);?/gu,
      "",
      "chevron helper removal"
    );
    result = fix(
      result,
      'Chevron(h, "M15 6l-6 6 6 6")',
      "LucideIcon(h, ChevronLeft)",
      "chevron-left icon"
    );
    result = fix(
      result,
      'Chevron(h, "M9 6l6 6-6 6")',
      "LucideIcon(h, ChevronRight)",
      "chevron-right icon"
    );
    result = fix(
      result,
      "border-separate border-spacing-x-0 border-spacing-y-0.5",
      "block w-full",
      "table class"
    );
    result = fix(
      result,
      '"p-0 text-center"',
      '"flex items-center justify-center p-0"',
      "cell class"
    );
    result = fix(
      result,
      "h-6 w-8 p-0 text-xs font-normal text-muted-foreground",
      "h-6 p-0 text-center text-xs font-normal text-muted-foreground",
      "weekday class"
    );
    result = fix(
      result,
      "h.th.class(",
      'h.th.attr("role", "columnheader").class(',
      "th role"
    );
    result = fix(
      result,
      "h.thead(",
      'h.thead.class("block").attr("role", "rowgroup").children(',
      "thead layout"
    );
    result = fix(
      result,
      "h.tbody(",
      'h.tbody.class("block").attr("role", "rowgroup").children(',
      "tbody layout"
    );
    result = fix(
      result,
      "h.tr(",
      'h.tr.class("grid grid-cols-7").attr("role", "row").children(',
      "tr layout"
    );
    result = fix(
      result,
      "\n    readonly unavailable?: ((date: DateTime.Utc) => boolean) | undefined",
      "",
      "unavailable option removal"
    );
    result = fix(
      result,
      "\n                unavailable: options.unavailable?.(date)",
      "",
      "unavailable day prop removal"
    );
  }

  if (name === "range-calendar.ts") {
    result = fix(
      result,
      '"p-0 text-center has-data-[in-range]:bg-brand-wash',
      '"flex items-center justify-center p-0 text-center has-data-[in-range]:bg-brand-wash',
      "cell class"
    );
    result = fix(
      result,
      'import type { DateTime } from "effect"\n',
      "",
      "DateTime import removal"
    );
    result = fix(
      result,
      "\n    readonly unavailable?: ((date: DateTime.Utc) => boolean) | undefined",
      "",
      "unavailable option removal"
    );
  }

  if (name === "date-picker.ts") {
    result = fix(
      result,
      'import type { DateTime } from "effect"\n',
      "",
      "DateTime import removal"
    );
    result = fix(
      result,
      "\n    readonly unavailable?: ((date: DateTime.Utc) => boolean) | undefined",
      "",
      "unavailable option removal"
    );
    result = fix(
      result,
      "CalendarGrid(h, datePicker, { unavailable: options.unavailable })",
      "CalendarGrid(h, datePicker)",
      "CalendarGrid unavailable removal"
    );
  }

  if (name === "card.ts") {
    result = fix(
      result,
      "h.h3.class(",
      "h.h2.class(",
      "card title heading level"
    );
    result = fix(
      result,
      'default: "border bg-card shadow-sm"',
      'default: "bg-card"',
      "borderless default card"
    );
    result = fix(
      result,
      'muted: "border border-transparent bg-muted"',
      'muted: "bg-muted"',
      "borderless muted card"
    );
  }

  if (name === "tabs.ts") {
    result = fix(
      result,
      "const lists",
      "const ignorePointerEvent = (_payload: Html.PointerPayload): undefined =>\n  undefined;\n\nconst lists",
      "ignorePointerEvent setup"
    );
    result = fix(
      result,
      "() => undefined",
      "ignorePointerEvent",
      "ignorePointerEvent use"
    );
  }

  return result;
};

const transformSource = (name: string, content: string): string =>
  applyLocalFixes(
    name,
    stripComments(content)
      .replaceAll(/#ui\/(?<name>[\w-]+)/gu, "./$<name>.ts")
      .replaceAll("#lib/cn", "./cn.ts")
  );

const hashesFor = (items: readonly RegistryItem[]): Record<string, string> => {
  const entries: [string, string][] = [];

  for (const item of items) {
    entries.push([item.name, digest(JSON.stringify(item))]);

    for (const file of item.files) {
      entries.push([`${item.name}/${file.path}`, digest(file.content)]);
    }
  }

  return Object.fromEntries(entries);
};

const fetchLiveItems = async (): Promise<readonly RegistryItem[]> => {
  const index = await decodeJson(
    `${origin}/registry.json`,
    Schema.Struct({
      items: Schema.Array(Schema.Struct({ name: Schema.String })),
    })
  );

  return await Promise.all(
    index.items.map(({ name }) =>
      decodeJson(`${origin}/${name}.json`, RegistryItemSchema)
    )
  );
};

const readSnapshot = async (): Promise<Snapshot | undefined> => {
  if (!(await Bun.file(snapshotPath).exists())) {
    return undefined;
  }

  const text = await Bun.file(snapshotPath).text();

  const decoded = Schema.decodeExit(Schema.fromJsonString(SnapshotSchema))(
    text
  );

  if (Exit.isFailure(decoded)) {
    throw new Error("scripts/effectcn-snapshot.json: unexpected snapshot");
  }

  return decoded.value;
};

const writeSnapshot = async (snapshot: Snapshot): Promise<void> => {
  await Bun.write(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`);
};

let snapshot = await readSnapshot();

if (update && offline) {
  throw new Error(
    "effectcn-import: --update needs the network; drop --offline and --check"
  );
}

if (offline) {
  if (snapshot === undefined) {
    throw new Error(
      "effectcn-import: --offline and --check need the pinned scripts/effectcn-snapshot.json"
    );
  }
} else {
  const liveItems = await fetchLiveItems();

  const liveHashes = hashesFor(liveItems);

  if (update || snapshot === undefined) {
    snapshot = {
      fetched: new Date().toISOString().slice(0, 10),
      githubHead: "d5a89cac60962fd95c38fc84bf07d4fc471b243c",
      hashes: liveHashes,
      items: liveItems,
      note: "The published registry contains 18 items absent from this GitHub HEAD: alert, badge, breadcrumb, button-group, card, empty, kbd, pagination, rating, skeleton, spinner, stepper, swipe, table, textarea, time-field, timeline, virtual-grid.",
      source: `${origin}/registry.json`,
    };
    await writeSnapshot(snapshot);
  } else {
    const names = new Set([
      ...Object.keys(snapshot.hashes),
      ...Object.keys(liveHashes),
    ]);

    for (const name of [...names].toSorted()) {
      if (snapshot.hashes[name] !== liveHashes[name]) {
        console.log(`upstream drift: ${name}`);
      }
    }
  }
}

if (snapshot === undefined) {
  throw new Error("effectcn-import: missing pinned snapshot");
}

const exportNames = (content: string) => {
  const values = [
    ...content.matchAll(/^export (?:const|function|class) (?<name>\w+)/gmu),
    ...content.matchAll(/^export \{ \w+ as (?<name>\w+) \}/gmu),
  ].map((match) => match.groups?.name ?? "");

  const types = [
    ...content.matchAll(/^export (?:type|interface) (?<name>\w+)/gmu),
  ].map((match) => match.groups?.name ?? "");

  return {
    types: [...new Set(types)].toSorted(),
    values: [...new Set(values)].toSorted(),
  };
};

try {
  const entries = snapshot.items.flatMap((item) =>
    item.files
      .filter((file) => file.path.endsWith(".ts"))
      .map((file) => {
        const name =
          file.path === "lib/cn.ts" ? "cn.ts" : file.path.replace(/^ui\//u, "");

        return { content: transformSource(name, file.content), name };
      })
  );

  const indexLines = [...entries]
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .flatMap(({ content, name }) => {
      const { types, values } = exportNames(content);
      const lines: string[] = [];

      if (values.length > 0) {
        lines.push(`export { ${values.join(", ")} } from "./${name}";`);
      }

      if (types.length > 0) {
        lines.push(`export type { ${types.join(", ")} } from "./${name}";`);
      }

      return lines;
    });

  await Promise.all([
    ...entries.map(async ({ content, name }) => {
      const target = path.resolve(outUiDirectory, name);

      await mkdir(path.dirname(target), { recursive: true });
      await Bun.write(target, content);
    }),
    Bun.write(
      path.resolve(outUiDirectory, "index.ts"),
      `${indexLines.join("\n")}\n`
    ),
  ]);

  interface CssBlock {
    readonly [key: string]: string | CssBlock;
  }

  const CssBlockSchema: Schema.Codec<CssBlock> = Schema.suspend(() =>
    Schema.Record(Schema.String, Schema.Union([Schema.String, CssBlockSchema]))
  );

  const renderCssBlock = (
    selector: string,
    block: CssBlock,
    depth: number
  ): string => {
    const indent = "  ".repeat(depth);

    const comment =
      selector === "[popover], dialog"
        ? `${indent}/* The kit shows popups with the Popover API. Clear the browser's defaults so the classes decide. */\n`
        : "";

    const lines = [`${comment}${indent}${selector} {`];

    for (const [key, entry] of Object.entries(block)) {
      // oxlint-disable-next-line anti-slop/no-runtime-typeof -- CssBlock is schema-parsed; typeof discriminates a declaration from a nested block.
      if (typeof entry === "string") {
        lines.push(`${indent}  ${key}: ${entry};`);
      } else {
        lines.push(renderCssBlock(key, entry, depth + 1));
      }
    }

    lines.push(`${indent}}`);

    return lines.join("\n");
  };

  const renderBaseLayer = (base: RegistryItem): string => {
    const layer = base.css?.["@layer base"];

    if (layer === undefined) {
      throw new Error("effectcn base item is missing its @layer base");
    }

    return `${renderCssBlock("@layer base", Schema.decodeUnknownSync(CssBlockSchema)(layer), 0)}\n`;
  };

  const base = snapshot.items.find((item) => item.name === "base");

  if (base === undefined) {
    throw new Error("effectcn snapshot has no base item");
  }

  const tokensSource = base.files.find(
    (file) => file.path === "styles/tokens.css"
  )?.content;

  const themesSource = base.files.find(
    (file) => file.path === "styles/themes.css"
  )?.content;

  if (tokensSource === undefined || themesSource === undefined) {
    throw new Error("effectcn base item is missing its stylesheets");
  }

  const effectTokens = replaceAllChecked(
    replaceAllChecked(
      tokensSource,
      ':root,\n[data-theme="effect"] {',
      '[data-theme="effect"] {',
      'local fix "tokens :root selector" in styles/tokens.css'
    ),
    '[data-theme="effect"].dark,\n:root.dark:not([data-theme]),\n.dark [data-theme="effect"]:not(.dark, .light) {',
    '[data-theme="effect"].dark,\n.dark [data-theme="effect"]:not(.dark, .light) {',
    'local fix "tokens dark selector" in styles/tokens.css'
  );

  const currentTokens = await Bun.file(tokensPath).text();

  const regionStart = "/* effectcn-import:start */";

  const regionEnd = "/* effectcn-import:end */";

  const startIndex = currentTokens.indexOf(regionStart);

  const endIndex = currentTokens.indexOf(regionEnd);

  const handTokens =
    startIndex !== -1 && endIndex > startIndex
      ? currentTokens.slice(0, startIndex) +
        currentTokens.slice(endIndex + regionEnd.length)
      : currentTokens;

  const themeEntries = Object.entries(base.cssVars?.theme ?? {}).filter(
    ([key]) => !handTokens.includes(`--${key}:`)
  );

  const themeLines = themeEntries
    .map(([key, value]) => `  --${key}: ${value};`)
    .join("\n");

  const popoverForegroundLine = themeEntries.some(
    ([key]) => key === "--color-popover-foreground"
  )
    ? ""
    : "\n  --color-popover-foreground: var(--popover-foreground);";

  const region = `${regionStart}\n${effectTokens}\n${themesSource}\n@theme inline {\n${themeLines}${popoverForegroundLine}\n}\n\n@theme {\n  --animate-indeterminate: indeterminate 1.4s ease-in-out infinite;\n}\n\n@keyframes indeterminate {\n  from {\n    transform: translateX(-100%);\n  }\n\n  to {\n    transform: translateX(350%);\n  }\n}\n${regionEnd}`;

  const mergedTokens = handTokens.includes(regionStart)
    ? handTokens
    : `${handTokens.trimEnd()}\n\n${region}\n`;

  await Bun.write(
    outTokensPath,
    startIndex !== -1 && endIndex > startIndex
      ? currentTokens.slice(0, startIndex) +
          region +
          currentTokens.slice(endIndex + regionEnd.length)
      : mergedTokens
  );

  await Bun.write(
    outBaseCssPath,
    `/* Generated by scripts/effectcn-import.ts from the pinned effectcn snapshot. Do not edit by hand. */\n\n${renderBaseLayer(base)}`
  );

  await runStep(process.execPath, ["fmt", "--no-script", baseCssTarget]);

  const lintBin = path.resolve(root, "node_modules/.bin/oxlint");

  try {
    await runStep(lintBin, ["--fix", effectcnTarget]);
  } catch {
    console.log("effectcn import: first lint pass applied fixes");
  }

  await runStep(lintBin, ["--fix", "--quiet", effectcnTarget]).catch(() => {
    console.log("effectcn import: second lint pass applied fixes");
  });

  await runStep(lintBin, ["--fix", effectcnTarget]);

  await runStep(process.execPath, [
    "fmt",
    "--no-script",
    effectcnTarget,
    tokensTarget,
    baseCssTarget,
    ...(update ? ["scripts/effectcn-snapshot.json"] : []),
  ]);

  if (checkDirectory === undefined) {
    console.log(`effectcn import complete: ${snapshot.items.length} items`);
  } else {
    const generated: ReadonlyMap<string, string> = new Map([
      ...entries.map(
        ({ name }) =>
          [
            path.relative(root, path.resolve(uiDirectory, name)),
            path.resolve(outUiDirectory, name),
          ] as const
      ),
      [
        path.relative(root, path.resolve(uiDirectory, "index.ts")),
        path.resolve(outUiDirectory, "index.ts"),
      ] as const,
      [path.relative(root, tokensPath), outTokensPath] as const,
      [path.relative(root, baseCssPath), outBaseCssPath] as const,
    ]);

    const comparisons = await Promise.all(
      [...generated].map(async ([committedPath, generatedPath]) => {
        const generatedText = await Bun.file(generatedPath).text();

        const committedFile = Bun.file(path.resolve(root, committedPath));

        const committedText = (await committedFile.exists())
          ? await committedFile.text()
          : undefined;

        return committedText === generatedText ? undefined : committedPath;
      })
    );

    const drifted = comparisons.filter(
      (entry): entry is string => entry !== undefined
    );

    if (drifted.length > 0) {
      throw new Error(
        `effectcn-import: --check found drift in ${drifted.length} file(s); rerun bun scripts/effectcn-import.ts to regenerate:\n${drifted.toSorted().join("\n")}`
      );
    }

    console.log(
      "effectcn import check passed: committed files match the pinned snapshot"
    );
  }
} finally {
  if (checkDirectory !== undefined) {
    await rm(checkDirectory, { force: true, recursive: true });
  }
}
