export type Check =
  | { readonly kind: "test" | "oracle"; readonly files: readonly string[] }
  | {
      readonly kind: "model";
      readonly model: string;
      readonly witness: readonly string[];
    }
  | { readonly kind: "journey"; readonly needs: readonly string[] }
  | { readonly kind: "compiled"; readonly journeys: readonly string[] }
  | { readonly kind: "websweep" };

export interface Entry {
  readonly id: string;
  readonly rule: string;
  readonly covers: readonly string[];
  readonly check: Check;
  readonly sawFail: string;
}

export const coverage: readonly Entry[] = [
  {
    check: { kind: "websweep" },
    covers: [
      "packages/shared-app/src/shared/ui/**",
      "packages/shared-app/src/pages/**",
      "packages/shared-app/src/app/**",
    ],
    id: "web-adaptive-sweep",
    rule: "Home, account, the composer and pickers stay readable and reachable across widths, short windows, 400% zoom and 200% text.",
    sawFail:
      "The Priority sheet measured 132px wide on a 390px viewport before the sheet width fix. The sweep failed at 320 to 767px and the 1024 coarse cell with 'saved tag SweepTag row not visible when the tag picker opens' before the sheet query split, and passed at dialog widths on the same stack. The UI audit also failed 81 named checks on inline picker panels inside the composer dialog before expansive pickers became contained, hit-testable popovers. The short window and 200% text cells failed 99 checks before the composer dialog scrolled and rows wrapped. Plants on Home (a 1200px nowrap line and a -me-10 card, uncommitted) were missed at 390 and 820 when overflow checks used boxes clipped by every scroll ancestor, and were reported as past viewport and past viewport-16 at both widths once horizontal clipping was scoped to the phone tab strip and the swipe task row. The 8px inset applies only to the shell panel edge and the phone bar dock; content inside the panel keeps 16px. With a private FONTCONFIG_FILE mapping Adwaita Sans and Inter to DejaVu Sans, the zoom400 cell failed at 320 with 'text cut Members' on the dashboard and 'text cut Workspaces' on the account page, both on the fixed-width phone tabs; after the tabs were sized to their labels the same cell passed with that font and at 200% text. A planted off-screen div (start-full in the phone bar, uncommitted) failed the 390 sweep in 13 states as 'past viewport div PlantedOverflow [390,501]' once overflow was recorded before off-screen elements were skipped; the plant was removed. A 9999 selector exits 1 naming the known selectors instead of passing with no cells, and a run with no cells fails the report. Removing the retry click in clickMenuItem made the 768 rail cell fail with 'missing surface: 768 menu All' on the base build, exposing the rail stack toggle that closed the menu on the pin click (finding 3); the handler setting the open id instead of toggling is the fix. The same failure also showed the opener's first click at rail width lands on the branch link, which navigates to the branch landing page where the pages trigger then exists, so the opener now prefers the pages trigger, clicks the branch link only when no trigger or expand button is present, then hovers the rendered pages trigger (the popover opens on hover; a press pins it within the kit 500ms patience and dismisses it after, so the sweep does not press the trigger at all) and requires the item visible with no retry.",
  },
  {
    check: {
      files: ["apps/mobile/src/virtual-list/track-virtual-list.test.ts"],
      kind: "test",
    },
    covers: ["apps/mobile/src/virtual-list/**"],
    id: "native-virtual-list",
    rule: "The native list mount renders a window of rows, lands key jumps, and keeps the on-screen row in place when rows are added above it.",
    sawFail:
      "Jumps sent on animation frames alone never landed, and a key jump followed by a prepend lost its row, before their fixes. The Android benchmark failed prepend-keeps-row in every run on main until the list waited for the layout pass to end, and the layout pass test scrolls to 2800 instead of staying at 2000 without that wait.",
  },
  {
    check: {
      files: ["packages/db/test/access/scope-equivalence.oracle.test.ts"],
      kind: "oracle",
    },
    covers: [
      "packages/access/src/**",
      "packages/db/src/access/scope-where.ts",
      "packages/db/src/orgs/**",
    ],
    id: "scope-filter",
    rule: "The SQL scope filter returns exactly the tasks the independent scope rule allows, for every user and task action in the oracle grammar, and translates list and compound forbid conditions.",
    sawFail:
      "Calibrations reject allow-all, deny-all, prefix subtree, self without owner, own_org as subtree, ignored overrides, ended seats, ignored forbids and ignored grants. Porting to @tanstack/oracles found that an in-list condition failed on Postgres and that a negation passed as a plain condition was dropped, and both failed the law before their fixes. Planted bugs in seat validity, seat ownership and self versus own_org coverage each failed it.",
  },
  {
    check: {
      files: ["apps/api/test/access/invite-roles.oracle.test.ts"],
      kind: "oracle",
    },
    covers: [
      "packages/domain/src/access.ts",
      "apps/api/src/access/access-live.ts",
      "apps/api/src/access/invites-live.ts",
    ],
    id: "invite-role-assignment",
    rule: "Only a role the table allows can invite or assign a role, and accept and revoke apply the inviter's current seats.",
    sawFail:
      "Planted bugs that let officers assign officers, skip the inviter recheck on accept, or skip the assign check on revoke each failed the oracle.",
  },
  {
    check: {
      files: ["apps/api/test/access/invite-lifecycle.oracle.test.ts"],
      kind: "oracle",
    },
    covers: [
      "apps/api/src/access/access-live.ts",
      "apps/api/src/access/invites-live.ts",
      "packages/db/src/access/access-repo.ts",
    ],
    id: "invite-lifecycle",
    rule: "An invite is accepted once, by the invited account, while pending and unexpired; re-inviting and revoking end it, and each change is audited.",
    sawFail:
      "Planted bugs that accept revoked invites, skip the email check, keep the older invite pending, or audit a revoke that changed nothing each failed the oracle.",
  },
  {
    check: {
      files: [
        "apps/api/test/access/agents.test.ts",
        "apps/api/test/access/members.test.ts",
      ],
      kind: "test",
    },
    covers: [
      "apps/api/src/access/access-live.ts",
      "packages/db/src/access/access-repo.ts",
    ],
    id: "agents-and-approvals",
    rule: "An approval covers one agent, one delegation and one exact request, expires, and needs an approver who may do the action; only owners manage agents, credentials and delegations.",
    sawFail:
      "Before the fix, agent creation checked a hierarchy no org has, so the workspace chair was refused. A gap check removed the approval expiry, payload and approver checks one at a time, and every earlier test still passed.",
  },
  {
    check: {
      files: ["apps/api/test/access/tenant-selection.oracle.test.ts"],
      kind: "oracle",
    },
    covers: [
      "apps/api/src/access/tenant-selection.ts",
      "packages/access/src/grants.ts",
      "packages/db/src/access/access-repo.ts",
      "packages/db/migrations/**",
    ],
    id: "tenant-membership",
    rule: "The chosen tenant is one that the caller's live seats or enabled agent rows hold, and tenant membership, grants and the member list agree on which seats are live.",
    sawFail:
      "Planted bugs that trust a requested tenant, pick one of several tenants, count only seats with no end date in tenant membership or the member list, or keep a seat live at its end instant each failed the oracle.",
  },
  {
    check: {
      files: ["apps/api/test/access/invites.test.ts"],
      kind: "test",
    },
    covers: [
      "packages/domain/src/requested-tenant.ts",
      "apps/api/src/access/invites-live.ts",
      "apps/api/src/access/tenant-selection.ts",
    ],
    id: "invite-tenant-selection",
    rule: "A forged x-tenant-id is refused, invites stay inside the caller's tenant, and only an eligible role holder can invite, accept or revoke.",
    sawFail:
      "Before the fix no caller passed a requested tenant, so multi-tenant callers failed every request, and the chair-only create path made an accepted member's task creation fail with a database error; both failed the invite integration tests before their fixes.",
  },
  {
    check: {
      kind: "model",
      model: "AgentWrite",
      witness: ["apps/api/test/access/access-live.test.ts"],
    },
    covers: [
      "apps/api/src/access/access-live.ts",
      "packages/db/src/access/access-repo.ts",
    ],
    id: "revoke-waits-for-writes",
    rule: "A revoke never returns while an approved agent write is still open, and one approval lets at most one write commit.",
    sawFail:
      "LockDelegation off breaks NoWriteAfterRevoke on every run. The race test failed with revoke-returned before the FOR SHARE fix.",
  },
  {
    check: {
      kind: "model",
      model: "Delegation",
      witness: ["packages/access/test/access.test.ts"],
    },
    covers: ["packages/access/src/grants.ts"],
    id: "delegation-lifetime",
    rule: "A delegation grants nothing at or after its expiry or revocation instant.",
    sawFail:
      "Removing the expiry or the revocation guard from a copy of grants.ts breaks its invariant on every run.",
  },
  {
    check: {
      kind: "model",
      model: "Reorg",
      witness: ["packages/db/test/reorgs/reorg.test.ts"],
    },
    covers: ["packages/db/src/reorgs/**", "packages/db/migrations/**"],
    id: "reorg-due",
    rule: "A dated org change applies only once it is due, and only once.",
    sawFail: "DueGuardWorks off breaks AppliedImpliesDue on every run.",
  },
  {
    check: { kind: "journey", needs: [] },
    covers: [
      "apps/web/src/**",
      "packages/shared-app/src/**",
      "apps/api/src/auth/**",
      "apps/api/src/tasks/**",
      "packages/identity/src/**",
      "packages/db/src/tasks/**",
      "packages/verify/src/drive.ts",
      "packages/verify/src/journey.ts",
      "packages/verify/src/drivers/**",
    ],
    id: "create-task",
    rule: "A new user signs up, creates a task that survives a reload and is stored, and Back from the composer and from charts (opened by clicking the Charts menu item by text) returns to the task list without leaving the app.",
    sawFail:
      "With Total tasks expected at 2 after the create, the journey failed at that step.",
  },
  {
    check: { kind: "journey", needs: ["create-task"] },
    covers: [
      "packages/shared-app/src/pages/tasks/**",
      "apps/api/src/access/**",
      "apps/api/src/tasks/**",
      "packages/db/src/access/**",
      "packages/db/src/tasks/**",
      "packages/db/migrations/**",
    ],
    id: "tenant-isolation",
    rule: "A second user sees none of the first user's tasks.",
    sawFail:
      "With Total tasks expected at 1 for the second user, the journey failed at that step.",
  },
  {
    check: { kind: "journey", needs: [] },
    covers: [
      "packages/shared-app/src/pages/members/**",
      "packages/shared-app/src/pages/invite/**",
      "packages/shared-app/src/shared/api/**",
      "packages/shared-app/src/shared/auth/**",
      "packages/contracts/src/access/**",
      "apps/api/src/access/**",
      "packages/db/src/orgs/**",
    ],
    id: "invite",
    rule: "An owner invites an email as Member; the mail link opens the invite page, a mismatched account sees the mismatch message, the invited person signs up on that page and accepts, sees and creates tasks in the shared workspace, switches workspaces, and the owner sees the task. A member cannot list invites and sees no error or invite form. A revoked invite link shows as no longer valid.",
    sawFail:
      "Before the disabled fix the journey failed at the Send invite click with 'element is not enabled' because an empty disabled attribute still disabled the idle buttons. The access client tests failed with a 401 and a 500 both reporting 'Cannot reach the server' before the failure mapping split.",
  },
  {
    check: {
      files: ["apps/api/test/access/invites.test.ts"],
      kind: "test",
    },
    covers: [
      "apps/api/src/access/access-live.ts",
      "packages/shared-app/src/pages/members/ui/members-page.ts",
    ],
    id: "invite-needs-confirmed-email",
    rule: "A person whose email is not confirmed cannot create an invite, and the Members page shows no invite form until they confirm it.",
    sawFail:
      "Before the guard the HTTP test got 200 for an unconfirmed owner's invite instead of the refused 422.",
  },
  {
    check: { kind: "journey", needs: ["create-task"] },
    covers: [
      "packages/shared-app/src/pages/tasks/**",
      "apps/api/src/tasks/**",
      "packages/db/src/tasks/**",
    ],
    id: "toggle-delete-task",
    rule: "A returning user marks a task done, no longer sees the undated finished task on Home, finds it listed plainly in the Done view, brings it back with Undo after a delete, and deletes it from the list and the database.",
    sawFail:
      "With the row count expected at 1 after the delete, the journey failed at that step.",
  },
  {
    check: { kind: "journey", needs: ["create-task"] },
    covers: [
      "packages/shared-app/src/shared/ui/blocks/picker-*.ts",
      "packages/shared-app/src/shared/ui/*.ts",
      "packages/shared-app/src/pages/tasks/**",
      "packages/shared-app/src/pages/charts/**",
      "packages/shared-app/src/app/app.ts",
      "packages/shared-app/src/styles/**",
    ],
    id: "pickers",
    rule: "At phone width the composer is a full screen and its priority and tag pickers are bottom sheets. A signed-in user picks a priority and a tag from those sheets, types a new tag as free entry, sees both selections, picks a due date and time in the date picker, and the created tasks survive a reload and are stored with their tags, priority, and due instant in UTC, shown back in local time. Opening the tag sheet with a tag already picked shows every saved tag, not only that tag. On expansive web the tag popover keeps the selected tag separate from the typed query, so reopening it after typing without picking lists every saved tag with the selection checked. The due popover heading, month nav, calendar grid, and time field share one left edge.",
    sawFail:
      "Before the free-entry value fix, the journey failed at the seed-tag sql step with General stored instead of PickerTag. With the stored tag expected to be WrongTag after picking PickerTag, the journey failed at that sql step. With the due-date expectation set to -99 before this change, the journey failed at the due-date step. On a reused stack the sheet journey failed at the seed-tag sql step with the tag returned twice for the duplicated seed title, so saw-fail runs use a fresh stack. The web adaptive sweep measured the Priority sheet at 132px wide on a 390px viewport before the sheet width fix. At 390px the pickers journey failed at step 43 with two saved tags, and the failure screenshot showed the search box holding Feature with only the Feature row visible. The websweep failed at every sheet width and the 1024 coarse cell with 'saved tag SweepTag row not visible when the tag picker opens' and passed at dialog widths on the same stack. The UI audit popover checks failed before the query split with the typed PartA query holding the selection (coreSelected=false, input PartA) and the due grid 71px right of its heading with an opaque square positioner, and passed after.",
  },
  {
    check: { kind: "journey", needs: ["create-task"] },
    covers: [
      "packages/shared-app/src/app/**",
      "apps/web/src/**",
      "apps/mobile/src/main.ts",
      "packages/verify/src/drive.ts",
      "packages/verify/src/journey.ts",
      "packages/verify/src/drivers/**",
    ],
    id: "routing",
    rule: "Typed routes drive the composer and charts: deep links and reloads restore the screen at /tasks/new and /charts, browser Back returns to /, and creating a task replaces the composer entry so Back does not reopen it. Menu clicks open /tasks/today from Tasks and /tasks/upcoming from Upcoming by name, a reload keeps /tasks/upcoming, Back returns to /tasks/today, and a closed sidebar stays closed (Open sidebar) after reload.",
    sawFail:
      "Before routing the composer shared the / URL, so browser Back from the composer left the app to about:blank (measured on main), and the url steps expecting /tasks/new and / could not pass. The expectComposerDialog step failed at 1440px wide after opening from the task list: the composer rendered as a full page with no open dialog and no task list behind it while the snapshot query was pending, because presentation read width 0 before the snapshot arrived. A timed probe measured the same page presentation for about 150ms after reload at /tasks/new before the snapshot landed and flipped it to the dialog. The rewritten journey failed on the pre-shell build at step 10 (click text Home, waiting for getByText('Home')), while the rewritten create-task journey passed on the same stack.",
  },
  {
    check: { kind: "websweep" },
    covers: [
      "packages/shared-app/src/shared/ui/blocks/shell/**",
      "packages/shared-app/src/shared/device/**",
      "packages/shared-app/src/app/navigation/**",
      "packages/shared-app/src/app/app.ts",
    ],
    id: "shell-menu",
    rule: 'Every menu page (Home, Tasks All, Charts, Members, Account settings) is reachable by clicking its menu item at every width; the sidebar and the phone bar are never both visible; the current page is the only aria-current="page" among visible menu items. The sweep captures Home, Tasks All, Members, Account settings, the open menu sheet, the workspace switcher and search.',
    sawFail:
      "On the pre-shell build the rewritten sweep failed at every width with 'missing surface: <width> menu All' (38 failures; fit cells failed with 'missing surface: <width> menu Account'), while the coarse cell that never used the old header buttons still passed. Observed on run shellproof1 before the shell landed. The floating sidebar at tablet width had no Close sidebar button: the app Play test expecting it failed there before the fix and passes after, closing the floating sidebar and returning Open sidebar; a live browser check at 820px passed open, close visible, close, open again. The sweep now captures a floating state at 600 to 1023px that opens with Open sidebar and closes with Close sidebar. While the rail menu was open, both its trigger and the current row carried aria-current page (2 visible); the sidebar Play test counts exactly 1 in the open and closed rail and failed before the trigger stopped carrying it while open.",
  },
  {
    check: { kind: "websweep" },
    covers: [
      "packages/shared-app/src/shared/ui/blocks/shell/**",
      "packages/shared-app/src/shared/device/**",
      "packages/shared-app/src/styles/**",
    ],
    id: "phone-bar-clearance",
    rule: "At phone widths the last row of a long page can scroll clear of the bottom bar, the Undo toast does not cover the bar, and opening search with the keyboard (Control+K) and pressing Escape returns focus to the search trigger. Bar elements may float over content by design, but text inside the bar is still checked against other text in it.",
    sawFail:
      "On the pre-shell build the sweep failed at shell navigation ('missing surface: 320 menu All') before any phone-bar check ran, because the old app had no bottom bar and no menu to measure against. Observed on run shellproof1 before the shell landed.",
  },
  {
    check: { kind: "compiled", journeys: ["create-task", "routing"] },
    covers: [
      "apps/api/src/server.ts",
      "apps/api/src/main.ts",
      "apps/api/package.json",
      "package.json",
      "packages/db/src/migrate.ts",
    ],
    id: "compiled-server",
    rule: "The compiled binary serves the API and the embedded web build from one port, deep links restore their screens, and unknown /api and /rpc paths still return 404 instead of the app shell.",
    sawFail:
      "With the embedded root resolved one level off, every web route returned 404 while /api/health stayed 200 (measured in the prototype and again in the first compiled migrator build, which failed with ENOENT scandir '/$bunfs/migrations/'). With the SPA fallback unguarded, an unknown /api path with Accept: text/html returned index.html with 200 instead of 404 (measured in the prototype). A binary built without --asset now fails at boot with EmbeddedWebMissing instead of serving 404s (measured).",
  },
  {
    check: { kind: "journey", needs: [] },
    covers: [
      "packages/identity/src/**",
      "packages/shared-app/src/pages/forgot-password/**",
      "packages/shared-app/src/pages/reset-password/**",
      "packages/shared-app/src/pages/verify-email/**",
      "packages/shared-app/src/pages/account/**",
      "packages/shared-app/src/pages/sign-in/**",
      "packages/shared-app/src/pages/sign-up/**",
      "packages/shared-app/src/shared/auth/**",
      "packages/verify/src/stack.ts",
      "packages/verify/src/drive.ts",
    ],
    id: "account",
    rule: "A new user verifies their email from a real mail link, signs out, resets a forgotten password from a real mail link, is refused with the old password and accepted with the new one, and a second user on the same browser never sees the first user's tasks. Reset answers never reveal whether an address has an account.",
    sawFail:
      "With the verified status expected as Verified! the journey failed at step 24 waiting for that text, after the real Mailpit verification link and the created task passed. Measured during development on a fresh stack.",
  },
  {
    check: { kind: "journey", needs: [] },
    covers: [
      "packages/shared-app/src/pages/sign-in/**",
      "packages/shared-app/src/pages/invite/**",
      "packages/shared-app/src/shared/auth/**",
      "packages/verify/src/drive.ts",
      "packages/verify/src/journey.ts",
      "packages/verify/src/drivers/**",
    ],
    id: "email-code",
    rule: "A new person signs in by a six-digit email code, gives a name, signs out, and signs in again by code with no name step; one wrong code is refused with a plain message and the right code still works. Answers never reveal whether an address has an account.",
    sawFail:
      "With the name-step title expected as 'What is your name?' the journey failed at step 11 waiting for that text, after the real Mailpit code signed the new person in. Measured on a fresh stack; restored and verified.",
  },
];
