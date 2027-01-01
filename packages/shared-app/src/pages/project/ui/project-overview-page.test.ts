import { assert, it } from "@effect/vitest";
import type { Task, UpdateProject } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Str from "effect/String";
import { Component, RouterStack } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  ArchiveProjectCommand,
  MoneySummaryQuery,
  ProjectsQuery,
  RefreshProjectsCommand,
  TasksQuery,
  UpdateProjectCommand,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import { projectSeed, taskSeed } from "../../../shared/testing/index.ts";
import { ProjectOverviewPageNoDeps } from "./project-overview-page.ts";

const ProjectOverviewPage = Component.provide(ProjectOverviewPageNoDeps, [
  Device,
]);

const props = { editing: false, projectId: "p1", tenantId: "tenant-1" };

const makeLayer = (options: {
  readonly can?: Parameters<typeof projectSeed>[0];
  readonly moneyLog?: string[];
  readonly tasks?: readonly Task[];
  readonly updates?: UpdateProject[];
}) => {
  const project = projectSeed(options.can);

  return Layer.mergeAll(
    ProjectsQuery.toLayer(() => Effect.succeed([project])),
    ArchiveProjectCommand.toLayer(() => Effect.succeed(true)),
    UpdateProjectCommand.toLayer((payload) =>
      Effect.sync(() => {
        options.updates?.push(payload);

        return project;
      })
    ),
    RefreshProjectsCommand.layer,
    TasksQuery.toLayer(() => Effect.succeed(options.tasks ?? [])),
    MoneySummaryQuery.toLayer(({ projectId }) =>
      Effect.sync(() => {
        options.moneyLog?.push(projectId);

        return {
          budget: 240_000_000,
          byMonth: [],
          bySupplier: [],
          canCreateInvoice: false,
          left: 91_200_000,
          spent: 148_800_000,
          waiting: 1,
        };
      })
    ),
    testKeyboard().layer,
    testViewport().layer,
    Insets.layerTest,
    RouterStack.layer({ routes: AppRoute })
  ).pipe(Layer.provideMerge(TestHost.layer()));
};

it.effect("a member gets no edit, archive or money, and asks for none", () => {
  const moneyLog: string[] = [];

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectOverviewPage, props);

    yield* play.expect(Locator.text("House renovation")).toExist();
    yield* play.expect(Locator.attr("id", "edit-project-btn")).toBeAbsent();
    yield* play.expect(Locator.attr("id", "archive-project-btn")).toBeAbsent();
    yield* play.expect(Locator.text("Spent so far")).toBeAbsent();
    assert.deepStrictEqual(moneyLog, []);
  }).pipe(
    Effect.provide(
      makeLayer({
        can: {
          can: { archive: false, invite: false, money: false, update: false },
        },
        moneyLog,
      })
    )
  );
});

it.effect("renaming a project keeps its budget, dates and colour", () => {
  const updates: UpdateProject[] = [];

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectOverviewPage, {
      ...props,
      editing: true,
    });

    yield* play.type(HtmlLocator.label("Name"), "Rumah Baru");
    yield* play.click(Locator.attr("id", "submit-project-btn"));
    yield* TestHost.settle;
    assert.deepStrictEqual(updates, [
      {
        budget: 240_000_000,
        endsOn: "2027-03-01",
        hue: "violet",
        id: "p1",
        name: "Rumah Baru",
        note: "House renovation",
        startsOn: "2026-12-01",
      },
    ]);
  }).pipe(Effect.provide(makeLayer({ updates })));
});

it.effect(
  "saving a project refetches the money summary it was edited from",
  () => {
    const moneyLog: string[] = [];

    return Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(ProjectOverviewPage, {
        ...props,
        editing: true,
      });

      yield* play.type(HtmlLocator.label("Name"), "Rumah Baru");
      const moneyFetchesBeforeSave = moneyLog.length;

      yield* play.click(Locator.attr("id", "submit-project-btn"));
      yield* TestHost.settle;
      assert.strictEqual(moneyLog.length > moneyFetchesBeforeSave, true);
    }).pipe(Effect.provide(makeLayer({ moneyLog })));
  }
);

it.effect("an end date before the start is refused at its field", () => {
  const updates: UpdateProject[] = [];

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectOverviewPage, {
      ...props,
      editing: true,
    });

    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Day" }),
        HtmlLocator.role("option", { name: "10" })
      )
    );
    yield* play.click(HtmlLocator.role("button", { name: "End Done" }));
    yield* play.click(Locator.attr("id", "submit-project-btn"));
    yield* play
      .expect(Locator.text("End on or after the start date"))
      .toExist();
    assert.deepStrictEqual(updates, []);
  }).pipe(
    Effect.provide(
      makeLayer({
        can: { endsOn: "2026-12-31", startsOn: "2026-12-15" },
        updates,
      })
    )
  );
});

it.effect(
  "overview shows the percent while tasks load, with no next task yet",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(ProjectOverviewPage, props);

      yield* play.expect(Locator.text("50%")).toExist();
      yield* play.expect(Locator.text("Loading tasks…")).toBeAbsent();
      yield* play.expect(Locator.text("Nothing left to do")).toBeAbsent();
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          ProjectsQuery.toLayer(() => Effect.succeed([projectSeed()])),
          ArchiveProjectCommand.toLayer(() => Effect.succeed(true)),
          UpdateProjectCommand.toLayer(() => Effect.succeed(projectSeed())),
          RefreshProjectsCommand.layer,
          TasksQuery.toLayer(() => Effect.never),
          MoneySummaryQuery.toLayer(() =>
            Effect.succeed({
              budget: 240_000_000,
              byMonth: [],
              bySupplier: [],
              canCreateInvoice: false,
              left: 91_200_000,
              spent: 148_800_000,
              waiting: 1,
            })
          ),
          testKeyboard().layer,
          testViewport().layer,
          Insets.layerTest,
          RouterStack.layer({ routes: AppRoute })
        ).pipe(Layer.provideMerge(TestHost.layer()))
      )
    )
);

it.effect("a note over 5,000 characters says so at the field", () => {
  const updates: UpdateProject[] = [];

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectOverviewPage, {
      ...props,
      editing: true,
    });

    yield* play.type(
      HtmlLocator.label("Note (optional)"),
      Str.repeat("x", 5001)
    );
    yield* play.click(Locator.attr("id", "submit-project-btn"));
    yield* play.expect(Locator.text("Use 5000 characters or fewer")).toExist();
    assert.deepStrictEqual(updates, []);
  }).pipe(Effect.provide(makeLayer({ updates })));
});

it.effect("this week lists open tasks due in the next seven days", () => {
  const now = DateTime.nowUnsafe();

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectOverviewPage, props);

    yield* play.expect(Locator.text("Tile delivery")).toExist();
    yield* play.expect(Locator.text("Final cleaning")).toBeAbsent();
    yield* play.expect(Locator.text("Paid deposit")).toBeAbsent();
  }).pipe(
    Effect.provide(
      makeLayer({
        tasks: [
          taskSeed({
            dueAt: DateTime.add(now, { days: 2 }),
            id: "soon",
            title: "Tile delivery",
          }),
          taskSeed({
            dueAt: DateTime.add(now, { days: 20 }),
            id: "later",
            title: "Final cleaning",
          }),
          taskSeed({
            done: true,
            dueAt: DateTime.add(now, { days: 1 }),
            id: "done",
            title: "Paid deposit",
          }),
        ],
      })
    )
  );
});
