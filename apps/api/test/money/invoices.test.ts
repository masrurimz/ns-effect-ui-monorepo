import { expect, layer } from "@effect/vitest";
import {
  AccessRepo,
  Database,
  InvoicesRepo,
  invoices,
  projects,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import {
  CreateInvoiceSchema,
  CurrentUser,
  userSubject,
} from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq } from "drizzle-orm";
import {
  DateTime,
  Effect,
  Fiber,
  Layer,
  Option,
  Predicate,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import {
  createHandler,
  decideHandler,
  listHandler,
  summaryHandler,
} from "../../src/money/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import {
  seedSiblingProjects,
  siblingTenantId,
} from "../support/sibling-projects.ts";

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

const moneyAs = (userId: string) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId))
    ),
    InvoicesRepo.layer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
    AccessRepo.layer,
    currentSubjectLive(userId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(userId: string, operation: Effect.Effect<A, E, R>) =>
  operation.pipe(Effect.provide(moneyAs(userId)));

const inMoney = <A, E>(operation: Effect.Effect<A, E, Database>) =>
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

const invoiceRow = (id: string) =>
  runInTenant((db) =>
    db.select().from(invoices).where(eq(invoices.id, id))
  ).pipe(Effect.map((rows) => rows[0]));

const seedMoney = Effect.gen(function* seed() {
  yield* seedSiblingProjects;

  const db = yield* Database;

  yield* db.withTenant(
    siblingTenantId,
    Effect.gen(function* seedTenant() {
      yield* db.insert(projects).values([
        {
          budget: 1_000_000,
          ledgerPath: "root.east",
          note: "",
          orgId: "east",
          ownerId: "chair",
          tenantId: siblingTenantId,
        },
        {
          budget: 500_000,
          ledgerPath: "root.west",
          note: "",
          orgId: "west",
          ownerId: "chair",
          tenantId: siblingTenantId,
        },
      ]);

      yield* db.insert(invoices).values([
        {
          amount: 100_000,
          category: "materials",
          description: "inv-east-mat-jan",
          id: "inv-east-mat-jan",
          issuedOn: "2026-01-15",
          ledgerPath: "root.east",
          orgId: "east",
          ownerId: "officer",
          decidedAt: DateTime.toDateUtc(
            DateTime.makeUnsafe("2026-02-01T00:00:00Z")
          ),
          decidedBy: "chair",
          status: "approved",
          supplier: "Supplier A",
          tenantId: siblingTenantId,
        },
        {
          amount: 50_000,
          category: "labour",
          description: "inv-east-lab-jan",
          id: "inv-east-lab-jan",
          issuedOn: "2026-01-20",
          ledgerPath: "root.east",
          orgId: "east",
          ownerId: "officer",
          decidedAt: DateTime.toDateUtc(
            DateTime.makeUnsafe("2026-02-01T00:00:00Z")
          ),
          decidedBy: "chair",
          status: "approved",
          supplier: "Supplier B",
          tenantId: siblingTenantId,
        },
        {
          amount: 70_000,
          category: "materials",
          description: "inv-east-mat-feb",
          id: "inv-east-mat-feb",
          issuedOn: "2026-02-10",
          ledgerPath: "root.east",
          orgId: "east",
          ownerId: "officer",
          decidedAt: DateTime.toDateUtc(
            DateTime.makeUnsafe("2026-02-01T00:00:00Z")
          ),
          decidedBy: "chair",
          status: "approved",
          supplier: "Supplier A",
          tenantId: siblingTenantId,
        },
        {
          amount: 30_000,
          category: "labour",
          description: "inv-east-wait-feb",
          id: "inv-east-wait-feb",
          issuedOn: "2026-02-15",
          ledgerPath: "root.east",
          orgId: "east",
          ownerId: "officer",
          status: "waiting",
          supplier: "Supplier C",
          tenantId: siblingTenantId,
        },
        {
          amount: 99_000,
          category: "materials",
          description: "inv-east-rejected",
          id: "inv-east-rejected",
          issuedOn: "2026-01-25",
          ledgerPath: "root.east",
          orgId: "east",
          ownerId: "officer",
          decidedAt: DateTime.toDateUtc(
            DateTime.makeUnsafe("2026-02-01T00:00:00Z")
          ),
          decidedBy: "chair",
          status: "rejected",
          supplier: "Supplier D",
          tenantId: siblingTenantId,
        },
        {
          amount: 11_000,
          category: "materials",
          description: "inv-west-one",
          id: "inv-west-one",
          issuedOn: "2026-01-12",
          ledgerPath: "root.west",
          orgId: "west",
          ownerId: "westmember",
          decidedAt: DateTime.toDateUtc(
            DateTime.makeUnsafe("2026-02-01T00:00:00Z")
          ),
          decidedBy: "chair",
          status: "approved",
          supplier: "Supplier W",
          tenantId: siblingTenantId,
        },
      ]);
    })
  );
});

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("invoices and money on Postgres", (it) => {
  it.effect("a project member cannot read invoices or money", () =>
    inMoney(
      Effect.gen(function* memberCannotRead() {
        yield* seedMoney;

        yield* expectForbidden(
          asUser("eastmember", listHandler({ projectId: "east" }))
        );
        yield* expectForbidden(
          asUser("eastmember", summaryHandler({ projectId: "east" }))
        );

        const row = yield* invoiceRow("inv-east-mat-jan");
        expect(row?.amount).toBe(100_000);
      })
    )
  );

  it.effect("an officer creates but cannot decide", () =>
    inMoney(
      Effect.gen(function* officerCreateOnly() {
        yield* seedMoney;

        const created = yield* asUser(
          "officer",
          createHandler({
            amount: 42_000,
            category: "materials",
            description: "Concrete",
            issuedOn: "2026-03-05",
            projectId: "east",
            supplier: "Supplier A",
          })
        );

        expect(created.status).toBe("waiting");
        expect(created.amount).toBe(42_000);
        expect(created.canDecide).toBe(false);
        expect(created.decidedBy).toBeNull();
        expect(created.decidedAt).toBeNull();

        const row = yield* invoiceRow(created.id);
        expect(row?.status).toBe("waiting");
        expect(row?.decidedBy).toBeNull();
        expect(row?.decidedAt).toBeNull();

        yield* expectForbidden(
          asUser(
            "officer",
            decideHandler({ decision: "approved", id: created.id })
          )
        );

        const after = yield* invoiceRow(created.id);
        expect(after?.status).toBe("waiting");
      })
    )
  );

  it.effect("a chair decides once and a second decision is refused", () =>
    inMoney(
      Effect.gen(function* chairDecidesOnce() {
        yield* seedMoney;

        const listedBefore = yield* asUser(
          "chair",
          listHandler({ projectId: "east" })
        );

        const before = Option.getOrUndefined(
          Arr.findFirst(
            listedBefore,
            (invoice) => invoice.id === "inv-east-wait-feb"
          )
        );

        expect(before?.canDecide).toBe(true);

        expect(
          yield* asUser(
            "chair",
            decideHandler({ decision: "approved", id: "inv-east-wait-feb" })
          )
        ).toBe(true);

        const listedAfter = yield* asUser(
          "chair",
          listHandler({ projectId: "east" })
        );

        const decided = Option.getOrUndefined(
          Arr.findFirst(
            listedAfter,
            (invoice) => invoice.id === "inv-east-wait-feb"
          )
        );

        expect(decided?.canDecide).toBe(false);
        expect(decided?.decidedBy).toBe("chair");
        expect(decided?.decidedAt).not.toBeNull();

        const row = yield* invoiceRow("inv-east-wait-feb");
        expect(row?.status).toBe("approved");
        expect(row?.decidedBy).toBe("chair");
        expect(row?.decidedAt).not.toBeNull();

        yield* expectNotFound(
          asUser(
            "chair",
            decideHandler({ decision: "rejected", id: "inv-east-wait-feb" })
          )
        );

        const after = yield* invoiceRow("inv-east-wait-feb");
        expect(after?.status).toBe("approved");
        expect(after?.decidedBy).toBe("chair");
      })
    )
  );

  it.effect("two simultaneous decisions let exactly one win", () =>
    inMoney(
      Effect.gen(function* concurrentDecisions() {
        yield* seedMoney;

        const first = yield* Effect.forkChild(
          asUser(
            "chair",
            decideHandler({ decision: "approved", id: "inv-east-wait-feb" })
          )
        );

        const second = yield* Effect.forkChild(
          asUser(
            "dual",
            decideHandler({ decision: "rejected", id: "inv-east-wait-feb" })
          )
        );

        const outcomes = yield* Effect.all([
          Fiber.join(first).pipe(Effect.exit),
          Fiber.join(second).pipe(Effect.exit),
        ]);

        const succeeded = Arr.filter(outcomes, (exit) =>
          Predicate.isTagged(exit, "Success")
        );

        const failed = Arr.filter(outcomes, (exit) =>
          Predicate.isTagged(exit, "Failure")
        );

        expect(succeeded.length).toBe(1);
        expect(failed.length).toBe(1);

        const row = yield* invoiceRow("inv-east-wait-feb");
        expect(["approved", "rejected"]).toContain(row?.status);
        expect(row?.decidedBy).not.toBeNull();
        expect(row?.decidedAt).not.toBeNull();
      })
    )
  );

  it.effect("a sibling project's chair gets NotFound", () =>
    inMoney(
      Effect.gen(function* siblingChair() {
        yield* seedMoney;

        yield* expectNotFound(
          asUser("dual", listHandler({ projectId: "west" }))
        );
        yield* expectNotFound(
          asUser("dual", summaryHandler({ projectId: "west" }))
        );
        yield* expectNotFound(
          asUser(
            "dual",
            decideHandler({ decision: "approved", id: "inv-west-one" })
          )
        );
        yield* expectNotFound(
          asUser(
            "dual",
            createHandler({
              amount: 5000,
              category: "materials",
              description: "Sneaky",
              issuedOn: "2026-03-01",
              projectId: "west",
              supplier: "Supplier X",
            })
          )
        );

        const row = yield* invoiceRow("inv-west-one");
        expect(row?.status).toBe("approved");
      })
    )
  );

  it.effect(
    "money totals split approved, waiting and rejected across two months",
    () =>
      inMoney(
        Effect.gen(function* totals() {
          yield* seedMoney;

          const summary = yield* asUser(
            "officer",
            summaryHandler({ projectId: "east" })
          );

          expect(summary).toEqual({
            budget: 1_000_000,
            canCreateInvoice: true,
            byMonth: [
              { labour: 50_000, materials: 100_000, month: "2026-01" },
              { labour: 0, materials: 70_000, month: "2026-02" },
            ],
            bySupplier: [
              { amount: 170_000, supplier: "Supplier A" },
              { amount: 50_000, supplier: "Supplier B" },
            ],
            left: 780_000,
            spent: 220_000,
            waiting: 30_000,
          });

          const listed = yield* asUser(
            "officer",
            listHandler({ projectId: "east" })
          );

          expect(
            Arr.sort(
              Arr.map(listed, (invoice) => invoice.id),
              Order.String
            )
          ).toEqual([
            "inv-east-lab-jan",
            "inv-east-mat-feb",
            "inv-east-mat-jan",
            "inv-east-rejected",
            "inv-east-wait-feb",
          ]);

          const waiting = Option.getOrUndefined(
            Arr.findFirst(
              listed,
              (invoice) => invoice.id === "inv-east-wait-feb"
            )
          );

          expect(waiting?.canDecide).toBe(false);
          expect(waiting?.decidedBy).toBeNull();
          expect(waiting?.decidedAt).toBeNull();

          const approved = Option.getOrUndefined(
            Arr.findFirst(
              listed,
              (invoice) => invoice.id === "inv-east-mat-jan"
            )
          );

          expect(approved?.canDecide).toBe(false);
          expect(approved?.decidedBy).toBe("chair");
          expect(approved?.decidedAt).not.toBeNull();
        })
      )
  );

  it.effect("zero, negative and unsafe amounts fail the domain schema", () =>
    inMoney(
      Effect.gen(function* badAmounts() {
        const base = {
          category: "materials" as const,
          description: "Check",
          issuedOn: "2026-03-01",
          projectId: "east",
          supplier: "Supplier A",
        };

        for (const amount of [0, -1, Number.MAX_SAFE_INTEGER + 1]) {
          const exit = yield* Effect.exit(
            Schema.decodeEffect(CreateInvoiceSchema)({ ...base, amount })
          );

          expect(exit._tag).toBe("Failure");
        }

        const ok = yield* Schema.decodeEffect(CreateInvoiceSchema)({
          ...base,
          amount: Number.MAX_SAFE_INTEGER,
        });

        expect(ok.amount).toBe(Number.MAX_SAFE_INTEGER);
      })
    )
  );

  it.effect("the database refuses a zero amount insert", () =>
    inMoney(
      Effect.gen(function* dbRefusesZero() {
        yield* seedMoney;

        const db = yield* Database;

        const exit = yield* Effect.exit(
          db.withTenant(
            siblingTenantId,
            db.insert(invoices).values({
              amount: 0,
              category: "materials",
              description: "inv-zero",
              id: "inv-zero",
              issuedOn: "2026-03-01",
              ledgerPath: "root.east",
              orgId: "east",
              ownerId: "officer",
              status: "waiting",
              supplier: "Supplier A",
              tenantId: siblingTenantId,
            })
          )
        );

        expect(exit._tag).toBe("Failure");

        const row = yield* invoiceRow("inv-zero");
        expect(row).toBeUndefined();
      })
    )
  );

  it.effect(
    "a summary whose approved total exceeds the safe integer is refused",
    () =>
      inMoney(
        Effect.gen(function* unsafeTotal() {
          yield* seedMoney;

          const db = yield* Database;

          yield* db.withTenant(
            siblingTenantId,
            db.insert(invoices).values([
              {
                amount: Number.MAX_SAFE_INTEGER,
                category: "materials",
                description: "inv-huge-one",
                id: "inv-huge-one",
                issuedOn: "2026-03-01",
                ledgerPath: "root.east",
                orgId: "east",
                ownerId: "officer",
                decidedAt: DateTime.toDateUtc(
                  DateTime.makeUnsafe("2026-03-01T00:00:00Z")
                ),
                decidedBy: "chair",
                status: "approved",
                supplier: "Supplier A",
                tenantId: siblingTenantId,
              },
              {
                amount: Number.MAX_SAFE_INTEGER,
                category: "labour",
                description: "inv-huge-two",
                id: "inv-huge-two",
                issuedOn: "2026-03-02",
                ledgerPath: "root.east",
                orgId: "east",
                ownerId: "officer",
                decidedAt: DateTime.toDateUtc(
                  DateTime.makeUnsafe("2026-03-01T00:00:00Z")
                ),
                decidedBy: "chair",
                status: "approved",
                supplier: "Supplier B",
                tenantId: siblingTenantId,
              },
            ])
          );

          const exit = yield* Effect.exit(
            asUser("officer", summaryHandler({ projectId: "east" }))
          );

          expect(exit._tag).toBe("Failure");
        })
      )
  );
});
