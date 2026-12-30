import type { Placement, ResourceValue } from "@ns-effect-ui/domain";
import {
  DatabaseError,
  hierarchy,
  placement,
  subjectId,
} from "@ns-effect-ui/domain";
import { inArray } from "drizzle-orm";
import { Effect } from "effect";
import * as Arr from "effect/Array";

import type { Database } from "../database.ts";
import { files } from "../files/schema.ts";
import { invoices } from "../invoices/schema.ts";
import { orgPaths, orgs } from "../orgs/schema.ts";
import { projects } from "../projects/schema.ts";
import { tasks } from "../tasks/schema.ts";

export interface FactRef {
  readonly id: string;
  readonly type: string;
  readonly hierarchy?: string | undefined;
}

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

const loadOrgPlacements = (
  db: Database["Service"],
  orgIds: readonly string[]
) =>
  Effect.gen(function* loadOrgPaths() {
    const rows = yield* db
      .select()
      .from(orgPaths)
      .where(inArray(orgPaths.orgId, orgIds));

    return Arr.map(rows, (row) => ({
      orgId: row.orgId,
      placement: placement(row.hierarchy, row.path),
    }));
  }).pipe(Effect.mapError(toDatabaseError));

export const loadFacts = Effect.fn("db.loadFacts")(function* loadFacts(
  db: Database["Service"],
  refs: readonly FactRef[],
  lock: boolean
) {
  const values: ResourceValue[] = [];

  const taskIds = Arr.flatMap(refs, (ref) =>
    ref.type === "Task" ? [ref.id] : []
  );

  if (taskIds.length > 0) {
    const query = db
      .select({
        done: tasks.done,
        id: tasks.id,
        ledgerPath: tasks.ledgerPath,
        ownerId: tasks.ownerId,
      })
      .from(tasks)
      .where(inArray(tasks.id, taskIds));

    const rows = yield* lock ? query.for("update") : query;

    for (const row of rows) {
      values.push({
        facts: { done: row.done },
        hierarchy: hierarchy("ledger"),
        id: row.id,
        ownerId: subjectId(row.ownerId),
        placements: [placement("ledger", row.ledgerPath)],
        type: "Task",
      });
    }
  }

  const orgIds = Arr.flatMap(refs, (ref) =>
    ref.type === "Org" ? [ref.id] : []
  );

  const hierarchyByOrgId = new Map(
    Arr.flatMap(refs, (ref) =>
      ref.type === "Org" ? [[ref.id, ref.hierarchy ?? "ledger"] as const] : []
    )
  );

  if (orgIds.length > 0) {
    const query = db
      .select({ endsAt: orgs.endsAt, id: orgs.id })
      .from(orgs)
      .where(inArray(orgs.id, orgIds));

    const rows = yield* lock ? query.for("update") : query;
    const paths = yield* loadOrgPlacements(db, orgIds);

    const placementsByOrg = new Map<string, Placement[]>();

    for (const entry of paths) {
      const list = placementsByOrg.get(entry.orgId) ?? [];
      list.push(entry.placement);
      placementsByOrg.set(entry.orgId, list);
    }

    for (const row of rows) {
      values.push({
        facts: {},
        hierarchy: hierarchy(hierarchyByOrgId.get(row.id) ?? "ledger"),
        id: row.id,
        placements: placementsByOrg.get(row.id) ?? [],
        type: "Org",
      });
    }
  }

  const projectIds = Arr.flatMap(refs, (ref) =>
    ref.type === "Project" ? [ref.id] : []
  );

  if (projectIds.length > 0) {
    const query = db
      .select({
        archivedAt: projects.archivedAt,
        id: projects.orgId,
        ledgerPath: projects.ledgerPath,
        ownerId: projects.ownerId,
      })
      .from(projects)
      .where(inArray(projects.orgId, projectIds));

    const rows = yield* lock ? query.for("update") : query;

    for (const row of rows) {
      values.push({
        facts: { archived: row.archivedAt !== null },
        hierarchy: hierarchy("ledger"),
        id: row.id,
        ownerId: subjectId(row.ownerId),
        placements: [placement("ledger", row.ledgerPath)],
        type: "Project",
      });
    }
  }

  const invoiceIds = Arr.flatMap(refs, (ref) =>
    ref.type === "Invoice" ? [ref.id] : []
  );

  if (invoiceIds.length > 0) {
    const query = db
      .select({
        id: invoices.id,
        ledgerPath: invoices.ledgerPath,
        ownerId: invoices.ownerId,
        status: invoices.status,
      })
      .from(invoices)
      .where(inArray(invoices.id, invoiceIds));

    const rows = yield* lock ? query.for("update") : query;

    for (const row of rows) {
      values.push({
        facts: { status: row.status },
        hierarchy: hierarchy("ledger"),
        id: row.id,
        ownerId: subjectId(row.ownerId),
        placements: [placement("ledger", row.ledgerPath)],
        type: "Invoice",
      });
    }
  }

  const fileIds = Arr.flatMap(refs, (ref) =>
    ref.type === "File" ? [ref.id] : []
  );

  if (fileIds.length > 0) {
    const query = db
      .select({
        id: files.id,
        ledgerPath: files.ledgerPath,
        ownerId: files.ownerId,
      })
      .from(files)
      .where(inArray(files.id, fileIds));

    const rows = yield* lock ? query.for("update") : query;

    for (const row of rows) {
      values.push({
        facts: {},
        hierarchy: hierarchy("ledger"),
        id: row.id,
        ownerId: subjectId(row.ownerId),
        placements: [placement("ledger", row.ledgerPath)],
        type: "File",
      });
    }
  }

  return values;
}, Effect.mapError(toDatabaseError));
