import { expect, layer } from "@effect/vitest";
import { agentSubject } from "@ns-effect-ui/domain";
import { ConfigProvider, Effect, DateTime, Layer } from "effect";
import * as Arr from "effect/Array";

import { AccessRepo } from "../../src/access/access-repo.ts";
import { agentDelegations, agents } from "../../src/access/schema.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { TestPostgres } from "../support/postgres.ts";

const Tenant = "tenant";

const OtherTenant = "other";

const ActiveAgent = "agt_active";

const OtherAgent = "agt_other";

const DisabledAgent = "agt_disabled";

const InactiveAgent = "agt_inactive";

const ActiveUser = "active-user";

const InactiveUser = "inactive-user";

const activeDelegation = {
  agentId: ActiveAgent,
  allowedActions: ["task.read"],
  anchors: [],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-01T00:00:00Z")),
  delegatingUserId: ActiveUser,
  expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2100-01-01T00:00:00Z")),
  id: "delegation-active",
  revokedAt: null,
  tenantId: Tenant,
};

const mismatchedOwnerDelegation = {
  ...activeDelegation,
  allowedActions: ["task.delete"],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2026-01-01T00:00:00Z")),
  delegatingUserId: InactiveUser,
  id: "delegation-wrong-owner",
};

const revokedDelegation = {
  agentId: ActiveAgent,
  allowedActions: ["task.toggle"],
  anchors: [],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-01T00:00:00Z")),
  delegatingUserId: ActiveUser,
  expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2100-01-01T00:00:00Z")),
  id: "delegation-revoked",
  revokedAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-02T00:00:00Z")),
  tenantId: Tenant,
};

const expiredDelegation = {
  agentId: ActiveAgent,
  allowedActions: ["task.delete"],
  anchors: [],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-01T00:00:00Z")),
  delegatingUserId: ActiveUser,
  expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2000-01-01T00:00:00Z")),
  id: "delegation-expired",
  revokedAt: null,
  tenantId: Tenant,
};

const inactiveRevokedDelegation = {
  agentId: InactiveAgent,
  allowedActions: ["task.read"],
  anchors: [],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-01T00:00:00Z")),
  delegatingUserId: InactiveUser,
  expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2100-01-01T00:00:00Z")),
  id: "delegation-inactive-revoked",
  revokedAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-02T00:00:00Z")),
  tenantId: Tenant,
};

const inactiveExpiredDelegation = {
  agentId: InactiveAgent,
  allowedActions: ["task.toggle"],
  anchors: [],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-01T00:00:00Z")),
  delegatingUserId: InactiveUser,
  expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2000-01-01T00:00:00Z")),
  id: "delegation-inactive-expired",
  revokedAt: null,
  tenantId: Tenant,
};

const otherTenantDelegation = {
  agentId: OtherAgent,
  allowedActions: ["task.delete"],
  anchors: [],
  createdAt: DateTime.toDateUtc(DateTime.makeUnsafe("2025-01-01T00:00:00Z")),
  delegatingUserId: ActiveUser,
  expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2200-01-01T00:00:00Z")),
  id: "delegation-other-tenant",
  revokedAt: null,
  tenantId: OtherTenant,
};

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("delegations", (it) => {
  it.effect(
    "tenant queries return only active delegations and hide inactive subjects",
    () =>
      Effect.gen(function* delegationQueries() {
        const url = yield* (yield* TestPostgres).database;
        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* check() {
          const db = yield* Database;
          const repo = yield* AccessRepo;

          yield* db.insert(user).values([
            {
              email: `${ActiveUser}@example.com`,
              id: ActiveUser,
              name: ActiveUser,
            },
            {
              email: `${InactiveUser}@example.com`,
              id: InactiveUser,
              name: InactiveUser,
            },
          ]);

          yield* db.withTenant(
            Tenant,
            Effect.gen(function* seedTenant() {
              yield* db.insert(agents).values([
                {
                  id: ActiveAgent,
                  name: "Active",
                  ownerUserId: ActiveUser,
                  tenantId: Tenant,
                },
                {
                  id: InactiveAgent,
                  name: "Inactive",
                  ownerUserId: InactiveUser,
                  tenantId: Tenant,
                },
                {
                  disabledAt: DateTime.toDateUtc(
                    DateTime.makeUnsafe("2025-01-03T00:00:00Z")
                  ),
                  id: DisabledAgent,
                  name: "Disabled",
                  ownerUserId: ActiveUser,
                  tenantId: Tenant,
                },
              ]);
              yield* db
                .insert(agentDelegations)
                .values([
                  activeDelegation,
                  mismatchedOwnerDelegation,
                  revokedDelegation,
                  expiredDelegation,
                  inactiveRevokedDelegation,
                  inactiveExpiredDelegation,
                ]);
            })
          );

          yield* db.withTenant(
            OtherTenant,
            Effect.gen(function* seedOther() {
              yield* db.insert(agents).values({
                id: OtherAgent,
                name: "Other",
                ownerUserId: ActiveUser,
                tenantId: OtherTenant,
              });
              yield* db.insert(agentDelegations).values(otherTenantDelegation);
            })
          );

          yield* db.withTenant(
            Tenant,
            Effect.gen(function* loadTenant() {
              const delegations = yield* repo.loadDelegations(ActiveAgent);

              expect(delegations).toHaveLength(1);
              expect(delegations[0]?.allowedActions).toEqual(["task.read"]);

              const searched = yield* repo.searchDelegations(ActiveUser);

              expect(searched).toHaveLength(1);
              expect(
                Arr.map(searched, (row) => row.allowedActions)
              ).not.toContainEqual(["task.delete"]);
              expect(searched[0]?.allowedActions).toEqual(["task.read"]);

              expect(yield* repo.loadDelegations(InactiveAgent)).toEqual([]);
              expect(yield* repo.loadDelegations(OtherAgent)).toEqual([]);
              expect(yield* repo.searchDelegations(InactiveUser)).toEqual([]);

              const subjects = yield* repo.loadSubjects([
                ActiveAgent,
                DisabledAgent,
              ]);

              expect(subjects).toEqual([
                agentSubject(ActiveAgent, ActiveUser),
                agentSubject(DisabledAgent, ActiveUser),
              ]);

              const tenantMembers = yield* repo.loadTenantMembers(ActiveAgent);
              expect(tenantMembers).toEqual([
                { orgId: null, roleKey: null, tenantId: Tenant },
              ]);

              const disabledMembers =
                yield* repo.loadTenantMembers(DisabledAgent);

              expect(disabledMembers).toEqual([]);

              const otherMembers = yield* repo.loadTenantMembers(OtherAgent);
              expect(otherMembers).toEqual([
                { orgId: null, roleKey: null, tenantId: OtherTenant },
              ]);
            })
          );
        }).pipe(
          Effect.provide(
            AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
          ),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );
});
