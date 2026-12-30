# ns-effect-ui-monorepo

A full-stack Bun monorepo template built on Effect. One Effect UI app runs on the web, iOS, Android, macOS, Windows, and Linux. A Bun API serves REST, RPC, MCP, and Better Auth from one contract, over Postgres through Drizzle, with AuthZEN-shaped access control. The shared app defines one `Html.component`. The web mounts it with `BrowserHost`, iOS and Android use NativeScript and MasonKit with `MasonHost`, and desktop apps use their platform hosts.

## Start a new app

This repository is a template. Turn a fresh clone into your own project in one step:

```sh
bun install
bun run init --name acme --title "Acme" --app-id com.acme.app
```

`--name` is the kebab-case package scope, `--title` is the display name shown in the web and native apps, and `--app-id` is the reverse-DNS mobile app id. Add `--drop-desktop` to delete the Linux, macOS and Windows apps and every reference to them, leaving a web and mobile project.

The script refuses to run on a dirty git tree, on invalid arguments, or on an already initialised tree. It rewrites the package scope and app identity everywhere, refreshes `bun.lock`, runs the formatter, then deletes itself, this section, and its CI job. Credits in `LICENSE` and `PROVENANCE.md` stay untouched. Next steps are printed when it finishes.

To replace the sample Tasks entity with your own entity, follow the [replace-sample guide](docs/replace-sample.md).

## Requirements

- Bun 1.5.0 for workspace commands. `package.json` pins it in `packageManager`; `mise.toml` repeats it because mise cannot read `packageManager`.
- For local iOS or Android builds, install the NativeScript CLI. Android also needs a JDK and the Android SDK. iOS needs macOS and Xcode.
- Native toolchains are not needed to develop and test the web app. For native builds without a local toolchain, use [CI](docs/ci.md).

## Get started

You need Bun and Docker. Run these commands from the repository root:

```sh
bun install
cp .env.example .env
docker compose up -d --wait db
bun run db:migrate
bun run dev
```

Open <http://localhost:5173>, choose **Sign up**, and create a task. `bun run dev` starts the API on port 3000 and the web app on port 5173. The web app needs exactly that port, because sign-in accepts only the address in `BETTER_AUTH_URL`. The weekly workflow runs this command block.

Edit `packages/shared-app/src/app/app.ts` to change the shared sample app. Its shared styles are in `packages/shared-app/src/styles/`. The app menu (sidebar, phone bar, menu sheet and search) is the one tree in `packages/shared-app/src/app/navigation/spaces.ts`, and the brand colour is `appHue` in `scripts/palette.ts`. Platform entry points in `apps/*/src/main.ts` mount the same component with their respective hosts and platform layers.

## Backend

The API reads `PORT` (default 3000) and requires `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. [.env.example](.env.example) explains each value. `DATABASE_URL` connects as the `ns_app` role, which cannot bypass row-level security. `db:migrate` connects as the database owner through `DATABASE_MIGRATE_URL`. The migration creates `ns_app` with no password, and `db:migrate` sets it from `APP_DATABASE_PASSWORD` when that variable is present.

The development Postgres service listens on host port 55432 and keeps its data in a Docker volume. `docker compose down -v` deletes that data.

Build standalone binaries that serve the API and the web build from one port, with no Bun install needed at run time:

```sh
bun run build:server   # dist/ns-server, web build embedded
bun run build:migrate  # dist/ns-migrate, migrations embedded
DATABASE_URL=... BETTER_AUTH_SECRET=... BETTER_AUTH_URL=http://your-origin dist/ns-server
```

Config comes from real environment only; the binaries do not load `.env` or `bunfig.toml`. `BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` name the one public origin the binary is served from.

`packages/domain` has no internal package dependencies. `packages/contracts` and `packages/db` depend only on `packages/domain` for internal package dependencies. Packages never depend on apps.

To put the app on a server, follow the [deploy guide](docs/deploy.md).

Run database tests with `bun run test:db`. Database tests use Docker Postgres.

## Email

Password reset and email verification mail go through one mailer with two transports, chosen by `MAIL_TRANSPORT`:

| Transport | Variables | Behavior |
| --- | --- | --- |
| `log` | `MAIL_FROM` (optional) | Prints each message, including reset and verification links, to the server log. For local development only. |
| `smtp` | `SMTP_URL`, `MAIL_FROM` (both required) | Sends through the SMTP server at `SMTP_URL` (for example `smtp://user:password@mail.example.com:587`) with a `From` header of `MAIL_FROM`. |

A missing or unknown `MAIL_TRANSPORT` stops the server at startup with an error naming the variable, so production never silently logs reset links. A delivery failure is logged on the server and never changes the answer a caller sees, so reset requests do not reveal whether an address has an account.

[.env.example](.env.example) contains the local defaults (`MAIL_TRANSPORT=log`). For production, set `MAIL_TRANSPORT=smtp`, `SMTP_URL` and `MAIL_FROM` in the environment of the API process. Mail links point at the origin of `BETTER_AUTH_URL`, so set that variable to the public web origin.

## MCP and LLM

The API serves MCP at `POST /mcp`. A user signs in with the same Better Auth bearer token as the REST and RPC routes (the signed value in the `set-auth-token` response header, not the `token` in the body), and an agent signs in with its own credential. The tools are `tasks.list`, `tasks.create`, `tasks.toggle`, and `tasks.delete`. They call the same handlers and `Access` checks as the HTTP routes. An agent's writes may wait for a human approval.

`packages/llm` exposes `LlmProvider.complete(prompt)`, which returns a stream of `{ id, delta, done }` chunks. `LlmProvider.layerSimulated` is the deterministic layer used in tests. `LlmProvider.layerHttp(baseUrl)` posts to an OpenAI-compatible `/v1/chat/completions` endpoint with `stream: true` and decodes the server-sent events.

## Commands

Run these commands from the repository root:

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the API and the web app together. |
| `bun run check` | Run lint, format, types, formal models and tests. |
| `bun run proof` | Run the checks that cover changed files and prove them in the browser. |
| `bun run test` | Run the Vitest suite. |
| `bun run test:watch` | Run Vitest in watch mode. |
| `bun run dev:web` | Start the web development server. |
| `bun run build:web` | Build the web app. |
| `bun run dev:api` | Start the API development server. |
| `bun run build:server` | Compile the server binary with the web build embedded. |
| `bun run build:migrate` | Compile the migrator binary with migrations embedded. |
| `bun run db:migrate` | Apply database migrations. |
| `bun run test:db` | Run database tests. |
| `bun run preview:web` | Preview the web build. |
| `bun run ios` | Run the mobile app on iOS. |
| `bun run android` | Run the mobile app on Android. |
| `bun run macos` | Start the macOS desktop app. |
| `bun run windows` | Start the Windows desktop app. |
| `bun run linux` | Start the Linux desktop app. |
| `bun run bench:android` | Run the Android benchmark. See [benchmark setup](docs/bench.md) for its APK and device requirements. |

The shared app's Play tests run in Node and do not need a device. They exercise app interactions and platform service behavior, not the native runtime.

## Native builds and benchmarks

GitHub Actions builds an Android APK and an iOS simulator app when you start the `Native builds` workflow by hand. Pull requests do not build them. See [CI builds](docs/ci.md) for artifacts and the workflow. The Android benchmark can use that APK with an emulator or device and `adb`, without a local JDK. See [the benchmark guide](docs/bench.md) for setup and metrics.

## Layout

```text
apps/
  web/                     BrowserHost app
  mobile/                  NativeScript iOS and Android app
  api/                     API server
  linux/                   Linux desktop app
  macos/                   macOS desktop app
  windows/                 Windows desktop app
packages/
  shared-app/              Shared component, styles, domain, and Play tests
  domain/                  Shared models, tagged errors, and access rules
  contracts/               API contracts
  db/                      Database schema and migrations
  identity/                Better Auth configuration
  ui-nativescript/         Vendored mobile host
  ui-nativescript-desktop/ Vendored desktop hosts
docs/                      Design, CI, benchmark, and research notes
scripts/                   Benchmark runner
```

## Vendored hosts

The mobile and desktop host packages are vendored from nstudio's Effect branches. Delete each vendored package and use its published package when it becomes available. The source commits and removal conditions are in the [mobile vendoring note](packages/ui-nativescript/VENDORED.md) and [desktop vendoring note](packages/ui-nativescript-desktop/VENDORED.md).

`bun run vendored:drift` compares each pinned commit with the tip of its upstream branch, and asks npm whether the package is published. It exits 1 and names the next step when a branch moved, a branch is gone, or the package is published. The `Vendored drift` workflow runs it every Monday, so a failed run is the signal to update or remove a vendored package. It also watches `@effect/ui-native`, the React Native host from the Effect team, and fails when a new minor version needs a review. The current comparison is in [docs/research/ui-native.md](docs/research/ui-native.md).

## Known limits

- The upstream host merge is paused until the Effect UI core API stabilizes. See [Effect-TS/effect#11652](https://github.com/Effect-TS/effect/pull/11652).
- The upstream port has not yet run on a device. Node tests and CI builds do not establish device behavior.
- MasonKit is a beta dependency.
- A local Android build requires a JDK.

## Credits and license

Based on [nstudio/ns-effect-ui](https://github.com/nstudio/ns-effect-ui). This template is licensed under the [MIT license](LICENSE).
