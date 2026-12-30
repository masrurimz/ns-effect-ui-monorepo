import type { HapticStyle } from "@effect/ui-nativescript/Platform";
import { TestPlatform } from "@effect/ui-nativescript/testing";
import { assert, layer } from "@effect/vitest";
import { Forbidden, initialTasks } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import type * as Redacted from "effect/Redacted";
import * as Ref from "effect/Ref";
import { TestClock } from "effect/testing";
import { Router, RouterStack } from "effect/ui";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { ResendVerification } from "../features/resend-verification/index.ts";
import { RequestPasswordReset } from "../pages/forgot-password/index.ts";
import { AcceptInvite, InvitePreviewQuery } from "../pages/invite/index.ts";
import { InviteMember, RevokeInvite } from "../pages/members/index.ts";
import { ResetPassword } from "../pages/reset-password/index.ts";
import {
  CreateTaskCommand,
  DeleteTaskCommand,
  RefreshTasksCommand,
  ToggleTaskCommand,
} from "../pages/tasks/index.ts";
import { VerifyEmailQuery } from "../pages/verify-email/index.ts";
import {
  AccessApiFailure,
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
  Authenticate,
  CurrentUserQuery,
  NetworkReasonSchema,
  RefreshCurrentUser,
  RequestCode,
  SessionQuery,
  SetName,
  SignInWithCode,
  SignOut,
  TokenStore,
  UnauthorizedReasonSchema,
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

const dialogTitle = "Present <dialog> natively via showModal";

const dialogTask = Locator.text(dialogTitle);

const deleteDialogTask = Locator.attr("aria-label", `Delete ${dialogTitle}`);

const serverHas = (title: string) =>
  Effect.gen(function* listServerTasks() {
    const client = yield* ApiClient;
    const tasks = yield* client["tasks.list"]();

    return Arr.some(tasks, (task) => task.title === title);
  });

const fireInput = (
  play: Play.Play<AppModel, AppMessage, never>,
  id: string,
  value: string
) =>
  play.fire(byId(id), "input", {
    checked: false,
    composing: false,
    files: [],
    inputType: "insertText",
    value,
  });

const signIn = (play: Play.Play<AppModel, AppMessage, never>) =>
  Effect.gen(function* runSignIn() {
    yield* play.fire(byId("email-input"), "input", {
      checked: false,
      composing: false,
      files: [],
      inputType: "insertText",
      value: "user@example.com",
    });
    yield* play.click(Locator.text("Use a password"));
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
    yield* play.expect(byId("task-summary")).toHaveText(/3 open$/u);
  });

const authenticateLayer = (options?: {
  readonly failAuthentication?: boolean;
  readonly signUpNames?: string[];
}) => {
  if (options?.failAuthentication === true) {
    return Authenticate.toLayer(() =>
      Effect.fail(
        new AuthFailure({
          cause: "unauthorized",
          reason: UnauthorizedReasonSchema.make({
            message:
              "That email and password don't match. Try again or reset your password.",
          }),
        })
      )
    );
  }

  if (options?.signUpNames !== undefined) {
    const names = options.signUpNames;

    return Authenticate.toLayer(
      Effect.gen(function* build() {
        const authClient = yield* AuthClient;

        return (args: {
          readonly email: string;
          readonly mode: "sign-in" | "sign-up";
          readonly name: string;
          readonly password: Redacted.Redacted;
        }) =>
          Effect.sync(() => {
            names.push(args.name);
          }).pipe(
            Effect.andThen(
              args.mode === "sign-in"
                ? authClient.signIn({
                    email: args.email,
                    password: args.password,
                  })
                : authClient.signUp({
                    email: args.email,
                    name: args.name,
                    password: args.password,
                  })
            )
          );
      })
    );
  }

  return Authenticate.layer;
};

const confirmedByLinkLayer = Layer.effect(
  AuthClient,
  Effect.gen(function* buildConfirmedByLink() {
    const client = yield* AuthClient;

    const confirmed = yield* Ref.make(false);

    return AuthClient.of({
      ...client,
      getSessionUser: Effect.gen(function* getSessionUser() {
        const user = yield* client.getSessionUser;

        const emailVerified = yield* Ref.get(confirmed);

        return Option.map(user, (current) => ({ ...current, emailVerified }));
      }),
      verifyEmail: () =>
        Effect.gen(function* confirmLate() {
          yield* Effect.sleep("400 millis");
          yield* Ref.set(confirmed, true);
        }),
    });
  })
).pipe(Layer.provide(AuthClient.layerTest()));

const authClientLayer = (options?: {
  readonly confirmsByLink?: boolean;
  readonly testUserEmail?: string;
  readonly unverifiedUser?: boolean;
}) =>
  options?.confirmsByLink === true
    ? confirmedByLinkLayer
    : AuthClient.layerTest(
        options?.testUserEmail,
        options?.unverifiedUser !== true
      );

const tokenStoreLayer = (options?: {
  readonly confirmsByLink?: boolean;
  readonly staleTenantId?: string;
}) =>
  TokenStore.layerTest(
    options?.staleTenantId,
    options?.confirmsByLink === true ? "test-token" : undefined
  );

const membersQueryLayer = (options?: {
  readonly delayMembersMs?: number;
  readonly members?: {
    readonly assignableRoles: readonly string[];
    readonly canInvite: boolean;
    readonly members: readonly {
      readonly email: string;
      readonly name: string;
      readonly roleKey: string;
      readonly userId: string;
    }[];
    readonly myRoleKey: string;
  };
}) => {
  if (options?.delayMembersMs === undefined) {
    return MembersQuery.layer;
  }

  const delayMs = options.delayMembersMs;

  const view = options.members ?? {
    assignableRoles: ["member"],
    canInvite: true,
    members: [],
    myRoleKey: "chair",
  };

  return MembersQuery.toLayer(
    Effect.succeed(() =>
      Effect.gen(function* loadDelayedMembers() {
        yield* Effect.sleep(`${delayMs} millis`);

        return view;
      })
    )
  );
};

const makeAppTestLayer = (options?: {
  readonly confirmsByLink?: boolean;
  readonly delayMembersMs?: number;
  readonly failAuthentication?: boolean;
  readonly failFirstInvite?: boolean;
  readonly failFirstRevoke?: boolean;
  readonly failFirstTasksFetch?: boolean;
  readonly failPasswordReset?: boolean;
  readonly initialUrl?: string;
  readonly members?: {
    readonly assignableRoles: readonly string[];
    readonly canInvite: boolean;
    readonly members: readonly {
      readonly email: string;
      readonly name: string;
      readonly roleKey: string;
      readonly userId: string;
    }[];
    readonly myRoleKey: string;
  };
  readonly membersError?: AccessApiFailure;
  readonly pendingError?: AccessApiFailure;
  readonly pendingInvites?: readonly {
    readonly email: string;
    readonly expiresAt: DateTime.Utc;
    readonly id: string;
    readonly roleKey: string;
  }[];
  readonly staleTenantId?: string;
  readonly signUpNames?: string[];
  readonly testUserEmail?: string;
  readonly unverifiedUser?: boolean;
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
                  Num.increment
                );

                if (attempt === 1) {
                  return yield* new Forbidden({
                    decisionId: "refresh-test",
                    message: "Tasks unavailable.",
                    rules: [],
                  });
                }

                return Arr.map(initialTasks, (task) => ({ ...task }));
              });
          })
        )
      : TasksQuery.layer,
    authenticateLayer(options),
    RequestCode.layer,
    SignInWithCode.layer,
    SetName.layer,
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
    membersQueryLayer(options),
    PendingInvitesQuery.layer,
    SwitchWorkspace.layer,
    options?.failFirstInvite === true
      ? InviteMember.toLayer(
          Effect.gen(function* buildFailingInvite() {
            const attempts = yield* Ref.make(0);

            return (input: {
              readonly email: string;
              readonly roleKey: string;
            }) =>
              Effect.gen(function* runInvite() {
                const attempt = yield* Ref.updateAndGet(
                  attempts,
                  Num.increment
                );

                if (attempt === 1) {
                  return yield* new AccessApiFailure({
                    code: "forbidden",
                    message: "You are not allowed to do that.",
                  });
                }

                return {
                  email: input.email,
                  expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
                  id: "test-invite",
                  roleKey: input.roleKey,
                };
              });
          })
        )
      : InviteMember.layer,
    options?.failFirstRevoke === true
      ? RevokeInvite.toLayer(
          Effect.gen(function* buildFailingRevoke() {
            const attempts = yield* Ref.make(0);

            return () =>
              Effect.gen(function* runRevoke() {
                const attempt = yield* Ref.updateAndGet(
                  attempts,
                  Num.increment
                );

                if (attempt === 1) {
                  return yield* new AccessApiFailure({
                    code: "forbidden",
                    message: "You are not allowed to do that.",
                  });
                }

                return true;
              });
          })
        )
      : RevokeInvite.layer,
    AcceptInvite.layer,
    CurrentUserQuery.layer,
    RefreshCurrentUser.layer,
    CreateTaskCommand.layer,
    ToggleTaskCommand.layer,
    DeleteTaskCommand.layer,
    RefreshTasksCommand.layer
  ).pipe(
    Layer.provide(
      AccessClient.layerTest({
        members: options?.members,
        membersError: options?.membersError,
        pendingError: options?.pendingError,
        pendingInvites: options?.pendingInvites,
        workspaces: options?.workspaces ?? [],
      })
    ),
    Layer.provideMerge(
      ApiClient.layerTest(initialTasks, options?.workspaces ?? [])
    ),
    Layer.provide(authClientLayer(options)),
    Layer.provide(tokenStoreLayer(options)),
    Layer.provide(platform)
  );

  return Layer.mergeAll(
    TestHost.layer(),
    platform,
    domain,
    RouterStack.layer({ routes: AppRoute, url: options?.initialUrl })
  );
};

layer(
  Layer.merge(
    makeAppTestLayer(),
    SessionQuery.toLayer(() => Effect.never)
  ),
  { buildPerTest: true }
)("Shared sample app checking the session", (it) => {
  it.effect("does not show sign-in before it knows who is signed in", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.expect(byId("submit-auth-btn")).toBeAbsent();
      yield* play.expect(byId("new-task-btn")).toBeAbsent();
    })
  );
});

layer(makeAppTestLayer(), { buildPerTest: true })(
  "Shared sample app (portable across BrowserHost & MasonHost)",
  (it) => {
    it.effect("shows sign-in when signed out", () =>
      Effect.gen(function* test() {
        hapticsLog.length = 0;
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.expect(byId("email-input")).toExist();
        yield* play.click(Locator.text("Use a password"));
        yield* play.expect(byId("password-input")).toExist();
        yield* play.expect(byId("submit-auth-btn")).toHaveText("Sign in");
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
          .expect(Locator.text("Present <dialog> natively via showModal"))
          .toExist();
        yield* play.expect(byId("task-summary")).toHaveText("3 open");

        yield* play
          .expect(Locator.text("Wire Effect UI Renderer.Host to MasonKit"))
          .toBeAbsent();
        yield* play.click(byId("toggle-done-btn"));
        yield* play
          .expect(Locator.text("Wire Effect UI Renderer.Host to MasonKit"))
          .toExist();

        yield* play.click(byId("new-task-btn"));
        yield* play.fire(byId("draft-title-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "Verify on iPhone Simulator",
        });
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [["title", "Verify on iPhone Simulator"]],
          fields: { title: "Verify on iPhone Simulator" },
        });

        yield* play
          .expect(Locator.text("Verify on iPhone Simulator"))
          .toExist();
        yield* play.expect(byId("task-summary")).toHaveText("4 open");
        assert.deepStrictEqual(hapticsLog, ["success", "tap", "success"]);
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
          yield* play.expect(byId("submit-task-btn")).toHaveText("Create task");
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

    it.effect("settings on the account page apply to the task list", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(byId("open-account-btn"));
        yield* play.click(byId("switch-compact"));
        yield* play
          .expect(byId("switch-compact"))
          .toHaveAttribute("aria-checked", "true");

        hapticsLog.length = 0;
        yield* play.click(byId("switch-haptics"));
        yield* play
          .expect(byId("switch-haptics"))
          .toHaveAttribute("aria-checked", "false");

        yield* play.click(byId("back-to-tasks-btn"));
        yield* play.expect(Locator.className("py-1")).toHaveCount(3);
        yield* play.click(byId("new-task-btn"));
        yield* play.expect(byId("draft-title-input")).toExist();
        assert.deepStrictEqual(hapticsLog, []);
      })
    );

    it.effect("a finished task moves to the folded Done list", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(
          Locator.text("Trigger native Haptics through Effect Layers")
        );
        yield* play.expect(byId("task-summary")).toHaveText("2 open");
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toBeAbsent();
        yield* play.click(byId("toggle-done-btn"));
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toExist();
      })
    );

    it.effect("undo within six seconds keeps a deleted task", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.expect(dialogTask).toBeAbsent();
        yield* play.expect(byId("task-summary")).toHaveText("2 open");

        yield* TestClock.adjust("5 seconds");
        yield* play.click(byId("undo-delete-btn"));
        yield* play.expect(dialogTask).toExist();

        yield* TestClock.adjust("10 seconds");
        yield* play.expect(dialogTask).toExist();
        assert.isTrue(yield* serverHas(dialogTitle));
      })
    );

    it.effect("a delete is final once the undo window ends", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* TestClock.adjust("5 seconds");
        assert.isTrue(yield* serverHas(dialogTitle));

        yield* TestClock.adjust("2 seconds");
        yield* play.expect(byId("undo-delete-btn")).toBeAbsent();
        yield* play.expect(dialogTask).toBeAbsent();
        assert.isFalse(yield* serverHas(dialogTitle));
      })
    );

    it.effect(
      "a second delete finishes the first and can still be undone",
      () =>
        Effect.gen(function* test() {
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(deleteDialogTask);
          yield* play.click(
            Locator.attr(
              "aria-label",
              "Delete Trigger native Haptics through Effect Layers"
            )
          );
          yield* play.click(byId("undo-delete-btn"));
          yield* play
            .expect(
              Locator.text("Trigger native Haptics through Effect Layers")
            )
            .toExist();
          yield* play.expect(dialogTask).toBeAbsent();
          assert.isFalse(yield* serverHas(dialogTitle));
        })
    );

    it.effect("leaving the task list finishes a pending delete", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.click(byId("open-account-btn"));
        yield* play.expect(byId("sign-out-btn")).toExist();
        assert.isFalse(yield* serverHas(dialogTitle));
      })
    );
  }
);

layer(makeAppTestLayer({ failFirstTasksFetch: true }), { buildPerTest: true })(
  "Shared sample app task refresh",
  (it) => {
    it.effect("Retry refetches tasks after a failed load", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.fire(byId("email-input"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "user@example.com",
        });
        yield* play.click(Locator.text("Use a password"));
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
        yield* play
          .expect(byId("task-error"))
          .toHaveText(/Tasks could not be loaded\./u);

        yield* play.click(byId("retry-tasks-btn"));

        yield* play.expect(dialogTask).toExist();
        yield* play.expect(byId("task-summary")).toHaveText("3 open");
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

          yield* play.click(Locator.text("Use a password"));
          yield* play.click(Locator.text("Forgot password?"));
          yield* fireInput(play, "forgot-email-input", "user@example.com");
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

const recordedSignUpNames: string[] = [];

layer(makeAppTestLayer({ signUpNames: recordedSignUpNames }), {
  buildPerTest: true,
})("Shared sample app sign-up", (it) => {
  it.effect("sends the typed trimmed name and lands on tasks", () =>
    Effect.gen(function* test() {
      recordedSignUpNames.length = 0;
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(Locator.text("Use a password"));
      yield* play.click(Locator.text("Create an account"));
      yield* play.expect(byId("name-input")).toExist();
      yield* fireInput(play, "name-input", "  Dewi Lestari  ");
      yield* fireInput(play, "email-input", "dewi@example.com");
      yield* fireInput(play, "password-input", "password-123");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [
          ["name", "Dewi Lestari"],
          ["email", "dewi@example.com"],
          ["password", "password-123"],
        ],
        fields: {
          email: "dewi@example.com",
          name: "Dewi Lestari",
          password: "password-123",
        },
      });
      yield* play.expect(byId("new-task-btn")).toExist();
      yield* play.expect(byId("name-input")).toBeAbsent();
      assert.deepStrictEqual(recordedSignUpNames, ["Dewi Lestari"]);
    })
  );

  it.effect("refuses an empty name under the name field", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(Locator.text("Use a password"));
      yield* play.click(Locator.text("Create an account"));
      yield* fireInput(play, "email-input", "dewi@example.com");
      yield* fireInput(play, "password-input", "password-123");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [
          ["email", "dewi@example.com"],
          ["password", "password-123"],
        ],
        fields: { email: "dewi@example.com", password: "password-123" },
      });
      yield* play.expect(Locator.text("Enter your name.")).toExist();
      yield* play
        .expect(byId("name-input"))
        .toHaveAttribute("aria-invalid", "true");
      yield* play
        .expect(byId("name-input"))
        .toHaveAttribute("aria-describedby");
      yield* play
        .expect(
          byId(
            play.root.get(byId("name-input")).attrs?.["aria-describedby"] ?? ""
          )
        )
        .toExist();
      yield* play.expect(byId("submit-auth-btn")).toExist();
    })
  );

  it.effect("switches between sign-in and sign-up routes", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(Locator.text("Use a password"));
      yield* play.click(Locator.text("Create an account"));
      yield* play.expect(byId("name-input")).toExist();
      yield* play.click(Locator.text("Sign in"));
      yield* play.expect(byId("email-input")).toExist();
      yield* play.expect(byId("name-input")).toBeAbsent();
    })
  );

  it.effect("shows and hides the password", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(Locator.text("Use a password"));
      yield* fireInput(play, "password-input", "password-123");
      yield* play
        .expect(byId("password-input"))
        .toHaveAttribute("type", "password");
      yield* play.click(Locator.attr("aria-label", "Show password"));
      yield* play
        .expect(byId("password-input"))
        .toHaveAttribute("type", "text");
      yield* play
        .expect(byId("password-input-toggle"))
        .toHaveAttribute("aria-pressed", "true");
      yield* play.click(Locator.attr("aria-label", "Hide password"));
      yield* play
        .expect(byId("password-input"))
        .toHaveAttribute("type", "password");
    })
  );
});

layer(makeAppTestLayer({ failAuthentication: true }))(
  "Shared sample app authentication failure",
  (it) => {
    it.effect("puts a wrong-password error under the password field only", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* fireInput(play, "email-input", "user@example.com");
        yield* play.click(Locator.text("Use a password"));
        yield* fireInput(play, "password-input", "wrong-password-123");
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [
            ["email", "user@example.com"],
            ["password", "wrong-password-123"],
          ],
          fields: {
            email: "user@example.com",
            password: "wrong-password-123",
          },
        });
        yield* play
          .expect(
            Locator.text(
              "That email and password don't match. Try again or reset your password."
            )
          )
          .toExist();
        yield* play
          .expect(byId("password-input"))
          .toHaveAttribute("aria-invalid", "true");
        yield* play
          .expect(byId("password-input"))
          .toHaveAttribute("aria-describedby");
        yield* play
          .expect(
            byId(
              play.root.get(byId("password-input")).attrs?.[
                "aria-describedby"
              ] ?? ""
            )
          )
          .toExist();
        yield* play
          .expect(byId("email-input"))
          .toHaveAttribute("aria-invalid", false);
      })
    );

    it.effect("puts empty-field errors under their fields", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.click(Locator.text("Use a password"));
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [
            ["email", ""],
            ["password", ""],
          ],
          fields: { email: "", password: "" },
        });
        yield* play
          .expect(byId("email-input"))
          .toHaveAttribute("aria-describedby");
        yield* play
          .expect(
            byId(
              play.root.get(byId("email-input")).attrs?.["aria-describedby"] ??
                ""
            )
          )
          .toExist();
        yield* play
          .expect(
            byId(
              play.root.get(byId("password-input")).attrs?.[
                "aria-describedby"
              ] ?? ""
            )
          )
          .toExist();
      })
    );
  }
);

layer(
  makeAppTestLayer({
    initialUrl: "/invite?token=test-token",
    testUserEmail: "invitee@example.com",
  }),
  { buildPerTest: true }
)("Shared sample app invite token", (it) => {
  it.effect("keeps the invite token across sign-in and sign-up switches", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* play.click(byId("invite-use-password-btn"));
      yield* play.expect(byId("invite-auth-btn")).toExist();
      yield* play.click(byId("invite-mode-btn"));
      yield* play.expect(byId("invite-email-input")).toExist();
      yield* play.click(byId("invite-mode-btn"));
      yield* play.expect(byId("invite-name-input")).toExist();
      yield* fireInput(play, "invite-name-input", "Invitee");
      yield* fireInput(play, "invite-password-input", "invitee-password-123");
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [
          ["name", "Invitee"],
          ["password", "invitee-password-123"],
        ],
        fields: { name: "Invitee", password: "invitee-password-123" },
      });
      yield* play.expect(byId("accept-invite-btn")).toExist();
      yield* play.click(byId("accept-invite-btn"));
      yield* play.expect(byId("new-task-btn")).toExist();
    })
  );
});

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
  it.effect("switches workspace and signs out", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(byId("open-account-btn"));
      yield* play.click(byId("workspace-tenant-member"));
      yield* play.expect(Locator.text("Workspace switched.")).toExist();
      yield* play
        .expect(byId("workspace-tenant-member"))
        .toHaveAttribute("aria-current", "true");

      yield* play.click(byId("sign-out-btn"));
      yield* play.expect(byId("email-input")).toExist();
    })
  );
});

layer(
  makeAppTestLayer({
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
)("Shared sample app missing tenant", (it) => {
  it.effect("loads tasks on first load without a stored tenant", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(byId("task-error")).toBeAbsent();
    })
  );
});

const ownerView = {
  assignableRoles: ["chair", "member"],
  canInvite: true,
  members: [
    {
      email: "owner@example.com",
      name: "Owner",
      roleKey: "chair",
      userId: "owner-1",
    },
  ],
  myRoleKey: "chair",
} as const;

layer(
  makeAppTestLayer({
    members: { ...ownerView, canInvite: false },
    pendingError: new AccessApiFailure({
      code: "forbidden",
      message: "You are not allowed to do that.",
    }),
  }),
  { buildPerTest: true }
)("Shared sample app member invites", (it) => {
  it.effect(
    "shows members without an error when invites cannot be listed",
    () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(byId("open-account-btn"));
        yield* play.click(byId("members-btn"));
        yield* play.expect(Locator.text("owner@example.com")).toExist();
        yield* play
          .expect(Locator.text("Could not load members. Reload the page."))
          .toBeAbsent();
        yield* play.expect(byId("send-invite-btn")).toBeAbsent();
      })
  );
});

layer(
  makeAppTestLayer({
    membersError: new AccessApiFailure({
      code: "unknown",
      message: "Something went wrong. Try again.",
    }),
  }),
  { buildPerTest: true }
)("Shared sample app members failure", (it) => {
  it.effect("shows the load error and no invite form on failure", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(byId("open-account-btn"));
      yield* play.click(byId("members-btn"));
      yield* play
        .expect(Locator.text("Could not load members. Reload the page."))
        .toExist();
      yield* play.expect(byId("send-invite-btn")).toBeAbsent();
    })
  );
});

layer(
  makeAppTestLayer({
    confirmsByLink: true,
    initialUrl: "/verify-email?token=test-token",
  }),
  { buildPerTest: true }
)("Shared sample app confirming an email while signed in", (it) => {
  it.effect("drops the not verified notice after the link confirms it", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* TestClock.adjust("400 millis");
      yield* play.expect(Locator.text("Your email is verified.")).toExist();
      yield* play.click(Locator.text("Continue to sign in"));
      yield* play.click(byId("open-account-btn"));
      yield* play.expect(Locator.text("Test User")).toExist();
      yield* play.expect(Locator.text("Email not verified")).toBeAbsent();
    })
  );
});

layer(makeAppTestLayer({ members: ownerView, unverifiedUser: true }), {
  buildPerTest: true,
})("Shared sample app members unconfirmed email", (it) => {
  it.effect("asks for a confirmed email instead of the invite form", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(byId("open-account-btn"));
      yield* play.click(byId("members-btn"));
      yield* play
        .expect(Locator.text("Confirm your email to invite people."))
        .toExist();
      yield* play.expect(byId("send-invite-btn")).toBeAbsent();
      yield* play.click(byId("resend-confirmation-btn"));
      yield* play.expect(Locator.text("Verification email sent.")).toExist();
    })
  );
});

layer(makeAppTestLayer({ delayMembersMs: 400, members: ownerView }), {
  buildPerTest: true,
})("Shared sample app members loading", (it) => {
  it.effect("shows a loading line while members load", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(byId("open-account-btn"));
      yield* play.click(byId("members-btn"));
      yield* play.expect(Locator.text("Loading members…")).toExist();
      yield* play.expect(byId("send-invite-btn")).toBeAbsent();
    })
  );
});

layer(
  makeAppTestLayer({
    failFirstInvite: true,
    failFirstRevoke: true,
    members: ownerView,
    pendingInvites: [
      {
        email: "pending@example.com",
        expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
        id: "test-invite-1",
        roleKey: "member",
      },
    ],
  }),
  { buildPerTest: true }
)("Shared sample app invite notices", (it) => {
  it.effect("never shows an invite notice and error together", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(byId("open-account-btn"));
      yield* play.click(byId("members-btn"));
      yield* play.expect(byId("send-invite-btn")).toExist();
      yield* play.fire(byId("invite-email-input"), "input", {
        checked: false,
        composing: false,
        files: [],
        inputType: "insertText",
        value: "new@example.com",
      });
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [["email", "new@example.com"]],
        fields: { email: "new@example.com" },
      });
      yield* play.expect(byId("invite-error")).toExist();
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [["email", "new@example.com"]],
        fields: { email: "new@example.com" },
      });
      yield* play.expect(Locator.text("Invite sent.")).toExist();
      yield* play.expect(byId("invite-error")).toHaveText(/^$/u);
      yield* play.click(byId("revoke-invite-test-invite-1"));
      yield* play.expect(byId("invite-error")).toExist();
      yield* play.expect(Locator.text("Invite sent.")).toBeAbsent();
      yield* play.click(byId("revoke-invite-test-invite-1"));
      yield* play.expect(Locator.text("Invite revoked.")).toExist();
      yield* play.expect(byId("invite-error")).toHaveText(/^$/u);
    })
  );
});
