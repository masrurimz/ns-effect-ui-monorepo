import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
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

const domain = Layer.mergeAll(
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
  Layer.provide(AuthClient.layerTest()),
  Layer.provide(TokenStore.layerTest())
);

const testLayer = Layer.mergeAll(TestHost.layer(), domain);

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
