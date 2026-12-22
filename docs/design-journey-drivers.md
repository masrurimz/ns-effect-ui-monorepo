# One journey format, one driver per platform

Status: accepted for implementation, 2026-12-10. Research behind it: `docs/research/agent-first-mobile-e2e.md`.

## Goal

A journey in `packages/verify/journeys/` runs unchanged on the web and on Android. The web keeps Playwright. Android uses [agent-device](https://agent-device.dev). The stack, the `sql` readback, the evidence folder and the report stay the same. iOS, Linux and macOS use the same agent-device driver later. Windows has no driver yet.

## What the docs check settled

| Fact | Source | Consequence |
| --- | --- | --- |
| `id=` on Android matches a resource-id. NativeScript `testID` is only a view tag, and the `id` attribute sets the JS-only `view.id` | [agent-device selectors](https://agent-device.dev/docs/selectors), `@nativescript/core/ui/core/view/index.android.js`, `packages/ui-nativescript/src/internal/styles.ts:260` | Journeys cannot target `id`. They target the accessible name or the visible text |
| Android builds a labelled view's description as `label + ". " + text` when the two differ | `@nativescript/core/application/helpers.android.js` `applyContentDescription` | A labelled control that also shows text has the name `Delete X. ✕` on Android and `Delete X` on the web |
| MasonHost names an unlabelled button by its own text | `packages/ui-nativescript/src/MasonHost.ts` `refreshAccessibilityLabels` | Text buttons need no `aria-label` |
| An empty Android text field exposes its placeholder as its label. After typing, it exposes the value | Probe on 2026-12-10, `snapshot -i` | A field that has no `aria-label` is found by its placeholder only while it is empty |
| `find label <q>` matches a label that contains the query and prefers an exact match. `label="<q>"` selectors match the whole field only | [agent-device selectors](https://agent-device.dev/docs/selectors) | The Android driver can match `Delete X. ✕` from the name `Delete X` |
| `client.apps.install`, `open({ relaunch })`, `capture.screenshot`, `command.wait`, `interactions.find/fill/press`, `observability.logs`, `sessions.close` exist in the Node API | [Node.js API](https://agent-device.dev/docs/client-api) | The driver calls the API directly. No CLI shell-out |
| The mobile API URL is a build-time define, default `http://10.0.2.2:3000` | `apps/mobile/vite.config.mts` | The APK for journeys is built once against a fixed device port, and each run maps that port with `adb reverse` |

## Product/UX

The person here is a developer or an agent who runs one journey on one platform and reads the evidence.

### First draft

```mermaid
flowchart LR
  A[stack.ts up run] --> B[build verify APK]
  B --> C["drive.ts journey run --platform android"]
  C --> D[steps.log + PNGs + logs]
  D --> E{VERIFIED?}
  E -- no --> F[failed-NN.png + doctor]
```

Journey authors name controls by what a person sees or hears, not by DOM ids.

| Journey target today | New target | App change |
| --- | --- | --- |
| `id auth-mode-sign-in` / `-sign-up` | `text "Sign in"` / `text "Sign up"` | The submit button reads `Continue`, so the tab text is unique |
| `id email-input` | `label "Email"` | `aria-label="Email"` on the input |
| `id password-input` | `label "Password"` | None. The web reads `<label for>`, Android reads the placeholder. No `aria-label`, because Android would copy the typed password into the description |
| `id submit-auth-btn` | `text "Continue"` | Button text `Continue` in both modes |
| `id new-task-btn` | `text "+ New Task"` | None |
| `id stat-total` / `stat-done`, `has` | `label "Total tasks"` / `label "Completed tasks"`, `has` | `aria-label` on the number. Android reads `Total tasks. 0`, which also carries the value for `has` |
| `id task-composer-dialog` | `text "New Milestone"` | None |
| `id draft-title-input` | `label "Milestone Title"` | `<label for>` (missing today, an accessibility bug) and `aria-label` |
| `id submit-task-btn` | `text "Create Task"` | None |
| `id filter-done` / `-active` / `-all` | `text "Done"` / `"Active"` / `"All"` | The stat caption `Done` and the priority chart series `Done` both become `Completed`, so the filter text is unique. U1 found the chart collision through a Playwright strict-mode failure |
| `label "Delete …"` | Unchanged | None |

### Simplified

```diff
 flowchart LR
   A[stack.ts up run] --> B[build verify APK]
-  B --> C["drive.ts journey run --platform android"]
+  B --> C["drive.ts journey run android"]
   C --> D[steps.log + PNGs + logs]
   D --> E{VERIFIED?}
   E -- no --> F[failed-NN.png + doctor]
```

The platform is a positional argument after the run, so the web command stays as it is today.

### Held

- Every state still has an answer. The empty list, the created task, the reload, a failed step with its screenshot, and app errors in the log all keep their evidence.
- A wrong target fails with the candidate list from agent-device, or with Playwright's strict-mode error. Both name the near misses.
- Every new name passes WCAG 2.5.3. The accessible name contains the visible text, or the control shows no text.

## Structure

### First draft

```text
packages/verify/
  journeys/*.json                 extended: id targets replaced
  src/journey.ts                  new: Step, Target, Driver types
  src/drive.ts                    extended: runner only, picks a driver
  src/drivers/web.ts              new: Playwright code moved out of drive.ts
  src/drivers/android.ts          new: agent-device driver
  src/drivers/index.ts            new: platform -> driver registry
  src/android-apk.ts              new: builds the verify APK
  package.json                    extended: agent-device dependency
packages/shared-app/src/pages/
  sign-in/ui/sign-in-page.ts      extended: labels, Continue
  tasks/ui/tasks-page.ts          extended: labels, label for, Completed
  app/app.test.ts                 extended: new copy
.agents/skills/verify/SKILL.md    extended: Android journeys
```

Leverage. `journey.ts`: nothing in the repo shares types between the runner and the drivers, and drive.ts is an entry script with top-level work, so drivers cannot import from it. `drivers/web.ts`: the code exists in `drive.ts`, so this is a move. `drivers/android.ts`: agent-device's own `replay` runs `.ad` scripts but not our journey format, our `sql` step or our evidence layout, so a thin driver over its Node API is the smallest fit. `android-apk.ts`: the repo has `ns run android` only. A build needs `API_BASE_URL` set, which one documented command covers as well.

### Simplified

```diff
 packages/verify/
   journeys/*.json                 extended: id targets replaced
   src/journey.ts                  new: Step, Target, Driver types
   src/drive.ts                    extended: runner only, picks a driver
   src/drivers/web.ts              new: Playwright code moved out of drive.ts
   src/drivers/android.ts          new: agent-device driver
-  src/drivers/index.ts            new: platform -> driver registry
-  src/android-apk.ts              new: builds the verify APK
   package.json                    extended: agent-device dependency
 packages/shared-app/src/pages/
   sign-in/ui/sign-in-page.ts      extended: labels, Continue
   tasks/ui/tasks-page.ts          extended: labels, label for, Completed
   app/app.test.ts                 extended: new copy
 .agents/skills/verify/SKILL.md    extended: Android journeys
```

The registry is a two-entry object in `drive.ts`. The APK build is one command in the verify skill: `cd apps/mobile && API_BASE_URL=http://127.0.0.1:43100 bun --bun run ns build android`.

### Held

- The dependency rule holds. Only `packages/verify` imports agent-device. The shared app gains attributes only.
- `drive.ts` stays the one entry point, so `proof.ts` and CI call it unchanged and run the web.

## Data/Flow

### First draft

```mermaid
flowchart LR
  J[journey.json] -->|1 decode Step array| R[runner]
  S[.verify/run/state.json] -->|2 decode State| R
  R -->|3 pick driver by platform| D{Driver}
  D -->|4a web: Target to Playwright locator| P[Chromium]
  D -->|4b android: Target to find query| A[agent-device daemon]
  A -->|5 adb reverse 43100 to apiPort| API[(API + Postgres)]
  R -->|6 sql step via docker exec| DB[(Postgres)]
  R -->|7 log line per step| L[steps.log]
```

The `Driver` shape:

```ts
type Target = { readonly label: string } | { readonly text: string };

interface Driver {
  readonly goto: (path: string) => Promise<void>;
  readonly reload: () => Promise<void>;
  readonly click: (target: Target) => Promise<void>;
  readonly fill: (target: Target, value: string) => Promise<void>;
  readonly expect: (target: Target, has: string | undefined) => Promise<string>;
  readonly expectGone: (target: Target) => Promise<void>;
  readonly shot: (file: string) => Promise<void>;
  readonly errors: () => Promise<ReadonlyArray<string>>;
  readonly close: () => Promise<void>;
}
```

Android semantics:

| Step | agent-device call |
| --- | --- |
| driver start | `apps.reinstall` the APK (clears app data, like a fresh browser), `adb reverse tcp:43100 tcp:<apiPort>`, display 1080x2400 at density 420 (the web driver's viewport counterpart; reset on close) |
| `goto "/"` | `apps.open({ app, relaunch: true })`. Any other path fails, because the app has no deep links |
| `reload` | `apps.open({ app, relaunch: true })`, which keeps data and proves persistence |
| `label` target | Poll `capture.snapshot` for up to 10 s. A node matches when its `contentDescription` (else its label) equals the name or starts with `name + ". "`. `find label` cannot see content descriptions, so it is not used. `fill` keeps matches that are editable or hold exactly one editable descendant, `click` prefers hittable matches, and any remaining ambiguity fails with the candidates |
| `text` target | Selector `text="<text>"`, exact |
| `click` / `fill` | `press` / `fill` on the resolved target, with `--settle` |
| `expect` | `wait` on the target, 10 s. `has` checks that the node's label, value or text contains it |
| `expectGone` | `wait absent` on the target, 10 s |
| `errors` | App log lines at error level from `observability.logs` |

### Simplified

```diff
-  D -->|4a web: Target to Playwright locator| P[Chromium]
-  D -->|4b android: Target to find query| A[agent-device daemon]
+  D -->|4a web: label to getByLabel, text to getByText| P[Chromium]
+  D -->|4b android: label to find label, text to text= selector| A[agent-device daemon]
```

Nothing else to cut. Each transform stays for a reason. Step 1 and step 2 are the boundary decode. Step 3 is the only platform branch. Steps 4a and 4b are the only places that know a selector syntax. Step 5 is the one network hop that differs from the web. Steps 6 and 7 are unchanged.

### Held

- The journey file is the single source. No platform-specific journey copies.
- `sql` and the evidence layout stay in the runner, so a write still needs a reload plus a database read on every platform.
- The port mapping is per device, so two runs on two emulators do not collide.

## Work units

| Unit | Change | Check |
| --- | --- | --- |
| U1 | App labels and copy, journeys move to `label` and `text`, `app.test.ts` updated | `bun run proof --journeys` green on the web. `bun run test` for shared-app green |
| U2 | `journey.ts`, `drivers/web.ts`, `drive.ts` becomes the runner, `id` leaves `Target` | Same web journeys green. `tsc` green |
| U3 | `drivers/android.ts`, agent-device dependency, verify APK | `create-task` VERIFIED on an emulator with `sql` readback. Then `toggle-delete-task` and `tenant-isolation` |
| U4 | Verify skill section and research doc link | `bun run check` green |

U1 and U2 touch disjoint files and run in parallel. U3 needs both.

## What implementation found

- Every device write went out with an empty body. `@nativescript/core` 9.1.4 XHR `send` drops typed-array bodies, and Effect's fetch sends `Uint8Array`. Fixed with a bun patch (`patches/@nativescript%2Fcore@9.1.4.patch`). A capture proxy showed `content-length: 0` before and the JSON body after.
- Typed text never reached app state. MasonKit beta.135's Android `isComposing` getter calls a native method the shipped library lacks, and the `TypeError` aborted every input event. Fixed with a bun patch (`patches/@triniwiz%2Fnativescript-masonkit@1.0.0-beta.135.patch`). MasonKit 1.0.0-rc.8 calls the native `isComposing()` method, so the pin moved to rc.8 and the patch was dropped.
- The driver sets a standard phone display (1080x2400 at density 420), so journeys run at the same size on every emulator.
- The priority chart series label `Done` collided with the `Done` filter on the web. It became `Completed`.

## Open questions

- The submit text `Continue` is a product copy change. The alternative is a role key in `Target`, which costs a schema field on every platform.
- Proof and CI run the journeys on the web only. Android journeys run locally by command.
