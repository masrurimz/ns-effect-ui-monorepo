import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  AddTeamMemberCommand,
  InviteTeamMemberCommand,
  RemoveTeamMemberCommand,
  RetryTeam,
  SetTeamRoleCommand,
  TeamQuery,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import {
  projectClientLayer,
  teamSeed,
  teamTestApi,
} from "../../../shared/testing/index.ts";
import { ProjectTeamPageNoDeps } from "./project-team-page.ts";

const ProjectTeamPage = Component.provide(ProjectTeamPageNoDeps, [Device]);

const props = { projectId: "p1", tenantId: "tenant-1" };

const makeLayer = (api: Layer.Layer<never>) =>
  Layer.mergeAll(
    TeamQuery.layer,
    AddTeamMemberCommand.layer,
    InviteTeamMemberCommand.layer,
    RemoveTeamMemberCommand.layer,
    RetryTeam.layer,
    SetTeamRoleCommand.layer,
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

const chairView = teamSeed({
  assignableRoles: ["chair", "officer", "member"],
});

it.effect("changing a role saves it and says so", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTeamPage, props);

    const role = HtmlLocator.role("combobox", {
      name: "Role for Sari Wulandari",
    });

    yield* play.keydown(role, "ArrowDown");
    yield* play.keydown(HtmlLocator.role("listbox"), "ArrowDown");
    yield* play.keydown(HtmlLocator.role("listbox"), "Enter");
    yield* play.expect(Locator.text("Role changed.")).toExist();
    yield* play.expect(role).toHaveText("Officer");
  }).pipe(Effect.provide(makeLayer(teamTestApi({ team: chairView }))))
);

it.effect("people from the workspace show no project controls", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTeamPage, props);

    yield* play.expect(Locator.text("Member · From the workspace")).toExist();
    yield* play.expect(Locator.attr("id", "remove-u-member")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(teamTestApi({ team: chairView }))))
);

it.effect("an officer gets no controls over a chair", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTeamPage, props);

    yield* play.expect(Locator.text("Sari Wulandari")).toExist();
    yield* play.expect(Locator.attr("id", "remove-u-chair")).toBeAbsent();
    yield* play.expect(Locator.attr("id", "send-invite-btn")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(
        teamTestApi({ team: teamSeed({ assignableRoles: ["member"] }) })
      )
    )
  )
);

it.effect("a member who may assign no role sees names only", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTeamPage, props);

    yield* play.expect(Locator.text("Sari Wulandari")).toExist();
    yield* play.expect(Locator.attr("id", "send-invite-btn")).toBeAbsent();
    yield* play.expect(Locator.text("new@example.com")).toBeAbsent();
  }).pipe(
    Effect.provide(
      makeLayer(teamTestApi({ team: teamSeed({ assignableRoles: [] }) }))
    )
  )
);

it.effect("the last chair cannot be removed, and the reason shows", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTeamPage, props);

    yield* play.click(Locator.attr("id", "remove-u-chair"));
    yield* play.click(Locator.attr("id", "confirm-remove-u-chair-btn"));
    yield* play
      .expect(
        Locator.text(
          "This person cannot be removed. A project needs at least one chair."
        )
      )
      .toExist();
    yield* play.expect(Locator.text("Sari Wulandari")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(teamTestApi({ failRemove: true, team: chairView }))
    )
  )
);

it.effect("an invite needs a real email before it is sent", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(ProjectTeamPage, props);

    yield* play.type(HtmlLocator.label("Email"), "nobody");
    yield* play.click(Locator.attr("id", "send-invite-btn"));
    yield* play.expect(Locator.text("Enter a valid email address")).toExist();
    yield* play.expect(Locator.text("Invite sent.")).toBeAbsent();
    yield* play.type(HtmlLocator.label("Email"), "sam@example.com");
    yield* play.click(Locator.attr("id", "send-invite-btn"));
    yield* play.expect(Locator.text("Invite sent.")).toExist();
  }).pipe(Effect.provide(makeLayer(teamTestApi({ team: chairView }))))
);
