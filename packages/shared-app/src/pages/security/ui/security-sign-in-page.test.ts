import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type { Component } from "effect/ui";
import { Locator, Play, TestHost } from "effect/ui/testing";

import {
  ChangePassword,
  PasswordStatusQuery,
  RequestPasswordReset,
} from "../../../shared/api/index.ts";
import {
  AuthClient,
  AuthFailure,
  CurrentUserQuery,
  NetworkReasonSchema,
  RejectedReasonSchema,
  SecurityClient,
  TokenStore,
  UnauthorizedReasonSchema,
} from "../../../shared/auth/index.ts";
import { SecuritySignInPageNoDeps } from "./security-sign-in-page.ts";

type SecuritySignInPlay = Play.Play<
  Component.Model<typeof SecuritySignInPageNoDeps>,
  Component.Message<typeof SecuritySignInPageNoDeps>,
  Component.Events<typeof SecuritySignInPageNoDeps>
>;

const loadError = "Could not load your sign-in settings. Reload the page.";

const loading = "Loading your sign-in settings…";

const byId = (id: string) => Locator.attr("id", id);

const makeLayer = (
  passwordStatus: Layer.Layer<PasswordStatusQuery>,
  changePasswordLayer: Layer.Layer<ChangePassword> = ChangePassword.toLayer(
    () => Effect.void
  )
) =>
  Layer.mergeAll(
    TestHost.layer(),
    CurrentUserQuery.toLayer(() =>
      Effect.succeed({
        email: "dewi@example.com",
        emailVerified: true,
        name: "Dewi",
      })
    ),
    passwordStatus,
    changePasswordLayer,
    RequestPasswordReset.toLayer(() => Effect.void)
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        SecurityClient.layerTest(),
        AuthClient.layerTest("dewi@example.com").pipe(
          Layer.provide(TokenStore.layerTest())
        )
      )
    )
  );

const fireValue = (play: SecuritySignInPlay, id: string, value: string) =>
  play.fire(byId(id), "input", {
    checked: false,
    composing: false,
    files: [],
    inputType: "insertText",
    value,
  });

it.effect("shows email code On with the address and a set password row", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(PasswordStatusQuery.toLayer(() => Effect.succeed(true)))
      )
    );

    yield* play.expect(Locator.text("Email code")).toExist();
    yield* play.expect(Locator.text("dewi@example.com")).toExist();
    yield* play.expect(Locator.text("On")).toExist();
    yield* play.expect(Locator.text("Set")).toExist();
    yield* play.expect(byId("password-row")).toExist();
    yield* play.expect(byId("send-reset-email-btn")).toBeAbsent();
  })
);

it.effect("offers a reset email when no password is set", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(PasswordStatusQuery.toLayer(() => Effect.succeed(false)))
      )
    );

    yield* play.expect(Locator.text("Not set")).toExist();
    yield* play.expect(byId("send-reset-email-btn")).toExist();
    yield* play.expect(byId("password-row")).toBeAbsent();
  })
);

it.effect("shows progress while sign-in settings load", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(makeLayer(PasswordStatusQuery.toLayer(() => Effect.never)))
    );

    yield* play.expect(Locator.text(loading)).toExist();
    yield* play.expect(Locator.text(loadError)).toBeAbsent();
  })
);

it.effect("says so when sign-in settings cannot be loaded", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          PasswordStatusQuery.toLayer(() =>
            Effect.fail(
              new AuthFailure({
                cause: "offline",
                reason: NetworkReasonSchema.make({ cause: "offline" }),
              })
            )
          )
        )
      )
    );

    yield* play.expect(Locator.text(loadError)).toExist();
    yield* play.expect(Locator.text(loading)).toBeAbsent();
  })
);

it.effect("rejects a wrong current password and keeps the form", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          PasswordStatusQuery.toLayer(() => Effect.succeed(true)),
          ChangePassword.toLayer(() =>
            Effect.fail(
              new AuthFailure({
                cause: "wrong",
                reason: RejectedReasonSchema.make({
                  message: "That current password is not right.",
                }),
              })
            )
          )
        )
      )
    );

    yield* play.click(byId("password-row"));
    yield* play.expect(byId("current-password-input")).toExist();

    yield* fireValue(play, "current-password-input", "wrong-password");
    yield* fireValue(play, "new-password-input", "brand-new-password");
    yield* fireValue(play, "confirm-password-input", "brand-new-password");

    yield* play.fire(byId("change-password-form"), "submit", {
      entries: [
        ["currentPassword", "wrong-password"],
        ["newPassword", "brand-new-password"],
        ["confirmPassword", "brand-new-password"],
      ],
      fields: {
        confirmPassword: "brand-new-password",
        currentPassword: "wrong-password",
        newPassword: "brand-new-password",
      },
    });
    yield* play
      .expect(Locator.text("That current password is not right. Try again."))
      .toExist();
    yield* play.expect(byId("current-password-input")).toExist();
  })
);

it.effect("says there is no connection when the change cannot be sent", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          PasswordStatusQuery.toLayer(() => Effect.succeed(true)),
          ChangePassword.toLayer(() =>
            Effect.fail(
              new AuthFailure({
                cause: "offline",
                reason: NetworkReasonSchema.make({ cause: "offline" }),
              })
            )
          )
        )
      )
    );

    yield* play.click(byId("password-row"));
    yield* play.expect(byId("current-password-input")).toExist();

    yield* fireValue(play, "current-password-input", "wrong-password");
    yield* fireValue(play, "new-password-input", "brand-new-password");
    yield* fireValue(play, "confirm-password-input", "brand-new-password");

    yield* play.fire(byId("change-password-form"), "submit", {
      entries: [
        ["currentPassword", "wrong-password"],
        ["newPassword", "brand-new-password"],
        ["confirmPassword", "brand-new-password"],
      ],
      fields: {
        confirmPassword: "brand-new-password",
        currentPassword: "wrong-password",
        newPassword: "brand-new-password",
      },
    });
    yield* play
      .expect(Locator.text("Cannot reach the server. Check your connection."))
      .toExist();
    yield* play
      .expect(Locator.text("That current password is not right. Try again."))
      .toBeAbsent();
    yield* play.expect(byId("current-password-input")).toExist();
  })
);

it.effect("says the session expired when the change is unauthorized", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          PasswordStatusQuery.toLayer(() => Effect.succeed(true)),
          ChangePassword.toLayer(() =>
            Effect.fail(
              new AuthFailure({
                cause: "expired",
                reason: UnauthorizedReasonSchema.make({
                  message: "Your session has expired. Sign in again.",
                }),
              })
            )
          )
        )
      )
    );

    yield* play.click(byId("password-row"));
    yield* play.expect(byId("current-password-input")).toExist();

    yield* fireValue(play, "current-password-input", "wrong-password");
    yield* fireValue(play, "new-password-input", "brand-new-password");
    yield* fireValue(play, "confirm-password-input", "brand-new-password");

    yield* play.fire(byId("change-password-form"), "submit", {
      entries: [
        ["currentPassword", "wrong-password"],
        ["newPassword", "brand-new-password"],
        ["confirmPassword", "brand-new-password"],
      ],
      fields: {
        confirmPassword: "brand-new-password",
        currentPassword: "wrong-password",
        newPassword: "brand-new-password",
      },
    });
    yield* play
      .expect(Locator.text("Your session has expired. Sign in again."))
      .toExist();
    yield* play
      .expect(Locator.text("That current password is not right. Try again."))
      .toBeAbsent();
  })
);

it.effect("submits through the kit form and shows the success notice", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecuritySignInPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          PasswordStatusQuery.toLayer(() => Effect.succeed(true)),
          ChangePassword.toLayer(() => Effect.void)
        )
      )
    );

    yield* play.click(byId("password-row"));
    yield* play.expect(byId("current-password-input")).toExist();

    yield* fireValue(play, "current-password-input", "old-password");
    yield* fireValue(play, "new-password-input", "brand-new-password");
    yield* fireValue(play, "confirm-password-input", "brand-new-password");

    yield* play.fire(byId("change-password-form"), "submit", {
      entries: [
        ["currentPassword", "old-password"],
        ["newPassword", "brand-new-password"],
        ["confirmPassword", "brand-new-password"],
      ],
      fields: {
        confirmPassword: "brand-new-password",
        currentPassword: "old-password",
        newPassword: "brand-new-password",
      },
    });
    yield* play
      .expect(Locator.text("Password changed. Other devices were signed out."))
      .toExist();
  })
);
