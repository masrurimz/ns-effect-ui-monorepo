import { DatabaseError } from "@ns-effect-ui/domain";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";

import type { DatabaseClient } from "../database.ts";

export const listDueReorgTenants = (db: DatabaseClient) =>
  Effect.gen(function* listDue() {
    const rows = yield* db.execute(
      sql`SELECT tenant_id FROM list_due_reorg_tenants()`
    );

    const TenantIdRow = Schema.Struct({ tenant_id: Schema.String });

    const decoded = yield* Schema.decodeUnknownEffect(
      Schema.Array(TenantIdRow)
    )(rows.rows);

    return Arr.map(decoded, (row) => row.tenant_id);
  }).pipe(Effect.mapError((cause: unknown) => new DatabaseError({ cause })));
