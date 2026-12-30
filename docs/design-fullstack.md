# ns-effect-ui full-stack design

Goal: add a Bun API, Postgres, auth, MCP and an LLM layer behind the one Effect UI app. Web, Android, iOS and desktop call the same contract.

Research behind this doc: the backend shape from backpine/effect-worker-mono, the rat-stack gate as ported in omp-agent-mesh, and the NativeScript 9.1 networking audit. Claims marked `inferred` are not yet run.

## Product/UX

A developer runs `bun run dev`. It starts Postgres in Docker, the API on port 3000 and the web app. The sample app signs in, lists tasks from the database and creates tasks. The Android app does the same against `http://10.0.2.2:3000`.

## Structure

```text
packages/
  domain/        Schema models, tagged errors, can(subject, action)
  contracts/     RpcGroup (app) + HttpApi (REST, MCP, CLI)
  db/            Drizzle tables, effect/sql-pg queries, migrations
  auth/          Better Auth config (email+password, admin, bearer)
  llm/           LlmProvider: layerSimulated default, layerHttp
  shared-app/    Effect UI app; Commands call RpcClient
  ui-nativescript*/  vendored hosts, unchanged
apps/
  api/           one Bun server: /api, /rpc, /api/auth, /mcp
  web, mobile, macos, windows, linux/   unchanged entry points
```

Dependency rule: apps depend on packages. `domain` depends on nothing. `contracts` and `db` depend on `domain`.

## Data/Flow

```text
view -> Message -> update -> Command -> RpcClient (HTTP, json) -> /rpc
  -> RpcMiddleware CurrentSubject (Better Auth session or agent credential, tenant) -> handler -> Access -> db query in withTenant
```

Constraints that shape this (from the networking audit):

- NativeScript 9.1 fetch has no response stream, no WebSocket and no cookie jar.
- So the client uses `RpcClient.layerProtocolHttp` with `RpcSerialization.json`. No ndjson, no socket RPC.
- Auth uses the Better Auth `bearer()` plugin on every platform. The server only accepts the signed token from the `set-auth-token` response header. The token is stored in secure storage on mobile and in `localStorage` on web. One auth path, no cookie path.
- iOS needs an ATS local-networking exception for the dev server. Android is already configured.

MCP runs in the same process on `/mcp` and calls handlers through `HttpApiClient` on loopback, like effect-worker-mono.

## Gate

Port the rat-stack gate from omp-agent-mesh: oxlint with ultracite core, anti-slop, no-comments, patterns and effect-tests plugins; oxfmt; `effect-tsrs --strict` per workspace; prek hooks. Drop the XState plugin. Exclude the vendored hosts from every gate. The gate tools bundle TypeScript 7, so the app keeps TypeScript 5.9.3 for builds.

## Units

| # | Unit | Check |
| --- | --- | --- |
| 1 | Gate port, existing code made green | `bun run check` |
| 2 | domain + contracts + db, Postgres test helper | db integration tests on Docker |
| 3 | apps/api: RpcServer, HttpApi, Better Auth, CurrentUser middleware | API tests with `BunHttpServer.layerTest` |
| 4 | shared-app Commands over RpcClient, sign-in screen | Play tests with a test RPC layer, web in browser |
| 5 | Mobile: bearer storage, ATS exception | Android emulator run |
| 6 | MCP on `/mcp`, llm package | `McpTest` tests |

Unit 1 runs first. Units 2 to 3 are sequential. Units 4, 5 and 6 then run in parallel.

## Open

- The local Android emulator crashes on boot here (exit 139, twice, swiftshader and lavapipe). Unit 5 device proof needs a working emulator or a CI emulator job.
- `effect-tsrs` is tested on Effect 4.0.2. Running it on 4.2.1 is `inferred` to work.
