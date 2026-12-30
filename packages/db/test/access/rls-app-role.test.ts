import { expect, layer } from "@effect/vitest";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect } from "effect";
import * as Str from "effect/String";

import { userAlerts } from "../../src/alerts/schema.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { files } from "../../src/files/schema.ts";
import { invoices } from "../../src/invoices/schema.ts";
import { orgKinds, orgPaths, orgs } from "../../src/orgs/schema.ts";
import { projects } from "../../src/projects/schema.ts";
import { TestPostgres } from "../support/postgres.ts";

const TenantA = "tenantA";
const TenantB = "tenantB";

const seed = Effect.gen(function* seedTenant() {
  const db = yield* Database;

  yield* db.insert(user).values({
    email: "owner@example.com",
    id: "owner",
    name: "Owner",
  });

  yield* db.withTenant(
    TenantA,
    Effect.gen(function* seedRows() {
      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId: TenantA },
        { baseKind: "team", id: "team", tenantId: TenantA },
      ]);

      yield* db.insert(orgs).values([
        { id: "root", kindId: "board", name: "Root", tenantId: TenantA },
        { id: "east", kindId: "team", name: "East", tenantId: TenantA },
      ]);

      yield* db.insert(orgPaths).values([
        { hierarchy: "ledger", orgId: "root", path: "root", tenantId: TenantA },
        {
          hierarchy: "ledger",
          orgId: "east",
          path: "root.east",
          tenantId: TenantA,
        },
        {
          hierarchy: "structure",
          orgId: "root",
          path: "root",
          tenantId: TenantA,
        },
        {
          hierarchy: "structure",
          orgId: "east",
          path: "root.east",
          tenantId: TenantA,
        },
      ]);

      yield* db.insert(projects).values({
        ledgerPath: "root.east",
        orgId: "east",
        ownerId: "owner",
        tenantId: TenantA,
      });

      yield* db.insert(invoices).values({
        amount: 5,
        category: "labour",
        description: "d",
        id: "inv-1",
        issuedOn: "2026-01-01",
        ledgerPath: "root.east",
        orgId: "east",
        ownerId: "owner",
        status: "waiting",
        supplier: "S",
        tenantId: TenantA,
      });

      yield* db.insert(files).values({
        bytes: Buffer.from([1, 2, 3]),
        id: "file-1",
        ledgerPath: "root.east",
        mime: "text/plain",
        name: "a.txt",
        orgId: "east",
        ownerId: "owner",
        size: 3,
        tenantId: TenantA,
      });

      yield* db.insert(userAlerts).values({
        id: "alert-1",
        tenantId: TenantA,
        userId: "owner",
      });
    })
  );
});

const countsSql = sql`select (select count(*)::int from projects) p, (select count(*)::int from invoices) i, (select count(*)::int from files) f, (select count(*)::int from user_alerts) u`;

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("row level security as the app role", (it) => {
  it.effect("another tenant sees no rows in the four new tables", () =>
    Effect.gen(function* checkTenantIsolation() {
      const url = yield* (yield* TestPostgres).database;
      const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

      yield* Effect.gen(function* check() {
        const db = yield* Database;
        yield* seed;

        const own = yield* db.withTenant(
          TenantA,
          Effect.gen(function* countOwn() {
            yield* db.execute(sql`SET ROLE ns_app`);

            const rows = yield* db.execute(countsSql);

            yield* db.execute(sql`RESET ROLE`);

            return rows;
          })
        );

        const other = yield* db.withTenant(
          TenantB,
          Effect.gen(function* countOther() {
            yield* db.execute(sql`SET ROLE ns_app`);

            const rows = yield* db.execute(countsSql);

            yield* db.execute(sql`RESET ROLE`);

            return rows;
          })
        );

        expect(own.rows).toEqual([{ f: 1, i: 1, p: 1, u: 1 }]);
        expect(other.rows).toEqual([{ f: 0, i: 0, p: 0, u: 0 }]);
      }).pipe(
        Effect.provide(Database.layer),
        Effect.provideService(ConfigProvider.ConfigProvider, provider)
      );
    })
  );

  it.effect("disabling row security on projects leaks the row", () =>
    Effect.gen(function* checkMutant() {
      const testPg = yield* TestPostgres;
      const appUrl = yield* testPg.database;
      const url = testPg.migrateUrl(Str.split(appUrl, "/").at(-1) ?? "");
      const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

      yield* Effect.gen(function* check() {
        const db = yield* Database;
        yield* seed;

        const leaked = yield* db.withTenant(
          TenantB,
          Effect.gen(function* countLeaked() {
            yield* db.execute(
              sql`ALTER TABLE projects DISABLE ROW LEVEL SECURITY`
            );
            yield* db.execute(sql`SET ROLE ns_app`);

            const rows = yield* db.execute(
              sql`select count(*)::int c from projects`
            );

            yield* db.execute(sql`RESET ROLE`);

            yield* db.execute(
              sql`ALTER TABLE projects ENABLE ROW LEVEL SECURITY`
            );

            return rows;
          })
        );

        expect(leaked.rows).toEqual([{ c: 1 }]);
      }).pipe(
        Effect.provide(Database.layer),
        Effect.provideService(ConfigProvider.ConfigProvider, provider)
      );
    })
  );
});
