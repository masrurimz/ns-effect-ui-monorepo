# AGENTS.md

## Platform order

The product ships on the web first. Native phones come later. Desktop apps are frozen.

| Platform | Work to do now |
| --- | --- |
| Web | Build and prove every feature here, at phone, tablet and desktop widths. |
| Android, iOS | Keep them building. Feature and polish work waits for the native release. "Which platforms to prove" in `.agents/skills/verify/SKILL.md` says when to build and run them. |
| Linux, macOS, Windows | Frozen. Keep `apps/linux`, `apps/macos`, `apps/windows` and `packages/ui-nativescript-desktop` passing `bun run check`, and write no other code for them. A shared app change may shift how they look, and that is accepted. Desktop users get the web app. |

- A request that names a platform overrides this order.
- Prefer CSS that MasonKit supports. When an unsupported feature makes the web clearly better, use it and add a `Native gap:` line to the PR body that names the feature and the screen. The device pass collects those lines.

## Layout

- `packages/shared-app/` holds the shared Effect UI app. It has no host code.
- `packages/shared-app/src` follows Feature-Sliced Design: `app/` (root component), `pages/<route>/` (one slice per screen), `features/<use-case>/` (only once two pages reuse an action), `shared/{api,auth,device,lib,ui}/` (no product rules). Imports go down only (`app → pages → features → shared`), slices import other slices only through their `index.ts`, pages never import pages, and only `app/` imports `pages/`. A folder in `pages/` or `features/` without `index.ts` is a navigation group and holds only slices. Steiger and `scripts/slices.test.ts` enforce this.
- Server packages put each feature in its own folder: `domain/src/<feature>/`, `contracts/src/<feature>/`, `db/src/<feature>/`, `apps/api/src/<feature>/`. Cross-feature code stays at the package root.
- `packages/db/src/reorgs/` (dated edges, change events, `list_due_reorg_tenants`) and `packages/db/src/capabilities/` (`org_capabilities`) are opt-in. Delete those two folders and their migrations to drop dated reorg history and module capability tables. Agents, delegations, and approvals stay core in `packages/db/src/access/`.
- File names are kebab-case everywhere, enforced by `unicorn/filename-case`. Exported symbols keep PascalCase (`tasks-page.ts` exports `TasksPage`).
- `apps/web`, `apps/mobile`, `apps/linux`, `apps/macos` and `apps/windows` hold host entry points only. Desktop apps mount the shared app.
- `packages/access` holds the pure authorization core: model, scopes, conditions, compiler, decision, scope filter, AuthZEN schemas, and the `Access` types.
- `packages/domain` holds the app model, role table, and forbids.
- `packages/identity` provides Better Auth. `apps/api` serves the API over HTTP.
- `packages/ui-nativescript/` and `packages/ui-nativescript-desktop/` are vendored upstream code. See their `VENDORED.md`. Never edit them. Never import them outside the apps that need them.
- `scripts/` holds two small oxlint plugins, the repo rule tests, and the Android bench. `tools/oxlint/anti-slop/` holds five vendored Effect lint rules that no package ships. See `PROVENANCE.md`.

## Dependency rule

- `packages/shared-app` may import `effect`, `@effect/ui` packages, `@ns-effect-ui/domain`, `@ns-effect-ui/access`, and `@ns-effect-ui/contracts`. It may not import `@ns-effect-ui/db`, `@ns-effect-ui/identity`, `@ns-effect-ui/api`, host packages, `node:` builtins, or app code.
- Host apps import `packages/shared-app` and the vendored UI packages. They may not import each other.
- Fix violations in code. Do not weaken a rule to make a violation pass.
- `packages/access` has no internal package dependencies. `packages/domain` depends only on `packages/access` for internal package dependencies. `packages/contracts` and `packages/db` depend only on `packages/domain` for internal package dependencies. Packages never depend on apps.
- `bun run dev` starts the API and the web app. Backend commands are `bun run dev:api`, `bun run db:migrate`, and `bun run test:db`.

## Tooling

- Use Bun only. Run `bun install`. Run `bun <file>`. Never run `npm install` or `pnpm install`.
- Before you edit `packages/{access,domain}`, `apps/api/src/access` or `packages/db/src/access`, read `mise exec -- ael contract <file>`. After, run `mise exec -- ael check`; "AEL contracts" in `.agents/skills/verify/SKILL.md` says what to do when it fails.
- Run one check command: `bun run check`. It runs lint, format, typecheck, formal specs, and tests.
- Before you write or change a test, a TLA+ model or a browser journey, or claim a change works, follow `.agents/skills/verify/SKILL.md`. It is the only testing guide. The default proof for a normal change is lint, types, the tests of the changed code and one look at the screen. A full proof (`bun run proof`, which also writes the PR proof report) is only for sign-in, permission or data changes.
- Before you write Effect code, follow `.agents/skills/effect-ts/SKILL.md` (the official Effect-TS skill). It sends you to `node_modules/effect/AGENTS.md`, which covers `effect/ui` too, and to the runnable examples in `node_modules/effect/ai-docs/src/`. Trust the installed version over memory: Effect 3 APIs do not exist here.
- Before you place or move code in `packages/shared-app/src`, follow `.agents/skills/feature-sliced-design/SKILL.md` (the official FSD v2.1 skill). Where it conflicts with the Layout rules above, the Layout rules win: no `entities/` (that is `packages/domain`), no `widgets/`, kebab-case file names.
- Before you touch host code under `apps/mobile`, `apps/linux`, `apps/macos`, `apps/windows` or `packages/ui-nativescript*`, check the `.agents/skills/ns-*` skills (official NativeScript skills) for that topic: insets, safe areas, keyboard, CSS support, animations, web globals, error policy, tracing. They assume plain NativeScript views. In this repo, views come from `Html.component` through MasonHost, so apply only the platform facts.
- Before you write styles in `packages/shared-app` or touch `MasonHost`, follow `.agents/skills/masonkit/SKILL.md`. Every device renders the shared app through MasonKit, so a CSS feature it lacks breaks the phone apps while the web build still looks right. Where that skill rules out web-only CSS, the Platform order rules win.
- Pure logic stays plain functions over Schema types. IO goes through `Context.Service` with a `layer` and `layerTest`. Boundaries decode with `Schema`. Errors are `Schema.TaggedError`.

## Fence

- Use official presets first. Write a rule of our own only when no maintained package catches the mistake, and prove a new rule on a planted mistake.
- Lint runs `oxlint` with the Ultracite `core`, `anti-slop` and `landmines` presets, plus the local rules in `scripts/` and `tools/oxlint/anti-slop/effect/`. It then runs Steiger on the shared app, and Knip, which fails on unused files, exports and dependencies. `postinstall` patches `tsc` with `@effect/tsgo`, so Effect diagnostics fail the typecheck.
- Source files hold at most 500 lines, not counting blanks and comments. Files already over that keep a cap in `scripts/line-caps.ts`, and `scripts/line-caps.test.ts` fails when a capped file is gone, fits under 500, or has shrunk more than 25 lines below its cap.
- A component model holds at most 12 fields (`views/max-model-fields`). Move extra state into a child component's Model, or a provider hosted with `Component.provide`.
- Types extend `@tsconfig/strictest` and every rule in the official Effect `strict` and `effect-native` presets through `tsconfig.effect.json`. `scripts/effect-presets.test.ts` fails when an upgrade adds a rule we do not enforce. `scripts/` and `packages/verify` are plain Bun tools, so `tsconfig.tools.json` gives them `strict` only. Vendored packages extend `tsconfig.base.json` only.
- UI follows the effectcn kit. The kit is every file directly in `shared/ui/`, imported as `#ui/button`. Our composed pieces live in `shared/ui/blocks/`. The `dahaleez-oxlint-config` design rules fail a raw `h.button`, a colour or shape passed as `class`, and an unknown class.
  - Pass `class` as an option, for layout only. A new look is a new `variant` or `size` in the kit file.
  - Add or update a component with `bunx shadcn add @effectcn/<name> --diff` in `packages/shared-app`. Kit files skip the `effect-native` rules, so they stay close to upstream.
  - The app's colours, overlay corners, scrim, shadow and motion are tokens in `src/styles/app-theme.css`. It is the `app` theme and loads last. `tailwind.css`, `tokens.css` and `themes.css` belong to the CLI. The brand colour is `appHue` in `scripts/palette.ts`, which writes `src/styles/palettes.css`. The app menu (sidebar, phone bar, menu sheet and search) is the one tree in `src/app/navigation/spaces.ts`; no other file lists pages.
- `ael` pins the security proof files, so agents must not restyle them. `tsconfig.effect.json` and `oxlint.config.ts` exempt the pinned files, listed by path, from the style rules they do not meet. Remove an exemption only when a reviewer approves a change to that proof.
- `packages/access/src/grants.ts` keeps `JSON.stringify` for the grants version. The delegation model runs that file, and a Schema encoder holds a cache that the model counts as new states, so the check never ends.
- Skipped rules: `jsdoc/require-param-description` and `jsdoc/require-returns-description` (this repo does not use JSDoc), `unicorn/throw-new-error` (the repo throws typed errors and `Error` literals), `typescript/promise-function-async` (it contradicts the Effect `asyncFunction` diagnostic for `Effect.tryPromise` thunks), `unicorn/no-array-method-this-argument` (it reads `Arr.map(list, fn)` as a native `map` with a `thisArg`), `anti-slop/no-shape-in-symbol-names` (Canvas APIs use the word), `landmines/no-explicit-return-types` (exported APIs here state their Effect types), `landmines/colocated-tests` and `landmines/test-dir-only-cross-functional` (each package keeps its tests in `test/`, where the security proofs are pinned), and `noPropertyAccessFromIndexSignature` (it fires inside vendored source that apps compile).
- The gate must report zero violations. A disable directive needs a `-- reason`, which `scripts/lint-exceptions.test.ts` checks, and a line in the PR report. An unused directive is an error.
