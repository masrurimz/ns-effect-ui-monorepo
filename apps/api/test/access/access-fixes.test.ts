import { expect, layer } from "@effect/vitest";
import { Access, Invites } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  AlertsRepo,
  Database,
  FilesRepo,
  InvoicesRepo,
  ProjectsRepo,
  TasksRepo,
  TeamRepo,
  accessDecisions,
  files,
  invites,
  invoices,
  orgPaths,
  orgs,
  projects,
  seats,
  tasks,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, agentSubject, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import type { MailMessage } from "@ns-effect-ui/identity";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  Cause,
  DateTime,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import { InvitesLive } from "../../src/access/invites-live.ts";
import * as Alerts from "../../src/alerts/handlers.ts";
import * as Files from "../../src/files/handlers.ts";
import * as Money from "../../src/money/handlers.ts";
import * as Projects from "../../src/projects/handlers.ts";
import * as Tasks from "../../src/tasks/handlers.ts";
import * as Team from "../../src/team/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import { seedModuleProjects } from "../support/module-projects.ts";
import {
  siblingSince,
  siblingTenantId as tenantId,
} from "../support/sibling-projects.ts";

const expiredSeatAt = DateTime.toDateUtc(
  DateTime.makeUnsafe("2021-01-01T00:00:00Z")
);

const futureSeatAt = DateTime.toDateUtc(
  DateTime.makeUnsafe("2099-01-01T00:00:00Z")
);

const archiveAt = DateTime.toDateUtc(
  DateTime.makeUnsafe("2026-06-01T00:00:00Z")
);

const failures = (xs: readonly string[]) =>
  Arr.filter(xs, (x) => x !== "Success");

const sent: MailMessage[] = [];
const rnd = Layer.provide(SecureRandom.layerWebCrypto);
const dig = Layer.provide(Digest.layerWebCrypto);

const layersFor = (userId: string, agentId?: string) => {
  const subject =
    agentId === undefined ? userSubject(userId) : agentSubject(agentId, userId);

  const current = Layer.succeed(
    CurrentSubject,
    CurrentSubject.of({ subject, tenantId })
  );

  return Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      rnd,
      dig,
      Layer.provide(Mailer.layerTest(sent))
    ),
    InvitesLive.pipe(Layer.provide(AccessRepo.layer), rnd, dig),
    AccessRepo.layer,
    AlertsRepo.layer,
    FilesRepo.layer.pipe(rnd),
    InvoicesRepo.layer.pipe(rnd),
    ProjectsRepo.layer.pipe(rnd),
    TasksRepo.layer.pipe(rnd),
    TeamRepo.layer.pipe(rnd),
    current,
    Layer.succeed(CurrentUser, { id: userId })
  );
};

const as = <A, E, R>(u: string, op: Effect.Effect<A, E, R>, agent?: string) =>
  op.pipe(Effect.provide(layersFor(u, agent)));

const FailureTagSchema = Schema.Struct({ _tag: Schema.String });

const tag = <A, E, R>(op: Effect.Effect<A, E, R>) =>
  op.pipe(
    Effect.exit,
    Effect.map((exit) => {
      if (Exit.isSuccess(exit)) {
        return "Success";
      }

      const text = Cause.pretty(exit.cause);
      const isDie = !Cause.hasFails(exit.cause);

      const failureTag = Option.match(
        Schema.decodeUnknownOption(FailureTagSchema)(Cause.squash(exit.cause)),
        { onNone: () => "?", onSome: (value) => value._tag }
      );

      return `${isDie ? "Die:" : ""}${failureTag}${/deadlock/u.test(text) ? ":deadlock" : ""}`;
    })
  );

const access = <A, E, R>(f: (a: Access["Service"]) => Effect.Effect<A, E, R>) =>
  Effect.gen(function* accessGen() {
    return yield* f(yield* Access);
  });

const inT = <A, E, R>(f: (db: Database["Service"]) => Effect.Effect<A, E, R>) =>
  Effect.gen(function* inTenantGen() {
    const db = yield* Database;

    return yield* db.withTenant(tenantId, f(db));
  });

const addUser = (id: string, seat?: { org: string; role: string }) =>
  inT((db) =>
    Effect.gen(function* addUserGen() {
      yield* db.insert(user).values({
        email: `${id}@example.com`,
        emailVerified: true,
        id,
        name: id,
      });

      if (seat) {
        yield* db.insert(seats).values({
          id: `seat-${id}`,
          orgId: seat.org,
          roleKey: seat.role,
          tenantId,
          userId: id,
          validFrom: siblingSince,
        });
      }
    })
  );

const archiveProject = (db: Database["Service"]) =>
  db
    .update(projects)
    .set({ archivedAt: archiveAt })
    .where(eq(projects.orgId, "east"));

const archiveEast = inT(archiveProject);

const liveRoles = (org: string, u: string) =>
  inT((db) =>
    db
      .select({ r: seats.roleKey })
      .from(seats)
      .where(
        and(
          eq(seats.orgId, org),
          eq(seats.userId, u),
          sql`(${seats.validTo} is null or ${seats.validTo} > now())`
        )
      )
  ).pipe(
    Effect.map((rows) =>
      Arr.sort(
        Arr.map(rows, (x) => x.r),
        Order.String
      )
    )
  );

const invoice = (id: string, orgId: string) =>
  inT((db) =>
    db.insert(invoices).values({
      amount: 5,
      category: "labour",
      description: "d",
      id,
      issuedOn: "2026-01-01",
      ledgerPath: `root.${orgId}`,
      orgId,
      ownerId: "chair",
      status: "waiting",
      supplier: "S",
      tenantId,
    })
  );

const newInvoice = (projectId: string) =>
  Money.createHandler({
    amount: 5,
    category: "labour",
    description: "d",
    issuedOn: "2026-01-01",
    projectId,
    supplier: "S",
  });

const newTask = (orgId: string) =>
  Tasks.createHandler({ orgId, priority: "normal", tag: "t", title: "x" });

const upload = (
  projectId: string,
  name = "a.txt",
  bytes = new Uint8Array([1])
) => Files.uploadHandler({ bytes, mime: "text/plain", name, projectId });

const whileLocked = <A, E, R, B, E2, R2>(
  org: string,
  op: Effect.Effect<A, E, R>,
  meanwhile: (db: Database["Service"]) => Effect.Effect<B, E2, R2>
) =>
  Effect.gen(function* whileLockedGen() {
    const held = yield* Deferred.make<undefined>();
    const go = yield* Deferred.make<undefined>();

    const holder = yield* Effect.forkChild(
      inT((db) =>
        Effect.gen(function* holderGen() {
          yield* db.select().from(orgs).where(eq(orgs.id, org)).for("update");
          yield* Deferred.succeed(held, undefined);
          yield* Deferred.await(go);
          yield* meanwhile(db);
        })
      )
    );

    yield* Deferred.await(held);
    const running = yield* Effect.forkChild(tag(op));
    yield* Effect.sleep("700 millis");
    yield* Deferred.succeed(go, undefined);
    yield* Fiber.join(holder);

    return yield* Fiber.join(running);
  });

const probe = <A, E>(op: Effect.Effect<A, E, Database>) =>
  inTree(
    Effect.gen(function* probeGen() {
      yield* seedModuleProjects;

      return yield* op;
    })
  );

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("probe", (it) => {
  it.effect("P1 archived project refuses every write", () =>
    probe(
      Effect.gen(function* run() {
        yield* invoice("inv1", "east");
        const f = yield* as("eastmember", upload("east"));

        const invited = yield* Effect.gen(function* invited() {
          yield* as(
            "chair",
            access((a) =>
              a.createInvite({
                email: "late@example.com",
                orgId: "east",
                roleKey: "member",
              })
            )
          );
          yield* addUser("late");

          const tokenMatch = /token=(?<token>\S+)/u.exec(
            sent.at(-1)?.text ?? ""
          );

          return tokenMatch?.groups?.token ?? "";
        });

        yield* archiveEast;

        const got = {
          taskCreate: yield* tag(as("eastmember", newTask("east"))),
          taskUpdate: yield* tag(
            as(
              "eastmember",
              Tasks.updateHandler({ id: "task-east-mine", title: "z" })
            )
          ),
          taskToggle: yield* tag(
            as("eastmember", Tasks.toggleHandler("task-east-mine"))
          ),
          taskDelete: yield* tag(
            as("eastmember", Tasks.deleteHandler("task-east-mine"))
          ),
          fileUpload: yield* tag(as("eastmember", upload("east", "b.txt"))),
          fileDelete: yield* tag(as("eastmember", Files.deleteHandler(f.id))),
          invoiceDecide: yield* tag(
            as(
              "chair",
              Money.decideHandler({ decision: "approved", id: "inv1" })
            )
          ),
          invoiceCreate: yield* tag(as("officer", newInvoice("east"))),
          inviteAccept: yield* tag(
            as(
              "late",
              Effect.gen(function* inviteAccept() {
                const i = yield* Invites;

                return yield* i.acceptInviteByToken({
                  token: decodeURIComponent(invited),
                  userId: "late",
                });
              })
            )
          ),
        };

        expect(got).toEqual({
          fileDelete: "Forbidden",
          fileUpload: "Forbidden",
          inviteAccept: "InviteRejected",
          invoiceCreate: "Forbidden",
          invoiceDecide: "Forbidden",
          taskCreate: "Forbidden",
          taskDelete: "Forbidden",
          taskToggle: "Forbidden",
          taskUpdate: "Forbidden",
        });
      })
    )
  );

  it.effect("P2 east officer sees no west or root invite", () =>
    probe(
      Effect.gen(function* run() {
        yield* as(
          "chair",
          access((a) =>
            a.createInvite({
              email: "westsecret@example.com",
              orgId: "west",
              roleKey: "officer",
            })
          )
        );
        yield* as(
          "chair",
          access((a) =>
            a.createInvite({
              email: "rootsecret@example.com",
              orgId: "root",
              roleKey: "chair",
            })
          )
        );

        const list = yield* as(
          "officer",
          access((a) => a.listPendingInvites)
        );

        const alerts = yield* as("officer", Alerts.getHandler());
        expect({
          list: Arr.map(list, (x) => `${x.email}:${x.roleKey}`),
          alertCount: alerts.counts.invites,
        }).toEqual({ alertCount: 0, list: [] });
      })
    )
  );

  it.effect("P3 east officer cannot kill a west or root invite", () =>
    probe(
      Effect.gen(function* run() {
        yield* as(
          "chair",
          access((a) =>
            a.createInvite({
              email: "x@example.com",
              orgId: "west",
              roleKey: "officer",
            })
          )
        );

        const r = yield* tag(
          as(
            "officer",
            Team.inviteHandler({
              email: "x@example.com",
              orgId: "east",
              roleKey: "member",
            })
          )
        );

        const rows = yield* inT((db) =>
          db
            .select({ org: invites.targetOrgId, revoked: invites.revokedAt })
            .from(invites)
            .where(isNull(invites.revokedAt))
        );

        expect({ r, live: Arr.map(rows, (x) => x.org) }).toEqual({
          live: ["west"],
          r: "InviteRejected",
        });
      })
    )
  );

  it.effect("P4 east member sees no west-only person", () =>
    probe(
      Effect.gen(function* run() {
        const view = yield* as(
          "eastmember",
          access((a) => a.listMembers)
        );

        expect(
          Arr.filter(view.members, (m) => m.userId === "westmember")
        ).toEqual([]);
      })
    )
  );

  it.effect("P5 remove racing a role change really ends access", () =>
    probe(
      Effect.gen(function* run() {
        const r = yield* whileLocked(
          "east",
          as(
            "chair",
            Team.removeHandler({ orgId: "east", userId: "eastmember" })
          ),
          (db) =>
            Effect.gen(function* raceRoleChange() {
              yield* db
                .update(seats)
                .set({ validTo: expiredSeatAt })
                .where(eq(seats.id, "seat-eastmember"));
              yield* db.insert(seats).values({
                id: "seat-new",
                orgId: "east",
                roleKey: "officer",
                tenantId,
                userId: "eastmember",
                validFrom: siblingSince,
              });
            })
        );

        expect({ r, roles: yield* liveRoles("east", "eastmember") }).toEqual({
          r: "Success",
          roles: [],
        });
      })
    )
  );

  it.effect("P5b two role changes at once leave one role", () =>
    probe(
      Effect.gen(function* run() {
        const r = yield* whileLocked(
          "east",
          as(
            "chair",
            Team.setRoleHandler({
              orgId: "east",
              roleKey: "chair",
              userId: "eastmember",
            })
          ),
          (db) =>
            Effect.gen(function* raceSetRole() {
              yield* db
                .update(seats)
                .set({ validTo: expiredSeatAt })
                .where(eq(seats.id, "seat-eastmember"));
              yield* db.insert(seats).values({
                id: "seat-new",
                orgId: "east",
                roleKey: "officer",
                tenantId,
                userId: "eastmember",
                validFrom: siblingSince,
              });
            })
        );

        expect({ r, count: yield* liveRoles("east", "eastmember") }).toEqual({
          count: ["chair"],
          r: "Success",
        });
      })
    )
  );

  it.effect(
    "P6 parallel writes in one project all succeed",
    () =>
      probe(
        Effect.gen(function* run() {
          const uploads: string[] = [];

          for (let round = 0; round < 2; round += 1) {
            uploads.push(
              ...(yield* Effect.forEach(
                [1, 2, 3],
                (n) =>
                  tag(as("eastmember", upload("east", `${round}-${n}.txt`))),
                { concurrency: "unbounded" }
              ))
            );
          }

          const creates: string[] = [];

          for (let round = 0; round < 2; round += 1) {
            creates.push(
              ...(yield* Effect.forEach(
                ["eastmember", "officer"],
                (u) => tag(as(u, newTask("east"))),
                { concurrency: "unbounded" }
              ))
            );
          }

          expect({
            uploads: failures(uploads),
            creates: failures(creates),
          }).toEqual({
            creates: [],
            uploads: [],
          });
        })
      ),
    60_000
  );

  it.effect(
    "P7 two chairs removing each other leave one",
    () =>
      probe(
        Effect.gen(function* run() {
          const counts: string[] = [];

          for (let round = 0; round < 3; round += 1) {
            yield* addUser(`ca${round}`, { org: "west", role: "chair" });
            yield* addUser(`cb${round}`, { org: "west", role: "chair" });

            const r = yield* Effect.all(
              [
                tag(
                  as(
                    `ca${round}`,
                    Team.removeHandler({ orgId: "west", userId: `cb${round}` })
                  )
                ),
                tag(
                  as(
                    `cb${round}`,
                    Team.removeHandler({ orgId: "west", userId: `ca${round}` })
                  )
                ),
              ],
              { concurrency: "unbounded" }
            );

            const left =
              (yield* liveRoles("west", `ca${round}`)).length +
              (yield* liveRoles("west", `cb${round}`)).length;

            counts.push(
              `left ${left} ${Arr.join(Arr.sort(r, Order.String), "/")}`
            );
          }

          expect(
            Arr.filter(
              counts,
              (x) =>
                !Str.startsWith(x, "left 1") ||
                Str.includes(x, "Die") ||
                Str.includes(x, "deadlock") ||
                !Str.includes(x, "Success")
            )
          ).toEqual([]);
          expect(
            Arr.map(
              counts,
              (x) =>
                Arr.filter(Str.split(x, "/"), (t) => t === "Success").length
            )
          ).toEqual([1, 1, 1]);
        })
      ),
    60_000
  );

  it.effect("P8 unreadable things read as missing", () =>
    probe(
      Effect.gen(function* run() {
        yield* as(
          "chair",
          access((a) =>
            a.createInvite({
              email: "w@example.com",
              orgId: "west",
              roleKey: "member",
            })
          )
        );

        const [inv] = yield* inT((db) =>
          db.select({ id: invites.id }).from(invites)
        );

        const got = {
          invoiceHidden: yield* tag(as("officer", newInvoice("west"))),
          invoiceMissing: yield* tag(as("officer", newInvoice("nope"))),
          taskHidden: yield* tag(as("eastmember", newTask("west"))),
          taskMissing: yield* tag(as("eastmember", newTask("nope"))),
          toggleHidden: yield* tag(
            as("eastmember", Tasks.toggleHandler("task-west"))
          ),
          toggleMissing: yield* tag(
            as("eastmember", Tasks.toggleHandler("nope"))
          ),
          deleteHidden: yield* tag(
            as("eastmember", Tasks.deleteHandler("task-west"))
          ),
          deleteMissing: yield* tag(
            as("eastmember", Tasks.deleteHandler("nope"))
          ),
          revokeHidden: yield* tag(
            as(
              "eastmember",
              access((a) => a.revokeInvite({ id: inv?.id ?? "" }))
            )
          ),
          revokeMissing: yield* tag(
            as(
              "eastmember",
              access((a) => a.revokeInvite({ id: "nope" }))
            )
          ),
          orgReadHidden: (yield* as(
            "eastmember",
            access((a) =>
              a.check([
                { action: "org.read", ref: { id: "west", type: "Org" } },
              ])
            )
          ))[0]?.allowed,
          teamRoot: yield* tag(
            as("eastmember", Team.listHandler({ orgId: "root" }))
          ),
        };

        expect([
          got.invoiceHidden,
          got.taskHidden,
          got.toggleHidden,
          got.deleteHidden,
          got.revokeHidden,
          got.invoiceMissing,
          got.taskMissing,
          got.toggleMissing,
          got.deleteMissing,
          got.revokeMissing,
        ]).toEqual([
          "NotFound",
          "TaskNotFound",
          "TaskNotFound",
          "TaskNotFound",
          "NotFound",
          "NotFound",
          "TaskNotFound",
          "TaskNotFound",
          "TaskNotFound",
          "NotFound",
        ]);
      })
    )
  );

  it.effect("P11 removing a dated seat ends it", () =>
    probe(
      Effect.gen(function* run() {
        yield* inT((db) =>
          db
            .update(seats)
            .set({ validTo: futureSeatAt })
            .where(eq(seats.id, "seat-eastmember"))
        );

        const r = yield* tag(
          as(
            "chair",
            Team.removeHandler({ orgId: "east", userId: "eastmember" })
          )
        );

        expect({ r, roles: yield* liveRoles("east", "eastmember") }).toEqual({
          r: "Success",
          roles: [],
        });
      })
    )
  );

  it.effect("P12 archive between the gate and the write", () =>
    probe(
      Effect.gen(function* run() {
        const r = yield* whileLocked(
          "east",
          as(
            "chair",
            Team.addHandler({
              orgId: "east",
              roleKey: "member",
              userId: "westmember",
            })
          ),
          archiveProject
        );

        expect({ r, roles: yield* liveRoles("east", "westmember") }).toEqual({
          r: "Forbidden",
          roles: [],
        });
      })
    )
  );

  it.effect("P13 alerts and invite right agree when hierarchies differ", () =>
    probe(
      Effect.gen(function* run() {
        yield* inT((db) =>
          db
            .update(orgPaths)
            .set({ path: "root.east.west" })
            .where(
              and(
                eq(orgPaths.orgId, "west"),
                eq(orgPaths.hierarchy, "structure")
              )
            )
        );
        yield* as(
          "chair",
          access((a) =>
            a.createInvite({
              email: "w@example.com",
              orgId: "west",
              roleKey: "member",
            })
          )
        );
        const alerts = yield* as("dual", Alerts.getHandler());

        const [d] = yield* as(
          "dual",
          access((a) =>
            a.check([
              { action: "org.invite", ref: { id: "west", type: "Org" } },
            ])
          )
        );

        expect({
          allowed: d?.allowed,
          labels: Arr.map(
            Arr.filter(alerts.items, (x) => x.kind === "invite"),
            (x) => x.label
          ),
        }).toEqual({ allowed: false, labels: [] });
      })
    )
  );

  it.effect("P14 seat removed while an upload waits", () =>
    probe(
      Effect.gen(function* run() {
        yield* whileLocked("east", as("eastmember", upload("east")), (db) =>
          db
            .update(seats)
            .set({ validTo: expiredSeatAt })
            .where(eq(seats.id, "seat-eastmember"))
        );

        const rows = yield* inT((db) =>
          db.select({ id: files.id }).from(files)
        );

        expect(rows).toEqual([]);
      })
    )
  );

  it.effect("P16 project-only seat: role and powers", () =>
    probe(
      Effect.gen(function* run() {
        const o = yield* as(
          "officer",
          access((a) => a.listMembers)
        );

        const w = yield* as(
          "officer",
          Effect.gen(function* w() {
            const i = yield* Invites;

            return yield* i.listWorkspaces;
          })
        );

        yield* as(
          "officer",
          access((a) =>
            a.createInvite({ email: "n@example.com", roleKey: "member" })
          )
        );

        const target = yield* inT((db) =>
          db.select({ org: invites.targetOrgId }).from(invites)
        );

        expect({
          canInvite: o.canInvite,
          role: o.myRoleKey,
          roles: o.assignableRoles,
          target,
          workspaces: Arr.map(w, (workspace) => workspace.tenantId),
        }).toEqual({
          canInvite: true,
          role: "officer",
          roles: ["member"],
          target: [{ org: "east" }],
          workspaces: [tenantId],
        });
      })
    )
  );

  it.effect("P17 RLS is on and forced and hides rows from another tenant", () =>
    probe(
      Effect.gen(function* run() {
        yield* invoice("inv1", "east");
        yield* as("eastmember", upload("east"));
        yield* as("eastmember", Alerts.setPrefsHandler({ invites: false }));

        const db = yield* Database;

        const seen = yield* db.withTenant(
          "other",
          db.execute(
            sql`select (select count(*)::int from files) f, (select count(*)::int from invoices) i, (select count(*)::int from projects) p, (select count(*)::int from user_alerts) u`
          )
        );

        expect(seen.rows).toEqual([{ f: 0, i: 0, p: 0, u: 0 }]);
      })
    )
  );

  it.effect("G1 root officer cannot act in a sibling project", () =>
    probe(
      Effect.gen(function* run() {
        yield* addUser("rootofficer", { org: "root", role: "officer" });

        const money = (yield* as(
          "rootofficer",
          access((a) =>
            a.check([
              {
                action: "project.money.read",
                ref: { id: "west", type: "Project" },
              },
            ])
          )
        ))[0]?.allowed;

        const ownMoney = (yield* as(
          "rootofficer",
          access((a) =>
            a.check([
              {
                action: "invoice.create",
                ref: { id: "root", type: "Org" },
              },
            ])
          )
        ))[0]?.allowed;

        const got = {
          invoiceCreate: yield* tag(as("rootofficer", newInvoice("west"))),
          fileUpload: yield* tag(as("rootofficer", upload("west"))),
          projectUpdate: yield* tag(
            as("rootofficer", Projects.updateHandler({ id: "west" }))
          ),
        };

        expect({ got, money, ownMoney }).toEqual({
          got: {
            fileUpload: "Forbidden",
            invoiceCreate: "Forbidden",
            projectUpdate: "Forbidden",
          },
          money: false,
          ownMoney: true,
        });
      })
    )
  );

  it.effect("G2 org.update does not widen past own org", () =>
    probe(
      Effect.gen(function* run() {
        yield* addUser("eastboss", { org: "east", role: "chair" });

        const widened = (yield* as(
          "chair",
          access((a) =>
            a.check([
              { action: "org.update", ref: { id: "east", type: "Org" } },
            ])
          )
        ))[0]?.allowed;

        const own = (yield* as(
          "eastboss",
          access((a) =>
            a.check([
              { action: "org.update", ref: { id: "east", type: "Org" } },
            ])
          )
        ))[0]?.allowed;

        expect({ own, widened }).toEqual({ own: true, widened: false });
      })
    )
  );

  it.effect("G3 write holds the row lock before the seat lock", () =>
    probe(
      Effect.gen(function* run() {
        const held = yield* Deferred.make<undefined>();
        const go = yield* Deferred.make<undefined>();

        const holder = yield* Effect.forkChild(
          inT((db) =>
            Effect.gen(function* holderGen() {
              yield* db
                .select()
                .from(tasks)
                .where(eq(tasks.id, "task-east-mine"))
                .for("update");
              yield* Deferred.succeed(held, undefined);
              yield* Deferred.await(go);
            })
          )
        );

        yield* Deferred.await(held);

        const toggling = yield* Effect.forkChild(
          tag(as("eastmember", Tasks.toggleHandler("task-east-mine")))
        );

        yield* Effect.sleep("500 millis");
        const removed = yield* Deferred.make<undefined>();

        const removing = yield* Effect.forkChild(
          inT((db) =>
            db
              .update(seats)
              .set({ validTo: expiredSeatAt })
              .where(eq(seats.id, "seat-eastmember"))
          ).pipe(Effect.tap(() => Deferred.succeed(removed, undefined)))
        );

        yield* Effect.sleep("500 millis");
        const removalEarly = yield* Deferred.poll(removed);
        yield* Deferred.succeed(go, undefined);
        yield* Fiber.join(holder);
        const toggleResult = yield* Fiber.join(toggling);
        yield* Fiber.join(removing);
        expect({
          done: (yield* inT((db) =>
            db
              .select({ done: tasks.done })
              .from(tasks)
              .where(eq(tasks.id, "task-east-mine"))
          ))[0]?.done,
          removalEarly: Option.isSome(removalEarly),
          roles: yield* liveRoles("east", "eastmember"),
          toggleResult,
        }).toEqual({
          done: false,
          removalEarly: true,
          roles: [],
          toggleResult: "Forbidden",
        });
      })
    )
  );

  it.effect("finding 5: allowed records no audit rows but check does", () =>
    probe(
      Effect.gen(function* run() {
        const before = (yield* inT((db) => db.select().from(accessDecisions)))
          .length;

        const allowed = yield* as(
          "eastmember",
          access((a) =>
            a.allowed([
              { action: "org.invite", ref: { id: "east", type: "Org" } },
              {
                action: "project.update",
                ref: { id: "east", type: "Project" },
              },
            ])
          )
        );

        expect(Arr.map(allowed, (d) => d.allowed)).toEqual([false, false]);

        const afterAllowed = (yield* inT((db) =>
          db.select().from(accessDecisions)
        )).length;

        expect(afterAllowed).toBe(before);

        const checked = yield* as(
          "eastmember",
          access((a) =>
            a.check([
              { action: "org.invite", ref: { id: "east", type: "Org" } },
            ])
          )
        );

        expect(checked[0]?.allowed).toBe(false);

        const afterCheck = (yield* inT((db) =>
          db.select().from(accessDecisions)
        )).length;

        expect(afterCheck).toBeGreaterThan(afterAllowed);
      })
    )
  );

  it.effect(
    "finding 1: officer cannot demote chair or fellow officer, chair can demote officer",
    () =>
      probe(
        Effect.gen(function* run() {
          yield* addUser("dual-officer", { org: "east", role: "officer" });

          const demoteChair = yield* tag(
            as(
              "officer",
              Team.setRoleHandler({
                orgId: "east",
                roleKey: "member",
                userId: "dual",
              })
            )
          );

          expect(demoteChair).toContain("Forbidden");
          expect(yield* liveRoles("east", "dual")).toContain("chair");

          const demoteOfficer = yield* tag(
            as(
              "officer",
              Team.setRoleHandler({
                orgId: "east",
                roleKey: "member",
                userId: "dual-officer",
              })
            )
          );

          expect(demoteOfficer).toContain("Forbidden");
          expect(yield* liveRoles("east", "dual-officer")).toContain("officer");

          const chairDemotes = yield* tag(
            as(
              "chair",
              Team.setRoleHandler({
                orgId: "east",
                roleKey: "member",
                userId: "dual-officer",
              })
            )
          );

          expect(chairDemotes).toBe("Success");
          expect(yield* liveRoles("east", "dual-officer")).toEqual(["member"]);
        })
      )
  );

  it.effect(
    "finding 3: expired invite in one org does not block inviting to another",
    () =>
      probe(
        Effect.gen(function* run() {
          const db = yield* Database;

          const expiredAt = DateTime.toDateUtc(
            DateTime.makeUnsafe("2026-01-01T00:00:00Z")
          );

          yield* db.withTenant(
            tenantId,
            db.insert(invites).values({
              email: "blocked@example.com",
              expiresAt: expiredAt,
              id: "inv-west-expired",
              invitedBy: "officer",
              roleKey: "member",
              targetOrgId: "west",
              tenantId,
              tokenHash: "hash-west-expired",
            })
          );

          const eastInvite = yield* tag(
            as(
              "officer",
              access((a) =>
                a.createInvite({
                  email: "blocked@example.com",
                  orgId: "east",
                  roleKey: "member",
                })
              )
            )
          );

          expect(eastInvite).toBe("Success");
        })
      )
  );

  it.effect(
    "finding 4: rename vs upload in one project never deadlocks or dies",
    () =>
      probe(
        Effect.gen(function* run() {
          for (let n = 0; n < 5; n += 1) {
            const pair = yield* Effect.all(
              [
                tag(
                  as(
                    "chair",
                    Projects.updateHandler({ id: "east", name: `East ${n}` })
                  )
                ),
                tag(as("eastmember", upload("east", `race-${n}.txt`))),
              ],
              { concurrency: "unbounded" }
            );

            expect(pair).toEqual(["Success", "Success"]);
          }
        })
      )
  );

  it.effect(
    "finding 4: removing a seat races the seat holder own write without deadlock",
    () =>
      probe(
        Effect.gen(function* run() {
          for (let n = 0; n < 3; n += 1) {
            yield* addUser(`victim${n}`, { org: "east", role: "member" });

            const pair = yield* Effect.all(
              [
                tag(
                  as(
                    "chair",
                    Team.removeHandler({ orgId: "east", userId: `victim${n}` })
                  )
                ),
                tag(
                  as(
                    `victim${n}`,
                    Tasks.createHandler({
                      orgId: "east",
                      priority: "normal",
                      tag: "t",
                      title: `x${n}`,
                    })
                  )
                ),
              ],
              { concurrency: "unbounded" }
            );

            expect(
              Arr.filter(
                pair,
                (t) => Str.includes(t, "Die") || Str.includes(t, "deadlock")
              )
            ).toEqual([]);
            expect(Arr.contains(pair, "Success")).toBe(true);
            expect(yield* liveRoles("east", `victim${n}`)).toEqual([]);
          }
        })
      )
  );
});
