import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { AccessClient } from "../../../shared/api/index.ts";
import {
  AuthClient,
  Authenticate,
  CurrentUserQuery,
  RequestCode,
  SessionQuery,
  SignInWithCode,
  SignOut,
  TokenStore,
} from "../../../shared/auth/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InvitePageNoDeps } from "./invite-page.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

const byId = (id: string) => Locator.attr("id", id);

const makeDomain = (sessionEmail: string, passwordRemoved = false) =>
  Layer.mergeAll(
    InvitePreviewQuery.layer,
    Authenticate.layer,
    RequestCode.layer,
    SignInWithCode.layer,
    SignOut.layer,
    AcceptInvite.layer,
    CurrentUserQuery.layer,
    SessionQuery.layer
  ).pipe(
    Layer.provide(AccessClient.layerTest()),
    Layer.provide(AuthClient.layerTest(sessionEmail, true, passwordRemoved)),
    Layer.provide(TokenStore.layerTest())
  );

const htmlHostStub = Layer.succeed(Html.Host, {
  blur: () => {},
  focus: () => {},
  measure: () => ({
    bottom: 0,
    height: 0,
    left: 0,
    right: 0,
    top: 0,
    width: 0,
    x: 0,
    y: 0,
  }),
  requestSubmit: () => true,
  scrollIntoView: () => {},
  select: () => {},
  showPicker: () => false,
});

const testLayer = Layer.mergeAll(
  TestHost.layer(),
  htmlHostStub,
  makeDomain("test@example.com")
);

const inviteeLayer = Layer.mergeAll(
  TestHost.layer(),
  htmlHostStub,
  makeDomain("invitee@example.com")
);

const inviteeRemovedLayer = Layer.mergeAll(
  TestHost.layer(),
  htmlHostStub,
  makeDomain("invitee@example.com", true)
);

const fillCode = Effect.fn("fillCode")(function* fillCode(
  play: Play.Play<
    Component.Model<typeof InvitePageNoDeps>,
    Component.Message<typeof InvitePageNoDeps>,
    Component.Events<typeof InvitePageNoDeps>
  >
) {
  for (const [index, digit] of ["1", "2", "3", "4", "5", "6"].entries()) {
    yield* play.fire(
      byId(
        index === 0 ? "invite-code-input" : `invite-code-input-${index + 1}`
      ),
      "input",
      {
        checked: false,
        composing: false,
        files: [],
        inputType: "insertText",
        value: digit,
      }
    );
  }
});

it.effect("swaps the form copy and fields when the mode changes", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(InvitePageNoDeps, { token: "test-token" });

    yield* play.click(byId("invite-use-password-btn"));
    yield* play.expect(byId("invite-name-input")).toExist();
    yield* play.expect(byId("invite-email-input")).toBeAbsent();
    yield* play.expect(Locator.text("Create account and join")).toExist();
    yield* play.expect(Locator.text("Sign in to join")).toExist();

    yield* play.click(byId("invite-mode-btn"));
    yield* play.expect(byId("invite-name-input")).toBeAbsent();
    yield* play.expect(byId("invite-email-input")).toExist();
    yield* play.expect(Locator.text("Sign in and join")).toExist();
    yield* play.expect(Locator.text("Create an account to join")).toExist();

    yield* play.click(byId("invite-mode-btn"));
    yield* play.expect(byId("invite-name-input")).toExist();
    yield* play.expect(byId("invite-email-input")).toBeAbsent();
  }).pipe(Effect.provide(testLayer))
);

it.effect("shows the mismatch after signing in on the invite page", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(InvitePageNoDeps, { token: "test-token" });

    yield* play.expect(byId("invite-continue-btn")).toExist();
    yield* play.click(byId("invite-use-password-btn"));
    yield* play.expect(byId("invite-auth-btn")).toExist();
    yield* play.click(byId("invite-mode-btn"));
    yield* play.fire(byId("invite-email-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "owner@example.com",
    });
    yield* play.fire(byId("invite-password-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "password-123",
    });
    yield* play.fire(Locator.tag("form"), "submit", {
      entries: [
        ["email", "owner@example.com"],
        ["password", "password-123"],
      ],
      fields: { email: "owner@example.com", password: "password-123" },
    });
    yield* play.expect(byId("invite-mismatch")).toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect("joins by code sent to the invited address", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(InvitePageNoDeps, { token: "test-token" });

    yield* play.expect(byId("invite-continue-btn")).toExist();
    yield* play.expect(Locator.text("invitee@example.com")).toExist();
    yield* play.click(byId("invite-continue-btn"));
    yield* play.expect(byId("invite-code-input")).toExist();

    yield* fillCode(play);

    yield* play.expect(byId("accept-invite-btn")).toExist();
  }).pipe(Effect.provide(inviteeLayer))
);

it.effect("shows the removed-password notice after joining by code", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(InvitePageNoDeps, { token: "test-token" });

    yield* play.expect(byId("invite-continue-btn")).toExist();
    yield* play.click(byId("invite-continue-btn"));
    yield* play.expect(byId("invite-code-input")).toExist();
    yield* fillCode(play);

    yield* play.expect(byId("invite-password-removed-notice")).toExist();
    yield* play
      .expect(
        Locator.text(
          "Your old password no longer works. You signed in with an email code, so we removed it. Set a new one any time with Forgot password."
        )
      )
      .toExist();
    yield* play.expect(byId("accept-invite-btn")).toBeAbsent();

    yield* play.click(byId("invite-password-removed-continue-btn"));
    yield* play.expect(byId("accept-invite-btn")).toExist();
  }).pipe(Effect.provide(inviteeRemovedLayer))
);

it.effect("offers a password from the invite code step", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(InvitePageNoDeps, { token: "test-token" });

    yield* play.expect(byId("invite-continue-btn")).toExist();
    yield* play.click(byId("invite-continue-btn"));
    yield* play.expect(byId("invite-code-input")).toExist();
    yield* play.click(byId("invite-use-password-from-code-btn"));

    yield* play.expect(byId("invite-auth-btn")).toExist();
    yield* play.expect(byId("invite-code-input")).toBeAbsent();
  }).pipe(Effect.provide(inviteeLayer))
);
