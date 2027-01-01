import { it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Ref from "effect/Ref";
import { Locator, Play, TestHost } from "effect/ui/testing";

import {
  RevokeOtherSessions,
  RevokeSession,
  SessionsQuery,
} from "../../../shared/api/index.ts";
import {
  AuthFailure,
  NetworkReasonSchema,
  RejectedReasonSchema,
  SecurityClient,
  TokenStore,
} from "../../../shared/auth/index.ts";
import type { SecuritySession } from "../../../shared/auth/index.ts";
import { SecurityDevicesPageNoDeps } from "./security-devices-page.ts";

const loadError = "Could not load your devices. Reload the page.";

const loading = "Loading your devices…";

const byId = (id: string) => Locator.attr("id", id);

const at = (iso: string) => DateTime.makeUnsafe(iso);

const currentSession: SecuritySession = {
  id: "session-current",
  isCurrent: true,
  lastActiveAt: at("2026-12-30T10:00:00.000Z"),
  title: "Chrome on Linux",
};

const otherSession: SecuritySession = {
  id: "session-other",
  isCurrent: false,
  lastActiveAt: at("2026-12-29T10:00:00.000Z"),
  title: "Safari on iPhone",
};

const makeLayer = (
  sessionsLayer: Layer.Layer<SessionsQuery>,
  revokeOtherLayer: Layer.Layer<RevokeOtherSessions> = RevokeOtherSessions.toLayer(
    () => Effect.void
  )
) =>
  Layer.mergeAll(
    TestHost.layer(),
    sessionsLayer,
    RevokeSession.toLayer(() => Effect.void),
    revokeOtherLayer
  ).pipe(
    Layer.provide(
      Layer.mergeAll(SecurityClient.layerTest(), TokenStore.layerTest())
    )
  );

it.effect("shows the current device and other devices with dates", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          SessionsQuery.toLayer(() =>
            Effect.succeed([currentSession, otherSession])
          )
        )
      )
    );

    yield* play.expect(Locator.text("Chrome on Linux")).toExist();
    yield* play.expect(Locator.text("This device")).toExist();
    yield* play.expect(Locator.text("Safari on iPhone")).toExist();
    yield* play.expect(Locator.text("Last active Dec 30, 2026")).toExist();
    yield* play.expect(byId("sign-out-session-other")).toExist();
    yield* play.expect(byId("sign-out-everywhere-btn")).toExist();
  })
);

it.effect("asks before signing out everywhere", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          SessionsQuery.toLayer(() =>
            Effect.succeed([currentSession, otherSession])
          )
        )
      )
    );

    yield* play.expect(byId("confirm-sign-out-everywhere-btn")).toBeAbsent();

    yield* play.click(byId("sign-out-everywhere-btn"));

    yield* play.expect(Locator.text("Sign out of other devices?")).toExist();
    yield* play
      .expect(
        Locator.text(
          "This signs out every other device. This device stays signed in."
        )
      )
      .toExist();
    yield* play.expect(byId("confirm-sign-out-everywhere-btn")).toExist();
  })
);

it.effect("shows progress while devices load", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(makeLayer(SessionsQuery.toLayer(() => Effect.never)))
    );

    yield* play.expect(Locator.text(loading)).toExist();
    yield* play.expect(Locator.text(loadError)).toBeAbsent();
  })
);

it.effect("says so when devices cannot be loaded", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          SessionsQuery.toLayer(() =>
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

it.effect("says so when signing out everywhere fails", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          SessionsQuery.toLayer(() =>
            Effect.succeed([currentSession, otherSession])
          ),
          RevokeOtherSessions.toLayer(() =>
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

    yield* play.click(byId("sign-out-everywhere-btn"));
    yield* play.click(byId("confirm-sign-out-everywhere-btn"));

    yield* play
      .expect(Locator.text("Could not sign out other devices. Try again."))
      .toExist();
  })
);

it.effect("asks before signing out one device and confirms it", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          SessionsQuery.toLayer(() =>
            Effect.succeed([currentSession, otherSession])
          )
        )
      )
    );

    yield* play.expect(byId("confirm-sign-out-session-other-btn")).toBeAbsent();

    yield* play.click(byId("sign-out-session-other"));
    yield* play.expect(Locator.text("Sign out of Safari on iPhone?")).toExist();
    yield* play.expect(byId("confirm-sign-out-session-other-btn")).toExist();

    yield* play.click(byId("confirm-sign-out-session-other-btn"));
    yield* play.expect(Locator.text("Device signed out.")).toExist();
  })
);

it.effect("shows the server refusal when signing out one device fails", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        Layer.mergeAll(
          TestHost.layer(),
          SessionsQuery.toLayer(() =>
            Effect.succeed([currentSession, otherSession])
          ),
          RevokeSession.toLayer(() =>
            Effect.fail(
              new AuthFailure({
                cause: "gone",
                reason: RejectedReasonSchema.make({
                  message: "That sign-in is already gone. Reload the page.",
                }),
              })
            )
          ),
          RevokeOtherSessions.toLayer(() => Effect.void)
        ).pipe(
          Layer.provide(
            Layer.mergeAll(SecurityClient.layerTest(), TokenStore.layerTest())
          )
        )
      )
    );

    yield* play.click(byId("sign-out-session-other"));
    yield* play.click(byId("confirm-sign-out-session-other-btn"));

    yield* play
      .expect(Locator.text("That sign-in is already gone. Reload the page."))
      .toExist();
    yield* play.expect(Locator.text("Device signed out.")).toBeAbsent();
  })
);

it.effect("confirms signing out everywhere through the shared dialog", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {}).pipe(
      Effect.provide(
        makeLayer(
          SessionsQuery.toLayer(() =>
            Effect.succeed([currentSession, otherSession])
          )
        )
      )
    );

    yield* play.click(byId("sign-out-everywhere-btn"));
    yield* play.click(byId("confirm-sign-out-everywhere-btn"));

    yield* play.expect(Locator.text("Signed out of other devices.")).toExist();
  })
);

const refetchingSessions = SessionsQuery.toLayer(
  Effect.gen(function* build() {
    const calls = yield* Ref.make(0);

    return () =>
      Effect.gen(function* fetchSessions() {
        const call = yield* Ref.updateAndGet(calls, Num.increment);

        return call <= 1 ? [currentSession, otherSession] : [currentSession];
      });
  })
);

it.effect("revoking other devices changes the header without a reload", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SecurityDevicesPageNoDeps, {});

    yield* play.expect(Locator.text("2 devices")).toExist();
    yield* play.click(byId("sign-out-everywhere-btn"));
    yield* play.click(byId("confirm-sign-out-everywhere-btn"));

    yield* play.expect(Locator.text("Signed out of other devices.")).toExist();
    yield* play
      .expect(Locator.text("Devices: Only this device is signed in"))
      .toExist();
    yield* play.expect(Locator.text("2 devices")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(refetchingSessions)))
);
