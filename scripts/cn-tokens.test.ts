import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";

import { cn } from "../packages/shared-app/src/shared/lib/cn.ts";

const stylesDir = path.resolve(
  import.meta.dirname,
  "../packages/shared-app/src/styles"
);

const themeCss = ["tailwind.css", "app-theme.css"]
  .map((file) => readFileSync(path.join(stylesDir, file), "utf-8"))
  .join("\n");

const themeBlocks = [
  ...themeCss.matchAll(/^@theme[^{]*\{(?<body>.*?)^\}/gmsu),
].map((match) => match.groups?.body ?? "");

const tokens = Arr.dedupe(
  themeBlocks.flatMap((body) =>
    [...body.matchAll(/^\s*--(?<name>[\w-]+):/gmu)].map(
      (match) => match.groups?.name ?? ""
    )
  )
);

const utilities = [
  { builtIn: "animate-none", prefix: "animate", token: "animate-" },
  {
    builtIn: "duration-100",
    prefix: "duration",
    token: "transition-duration-",
  },
  { builtIn: "ease-linear", prefix: "ease", token: "ease-" },
  { builtIn: "font-serif", prefix: "font", token: "font-" },
  {
    builtIn: "grid-cols-2",
    prefix: "grid-cols",
    token: "grid-template-columns-",
  },
  { builtIn: "rounded-full", prefix: "rounded", token: "radius-" },
  { builtIn: "shadow-none", prefix: "shadow", token: "shadow-" },
  { builtIn: "text-sm", prefix: "text", token: "text-" },
] as const;

const classesFor = (name: string) =>
  utilities.flatMap(({ builtIn, prefix, token }) =>
    name.startsWith(token) && !name.includes("--")
      ? [{ builtIn, themed: `${prefix}-${name.slice(token.length)}` }]
      : []
  );

it("lets a theme token and a built-in class replace each other", () => {
  const pairs = tokens.flatMap(classesFor);

  const kept = pairs
    .filter(
      ({ builtIn, themed }) =>
        cn(builtIn, themed) !== themed || cn(themed, builtIn) !== builtIn
    )
    .map(({ themed }) => themed);

  expect(pairs.length).toBeGreaterThan(0);
  expect(kept).toEqual([]);
});

it("keeps a theme text size next to a text colour", () => {
  expect(cn("text-title", "text-brand")).toBe("text-title text-brand");
});
