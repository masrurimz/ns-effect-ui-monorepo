import { AppRpc } from "@ns-effect-ui/contracts";
import type { FileSummary, InvoiceSummary, Task } from "@ns-effect-ui/domain";
import {
  Forbidden,
  NotFound,
  TaskNotFound,
  applyStage,
} from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";

import { summaryFor } from "./money-test-api.ts";
import { projectSeed } from "./project-test-api.ts";
import {
  sampleBudget,
  sampleFiles,
  sampleInvoices,
  sampleProjectId,
  sampleProjects,
  sampleTasks,
  sampleTeam,
  sampleTenantId,
  sampleUser,
  sampleWorkspace,
} from "./sample-data.ts";

/** What the sample server answers. Every list follows the same scene. */
export const SampleSceneSchema = Schema.Literals([
  "empty",
  "error",
  "forbidden",
  "full",
  "loading",
]);

export type SampleScene = typeof SampleSceneSchema.Type;

const onlyFor = <A>(scene: SampleScene, rows: readonly A[]) =>
  scene === "empty" ? [] : rows;

const readFor = <A>(scene: SampleScene, value: Effect.Effect<A>) => {
  if (scene === "loading") {
    return Effect.never;
  }

  return scene === "forbidden" ? Effect.fail(noAccess) : value;
};

const noAccess = new Forbidden({
  decisionId: "sample",
  message: "You cannot see this.",
  rules: [],
});

/** The whole app API over in-memory data, so a change on one page shows on the next. */
export const sampleHandlers = (scene: SampleScene) =>
  AppRpc.toLayer(
    Effect.gen(function* buildSample() {
      const now = yield* DateTime.now;
      const invoices = yield* Ref.make(onlyFor(scene, sampleInvoices(now)));
      const tasks = yield* Ref.make(onlyFor(scene, sampleTasks(now)));
      const files = yield* Ref.make(onlyFor(scene, sampleFiles(now)));
      const projects = yield* Ref.make(sampleProjects(now));
      const team = yield* Ref.make(sampleTeam);

      const prefs = yield* Ref.make({
        invites: true,
        invoices: true,
        tasksDue: true,
      });

      const workspace = yield* Ref.make(sampleWorkspace);
      const nextId = yield* Ref.make(1);

      const newId = Effect.map(
        Ref.getAndUpdate(nextId, Num.increment),
        (id) => `sample-${id}`
      );

      const changeTask = (id: string, change: (task: Task) => Task) =>
        Effect.gen(function* change_() {
          const found = Arr.findFirst(
            yield* Ref.get(tasks),
            (task) => task.id === id
          );

          if (Option.isNone(found)) {
            return yield* new TaskNotFound({ id });
          }

          const changed = change(found.value);

          yield* Ref.update(
            tasks,
            Arr.map((task) => (task.id === id ? changed : task))
          );

          return changed;
        });

      return AppRpc.of({
        "alerts.get": () =>
          Effect.gen(function* alerts() {
            const waiting = Arr.filter(
              yield* Ref.get(invoices),
              (invoice) => invoice.status === "waiting"
            );

            const open = Arr.filter(
              yield* Ref.get(tasks),
              (task) => !task.done
            );

            return {
              counts: {
                invites: 0,
                invoices: waiting.length,
                openTasks: open.length,
              },
              items: Arr.map(waiting, (invoice) => ({
                dueAt: null,
                id: invoice.id,
                kind: "invoice" as const,
                label: invoice.supplier,
                orgId: sampleProjectId,
                projectId: sampleProjectId,
              })),
              prefs: yield* Ref.get(prefs),
            };
          }),
        "alerts.setPrefs": (next) =>
          Ref.updateAndGet(prefs, (current) => ({ ...current, ...next })),
        "files.delete": ({ id }) =>
          Ref.update(
            files,
            Arr.filter((file) => file.id !== id)
          ).pipe(Effect.as(true)),
        "files.download": ({ id }) =>
          Effect.gen(function* download() {
            const found = Arr.findFirst(
              yield* Ref.get(files),
              (file) => file.id === id
            );

            return Option.isSome(found)
              ? found.value
              : yield* new NotFound({ id, resourceType: "File" });
          }),
        "files.list": ({ projectId }) =>
          readFor(
            scene,
            Effect.map(Ref.get(files), (rows) => ({
              canUpload: true,
              files: Arr.filter(rows, (file) => file.projectId === projectId),
            }))
          ),
        "files.upload": ({ bytes, mime, name, projectId }) =>
          Effect.gen(function* upload() {
            const file: FileSummary = {
              canDelete: true,
              createdAt: yield* DateTime.now,
              id: yield* newId,
              mime,
              name,
              ownerId: "test-user",
              size: bytes.length,
            };

            yield* Ref.update(
              files,
              Arr.prepend({ ...file, bytes, projectId })
            );

            return file;
          }),
        "invoices.create": ({ amount, category, issuedOn, supplier }) =>
          Effect.gen(function* create() {
            const invoice: InvoiceSummary = {
              amount,
              canDecide: true,
              category,
              decidedAt: null,
              decidedBy: null,
              id: yield* newId,
              issuedOn,
              status: "waiting",
              supplier,
            };

            yield* Ref.update(invoices, Arr.prepend(invoice));

            return invoice;
          }),
        "invoices.decide": ({ decision, id }) =>
          Effect.gen(function* decide() {
            const decidedAt = yield* DateTime.now;

            yield* Ref.update(
              invoices,
              Arr.map((invoice) =>
                invoice.id === id
                  ? {
                      ...invoice,
                      canDecide: false,
                      decidedAt,
                      decidedBy: sampleUser.name,
                      status: decision,
                    }
                  : invoice
              )
            );

            return true;
          }),
        "invoices.list": ({ projectId }) =>
          readFor(
            scene,
            Effect.map(Ref.get(invoices), (rows) =>
              projectId === sampleProjectId ? rows : []
            )
          ),
        "money.summary": ({ projectId }) =>
          readFor(
            scene,
            Effect.map(Ref.get(invoices), (rows) =>
              summaryFor(
                sampleProjectId,
                projectId === sampleProjectId
                  ? Arr.map(rows, (invoice) => ({ invoice, projectId }))
                  : [],
                sampleBudget,
                true
              )
            )
          ),
        "projects.archive": ({ id }) =>
          Ref.update(
            projects,
            Arr.filter((project) => project.id !== id)
          ).pipe(Effect.as(true)),
        "projects.create": (payload) =>
          Effect.gen(function* createProject() {
            const project = projectSeed({
              doneTasks: 0,
              endsOn: payload.endsOn ?? null,
              hue: payload.hue ?? null,
              id: yield* newId,
              invoicesWaiting: 0,
              name: payload.name,
              note: payload.note,
              startsOn: payload.startsOn ?? null,
              totalTasks: 0,
            });

            yield* Ref.update(projects, Arr.append(project));

            return project;
          }),
        "projects.list": () => Ref.get(projects),
        "projects.update": ({ budget: _, ...fields }) =>
          Effect.gen(function* updateProject() {
            const rows = yield* Ref.updateAndGet(
              projects,
              Arr.map((project) =>
                project.id === fields.id ? { ...project, ...fields } : project
              )
            );

            const found = Arr.findFirst(rows, ({ id }) => id === fields.id);

            return Option.isSome(found)
              ? found.value
              : yield* new NotFound({ id: fields.id, resourceType: "Project" });
          }),
        "tasks.create": (payload) =>
          Effect.gen(function* createTask() {
            const task: Task = {
              canDelete: true,
              canEdit: true,
              createdAt: yield* DateTime.now,
              done: false,
              dueAt: payload.dueAt ?? null,
              id: yield* newId,
              notes: "",
              orgId: payload.orgId ?? sampleTenantId,
              priority: payload.priority,
              startedAt: null,
              tag: payload.tag,
              title: payload.title,
            };

            yield* Ref.update(tasks, Arr.prepend(task));

            return task;
          }),
        "tasks.delete": ({ id }) =>
          Ref.update(
            tasks,
            Arr.filter((task) => task.id !== id)
          ),
        "tasks.list": ({ orgId }) =>
          readFor(
            scene,
            Effect.map(
              Ref.get(tasks),
              Arr.filter((task) => orgId === undefined || task.orgId === orgId)
            )
          ),
        "tasks.toggle": ({ id }) =>
          changeTask(id, (task) => ({ ...task, done: !task.done })),
        "tasks.update": ({ id, stage, ...fields }) =>
          Effect.gen(function* updateTask() {
            const at = yield* DateTime.now;

            return yield* changeTask(id, (task) => {
              const staged =
                stage === undefined
                  ? task
                  : { ...task, ...applyStage(task, stage, at) };

              return { ...staged, ...fields };
            });
          }),
        "team.add": ({ roleKey, userId }) =>
          Ref.update(team, (view) => ({
            ...view,
            members: [
              ...view.members,
              {
                inherited: false,
                name: Arr.findFirst(
                  view.candidates,
                  (candidate) => candidate.userId === userId
                ).pipe(
                  Option.map(({ name }) => name),
                  Option.getOrElse(() => userId)
                ),
                roleKey,
                userId,
              },
            ],
          })).pipe(Effect.as(true)),
        "team.invite": () => Effect.succeed(true),
        "team.list": () => readFor(scene, Ref.get(team)),
        "team.remove": ({ userId }) =>
          Ref.update(team, (view) => ({
            ...view,
            members: Arr.filter(
              view.members,
              (member) => member.userId !== userId
            ),
          })).pipe(Effect.as(true)),
        "team.setRole": ({ roleKey, userId }) =>
          Ref.update(team, (view) => ({
            ...view,
            members: Arr.map(view.members, (member) =>
              member.userId === userId ? { ...member, roleKey } : member
            ),
          })).pipe(Effect.as(true)),
        "workspace.get": () =>
          Effect.map(Ref.get(workspace), ({ hue, name, tenantId }) => ({
            can: { createProject: true, update: true },
            hue,
            name,
            tenantId,
          })),
        "workspace.update": (fields) =>
          Ref.updateAndGet(workspace, (current) => ({ ...current, ...fields })),
      });
    })
  );
