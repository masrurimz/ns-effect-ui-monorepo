import { DatabaseError } from "@ns-effect-ui/domain";
import { and, asc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import type { DatabaseService } from "../database.ts";
import { orgs } from "../orgs/schema.ts";
import { projects } from "../projects/schema.ts";

export interface OpenPlace {
  readonly name: string;
  readonly orgId: string;
}

export const placeName = sql<string>`coalesce(${orgs.name}, ${orgs.id})`;

export const selectOpenPlaces = (
  db: DatabaseService
): Effect.Effect<readonly OpenPlace[], DatabaseError> =>
  Effect.gen(function* openPlaces() {
    const now = DateTime.toDateUtc(yield* DateTime.now);

    return yield* db
      .select({ name: placeName, orgId: orgs.id })
      .from(orgs)
      .leftJoin(
        projects,
        and(eq(projects.tenantId, orgs.tenantId), eq(projects.orgId, orgs.id))
      )
      .where(
        and(
          or(isNull(orgs.endsAt), gt(orgs.endsAt, now)),
          isNull(projects.archivedAt)
        )
      )
      .orderBy(asc(placeName), asc(orgs.id))
      .pipe(Effect.mapError((cause) => new DatabaseError({ cause })));
  });
