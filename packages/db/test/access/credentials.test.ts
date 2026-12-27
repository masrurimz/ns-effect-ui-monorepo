import { expect, layer } from "@effect/vitest";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import * as Str from "effect/String";

import { AccessRepo } from "../../src/access/access-repo.ts";
import { agents } from "../../src/access/schema.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { TestPostgres } from "../support/postgres.ts";

const Tenant = "tenant";

const Owner = "owner";

const Agent = "agt_owner";

const Credential = "cred-1";

const TokenHash = Str.repeat("a", 64);

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("credentials", (it) => {
  it.effect("revoked credential is refused at the token lookup", () =>
    Effect.gen(function* credentialChecks() {
      const url = yield* (yield* TestPostgres).database;
      const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

      yield* Effect.gen(function* check() {
        const db = yield* Database;
        const repo = yield* AccessRepo;

        yield* db.insert(user).values({
          email: `${Owner}@example.com`,
          id: Owner,
          name: Owner,
        });

        yield* db.withTenant(
          Tenant,
          Effect.gen(function* seedTenant() {
            yield* db.insert(agents).values({
              id: Agent,
              name: "Owner agent",
              ownerUserId: Owner,
              tenantId: Tenant,
            });

            yield* repo.createAgentCredential({
              agentId: Agent,
              id: Credential,
              tenantId: Tenant,
              tokenHash: TokenHash,
            });
          })
        );

        const lookup = () =>
          db.execute(
            sql`SELECT * FROM agent_credential_by_token_hash(${TokenHash})`
          );

        const active = yield* lookup();

        expect(active.rows).toHaveLength(1);
        expect(active.rows[0]).toMatchObject({ credential_active: true });

        const revoked = yield* db.withTenant(
          Tenant,
          repo.revokeAgentCredential({
            credentialId: Credential,
            ownerUserId: Owner,
            tenantId: Tenant,
          })
        );

        expect(revoked).toBe(true);

        const refused = yield* lookup();

        expect(refused.rows).toHaveLength(1);
        expect(refused.rows[0]).toMatchObject({ credential_active: false });
      }).pipe(
        Effect.provide(
          AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
        ),
        Effect.provideService(ConfigProvider.ConfigProvider, provider)
      );
    })
  );
});
