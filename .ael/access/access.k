import ael
import ael.impl
import ael.ref

ael.Requirement("seat_scoped_access") {
    title = "Seat scoped access"
    statement = "A user acts on records through the seats they hold in named org hierarchies, without a global role."
    description = "One global role cannot say that the chair of org A may edit tasks in A and below it."
}

ael.Requirement("agent_delegated_access") {
    title = "Delegated agent access"
    statement = "An agent acts for a user inside an explicit delegation, and a human approves each agent write."
}

ael.Constraint("pure_portable_decision") {
    title = "Pure portable decision"
    statement = "A decision is synchronous and pure, and runs on the server, the browser and the phone without WebAssembly."
    description = "The iOS runtime may not run WebAssembly, and the Cedar WASM package is 12.9 MB."
    category = "platform"
    scope = [ref.component("access_engine"), ref.component("domain")]
}

ael.Constraint("database_filters_lists") {
    title = "Database filters lists"
    statement = "Postgres filters every list, so the API never loads rows and then filters them in memory."
    category = "resource"
    scope = [ref.component("db_access"), ref.component("api_access")]
}

ael.Invariant("deny_by_default") {
    category = "security"
    title = "Deny by default"
    statement = "A request without a covering grant is denied, and a forbid that reads missing context denies."
    scope = [ref.component("access_engine")]
}

ael.Invariant("forbid_beats_permit") {
    category = "security"
    title = "Forbid beats permit"
    statement = "A matching forbid denies whatever the grants are."
    scope = [ref.component("access_engine")]
}

ael.Invariant("overrides_only_widen") {
    category = "security"
    title = "Overrides only widen"
    statement = "A role override never turns an allow into a deny, never touches a locked action and never exceeds the chair."
    description = "The chair role and org.create, org.move, org.kind.create, org.invite, org.role.edit, every org.seat action and delegation.create are locked. No override has the scope tree."
    scope = [ref.component("access_engine")]
}

ael.Invariant("hierarchy_isolation") {
    category = "security"
    title = "Hierarchy isolation"
    statement = "A grant in one hierarchy never covers a placement in another, even when the path strings match."
    scope = [ref.component("access_engine")]
}

ael.Invariant("path_prefix_boundary") {
    category = "security"
    title = "Path prefix boundary"
    statement = "A subtree grant covers its anchor and paths below a dot boundary, so a.b never covers a.bc."
    scope = [ref.component("access_engine")]
}

ael.Invariant("no_self_seat") {
    category = "security"
    title = "No self seat change"
    statement = "Nobody assigns or removes their own seat."
    scope = [ref.component("domain")]
}

ael.Invariant("agent_within_user") {
    category = "security"
    title = "Agent within its user"
    statement = "An agent never holds more than its user holds now, its allowed actions, its anchors or its expiry."
    scope = [ref.component("access_engine"), ref.component("api_access")]
}

ael.Invariant("sql_filter_matches_decide") {
    category = "security"
    title = "SQL filter matches decide"
    statement = "For every action without context, the list filter returns exactly the rows that decide allows."
    description = "Forbid conditions use only eq, neq, in, and, or and not, so every condition that reaches the filter has a SQL form. An untranslatable forbid fails closed."
    scope = [ref.component("db_access")]
}

ael.Invariant("approval_single_use") {
    category = "security"
    title = "Single use approval"
    statement = "One approval lets at most one agent write commit, bound to one delegation and one digest of the operation."
    scope = [ref.component("api_access"), ref.component("db_access")]
}

ael.Invariant("approver_is_another_human") {
    category = "security"
    title = "Approver is another human"
    statement = "The approver passes decide on a fresh snapshot and is a human other than the delegating user."
    scope = [ref.component("api_access")]
}

ael.Invariant("revoke_waits_for_writes") {
    category = "consistency"
    title = "Revoke waits for writes"
    statement = "A revoke never returns while an approved agent write that read the delegation is still open."
    scope = [ref.component("api_access")]
}

ael.Invariant("bulk_all_or_nothing") {
    category = "consistency"
    title = "Bulk all or nothing"
    statement = "A bulk write with one refused or missing id changes no row and reports only a count."
    scope = [ref.component("api_access")]
}

ael.Invariant("hidden_is_not_found") {
    category = "security"
    title = "Hidden means not found"
    statement = "A denied request on a resource the subject cannot read fails with NotFound, never with Forbidden."
    scope = [ref.component("api_access")]
}

ael.Invariant("audit_denials_and_writes") {
    category = "security"
    title = "Audit denials and writes"
    statement = "Every denial, every allowed write and every agent read reaches the audit log, or the operation fails."
    scope = [ref.component("api_access")]
}

ael.Invariant("tenant_isolation") {
    category = "security"
    title = "Tenant isolation"
    statement = "Forced Postgres row security returns no row of another tenant, even when a query omits the scope filter."
    scope = [ref.component("api_access")]
}

ael.Invariant("invite_needs_current_authority") {
    category = "security"
    title = "Invite needs current authority"
    statement = "Accepting an invite creates a seat only if the inviter, who is not the acceptor, still may assign it in every hierarchy."
    scope = [ref.component("api_access")]
}

ael.Decision("own_engine") {
    title = "Own engine over libraries"
    statement = "Access rules are typed TypeScript in this repo, inspired by AuthZEN and Cedar, with no policy dependency."
    rationale = "Typed policies run on iOS with a small bundle. The repo owns the engine code and loses Cedar's formal analysis tools. It reuses gatehouse-effect ideas: a schema-inferred model, tagged check results, named forbids."
    motivated_by = [ref.constraint("pure_portable_decision")]
    governs = [ref.component("access_engine")]
    rejected_alternatives = {
        cedar_wasm = "A separate policy language as strings, 12.9 MB, and WebAssembly may not run on iOS (not tested)."
        gatehouse_effect = "Pins effect 4.2.0 and is not on npm. Predicates are functions that cannot become SQL filters or reach the client, its first grant wins so a deny cannot stop it, and it checks one resource per call."
        permix = "Its rules are functions, and dehydrate sends scoped rules to the client as false."
        better_auth_plugins = "The organization and admin plugins have flat roles with no scope over a tree."
        opa_openfga = "Each needs its own server process. Neither was researched."
    }
}

ael.Decision("permits_from_role_table") {
    title = "Permits from role table"
    statement = "Permits come only from the role by action table, and conditions exist only on forbid."
    rationale = "One place shows who can do what, and overrides and SQL filters stay simple. A rule such as members toggle only open tasks must be a forbid. Each valid seat contributes its role row, and overrides only add grants."
    motivated_by = [ref.constraint("database_filters_lists")]
    governs = [ref.component("access_engine"), ref.component("domain")]
    rejected_alternatives = {
        permit_predicates = "Function permits and and/or/not combinators cannot become a SQL filter and let the first grant beat a deny."
        rank_rule = "A role rank rule for seat assignment is unneeded when each role has its own assign action."
    }
}

ael.Decision("one_pure_decide") {
    title = "One pure decide function"
    statement = "One fixed pure decide function serves the server, the browser and the phone, and modules never extend it."
    rationale = "Modules declare resource facts, including the stored capability owner. The core never reads capability tables, and a remote decision point can arrive later behind the same service."
    motivated_by = [ref.constraint("pure_portable_decision")]
    governs = [ref.component("access_engine"), ref.component("domain")]
    rejected_alternatives = {
        layer_cedar_and_authzen = "A second decision implementation behind a Pdp service adds a seam no product needs."
    }
}

ael.Decision("client_runs_same_decision") {
    title = "Client runs same decision"
    statement = "The app loads its own grants once and calls can locally, and the server checks every request again."
    rationale = "Views decide synchronously and work offline. Grants can be stale until the next response, and the x-access-version header reloads them. The model, role table and forbids ship to clients, so they are public."
    governs = [ref.component("shared_app"), ref.component("contracts"), ref.component("api")]
    rejected_alternatives = {
        ask_server_per_screen = "A server round trip per screen for which controls to show is slow and useless offline."
    }
}

ael.Decision("all_seats_apply") {
    title = "All valid seats apply"
    statement = "Every valid seat grants at once, and the org switcher only filters the screen."
    rationale = "No session state and no switch endpoint. A user cannot act as only one seat, and the audit row of a single write names the seat that allowed it."
    motivated_by = [ref.requirement("seat_scoped_access")]
    governs = [ref.component("access_engine")]
    rejected_alternatives = {
        active_seat_in_session = "Storing an active org in the session adds state and hides access the user really holds."
    }
}

ael.Decision("hidden_resources_read_as_missing") {
    title = "Hidden reads as missing"
    statement = "A hidden or missing resource answers NotFound and AuthZEN answers false, without revealing existence."
    rationale = "A Forbidden on a resource the subject cannot read would confirm that it exists."
    governs = [ref.component("api_access")]
}

ael.Decision("write_reloads_and_locks") {
    title = "Writes reload and lock"
    statement = "Reads use a request snapshot, and writes reload and lock authorization facts in their own transaction."
    rationale = "Revocations serialize with writes through FOR SHARE locks, at the cost of more locking and contention."
    governs = [ref.component("api_access"), ref.component("db_access")]
    rejected_alternatives = {
        single_guarded_statement = "It saves round trips but cannot tell NotFound from Forbidden and cannot check an action with context."
        snapshot_for_writes = "A revocation or reorg could pass the check and then commit before the write."
    }
}

ael.Decision("typed_path_per_hierarchy") {
    title = "Typed path per hierarchy"
    statement = "Each resource stores one indexed text path column per hierarchy, and a reorg rewrites the affected paths."
    rationale = "One indexed range covers a subtree with the same prefix rule in SQL and TypeScript, and needs no extension. Reorgs apply atomically to current paths, and dated history serves reporting only, so access cannot be evaluated as of a past date."
    motivated_by = [ref.constraint("database_filters_lists")]
    governs = [ref.component("db_access")]
    rejected_alternatives = {
        ltree_or_like = "Measured no faster than a text range."
        org_ids_array = "Faster on a large subtree but costs two round trips."
        path_only_in_orgs = "A join per list was slower than a path copied to each row."
    }
}

ael.Decision("forced_row_level_security") {
    title = "Forced row security"
    statement = "Root org ids are tenant ids, and forced Postgres RLS under a non-owner app role isolates every tenant table."
    rationale = "A missing application filter cannot cross tenants. Every transaction needs a tenant setting and a restricted app role."
    governs = [ref.component("db"), ref.component("api_access")]
    rejected_alternatives = {
        rls_replaces_checks = "RLS isolates tenants but cannot express action and scope rules."
    }
}

ael.Decision("agents_intersect_and_approve") {
    title = "Agents intersect and approve"
    statement = "An agent gets the intersection of its user's grants and its delegation, and each write needs one approval."
    rationale = "A human authorizes each exact agent write, at the cost of latency and operational work. The digest binds action, resource, context, payload and delegation."
    motivated_by = [ref.requirement("agent_delegated_access")]
    governs = [ref.component("access_engine"), ref.component("api_access"), ref.component("identity")]
    rejected_alternatives = {
        trust_agent_prompt = "A prompt is not authorization."
    }
}

ael.Decision("audit_is_append_only") {
    title = "Audit is append only"
    statement = "Audit rows keep actor, human subject, act chain, approval and before and after values, and the app role cannot change them."
    rationale = "Allowed reads and check answers by humans are not audited. Agent reads and checks are."
    governs = [ref.component("api_access"), ref.component("db")]
}

ael.Decision("snapshot_capability_owner") {
    title = "Snapshot capability owner"
    statement = "A module stores the nearest capable ancestor on a record at creation and never rewrites it."
    rationale = "A reorg or a capability expiry must not move who owned the record."
    governs = [ref.component("db")]
}

ael.Decision("product_owns_kinds") {
    title = "Product owns org kinds"
    statement = "The product closes the base kinds and parent rules, and tenants add only constrained subtypes."
    rationale = "A tenant that widens nesting rules could move a subtree grant over records the product did not intend."
    governs = [ref.component("domain"), ref.component("db")]
}

ael.Decision("identity_is_separate") {
    title = "Identity stays separate"
    statement = "Identity owns who is calling, access owns what they may do, and org structure belongs to neither package."
    rationale = "Self-serve sign-up makes an isolated personal root with a chair seat. Invite-only products add users to the inviting tenant. Org tables live in the orgs feature folders."
    governs = [ref.component("identity"), ref.component("db")]
    rejected_alternatives = {
        single_bearer_authenticator = "One authenticator for every client type cannot separate users from agents."
    }
}

ael.Operation(ref.component("access_engine"), "decide") {
    title = "Decide one request"
    statement = "Returns allow or deny with the rules that decided, from grants, forbids and resource facts."
    preserves = [ref.invariant("deny_by_default"), ref.invariant("forbid_beats_permit"), ref.invariant("path_prefix_boundary"), ref.invariant("hierarchy_isolation")]
}

ael.Operation(ref.component("access_engine"), "compile_grants") {
    title = "Compile grants"
    statement = "Turns valid seats, overrides and a delegation into the grants a decision reads."
    preserves = [ref.invariant("overrides_only_widen"), ref.invariant("agent_within_user")]
}

ael.Operation(ref.component("db_access"), "scope_where") {
    title = "Scope list query"
    statement = "Translates a scope filter into the SQL predicate that a tenant list query applies."
    preserves = [ref.invariant("sql_filter_matches_decide")]
}

impl.Bind(ref.component("access_engine").operation("decide")) { code = [impl.symbol("decide", file = "packages/access/src/decide.ts")] }
impl.Bind(ref.component("access_engine").operation("compile_grants")) {
    code = [impl.symbol("compileGrants", file = "packages/access/src/grants.ts"), impl.symbol("intersectWithDelegation", file = "packages/access/src/grants.ts")]
}
impl.Bind(ref.component("db_access").operation("scope_where")) { code = [impl.symbol("scopeWhere", file = "packages/db/src/access/scope-where.ts")] }
impl.Bind(ref.component("db_access")) { code = [impl.symbol("AccessRepo", file = "packages/db/src/access/access-repo.ts")] }

_engine_test = "packages/access/test/access.test.ts"
_domain_test = "packages/domain/test/access.test.ts"
_live_test = "apps/api/test/access/access-live.test.ts"
_invites_test = "apps/api/test/access/invites.test.ts"
_unit_b_test = "packages/db/test/access/unit-b.test.ts"
_oracle_test = "packages/db/test/access/scope-equivalence.oracle.test.ts"

impl.Bind(ref.invariant("deny_by_default")) {
    verified_by = [
        impl.symbol("decide::denies_by_default", file = _engine_test)
        impl.symbol("decide::missing_context_denies_but_a_valid_context_allows", file = _engine_test)
    ]
}
impl.Bind(ref.invariant("forbid_beats_permit")) {
    verified_by = [
        impl.symbol("decide::forbid_wins_over_a_grant", file = _engine_test)
        impl.symbol("authorization_properties::a_forbid_always_beats_a_permit", file = _engine_test)
    ]
}
impl.Bind(ref.invariant("overrides_only_widen")) {
    verified_by = [
        impl.symbol("compilegrants::overrides_never_change_an_allow_into_a_deny", file = _engine_test)
        impl.symbol("compilegrants::no_override_exceeds_the_chair_scope", file = _engine_test)
        impl.symbol("compilegrants::lock_breaking_overrides_change_nothing", file = _engine_test)
        impl.symbol("compilegrants::an_override_on_the_chair_role_is_dropped", file = _engine_test)
        impl.symbol("authorization_properties::a_locked_action_is_never_widened_by_an_override", file = _engine_test)
    ]
}
impl.Bind(ref.invariant("hierarchy_isolation")) {
    verified_by = [impl.symbol("hierarchies_and_kinds::a_grant_never_covers_a_placement_in_another_hierarchy", file = _engine_test)]
}
impl.Bind(ref.invariant("path_prefix_boundary")) {
    verified_by = [
        impl.symbol("decide::a_b_does_not_cover_a_bc", file = _engine_test)
        impl.symbol("scope::path_prefix_uses_the_dot_boundary", file = _engine_test)
    ]
}
impl.Bind(ref.invariant("no_self_seat")) {
    verified_by = [
        impl.symbol("no_self_seat_forbid::a_chair_cannot_assign_themselves", file = _domain_test)
        impl.symbol("no_self_seat_forbid::a_chair_can_assign_someone_else", file = _domain_test)
    ]
}
impl.Bind(ref.invariant("agent_within_user")) {
    verified_by = [
        impl.symbol("delegated_agents::an_agent_s_grants_never_exceed_its_user_s_grants", file = _engine_test)
        impl.symbol("delegated_agents::is_dead_at_the_exact_expiry_and_revocation_instants", file = _engine_test)
        impl.symbol("accesslive_on_postgres::agent_grants_never_exceed_the_delegating_human", file = _live_test)
    ]
}
impl.Bind(ref.invariant("sql_filter_matches_decide")) {
    verified_by = [impl.symbol("scopewhere_agrees_with_the_independent_scope_rule::returns_the_rows_the_independent_rule_allows_on_generated_org_trees", file = _oracle_test)]
    unverified = [
        impl.Gap {reason = "The oracle covers only the three task actions on the ledger hierarchy for user subjects, with no delegation, context or forbid."}
        impl.Gap {reason = "The pin covers the test block only, so a weakened comparison helper beside it passes ael check."}
    ]
}
impl.Bind(ref.invariant("approval_single_use")) {
    verified_by = [impl.symbol("accesslive_on_postgres::approval_is_single_use_and_the_write_audits_the_actor_chain", file = _live_test)]
}
impl.Bind(ref.invariant("approver_is_another_human")) {
    verified_by = [impl.symbol("accesslive_on_postgres::delegating_user_cannot_approve_their_own_delegation", file = _live_test)]
}
impl.Bind(ref.invariant("revoke_waits_for_writes")) {
    verified_by = [
        impl.symbol("accesslive_on_postgres::revoking_a_delegation_waits_for_an_approved_agent_write_in_flight", file = _live_test)
        impl.file("packages/verify/models/AgentWrite.tla", purpose = "NoWriteAfterRevoke and ApprovalAtMostOnce hold for two writers and one revoke, and break when a guard is off.")
    ]
}
impl.Bind(ref.invariant("bulk_all_or_nothing")) {
    verified_by = [impl.symbol("accesslive_on_postgres::writemany_with_one_refused_row_changes_no_row_and_records_one_denial", file = _live_test)]
}
impl.Bind(ref.invariant("hidden_is_not_found")) {
    verified_by = [
        impl.symbol("accesslive_on_postgres::require_fails_notfound_for_a_task_the_read_rule_hides", file = _live_test)
        impl.symbol("accesslive_on_postgres::require_fails_forbidden_when_the_read_is_allowed_but_the_delete_is_not", file = _live_test)
    ]
}
impl.Bind(ref.invariant("audit_denials_and_writes")) {
    verified_by = [
        impl.symbol("accesslive_on_postgres::write_fails_forbidden_runs_no_body_and_records_the_denial", file = _live_test)
        impl.symbol("accesslive_on_postgres::write_changes_the_row_and_records_the_allow_with_its_grant", file = _live_test)
    ]
    unverified = [impl.Gap {reason = "No bound test shows that a failed required audit fails the operation, or that agent reads are audited."}]
}
impl.Bind(ref.invariant("tenant_isolation")) {
    verified_by = [
        impl.symbol("unit_b_database_behavior::returns_no_tenant_rows_without_tenant_context_and_app_role_cannot_bypass", file = _unit_b_test)
        impl.symbol("unit_b_database_behavior::two_sequential_tenants_on_one_pool_never_see_each_other_s_rows", file = _unit_b_test)
        impl.symbol("tenant_table_row_level_security::grants_and_isolates_every_tenant_table", file = "scripts/tenant-rls.test.ts")
    ]
}
impl.Bind(ref.invariant("invite_needs_current_authority")) {
    verified_by = [
        impl.symbol("accesslive_on_postgres::inviter_cannot_accept_their_own_invite", file = _live_test)
        impl.symbol("accesslive_on_postgres::removed_inviter_s_invite_creates_no_seat_and_stays_unused", file = _live_test)
        impl.symbol("accesslive_on_postgres::ledger_only_seat_holder_cannot_assign_on_a_dual_hierarchy_org", file = _live_test)
    ]
}
