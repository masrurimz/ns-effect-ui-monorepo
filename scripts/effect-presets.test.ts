import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import effectNative from "@effect/tsgo/oxlint-presets/effect-native.json";
import strict from "@effect/tsgo/oxlint-presets/strict.json";
import { expect, it } from "@effect/vitest";
import { Schema } from "effect";

const root = fileURLToPath(new URL("../", import.meta.url));

const ConfigSchema = Schema.fromJsonString(
  Schema.Struct({
    compilerOptions: Schema.Struct({
      plugins: Schema.Array(
        Schema.Struct({
          diagnosticSeverity: Schema.Record(Schema.String, Schema.String),
        })
      ),
    }),
  })
);

const normalized = (rule: string): string =>
  rule.replace("effecttsgo/", "").replaceAll("-", "").toLowerCase();

const enforcedRules = (file: string): ReadonlySet<string> => {
  const { compilerOptions } = Schema.decodeSync(ConfigSchema)(
    readFileSync(`${root}${file}`, "utf-8")
  );

  return new Set(
    compilerOptions.plugins.flatMap(({ diagnosticSeverity }) =>
      Object.entries(diagnosticSeverity).flatMap(([rule, severity]) =>
        severity === "error" ? [normalized(rule)] : []
      )
    )
  );
};

const missingRules = (
  file: string,
  presets: readonly { readonly rules: object }[]
): readonly string[] => {
  const enforced = enforcedRules(file);

  return presets
    .flatMap(({ rules }) => Object.keys(rules))
    .filter((rule) => !enforced.has(normalized(rule)));
};

it("app code enforces every rule in the official Effect presets", () => {
  expect(missingRules("tsconfig.effect.json", [strict, effectNative])).toEqual(
    []
  );
});

it("command line tools enforce every rule in the strict preset", () => {
  expect(missingRules("tsconfig.tools.json", [strict])).toEqual([]);
});
