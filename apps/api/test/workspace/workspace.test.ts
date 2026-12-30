import { expect, layer } from "@effect/vitest";
import { AccessRepo, Database, WorkspaceRepo, orgs } from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq } from "drizzle-orm";
import { Effect, Layer, Predicate } from "effect";
import { Digest, SecureRandom } from "effect/crypto";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import { getHandler, updateHandler } from "../../src/workspace/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import {
  alertsTenantId,
  seedAlertsWorkspace,
} from "../support/alerts-workspace.ts";

const currentSubjectLive = (
  userId: string,
  tenantId: string = alertsTenantId
) =>
  Layer.effect(
    CurrentSubject,
    Effect.gen(function* loadCurrentSubject() {
      const db = yield* Database;

      const subject = yield* db.withTenant(
        tenantId,
        Effect.gen(function* loadSubject() {
          const repo = yield* AccessRepo;
          const [loaded] = yield* repo.loadSubjects([userId]);

          return loaded ?? userSubject(userId);
        })
      );

      return CurrentSubject.of({ subject, tenantId });
    })
  ).pipe(Layer.provide(Layer.merge(AccessRepo.layer, Database.layer)));

const workspaceAs = (userId: string, tenantId: string = alertsTenantId) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId, tenantId))
    ),
    WorkspaceRepo.layer.pipe(Layer.provide(Database.layer)),
    AccessRepo.layer,
    currentSubjectLive(userId, tenantId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(
  userId: string,
  operation: Effect.Effect<A, E, R>,
  tenantId?: string
) => operation.pipe(Effect.provide(workspaceAs(userId, tenantId)));

const inWorkspace = <A, E>(operation: Effect.Effect<A, E, Database>) =>
  inTree(operation);

const expectForbidden = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "Forbidden"),
      (failure) => failure
    )
  );

const expectNotFound = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "NotFound"),
      (failure) => failure
    )
  );

const rootOrgRow = (tenantId: string) =>
  Effect.gen(function* readRoot() {
    const db = yield* Database;

    const rows = yield* db.withTenant(
      tenantId,
      db.select().from(orgs).where(eq(orgs.id, tenantId))
    );

    return rows[0];
  });

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("workspace get on Postgres", (it) => {
  it.effect("a workspace chair can create projects and update", () =>
    inWorkspace(
      Effect.gen(function* chairCan() {
        yield* seedAlertsWorkspace;
        const view = yield* asUser("chair", getHandler());
        expect(view).toEqual({
          can: { createProject: true, update: true },
          hue: "blue",
          name: "Root",
          tenantId: alertsTenantId,
        });
      })
    )
  );

  it.effect("a root member and a project-only chair get false for both", () =>
    inWorkspace(
      Effect.gen(function* othersCannot() {
        yield* seedAlertsWorkspace;
        const member = yield* asUser("dual", getHandler());
        const projectChair = yield* asUser("eastchair", getHandler());
        expect(member.can).toEqual({ createProject: false, update: false });
        expect(projectChair.can).toEqual({
          createProject: false,
          update: false,
        });
        expect(member.name).toBe("Root");
        expect(projectChair.tenantId).toBe(alertsTenantId);
      })
    )
  );
});

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("workspace update on Postgres", (it) => {
  it.effect("only a workspace chair renames it", () =>
    inWorkspace(
      Effect.gen(function* chairRenames() {
        yield* seedAlertsWorkspace;

        const updated = yield* asUser(
          "chair",
          updateHandler({ name: "Renamed" })
        );

        expect(updated).toEqual({
          hue: "blue",
          name: "Renamed",
          roleKey: "chair",
          tenantId: alertsTenantId,
        });

        const row = yield* rootOrgRow(alertsTenantId);
        expect(row?.name).toBe("Renamed");
        expect(row?.hue).toBe("blue");
      })
    )
  );

  it.effect("a chair recolours without renaming", () =>
    inWorkspace(
      Effect.gen(function* chairRecolours() {
        yield* seedAlertsWorkspace;

        const updated = yield* asUser(
          "chair",
          updateHandler({ hue: "violet" })
        );

        expect(updated.hue).toBe("violet");
        expect(updated.name).toBe("Root");

        const row = yield* rootOrgRow(alertsTenantId);
        expect(row?.hue).toBe("violet");
        expect(row?.name).toBe("Root");
      })
    )
  );

  it.effect("a project chair cannot rename the workspace", () =>
    inWorkspace(
      Effect.gen(function* projectChairDenied() {
        yield* seedAlertsWorkspace;

        yield* expectForbidden(
          asUser("eastchair", updateHandler({ name: "Hijacked" }))
        );

        const row = yield* rootOrgRow(alertsTenantId);
        expect(row?.name).toBe("Root");
      })
    )
  );

  it.effect("a member cannot rename the workspace", () =>
    inWorkspace(
      Effect.gen(function* memberDenied() {
        yield* seedAlertsWorkspace;

        yield* expectForbidden(
          asUser("eastmember", updateHandler({ hue: "plum" }))
        );

        const row = yield* rootOrgRow(alertsTenantId);
        expect(row?.hue).toBe("blue");
      })
    )
  );

  it.effect("a user with no seat in this tenant reads as not found", () =>
    inWorkspace(
      Effect.gen(function* noSeatNotFound() {
        yield* seedAlertsWorkspace;

        yield* expectNotFound(
          asUser("lonely", updateHandler({ name: "Ghost" }))
        );

        const row = yield* rootOrgRow(alertsTenantId);
        expect(row?.name).toBe("Root");
      })
    )
  );

  it.effect("the other tenant's chair cannot touch this workspace", () =>
    inWorkspace(
      Effect.gen(function* otherTenantNotFound() {
        yield* seedAlertsWorkspace;

        yield* expectNotFound(
          asUser("outsider", updateHandler({ name: "Other" }), "tenant2")
        );

        const row = yield* rootOrgRow(alertsTenantId);
        expect(row?.name).toBe("Root");
      })
    )
  );
});
