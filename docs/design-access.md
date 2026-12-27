# Authorization design for ns-effect-ui

Status: built. The requirements, invariants, decisions, rejected alternatives and the tests that guard them live in `.ael/`. Read them with `ael inspect --kind decision` or `ael contract <file>`. This page keeps the design walkthrough.

## Problem

Today one function decides access: `can(subject, action)` in `packages/domain/src/access.ts`. It reads one global role per user (`viewer`, `editor`, `admin`). Better Auth's `admin` plugin stores that role in `user.role`.

Three things go wrong:

- The role is global. The function cannot express "the chair of org A may edit tasks in A and in the orgs below A".
- A new user is a `viewer` and can only read. The only way to create an admin is to edit the database by hand.
- The client cannot ask "may I delete this row" without a server call.

The template is the base for an AKH community platform and a separately branded AI-first ERP. The ERP needs independent people, ledger, site, and practice hierarchies. AKH needs a structure hierarchy. Agents need delegated access without impersonating their users.

## Requirements

Functional:

1. A product declares named org hierarchies and kind nesting rules. A user holds seats in orgs. Each seat carries a role.
2. A policy table maps role and action to a scope in a named hierarchy. The scopes, from narrowest to widest, are `none`, `self`, `own_org`, `subtree`, and `tree`.
3. Per-org overrides can only widen access, up to a ceiling. Some roles and actions are locked.
4. The same pure decision runs on the server, in the browser, and on the phone.
5. Postgres filters lists before returning rows. Each resource stores a typed path column for each hierarchy it uses.
6. Every denial and allowed write is audited. Agent reads are audited too. Agent writes require an approval.
7. Tenant isolation applies to every tenant table through Postgres row-level security. Tenant branding stays outside the access engine.
8. Dated org edges and module capabilities support reporting. Current materialized paths determine hierarchy access. Resource facts include immutable capability-owner snapshots.

Constraints you set:

- Effect first. Policies and checks are typed TypeScript and Effect code.
- Based on a standard, or inspired by one.
- Developer experience first. A typo in an action name fails the compile.

Non-functional:

- A decision is synchronous and pure. It does no IO.
- Reads load a request snapshot of the subject's seats and overrides. Writes reload and lock the relevant authorization facts in their transaction.
- No WebAssembly. The iOS runtime may not run it, and the Cedar WASM package is 12.9 MB.
- Postgres runs every list filter. The API never loads rows and then filters them in memory.
- A bulk write uses one guarded update and one bulk audit insert after authorization facts are locked.

## Standards used

| Standard | What the design takes | What the design leaves out |
| --- | --- | --- |
| [OpenID AuthZEN Authorization API 1.0](https://openid.net/specs/authorization-api-1_0-final.html) (Final, 11 Jan 2026) | The vocabulary: `subject`, `action`, `resource`, `context`, `decision`. The HTTP endpoints `POST /access/v1/evaluation` and `POST /access/v1/evaluations`. The metadata document at `/.well-known/authzen-configuration`. | The three search endpoints, until a caller needs them. |
| NIST SP 800-162 and XACML roles (AuthZEN cites both) | Four roles. The enforcement point (PEP) is the handler. The decision point (PDP) is `decide`. The information point (PIP) is the fact loader. The administration point (PAP) is the override table. | The XACML policy language. |
| [Cedar](https://www.cedarpolicy.com) evaluation rules | Deny by default. A `forbid` always beats a `permit`. Resources sit in a hierarchy. Every decision names the rules that decided it. | The Cedar language and its WASM engine. |
| [Workday organizations](https://doc.workday.com/workday-education/en-us/course-manuals/hcm-core-for-administrators/organizations-and-hierarchies.html) and [Oracle HCM trees](https://docs.oracle.com/en/cloud/saas/human-resources/faigh/hcm-trees.html) | Independent named hierarchies and constrained kinds. | A full HCM product model. |
| [OFBiz PartyRole](https://github.com/apache/ofbiz-framework/blob/trunk/applications/datamodel/entitydef/party-entitymodel.xml) | Dated roles on an org, represented as module-owned capability tables. | General party relationships for now. |
| [Postgres row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) | Forced tenant isolation in the database. | RLS as a replacement for action and scope checks. |
| [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization), [RFC 8693](https://www.rfc-editor.org/rfc/rfc8693.html), and [OWASP ASI03](https://genai.owasp.org/agentic-applications-2026/asi03-identity-and-privilege-abuse/) | Scoped delegation, the `act` chain, and agent identity controls. | Trusting an agent prompt as authorization. |
| [Ory Kratos and Ory Keto](https://www.ory.com/docs/products/products-overview) | Identity and access management stay separate. Kratos owns identity. Keto owns permissions. | A single bearer-token authenticator for every client. |

AuthZEN calls the access target a `subject`. Audit also names the `actor` that performed the request. For a user these identify the same user. For an agent the actor is the agent and the subject is its delegating user.

`packages/identity` owns who is calling. It owns users, sessions, bearer tokens, agent principals and delegations, and API keys. `packages/access` owns what a caller may do. Org structure is not a package. It stays in the `orgs` feature folder in each of domain, contracts, db, and api. In `packages/db`, dated reorg tables (`org_edges`, `org_change_events`) and the reorg repository live in the opt-in `reorgs/` folder, and `org_capabilities` lives in the opt-in `capabilities/` folder. A project that does not need dated reorg history or the example capability table deletes those two folders and their migrations. Agents, delegations, and approvals stay core in `access/`.

## Coverage of access models

| Model | Covered? | How, or what is missing |
| --- | --- | --- |
| RBAC (roles) | Yes | The role × action → scope table. A seat carries the role. |
| Many orgs, any depth, teams | Yes | Each named hierarchy has the tenant root as its root. Users can hold many seats. |
| ABAC (attributes) | Partly | Attributes work in `forbid` conditions and `self`. Permits have no attribute conditions. |
| ReBAC (relations) | Partly | Seats, hierarchy edges, and ownership are built in. Sponsor and partner relationships are deferred. |
| Matrix orgs | Partly | Multiple seats and separate hierarchies cover independent placements. Access through a person's other memberships needs another relation. |

This engine fits products where most access comes from seats in named org hierarchies. Direct resource sharing is deferred.

## Product/UX

Four people use this system: the feature author, the org admin, the end user, and an outside caller such as an MCP client.

### First draft

```text
author   adds an action -> writes permit(action).when(fn) per rule -> calls Access.require in the handler
admin    picks an active seat in an org switcher -> edits role overrides in a screen
user     each screen asks the server which controls to show (AuthZEN batch)
caller   uses /access/v1/evaluation, /evaluations, and /search/*
```

### Simplified

```diff
- author writes permit(action).when(fn) per rule
+ author fills one cell in the role table (role x action -> scope)
+ author writes forbid(...) only for an exception
- admin picks an active seat, and the server stores it in the session
+ all valid seats apply, and the org switcher only filters the screen
- admin edits overrides in a screen (v1)
+ overrides are rows, written by seed data and one API endpoint (v1)
- each screen asks the server which controls to show
+ the app loads its own grants once, then calls can() locally
- /access/v1/search/* (v1)
+ reorgs are dated events that update current paths
```

### What the author writes

This code is a sketch of the proposed API.

```ts
// packages/domain/src/access.ts
export const model = Access.model(
  {
    resources: {
      Org: { read: "org.read" },
      Task: { read: "task.read", owner: true, facts: ["done"] },
    },
    actions: {
      "task.read": { on: "Task", kind: "read", hierarchy: "ledger" },
      "task.create": { on: "Org", kind: "create", hierarchy: "ledger" },
      "task.toggle": { on: "Task", kind: "write", hierarchy: "ledger" },
      "task.delete": { on: "Task", kind: "write", hierarchy: "ledger" },
      "org.read": { on: "Org", kind: "read", hierarchy: "ref" },
      "org.create": { on: "Org", kind: "create", hierarchy: "ref" },
      "org.role.edit": { on: "Org", kind: "write", hierarchy: "ref" },
      "org.seat.assign_member": {
        on: "Org",
        kind: "write",
        hierarchy: "ref",
        context: Schema.Struct({ targetUserId: UserId }),
      },
      // assign_officer, assign_chair, and org.seat.remove have the same shape
    },
    ceiling: "chair",
    // overrides can never widen these
    locked: ["org.create", "org.role.edit", "org.seat.assign_member" /* ... */],
  },
  (policy) => ({
    roles: {
      chair: { "task.read": "subtree", "task.delete": "subtree" /* ... */ },
      officer: { "task.read": "subtree", "task.delete": "self" /* ... */ },
      member: { "task.read": "own_org", "task.delete": "self" /* ... */ },
    },
    forbids: [
      policy
        .forbid(
          "org.seat.assign_member",
          "org.seat.assign_officer",
          "org.seat.assign_chair",
          "org.seat.remove"
        )
        .named("no-self-seat")
        .when(policy.context("targetUserId").eq(policy.subject("id"))),
    ],
  })
);

export const { roles, forbids } = model;

// apps/api write handler
const toggle = (id: TaskId) =>
  access.write(
    "task.toggle",
    { type: "Task", id },
    undefined,
    undefined,
    (task) => toggleTask(task)
  );

// apps/api bulk handler
const toggleMany = (ids: ReadonlyArray<TaskId>) =>
  access.writeMany(
    "task.toggle",
    { type: "Task", ids },
    undefined,
    undefined,
    (before, payload) => toggleTasks(before, payload)
  );

// apps/api list handler
const list = Effect.fn("tasks.list")(function* () {
  return yield* listTasks(yield* access.filter("task.read"));
});

// shared-app view, synchronous
model.can(grants, "task.delete", task) ? deleteButton(task) : null;
```

The compiler enforces eight rules:

- Action names, role names, scopes, and fixed hierarchies must exist in the model. `org.*` and `delegation.create` declare `hierarchy: "ref"` and require an Org reference with a product-declared hierarchy.
- A role that omits an action gets `none` for it.
- `self` is allowed only for an action on a resource type that has an owner. `self` on an `Org` action does not compile.
- An action that declares `context` must receive that context in `write` and in `can`. `filter` and `writeMany` accept only actions that declare no action context. `writeMany` still accepts transport context for an agent's approval id. If an action with a fixed hierarchy receives an Org reference with a hierarchy, that hierarchy must equal the action's fixed hierarchy.
- `require` accepts only `read` actions. `write` accepts `write` and `create` actions. `writeMany` accepts `write` actions.
- A `read` action cannot declare context.
- A forbid condition on a resource column that the model does not list under `facts` does not compile.
- `toggleTask` takes the locked resource that `access.write` passes to it. `toggleTasks` takes the locked rows and payload that `access.writeMany` passes to it. A handler that skips the check does not compile.

### Policy table to ratify

This table is the template's example. AKH keeps its own table.

| Action | Resource | chair | officer | member |
| --- | --- | --- | --- | --- |
| `task.read` | Task | subtree | subtree | own_org |
| `task.create` | the Org that will hold the task | subtree | own_org | own_org |
| `task.toggle` | Task | subtree | own_org | self |
| `task.delete` | Task | subtree | self | self |
| `org.read` | Org | tree | tree | tree |
| `org.create` | the parent Org | subtree | none | none |
| `org.role.edit` | Org | own_org | none | none |
| `org.seat.assign_chair` | Org | subtree | none | none |
| `org.seat.assign_officer` | Org | subtree | none | none |
| `org.seat.assign_member` | Org | subtree | own_org | none |
| `org.seat.remove` | Org | subtree | none | none |
| `org.move` | source Org and target parent Org | subtree on both | none | none |
| `org.kind.create` | tenant root Org | own_org | none | none |
| `org.invite` | inviting Org | subtree | own_org | none |
| `delegation.create` | anchor Org | subtree | own_org | own_org |

Points about this table:

- Each role has its own assign action. The table then states who may hand out which role, and no role can hand out a role above the ones its row allows. No extra rank rule is needed.
- `chair` is the ceiling role. Its scope in every row is at least as wide as every other role's scope. A test checks this.
- A chair of org A can make a second chair of A, and either chair can remove the other. Say so if AKH's rule that the chair is fixed should apply here too.
- `org.move` checks the source and target parent in the edge's hierarchy, which is the Org reference's hierarchy. `delegation.create` checks each anchor in that anchor's hierarchy. It can delegate only actions the user holds, intersected with the requested anchors as described below.
- An invite names one role. The inviter must pass `org.invite` and the assign action for that role on the target org in every hierarchy where the org has a current placement. The same all-hierarchy requirement applies to direct seat assignment. An invite cannot grant a role the inviter cannot assign.
- Granting an approval requires a fresh snapshot and a successful `decide` for the approved action and resource. The approver must be a human other than the delegating user.

Locks:

- No override applies to the `chair` role.
- No override applies to `org.create`, `org.move`, `org.kind.create`, `org.invite`, `org.role.edit`, any `org.seat.*` action, or `delegation.create`.
- No override has the scope `tree`.
- An override cannot give a role a wider scope than the `chair` row gives for the same action. The chair of an org therefore cannot hand out more than the chair holds.
- Nobody can assign or remove their own seat. The `no-self-seat` forbid enforces this rule for direct seat changes. Invite acceptance rejects the inviter as the accepting user.

## Structure

### Packages after the change

| Package | Holds | Depends on |
| --- | --- | --- |
| `packages/access` | The model, grant compiler, fixed pure `decide`, filters, schemas, and client `can` | `effect` |
| `packages/domain` | Product hierarchies, kind rules, role table, and forbids | `access` |
| `packages/db` | Tenant-scoped orgs, seats, paths, delegations, approvals, audit, and `scopeWhere`, plus opt-in `reorgs/` (dated edges and change events) and `capabilities/` (`org_capabilities`) folders | `access`, `domain` |
| Product modules | Their own dated capability tables and immutable owner snapshots | `db`, `domain` |
| `packages/identity` | Users, sessions, bearer tokens, agent principals, delegations, and API keys | `db` |
| `apps/api` | `AccessLive`, subject and tenant middleware, authorization handlers, and AuthZEN endpoints | packages above |
| `packages/shared-app` | The user's grants and views that call the access package's `can` | `access`, `domain`, `contracts` |

`packages/access` has no IO and no database import. The browser and the phone run the same file as the server.

The model, the role table, and the forbids are code in `packages/domain`, and the client bundle includes them. Treat them as public. Only seats and overrides are private data.

### The `Access` service

| Method | Returns | Use |
| --- | --- | --- |
| `require(action, ref)` | `Effect<Authorized<Action, Resource>, Forbidden \| NotFound>` | Check one resource before a read |
| `write(action, ref, context, payload, body)` | `Effect<A, Forbidden \| NotFound \| DatabaseError \| E>` | Check and change one resource in one transaction. `context` carries the action context and, for an agent, its approval id. The body receives the locked resource and the decoded payload and returns the changed row as `after`; AccessLive writes the audit `before`/`after`. |
| `writeMany(action, refs, context, payload, body)` | `Effect<ReadonlyArray<WriteChange>, Forbidden \| DatabaseError \| E>` | Change many rows of one type with one guarded statement. `context` carries an agent's approval id. `payload` is the decoded request payload. The body receives the locked before rows and the payload, and returns one `WriteChange` per id with `id` and `after`. AccessLive writes an audit row with the before and after values for each change. If any requested id is refused, AccessLive rolls back the transaction and fails with `Forbidden`. |
| `acceptInvite(input)` | `Effect<void, DatabaseError \| InviteRejected>` | Accept an invite in the invite's tenant. Input is `tokenHash`, `email`, and `userId`. The lookup uses the `SECURITY DEFINER` `invite_by_token` function. Inside one `withTenant` transaction AccessLive locks the invite, checks it is unused and unexpired and that the email matches and the acceptor is not the inviter, reloads the inviter's seats and overrides with locks, and runs `compileGrants` and `decide` in TypeScript for `org.invite` and the role's assign action in every hierarchy of the target org. On allow it inserts the seat, marks the invite used, and writes the audit. On deny it returns `InviteRejected` and the invite stays unused. |
| `filter(action)` | `Effect<ScopeFilter>` | Limit a list query to the rows the subject may read |
| `check(items)` | `Effect<ReadonlyArray<Decision>>` | Answer questions and grant nothing. Each item has its own action, ref, and context. The AuthZEN endpoints use it. |
| `grants` | `Effect<Grants>` | Send the subject's own grants to the client |

- `Access.layerTest` takes fixed grants and fixed resource facts. It runs `decide` on them, and it runs each body without a transaction and without an audit row. Tests of the domain logic then need no database.
- `Forbidden` carries a decision id and the names of the rules that decided, such as `no_grant` or `forbid:no-self-seat`. A reason never holds data about another user.
- `require` and `write` hide resources the subject cannot see. When the decision is deny, they run `decide` a second time with the resource type's `read` action and the same facts. If that answer is also deny, the error is `NotFound`. Otherwise the error is `Forbidden`. The second call does no IO. For `task.create` and `org.create` the resource is an Org, so the `read` action is `org.read` and uses the original action's hierarchy.
- Read grants are a request snapshot. Every write reloads and locks seats and other mutable authorization inputs inside its transaction.
- The service accumulates denials outside handler transactions. Middleware records them after the handler, even when it catches the error. Allowed writes are audited in their transaction. Agent reads, including list and `check` calls, are also recorded. A failed required audit fails the operation closed.

## Data/Flow

### First draft

```mermaid
flowchart TD
  R[Request] --> A[Better Auth: session and active org]
  A --> M[Middleware loads active seat]
  M --> F[Load facts: resource org path, copied onto every resource row]
  F --> D[evaluate permit and forbid functions]
  D --> S[Service]
  D --> L[Audit every decision]
  UI[Client] --> B[AuthZEN batch per screen]
```

### Simplified

```diff
- session stores an active org
+ the request loads all valid seats
- resource paths live only in orgs
+ each resource has one indexed typed path column per hierarchy it uses
- evaluate permit and forbid functions
+ decide reads grants and forbids as data
- audit every human read
+ audit denials, allowed writes, and all agent reads
- org path is fixed after creation
+ a dated reorg updates current paths atomically
```

### Request flow

1. The transport authenticates a user or agent and selects the tenant from the request host's branded domain, or from `x-tenant-id` for first-party clients.
2. Before setting RLS context, the transport checks that the subject holds at least one valid seat in that tenant, except for `accept_invite`. It calls one `SECURITY DEFINER` function backed by a `tenant_members` view owned by a role that bypasses RLS. The function exposes only the membership check. The database transaction then sets `app.tenant_id` locally. Invite acceptance runs through the bootstrap path before tenant context to create the invitee's first seat.
3. `AccessLive` loads valid seats and overrides. For an agent it intersects the user's grants with the delegation.
4. For a read, the service loads current placements and calls `decide`. A list uses `scopeWhere` with the same grants and forbids.
5. For a write, the service locks and reloads mutable authorization inputs, locks the resource, and calls `decide`. An agent also needs a valid approval and an authorized approver.
6. The service executes an allowed write and inserts its audit row in the same transaction. Middleware records denials and agent reads.
7. A denied single-resource request returns `NotFound` when its read decision also denies. Otherwise it returns `Forbidden`.

### Tables

| Table | Columns | Notes |
| --- | --- | --- |
| `orgs` | `id`, `tenant_id`, `kind_id`, `name`, `ends_at` | The root org id is the tenant id. It is not necessarily a legal company. |
| `org_kinds` | `tenant_id`, `id`, `base_kind` | The product seeds a closed set of base kinds. A tenant subtype references one base kind and inherits its constraints. |
| `org_edges` | `tenant_id`, `hierarchy`, `parent_id`, `child_id`, `valid_from`, `valid_to`, `change_event_id` | Dated hierarchy edges. Intervals are half-open and must not overlap for a child in one hierarchy. |
| `org_paths` | `tenant_id`, `hierarchy`, `org_id`, `path` | Current materialized paths. Unique on `(tenant_id, hierarchy, org_id)` and `(tenant_id, hierarchy, path)`. |
| `org_change_events` | `tenant_id`, `id`, `effective_at`, `actor_id` | One reorg event groups all edge changes at one UTC instant. |
| `seats` | `tenant_id`, `id`, `user_id`, `org_id`, `role_key`, `valid_from`, `valid_to` | A user can hold many seats. |
| `role_overrides` | `tenant_id`, `org_id`, `role_key`, `action`, `scope` | Applies only to seats in that org. |
| Module capability tables | `tenant_id`, `org_id`, `valid_from`, `valid_to`, module columns | Accounting owns `ledger_owner`, for example. The core does not read these tables. |
| `agent_delegations` | `tenant_id`, agent and delegating user ids, allowed actions, hierarchy anchors, expiry, revocation | A delegation is bounded by the human's current grants. |
| `approvals` | `tenant_id`, id, agent, `delegation_id`, approver, action, resource, `hierarchy`, `context`, digest, expiry, status | An approval binds one exact write and delegation and is consumed atomically. The approver is judged with the stored hierarchy and context. |
| `access_decisions` | `tenant_id`, `id`, `at`, `actor_id`, `subject_id`, `act_chain`, `approval_id`, `action`, `resource_type`, `resource_id`, `decision`, `reasons`, `before`, `after` | The last two fields are JSONB snapshots. The app role cannot update or delete audit rows. |
| Resource tables | `tenant_id`, owner and typed hierarchy path columns | A resource has at most one placement in each declared hierarchy. |

The product declares a closed list of hierarchies, base kinds, and allowed parent kinds per hierarchy. A tenant may add subtype rows, but cannot add base kinds or widen nesting rules. Edge writes take a transaction-scoped advisory lock for `(tenant_id, hierarchy)`. Under that lock the application validates kind nesting, tenant membership of both endpoints, cycles, and one parent per child at any instant. The database retains unique and check constraints. A change to `orgs.kind_id` takes the same lock for each affected hierarchy and rechecks its edges.

Org ids contain only `a-z` and `0-9`. Paths use dot-separated ids and `"C"` collation. Each resource stores its current placement path in a typed column on its own table. A reorg with `effective_at <= now` applies in its own transaction. An `apply-reorgs` Effect job runs on a 1-minute `Schedule`. It calls the `SECURITY DEFINER` function `list_due_reorg_tenants(now)`, which returns only tenant ids with due events. For each tenant, the job uses the normal app role, sets `app.tenant_id` locally, and applies due events. Times are UTC instants. Access uses old paths until the job commits the event. Under normal operation the scheduling delay is at most 1 minute, plus job execution and lock wait; failures can extend it. Each event updates affected org and resource paths atomically and never early. History supports reporting and audit, not access checks. Backdated corrections rebuild current paths atomically.

Each module contributes actions, their hierarchy declarations, role rows, and resource definitions through one composition point in `packages/domain`. The module adds its own dated capability table. At create, the module resolves the nearest capable ancestor in the action's hierarchy and locks the capability row `FOR SHARE`. It stores the owner org id on the resource and never rewrites it, including after a reorg or capability expiry. If no required owner exists, the write fails. Capability intervals cannot overlap for the same org and capability. Access never reads capability tables. The owner snapshot reaches `decide` only as a resource column declared in `facts`.

Global users and sessions belong to identity and can have seats in multiple tenants. Tenant-associated auth data and every tenant table have `tenant_id`. Cross-tenant identity lookup and sign-up use a separate narrowly privileged bootstrap path, not the app role. Each tenant query runs in a transaction that sets `app.tenant_id` with transaction-local scope. Enable and force RLS on each tenant table. A restrictive policy checks `tenant_id = current_setting('app.tenant_id', true)` for reads and writes, with a permissive policy granting the intended operations. A missing setting denies access. The app role is neither table owner nor `BYPASSRLS`, and has no `UPDATE` or `DELETE` privilege on audit rows. Foreign keys include `tenant_id` where needed to prevent cross-tenant references. Branding is tenant-keyed application configuration, never data in `packages/access`.

A seat is valid in its half-open date interval while its org has not ended. Ended orgs retain resources and remain reachable from ancestor grants. Root creation occurs through sign-up or seed data. A child org creator gains no extra seat.

### Decision rules

A grant is `{ action, scope, anchor, seatId, source }`. An org anchor is `{ kind: "org", hierarchy, path }`. `Grants` includes the tagged subject, version, and grants. Each `org.*` action and `delegation.create` takes its hierarchy from its Org reference `{ type: "Org", id, hierarchy }`. Every other action declares one fixed hierarchy in `Access.model`. For an action that takes its hierarchy from the reference, each valid seat grants in each hierarchy where its org has a current placement. For any other action, a seat grants only in the action's fixed hierarchy when its org has a current placement.

`org.invite` and the three `org.seat.assign_*` actions must pass in every hierarchy where the target org has a current placement, not only the hierarchy in the supplied reference. `delegation.create` runs one check per anchor, using that anchor's hierarchy. Every anchor check must pass.

`compileGrants` builds the grants in three steps:

1. For each valid seat, take the role's row from the role table.
2. For each `role_overrides` row of that seat's org and role, add one more grant. An override never replaces a grant. An override that is narrower than the role's row has no effect.
3. Drop every override that breaks a lock: an override on the `chair` role, an override on a locked action, an override with the scope `tree`, an override with `self` on a resource type that has no owner, and an override that is wider than the `chair` row for the same action.

For an agent, intersect each user grant `G` with each delegation anchor `D` in the selected hierarchy. The action must also be in the delegation's allowed actions. Expiry or revocation ends all delegated grants. `self` remains `self`, subject to the same anchor coverage and ownership test. For the other scopes, use these rules in order:

1. If `D` is inside `G`'s coverage, return `subtree` at `D` for `subtree` or `tree`. Return `own_org` at `D` for `own_org` only when `D` equals `G`'s anchor.
2. Otherwise, if `G`'s anchor is inside `D`, retain `G`.
3. Otherwise, return no grant.

| User grant       | Delegation anchor | Result           |
| ---------------- | ----------------- | ---------------- |
| `subtree` at A   | A.B               | `subtree` at A.B |
| `tree` at A      | A.B               | `subtree` at A.B |
| `own_org` at A   | A.B               | none             |
| `own_org` at A.B | A                 | `own_org` at A.B |
| `self` at A.B    | A                 | `self` at A.B    |
| `subtree` at A.B | A.C               | none             |

`decide` then applies the Cedar rules:

1. If the action declares context and a value is missing, the answer is deny.
2. If a `forbid` matches, the answer is deny.
3. Otherwise, if a grant for the action covers the resource, the answer is allow.
4. Otherwise the answer is deny.

A resource carries placements `{ hierarchy, path }`. Each decision selects its hierarchy from its Org reference for `org.*` actions and `delegation.create`, or from its fixed declaration for all other actions. A grant can cover only the placement in that hierarchy. Missing placements deny. `P` is that placement's path and `A` is the anchor path. The table descriptor maps the hierarchy to its typed path column.

| Scope | Covers the resource when | SQL form in `scopeWhere` |
| --- | --- | --- |
| `none` | never | `false` |
| `self` | `P` equals `A`, and the delegating user owns the resource | `path_column = $A AND owner_id = $user` |
| `own_org` | `P` equals `A` | `path_column = $A` |
| `subtree` | `P` equals `A`, or starts with `A` followed by a dot | `path_column = $A OR (path_column > $A \|\| '.' AND path_column < $A \|\| '/')` |
| `tree` | `P` and `A` share the hierarchy root | the `subtree` form with the root of `A` |

Each scope in the order `none`, `self`, `own_org`, `subtree`, `tree` covers everything the scope before it covers.

The range in the `subtree` form is the prefix rule. `/` is the character after `.` in byte order, and `path` uses the `"C"` collation. The range therefore holds exactly the paths that start with `A.`, and a plain B-tree index on `path` serves it.

Worked example. The `task.*` actions use the `ledger` hierarchy. A user is chair of A and member of A.B in that hierarchy. Someone else owns a task in A.B.

- `task.delete`: the chair grant is `subtree` with anchor A, and A.B is inside A. The answer is allow, and the audit row names the chair seat.
- If the user held only the member seat, the grant would be `self`. The user does not own the task, so the answer is deny. The member can read the task, so the error is `Forbidden`.

Three properties follow from the rules, not from a convention:

- **An override can only widen.** Overrides add grants, and a grant can only allow.
- **A lock cannot be bypassed.** Step 3 of `compileGrants` drops the override before `decide` runs.
- **An override cannot reach above its org.** Step 3 drops an override with the scope `tree`. Every override is therefore capped at `subtree` of the seat's own org.

A role key or an action in the database that the model does not know grants nothing, and the server logs it.

### List queries

`access.filter("task.read")` returns a `ScopeFilter` with the subject, matching grants, and forbids. `scopeWhere` drops grants covered by a wider grant in the same hierarchy. It maps each remaining anchor to the resource table's path column, joins grant predicates with `OR`, and excludes matching forbids. Each subtree grant uses one indexed path range plus its equality case. A grant whose hierarchy has no mapped path column translates to `false` for that grant, as in `decide`. The table descriptor type requires a path column for every hierarchy used by the table's actions, so a missing mapping fails compilation. An untranslatable forbid fails closed.

Forbid conditions use a closed set of operators: `eq`, `neq`, `in`, `and`, `or`, and `not`. They compare resource columns, subject fields, and context values. A list filter has no context, so `filter` accepts only actions without context, and the compiler rejects the others. Every condition that can reach `scopeWhere` therefore has a SQL form.

A condition can read only the resource columns that the model lists as `facts` for that resource type. The fact loader loads those columns, `scopeWhere` maps them to table columns, and resource responses carry them to the client.

Lists page by key on `(created_at, id)`. A list does not return a total count, because a count reads every row in scope.

### Writes and bulk operations

**One row.** `access.write` runs these steps in one transaction:

1. Set the transaction-local tenant. For edge writes, take the `org_paths` advisory lock.
2. Reload and lock the subject's seats and overrides, followed by the approver's seats and overrides for an agent write. Then lock the delegation and approval as needed.
3. Lock the resource rows and their current path rows. A create locks its parent placement and authorization inputs. Seat removal, override changes, reorg activation, and delegation revocation acquire conflicting locks on the same rows.
4. Compile grants from the locked facts and call `decide`. For an agent write, require the approval's `delegation_id` to match the calling delegation. Recompute its digest and compare it with the stored digest. Call `decide` for the approver on the exact action and resource.
5. On allow, run the body, consume the approval if present, insert the before and after audit row, and commit. On deny, roll back and retain the denial for middleware.

The approval digest is SHA-256 over canonical JSON with sorted keys and Schema-encoded values for `{ action, resource: ref, context: decodedContext, payload: decodedRequestPayload, delegation_id }`. The agent passes the approval id inside `context`; it is transport metadata and is excluded from `decodedContext` before hashing. Approval creation and write validation use the same encoding and inputs. Bulk writes use the deduplicated ids as the resource ref and bind the complete decoded payload.

The locks prevent a concurrent revocation or reorg from passing the check and committing before the write. Acquire locks in this order: tenant context, `org_paths` advisory lock for edge writes only, the subject's seats and overrides, the approver's seats and overrides, delegation, approval, then resource rows with their current path rows. Approval expiry, delegation expiry, and seat expiry are checked at the decision instant. No lock can stop time passing after that instant.

A `write` inside another transaction becomes a savepoint. The denial is still recorded, because the list lives outside every transaction.

**Many rows, one action, no action context.** `access.writeMany(action, { type, ids }, context, payload, body)` runs four steps in one transaction. The transport context carries an agent's approval id.

1. `writeMany` reloads and locks authorization inputs as for one row, removes duplicate ids, and builds a `ScopeFilter` limited to those ids. An agent needs an approval bound to the exact deduplicated set and decoded payload.
2. `body` runs one guarded update. A locked CTE selects old rows `FOR UPDATE`; `UPDATE ... RETURNING` joins those old rows to return each id and its before and after values.
3. When every id came back, `writeMany` inserts all audit rows in one statement and commits.
4. When an id did not come back, `writeMany` rolls back and fails with `Forbidden`. The error carries the number of ids that did not come back. It does not say which ids, or whether a row was refused or does not exist. An id that does not exist is counted and recorded like a refused id.

Authorization inputs remain locked through commit. Audit rows name every grant in the filter, not the grant that allowed each row. Agent bulk writes require an approval for the complete operation.

**Many rows with context per row.** The handler calls `access.write` once per row inside one transaction. This path sends several statements per row. Version 1 has no shortcut for it.

**Bulk create.** The handler calls `access.write` once on the parent org and inserts all rows in the body. It inserts one audit row per created id in one statement, with the after value only.

### Performance

These measurements predate the amendment. They measured a single hierarchy and paths joined through `orgs`, not the new RLS, per-resource paths, seat locks, or agent approvals. I measured the SQL forms on Postgres 17.10 with `pgbench` in prepared mode. The data set has 11,051 orgs in four levels and 1,000,000 tasks, about 90 per org. Each number is the median of 5 interleaved runs of 2 seconds with one client. Every list form returned the same 50 ids for one fixed subtree, and every write run inserted one audit row per changed row. No run reported an error.

| Operation | Form | Median (ms) | Range (ms) |
| --- | --- | --- | --- |
| Page of 50, own org, 91 rows in scope | `org_id = $1` | 0.03 | 0.03 to 0.04 |
| Page of 50, subtree of 11 orgs, 1,000 rows in scope | text range | 0.40 | 0.40 to 0.51 |
| Page of 50, subtree of 221 orgs, 20,000 rows in scope | text range (this design) | 4.1 | 4.0 to 5.7 |
| same | `LIKE` prefix | 4.1 | 4.0 to 4.8 |
| same | `ltree` with a GiST index | 4.0 | 3.9 to 4.2 |
| same | org ids passed as an array, two round trips | 2.2 | 2.2 to 2.5 |
| same | path copied onto each task row | 1.0 | 0.9 to 1.5 |
| Page of 50, five subtree grants, about 100,000 rows in scope | one clause per grant (this design) | 0.68 | 0.64 to 0.92 |
| same | one merged subquery | 1.3 | 1.3 to 1.6 |
| Page of 50, whole tree, 1,000,000 rows in scope | text range | 0.26 | 0.25 to 0.30 |
| Write one row with its audit row | transaction with one locked read, 5 statements (this design) | 0.124 | 0.123 to 0.158 |
| same | check, then a transaction with a second check, 6 statements (earlier draft) | 0.166 | 0.157 to 0.189 |
| same | one guarded statement | 0.085 | 0.081 to 0.121 |
| Write 1,000 rows with 1,000 audit rows | one statement that changes the rows and inserts the audit rows | 11.7 | 10.3 to 14.4 |
| Load facts for one row | one query | 0.042 | 0.041 to 0.048 |
| Load facts for 1,000 rows | one query | 3.7 | 3.6 to 4.7 |

What the numbers show:

- **The `text` path costs nothing measurable.** The range form, `LIKE`, and `ltree` differ by less than their run-to-run spread.
- **The slowest list I measured is the 20,000-row subtree.** Postgres reads every row in scope from the `(org_id, created_at, id)` index and sorts them to find the first 50. `EXPLAIN ANALYZE` shows 20,001 index rows read. The time therefore grows with the rows in scope. The whole tree takes 0.26 ms. I infer that the planner walks the `created_at` index there and stops after 50 matches, but I did not capture that plan. I did not measure scopes between 20,000 and 100,000 rows, so the worst case is unknown.
- **Two faster forms exist for that case.** Passing org ids as an array takes 2.2 ms. A path copied onto each task takes 1.0 ms. This amendment uses typed per-hierarchy path columns and accepts the cost of rewriting affected resource paths during a reorg. The revised design has not been measured.
- **One clause per grant is faster than one merged subquery.** I expected the opposite.
- **A bulk write as one statement is about 7 times faster than 1,000 single statements.** The single statements cost 85 ms, which is 1,000 × 0.085 ms and not a run. `writeMany` sends the audit rows as a second statement in the same transaction. I did not measure that form.
- **Loading facts for 1,000 rows in one query is about 11 times faster** than 1,000 single loads, which cost 42 ms (1,000 × 0.042 ms, also arithmetic).
- **The three single-write forms differ by less than 0.1 ms on a local socket.** They send 5, 6, and 1 statements. Over a network the form of this design costs 4 more round trips than the guarded statement. I did not measure over a network. The design keeps the locked read, because a guarded statement cannot tell `NotFound` from `Forbidden` and cannot check an action that has context.

Limits of this measurement:

- One client. No run tested concurrent writers or lock waits.
- The data directory was in memory, and Postgres ran with its default settings. No run touched a disk or a network.
- The host had a load average of 3 to 5 on 16 cores during the runs.
- One data shape. A tree with far more rows per org will give other plans.
- The bulk runs changed rows that earlier runs had changed, and the audit table grew during the runs.
- Not measured: `decide` in TypeScript, the query that loads grants, and the growth of `access_decisions`.

The design needs tenant-aware B-tree indexes on each resource hierarchy path, indexes for pagination and seats, and indexes on current org paths and dated edges. Measure plans with actual tenant and hierarchy distributions.

The original scripts were in `~/pstack-scratch/ns-effect-ui/accessbench`. The earlier measurements do not establish the amended design's performance.

### Client

1. After sign-in, the app calls `GET /api/access/grants`. The response is the user's `Grants`.
2. Resource responses carry the named placements, `ownerId`, and the columns the model lists as facts.
3. Views call `can(grants, action, resource, context)`. `can` runs the same `decide` as the server, with the forbids from `packages/domain`.
4. Every API response carries an `x-access-version` header. The version is a hash of the compiled grants, and the server computes it on every request. The app loads the grants again when the header differs from the version it holds. A new seat, a removed seat, or an expired seat then shows on the next request.

The server checks every request again. The client's answer only shows or hides controls.

### AuthZEN endpoints

- `POST /access/v1/evaluation` and `POST /access/v1/evaluations` call `access.check`. A hidden or missing resource returns a false decision without revealing its existence.
- `GET /.well-known/authzen-configuration` lists the two endpoints.
- The subject type and id must identify the authenticated caller. Another subject returns 403.
- The server decodes context with the action schema and loads all resource facts itself. Missing context returns 400.
- Agent evaluations and reads are audited.

### Identity

- Identity lives in `packages/identity`.
- Remove the `admin` plugin. Keep `bearer`. Identity owns users, sessions, accounts, bearer tokens, agent principals and delegations, and API keys.
- Access owns role grants and the decision. Identity proves who is calling and passes an authenticated subject to it.
- Org structure is not an identity concern. It stays in the `orgs` feature folder in each of domain, contracts, db, and api.
- Sign-up is product configuration. A self-serve product creates a personal tenant root and a `chair` seat in one transaction. An invite-only product such as AKH adds the user to the inviting tenant through an invite. The tenant root is the root of every hierarchy in that tenant.
- Invite creation checks `org.invite` and the role's assign action on the target org in every hierarchy where the org has a current placement. Acceptance uses the bootstrap path because the invitee has no seat yet. SQL never decides: the SECURITY DEFINER function `invite_by_token(token_hash)` only looks the invite up by token hash and returns its tenant, target org, role, inviter, email, expiry, and used marker; EXECUTE is revoked from PUBLIC and granted to the app role. TypeScript then runs one transaction under the app role with `app.tenant_id` set from that lookup: it locks the invite row, checks it is unused and unexpired, the authenticated email matches, and the accepter is not the inviter; it locks and reloads the inviter's seats and overrides in the lock order, runs `decide` again for `org.invite` and the role's assign action in every hierarchy where the target org has a current placement, and on allow inserts the seat, marks the invite used, and audits; on deny it fails with a typed error and the invite stays unused. `list_due_reorg_tenants(now)` stays SECURITY DEFINER and returns tenant ids only.
- Seed data creates one example tree with a board, a committee, and a team. The tests and the demo use it. No environment variable creates a privileged user.

### Migration of existing data

Unit 2 already migrated legacy users and tasks to personal roots and seats. Unit B backfills tenant ids from those roots, assigns the existing tree to the product's default hierarchy, and copies current paths into typed resource columns. It creates dated initial edges and validates all tenant references before enabling forced RLS. Existing role and task behavior must remain intact. Self-serve sign-up creates tenant data through the restricted bootstrap path.

## Tests

Property tests over random org trees, seats, and overrides:

- With no grant, every decision is deny.
- A matching `forbid` denies, whatever the grants are.
- A missing context value denies.
- Adding overrides never turns an allow into a deny.
- An override that breaks a lock changes no decision.
- No override lets a role do what a `chair` seat in the same org cannot do.
- `subtree` never covers a path outside the anchor. `a.b` does not cover `a.bc`.
- For every action without context, `scopeWhere` returns exactly the rows `decide` allows, including multiple hierarchies and agent intersections.
- For every action without context, a bulk statement changes exactly the rows `decide` allows.
- An anchor in one hierarchy never covers a placement in another, even when their path strings match.
- An agent's effective grants never exceed its delegating user's grants, action allowlist, anchors, or expiry.

Example tests:

- Each transport (HTTP, RPC, MCP) returns the same denial for the same request.
- The AuthZEN endpoints accept the request examples from the specification.
- A view hides a control when `can` is false, and the server refuses the same action.
- A seat in an ended committee grants nothing.
- A bulk write that includes one refused row changes no row.
- Two overlapping writes to one task are decided one after the other, and the second is decided on the facts that the first left.
- A denial inside a nested transaction is still recorded, also when the outer code catches the error.
- A bulk write with a duplicate id is not refused for the duplicate.
- RLS denies a missing or mismatched tenant setting, even when a query omits `scopeWhere`.
- A revoked seat, override, or delegation cannot race a write past its transaction lock.
- An inviter cannot accept their own invite.
- A removed inviter's pending invite creates no seat and remains unused.
- An invite or direct seat assignment is denied if the inviter or assigner lacks the required action in any hierarchy where the target org has a current placement.
- Agent writes reject missing, expired, mismatched, reused, or unauthorized approvals. Agent reads produce audit rows.
- A reorg updates current paths without changing a record's materialized capability owner. Historical edges do not affect current decisions.

## Work units

Units 1 and 2 are built. The following units amend them and complete the integration.

| Unit | Work | Check |
| --- | --- | --- |
| A | Extend the engine with named hierarchies, kind rules, tagged agent subjects, bounded delegation, and property tests. Keep `decide` fixed and pure. | Engine property tests cover hierarchy isolation, delegation intersections, forbids, and SQL-equivalent scope semantics. |
| B | Add typed hierarchy paths, dated edges and change events, tenant ids and forced RLS, immutable owner snapshots, audit columns and privileges, approvals, and delegations. | Postgres tests cover RLS under the app role, migrations, reorgs, lock races, audit, and SQL parity with `decide`. |
| C | Use `packages/identity` for identity. Move handlers to `Access`, add tenant and denial middleware, grants and AuthZEN endpoints, and delete legacy domain `can()`. Keep the access package's client `can`. | API and RPC tests cover authorization, transaction rollback, audit, and legacy caller removal. |
| D | Add MCP agent authentication, delegation, approval binding and consumption, and agent read audit. | MCP tests cover expired and revoked delegation, approval failure and replay, user-grant intersection, and agent reads. |

## Deferred extensions

| Deferred feature | Reason and extension point |
| --- | --- |
| Permit-side conditions | The current role table stays SQL-compilable. Add a closed condition language to grants and its matching SQL translation if needed. |
| Cross-org sharing | A seat hierarchy does not express a direct share. Add a `resource` anchor kind and a corresponding SQL predicate with an explicit delegation ceiling. |
| Party relationships | Sponsor and partner links are not hierarchy edges. Add dated typed relationships with constrained endpoints when a product needs them. |
| AuthZEN search endpoints | No caller needs them yet. Add the search endpoints over `scopeWhere` and bounded subject and action queries. |
| Consistency tokens | Reads accept request snapshots. Add a version token and a defined read-after-write contract if clients need stronger consistency. |
| Field-level rules | Row decisions do not redact columns. Add response projections and field policies at the service boundary. |
| Separation of duties | Products have not defined conflicting roles or actions. Add a product-owned constraint checked in the write transaction. |
| Period locks | Accounting periods are module data. Add an accounting-owned transactional check before the write. |
