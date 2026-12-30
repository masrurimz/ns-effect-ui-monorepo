import { expect, layer } from "@effect/vitest";
import {
  AccessRepo,
  Database,
  ProjectsRepo,
  TeamRepo,
  invites,
  orgKinds,
  orgPaths,
  orgs,
  projects,
  seats,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Predicate } from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import { listHandler as listProjectsHandler } from "../../src/projects/handlers.ts";
import {
  addHandler,
  inviteHandler,
  listHandler,
  removeHandler,
  setRoleHandler,
} from "../../src/team/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import { seedModuleProjects } from "../support/module-projects.ts";
import { siblingTenantId, siblingSince } from "../support/sibling-projects.ts";

const currentSubjectLive = (userId: string) =>
  Layer.effect(
    CurrentSubject,
    Effect.gen(function* loadCurrentSubject() {
      const db = yield* Database;

      const subject = yield* db.withTenant(
        siblingTenantId,
        Effect.gen(function* loadSubject() {
          const repo = yield* AccessRepo;
          const [loaded] = yield* repo.loadSubjects([userId]);

          return loaded ?? userSubject(userId);
        })
      );

      return CurrentSubject.of({ subject, tenantId: siblingTenantId });
    })
  ).pipe(Layer.provide(Layer.merge(AccessRepo.layer, Database.layer)));

const teamAs = (userId: string) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId))
    ),
    ProjectsRepo.layer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
    TeamRepo.layer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
    AccessRepo.layer,
    currentSubjectLive(userId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(userId: string, operation: Effect.Effect<A, E, R>) =>
  operation.pipe(Effect.provide(teamAs(userId)));

const inTeam = <A, E>(operation: Effect.Effect<A, E, Database>) =>
  inTree(operation);

const runInTenant = <A, E, R>(
  body: (db: Database["Service"]) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* run() {
    const db = yield* Database;

    return yield* db.withTenant(siblingTenantId, body(db));
  });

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

const expectInviteRejected = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "InviteRejected"),
      (failure) => failure
    )
  );

const directSeats = (orgId: string, userId: string) =>
  runInTenant((db) =>
    db
      .select()
      .from(seats)
      .where(and(eq(seats.orgId, orgId), eq(seats.userId, userId)))
  );

const seedOtherTenant = Effect.gen(function* seedTenant2() {
  const db = yield* Database;

  yield* db.withTenant(
    "tenant2",
    Effect.gen(function* seedTenant2Rows() {
      yield* db.insert(user).values({
        email: "other@example.com",
        emailVerified: true,
        id: "other",
        name: "other",
      });
      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId: "tenant2" },
        { baseKind: "team", id: "team", tenantId: "tenant2" },
      ]);
      yield* db.insert(orgs).values([
        {
          id: "root2",
          kindId: "board",
          name: "Root 2",
          tenantId: "tenant2",
        },
        {
          id: "otherproj",
          kindId: "team",
          name: "Other project",
          tenantId: "tenant2",
        },
      ]);
      yield* db.insert(orgPaths).values([
        {
          hierarchy: "ledger",
          orgId: "root2",
          path: "root2",
          tenantId: "tenant2",
        },
        {
          hierarchy: "ledger",
          orgId: "otherproj",
          path: "root2.otherproj",
          tenantId: "tenant2",
        },
      ]);
      yield* db.insert(seats).values({
        id: "seat-other",
        orgId: "root2",
        roleKey: "chair",
        tenantId: "tenant2",
        userId: "other",
        validFrom: siblingSince,
      });
      yield* db.insert(projects).values({
        ledgerPath: "root2.otherproj",
        note: "",
        orgId: "otherproj",
        ownerId: "other",
        tenantId: "tenant2",
      });
    })
  );
});

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("team access on Postgres", (it) => {
  it.effect("team list shows seats, inheritance, roles and candidates", () =>
    inTeam(
      Effect.gen(function* listTeam() {
        yield* seedModuleProjects;

        const chairView = yield* asUser(
          "chair",
          listHandler({ orgId: "east" })
        );

        expect(chairView.myRoleKey).toBe("chair");
        expect(chairView.assignableRoles).toEqual([
          "chair",
          "officer",
          "member",
        ]);
        expect(chairView.candidates).toEqual([
          {
            email: "westmember@example.com",
            name: "westmember",
            userId: "westmember",
          },
        ]);
        expect(chairView.members).toEqual([
          {
            inherited: true,
            name: "chair",
            roleKey: "chair",
            userId: "chair",
          },
          {
            inherited: false,
            name: "dual",
            roleKey: "chair",
            userId: "dual",
          },
          {
            inherited: false,
            name: "eastmember",
            roleKey: "member",
            userId: "eastmember",
          },
          {
            inherited: false,
            name: "officer",
            roleKey: "officer",
            userId: "officer",
          },
        ]);

        const officerView = yield* asUser(
          "officer",
          listHandler({ orgId: "east" })
        );

        expect(officerView.myRoleKey).toBe("officer");
        expect(officerView.assignableRoles).toEqual(["member"]);
        expect(officerView.candidates).toHaveLength(1);

        const memberView = yield* asUser(
          "eastmember",
          listHandler({ orgId: "east" })
        );

        expect(memberView.myRoleKey).toBe("member");
        expect(memberView.assignableRoles).toEqual([]);
        expect(memberView.candidates).toEqual([]);
      })
    )
  );

  it.effect("a workspace member is not on a project until added", () =>
    inTeam(
      Effect.gen(function* workspaceMember() {
        yield* seedModuleProjects;
        yield* runInTenant((db) =>
          db.insert(seats).values({
            id: "seat-root-member",
            orgId: "root",
            roleKey: "member",
            tenantId: siblingTenantId,
            userId: "westmember",
            validFrom: siblingSince,
          })
        );

        const before = yield* asUser("chair", listHandler({ orgId: "east" }));

        expect(
          Arr.map(before.members, (person) => person.userId)
        ).not.toContain("westmember");
        expect(Arr.map(before.candidates, (person) => person.userId)).toContain(
          "westmember"
        );
        yield* expectNotFound(
          asUser("westmember", listHandler({ orgId: "east" }))
        );

        yield* asUser(
          "chair",
          addHandler({ orgId: "east", roleKey: "member", userId: "westmember" })
        );

        const after = yield* asUser(
          "westmember",
          listHandler({ orgId: "east" })
        );

        expect(after.members).toContainEqual({
          inherited: false,
          name: "westmember",
          roleKey: "member",
          userId: "westmember",
        });
      })
    )
  );

  it.effect(
    "a member of east cannot read or write west team and reads as missing",
    () =>
      inTeam(
        Effect.gen(function* memberIsolation() {
          yield* seedModuleProjects;

          yield* expectNotFound(
            asUser("eastmember", listHandler({ orgId: "west" }))
          );
          yield* expectNotFound(
            asUser(
              "eastmember",
              addHandler({
                orgId: "west",
                roleKey: "member",
                userId: "westmember",
              })
            )
          );
          yield* expectNotFound(
            asUser(
              "eastmember",
              setRoleHandler({
                orgId: "west",
                roleKey: "officer",
                userId: "westmember",
              })
            )
          );
          yield* expectNotFound(
            asUser(
              "eastmember",
              removeHandler({ orgId: "west", userId: "westmember" })
            )
          );
          yield* expectNotFound(
            asUser(
              "eastmember",
              inviteHandler({
                email: "new@example.com",
                orgId: "west",
                roleKey: "member",
              })
            )
          );
          yield* expectForbidden(
            asUser(
              "eastmember",
              addHandler({
                orgId: "east",
                roleKey: "member",
                userId: "westmember",
              })
            )
          );
        })
      )
  );

  it.effect(
    "a project chair raises in own project, not in a sibling or the workspace",
    () =>
      inTeam(
        Effect.gen(function* projectChair() {
          yield* seedModuleProjects;

          yield* expectNotFound(
            asUser(
              "dual",
              addHandler({
                orgId: "west",
                roleKey: "officer",
                userId: "westmember",
              })
            )
          );
          yield* expectForbidden(
            asUser(
              "dual",
              addHandler({
                orgId: "root",
                roleKey: "chair",
                userId: "eastmember",
              })
            )
          );

          expect(
            yield* asUser(
              "dual",
              addHandler({
                orgId: "east",
                roleKey: "member",
                userId: "westmember",
              })
            )
          ).toBe(true);

          const view = yield* asUser("dual", listHandler({ orgId: "east" }));
          expect(
            Arr.some(
              view.members,
              (member) =>
                member.userId === "westmember" &&
                member.roleKey === "member" &&
                !member.inherited
            )
          ).toBe(true);

          expect(
            yield* asUser(
              "chair",
              addHandler({
                orgId: "root",
                roleKey: "officer",
                userId: "westmember",
              })
            )
          ).toBe(true);
        })
      )
  );

  it.effect(
    "a sole chair cannot remove or demote itself, and workspace chair can remove a project chair",
    () =>
      inTeam(
        Effect.gen(function* lastChair() {
          yield* seedModuleProjects;

          yield* expectForbidden(
            asUser("dual", removeHandler({ orgId: "east", userId: "dual" }))
          );
          yield* expectForbidden(
            asUser(
              "dual",
              setRoleHandler({
                orgId: "east",
                roleKey: "officer",
                userId: "dual",
              })
            )
          );
          yield* expectForbidden(
            asUser("chair", removeHandler({ orgId: "root", userId: "chair" }))
          );

          const stillChair = Arr.filter(
            yield* directSeats("east", "dual"),
            (seat) => seat.validTo === null && seat.roleKey === "chair"
          );

          expect(stillChair).toHaveLength(1);

          expect(
            yield* asUser(
              "chair",
              removeHandler({ orgId: "east", userId: "dual" })
            )
          ).toBe(true);

          const after = Arr.filter(
            yield* directSeats("east", "dual"),
            (seat) => seat.validTo === null
          );

          expect(after).toEqual([]);
        })
      )
  );

  it.effect("removing a seat ends access on the next request", () =>
    inTeam(
      Effect.gen(function* removal() {
        yield* seedModuleProjects;

        expect(
          yield* asUser(
            "chair",
            addHandler({
              orgId: "east",
              roleKey: "member",
              userId: "westmember",
            })
          )
        ).toBe(true);

        const granted = yield* asUser(
          "westmember",
          listHandler({ orgId: "east" })
        );

        expect(granted.myRoleKey).toBe("member");

        expect(
          yield* asUser(
            "chair",
            removeHandler({ orgId: "east", userId: "westmember" })
          )
        ).toBe(true);

        yield* expectNotFound(
          asUser("westmember", listHandler({ orgId: "east" }))
        );
      })
    )
  );

  it.effect("team invite uses the invite flow and role assignability", () =>
    inTeam(
      Effect.gen(function* invite() {
        yield* seedModuleProjects;

        expect(
          yield* asUser(
            "chair",
            inviteHandler({
              email: "new@example.com",
              orgId: "east",
              roleKey: "member",
            })
          )
        ).toBe(true);

        const stored = yield* runInTenant((db) =>
          db.select().from(invites).where(eq(invites.email, "new@example.com"))
        );

        expect(stored[0]?.targetOrgId).toBe("east");
        expect(stored[0]?.roleKey).toBe("member");

        yield* expectForbidden(
          asUser(
            "eastmember",
            inviteHandler({
              email: "blocked@example.com",
              orgId: "east",
              roleKey: "member",
            })
          )
        );
        yield* expectForbidden(
          asUser(
            "officer",
            inviteHandler({
              email: "chairinvite@example.com",
              orgId: "east",
              roleKey: "chair",
            })
          )
        );

        expect(
          yield* asUser(
            "officer",
            inviteHandler({
              email: "memberinvite@example.com",
              orgId: "east",
              roleKey: "member",
            })
          )
        ).toBe(true);

        const chairInvites = yield* runInTenant((db) =>
          db
            .select()
            .from(invites)
            .where(eq(invites.email, "chairinvite@example.com"))
        );

        expect(chairInvites).toEqual([]);
      })
    )
  );

  it.effect("an archived project refuses team writes except removal", () =>
    inTeam(
      Effect.gen(function* archivedWrites() {
        yield* seedModuleProjects;

        yield* runInTenant((db) =>
          db
            .update(projects)
            .set({
              archivedAt: DateTime.toDateUtc(
                DateTime.makeUnsafe("2026-06-01T00:00:00Z")
              ),
            })
            .where(eq(projects.orgId, "east"))
        );

        yield* expectForbidden(
          asUser(
            "chair",
            addHandler({
              orgId: "east",
              roleKey: "member",
              userId: "westmember",
            })
          )
        );
        yield* expectInviteRejected(
          asUser(
            "chair",
            inviteHandler({
              email: "archived@example.com",
              orgId: "east",
              roleKey: "member",
            })
          )
        );
        yield* expectForbidden(
          asUser(
            "dual",
            setRoleHandler({
              orgId: "east",
              roleKey: "officer",
              userId: "eastmember",
            })
          )
        );
        expect(
          yield* asUser(
            "chair",
            removeHandler({ orgId: "east", userId: "eastmember" })
          )
        ).toBe(true);

        const view = yield* asUser("chair", listHandler({ orgId: "east" }));
        expect(view.members).toHaveLength(3);
      })
    )
  );

  it.effect("another tenant's people and projects stay invisible", () =>
    inTeam(
      Effect.gen(function* otherTenant() {
        yield* seedModuleProjects;
        yield* seedOtherTenant;

        const view = yield* asUser("chair", listHandler({ orgId: "east" }));
        expect(
          Arr.some(view.members, (member) => member.userId === "other")
        ).toBe(false);
        expect(
          Arr.some(view.candidates, (candidate) => candidate.userId === "other")
        ).toBe(false);

        yield* expectNotFound(
          asUser(
            "chair",
            addHandler({
              orgId: "east",
              roleKey: "member",
              userId: "other",
            })
          )
        );

        const projectIds = yield* asUser("chair", listProjectsHandler());
        expect(
          Arr.some(projectIds, (project) => project.id === "otherproj")
        ).toBe(false);
      })
    )
  );
});
