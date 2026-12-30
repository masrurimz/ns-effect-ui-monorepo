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

import { InviteMember } from "../pages/members/index.ts";
import { CreateTaskCommand, DeleteTaskCommand } from "../pages/tasks/index.ts";
import {
  AccessApiFailure,
  AccessClient,
  ApiClient,
  MembersQuery,
  SwitchWorkspace,
  TasksQuery,
} from "../shared/api/index.ts";
import {
  AuthClient,
  AuthFailure,
  Authenticate,
  TokenStore,
  UnauthorizedReasonSchema,
} from "../shared/auth/index.ts";
import { FocusById } from "../shared/device/index.ts";

export const authenticateLayer = (options?: {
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

export const confirmedByLinkLayer = Layer.effect(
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

export const authClientLayer = (options?: {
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

export const tokenStoreLayer = (options?: {
  readonly confirmsByLink?: boolean;
  readonly staleTenantId?: string;
}) =>
  TokenStore.layerTest(
    options?.staleTenantId,
    options?.confirmsByLink === true ? "test-token" : undefined
  );

export const membersQueryLayer = (options?: {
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

export const workspaceSwitchLayer = (options?: {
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

export const tasksQueryLayerFor = (options?: {
  readonly delayTasksMs?: number;
  readonly failFirstTasksFetch?: boolean;
  readonly tasksFetchLog?: string[];
}) => {
  if (options?.tasksFetchLog !== undefined) {
    const log = options.tasksFetchLog;

    return TasksQuery.toLayer(
      Effect.succeed(({ tenantId }: { readonly tenantId: string }) =>
        Effect.sync(() => {
          log.push(tenantId === "" ? "none" : tenantId);

          return Arr.map(initialTasks, (task) => ({ ...task }));
        })
      )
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

export const inviteMemberLayerFor = (options?: {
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

export const createTaskLayerFor = (options?: {
  readonly delayCreateMs?: number;
}) => {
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

export const deleteTaskLayerFor = (options?: {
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

export const focusLayerFor = (options?: { readonly focusLog?: string[] }) => {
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
