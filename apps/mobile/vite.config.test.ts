import { readFileSync } from "node:fs";
import path from "node:path";

import postcss from "postcss";
import { describe, expect, it } from "vitest";

import { nativeCssPlugins } from "./native-postcss.mts";

const appDir = import.meta.dirname;

describe("apps/mobile Mason PostCSS pipeline", () => {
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

  it("compiles the shared theme to CSS a phone can apply", async () => {
    const file = path.resolve(appDir, "src/app.css");

    const result = await postcss(nativeCssPlugins(appDir)).process(
      readFileSync(file, "utf-8"),
      { from: file }
    );

    expect(result.css).toContain("animation: page-rise-in");
    expect(result.css).not.toMatch(
      /::view-transition|animation-timeline|linear\(0,/u
    );
    expect(result.css).not.toMatch(/animation[\w-]*:[^;]*(?:var|theme)\(/u);
    expect(result.css).not.toMatch(/font-weight:[^;]*\b\d(?!00\b)\d{2}\b/u);
    expect(result.css).not.toMatch(/opacity:\s*[\d.]+%/u);
  });
});
