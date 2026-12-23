import type { HapticStyle } from "@effect/ui-nativescript/Platform";
import { TestPlatform } from "@effect/ui-nativescript/testing";
import { assert, layer } from "@effect/vitest";
import { Forbidden, initialTasks } from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { Router, RouterStack } from "effect/ui";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { ResendVerification, SignOut } from "../pages/account/index.ts";
import { RequestPasswordReset } from "../pages/forgot-password/index.ts";
import { AcceptInvite, InvitePreviewQuery } from "../pages/invite/index.ts";
import { InviteMember, RevokeInvite } from "../pages/members/index.ts";
import { ResetPassword } from "../pages/reset-password/index.ts";
import { Authenticate } from "../pages/sign-in/index.ts";
import {
  CreateTaskCommand,
  DeleteTaskCommand,
  RefreshTasksCommand,
  ToggleTaskCommand,
} from "../pages/tasks/index.ts";
import { VerifyEmailQuery } from "../pages/verify-email/index.ts";
import {
  AccessClient,
  ApiClient,
  MembersQuery,
  PendingInvitesQuery,
  SwitchWorkspace,
  TasksQuery,
  WorkspacesQuery,
} from "../shared/api/index.ts";
import {
  AuthClient,
  AuthFailure,
  CurrentUserQuery,
  NetworkReasonSchema,
  SessionQuery,
  TokenStore,
} from "../shared/auth/index.ts";
import {
  FetchSnapshot,
  Insets,
  makeTestKeyboard,
  TriggerHaptic,
} from "../shared/device/index.ts";
import { App } from "./app.ts";
import type { AppMessage, AppModel } from "./app.ts";
import { AppRoute } from "./routes.ts";

const hapticsLog: HapticStyle[] = [];

const keyboard = makeTestKeyboard();

const byId = (id: string) => Locator.attr("id", id);

const signIn = (play: Play.Play<AppModel, AppMessage, never>) =>
  Effect.gen(function* runSignIn() {
    yield* play.fire(byId("email-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "user@example.com",
    });
    yield* play.fire(byId("password-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "password",
    });
    yield* play.fire(Locator.tag("form"), "submit", {
      entries: [
        ["email", "user@example.com"],
        ["password", "password"],
      ],
      fields: { email: "user@example.com", password: "password" },
    });
    yield* play.expect(byId("new-task-btn")).toExist();
    yield* play.expect(Locator.text("5 shown")).toExist();
  });

const makeAppTestLayer = (options?: {
  readonly failFirstTasksFetch?: boolean;
  readonly failPasswordReset?: boolean;
  readonly staleTenantId?: string;
  readonly workspaces?: readonly {
    readonly tenantId: string;
    readonly name: string;
    readonly roleKey: string;
  }[];
}) => {
  const platform = TestPlatform.layer({
    device: {
      isNative: true,
      model: "iPhone Duo",
      osVersion: "iOS 27",
      platform: "ios",
    },
    haptics: hapticsLog,
  });

  const domain = Layer.mergeAll(
    FetchSnapshot.toLayer(() =>
      Effect.succeed({
        hostLabel: "iPhone Duo",
        isNative: true,
        latencyMs: 12,
        locale: "en-US",
        pointerCoarse: false,
        status: "Native UI Thread Healthy",
        timeZone: "Asia/Jakarta",
        tracksScroll: true,
        width: 0,
      })
    ),
    TriggerHaptic.layer,
    keyboard.layer,
    Insets.layerTest,
    SessionQuery.layer,
    options?.failFirstTasksFetch === true
      ? TasksQuery.toLayer(
          Effect.gen(function* build() {
            const attempts = yield* Ref.make(0);

            return () =>
              Effect.gen(function* fetchTasks() {
                const attempt = yield* Ref.updateAndGet(
                  attempts,
                  (count) => count + 1
                );

                if (attempt === 1) {
                  return yield* new Forbidden({
                    decisionId: "refresh-test",
                    message: "Tasks unavailable.",
                    rules: [],
                  });
                }

                return initialTasks.map((task) => ({ ...task }));
              });
          })
        )
      : TasksQuery.layer,
    Authenticate.layer,
    options?.failPasswordReset === true
      ? RequestPasswordReset.toLayer(() =>
          Effect.fail(
            new AuthFailure({
              cause: "offline",
              reason: NetworkReasonSchema.make({ cause: "offline" }),
            })
          )
        )
      : RequestPasswordReset.layer,
    ResetPassword.layer,
    ResendVerification.layer,
    SignOut.layer,
    VerifyEmailQuery.layer,
    InvitePreviewQuery.layer,
    WorkspacesQuery.layer,
    MembersQuery.layer,
    PendingInvitesQuery.layer,
    SwitchWorkspace.layer,
    InviteMember.layer,
    RevokeInvite.layer,
    AcceptInvite.layer,
    CurrentUserQuery.layer,
    CreateTaskCommand.layer,
    ToggleTaskCommand.layer,
    DeleteTaskCommand.layer,
    RefreshTasksCommand.layer
  ).pipe(
    Layer.provide(
      AccessClient.layerTest({ workspaces: options?.workspaces ?? [] })
    ),
    Layer.provide(ApiClient.layerTest(initialTasks, options?.workspaces ?? [])),
    Layer.provide(AuthClient.layerTest()),
    Layer.provide(TokenStore.layerTest(options?.staleTenantId)),
    Layer.provide(platform)
  );

  return Layer.mergeAll(
    TestHost.layer(),
    platform,
    domain,
    RouterStack.layer({ routes: AppRoute })
  );
};

layer(makeAppTestLayer(), { buildPerTest: true })(
  "Shared sample app (portable across BrowserHost & MasonHost)",
  (it) => {
    it.effect("shows sign-in when signed out", () =>
      Effect.gen(function* test() {
        hapticsLog.length = 0;
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.expect(byId("email-input")).toExist();
        yield* play.expect(byId("password-input")).toExist();
        yield* play.expect(byId("submit-auth-btn")).toHaveText("Continue");
      })
    );
    it.effect("opens the charts gallery and returns to tasks", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(byId("open-charts-btn"));

        for (const title of [
          "Stacked Bar",
          "Grouped Bar",
          "Horizontal Bar",
          "Line with Dots",
          "Stacked Area",
          "Pie",
          "Donut",
          "Radial",
          "Radar",
        ]) {
          yield* play.expect(Locator.text(title)).toExist();
        }

        yield* play.click(byId("back-to-tasks-btn"));
        yield* play.expect(byId("new-task-btn")).toExist();
      })
    );

    it.effect("signs in, lists server tasks, and creates a task", () =>
      Effect.gen(function* test() {
        hapticsLog.length = 0;
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.text("Wire Effect UI Renderer.Host to MasonKit"))
          .toExist();
        yield* play
          .expect(byId("telemetry-status"))
          .toHaveText("Native UI Thread Healthy");

        yield* play.click(byId("filter-active"));
        yield* play.expect(Locator.text("3 shown")).toExist();

        yield* play.click(byId("switch-compact"));
        yield* play
          .expect(byId("switch-compact"))
          .toHaveAttribute("aria-checked", "true");

        yield* play.click(byId("new-task-btn"));
        yield* play.fire(byId("draft-title-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "Verify on iPhone Simulator",
        });
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [
            ["title", "Verify on iPhone Simulator"],
            ["tag", "Feature"],
          ],
          fields: { tag: "Feature", title: "Verify on iPhone Simulator" },
        });

        yield* play
          .expect(Locator.text("Verify on iPhone Simulator"))
          .toExist();
        yield* play.expect(Locator.text("4 shown")).toExist();
        assert.deepStrictEqual(hapticsLog, [
          "success",
          "tick",
          "tick",
          "tap",
          "success",
        ]);
      })
    );

    it.effect("shows priority select and tag combobox in the composer", () =>
      Effect.gen(function* test() {
        hapticsLog.length = 0;
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(byId("new-task-btn"));

        yield* play.expect(byId("draft-priority-select")).toHaveText(/Normal/u);
        yield* play.expect(byId("draft-tag-combobox")).toExist();
      })
    );

    it.effect(
      "keeps Create in the header and pads sheets by the keyboard height",
      () =>
        Effect.gen(function* test() {
          hapticsLog.length = 0;
          keyboard.emit({ height: 0, visible: false });
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* play.expect(byId("submit-task-btn")).toHaveText("Create Task");
          yield* play.expect(byId("composer-footer")).toBeAbsent();
          yield* play.click(byId("draft-tag-combobox"));
          yield* play
            .expect(Locator.attr("data-detents", "large"))
            .toHaveAttribute("style", /padding-bottom:32px/u);

          keyboard.emit({ height: 300, visible: true });
          yield* play
            .expect(Locator.attr("data-detents", "large"))
            .toHaveAttribute("style", /padding-bottom:332px/u);

          keyboard.emit({ height: 0, visible: false });
          yield* play
            .expect(Locator.attr("data-detents", "large"))
            .toHaveAttribute("style", /padding-bottom:32px/u);
        })
    );

    it.effect(
      "silences Haptics when the effect/ui/kit Haptics Switch is turned off",
      () =>
        Effect.gen(function* test() {
          hapticsLog.length = 0;
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          hapticsLog.length = 0;
          yield* play.click(byId("switch-haptics"));
          yield* play
            .expect(byId("switch-haptics"))
            .toHaveAttribute("aria-checked", "false");

          yield* play.click(byId("filter-done"));
          yield* play.expect(Locator.text("2 shown")).toExist();

          assert.deepStrictEqual(hapticsLog, []);
        })
    );

    it.effect("toggles and deletes tasks from the list", () =>
      Effect.gen(function* test() {
        hapticsLog.length = 0;
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(
          Locator.text("Trigger native Haptics through Effect Layers")
        );
        yield* play.click(byId("filter-active"));
        yield* play.expect(Locator.text("2 shown")).toExist();
        yield* play.expect(byId("stat-done")).toHaveText("3");
        yield* play.click(
          Locator.attr(
            "aria-label",
            "Delete Present <dialog> natively via showModal"
          )
        );
        yield* play.expect(Locator.text("1 shown")).toExist();
      })
    );
  }
);

layer(makeAppTestLayer({ failFirstTasksFetch: true }), { buildPerTest: true })(
  "Shared sample app task refresh",
  (it) => {
    it.effect("Refresh refetches tasks after a failed load", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.fire(byId("email-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "user@example.com",
        });
        yield* play.fire(byId("password-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "password",
        });
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [
            ["email", "user@example.com"],
            ["password", "password"],
          ],
          fields: { email: "user@example.com", password: "password" },
        });
        yield* play.expect(byId("new-task-btn")).toExist();
        yield* play
          .expect(byId("task-error"))
          .toHaveText(/Tasks could not be loaded\./u);

        yield* play.click(byId("sync-feed-btn"));

        yield* play
          .expect(Locator.text("Wire Effect UI Renderer.Host to MasonKit"))
          .toExist();
        yield* play.expect(Locator.text("5 shown")).toExist();
        yield* play.expect(byId("task-error")).toBeAbsent();
      })
    );
  }
);

layer(makeAppTestLayer({ failPasswordReset: true }))(
  "Shared sample app password reset failure",
  (it) => {
    it.effect(
      "never claims a reset link was sent when the request failed",
      () =>
        Effect.gen(function* test() {
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* play.click(Locator.text("Forgot password?"));
          yield* play.fire(Locator.tag("form"), "submit", {
            entries: [["email", "user@example.com"]],
            fields: { email: "user@example.com" },
          });

          yield* play
            .expect(Locator.text("Could not send the link. Try again."))
            .toExist();
          yield* play.expect(byId("submit-forgot-btn")).toExist();
        })
    );
  }
);

layer(
  makeAppTestLayer({
    staleTenantId: "stale-tenant",
    workspaces: [
      {
        name: "Member workspace",
        roleKey: "member",
        tenantId: "tenant-member",
      },
      { name: "Chair workspace", roleKey: "chair", tenantId: "tenant-chair" },
    ],
  }),
  { buildPerTest: true }
)("Shared sample app stale tenant", (it) => {
  it.effect("recovers from a stale stored tenant on first load", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(byId("task-error")).toBeAbsent();
    })
  );
});
