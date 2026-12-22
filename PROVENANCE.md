# PROVENANCE

ns-effect-ui bans comments in code (see AGENTS.md). Credit for borrowed code lives here instead.

| Code | Origin | Notes |
| --- | --- | --- |
| `oxlint.config.ts`, `oxfmt.config.ts`, the Effect diagnostics map in `tsconfig.base.json` | [rat-stack](https://github.com/joelhooks/rat-stack) `oxlint.config.ts`, `oxfmt.config.ts`, `tsconfig.base.json` (MIT) | Trimmed to the rules that apply to a single-package Bun repo. The `xstate-effect` plugin and rule are dropped because this repo has no XState. |
| `scripts/oxlint-plugin-no-comments.ts`, `scripts/oxlint-plugin-patterns.ts` (`acquire-release-constructs-in-acquire-body`, `no-module-level-mutable-state` only) | rat-stack `scripts/` (MIT) | Copied; unused rules removed. |
| `scripts/oxlint-plugin-effect-tests.ts` | [t3code](https://github.com/pingdotgg/t3code) `oxlint-plugin-t3code/rules/no-manual-effect-runtime-in-tests.ts`, via rat-stack | Adapted. |
| `tools/oxlint/anti-slop/` | [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) at `c44ef22`, MIT, via rat-stack | Vendored and owned; see `UPSTREAM.md` there. Its files keep upstream's comments. |
| `.agents/skills/effect-ts/` | [Effect-TS/skills](https://github.com/Effect-TS/skills) `skills/effect-ts/SKILL.md` at `155c50c`, MIT | Copied unchanged with its license. Update by recopying from upstream. |
| `.agents/skills/feature-sliced-design/` | [feature-sliced/skills](https://github.com/feature-sliced/skills) `feature-sliced-design/` at `5e95aae`, MIT (stated in the upstream README, kept as `UPSTREAM-README.md`) | Copied unchanged. Update by recopying from upstream. |
| `.agents/skills/ns-*/` | [NativeScript/skills](https://github.com/NativeScript/skills) `skills/<topic>/ns-*` at `2da8dad`, Apache-2.0 | 15 of 37 skills copied unchanged, each with the license. Skipped skills cover XML, Observable, ListView, Frame navigation and widgets, which this repo does not use. Update by recopying from upstream. |
| `.agents/skills/masonkit/references/` | [triniwiz/nativescript-mason](https://github.com/triniwiz/nativescript-mason) `docs/{guide,styling,elements,platforms}` at `a94868aa9b0e` (tag `1.0.0-rc.8`), Apache-2.0 | The version this repo pins. Copied unchanged with the license. `SKILL.md` is ours, since upstream ships no agent skill. Update with the pinned version. |
