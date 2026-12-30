import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { ResendVerification } from "../../../features/resend-verification/index.ts";
import {
  AccessApiFailure,
  AccessClient,
  SwitchWorkspace,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import {
  AuthClient,
  CurrentUserQuery,
  SignOut,
  TokenStore,
} from "../../../shared/auth/index.ts";
import { FetchSnapshot } from "../../../shared/device/index.ts";
import { AccountPageNoDeps } from "./account-page.ts";

const loadError = "Could not load workspaces. Reload the page.";

const loading = "Loading workspaces…";

const props = {
  compactMode: false,
  hapticsEnabled: false,
  section: "workspaces" as const,
};

const services = Layer.mergeAll(
  CurrentUserQuery.layer,
  ResendVerification.layer,
  SignOut.layer,
  SwitchWorkspace.layer,
  FetchSnapshot.toLayer(() => Effect.never)
).pipe(
  Layer.provide(AccessClient.layerTest()),
  Layer.provide(AuthClient.layerTest()),
  Layer.provide(TokenStore.layerTest())
);

const testLayer = Layer.mergeAll(TestHost.layer(), services);

it.effect("says so when the workspaces cannot be loaded", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(AccountPageNoDeps, props);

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
    const play = yield* Play.make(AccountPageNoDeps, props);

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

it.effect("lists the workspaces once they load", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(AccountPageNoDeps, props);

    yield* play.expect(Locator.text("North branch")).toExist();
    yield* play.expect(Locator.text(loadError)).toBeAbsent();
    yield* play.expect(Locator.text(loading)).toBeAbsent();
  }).pipe(
    Effect.provide(
      Layer.merge(
        testLayer,
        WorkspacesQuery.toLayer(() =>
          Effect.succeed({
            currentTenantId: "north",
            workspaces: [
              { name: "North branch", roleKey: "chair", tenantId: "north" },
            ],
          })
        )
      )
    )
  )
);
