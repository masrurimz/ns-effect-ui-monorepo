import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Ref from "effect/Ref";
import { Locator, Play, TestHost } from "effect/ui/testing";

import {
  AccessApiFailure,
  RetryWorkspaces,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import { SpacesPageEventsSchema, SpacesPageNoDeps } from "./spaces-page.ts";

const byId = (id: string) => Locator.attr("id", id);

const workspacesView = {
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
};

const makeLayer = (queryLayer: Layer.Layer<WorkspacesQuery>) =>
  Layer.mergeAll(queryLayer, RetryWorkspaces.layer).pipe(
    Layer.provideMerge(TestHost.layer())
  );

it.effect("failed load offers Retry and then loads spaces", () => {
  const flaky = WorkspacesQuery.toLayer(
    Effect.gen(function* build() {
      const calls = yield* Ref.make(0);

      return () =>
        Effect.gen(function* fetchWorkspaces() {
          const attempt = yield* Ref.updateAndGet(calls, Num.increment);

          if (attempt === 1) {
            return yield* new AccessApiFailure({
              code: "network",
              message: "Offline.",
            });
          }

          return workspacesView;
        });
    })
  );

  return Effect.gen(function* test() {
    const play = yield* Play.make(SpacesPageNoDeps, { switchFailed: false });

    yield* play.expect(Locator.text("Could not load spaces.")).toExist();
    yield* play.click(byId("retry-spaces-btn"));
    yield* play.expect(Locator.text("Studio Ruang")).toExist();
    yield* play.expect(Locator.text("Warga RT 05")).toExist();
  }).pipe(Effect.provide(makeLayer(flaky)));
});

it.effect("empty spaces shows the empty state", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SpacesPageNoDeps, { switchFailed: false });

    yield* play.expect(Locator.text("No workspaces yet")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(
        WorkspacesQuery.toLayer(() =>
          Effect.succeed({ currentTenantId: null, workspaces: [] })
        )
      )
    )
  )
);

it.effect("clicking another workspace requests a switch", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(SpacesPageNoDeps, { switchFailed: false });

    yield* play.click(byId("space-tenant-2"));
    assert.deepStrictEqual(play.root.emitted, [
      SpacesPageEventsSchema.RequestedWorkspaceSwitch({
        tenantId: "tenant-2",
      }),
    ]);
  }).pipe(
    Effect.provide(
      makeLayer(WorkspacesQuery.toLayer(() => Effect.succeed(workspacesView)))
    )
  )
);
