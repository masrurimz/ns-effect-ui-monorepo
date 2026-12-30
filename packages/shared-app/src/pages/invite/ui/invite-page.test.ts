import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { AccessClient } from "../../../shared/api/index.ts";
import {
  AuthClient,
  Authenticate,
  CurrentUserQuery,
  SessionQuery,
  SignOut,
  TokenStore,
} from "../../../shared/auth/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InvitePageNoDeps } from "./invite-page.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

const byId = (id: string) => Locator.attr("id", id);

const domain = Layer.mergeAll(
  InvitePreviewQuery.layer,
  Authenticate.layer,
  SignOut.layer,
  AcceptInvite.layer,
  CurrentUserQuery.layer,
  SessionQuery.layer
).pipe(
  Layer.provide(AccessClient.layerTest()),
  Layer.provide(AuthClient.layerTest()),
  Layer.provide(TokenStore.layerTest())
);

const testLayer = Layer.mergeAll(TestHost.layer(), domain);

it.effect("swaps the form copy and fields when the mode changes", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(InvitePageNoDeps, { token: "test-token" });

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
