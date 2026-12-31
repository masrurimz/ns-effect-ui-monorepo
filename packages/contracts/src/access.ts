import {
  Forbidden,
  NotFound,
  hierarchy,
  model,
  placement,
  subjectId,
} from "@ns-effect-ui/domain";
import type {
  ApprovalPending,
  DatabaseError,
  ConditionValue,
  ActionContextFor,
  ActionName,
  ActionResourceName,
  Decision,
  Grants,
  NoContextAction,
  ResourceValue,
  ScopeFilter,
  WriteAction,
  WriteOrCreateAction,
} from "@ns-effect-ui/domain";
import { Context, Effect, Layer } from "effect";
import type { DateTime as DateTimeType } from "effect";
import * as Arr from "effect/Array";

import type { CurrentSubject } from "./access/current-subject.ts";
import type { InviteMailFailed } from "./invite-mail-failed.ts";
import type { InviteRejected } from "./invite-rejected.ts";

export interface AgentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly ownerUserId: string;
  readonly name: string;
  readonly createdAt: DateTimeType.Utc;
  readonly disabledAt?: DateTimeType.Utc;
}

export interface DelegationAnchorInput {
  readonly orgId: string;
  readonly hierarchy: string;
}

export interface DelegationCreateInput {
  readonly agentId: string;
  readonly allowedActions: readonly string[];
  readonly anchors: readonly DelegationAnchorInput[];
  readonly expiresAt: DateTimeType.Utc;
}

export interface DelegationRecord {
  readonly id: string;
  readonly delegatingUserId: string;
  readonly allowedActions: readonly string[];
  readonly anchors: readonly {
    readonly hierarchy: string;
    readonly path: string;
  }[];
  readonly expiresAt: DateTimeType.Utc;
  readonly revokedAt?: DateTimeType.Utc | undefined;
}

export interface AgentCredentialSecret {
  readonly id: string;
  readonly tenantId: string;
  readonly agentId: string;
  readonly token: string;
}

export type Model = typeof model;

export type Config = Model["config"];

export interface Ref<R extends string = string> {
  readonly type: R;
  readonly id: string;
  readonly hierarchy?: string;
}

export type Authorized<R extends string = string> = ResourceValue & {
  readonly type: R;
};

export interface ResourceFacts {
  readonly placements: readonly string[];
  readonly ownerId?: string;
  readonly facts?: ResourceValue["facts"];
}

export type FactStore = Readonly<Record<string, ResourceFacts>>;

export type WriteContext<A extends ActionName<Config>> =
  ActionContextFor<Config, A> extends undefined
    ? { readonly approvalId?: string } | undefined
    : ActionContextFor<Config, A> & {
        readonly approvalId?: string;
      };

export interface WriteManyContext {
  readonly approvalId?: string;
}

export { InviteMailFailed } from "./invite-mail-failed.ts";

export { InviteRejected } from "./invite-rejected.ts";

export interface MemberSummary {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
  readonly roleKey: string;
}

export interface PendingInvite {
  readonly id: string;
  readonly email: string;
  readonly roleKey: string;
  readonly expiresAt: DateTimeType.Utc;
}

export interface WaitingInvite extends PendingInvite {
  readonly place: string;
}

export interface InvitePlace {
  readonly assignableRoles: readonly string[];
  readonly name: string;
  readonly orgId: string;
}

export interface MembersView {
  readonly members: readonly MemberSummary[];
  readonly myRoleKey: string;
  readonly canInvite: boolean;
  readonly assignableRoles: readonly string[];
  readonly invitePlaces: readonly InvitePlace[];
}

export type InvitePreviewStatus =
  | "pending"
  | "expired"
  | "used"
  | "revoked"
  | "not-found";

export interface InvitePreview {
  readonly status: InvitePreviewStatus;
  readonly email: string;
  readonly roleKey: string;
  readonly workspaceName: string;
  readonly tenantId: string;
}

export interface AcceptedInvite {
  readonly tenantId: string;
  readonly orgId: string;
  readonly roleKey: string;
}

export interface WriteChange {
  readonly after: unknown;
  readonly id: string;
}

export interface AccessService {
  readonly require: <A extends ActionName<Config>>(
    action: A,
    ref: Ref<ActionResourceName<Config, A>>
  ) => Effect.Effect<
    Authorized<ActionResourceName<Config, A>>,
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly write: <A extends WriteOrCreateAction<Config>, E, P, T, R>(
    action: A,
    ref: Ref<ActionResourceName<Config, A>>,
    context: WriteContext<A>,
    payload: P,
    body: (
      resource: Authorized<ActionResourceName<Config, A>>,
      payload: P
    ) => Effect.Effect<T, E, R>
  ) => Effect.Effect<
    T,
    ApprovalPending | Forbidden | NotFound | DatabaseError | E,
    R | CurrentSubject
  >;
  readonly writeMany: <A extends WriteAction<Config>, P, E, R>(
    action: A,
    refs: {
      readonly ids: readonly string[];
    },
    context: WriteManyContext | undefined,
    payload: P,
    body: (
      before: readonly Authorized<Config["actions"][A]["on"]>[],
      payload: P
    ) => Effect.Effect<readonly WriteChange[], E, R>
  ) => Effect.Effect<
    readonly WriteChange[],
    ApprovalPending | Forbidden | DatabaseError | E,
    R | CurrentSubject
  >;
  readonly filter: <A extends NoContextAction<Config>>(
    action: A
  ) => Effect.Effect<ScopeFilter<Config, A>, DatabaseError, CurrentSubject>;
  readonly check: (
    items: readonly {
      readonly action: ActionName<Config>;
      readonly ref: Ref;
      readonly context?: ConditionValue;
    }[]
  ) => Effect.Effect<readonly Decision[], DatabaseError, CurrentSubject>;
  readonly allowed: (
    items: readonly {
      readonly action: ActionName<Config>;
      readonly ref: Ref;
      readonly context?: ConditionValue;
    }[]
  ) => Effect.Effect<readonly Decision[], DatabaseError, CurrentSubject>;
  readonly listMembers: Effect.Effect<
    MembersView,
    Forbidden | DatabaseError,
    CurrentSubject
  >;
  readonly createInvite: (input: {
    readonly email: string;
    readonly orgId?: string;
    readonly roleKey: string;
  }) => Effect.Effect<
    PendingInvite,
    Forbidden | InviteRejected | InviteMailFailed | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly listPendingInvites: Effect.Effect<
    readonly WaitingInvite[],
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly revokeInvite: (input: {
    readonly id: string;
  }) => Effect.Effect<
    boolean,
    Forbidden | InviteRejected | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly grants: Effect.Effect<Grants, DatabaseError, CurrentSubject>;
  readonly createAgent: (input: {
    readonly name: string;
  }) => Effect.Effect<
    AgentRecord,
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly revokeAgent: (
    id: string
  ) => Effect.Effect<boolean, Forbidden | DatabaseError, CurrentSubject>;
  readonly createAgentCredential: (
    agentId: string
  ) => Effect.Effect<
    AgentCredentialSecret,
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly revokeAgentCredential: (
    id: string
  ) => Effect.Effect<boolean, Forbidden | DatabaseError, CurrentSubject>;
  readonly createDelegation: (
    input: DelegationCreateInput
  ) => Effect.Effect<
    DelegationRecord,
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly revokeDelegation: (
    id: string
  ) => Effect.Effect<
    boolean,
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
  readonly approveApproval: (
    approvalId: string
  ) => Effect.Effect<
    void,
    Forbidden | NotFound | DatabaseError,
    CurrentSubject
  >;
}

export class Access extends Context.Service<Access, AccessService>()(
  "contracts/Access"
) {
  static layerTest(grants: Grants, facts: FactStore): Layer.Layer<Access> {
    const resolve = <R extends string>(ref: Ref<R>): Authorized<R> => {
      const keyed = facts[`${ref.type}:${ref.id}`] ?? facts[ref.id];

      const base = {
        facts: keyed?.facts ?? {},
        hierarchy: hierarchy(ref.hierarchy ?? "ledger"),
        id: ref.id,
        placements: Arr.map(keyed?.placements ?? [], (item) =>
          placement(ref.hierarchy ?? "ledger", item)
        ),
        type: ref.type,
      };

      return keyed?.ownerId === undefined
        ? base
        : { ...base, ownerId: subjectId(keyed.ownerId) };
    };

    const deny = (
      resource: ResourceValue,
      decision: Decision | undefined
    ): Effect.Effect<never, Forbidden | NotFound> => {
      const readAction = model.readActionFor(resource.type);

      const [secondPass] =
        readAction === undefined
          ? []
          : model.check(grants, [{ action: readAction, resource }]);

      if (secondPass?.allowed === true) {
        return Effect.fail(
          new Forbidden({
            decisionId: grants.version,
            message: "Forbidden",
            rules: decision?.reasons ?? ["no_grant"],
          })
        );
      }

      return Effect.fail(
        new NotFound({ id: resource.id, resourceType: resource.type })
      );
    };

    const checkOne = <A extends ActionName<Config>>(
      action: A,
      ref: Ref<ActionResourceName<Config, A>>,
      context?: ConditionValue
    ): Effect.Effect<
      Authorized<ActionResourceName<Config, A>>,
      Forbidden | NotFound
    > =>
      Effect.gen(function* run() {
        const resource = resolve(ref);

        const [decision] = model.check(grants, [{ action, context, resource }]);

        if (decision?.allowed === true) {
          return resource;
        }

        return yield* deny(resource, decision);
      });

    const writeMany = <A extends WriteAction<Config>, P, E, R>(
      action: A,
      refs: { readonly ids: readonly string[] },
      _context: WriteManyContext | undefined,
      payload: P,
      body: (
        before: readonly Authorized<Config["actions"][A]["on"]>[],
        payload: P
      ) => Effect.Effect<readonly WriteChange[], E, R>
    ): Effect.Effect<
      readonly WriteChange[],
      Forbidden | DatabaseError | E,
      R
    > =>
      Effect.gen(function* run() {
        const ids = [...new Set(refs.ids)];

        const resourceType: Config["actions"][A]["on"] =
          model.config.actions[action].on;

        const before = Arr.map(ids, (id) =>
          resolve({ id, type: resourceType })
        );

        const changed = yield* body(before, payload);
        const changedIds = new Set(Arr.map(changed, (change) => change.id));
        const missing = Arr.filter(ids, (id) => !changedIds.has(id));

        if (missing.length > 0) {
          return yield* new Forbidden({
            decisionId: grants.version,
            message: `Forbidden: ${missing.length} of ${ids.length} rows refused`,
            rules: [
              `bulk:requested:${ids.length}`,
              `bulk:missing:${missing.length}`,
            ],
          });
        }

        return changed;
      });

    const service: AccessService = {
      createInvite: () =>
        Effect.fail(
          new Forbidden({
            decisionId: "test",
            message: "Forbidden",
            rules: ["no-grant"],
          })
        ),
      listMembers: Effect.fail(
        new Forbidden({
          decisionId: "test",
          message: "Forbidden",
          rules: ["no-grant"],
        })
      ),
      listPendingInvites: Effect.succeed([]),
      revokeInvite: () => Effect.succeed(false),
      approveApproval: () =>
        Effect.fail(
          new Forbidden({
            decisionId: "test",
            message: "Forbidden",
            rules: ["no-grant"],
          })
        ),
      check: (items) =>
        Effect.succeed(
          model.check(
            grants,
            Arr.map(items, (item) => ({
              action: item.action,
              context: item.context,
              resource: resolve(item.ref),
            }))
          )
        ),
      allowed: (items) =>
        Effect.succeed(
          model.check(
            grants,
            Arr.map(items, (item) => ({
              action: item.action,
              context: item.context,
              resource: resolve(item.ref),
            }))
          )
        ),
      createAgent: () =>
        Effect.fail(
          new Forbidden({
            decisionId: "test",
            message: "Forbidden",
            rules: ["no-grant"],
          })
        ),
      createAgentCredential: () =>
        Effect.fail(
          new Forbidden({
            decisionId: "test",
            message: "Forbidden",
            rules: ["no-grant"],
          })
        ),
      createDelegation: () =>
        Effect.fail(
          new Forbidden({
            decisionId: "test",
            message: "Forbidden",
            rules: ["no-grant"],
          })
        ),
      filter: (action) => Effect.succeed(model.scopeFilter(grants, action)),
      grants: Effect.succeed(grants),
      require: (action, ref) => checkOne(action, ref),
      revokeAgent: () => Effect.succeed(false),
      revokeAgentCredential: () => Effect.succeed(false),
      revokeDelegation: () => Effect.succeed(false),
      write: (action, ref, context, payload, body) =>
        Effect.gen(function* run() {
          const resource = yield* checkOne(action, ref, context);

          return yield* body(resource, payload);
        }),
      writeMany,
    };

    return Layer.succeed(Access, service);
  }
}
