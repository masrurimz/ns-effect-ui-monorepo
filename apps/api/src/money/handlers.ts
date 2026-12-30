import { Access } from "@ns-effect-ui/contracts";
import { Database, InvoicesRepo } from "@ns-effect-ui/db";
import type {
  CreateInvoice,
  DatabaseError,
  DecideInvoice,
  InvoiceSummary,
  MoneySummary,
} from "@ns-effect-ui/domain";
import { CurrentUser, model, NotFound } from "@ns-effect-ui/domain";
import { Effect, Option } from "effect";
import * as Arr from "effect/Array";

import { CurrentSubject } from "../access/current-subject.ts";

const annotateInvoices = (
  access: Access["Service"],
  invoices: readonly InvoiceSummary[]
): Effect.Effect<readonly InvoiceSummary[], DatabaseError, CurrentSubject> =>
  Effect.gen(function* annotate() {
    if (invoices.length === 0) {
      return invoices;
    }

    const items = Arr.map(invoices, (invoice) => ({
      action: "invoice.decide" as const,
      ref: { id: invoice.id, type: "Invoice" as const },
    }));

    const decisions = yield* access.allowed(items);

    const byId = new Map<string, boolean>();

    for (const [item, decision] of Arr.zip(items, decisions)) {
      byId.set(item.ref.id, decision.allowed);
    }

    return Arr.map(invoices, (invoice) => ({
      ...invoice,
      canDecide:
        invoice.status === "waiting" && (byId.get(invoice.id) ?? false),
    }));
  });

const annotateSummary = (
  access: Access["Service"],
  summary: MoneySummary,
  projectId: string
): Effect.Effect<MoneySummary, DatabaseError, CurrentSubject> =>
  Effect.gen(function* annotate() {
    const [decision] = yield* access.allowed([
      {
        action: "invoice.create",
        ref: { id: projectId, type: "Org" },
      },
    ]);

    return {
      ...summary,
      canCreateInvoice: decision?.allowed ?? false,
    };
  }).pipe(Effect.catchTag("DatabaseError", Effect.die));

export const summaryHandler = Effect.fn("money.summary")(
  function* summaryHandler(input: { readonly projectId: string }) {
    const access = yield* Access;
    const db = yield* Database;
    const repo = yield* InvoicesRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* access.require("project.money.read", {
      hierarchy: "ledger",
      id: input.projectId,
      type: "Project",
    });

    const scope = yield* access.filter("invoice.read");

    const summary = yield* db.withTenant(
      tenantId,
      repo.summaryForProject(input.projectId, scope)
    );

    return yield* annotateSummary(access, summary, input.projectId);
  },
  Effect.catchTag("DatabaseError", Effect.die)
);

export const listHandler = Effect.fn("invoices.list")(
  function* listHandler(input: { readonly projectId: string }) {
    const access = yield* Access;
    const db = yield* Database;
    const repo = yield* InvoicesRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* access.require("project.money.read", {
      hierarchy: "ledger",
      id: input.projectId,
      type: "Project",
    });

    const scope = yield* access.filter("invoice.read");

    const invoices = yield* db.withTenant(
      tenantId,
      repo.listByProject(input.projectId, scope)
    );

    return yield* annotateInvoices(access, invoices);
  },
  Effect.catchTag("DatabaseError", Effect.die)
);

export const createHandler = Effect.fn("invoices.create")(
  function* createHandler(input: CreateInvoice) {
    const access = yield* Access;
    const repo = yield* InvoicesRepo;
    const subject = yield* CurrentUser;

    yield* access.require("project.read", {
      id: input.projectId,
      type: "Project",
    });

    const { hierarchy } = model.config.actions["invoice.create"];

    const created = yield* access.write(
      "invoice.create",
      { hierarchy, id: input.projectId, type: "Org" },
      undefined,
      input,
      (resource, payload) =>
        Effect.gen(function* createOnOrg() {
          const placement = Option.getOrUndefined(
            Arr.findFirst(
              resource.placements,
              (item) => item.hierarchy === hierarchy
            )
          );

          if (placement === undefined) {
            return yield* Effect.die(
              new Error("invoice create hierarchy missing")
            );
          }

          return yield* repo.createInvoice(subject.id, {
            amount: payload.amount,
            category: payload.category,
            description: payload.description,
            issuedOn: payload.issuedOn,
            ledgerPath: placement.path,
            orgId: resource.id,
            supplier: payload.supplier,
          });
        })
    );

    const [annotated] = yield* annotateInvoices(access, [created]);

    return annotated ?? created;
  },
  Effect.catchTag("DatabaseError", Effect.die)
);

export const decideHandler = Effect.fn("invoices.decide")(
  function* decideHandler(input: DecideInvoice) {
    const access = yield* Access;
    const repo = yield* InvoicesRepo;
    const subject = yield* CurrentUser;

    const scope = yield* access.filter("invoice.decide");

    yield* access.require("invoice.read", {
      hierarchy: "ledger",
      id: input.id,
      type: "Invoice",
    });

    const changed = yield* access.writeMany(
      "invoice.decide",
      { ids: [input.id] },
      undefined,
      input,
      (before, payload) =>
        repo.decideLocked(before, scope, {
          decidedBy: subject.id,
          decision: payload.decision,
        })
    );

    if (changed.length === 0) {
      return yield* new NotFound({ id: input.id, resourceType: "Invoice" });
    }

    return true;
  },
  Effect.catchTag("DatabaseError", Effect.die)
);
