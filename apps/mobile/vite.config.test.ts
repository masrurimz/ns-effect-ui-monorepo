import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { MasonPostcss } from "@effect/ui-nativescript/node";
import type { AcceptedPlugin } from "postcss";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

import { nativeCssPlugins } from "./native-postcss.mts";

const appDir = import.meta.dirname;

const req = createRequire(import.meta.url);

// SAFETY: @nativescript/tailwind ships its PostCSS plugin as the CJS module itself; the pinned package has no usable type for it.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- CJS plugin export has no pin in the package types
const nsTailwind = req("@nativescript/tailwind") as AcceptedPlugin;

const transform = async (css: string) => {
  const result = await postcss([MasonPostcss.plugin({ nsTailwind })]).process(
    css,
    {
      from: undefined,
    }
  );

  return result.css;
};

describe("apps/mobile Mason PostCSS pipeline", () => {
  it("preserves px units on line-height so lengths are not treated as multipliers", async () => {
    await expect(
      transform(".a { line-height: calc(var(--spacing) * 8) }")
    ).resolves.toMatch(/line-height:\s*32px/u);
    await expect(transform(".a { line-height: 2rem }")).resolves.toMatch(
      /line-height:\s*32px/u
    );
    await expect(transform(".a { line-height: 1.25rem }")).resolves.toMatch(
      /line-height:\s*20px/u
    );
    await expect(transform(".a { line-height: 1.25 }")).resolves.toMatch(
      /line-height:\s*1\.25/u
    );
    await expect(transform(".a { line-height: 1 }")).resolves.toMatch(
      /line-height:\s*1\b/u
    );
  });

  it("resolves Tailwind utilities through the app pipeline", async () => {
    const css = `@import "tailwindcss";\n@source inline("text-2xl leading-8 leading-none gap-4 grid-cols-3");`;

    const result = await postcss(nativeCssPlugins(appDir)).process(css, {
      from: path.resolve(appDir, "src/app.css"),
    });

    expect(result.css).toMatch(/\.leading-8\s*\{[^}]*line-height:\s*32px/u);
    expect(result.css).not.toMatch(
      /\.leading-8\s*\{[^}]*line-height:\s*32\s*;/u
    );
    expect(result.css).toMatch(/\.leading-none\s*\{[^}]*line-height:\s*1\b/u);
    expect(result.css).toMatch(
      /\.gap-4\s*\{[^}]*gap:\s*calc\(var\(--spacing\) \* 4\)/u
    );
    expect(result.css).toMatch(
      /\.grid-cols-3\s*\{[^}]*grid-template-columns:\s*1fr 1fr 1fr/u
    );
  });

  it("compiles the app stylesheet without native parser errors", async () => {
    const file = path.resolve(appDir, "src/app.css");

    const result = await postcss(nativeCssPlugins(appDir)).process(
      `${readFileSync(file, "utf-8")}\n.opacity-probe { opacity: 55%; }`,
      { from: file }
    );

    const cssAst = path.join(
      path.dirname(req.resolve("@nativescript/vite")),
      "helpers/css-ast.js"
    );

    // SAFETY: the css parser @nativescript/vite bundles ships no usable type here.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- CJS parser has no pin in the types
    const cssModule = createRequire(cssAst)("css") as {
      readonly parse: (
        code: string,
        options: { readonly silent: boolean }
      ) => {
        readonly stylesheet: { readonly parsingErrors: readonly unknown[] };
      };
    };

    const parseCss = cssModule.parse;

    expect(
      parseCss(result.css, { silent: true }).stylesheet.parsingErrors
    ).toEqual([]);
    expect(result.css).toMatch(/\.opacity-probe\s*\{[^}]*opacity:\s*0\.55\b/u);
    expect(result.css).not.toMatch(/(?:^|[;{])\s*opacity:\s*[\d.]+%/u);
  });

  it("leaves no animation declaration in the phone stylesheet and keeps its theme rules", async () => {
    const file = path.resolve(appDir, "src/app.css");

    const result = await postcss(nativeCssPlugins(appDir)).process(
      readFileSync(file, "utf-8"),
      { from: file }
    );

    const cssAst = path.join(
      path.dirname(req.resolve("@nativescript/vite")),
      "helpers/css-ast.js"
    );

    // SAFETY: the css parser @nativescript/vite bundles ships no usable type here.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- CJS parser has no pin in the types
    const cssModule = createRequire(cssAst)("css") as {
      readonly parse: (
        code: string,
        options: { readonly silent: boolean }
      ) => {
        readonly stylesheet: { readonly parsingErrors: readonly unknown[] };
      };
    };

    expect(
      cssModule.parse(result.css, { silent: true }).stylesheet.parsingErrors
    ).toEqual([]);
    expect(result.css).toMatch(
      /\.bg-background\s*\{\s*background-color:\s*var\(--background\)/u
    );
    expect(result.css).toMatch(/--background:\s*#fff(?:fff)?\b/u);
    expect(result.css).not.toMatch(/[{;]\s*animation(?:-[a-z-]+)?\s*:/u);
    expect(result.css).not.toMatch(/@keyframes/u);
  });
});
