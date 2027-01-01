import { it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  CreateTaskCommand,
  RefreshProjectTasksCommand,
  TasksQuery,
  UpdateTaskCommand,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import {
  projectClientLayer,
  taskSeed,
  tasksTestApi,
} from "../../../shared/testing/index.ts";
import { ProjectBoardPageNoDeps } from "./project-board-page.ts";

const ProjectBoardPage = Component.provide(ProjectBoardPageNoDeps, [Device]);

const props = { adding: false, projectId: "p1", tenantId: "tenant-1" };

const addingProps = { adding: true, projectId: "p1", tenantId: "tenant-1" };

const makeLayer = (api: Layer.Layer<never>) =>
  Layer.mergeAll(
    TasksQuery.layer,
    CreateTaskCommand.layer,
    RefreshProjectTasksCommand.layer,
    UpdateTaskCommand.layer,
    testKeyboard().layer,
    testViewport({
      height: 900,
      isNative: false,
      pointerCoarse: false,
      tracksScroll: true,
      width: 1440,
    }).layer,
    Insets.layerTest
  ).pipe(
    Layer.provide(projectClientLayer(api)),
    Layer.provideMerge(TestHost.layer())
  );

const lamps = taskSeed({
  id: "t-todo",
  orgId: "p1",
  startedAt: null,
  title: "Order the lamps",
});

const column = (label: string) => HtmlLocator.role("region", { name: label });

const pickDoing = Effect.fn("pickDoing")(function* pickDoing(
  play: Pick<HtmlPlay.HtmlPlay<unknown, never, never>, "keydown">
) {
  yield* play.keydown(
    HtmlLocator.role("combobox", { name: "Move Order the lamps" }),
    "ArrowDown"
  );
  yield* play.keydown(HtmlLocator.role("listbox"), "ArrowDown");
  yield* play.keydown(HtmlLocator.role("listbox"), "Enter");
});

it.effect("groups tasks by stage with their counts", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectBoardPage, props);

    yield* play.expect(column("To do, 1")).toExist();
    yield* play.expect(column("Doing, 1")).toExist();
    yield* play.expect(column("Done, 0")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(
        tasksTestApi({
          tasks: [
            lamps,
            taskSeed({
              id: "t-doing",
              orgId: "p1",
              startedAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
              title: "Tile the bathroom",
            }),
          ],
        })
      )
    )
  )
);

it.effect("moving a task to Doing changes its column", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectBoardPage, props);

    yield* play.expect(column("To do, 1")).toExist();
    yield* pickDoing(play);
    yield* play.expect(column("Doing, 1")).toExist();
    yield* play.expect(column("To do, 0")).toExist();
  }).pipe(Effect.provide(makeLayer(tasksTestApi({ tasks: [lamps] }))))
);

it.effect("a refused move leaves the task where it was and says so", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectBoardPage, props);

    yield* play.expect(column("To do, 1")).toExist();
    yield* pickDoing(play);
    yield* play
      .expect(Locator.text("Could not move the task. Try again."))
      .toExist();
    yield* play.expect(column("To do, 1")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(tasksTestApi({ failUpdate: true, tasks: [lamps] }))
    )
  )
);

it.effect("someone who may not edit a task gets no move button", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectBoardPage, props);

    yield* play.expect(Locator.text("Order the lamps")).toExist();
    yield* play
      .expect(HtmlLocator.role("combobox", { name: "Move Order the lamps" }))
      .toBeAbsent();
  }).pipe(
    Effect.provide(
      makeLayer(tasksTestApi({ tasks: [{ ...lamps, canEdit: false }] }))
    )
  )
);

it.effect("shows the add form when adding is on", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectBoardPage, addingProps);

    yield* play.expect(HtmlLocator.label("Title")).toExist();
    yield* play.expect(Locator.attr("id", "board-add-btn")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(tasksTestApi({}))))
);

it.effect("adds the first task from an empty board", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectBoardPage, addingProps);

    yield* play.click(Locator.attr("id", "board-add-submit"));
    yield* play.expect(Locator.text("Give the task a title")).toExist();
    yield* play.type(HtmlLocator.label("Title"), "Paint the hallway");
    yield* play.click(Locator.attr("id", "board-add-submit"));
    yield* play.expect(Locator.text("Paint the hallway")).toExist();
    yield* play.expect(column("To do, 1")).toExist();
  }).pipe(Effect.provide(makeLayer(tasksTestApi({}))))
);
