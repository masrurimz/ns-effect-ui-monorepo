---
name: verify
description: The whole testing and proof guide for this repo. Use before you write or change a test, a TLA+ model or a browser journey, when a change touches access, delegation, approval, revoke, reorg, task or auth code, when `bun run check` or `bun run proof` fails, or when a PR needs proof.
---

# Testing and proof

This file is the only testing guide in the repo. Tests, models and journeys live in code. Their rules and commands live here.

## The default for a normal change

Lint, types, the tests of the changed code, and one look at the screen. That is the whole proof for most changes.

```sh
bun run lint
bun run --filter '*' check   # types for every workspace
bun run test <test files>    # the tests of the changed code
```

Then open the changed screen once and look at it. A full proof is only for sign-in, permission or data changes. On those, run `bun run proof` (see Proof below).

```sh
bun run check   # the full gate, no Docker browser needed
bun run proof   # proves this change and writes a report for the PR
```

## Which platforms to prove

`AGENTS.md` sets the platform order. Web proof is enough to merge, except in these cases.

| The change | Also run |
| --- | --- |
| Touches `apps/mobile`, `packages/ui-nativescript`, `patches/`, or the version of `effect` or a NativeScript package | `gh workflow run native.yml --ref <branch>`, and both jobs pass before the merge |
| Redesigns a screen, or adds or replaces a shared control such as a picker or a sheet | The device pass, after the web PR merges |
| Fixes a fault the user reported on a phone | The failing steps on that platform, before and after the fix, before the merge |
| Prepares a native release | The device pass, plus the same steps by hand on an iOS simulator, which needs a Mac |

The device pass is one Android run. A passing build does not replace it, because a control can build and still ignore taps.

1. Run the `create-task` and `pickers` journeys on Android, as in End to end journeys.
2. Open each changed screen in light and dark. Tap every changed control and look at the screenshots.
3. Check each recorded gap on the device. List them with `gh pr list --state merged --search '"Native gap:" in:body'`.
4. Report each fault with its screenshot. Fix a fault that blocks a user from finishing a task, and leave cosmetic ones until you prepare the native release, which fixes them all.

Desktop hosts get no visual run while they are frozen. `bun run check` covers them.

## Pick the test for a change

Ask these in order and stop at the first yes.

1. Can a type or a lint rule make the bug impossible? Change the type. Write no test.
2. Does the bug depend on the order of two transactions, or on a time crossing a deadline? Write or update a formal model, plus one Postgres test that forces the bad order.
3. Are the inputs too many to list, and is there a second, simpler way to compute the answer? Write an oracle test.
4. Does it touch Postgres, HTTP, auth or a Layer? Write an integration test.
5. Is it a pure function? Write a unit test.
6. Does a person see it in the browser, across UI, API and database? Write a journey, only for a main user path.

Then open `packages/verify/src/coverage.ts`. If your change touches a file that an entry covers, `bun run proof` runs that entry's check for you.

## Rules for every test

Every test must survive two imagined edits.

1. Break the behavior, for example a wrong value or a skipped write. The test must fail.
2. Change only the internals and keep every observable result. The test must pass.

- Assert what a caller observes. That means return values, rows, HTTP responses, Layer results, and the error tag a caller branches on. Never assert internal helpers, call order or error messages.
- Derive the expected value from the requirement. Never compute it with the code under test.
- See the test fail once. For a bug fix, write the failing test first, watch it fail, then fix the code.
- Pair every "this never happens" test with a case where it does happen.
- Delete a test that fails the second edit.

## Unit and integration tests

- Tests use Vitest through `@effect/vitest`. Use `it.effect` for Effect code. Provide services with `layer(...)` or `Effect.provide`. Lint rejects a manual Effect runtime in tests.
- Put package tests in `packages/<pkg>/test/<feature>/`, API tests in `apps/api/test/<feature>/`, and shared-app tests beside the slice they test.
- Postgres tests use `TestPostgres` from `@ns-effect-ui/db/testing`. It creates a fresh database from a migrated template, so each suite starts clean. It needs Docker.
- A threshold gets a test on each side of it. Generated inputs rarely land on a boundary. A delegation is dead at `now >= expiresAt` and at `now >= revokedAt`. The exact-instant tests are in `packages/access/test/access.test.ts`.

```sh
bun run test packages/access/test/access.test.ts
bun run test:db
```

## Oracle tests

An oracle test answers the same question in two independent ways, on many generated inputs, and fails when the answers differ. Write one when the inputs are too many to list by hand and a second, simpler way to compute the answer exists. Without an independent second answer, write example tests. Oracles use [`@tanstack/oracles`](https://tanstack.com/oracles/latest/docs) and follow its [checklist](https://github.com/TanStack/oracles/blob/main/packages/oracles/docs/oracle-checklist.md).

| Oracle | Law |
| --- | --- |
| `packages/db/test/access/scope-equivalence.oracle.test.ts` | The SQL scope filter returns the tasks the role table allows, and translates forbid conditions. |
| `apps/api/test/access/invite-roles.oracle.test.ts` | Who may invite and assign which role, at create, accept and revoke time. |
| `apps/api/test/access/invite-lifecycle.oracle.test.ts` | Accept, revoke, expire, re-invite and preview sequences, with their audit rows. |
| `apps/api/test/access/tenant-selection.oracle.test.ts` | Tenant choice, pure and over Postgres membership, and that membership, grants and the member list agree on which seats are live. |

To write one: register each law with `oracleProperty` (statement, authority file, limits, production code it owns, a model, a driver and a check). Pick an independent model that shares types with production but not the machinery it checks. Drive the real entry point and observe what a caller sees. Add a calibration for each wrong implementation the law must reject, such as an allow-all filter. Declare the states the law needs in `states`, and build a constructed history for each. Name the file `*.oracle.test.ts`, and add an entry to the coverage list. Keep Effect programs behind `oracleBridge` from `@ns-effect-ui/db/testing/oracle-bridge`. A failing run prints its replay command (`ORACLE_SEED`, `ORACLE_PATH`, `ORACLE_PROPERTY`, `ORACLE_UNIT`).

### Gap check

`bun run mutants` breaks one source file in small ways, one at a time, and runs the tests that reach each break. Run it when you write or change an oracle, or change access rules. It is not part of `bun run check`. Name the source file first, then the test files that should notice. `survived` means every test passed with the break in place. `unreached` means no test runs that code. For each one, add a test, or show that no caller can see the difference.

```sh
bun run mutants packages/access/src/grants.ts packages/access/test
```

An oracle checks one history at a time. Orders between transactions belong to formal models.

## Formal models

A formal model checks one thing. It checks the order of steps when two things happen at the same time, or when time crosses a deadline. It does not check business rules, UI, or anything inside a single request. It comes in two forms. [tla-ts](https://www.tla-ts.com/docs) checks both. They try every possible order at a small size without Java, which is banned on this host.

- A `.tla` model is a small hand-written TLA+ description of the steps, not our code.
- A `.tla.ts` harness imports the code itself. `tla-ts` translates the harness and everything it imports to TLA+. Prefer it when the rule is pure logic with no transaction or lock, because it cannot drift from the code.

| Model | What must always hold | Size |
| --- | --- | --- |
| `AgentWrite` | `ApprovalAtMostOnce`: one approval lets at most one write commit. `NoWriteAfterRevoke`: once `revokeDelegation` returns, no write that was already running commits | 2 writers, 1 revoke, 36 states |
| `Delegation` (`.tla.ts`) | `noUseAfterExpiry`, `noUseAfterRevocation`, `liveDelegationGrants` | time 0 to 3, expiry at 2, 28 states |
| `Reorg` | `AppliedImpliesDue`, `AppliedAtMostOnce`, `NewParentImpliesApplied` | time 0 to 3, effective at 2 |

`packages/verify/src/formal.ts` asserts these for each model: the real configuration, with every guard on, passes every invariant, and each guard turned off breaks the invariant named for it. A variant that still passes means the model cannot see that guard. Guard-off is a constant for a `.tla` model, or the guard's source text for a harness.

A `.tla` model is not the code, so it needs a witness, which is a Postgres test that drives the real code through the bad order. Without the witness, a passing model says nothing about the code.

- `AgentWrite`: "revoking a delegation waits for an approved agent write in flight" and "approval is single-use and the write audits the actor chain" in `apps/api/test/access/access-live.test.ts`.
- `Delegation`: "is dead at the exact expiry and revocation instants" in `packages/access/test/access.test.ts`.
- `Reorg`: the due listing tests in `packages/db/test/reorgs/reorg.test.ts`.

Writing a harness: a top-level `let` is state, an exported function that changes state is an action, and an exported function that returns a boolean is an invariant. Call the code under test from actions only, because `effect` fills caches on first use and an invariant that calls it changes the program's state. A run that skips an export fails in `formal.ts`. Local runs stay at `-workers 1`.

```sh
bun run check:formal
bun packages/verify/src/formal.ts Delegation
bun packages/verify/src/formal.ts AgentWrite
```

When a formal check fails, retell the counterexample as steps in the code's words, then decide which side is wrong. A real bug maps to code in the production file and Postgres allows that order under read committed. A model error has no code behind it, or allows an order the code forbids. Fix the wrong side. Keep the invariant as it is until you know which one it is. A model weakened until it passes proves nothing.

When a change touches code a model covers, `bun run proof` runs that model and its witness. Update a `.tla` model and its witnesses in the same commit as the code. Model a new lifecycle only when it has several actors and an order that tests rarely reach.

## End to end journeys

A journey drives the real app against its own API and its own Postgres container, on free ports. It never touches a dev stack or another run. The same journey file runs on the web in Chromium (Playwright) and on Android in an emulator ([agent-device](https://agent-device.dev)). Use the commands below to drive one journey or to debug one. Sign-in, permission and data changes run the full set through `bun run proof`.

```sh
bun packages/verify/src/stack.ts up <run>
bun packages/verify/src/stack.ts doctor <run>
VERIFY_BROWSER=/usr/bin/chromium bun packages/verify/src/drive.ts packages/verify/journeys/create-task.json <run>
bun packages/verify/src/stack.ts down <run>
```

- `up` starts `postgres:17-alpine` on tmpfs, migrates, starts the API as the `ns_app` role and Vite pointed at that API. It prints `READY` only after `/api/health` answers through the Vite proxy. The database starts empty.
- `up <run> --compiled` runs `dist/ns-server` (from `bun run build:server`) as the only app process, serving API and web from one port with no Vite. `bun run proof compiled-server` builds the binary itself, then drives the `create-task` and `routing` journeys against it, so a fresh checkout needs no manual build. CI runs the same entry in its `compiled` job.
- `doctor` is read-only. Every line must say `OK`. Run it first when a step looks wrong.
- `down` stops only this run's processes and container. Evidence stays. Run it after a failed attempt, because `up` refuses a stale run.
- Without `VERIFY_BROWSER`, the web driver uses Playwright's Chromium from `bunx playwright-core install chromium`.
- `VERIFY_ENGINE=firefox` or `VERIFY_ENGINE=webkit` runs journeys and the sweep in that engine. Install it first with `bunx playwright-core install --with-deps <engine>`. WebKit is the engine Safari uses.

On Android, add `android` after the run. Build the journey APK once per app change, boot one emulator, then run the journeys against a stack as above.

```sh
cd apps/mobile && bun --bun run ns package-manager set bun
JAVA_HOME=$HOME/.local/share/mise/installs/java/zulu-21 PATH=$JAVA_HOME/bin:$PATH API_BASE_URL=http://127.0.0.1:43100 bun --bun run ns build android --copy-to ../../.verify/android/app.apk
$ANDROID_HOME/emulator/emulator -avd <avd> -gpu angle_indirect -no-snapshot-save -read-only -no-audio -no-window -no-boot-anim
bun packages/verify/src/drive.ts packages/verify/journeys/create-task.json <run> android
```

- The APK calls the API on device port 43100. The driver maps that port to the run's API with `adb reverse` and removes the mapping at the end.
- The driver reinstalls the APK, so every journey starts with empty app data. `goto` accepts only `/`. `reload` relaunches the app.
- The driver sets the display to 1080x2400 at density 420 and resets it at the end. Narrower screens overflow MasonKit rows.
- `VERIFY_APK` overrides the APK path. `VERIFY_ANDROID_SERIAL` picks a device when more than one is booted.
- Without `ns package-manager set bun`, the build fails with `Cannot find module 'picocolors'`.

A journey file is a JSON array of steps, run in a fresh browser or a freshly installed app with no stored session.

| Step | Fields | Meaning |
| --- | --- | --- |
| `goto` | `path` | Open a path on the run's web origin |
| `reload` | | Reload the page |
| `click` | `label` or `text` | Click by accessible name or exact visible text |
| `fill` | target, `value` | Type into an input |
| `expect` | target, optional `has`, optional `gone` | Wait until visible, until it holds text, or until it disappears |
| `sql` | `query`, `equals` | Read Postgres as the owner and compare the single value |
| `shot` | `name` | Save a full-page screenshot |

The driver writes `artifacts/verify/<run>/<journey>/` with `steps.log`, one PNG per `shot`, `failed-NN.png` on failure, and the console errors (browser console on the web, error lines of the app log on Android). A journey proves a write only with a `reload` and a `sql` read of the stored row, never with the counter alone. Set state through journey steps, never through API or database writes. Report every console error.

An `expect` step with `text` matches the whole element text. A longer sentence that starts with the expected text does not match, and the step fails with a timeout. Journeys that share one stack see rows created by earlier journeys on that stack, so a journey must not assume that a name it creates does not exist yet.

| Journey | What it shows | Needs |
| --- | --- | --- |
| `create-task` | Sign-up of `verify@example.com`, an empty list, a created task that survives a reload and exists in Postgres | nothing |
| `tenant-isolation` | A second user sees an empty list while the first user's task exists in the database | `create-task`, task not yet deleted |
| `toggle-delete-task` | Sign-in, marking done, the folded Done list, Undo after a delete, deleting the task | `create-task` |
| `pickers` | Sign-in, a free-entry tag typed in the tag sheet and stored on a seed task, then priority High and that tag picked from their sheets on a second task, stored tag and priority read from Postgres after reload | `create-task` |

- Target what a person sees or hears, never an element id. Ids do not reach the Android accessibility tree. Visible text takes `text`, such as `Sign up`, `Continue`, `Create task`, `Undo`. A field or a value takes `label`, such as `Email`, `Password`, `Title`, `New task details`, `Done, 1`, `Delete Verify the web journey`.
- A target must match one element on every platform. When two elements share a name, change the copy or add an `aria-label` that contains the visible text. Never put an `aria-label` on a password field, because Android copies the field's text into the label.
- On Android, a labelled element that also shows text is named `label. text`. The driver accepts that form.
- Clicking a task title toggles it. There is no checkbox to target.
- The task list shows the current user's tasks only. Use `sql` to see every tenant's rows.
- A delete reaches the database after the six-second Undo window. Wait for `Undo` to go before a `sql` step.
- Sign-up with an existing email stays on the auth screen. A reused run fails `create-task` for that reason. Start a new run.

To add a journey, write the steps from the user's side and run it. Change one `has` or `equals` to a wrong value and see `FAILED`, then change it back. Add the journey to the coverage list with its `needs`.

## The web sweep

`packages/verify/src/websweep.ts` signs in, seeds two tasks, then visits each signed-in page at 390, 820 and 1440px in light mode. It also opens search, New task with its Priority picker open, and the phone menu at 390px. Three checks only. The page does not scroll sideways, no text is cut off, and no button or link is covered. One screenshot per visit lands in `artifacts/verify/websweep/`, with `report.md` naming every failure.

```sh
bun run proof web-adaptive-sweep --run <run>
```

## AEL contracts

`.ael/` records the access intent, component boundaries, invariants and decisions, and binds each invariant to the tests that guard it. CI job `ael` runs `ael check` offline. It is not part of `bun run check`.

```sh
mise exec -- ael contract apps/api/src/access/access-live.ts
mise exec -- ael check
mise exec -- ael inspect --kind decision
```

It fails on what the other gates miss: a deleted, skipped or edited bound test, a relative import across a forbidden package boundary, and a changed signature of an anchored function. It runs no test, and a bound test is pinned only inside its `it` block.

- A failure on your own change usually means the change is wrong. Restore the test or the import.
- A change you intend, such as new behavior in a bound test, needs `mise exec -- ael pin`. Commit `.ael/ael.pins` with the code, and say in the PR which pins moved and why.
- `spec/readonly` flags an uncommitted `.ael/` edit. Commit it, or pass `--allow-spec-edit` for one run.
- A new test that guards a rule in `.ael/` gets a `verified_by` binding there.

## The coverage list

`packages/verify/src/coverage.ts` lists the rules worth naming. Each entry says which code can break the rule and which check guards it. Most plain tests have no entry, and they still run in `bun run check`.

- `covers` holds globs of the code that can break the rule.
- `check.kind` is `test`, `oracle`, `model`, `journey`, `websweep` or `compiled`. A journey's steps live in `packages/verify/journeys/<id>.json`, and its `needs` names journeys that must run first. A `websweep` entry runs `packages/verify/src/websweep.ts` on the same stack as the selected journeys. A `compiled` entry runs its named journeys against the compiled server binary on its own `--compiled` stack.
- `sawFail` records how someone saw the check fail. Models and oracles also fail on purpose on every run, through guard-off variants and calibration tests.

Add an entry when you add an oracle, a model or a journey, or a test that guards a rule a later change could break without anyone noticing. `packages/verify/test/coverage.test.ts` fails when an entry names a missing file, model, journey or sweep script, when a glob matches no file, or when a journey runs before one it needs.

## Proof

A full proof is only for sign-in, permission or data changes. For everything else, the default above (lint, types, the tests of the changed code, one look at the screen) is the whole proof.

| Command | Runs |
| --- | --- |
| `bun run proof` | Lint, format and `tsc` 7, plus every entry whose `covers` matches a file changed since `main`, including uncommitted files |
| `bun run proof <id>...` | The named entries only, plus the journeys they need |
| `bun run proof --journeys` | Every journey |
| `bun run proof --all` | `bun run check`, then every journey |
| `bun run proof --list` | Prints the coverage list |

`--run <name>` names the evidence folder. The default is `local`. Journeys need Docker and a Chromium. On this shared host, wrap long runs with `systemd-run --user --scope -q -p MemoryMax=8G -p CPUQuota=200%`. The `web-adaptive-sweep` entry covers `packages/shared-app/src/shared/ui/**`, `packages/shared-app/src/pages/**` and `packages/shared-app/src/app/**`. A change under one of those paths runs the sweep in the default scoped proof. A sweep failure fails proof.

Every run writes `artifacts/verify/<run>/report.md`. It holds one row per check, with its rule, result and evidence. Under the table it lists changed source files that no entry covers. An uncovered file is not a failure. It tells the reviewer that nothing named guards that change. Paste the report into the PR's Proof section.

CI matches this split. On a pull request, the `journeys` and `sweep` jobs run in Chromium only. On a push to `main`, `journeys` also runs in Firefox and WebKit, and `sweep` stays in Chromium. A manual run (`workflow_dispatch`) runs the full set in all three engines. The `gate` job fails unless every job passed.

## Limits

- Android journeys run only by hand. iOS and desktop hosts have no driver.
- Formal models hold only at their small sizes. A `.tla` model can drift from the code. The coverage list makes a covered change run its model, but someone still has to update the model.
- `bun test` cannot run the `@effect/vitest` suites today. Tooling decisions and their revisit triggers live in `docs/ci.md`.
