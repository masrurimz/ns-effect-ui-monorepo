import { expect, layer } from "@effect/vitest";
import { Database, orgKinds, orgPaths, orgs, seats } from "@ns-effect-ui/db";
import { and, eq } from "drizzle-orm";
import { ConfigProvider, Effect } from "effect";
import * as Arr from "effect/Array";

import {
  TestApi,
  TestApiLive,
  membersForUser,
  signUp,
} from "../support/test-api.ts";

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "sign-up seeding",
  (it) => {
    it.effect("gives a new user a personal root org with a chair seat", () =>
      Effect.gen(function* signUpSeeds() {
        const api = yield* TestApi;

        const { userId } = yield* signUp("seed@example.com");

        const provider = ConfigProvider.fromEnv({
          env: { DATABASE_URL: api.databaseUrl },
        });

        const [member] = yield* membersForUser(api.databaseUrl, userId);

        const tenantId = yield* Effect.fromNullishOr(member?.tenantId).pipe(
          Effect.orDie
        );

        const rows = yield* Effect.gen(function* readSeats() {
          const db = yield* Database;

          return yield* db.withTenant(
            tenantId,
            db
              .select({
                kind: orgKinds.baseKind,
                orgId: orgs.id,
                orgPath: orgPaths.path,
                role: seats.roleKey,
              })
              .from(seats)
              .innerJoin(orgs, eq(seats.orgId, orgs.id))
              .innerJoin(orgKinds, eq(orgs.kindId, orgKinds.id))
              .innerJoin(
                orgPaths,
                and(
                  eq(orgPaths.orgId, orgs.id),
                  eq(orgPaths.hierarchy, "structure")
                )
              )
              .where(eq(seats.userId, userId))
          );
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );

        expect(
          Arr.map(rows, (row) => ({
            kind: row.kind,
            role: row.role,
            root: row.orgPath === row.orgId,
          }))
        ).toEqual([{ kind: "personal", role: "chair", root: true }]);
      })
    );
  }
);
