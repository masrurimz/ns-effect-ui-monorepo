import ael
import ael.impl
import ael.ref

ael.Component("access_engine") {
    title = "Authorization engine"
    statement = "Decides access from grants, forbids and facts, with no input or output of any kind."
    forbids = [ael.Forbid(ref.component(c)) {per = [ref.decision("one_pure_decide")]} for c in ["domain", "contracts", "db", "identity", "api", "shared_app", "persistence_drivers"]]
    satisfies = [ref.requirement("seat_scoped_access")]
    preserves = [
        ref.invariant("deny_by_default")
        ref.invariant("forbid_beats_permit")
        ref.invariant("overrides_only_widen")
        ref.invariant("hierarchy_isolation")
        ref.invariant("path_prefix_boundary")
        ref.invariant("agent_within_user")
    ]
}

ael.Component("domain") {
    title = "Product model"
    statement = "Declares the product hierarchies, role table and forbids that the authorization engine evaluates."
    uses = [ael.Use(ref.component("access_engine")) {purpose = "Builds the model with Access.model."}]
    forbids = [ael.Forbid(ref.component(c)) {per = [ref.decision("one_pure_decide")]} for c in ["contracts", "db", "identity", "api", "shared_app", "persistence_drivers"]]
    preserves = [ref.invariant("no_self_seat")]
}

ael.Component("contracts") {
    title = "Wire contracts"
    statement = "Declares the HTTP, RPC and AuthZEN schemas that clients and the server share."
    forbids = [ael.Forbid(ref.component(c)) {per = [ref.decision("client_runs_same_decision")]} for c in ["db", "identity", "api", "shared_app", "persistence_drivers"]]
}

ael.Component("db") {
    title = "Database package"
    statement = "Owns Postgres schema, migrations, tenant transactions and repositories for every feature."
    forbids = [ael.Forbid(ref.component(c)) {per = [ref.decision("identity_is_separate")]} for c in ["contracts", "identity", "api", "shared_app"]]
}

ael.Component("db_access") {
    title = "Access repository"
    statement = "Loads and locks authorization facts, and turns a scope filter into a tenant SQL predicate."
    parent = ref.component("db")
    preserves = [ref.invariant("sql_filter_matches_decide"), ref.invariant("approval_single_use")]
}

ael.Component("identity") {
    title = "Identity"
    statement = "Proves who calls through users, sessions, bearer tokens, agent principals and API keys."
    uses = [ref.component("db")]
}

ael.Component("api") {
    title = "API server"
    statement = "Serves HTTP, RPC and MCP, and runs the authorization enforcement point."
    forbids = [ael.Forbid(ref.component("shared_app")) {per = [ref.decision("client_runs_same_decision")]}]
}

ael.Component("api_access") {
    title = "Access enforcement"
    statement = "Loads facts inside one tenant transaction, calls decide, runs the body and writes the audit."
    parent = ref.component("api")
    uses = [ref.component("db_access"), ref.component("access_engine"), ref.component("domain")]
    preserves = [
        ref.invariant("revoke_waits_for_writes")
        ref.invariant("approval_single_use")
        ref.invariant("audit_denials_and_writes")
        ref.invariant("bulk_all_or_nothing")
        ref.invariant("hidden_is_not_found")
        ref.invariant("tenant_isolation")
        ref.invariant("approver_is_another_human")
        ref.invariant("invite_needs_current_authority")
    ]
    satisfies = [ref.requirement("agent_delegated_access")]
}

ael.Component("shared_app") {
    title = "Shared app"
    statement = "Renders every screen and calls the same pure decision with the grants the server sent."
    uses = [ref.component("access_engine"), ref.component("domain"), ref.component("contracts")]
    forbids = [ael.Forbid(ref.component(c)) {per = [ref.decision("client_runs_same_decision")]} for c in ["db", "db_access", "identity", "api", "persistence_drivers"]]
}

ael.Component("persistence_drivers") {
    title = "Persistence libraries"
    statement = "Third-party database and auth libraries that only server packages may load."
    external = True
}

impl.Bind(ref.component("persistence_drivers")) {
    packages = ["drizzle-orm", "drizzle-orm/pg-core", "drizzle-orm/effect-postgres", "@effect/sql-pg", "better-auth"]
}

impl.Bind(ref.component("access_engine")) { owns = [impl.glob("packages/access/src/**")] }
impl.Bind(ref.component("domain")) { owns = [impl.glob("packages/domain/src/**")] }
impl.Bind(ref.component("contracts")) { owns = [impl.glob("packages/contracts/src/**")] }
impl.Bind(ref.component("db")) { owns = [impl.glob("packages/db/src/**")] }
impl.Bind(ref.component("db_access")) { owns = [impl.glob("packages/db/src/access/**")] }
impl.Bind(ref.component("identity")) { owns = [impl.glob("packages/identity/src/**")] }
impl.Bind(ref.component("api")) { owns = [impl.glob("apps/api/src/**")] }
impl.Bind(ref.component("api_access")) { owns = [impl.glob("apps/api/src/access/**")] }
impl.Bind(ref.component("shared_app")) { owns = [impl.glob("packages/shared-app/src/**")] }
