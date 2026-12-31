import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component, RouterStack } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  workspaceTestApi,
  workspaceTestLayer,
} from "../../../shared/testing/index.ts";
import { WorkspaceSettingsPageNoDeps } from "./workspace-settings-page.ts";

const WorkspaceSettingsPage = Component.provide(WorkspaceSettingsPageNoDeps, [
  Device,
]);

const byId = (id: string) => Locator.attr("id", id);

const radio = (label: string) =>
  HtmlLocator.role("radio", { name: `Colour ${label}` });

const byRole = (name: string) => HtmlLocator.role("button", { name });

const makeLayer = (api: ReturnType<typeof workspaceTestApi>) =>
  Layer.mergeAll(
    testKeyboard().layer,
    testViewport({
      height: 800,
      isNative: false,
      pointerCoarse: false,
      tracksScroll: false,
      width: 1280,
    }).layer,
    Insets.layerTest,
    RouterStack.layer({ routes: AppRoute }),
    workspaceTestLayer(api)
  ).pipe(Layer.provideMerge(TestHost.layer()));

it.effect("failed load offers Retry and then loads the form", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(WorkspaceSettingsPage, {
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Could not load the workspace.")).toExist();
    yield* play.click(byId("retry-workspace-btn"));
    yield* play.expect(byId("workspace-name-input")).toExist();
    yield* play.expect(Locator.text("Colour of Studio Ruang")).toExist();
  }).pipe(Effect.provide(makeLayer(workspaceTestApi({ failGetTimes: 1 }))))
);

it.effect("a member sees the facts and no form", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(WorkspaceSettingsPage, {
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Studio Ruang")).toExist();
    yield* play.expect(Locator.text("Honey")).toExist();
    yield* play.expect(Locator.text("Workspace")).toExist();
    yield* play.expect(byId("workspace-name-input")).toBeAbsent();
    yield* play.expect(byId("save-workspace-btn")).toBeAbsent();
    yield* play.expect(byId("workspace-settings-form")).toBeAbsent();
  }).pipe(
    Effect.provide(
      makeLayer(
        workspaceTestApi({
          view: {
            can: { createProject: false, update: false },
            hue: "honey",
            name: "Studio Ruang",
            tenantId: "tenant-1",
          },
        })
      )
    )
  )
);

it.effect("arrow keys move the colour choice and saving shows it", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(WorkspaceSettingsPage, {
      tenantId: "tenant-1",
    });

    yield* play.expect(radio("Blue")).toHaveAttribute("aria-checked", "true");

    yield* play.keydown(radio("Blue"), "ArrowRight");
    yield* play.expect(radio("Honey")).toHaveAttribute("aria-checked", "true");

    yield* play.click(byId("save-workspace-btn"));
    yield* play.expect(Locator.text("Workspace saved.")).toExist();
    yield* play.expect(radio("Honey")).toHaveAttribute("aria-checked", "true");
  }).pipe(Effect.provide(makeLayer(workspaceTestApi())))
);

it.effect("a clean workspace form asks for nothing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(WorkspaceSettingsPage, {
      tenantId: "tenant-1",
    });

    yield* play.expect(byId("workspace-name-input")).toExist();
    yield* play.expect(byRole("Cancel")).toBeAbsent();
    yield* play.expect(byRole("Discard")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(workspaceTestApi())))
);

it.effect(
  "leaving a changed workspace form asks, and only Discard resets",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(WorkspaceSettingsPage, {
        tenantId: "tenant-1",
      });

      yield* play.type(byId("workspace-name-input"), " Baru");
      yield* play.click(byRole("Cancel"));
      yield* play.expect(Locator.text("Discard changes?")).toExist();

      yield* play.click(byRole("Keep editing"));
      yield* play.expect(byRole("Discard")).toBeAbsent();
      yield* play.expect(byRole("Cancel")).toExist();

      yield* play.click(byRole("Cancel"));
      yield* play.click(byRole("Discard"));
      yield* play
        .expect(byId("workspace-name-input"))
        .toHaveValue("Studio Ruang");
      yield* play.expect(byRole("Cancel")).toBeAbsent();
    }).pipe(Effect.provide(makeLayer(workspaceTestApi())))
);

it.effect("leaving after a successful save asks for nothing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(WorkspaceSettingsPage, {
      tenantId: "tenant-1",
    });

    yield* play.type(byId("workspace-name-input"), " Baru");
    yield* play.click(byId("save-workspace-btn"));
    yield* play.expect(Locator.text("Workspace saved.")).toExist();
    yield* play.expect(byRole("Cancel")).toBeAbsent();
    yield* play.expect(byRole("Discard")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(workspaceTestApi())))
);
