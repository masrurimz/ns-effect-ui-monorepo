import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  ProjectsQuery,
  RefreshProjectsCommand,
  WorkspaceViewQuery,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import {
  projectClientLayer,
  projectSeed,
  projectTestApi,
} from "../../../shared/testing/index.ts";
import { endLabel, ProjectsPageNoDeps } from "./projects-page.ts";

const ProjectsPage = Component.provide(ProjectsPageNoDeps, [Device]);

const desktopViewport = {
  height: 900,
  isNative: false,
  pointerCoarse: false,
  tracksScroll: true,
  width: 1440,
};

const phoneViewport = {
  height: 844,
  isNative: false,
  pointerCoarse: false,
  tracksScroll: true,
  width: 390,
};

const makeLayer = (
  api: Layer.Layer<never>,
  canCreate: boolean,
  viewport: typeof desktopViewport = desktopViewport
) =>
  Layer.mergeAll(
    ProjectsQuery.layer.pipe(Layer.provide(projectClientLayer(api))),
    RefreshProjectsCommand.layer,
    WorkspaceViewQuery.toLayer(() =>
      Effect.succeed({
        can: { createProject: canCreate, update: false },
        hue: null,
        name: "Workspace",
        tenantId: "tenant-1",
      })
    ),
    testKeyboard().layer,
    testViewport(viewport).layer,
    Insets.layerTest
  ).pipe(Layer.provideMerge(TestHost.layer()));

it.effect("lists projects with their note, progress and end date", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectsPage, { tenantId: "tenant-1" });

    yield* play.expect(Locator.text("Rumah Lestari")).toExist();
    yield* play.expect(Locator.text("House · 2 of 4 done")).toExist();
    yield* play.expect(Locator.text("No tasks yet")).toExist();
    yield* play.expect(Locator.attr("id", "new-project-btn")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(
        projectTestApi({
          projects: [
            projectSeed({ doneTasks: 2, note: "House", totalTasks: 4 }),
            projectSeed({
              doneTasks: 0,
              id: "p2",
              name: "Kopi Senja",
              note: "",
              totalTasks: 0,
            }),
          ],
        }),
        true
      )
    )
  )
);

it.effect("keeps the create button in the empty state on a phone", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectsPage, { tenantId: "tenant-1" });

    yield* play.expect(Locator.text("No projects yet")).toExist();
    yield* play.expect(Locator.attr("id", "new-project-btn")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(projectTestApi({ projects: [] }), true, phoneViewport)
    )
  )
);

it.effect("someone who may not create a project gets no button", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectsPage, { tenantId: "tenant-1" });

    yield* play.expect(Locator.text("No projects yet")).toExist();
    yield* play
      .expect(Locator.text("Projects you are added to show here."))
      .toExist();
    yield* play.expect(Locator.attr("id", "new-project-btn")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(projectTestApi({ projects: [] }), false)))
);

it("counts days to the end in the person's own time zone", () => {
  const lateEvening = DateTime.makeUnsafe("2026-12-31T18:00:00Z");

  const text = (endsOn: string, zone: string) =>
    endLabel(endsOn, lateEvening, zone).text;

  assert.strictEqual(text("2027-01-01", "UTC"), "1 day");
  assert.strictEqual(text("2027-01-01", "Asia/Jakarta"), "Ends today");
  assert.strictEqual(text("2026-12-31", "Asia/Jakarta"), "Past its end date");
  assert.strictEqual(text("2027-01-15", "UTC"), "15 days");
});
