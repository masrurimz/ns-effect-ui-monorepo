---
name: verify
description: The whole testing and proof guide for this repo. Use before you write or change a test, a TLA+ model or a browser journey, when a change touches access, delegation, approval, revoke, reorg, task or auth code, when `bun run check` or `bun run proof` fails, or when a PR needs proof.
---

# Testing and proof

This file is the only testing guide in the repo. Tests, models and journeys live in code. Their rules and commands live here.

```sh
bun run check   # the full gate, no Docker browser needed
bun run proof   # proves this change and writes a report for the PR
```

## The shape

The repo follows the Testing Trophy. Static checks run on everything. Integration tests on real Postgres carry most of the weight. End to end journeys stay few. Formal models sit at the base beside static checks, because they run on every change and need no database.

| Layer | What it catches | Lives in | Runs in |
| --- | --- | --- | --- |
| Static | Type errors, Effect rule violations, lint and format, wrong imports between slices and packages | `tsc` 7, oxlint, `bun fmt`, `scripts/slices.test.ts`, `scripts/deps.test.ts` | `check`, CI `lint`, `types`, `test` |
| Formal | A bad order of steps between transactions, or a deadline crossed | `packages/verify/models/` (`.tla` and `.tla.ts`) | `check`, CI `formal` |
| Unit | A wrong result from pure logic | `packages/access/test/`, `packages/domain/test/`, `packages/contracts/test/`, `packages/llm/test/` | `check`, CI `test` |
| Integration | Wrong behavior on real Postgres, over HTTP, or through app Layers | `packages/db/test/`, `apps/api/test/`, shared-app tests beside their slice | `check`, CI `test` |
| Oracle, inside integration | Two implementations of one rule that disagree on generated inputs | `*.oracle.test.ts` | `check`, CI `test` |
| End to end | A user flow broken across the web app, the API and the database | `packages/verify/journeys/` | `proof`, CI `journeys` |

Pull request CI never builds the native apps. The `Native builds` workflow builds Android and iOS when started by hand, and the Android bench launches its APK. Android journeys run locally by command. iOS and desktop hosts have no driver. A proof says nothing about native or desktop behavior.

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
- Vitest runs with two workers. The host is shared. Never raise the cap for local runs.
- A threshold gets a test on each side of it. Generated inputs rarely land on a boundary. A delegation is dead at `now >= expiresAt` and at `now >= revokedAt`. The exact-instant tests are in `packages/access/test/access.test.ts`.

```sh
bun run test packages/access/test/access.test.ts
bun run test:db
```

## Oracle tests

An oracle test answers the same question in two independent ways, on many generated inputs, and fails when the answers differ. Write one when the inputs are too many to list by hand and a second, simpler way to compute the answer exists. Without an independent second answer, write example tests. The method follows the [TanStack Oracle Testing Rubric](https://tanstack.com/db/latest/docs/contributing/oracle-rubric).

The worked example is `packages/db/test/access/scope-equivalence.oracle.test.ts`. Its question is "which tasks may this user read, toggle or delete?"

- The production answer comes from the SQL filter `scopeWhere` on real Postgres, fed by `compileGrants` and `scopeFilter` as the tasks repository composes them.
- The independent answer recomputes membership seat by seat from the tree rows and the domain role table (`packages/domain/src/access.ts`). It does not call `decide`, `compileGrants` or `scopeFilter`, so a wrong compiled grant cannot agree with itself.
- A seed builds random org trees with seats, roles, overrides and tasks, plus one boundary substructure in every tree. A normal run executes the fixed seed 0 campaign and one random campaign, 25 trees each, in a fresh database per campaign. Every tree puts a chair and a member at an anchor org, a task at a prefix-sharing sibling org, a task at a child org, and tasks at the anchor owned by another user and by the member. That is the witness pair for the subtree, `own_org` and `self` boundaries.
- A calibration test feeds wrong answers (allow-all, deny-all, subtree as a plain path prefix, `self` without the owner check, `own_org` widened to subtree) into the same comparison and must reject each one. Production mutants prove the same point against `scopeWhere` itself.
- Limits of the worked example. Only the three task actions on the `ledger` hierarchy, user subjects, and seats that are valid at the fixed now. No delegation, agent subject, context or forbid reaches these actions. The `tree` and `none` scopes are unreachable for task actions in the domain role table, so this oracle says nothing about them. The comparison is sorted task id sets, so it claims no row order.

To write one:

1. Write the rule in one sentence and name the file that promises it. Access rules live in `packages/access/src/grants.ts`. Reorg rules live in `packages/db/src/reorgs/schema.ts`.
2. Pick the second answer. It may share types with production, but not the machinery it checks. If it needs the production helper to compute its answer, it is not independent.
3. Drive the real entry point and compare what a caller observes. No internal helper may produce the observed value.
4. Generate inputs from a seed. A normal run executes the same campaign twice, once at a documented fixed seed and once at a drawn seed, with the same generators and budget. Read the seed and the run index from the environment for direct replay, and print the replay command on failure. Setting either env value runs only that replay.
5. Add a calibration test that plugs in a wrong implementation, such as an allow-all filter, a dropped guard or an off-by-one boundary. Assert that the oracle reports mismatches.
6. Add example tests on both sides of each threshold.
7. Name the file `*.oracle.test.ts` and add an entry to the coverage list.

```sh
SCOPE_ORACLE_SEED=7 SCOPE_ORACLE_RUN=3 bun run test packages/db/test/access/scope-equivalence.oracle.test.ts
SCOPE_ORACLE_RANDOM=1 bun run test packages/db/test/access/scope-equivalence.oracle.test.ts
```

To review one, score it against the [TanStack Oracle Testing Rubric](https://tanstack.com/db/latest/docs/contributing/oracle-rubric) (ORC-001 to ORC-016) and keep the evidence. This repo bans comments in code, so the law, its limits and this card live here and in the coverage entry, beside the oracle file that names them. The rubric's `oracleProperty` registration is TanStack's own machinery and is not required here. The card, shortened to this repo:

- ORC-001 Contract. The promised law, its authority file and what the oracle does not establish are named.
- ORC-002 Independence. The expected answer shares no classifier, compiler or filter with production. The production driver may still compose the real entry point.
- ORC-003 Literate responsibilities. Contract, model, history grammar, production driver and refinement check stay distinguishable, and prose beside them says why the model predicts the promise.
- ORC-004 Grammar controls. The bounded domains are stated, each axis can matter, a nearby invalid or excluded case is named, and known valid witnesses can be reconstructed from the seed.
- ORC-005 Production path. The real entry point runs on the real store at a named checkpoint, and the recorder can represent the violations the law cares about.
- ORC-006 Calibration. At least one plausible wrong answer reaches the same checkpoint and is rejected. Classify a mutant outcome honestly, including survival.
- ORC-007 Campaigns. A normal run executes the same property at a documented seed and at a drawn seed. A failure prints a replay command that reruns the one seed and run directly.
- ORC-008 Stateful model. Only for a stateful model. Say whether a legal next action can tell apart states proposed as equal. A stateless recomputation does not need this.
- ORC-009 Vocabulary. Model-only terms map to production terms through the project glossary.
- ORC-010 Failure fidelity. Shrinking or cleanup must not replace the primary mismatch, and resources still release on failure.
- ORC-011 Second formulation. When a reviewer names a shared-fault hypothesis, add a meaningfully different formulation or record why it is out of scope.
- ORC-012 Review evidence. Record met, gap or not applicable for every other ORC item, with file and line evidence, tied to the reviewed head.
- ORC-013 Boundary witness. For a threshold or range law, a legal witness on the premise side and a nearby in-domain witness that a plausible wrong boundary would misjudge. Opposite sides of a threshold alone do not prove the boundary sits in the right place.
- ORC-014 Controlled premise. Name any premise a fixture supplies and point to the real provider or host witness, or mark the cross-boundary claim unresolved.
- ORC-015 Declared states. For a generated campaign that claims reach, declare the states its laws need and fail when a normal campaign does not reach them. A construction that enters the state in every tree discharges this without a framework.
- ORC-016 Law-only file. An oracle file holds the property, its calibrations and fixed histories run through the same model and comparison. Ordinary example tests belong in ordinary test files.

An oracle checks one history at a time. Orders between transactions belong to formal models.

## Formal models

A formal model checks one thing. It checks the order of steps when two things happen at the same time, or when time crosses a deadline. It does not check business rules, UI, or anything inside a single request. It comes in two forms, and both try every possible order at a small size without Java, which is banned on this host.

- A `.tla` model is a small hand-written TLA+ description of the steps, not our code. `everystate`, a TLC-compatible checker written in Rust, checks it.
- A `.tla.ts` harness imports the code itself. [tla-ts](https://www.tla-ts.com/docs) translates the harness and everything it imports to TLA+. Prefer it when the rule is pure logic with no transaction or lock, because it cannot drift from the code.

| Model | Steps it shuffles | What must always hold | Size |
| --- | --- | --- | --- |
| `AgentWrite` | Two agent writes and one revoke. Each write reads grants, passes the approval gate, consumes the approval and commits | `ApprovalAtMostOnce`: one approval lets at most one write commit. `NoWriteAfterRevoke`: once `revokeDelegation` returns, no write that was already running commits | 2 writers, 1 revoke, 36 states |
| `Delegation` (`.tla.ts`) | Clock ticks, revoke, use | `noUseAfterExpiry`, `noUseAfterRevocation`, `liveDelegationGrants` | time 0 to 3, expiry at 2, 28 states |
| `Reorg` | Clock ticks, apply | `AppliedImpliesDue`, `AppliedAtMostOnce`, `NewParentImpliesApplied` | time 0 to 3, effective at 2 |

How `AgentWrite` maps to `apps/api/src/access/access-live.ts`:

| Model step | Code |
| --- | --- |
| `ReadGrants` | `compileForSubject` inside `write` or `writeMany`. `repo.loadDelegations` reads `FOR SHARE OF agent_delegations`, and `repo.loadSeats` reads seats `FOR SHARE`, both in `packages/db/src/access/access-repo.ts` |
| `Gate` | `agentApprovalGate` checks that the delegation is active and the approval is pending, unexpired and approved |
| `Consume` | `repo.consumeApproval` runs `UPDATE approvals SET status = 'consumed' WHERE id = ? AND status = 'pending'` |
| `Commit` | The `db.withTenant` transaction commits after the write body |
| `RevokeUpdate`, `RevokeCommit` | `revokeDelegation` updates `revoked_at`. The update waits while any writer holds the share lock |

The model constants are the guards. `LockDelegation` is the `FOR SHARE` on `loadDelegations`. `ConsumeChecksPending` is the `status = 'pending'` condition. `Delegation` has no mapping table, because `models/delegation.tla.ts` calls `compileGrants` for an agent subject and so runs `intersectWithDelegation` in `packages/access/src/grants.ts`. `Reorg` models the due check in `list_due_reorg_tenants()` in `packages/db/migrations/20261208162946_unit_b_tenant/migration.sql`. No code applies change events yet, so its `Apply` step describes the intended applier.

`packages/verify/src/formal.ts` asserts these for each model.

1. The real configuration, with every guard on, passes every invariant.
2. Each guard turned off breaks the invariant named for it. A variant that still passes means the model cannot see that guard. For a `.tla.ts` harness, the runner copies `packages/access/src`, replaces the guard's condition with `false` in the copy, and checks the harness against the copy. A guard condition that no longer appears exactly once in the file fails the run.
3. For a `.tla` model only, `models/traces/<Model>.good.jsonl` conforms and `<Model>.bad.jsonl` does not. The traces are written by hand from the witness test scenarios. They are not recordings of real runs. A harness has no traces. Its `liveDelegationGrants` invariant shows that a live delegation does grant, so a compiler that grants nothing cannot pass.

A `.tla` model is not the code, so it needs a witness, which is a Postgres test that drives the real code through the bad order. Without the witness, a passing model says nothing about the code. A harness runs the code, and its coverage entry still names the test that guards the same rule.

- `AgentWrite`: "revoking a delegation waits for an approved agent write in flight" and "approval is single-use and the write audits the actor chain" in `apps/api/test/access/access-live.test.ts`. The race test uses two fibers, a `Deferred` inside the write body, and lock waits read from `pg_stat_activity`.
- `Delegation`: "is dead at the exact expiry and revocation instants" in `packages/access/test/access.test.ts`.
- `Reorg`: the due listing tests in `packages/db/test/reorgs/reorg.test.ts`.

Writing a harness:

- A top-level `let` is state. An exported function that changes state is an action. An exported function that returns a boolean is an invariant.
- Call the code under test from actions only. `effect` fills caches on first use, so an invariant that calls it changes the program's state and `tla-ts` rejects the run. The same caches make `Delegation` count 28 states where the clock and revocation alone make 14.
- A run that skips an export fails in `formal.ts`, because the states behind that export were never visited.
- `tla-ts` needs Node, which `mise.toml` pins. Each run needs a 4 GB heap (`formal.ts` sets `NODE_OPTIONS`) and takes about 20 seconds. More than one worker multiplies the memory.

```sh
bun run check:formal
bun packages/verify/src/formal.ts Delegation
bun packages/verify/src/formal.ts AgentWrite
packages/verify/node_modules/.bin/everystate packages/verify/models/AgentWrite.tla -config packages/verify/models/AgentWrite.cfg -workers 2
```

The last command prints a counterexample as numbered states. To see a harness counterexample, run `NODE_OPTIONS=--max-old-space-size=4096 packages/verify/node_modules/.bin/tla packages/verify/models/delegation.tla.ts -workers 1`. Retell it as steps in the code's words, for example "w1 reads grants and passes the gate, the owner revokes and the revoke returns, w1 commits". Then decide which side is wrong.

- **Real bug.** Each step maps to code in the table above, and Postgres allows that order under read committed. Write the witness test first and watch it fail on Postgres, then fix the code. The revoke race was found this way.
- **Model error.** A step has no code behind it, or the model allows an order the code forbids. Fix the model, then confirm the guard-off variant still breaks its invariant.

Keep the invariant as it is until you know which one it is. A model weakened until it passes proves nothing.

When a change touches code a model covers, `bun run proof` runs that model and its witness. Update a `.tla` model and the mapping table in the same commit as the code. A new guard gets a variant in `formal.ts`: a constant for a `.tla` model, or the guard's source text for a harness. Model a new lifecycle only when it has several actors and an order that tests rarely reach. Candidates are an approval decided while a write runs, invite acceptance, and credential rotation. Local runs stay at `-workers 2`.

## End to end journeys

A journey drives the real app against its own API and its own Postgres container, on free ports. It never touches a dev stack or another run. The same journey file runs on the web in Chromium (Playwright) and on Android in an emulator ([agent-device](https://agent-device.dev)). `bun run proof` starts the stack, runs the journeys on the web, and stops the stack. Use the commands below to drive one journey or to debug one.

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
| `toggle-delete-task` | Sign-in, toggling done, the `Done` filter, deleting the task | `create-task` |
| `pickers` | Sign-in, a free-entry tag typed in the tag sheet and stored on a seed task, then priority High and that tag picked from their sheets on a second task, stored tag and priority read from Postgres after reload | `create-task` |

- Target what a person sees or hears, never an element id. Ids do not reach the Android accessibility tree. Visible text takes `text`, such as `Sign up`, `Continue`, `+ New Task`, `Create Task`, `Done`. A field or a value takes `label`, such as `Email`, `Password`, `Task Title`, `Total tasks`, `Completed tasks`, `Delete Verify the web journey`.
- A target must match one element on every platform. When two elements share a name, change the copy or add an `aria-label` that contains the visible text. Never put an `aria-label` on a password field, because Android copies the field's text into the label.
- On Android, a labelled element that also shows text is named `label. text`. The driver accepts that form.
- Clicking a task title toggles it. There is no checkbox to target.
- `Total tasks` counts the current user's tasks only. Use `sql` to see every tenant's rows.
- Sign-up with an existing email stays on the auth screen. A reused run fails `create-task` for that reason. Start a new run.

To add a journey, write the steps from the user's side and run it. Change one `has` or `equals` to a wrong value and see `FAILED`, then change it back. Add the journey to the coverage list with its `needs`.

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

```ts
{
  id: "revoke-waits-for-writes",
  rule: "A revoke never returns while an approved agent write is still open.",
  covers: ["apps/api/src/access/access-live.ts", "packages/db/src/access/access-repo.ts"],
  check: { kind: "model", model: "AgentWrite", witness: ["apps/api/test/access/access-live.test.ts"] },
  sawFail: "LockDelegation off breaks NoWriteAfterRevoke. The race test failed with revoke-returned before the fix.",
}
```

- `covers` holds globs of the code that can break the rule.
- `check.kind` is `test`, `oracle`, `model`, `journey`, `websweep` or `compiled`. A journey's steps live in `packages/verify/journeys/<id>.json`, and its `needs` names journeys that must run first. A `websweep` entry runs `packages/verify/src/websweep.ts` on the same stack as the selected journeys. A `compiled` entry runs its named journeys against the compiled server binary on its own `--compiled` stack.
- `sawFail` records how someone saw the check fail. Models and oracles also fail on purpose on every run, through guard-off variants and calibration tests.

Add an entry when you add an oracle, a model or a journey, or a test that guards a rule a later change could break without anyone noticing. `packages/verify/test/coverage.test.ts` fails when an entry names a missing file, model, journey or sweep script, when a glob matches no file, or when a journey runs before one it needs.

## Proof

| Command | Runs |
| --- | --- |
| `bun run proof` | Lint, format and `tsc` 7, plus every entry whose `covers` matches a file changed since `main`, including uncommitted files |
| `bun run proof <id>...` | The named entries only, plus the journeys they need |
| `bun run proof --journeys` | Every journey |
| `bun run proof --all` | `bun run check`, then every journey |
| `bun run proof --list` | Prints the coverage list |

`--run <name>` names the evidence folder. The default is `local`. Journeys need Docker and a Chromium. On this shared host, wrap long runs with `systemd-run --user --scope -q -p MemoryMax=8G -p CPUQuota=200%`. The `web-adaptive-sweep` entry covers `packages/shared-app/src/shared/ui/**`, `packages/shared-app/src/pages/**` and `packages/shared-app/src/app/**`. A change under one of those paths runs the sweep in the default scoped proof. A sweep failure fails proof. The proof row names the first failing widths and the sweep report lists every failure.

Every run writes `artifacts/verify/<run>/report.md`. It holds one row per check, with its rule, result and evidence. Under the table it lists changed source files that no entry covers. An uncovered file is not a failure. It tells the reviewer that nothing named guards that change. Paste the report into the PR's Proof section.

The scoped run is never the only safety net. CI runs every check on every PR, so a stale `covers` glob causes a late failure, not a missed one. CI uploads `artifacts/verify/` from the `journeys` job, so each PR links its own screenshots and step logs.

## Limits

- Android journeys run only by hand. iOS and desktop hosts have no driver.
- Formal models hold only at their small sizes. A `.tla` model can drift from the code. The coverage list makes a covered change run its model, but someone still has to update the model.
- The formal traces are hand-written.
- `bun test` cannot run the `@effect/vitest` suites today. Tooling decisions and their revisit triggers live in `docs/ci.md`.
