import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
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

const makeDomain = (sessionEmail: string) =>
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
    Layer.provide(AuthClient.layerTest(sessionEmail)),
    Layer.provide(TokenStore.layerTest())
  );

const htmlHostStub = Layer.succeed(Html.Host, {
  blur: () => {
    Effect.runSync(Effect.void);
  },
  focus: () => {
    Effect.runSync(Effect.void);
  },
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
  scrollIntoView: () => {
    Effect.runSync(Effect.void);
  },
  select: () => {
    Effect.runSync(Effect.void);
  },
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

    yield* play.expect(byId("accept-invite-btn")).toExist();
  }).pipe(Effect.provide(inviteeLayer))
);
