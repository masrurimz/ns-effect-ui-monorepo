# CI and Android benchmark

This guide covers the GitHub Actions builds and the Android benchmark. Use it when you push code, need a native build, or need a new `bench.json`.

## CI jobs

`ci.yml` runs on pushes and pull requests that target `main`. It holds the fast checks and the web journeys.

| Job | What it does | Artifact |
| --- | --- | --- |
| `lint` | Installs with `bun install --frozen-lockfile`, then runs `bun run lint` (oxlint and Steiger) and `bun run fmt`. | None |
| `types` | Installs with `bun install --frozen-lockfile`, which runs the `effect-tsgo patch` postinstall, then runs every workspace `check` script in parallel and type-checks `scripts/`. | None |
| `ael` | Installs only the `ael` CLI that `mise.toml` pins, then runs `ael check --strict` against `.ael/` and writes `ael diff` into the job summary. It needs no Bun install and no network after the download. | None |
| `formal` | Installs with `bun install --frozen-lockfile`, then runs `bun run check:formal`. | None |
| `test` | Installs with `bun install --frozen-lockfile`, then runs `bun run test`. | None |
| `journeys` | Installs with `bun install --frozen-lockfile`, then runs `bun run proof --journeys --run ci` with Docker. A pull request runs it in Chromium only. A push to `main` and a manual run also run it in Firefox and WebKit, the engine Safari uses. It starts an isolated web, API and Postgres stack and drives every browser journey. | `journeys-<engine>`, the `artifacts/verify/ci/` folder with `report.md`, screenshots and step logs |
| `sweep` | Installs with `bun install --frozen-lockfile`, then runs `bun run proof web-adaptive-sweep --run sweep`. It runs in Chromium only, except on a manual run, when it runs in all three engines. It visits each signed-in page at 390, 820 and 1440px in light mode and fails on sideways scroll, cut-off text or a covered button or link. | `sweep-<engine>`, the screenshots and `report.md` |
| `web` | Installs with `bun install --frozen-lockfile`, then runs `bun run build:web`. | None |
| `gate` | Fails unless every other job passed. It is the one check that `main` requires. `scripts/ci-gate.test.ts` fails when a new job is missing from its `needs` list. | None |

## Protect main

`.github/rulesets/main.json` holds the rules for the default branch. It requires a pull request, a green `gate` and a branch that is up to date with `main`. It blocks force pushes and deletion, and nobody can bypass it. GitHub does not read the file by itself. Import it once for each new repo:

```sh
gh api --method POST 'repos/{owner}/{repo}/rulesets' --input .github/rulesets/main.json
```

## Native builds

`native.yml` builds the native apps. It runs only when you start it by hand, because each build takes about three minutes and the iOS build needs a macOS runner. Pull requests and pushes never start it.

```sh
gh workflow run native.yml --ref main
```

| Job | What it does | Artifact |
| --- | --- | --- |
| `android` | Sets up JDK 21 and the Bun workspace. It runs the pinned workspace NativeScript CLI on Bun with `bun --bun run ns`, selects Bun as its package manager, and runs `ns build android` from `apps/mobile`. | `android-apk`, with `app.apk` at the artifact root |
| `ios` | Sets up the Bun workspace on a macOS runner. It runs the pinned workspace NativeScript CLI on Bun with `bun --bun run ns`, selects Bun as its package manager, and runs `ns build ios` from `apps/mobile`. The default build targets the simulator. | `ios-simulator-app`, a gzipped tarball that contains the simulator `.app` bundle |

Bun installs dependencies and runs every script, the NativeScript CLI included. No job installs Node. The CLI 9.2.1 compiles `nativescript.config.ts` through `Module#_compile`, a private Node API that Bun lacks, so under Bun it printed nothing, exited 0, and built nothing. `patches/nativescript@9.2.1.patch` evaluates the config with `new Function` and `createRequire` instead, which works on both runtimes. Run the CLI with `bun --bun`, because its `#!/usr/bin/env node` line otherwise starts Node. The artifact upload still fails when the file is missing, so a silent false pass cannot go green.

Every job checks out the repo, then runs `.github/actions/setup-bun`. That composite action reads the Bun version from `package.json` (`bun-version-file`, currently 1.5.0) and runs `bun install --frozen-lockfile`.

The Android command uses `--copy-to` only to write the debug APK to a named file for upload. The iOS job archives the result from `apps/mobile/platforms/ios/build/Debug-iphonesimulator`.

## Tooling decisions

The testing method itself lives in `.agents/skills/verify/SKILL.md`. This section records why the tools are what they are.

- Vitest stays. On Bun 1.5.0, `bun test` runs 480 of the suite's tests but stops 15 files with errors: `it.each` from `@effect/vitest` is rejected, and the vendored packages' internal import paths do not resolve. Upstream Bun test support for Effect is an open request with an unmerged compatibility PR.
- TypeScript 7 is the one checker. Every workspace `check` script runs `tsc --noEmit` from the catalog TypeScript 7.1.2. `postinstall` runs `effect-tsgo patch --typescript`, the official Effect TS7 integration, so `tsc` also reports the Effect diagnostics as errors. Repo projects extend `tsconfig.effect.json`, which holds the plugin and the official `strict` and `effect-native` rules. The tooling in `scripts/` and `packages/verify` extends `tsconfig.tools.json`, which holds `strict` only. The vendored `packages/ui-nativescript*` extend plain `tsconfig.base.json`.
- Native `bun check` stays out. It takes 6 seconds where the `tsc` gate takes 21, but it runs no Effect diagnostics. A floating Effect planted in `src` fails `tsc` and passes `bun check`.
- Shared versions live in the root catalog. Workspace manifests resolve `effect`, the `@effect/platform-*` packages, `@effect/vitest`, `drizzle-orm`, `typescript`, `vite`, `tailwindcss` and `@types/node` through `catalog:`. Change a version in the root `package.json` only.
- Workspace checks run through `bun run --sequential --filter '*' check` locally. CI runs the same filter with `--parallel`. Dependents of a package run with `bun --filter '...@ns-effect-ui/domain' check`.
- Oxlint stays for lint. `bun lint` runs our custom rules in about 60 percent of the time, but it has none of the 20 `jsdoc` rules and lacks `typescript/no-unsafe-class-instance-assignment`. It also still needs the `oxlint` and `ultracite` packages. Format runs Bun's built-in formatter, which reads the existing `oxfmt.config.ts`; the `oxfmt` package is gone.
- `bun compile` builds the server and the migrator to machine code ahead of time. The server starts in 114 ms where `bun build --compile` took 267 ms, and holds 76 MB after 4,000 requests where it held 176 MB. Speed under steady load is the same. The binary is 101 MB, up from 94 MB. It keeps each embedded asset at its path relative to the sources, so asset paths resolve from `import.meta.url`.
- Postgres goes through `@effect/sql-pg`, not `Bun.SQL`. It is already plain TypeScript with no Node driver under it. Effect has no `Bun.SQL` client, and Drizzle's Effect driver, `withTenant` and the tracing spans need Effect's client.
- `Bun.redis`, `Bun.s3` and the HTTP/2 server stay unused. The template has no cache or object store, and a reverse proxy ends TLS, as `docs/deploy.md` says.
- `node:` imports stay in scripts where Bun has no shorter equivalent. Bun implements them, so they do not need Node.
- Oracle tests use `@tanstack/oracles` with `fast-check` and run inside `bun run test`. The library is pre-1.0, so its version is exact. The gap check is `bun run mutants`, which reuses the library's mutant generator and counts a mutant as caught when any test fails. The library's own `oracle-gaps` command needs Node and counts only oracle files. The gap check stays out of CI, because a full run over `access-live.ts` takes most of an hour.
- `tla-ts` (npm `tla`) checks every formal model and needs no Java. `delegation.tla.ts` imports the real `compileGrants`, so no hand-written model can drift from it. `AgentWrite.tla` and `Reorg.tla` describe Postgres locks, which `tla-ts` cannot import. It is a research preview, so its version is pinned exactly. It finds packages through Node's `module.registerHooks`, which Bun 1.5.0 lacks, so `patches/tla@0.0.25.patch` uses `Bun.resolveSync` instead.

## Revisit triggers

- The `tla` patch, when Bun ships `module.registerHooks` or `tla-ts` resolves packages under Bun. Remove it and run `bun run check:formal`.
- Turborepo, when the CI gate stays over ten minutes or the workspaces pass twenty five.
- The Bun test runner, when upstream Effect ships Bun test support.
- A Workers test pool, only if a Cloudflare Worker is deployed. This repo runs a Bun API server.
- Native `bun check`, when it runs the Effect diagnostics.
- `bun lint`, when it supports the `jsdoc` rules.
- `Bun.SQL`, when Effect ships a client for it.

## Vendored drift

`vendored-drift.yml` runs `bun run vendored:drift` every Monday at 02:00 UTC, and when you start it by hand. It reads each `packages/*/VENDORED.md`, compares the pinned commit with its upstream branch, and checks npm for the published package. The run fails when a branch moved, a branch is gone, or the package is published, and the log names the compare link or the next step. It also compares the npm version of `@effect/ui-native` with the minor version that `docs/research/ui-native.md` covers. It does the same for the lint tools listed in `scripts/vendored-drift.ts`, and compares every effectcn component with the hash in `packages/shared-app/components.lock.json`. A patch release only prints a line, because the package is released together with `effect`. It stays out of pull request CI, because an upstream change must not block unrelated work.

```sh
gh workflow run vendored-drift.yml --ref main
```

## Android benchmark

`bench.yml` runs only when you start it by hand. It selects the latest successful `native.yml` run on `main`, so start `Native builds` on `main` first.

The benchmark checks out the selected CI commit, downloads its `android-apk` artifact, enables KVM, starts an API 35 x86_64 emulator, and runs:

```sh
bun scripts/bench-android.ts --apk android-apk/app.apk --runs 5 --out bench.json
```

The workflow uploads `bench.json` as the `bench-results` artifact.

## Run the benchmark locally

Start an Android emulator before you run the next command. The benchmark script installs the APK through `adb`. It does not build an APK, so you do not need a local JDK for this step.

1. Find the latest successful native build on `main`:

   ```sh
   run_id=$(gh run list --workflow native.yml --branch main --status success --limit 1 --json databaseId --jq '.[0].databaseId')
   ```

2. Download `android-apk` from that run:

   ```sh
   gh run download "$run_id" --name android-apk --dir android-apk
   ```

3. Confirm that `adb` sees the emulator:

   ```sh
   adb devices
   ```

4. Run the benchmark:

   ```sh
   bun scripts/bench-android.ts --apk android-apk/app.apk --runs 5 --out bench.json
   ```

The script exits without a result when no device is available. Fix the emulator or `adb` connection, then run the command again.
