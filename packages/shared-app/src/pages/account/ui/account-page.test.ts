import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { ResendVerification } from "../../../features/resend-verification/index.ts";
import {
  AccessApiFailure,
  AccessClient,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import {
  AuthClient,
  CurrentUserQuery,
  SignOut,
  TokenStore,
} from "../../../shared/auth/index.ts";
import {
  Device,
  Insets,
  Preferences,
  Settings,
  UpdatePreferences,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { AccountEventsSchema, AccountPageNoDeps } from "./account-page.ts";

const loadError = "Could not load workspaces. Reload the page.";

const loading = "Loading workspaces…";

const keyboard = testKeyboard();
const viewport = testViewport();

const AccountPage = Component.provide(AccountPageNoDeps, [Device, Settings]);

const tokenStore = TokenStore.layerTest();

const services = Layer.mergeAll(
  keyboard.layer,
  viewport.layer,
  Insets.layerTest,
  UpdatePreferences.layer,
  CurrentUserQuery.layer,
  ResendVerification.layer,
  SignOut.layer
).pipe(
  Layer.provide(AccessClient.layerTest().pipe(Layer.provide(tokenStore))),
  Layer.provide(AuthClient.layerTest().pipe(Layer.provide(tokenStore))),
  Layer.provideMerge(Preferences.layerTest({}))
);

const testLayer = services.pipe(Layer.provideMerge(TestHost.layer()));

it.effect("says so when the workspaces cannot be loaded", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(AccountPage, { section: "spaces" });

    yield* play.expect(Locator.text(loadError)).toExist();
    yield* play.expect(Locator.text(loading)).toBeAbsent();
  }).pipe(
    Effect.provide(
      Layer.merge(
        testLayer,
        WorkspacesQuery.toLayer(() =>
          Effect.fail(
            new AccessApiFailure({ code: "network", message: "Offline." })
          )
        )
      )
    )
  )
);

it.effect("shows progress while the workspaces load", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(AccountPage, { section: "spaces" });

    yield* play.expect(Locator.text(loading)).toExist();
    yield* play.expect(Locator.text(loadError)).toBeAbsent();
  }).pipe(
    Effect.provide(
      Layer.merge(
        testLayer,
        WorkspacesQuery.toLayer(() => Effect.never)
      )
    )
  )
);

it.effect("emits a workspace switch request for the parent to run", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(AccountPage, { section: "spaces" });

    yield* play.expect(Locator.text("Warga RT 05")).toExist();
    yield* play.click(
      HtmlLocator.role("button", { name: "Switch to Warga RT 05" })
    );
    assert.deepStrictEqual(play.root.emitted, [
      AccountEventsSchema.RequestedWorkspaceSwitch({ tenantId: "tenant-2" }),
    ]);
  }).pipe(
    Effect.provide(
      Layer.merge(
        testLayer,
        WorkspacesQuery.toLayer(() =>
          Effect.succeed({
            currentTenantId: "tenant-1",
            workspaces: [
              {
                hue: null,
                name: "Studio Ruang",
                roleKey: "chair",
                tenantId: "tenant-1",
              },
              {
                hue: null,
                name: "Warga RT 05",
                roleKey: "member",
                tenantId: "tenant-2",
              },
            ],
          })
        )
      )
    )
  )
);

it.effect("toggles compact list in the shared settings", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(AccountPage, { section: "settings" });
    const preferences = yield* Preferences;

    yield* play.click(Locator.attr("id", "switch-compact"));
    const current = yield* preferences.current;
    assert.isTrue(current.compactList);
  }).pipe(
    Effect.provide(
      Layer.merge(
        testLayer,
        WorkspacesQuery.toLayer(() =>
          Effect.succeed({ currentTenantId: null, workspaces: [] })
        )
      )
    )
  )
);
