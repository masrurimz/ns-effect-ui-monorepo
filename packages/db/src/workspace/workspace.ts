import { DatabaseError } from "@ns-effect-ui/domain";
import type { UpdateWorkspace, WorkspaceSummary } from "@ns-effect-ui/domain";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

import { Database, currentTenantId } from "../database.ts";
import { orgs } from "../orgs/schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

export interface WorkspaceRepoService {
  readonly updateOrg: (
    orgId: string,
    input: UpdateWorkspace
  ) => Effect.Effect<WorkspaceSummary, DatabaseError>;
  readonly loadSummary: (
    orgId: string,
    roleKey: string
  ) => Effect.Effect<WorkspaceSummary | null, DatabaseError>;
}

export class WorkspaceRepo extends Context.Service<
  WorkspaceRepo,
  WorkspaceRepoService
>()("db/WorkspaceRepo") {
  static readonly layer = Layer.effect(
    WorkspaceRepo,
    Effect.gen(function* makeWorkspaceRepo() {
      const db = yield* Database;

      const updateOrg = Effect.fn("db.updateWorkspaceOrg")(function* updateOrg(
        orgId: string,
        input: UpdateWorkspace
      ) {
        const tenantId = yield* currentTenantId(db).pipe(
          Effect.mapError(toDatabaseError)
        );

        if (tenantId === undefined) {
          return yield* new DatabaseError({
            cause: new Error("tenant context missing"),
          });
        }

        const set: Record<string, string | null> = {};

        if (input.hue !== undefined) {
          set.hue = input.hue;
        }

        if (input.name !== undefined) {
          set.name = input.name;
        }

        const [row] = yield* db
          .update(orgs)
          .set(set)
          .where(and(eq(orgs.tenantId, tenantId), eq(orgs.id, orgId)))
          .returning({ hue: orgs.hue, id: orgs.id, name: orgs.name })
          .pipe(Effect.mapError(toDatabaseError));

        if (row === undefined) {
          return yield* new DatabaseError({
            cause: new Error("workspace org missing"),
          });
        }

        return {
          hue: row.hue,
          name: row.name ?? orgId,
          roleKey: "",
          tenantId,
        } satisfies WorkspaceSummary;
      });

      const loadSummary = Effect.fn("db.loadWorkspaceSummary")(
        function* loadSummary(orgId: string, roleKey: string) {
          const tenantId = yield* currentTenantId(db).pipe(
            Effect.mapError(toDatabaseError)
          );

          if (tenantId === undefined) {
            return yield* new DatabaseError({
              cause: new Error("tenant context missing"),
            });
          }

          const [row] = yield* db
            .select({ hue: orgs.hue, name: orgs.name })
            .from(orgs)
            .where(and(eq(orgs.tenantId, tenantId), eq(orgs.id, orgId)))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          if (row === undefined) {
            return null;
          }

          return {
            hue: row.hue,
            name: row.name ?? orgId,
            roleKey,
            tenantId,
          } satisfies WorkspaceSummary;
        }
      );

      return WorkspaceRepo.of({ loadSummary, updateOrg });
    })
  );
}
