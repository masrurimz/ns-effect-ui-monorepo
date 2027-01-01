import { it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  ProjectsQuery,
  RefreshProjectTasksCommand,
  TasksQuery,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { projectSeed, taskSeed } from "../../../shared/testing/index.ts";
import { ProjectTimelinePageNoDeps } from "./project-timeline-page.ts";

const ProjectTimelinePage = Component.provide(ProjectTimelinePageNoDeps, [
  Device,
]);

const props = { projectId: "p1", tenantId: "tenant-1" };

const makeLayer = () =>
  Layer.mergeAll(
    ProjectsQuery.toLayer(() =>
      Effect.succeed([projectSeed({ endsOn: "2999-01-01" })])
    ),
    RefreshProjectTasksCommand.layer,
    TasksQuery.toLayer(() =>
      Effect.succeed([
        taskSeed({
          dueAt: DateTime.makeUnsafe("2026-12-31T00:00:00Z"),
          id: "t1",
          title: "Last task",
        }),
      ])
    ),
    testKeyboard().layer,
    testViewport({
      height: 900,
      isNative: false,
      pointerCoarse: false,
      tracksScroll: true,
      width: 1440,
    }).layer,
    Insets.layerTest
  ).pipe(Layer.provideMerge(TestHost.layer()));

it.effect("the headline uses the project's end date, not the last task", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTimelinePage, props);

    yield* play.expect(Locator.text("Ends Jan 1, 2999")).toExist();
    yield* play.expect(Locator.text("Ends Dec 31, 2026")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer()))
);
