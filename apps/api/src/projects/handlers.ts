import { Access } from "@ns-effect-ui/contracts";
import { Database, ProjectsRepo } from "@ns-effect-ui/db";
import type {
  CreateProject,
  DatabaseError,
  ProjectSummary,
  UpdateProject,
} from "@ns-effect-ui/domain";
import {
  CurrentUser,
  DatabaseError as DatabaseErrorValue,
  Forbidden,
  ProjectSummarySchema,
  model,
} from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

const annotate = (
  access: Access["Service"],
  summaries: readonly ProjectSummary[]
) =>
  Effect.gen(function* annotateSummaries() {
    if (summaries.length === 0) {
      return summaries;
    }

    const items = Arr.flatMap(summaries, (summary) => [
      {
        action: "project.update" as const,
        ref: { id: summary.id, type: "Project" as const },
      },
      {
        action: "project.archive" as const,
        ref: { id: summary.id, type: "Project" as const },
      },
      {
        action: "project.money.read" as const,
        ref: { id: summary.id, type: "Project" as const },
      },
      {
        action: "org.invite" as const,
        ref: { id: summary.id, type: "Org" as const },
      },
    ]);

    const decisions = yield* access.allowed(items);

    const byKey = new Map<string, boolean>();

    for (const [item, decision] of Arr.zip(items, decisions)) {
      byKey.set(`${item.action}:${item.ref.id}`, decision.allowed);
    }

    return Arr.map(summaries, (summary) => ({
      ...summary,
      can: {
        archive: byKey.get(`project.archive:${summary.id}`) ?? false,
        invite: byKey.get(`org.invite:${summary.id}`) ?? false,
        money: byKey.get(`project.money.read:${summary.id}`) ?? false,
        update: byKey.get(`project.update:${summary.id}`) ?? false,
      },
    }));
  }).pipe(Effect.catchTag("DatabaseError", dieDatabaseError));

const archivedForbidden = (id: string) =>
  new Forbidden({
    decisionId: "project.archived",
    message: "project is archived",
    rules: [`project:archived:${id}`],
  });

const requireReadableProject = (access: Access["Service"], id: string) =>
  Effect.gen(function* requireProject() {
    const project = yield* access.require("project.read", {
      id,
      type: "Project",
    });

    if (project.facts?.archived === true) {
      return yield* archivedForbidden(id);
    }

    return project;
  });

export const listHandler = Effect.fn("projects.list")(function* listHandler() {
  const access = yield* Access;
  const db = yield* Database;
  const repo = yield* ProjectsRepo;
  const { tenantId } = yield* CurrentSubject;

  return yield* db
    .withTenant(
      tenantId,
      Effect.gen(function* listProjects() {
        const summaries = yield* repo.listScoped(
          yield* access.filter("project.read"),
          yield* access.filter("invoice.decide")
        );

        return yield* annotate(access, summaries);
      })
    )
    .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));
});

export const createHandler = Effect.fn("projects.create")(
  function* createHandler(input: CreateProject) {
    const access = yield* Access;
    const db = yield* Database;
    const repo = yield* ProjectsRepo;
    const subject = yield* CurrentUser;
    const { tenantId } = yield* CurrentSubject;

    const root = yield* db
      .withTenant(tenantId, repo.findRoot)
      .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));

    if (root === null) {
      return yield* new Forbidden({
        decisionId: "project.create",
        message: "no workspace root",
        rules: ["org:no-root"],
      });
    }

    const { hierarchy } = model.config.actions["project.create"];

    const created = yield* access.write(
      "project.create",
      { hierarchy, id: root.id, type: "Org" },
      undefined,
      input,
      (_resource, payload) =>
        Effect.gen(function* createProject() {
          const summary = yield* repo.create({
            budget: payload.budget ?? null,
            endsOn: payload.endsOn ?? null,
            hue: payload.hue ?? null,
            ledgerRootPath: root.ledgerPath,
            name: payload.name,
            note: payload.note,
            ownerId: subject.id,
            startsOn: payload.startsOn ?? null,
            structureRootPath: root.structurePath,
          });

          const [annotated] = yield* annotate(access, [summary]);

          if (annotated === undefined) {
            return yield* new DatabaseErrorValue({
              cause: new Error("created project missing after insert"),
            });
          }

          return annotated;
        })
    );

    return created;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const updateHandler = Effect.fn("projects.update")(
  function* updateHandler(input: UpdateProject) {
    const access = yield* Access;
    const repo = yield* ProjectsRepo;
    const scope = yield* access.filter("project.update");
    const invoiceScope = yield* access.filter("invoice.decide");

    yield* requireReadableProject(access, input.id);

    const changed = yield* access.writeMany(
      "project.update",
      { ids: [input.id] },
      undefined,
      input,
      (beforeRows) => repo.updateLocked(beforeRows, scope, input, invoiceScope)
    );

    const [first] = changed;

    if (first === undefined) {
      return yield* new Forbidden({
        decisionId: "project.update",
        message: "Forbidden",
        rules: [`project:${input.id}`],
      });
    }

    const parsed = yield* Schema.decodeUnknownEffect(ProjectSummarySchema)(
      first.after
    ).pipe(Effect.orDie);

    const [annotated] = yield* annotate(access, [parsed]);

    return annotated ?? parsed;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const archiveHandler = Effect.fn("projects.archive")(
  function* archiveHandler(id: string) {
    const access = yield* Access;
    const repo = yield* ProjectsRepo;
    const scope = yield* access.filter("project.archive");
    const invoiceScope = yield* access.filter("invoice.decide");

    yield* requireReadableProject(access, id);

    const changed = yield* access.writeMany(
      "project.archive",
      { ids: [id] },
      undefined,
      {},
      (beforeRows) =>
        Effect.gen(function* archiveProject() {
          const archived = Arr.some(
            beforeRows,
            (row) => row.facts?.archived === true
          );

          if (archived) {
            return yield* archivedForbidden(id);
          }

          return yield* repo.archiveLocked(beforeRows, scope, invoiceScope);
        })
    );

    if (changed.length === 0) {
      return yield* new Forbidden({
        decisionId: "project.archive",
        message: "Forbidden",
        rules: [`project:${id}`],
      });
    }

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);
