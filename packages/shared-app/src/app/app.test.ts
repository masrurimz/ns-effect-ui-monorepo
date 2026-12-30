import type { HapticStyle } from "@effect/ui-nativescript/Platform";
import { TestPlatform } from "@effect/ui-nativescript/testing";
import { assert, layer } from "@effect/vitest";
import type { InviteRole } from "@ns-effect-ui/contracts";
import { Forbidden, TaskNotFound, initialTasks } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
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
  FlushThenSignOut,
  FlushThenSwitch,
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
  FocusById,
  Insets,
  ScrollShellTop,
  SetSidebarClosed,
  SidebarPreference,
  TriggerHaptic,
  makeTestKeyboard,
  makeTestViewport,
} from "../shared/device/index.ts";
import type { AppMessage, AppModel } from "./app-schema.ts";
import { App } from "./app.ts";
import { AppRoute } from "./routes.ts";

const hapticsLog: HapticStyle[] = [];

const focusLog: string[] = [];

const keyboard = makeTestKeyboard();

const viewport = makeTestViewport();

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
  });

const dispatchShortcut = (key: string): boolean => {
  let prevented = false;

  const event = Object.assign(new Event("keydown"), {
    ctrlKey: true,
    preventDefault: () => {
      prevented = true;
    },
  });

  Object.defineProperties(event, {
    defaultPrevented: { value: false },
    isComposing: { value: false },
    key: { value: key },
    repeat: { value: false },
  });
  globalThis.dispatchEvent(event);

  return prevented;
};

const goTo = (href: string) =>
  Effect.gen(function* navigate() {
    const router = yield* Router.Router;

    yield* router.navigate(href);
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

const workspaceSwitchLayer = (options?: {
  readonly delaySwitchMs?: number;
  readonly failWorkspaceSwitch?: boolean;
}) => {
  if (options?.failWorkspaceSwitch === true) {
    return SwitchWorkspace.toLayer(() =>
      Effect.fail(new AccessApiFailure({ code: "forbidden", message: "No." }))
    );
  }

  if (options?.delaySwitchMs !== undefined) {
    const delayMs = options.delaySwitchMs;

    return SwitchWorkspace.toLayer(
      Effect.gen(function* buildDelayedSwitch() {
        const tokenStore = yield* TokenStore;

        return ({ tenantId }: { readonly tenantId: string }) =>
          Effect.sleep(`${delayMs} millis`).pipe(
            Effect.andThen(
              tokenStore.setTenant(Option.some(Redacted.make(tenantId)))
            )
          );
      })
    );
  }

  return SwitchWorkspace.layer;
};

const tasksQueryLayerFor = (options?: {
  readonly delayTasksMs?: number;
  readonly failFirstTasksFetch?: boolean;
  readonly tasksFetchLog?: string[];
}) => {
  if (options?.tasksFetchLog !== undefined) {
    const log = options.tasksFetchLog;

    return TasksQuery.toLayer(
      Effect.gen(function* buildRecordingTasks() {
        const tokenStore = yield* TokenStore;

        return () =>
          Effect.gen(function* loadRecordingTasks() {
            const tenant = yield* tokenStore.getTenant;

            log.push(
              Option.match(tenant, {
                onNone: () => "none",
                onSome: (value) => Redacted.value(value),
              })
            );

            return Arr.map(initialTasks, (task) => ({ ...task }));
          });
      })
    );
  }

  if (options?.delayTasksMs !== undefined) {
    const delayMs = options.delayTasksMs;

    return TasksQuery.toLayer(
      Effect.succeed(() =>
        Effect.gen(function* loadDelayedTasks() {
          yield* Effect.sleep(`${delayMs} millis`);

          return Arr.map(initialTasks, (task) => ({ ...task }));
        })
      )
    );
  }

  if (options?.failFirstTasksFetch === true) {
    return TasksQuery.toLayer(
      Effect.gen(function* build() {
        const attempts = yield* Ref.make(0);

        return () =>
          Effect.gen(function* fetchTasks() {
            const attempt = yield* Ref.updateAndGet(attempts, Num.increment);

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
    );
  }

  return TasksQuery.layer;
};

const inviteMemberLayerFor = (options?: {
  readonly failFirstInvite?: boolean;
  readonly inviteEmails?: string[];
}) => {
  if (options?.inviteEmails !== undefined) {
    const emails = options.inviteEmails;

    return InviteMember.toLayer(
      Effect.gen(function* buildRecordingInvite() {
        const client = yield* AccessClient;

        return (input: {
          readonly email: string;
          readonly roleKey: InviteRole;
        }) =>
          Effect.sync(() => {
            emails.push(input.email);
          }).pipe(Effect.andThen(client.createInvite(input)));
      })
    );
  }

  if (options?.failFirstInvite === true) {
    return InviteMember.toLayer(
      Effect.gen(function* buildFailingInvite() {
        const attempts = yield* Ref.make(0);

        return (input: {
          readonly email: string;
          readonly roleKey: InviteRole;
        }) =>
          Effect.gen(function* runInvite() {
            const attempt = yield* Ref.updateAndGet(attempts, Num.increment);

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
    );
  }

  return InviteMember.layer;
};

const createTaskLayerFor = (options?: { readonly delayCreateMs?: number }) => {
  if (options?.delayCreateMs === undefined) {
    return CreateTaskCommand.layer;
  }

  const delayMs = options.delayCreateMs;

  return CreateTaskCommand.toLayer(
    Effect.gen(function* buildDelayedCreate() {
      const client = yield* ApiClient;

      return (input: {
        readonly dueAt?: DateTime.Utc | null | undefined;
        readonly priority: "high" | "low" | "normal";
        readonly tag: string;
        readonly title: string;
      }) =>
        Effect.sleep(`${delayMs} millis`).pipe(
          Effect.andThen(
            client["tasks.create"](
              input.dueAt === undefined
                ? {
                    priority: input.priority,
                    tag: input.tag,
                    title: input.title,
                  }
                : {
                    dueAt: input.dueAt,
                    priority: input.priority,
                    tag: input.tag,
                    title: input.title,
                  }
            ).pipe(
              Effect.catchCause(() =>
                Effect.fail(
                  new Forbidden({
                    decisionId: "delayed-create",
                    message: "Create unavailable.",
                    rules: [],
                  })
                )
              )
            )
          )
        );
    })
  );
};

const deleteTaskLayerFor = (options?: {
  readonly deleteLog?: string[];
  readonly delayCreateMs?: number;
  readonly delayDeleteMs?: number;
  readonly failDeletes?: boolean;
}) => {
  if (
    options?.deleteLog === undefined &&
    options?.delayDeleteMs === undefined &&
    options?.failDeletes !== true
  ) {
    return DeleteTaskCommand.layer;
  }

  const log = options.deleteLog;
  const delayMs = options.delayDeleteMs;
  const failDeletes = options.failDeletes === true;

  return DeleteTaskCommand.toLayer(
    Effect.gen(function* buildDelete() {
      const tokenStore = yield* TokenStore;
      const client = yield* ApiClient;

      return ({ id }: { readonly id: string }) =>
        Effect.gen(function* remove() {
          const tenant = yield* tokenStore.getTenant;
          const token = yield* tokenStore.get;

          log?.push(
            `${Option.match(tenant, {
              onNone: () => "none",
              onSome: (value) => Redacted.value(value),
            })}|${Option.isSome(token)}`
          );

          if (delayMs !== undefined) {
            yield* Effect.sleep(`${delayMs} millis`);
          }

          if (failDeletes) {
            return yield* new TaskNotFound({ id });
          }

          yield* client["tasks.delete"]({ id }).pipe(
            Effect.matchEffect({
              onFailure: () => Effect.fail(new TaskNotFound({ id })),
              onSuccess: () => Effect.void,
            })
          );

          return yield* Effect.void;
        });
    })
  );
};

const focusLayerFor = (options?: { readonly focusLog?: string[] }) => {
  if (options?.focusLog !== undefined) {
    const log = options.focusLog;

    return FocusById.toLayer(
      Effect.succeed(({ id }: { readonly id: string }) =>
        Effect.sync(() => {
          log.push(id);
        })
      )
    );
  }

  return FocusById.layer;
};

const makeAppTestLayer = (options?: {
  readonly confirmsByLink?: boolean;
  readonly focusLog?: string[];
  readonly deleteLog?: string[];
  readonly delayCreateMs?: number;
  readonly delayDeleteMs?: number;
  readonly delayMembersMs?: number;
  readonly delaySwitchMs?: number;
  readonly delayTasksMs?: number;
  readonly delayWorkspacesMs?: number;
  readonly failDeletes?: boolean;
  readonly failAuthentication?: boolean;
  readonly failFirstInvite?: boolean;
  readonly failFirstRevoke?: boolean;
  readonly failFirstTasksFetch?: boolean;
  readonly failPasswordReset?: boolean;
  readonly initialUrl?: string;
  readonly inviteEmails?: string[];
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
  readonly failWorkspaceSwitch?: boolean;
  readonly sidebarClosed?: boolean;
  readonly staleTenantId?: string;
  readonly signUpNames?: string[];
  readonly tasksFetchLog?: string[];
  readonly testUserEmail?: string;
  readonly unverifiedUser?: boolean;
  readonly workspaces?: readonly {
    readonly tenantId: string;
    readonly name: string;
    readonly roleKey: string;
  }[];
  readonly workspacesFailTimes?: number;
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
    focusLayerFor(options),
    ScrollShellTop.layer,
    SetSidebarClosed.layer,
    keyboard.layer,
    Insets.layerTest,
    SessionQuery.layer,
    tasksQueryLayerFor(options),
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
    RefreshCurrentUser.layer,
    VerifyEmailQuery.layer,
    InvitePreviewQuery.layer,
    WorkspacesQuery.layer,
    membersQueryLayer(options),
    PendingInvitesQuery.layer,
    workspaceSwitchLayer(options),
    inviteMemberLayerFor(options),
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
    createTaskLayerFor(options),
    ToggleTaskCommand.layer,
    deleteTaskLayerFor(options),
    RefreshTasksCommand.layer
  ).pipe(
    Layer.provide(
      AccessClient.layerTest({
        members: options?.members,
        membersError: options?.membersError,
        pendingError: options?.pendingError,
        pendingInvites: options?.pendingInvites,
        workspaces: options?.workspaces ?? [],
        workspacesDelayMs: options?.delayWorkspacesMs,
        workspacesFailTimes: options?.workspacesFailTimes,
      })
    ),
    Layer.provideMerge(
      ApiClient.layerTest(initialTasks, options?.workspaces ?? [])
    ),
    Layer.provide(authClientLayer(options)),
    Layer.provide(tokenStoreLayer(options)),
    Layer.provideMerge(
      Layer.suspend(() =>
        SidebarPreference.layerTest(options?.sidebarClosed ?? false)
      )
    ),
    Layer.provideMerge(viewport.layer),
    Layer.provide(platform)
  );

  const withFlush = Layer.mergeAll(
    domain,
    FlushThenSwitch.layer.pipe(Layer.provide(domain)),
    FlushThenSignOut.layer.pipe(Layer.provide(domain))
  );

  return Layer.mergeAll(
    TestHost.layer(),
    platform,
    withFlush,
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
        yield* goTo("/charts");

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

        yield* goTo("/");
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
        yield* play.expect(byId("task-progress")).toBeAbsent();

        yield* play
          .expect(Locator.text("Wire Effect UI Renderer.Host to MasonKit"))
          .toBeAbsent();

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
        yield* play.expect(byId("task-progress")).toBeAbsent();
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
        yield* goTo("/account/settings");
        yield* play.expect(byId("switch-compact")).toExist();
        yield* play.click(byId("switch-compact"));
        yield* play
          .expect(byId("switch-compact"))
          .toHaveAttribute("aria-checked", "true");

        hapticsLog.length = 0;
        yield* play.click(byId("switch-haptics"));
        yield* play
          .expect(byId("switch-haptics"))
          .toHaveAttribute("aria-checked", "false");

        yield* goTo("/");
        yield* play
          .expect(
            Locator.className("py-1").pipe(Locator.inside(byId("main-content")))
          )
          .toHaveCount(3);
        yield* play.click(byId("new-task-btn"));
        yield* play.expect(byId("draft-title-input")).toExist();
        assert.deepStrictEqual(hapticsLog, []);
      })
    );

    it.effect("a finished task lands on the Done page", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(
          Locator.text("Trigger native Haptics through Effect Layers")
        );
        yield* play.expect(byId("task-progress")).toBeAbsent();
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toBeAbsent();
        yield* goTo("/tasks/done");
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toExist();
        yield* play
          .expect(Locator.text("Present <dialog> natively via showModal"))
          .toBeAbsent();
      })
    );

    it.effect("shows each task view and its empty state", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.tag("h1"))
          .toHaveText(/^Good (?<part>morning|afternoon|evening), Test$/u);
        yield* play.expect(byId("home-date")).toExist();

        yield* goTo("/tasks/today");
        yield* play.expect(Locator.text("Nothing due today")).toExist();
        yield* play.expect(dialogTask).toBeAbsent();
        yield* play.expect(byId("new-task-btn")).toExist();

        yield* goTo("/tasks/upcoming");
        yield* play.expect(Locator.text("Nothing planned")).toExist();

        yield* goTo("/tasks/all");
        yield* play.expect(Locator.text("No date")).toExist();
        yield* play.expect(dialogTask).toExist();

        yield* goTo("/tasks/done");
        yield* play
          .expect(Locator.text("Wire Effect UI Renderer.Host to MasonKit"))
          .toExist();
        yield* play.expect(dialogTask).toBeAbsent();
      })
    );

    it.effect("undo within six seconds keeps a deleted task", () =>
      Effect.gen(function* test() {
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.expect(dialogTask).toBeAbsent();
        yield* play.expect(byId("task-progress")).toBeAbsent();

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
        yield* goTo("/account");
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
        yield* play.expect(byId("task-progress")).toBeAbsent();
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
      viewport.emit({
        height: 900,
        isNative: false,
        pointerCoarse: false,
        width: 1440,
      });
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(byId("task-error")).toBeAbsent();
      yield* play
        .expect(
          Locator.attr("aria-label", "Chair workspace").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        )
        .toExist();
    })
  );
  it.effect("switches workspace and signs out", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* goTo("/account/workspaces");
      yield* play.expect(byId("workspace-tenant-member")).toExist();
      yield* play.click(byId("workspace-tenant-member"));
      yield* play.expect(Locator.text("Workspace switched.")).toExist();
      yield* play
        .expect(byId("workspace-tenant-member"))
        .toHaveAttribute("aria-current", "true");

      yield* goTo("/account");
      yield* play.expect(byId("sign-out-btn")).toExist();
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
      viewport.emit({
        height: 900,
        isNative: false,
        pointerCoarse: false,
        width: 1440,
      });
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(byId("task-error")).toBeAbsent();
      yield* play
        .expect(
          Locator.attr("aria-label", "Chair workspace").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        )
        .toExist();
      yield* goTo("/account/workspaces");
      yield* play
        .expect(byId("workspace-tenant-chair"))
        .toHaveAttribute("aria-current", "true");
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
        yield* goTo("/account/workspaces");
        yield* play.expect(byId("members-btn")).toExist();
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
      yield* goTo("/account/workspaces");
      yield* play.expect(byId("members-btn")).toExist();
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
    members: ownerView,
    workspaces: [
      {
        name: "Member workspace",
        roleKey: "member",
        tenantId: "tenant-member",
      },
      { name: "Chair workspace", roleKey: "chair", tenantId: "tenant-chair" },
    ],
    workspacesFailTimes: 1,
  }),
  { buildPerTest: true }
)("Shared sample app workspaces after sign-in", (it) => {
  it.effect("names the chair workspace once signed in", () =>
    Effect.gen(function* test() {
      viewport.emit({
        height: 900,
        isNative: false,
        pointerCoarse: false,
        width: 1440,
      });
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play
        .expect(
          Locator.attr("aria-label", "Chair workspace").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        )
        .toExist();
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
      yield* goTo("/account");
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
      yield* goTo("/account/workspaces");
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
      yield* goTo("/account/workspaces");
      yield* play.expect(byId("members-btn")).toExist();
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
      yield* goTo("/account/workspaces");
      yield* play.expect(byId("members-btn")).toExist();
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

const desktopViewport = {
  height: 900,
  isNative: false,
  pointerCoarse: false,
  width: 1440,
};

const tabletViewport = {
  height: 1180,
  isNative: false,
  pointerCoarse: false,
  width: 820,
};

const phoneViewport = {
  height: 844,
  isNative: false,
  pointerCoarse: false,
  width: 390,
};

const twoWorkspaces = [
  { name: "Studio Ruang", roleKey: "chair", tenantId: "tenant-1" },
  { name: "Warga RT 05", roleKey: "member", tenantId: "tenant-2" },
];

layer(makeAppTestLayer({ focusLog }), { buildPerTest: true })(
  "Shared sample app shell",
  (it) => {
    it.effect("opens the desktop sidebar and closes it to the rail", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
        yield* play.expect(byId("new-task-btn")).toHaveCount(1);
        yield* play.click(Locator.attr("aria-label", "Close sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.expect(byId("new-task-btn")).toHaveCount(1);
      })
    );

    it.effect("keeps the sidebar choice after a restart", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);

        const first = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(first);
        viewport.emit(desktopViewport);
        yield* first.click(Locator.attr("aria-label", "Close sidebar"));
        yield* first
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();

        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toBeAbsent();
      })
    );

    it.effect("opens the floating sidebar at tablet width", () =>
      Effect.gen(function* test() {
        viewport.emit(tabletViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toBeAbsent();
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
        yield* play.expect(byId("new-task-btn")).toHaveCount(1);
        yield* play.click(Locator.attr("aria-label", "Close sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play.click(
          Locator.text("Charts").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        );
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
      })
    );

    it.effect("keeps the rail menu open on a second press of its trigger", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/tasks/today");
        yield* play.click(Locator.attr("aria-label", "Close sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.fire(byId("shell-rail-stack-tasks"), "pointerenter", {});
        yield* TestClock.adjust("500 millis");
        yield* play.expect(Locator.text("Upcoming")).toExist();
        yield* play.click(byId("shell-rail-stack-tasks"));
        yield* play.expect(Locator.text("Upcoming")).toExist();
      })
    );

    it.effect("shows the phone bar and opens its menu sheet", () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
        yield* play.expect(byId("new-task-btn")).toHaveCount(1);
        yield* play.click(Locator.attr("aria-label", "Workspace menu"));
        yield* play.click(
          Locator.text("Charts").pipe(
            Locator.inside(Locator.attr("aria-label", "Menu"))
          )
        );
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
      })
    );

    it.effect("hides the phone bar when the keyboard shows", () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        keyboard.emit({ height: 0, visible: false });
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
        keyboard.emit({ height: 300, visible: true });
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toBeAbsent();
        keyboard.emit({ height: 0, visible: false });
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
      })
    );

    it.effect("names only the current level in the phone path", () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/tasks/today");
        yield* play.expect(Locator.attr("aria-label", "Tasks menu")).toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Up to Workspace"))
          .toExist();
        yield* goTo("/account");
        yield* play
          .expect(Locator.attr("aria-label", "Test User menu"))
          .toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Up to Workspace"))
          .toExist();
      })
    );

    it.effect("keeps the page on Back", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));
        const router = yield* Router.Router;

        yield* signIn(play);
        yield* goTo("/charts");
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
        yield* router.back;
        yield* play.expect(byId("new-task-btn")).toExist();
        yield* play.expect(Locator.text("Stacked Bar")).toBeAbsent();
      })
    );

    it.effect("opens search by keyboard and jumps to a page", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.fire(byId("new-task-btn"), "keydown", {
          code: "KeyK",
          key: "k",
          ctrl: true,
        });
        const searchInput = Locator.attr("aria-label", "Search or jump to");

        yield* play.expect(searchInput).toExist();
        yield* play.fire(searchInput, "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "chart",
        });
        yield* play.fire(searchInput, "keydown", {
          code: "Enter",
          key: "Enter",
        });
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
      })
    );

    it.effect(
      "clears the due date when leaving the phone composer and reopening it",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* play.click(byId("draft-due-date-picker"));
          yield* play.click(Locator.text("Tomorrow"));
          yield* play.click(Locator.attr("aria-label", "Due date Done"));
          yield* play.expect(byId("draft-due-date-picker")).toHaveText(/9:00/u);
          yield* play.click(Locator.attr("aria-label", "Up to Tasks"));
          yield* play.expect(byId("new-task-btn")).toExist();
          yield* play.click(byId("new-task-btn"));
          yield* play
            .expect(byId("draft-due-date-picker"))
            .toHaveText("No due date");
        })
    );

    it.effect(
      "keeps the typed draft when New task is chosen from search on the composer",
      () =>
        Effect.gen(function* test() {
          viewport.emit(desktopViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* fireInput(play, "draft-title-input", "Keep me");
          yield* play.fire(byId("draft-title-input"), "keydown", {
            code: "KeyK",
            key: "k",
            ctrl: true,
          });
          yield* play
            .expect(Locator.attr("aria-label", "Search or jump to"))
            .toExist();
          yield* play.click(Locator.attr("aria-label", "New task"));
          yield* play.expect(byId("draft-title-input")).toExist();
          yield* play.fire(Locator.tag("form"), "submit", {
            entries: [["title", "Keep me"]],
            fields: { title: "Keep me" },
          });
          yield* play.expect(Locator.text("Keep me")).toExist();
        })
    );

    it.effect(
      "opens search from the window shortcut and returns focus to the desktop trigger",
      () =>
        Effect.gen(function* test() {
          viewport.emit(desktopViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          const prevented = dispatchShortcut("k");
          yield* play
            .expect(Locator.attr("aria-label", "Search or jump to"))
            .toExist();
          assert.isTrue(prevented);
          focusLog.length = 0;
          yield* play.fire(
            Locator.attr("aria-label", "Search or jump to"),
            "keydown",
            { key: "Escape" }
          );
          yield* play
            .expect(Locator.attr("aria-label", "Search or jump to"))
            .toBeAbsent();
          assert.deepStrictEqual(focusLog, ["shell-search-trigger"]);
        })
    );

    it.effect(
      "opens search from the window shortcut and returns focus to the phone trigger",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          const prevented = dispatchShortcut("k");
          yield* play
            .expect(Locator.attr("aria-label", "Search or jump to"))
            .toExist();
          assert.isTrue(prevented);
          focusLog.length = 0;
          yield* play.fire(
            Locator.attr("aria-label", "Search or jump to"),
            "keydown",
            { key: "Escape" }
          );
          assert.deepStrictEqual(focusLog, ["phone-search-trigger"]);
        })
    );

    it.effect("ignores the window shortcuts while signed out", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.expect(byId("email-input")).toExist();
        const preventedK = dispatchShortcut("k");
        const preventedB = dispatchShortcut("b");
        yield* signIn(play);
        assert.isTrue(preventedK);
        assert.isTrue(preventedB);
        yield* play
          .expect(Locator.attr("aria-label", "Search or jump to"))
          .toBeAbsent();
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
      })
    );

    it.effect("toggles the sidebar by keyboard", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        viewport.emit(desktopViewport);
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
        yield* play.fire(byId("main-content"), "keydown", {
          code: "KeyB",
          key: "b",
          ctrl: true,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.fire(byId("main-content"), "keydown", {
          code: "KeyB",
          key: "b",
          ctrl: true,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
      })
    );
  }
);

const sentInviteEmails: string[] = [];

layer(makeAppTestLayer({ inviteEmails: sentInviteEmails }), {
  buildPerTest: true,
})("Shared sample app panel state", (it) => {
  it.effect(
    "keeps a typed invite email when the floating sidebar opens and the phone rotates",
    () =>
      Effect.gen(function* test() {
        sentInviteEmails.length = 0;
        viewport.emit(tabletViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/members");
        yield* play.expect(byId("invite-email-input")).toExist();
        yield* fireInput(play, "invite-email-input", "person@example.com");
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toBeAbsent();
        yield* play.expect(byId("invite-email-input")).toExist();
        yield* play.fire(byId("shell-search-trigger"), "keydown", {
          code: "Escape",
          key: "Escape",
        });
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        viewport.emit(phoneViewport);
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
        viewport.emit({
          height: 390,
          isNative: false,
          pointerCoarse: false,
          width: 844,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [["email", "person@example.com"]],
          fields: { email: "person@example.com" },
        });
        yield* play.expect(Locator.text("Invite sent.")).toExist();
        assert.deepStrictEqual(sentInviteEmails, ["person@example.com"]);
      })
  );
});

layer(
  makeAppTestLayer({
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app shell workspace switch", (it) => {
  it.effect("lands on Home in the new workspace", () =>
    Effect.gen(function* test() {
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      const workspaceNav = Locator.attr("aria-label", "Workspace");

      yield* play.click(
        Locator.attr("aria-label", "Studio Ruang").pipe(
          Locator.inside(workspaceNav)
        )
      );
      yield* play.click(
        Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
      );
      yield* play.expect(byId("new-task-btn")).toExist();
      yield* play
        .expect(
          Locator.attr("aria-label", "Warga RT 05").pipe(
            Locator.inside(workspaceNav)
          )
        )
        .toHaveAttribute("aria-expanded", "false");
    })
  );
});

layer(
  makeAppTestLayer({
    failWorkspaceSwitch: true,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app shell workspace switch failure", (it) => {
  it.effect("says the switch failed and stays", () =>
    Effect.gen(function* test() {
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      const workspaceNav = Locator.attr("aria-label", "Workspace");

      yield* play.click(
        Locator.attr("aria-label", "Studio Ruang").pipe(
          Locator.inside(workspaceNav)
        )
      );
      yield* play.click(
        Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
      );
      yield* play
        .expect(Locator.text("Could not switch workspace. Try again."))
        .toExist();
    })
  );
});

layer(
  makeAppTestLayer({
    delayTasksMs: 2000,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app workspace switch refetch", (it) => {
  it.effect(
    "shows loading instead of the old workspace rows while tasks refetch after a switch from Members",
    () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(dialogTask).toExist();
        yield* goTo("/members");
        yield* play.expect(byId("invite-email-input")).toExist();
        const workspaceNav = Locator.attr("aria-label", "Workspace");

        yield* play.click(
          Locator.attr("aria-label", "Studio Ruang").pipe(
            Locator.inside(workspaceNav)
          )
        );
        yield* play.click(
          Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
        );
        yield* play.expect(byId("tasks-loading")).toExist();
        yield* play.expect(dialogTask).toBeAbsent();
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(dialogTask).toExist();
      })
  );
});

layer(makeAppTestLayer({ delayTasksMs: 2000 }), { buildPerTest: true })(
  "Shared sample app task tick refetch",
  (it) => {
    it.effect("keeps the other rows while tasks refetch after a tick", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(dialogTask).toExist();
        yield* play.click(Locator.attr("data-task-circle", "t-3"));
        yield* play.expect(byId("tasks-loading")).toBeAbsent();
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toExist();
        yield* TestClock.adjust("2 seconds");
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toExist();
      })
    );
  }
);

const pendingDeleteLog: string[] = [];

const switchWorkspaceFromSidebar = (
  play: Play.Play<AppModel, AppMessage, never>
) => {
  const workspaceNav = Locator.attr("aria-label", "Workspace");

  return Effect.gen(function* switchWorkspace() {
    yield* play.click(
      Locator.attr("aria-label", "Studio Ruang").pipe(
        Locator.inside(workspaceNav)
      )
    );
    yield* play.click(
      Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
    );
    yield* play
      .expect(
        Locator.attr("aria-label", "Warga RT 05").pipe(
          Locator.inside(workspaceNav)
        )
      )
      .toExist();
  });
};

layer(
  makeAppTestLayer({
    deleteLog: pendingDeleteLog,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app pending delete", (it) => {
  it.effect(
    "finishes a pending delete in the old workspace before switching workspace",
    () =>
      Effect.gen(function* test() {
        pendingDeleteLog.length = 0;
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.expect(byId("undo-delete-btn")).toExist();
        yield* switchWorkspaceFromSidebar(play);
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.isFalse(yield* serverHas(dialogTitle));
        assert.strictEqual(play.root.model()?.taskError, "");
      })
  );

  it.effect(
    "finishes a pending delete with the old token before signing out from search",
    () =>
      Effect.gen(function* test() {
        pendingDeleteLog.length = 0;
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.expect(byId("undo-delete-btn")).toExist();
        yield* play.fire(byId("new-task-btn"), "keydown", {
          code: "KeyK",
          key: "k",
          ctrl: true,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Search or jump to"))
          .toExist();
        yield* play.click(Locator.attr("aria-label", "Sign out"));
        yield* play.expect(byId("email-input")).toExist();
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.isFalse(yield* serverHas(dialogTitle));
        assert.strictEqual(play.root.model()?.taskError, "");
      })
  );

  it.effect(
    "undo in time cancels a pending delete across a workspace switch",
    () =>
      Effect.gen(function* test() {
        pendingDeleteLog.length = 0;
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.click(byId("undo-delete-btn"));
        yield* play.expect(dialogTask).toExist();
        yield* switchWorkspaceFromSidebar(play);
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, []);
        assert.isTrue(yield* serverHas(dialogTitle));
      })
  );
});

layer(
  makeAppTestLayer({
    deleteLog: pendingDeleteLog,
    failDeletes: true,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app pending delete failure", (it) => {
  it.effect(
    "still switches workspace when finishing a pending delete fails",
    () =>
      Effect.gen(function* test() {
        pendingDeleteLog.length = 0;
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.expect(byId("undo-delete-btn")).toExist();
        yield* switchWorkspaceFromSidebar(play);
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.isTrue(yield* serverHas(dialogTitle));
        assert.strictEqual(play.root.model()?.taskError, "");
      })
  );

  it.effect("still signs out when finishing a pending delete fails", () =>
    Effect.gen(function* test() {
      pendingDeleteLog.length = 0;
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(deleteDialogTask);
      yield* play.expect(byId("undo-delete-btn")).toExist();
      yield* play.fire(byId("new-task-btn"), "keydown", {
        code: "KeyK",
        key: "k",
        ctrl: true,
      });
      yield* play
        .expect(Locator.attr("aria-label", "Search or jump to"))
        .toExist();
      yield* play.click(Locator.attr("aria-label", "Sign out"));
      yield* play.expect(byId("email-input")).toExist();
      yield* TestClock.adjust("10 seconds");
      assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
      assert.isTrue(yield* serverHas(dialogTitle));
      assert.strictEqual(play.root.model()?.taskError, "");
    })
  );
});

const switchFetchLog: string[] = [];

layer(
  makeAppTestLayer({
    delayDeleteMs: 1000,
    delaySwitchMs: 1000,
    deleteLog: pendingDeleteLog,
    staleTenantId: "tenant-1",
    tasksFetchLog: switchFetchLog,
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app workspace switch key", (it) => {
  it.effect(
    "fetches no tasks with the old tenant after a switch is requested",
    () =>
      Effect.gen(function* test() {
        pendingDeleteLog.length = 0;
        switchFetchLog.length = 0;
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.expect(dialogTask).toExist();
        yield* play.click(deleteDialogTask);
        yield* play.expect(byId("undo-delete-btn")).toExist();

        const fetchesBeforeSwitch = switchFetchLog.length;
        const workspaceNav = Locator.attr("aria-label", "Workspace");

        yield* play.click(
          Locator.attr("aria-label", "Studio Ruang").pipe(
            Locator.inside(workspaceNav)
          )
        );
        yield* play.click(
          Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
        );
        yield* TestClock.adjust("3 seconds");
        yield* play
          .expect(
            Locator.attr("aria-label", "Warga RT 05").pipe(
              Locator.inside(workspaceNav)
            )
          )
          .toExist();
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.deepStrictEqual(switchFetchLog.slice(fetchesBeforeSwitch), [
          "tenant-2",
        ]);
      })
  );
});

layer(
  makeAppTestLayer({
    delayWorkspacesMs: 2000,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app first tasks load", (it) => {
  it.effect("loads tasks without waiting for workspaces", () =>
    Effect.gen(function* test() {
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(dialogTask).toExist();
      yield* TestClock.adjust("2 seconds");
      yield* play
        .expect(
          Locator.attr("aria-label", "Studio Ruang").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        )
        .toExist();
    })
  );
});

layer(makeAppTestLayer({ delayCreateMs: 2000 }), { buildPerTest: true })(
  "Shared sample app slow create",
  (it) => {
    it.effect(
      "creates the task after leaving the composer before the create answers",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* fireInput(play, "draft-title-input", "Slow created task");
          yield* play.fire(Locator.tag("form"), "submit", {
            entries: [["title", "Slow created task"]],
            fields: { title: "Slow created task" },
          });
          yield* play.click(Locator.attr("aria-label", "Up to Tasks"));
          yield* TestClock.adjust("3 seconds");
          yield* play.expect(Locator.text("Slow created task")).toExist();
          assert.isTrue(yield* serverHas("Slow created task"));
        })
    );
  }
);

const circleT3 = (done: string, justFinished: string) =>
  Locator.attr("data-task-circle", "t-3").pipe(
    Locator.and(Locator.attr("data-done", done)),
    Locator.and(Locator.attr("data-just-finished", justFinished))
  );

const doneDots = Locator.attr("data-task-done-dot", "");

layer(makeAppTestLayer(), { buildPerTest: true })(
  "Shared sample app task finish state",
  (it) => {
    it.effect(
      "marks only the just-finished task, with six dots, and clears on the next toggle",
      () =>
        Effect.gen(function* test() {
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* goTo("/tasks/all");

          yield* play.expect(circleT3("false", "false")).toExist();
          yield* play.expect(doneDots).toHaveCount(0);

          yield* play.click(circleT3("false", "false"));

          yield* play.expect(circleT3("false", "false")).toBeAbsent();

          yield* goTo("/tasks/done");

          yield* play.expect(circleT3("true", "true")).toExist();
          yield* play.expect(doneDots).toHaveCount(6);

          yield* play.click(circleT3("true", "true"));

          yield* play.expect(circleT3("true", "true")).toBeAbsent();

          yield* goTo("/tasks/all");

          yield* play.expect(circleT3("false", "false")).toExist();
          yield* play.expect(doneDots).toHaveCount(0);
        })
    );
  }
);
