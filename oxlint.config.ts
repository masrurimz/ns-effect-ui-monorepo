import { design } from "dahaleez-oxlint-config/design";
import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import landmines from "ultracite/oxlint/landmines";

import { kitContracts, kitOptionsIndex } from "./scripts/kit-contracts.ts";
import { lineCaps, modelFieldCaps } from "./scripts/line-caps.ts";

export default defineConfig({
  extends: [
    core,
    antiSlop,
    landmines,
    design({
      components: kitContracts,
      files: ["packages/shared-app/src/**"],
      styles: {
        allowDynamicProperties: [
          "backgroundColor",
          "bottom",
          "height",
          "marginBottom",
          "marginLeft",
          "paddingBottom",
          "paddingTop",
          "width",
        ],
      },
      tokens: { theme: "apps/web/src/main.css" },
    }),
  ],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    "node_modules/**",
    "packages/ui-nativescript/**",
    "packages/ui-nativescript-desktop/**",
    "apps/*/dist/**",
    "apps/mobile/platforms/**",
    "**/App_Resources/**",
    "tools/oxlint/anti-slop/**",
    "packages/shared-app/src/shared/ui/*.ts",
    "packages/shared-app/src/shared/lib/cn.ts",
  ],
  jsPlugins: [
    "./scripts/oxlint-plugin-effect-tests.ts",
    "./scripts/oxlint-plugin-views.ts",
    {
      name: "rat-stack-patterns",
      specifier: "./scripts/oxlint-plugin-patterns.ts",
    },
    ...(landmines.jsPlugins ?? []),
    { name: "oracle", specifier: "@tanstack/eslint-plugin-oracles" },
    {
      name: "anti-slop-effect",
      specifier: "./tools/oxlint/anti-slop/effect/index.ts",
    },
  ],
  options: {
    reportUnusedDisableDirectives: "error",
    typeAware: true,
  },
  overrides: [
    {
      files: [
        "**/*.{test,spec,test-d,spec-d}.{ts,tsx,mts,cts}",
        "**/__tests__/**/*.{ts,tsx,mts,cts}",
      ],
      rules: { "max-lines": "off" },
    },
    ...Object.entries(lineCaps).map(([file, max]) => ({
      files: [file],
      rules: {
        "max-lines": [
          "error",
          { max, skipBlankLines: true, skipComments: true },
        ] as const,
      },
    })),
    ...Object.entries(modelFieldCaps).map(([file, max]) => ({
      files: [file],
      rules: { "views/max-model-fields": ["error", max] as const },
    })),
    {
      files: [
        "**/*.{test,spec,test-d,spec-d}.{mts,cts,mjs,cjs}",
        "**/__tests__/**/*.{mts,cts,mjs,cjs}",
      ],
      rules: {
        "no-empty-function": "error",
        "promise/prefer-await-to-then": "error",
      },
    },
    {
      files: [
        "apps/api/test/access/access-live.test.ts",
        "packages/access/test/access.test.ts",
      ],
      rules: { "landmines/no-conditional-expect": "off" },
    },
    {
      files: ["**/*.oracle.test.ts"],
      rules: {
        "oracle/no-disabled": "error",
        "oracle/no-unit-test": "error",
        "oracle/oracle-property-only": "error",
        "oracle/owns": "error",
        "oracle/pure-model": "error",
        "oracle/replayable-seed": "error",
      },
    },
  ],
  settings: { effectOptionsIndex: kitOptionsIndex },
  rules: {
    "anti-slop-effect/no-manual-effect-error-tag": "error",
    "anti-slop-effect/no-manual-tag-comparison": "error",
    "anti-slop-effect/no-manual-tagged-construction": "error",
    "anti-slop-effect/no-service-constructor-imports": "error",
    "anti-slop-effect/prefer-effect-match": "error",
    "anti-slop/no-shape-in-symbol-names": "off",
    "effect-tests/no-manual-effect-runtime-in-tests": "error",
    "jsdoc/check-tag-names": [
      "error",
      { definedTags: ["effect-leakable-service"] },
    ],
    "jsdoc/require-param-description": "off",
    "jsdoc/require-returns-description": "off",
    "landmines/colocated-tests": "off",
    "landmines/no-explicit-return-types": "off",
    "landmines/test-dir-only-cross-functional": "off",
    "max-lines": [
      "error",
      { max: 500, skipBlankLines: true, skipComments: true },
    ],
    "oxc/no-accumulating-spread": "error",
    "rat-stack-patterns/acquire-release-constructs-in-acquire-body": "error",
    "rat-stack-patterns/no-module-level-mutable-state": "error",
    "typescript/promise-function-async": "off",
    "unicorn/filename-case": ["error", { case: "kebabCase" }],
    "unicorn/no-array-method-this-argument": "off",
    "unicorn/throw-new-error": "off",
    "views/max-model-fields": ["error", 12],
    "views/match-query-result": "error",
  },
});
