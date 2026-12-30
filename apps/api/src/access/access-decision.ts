import type { Authorized } from "@ns-effect-ui/contracts";
import { DeniedSchema, Forbidden, NotFound, model } from "@ns-effect-ui/domain";
import type {
  ActionName,
  ConditionValue,
  Decision,
  Grants,
  ResourceValue,
} from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";
import * as Rec from "effect/Record";
import * as Str from "effect/String";

export type Config = typeof model.config;

export const placementOrgIds = (
  resources: readonly ResourceValue[]
): readonly string[] => [
  ...new Set(
    Arr.flatMap(resources, (resource) =>
      Arr.map(resource.placements, (entry) => {
        const segments = Str.split(entry.path, ".");

        return segments.at(-1) ?? resource.id;
      })
    )
  ),
];

export interface AuditEntry {
  readonly actChain?: readonly string[] | undefined;
  readonly actorId?: string | undefined;
  readonly after?: unknown;
  readonly approvalId?: string | undefined;
  readonly action: string;
  readonly before?: unknown;
  readonly decision: "allow" | "deny";
  readonly reasons: readonly string[];
  readonly resourceId: string | null;
  readonly resourceType: string;
  readonly subjectId: string;
}

export interface ResourceRef {
  readonly id: string;
  readonly type: string;
  readonly hierarchy?: string;
}

export const grantReason = (grant: {
  readonly seatId: string;
  readonly source: string;
}) => `grant:${grant.seatId}:${grant.source}`;

export const denial = (
  action: string,
  subjectId: string,
  ref: ResourceRef,
  reasons: readonly string[]
): AuditEntry => ({
  action,
  decision: "deny",
  reasons,
  resourceId: ref.id,
  resourceType: ref.type,
  subjectId,
});

export const placeholder = (id: string, type: string): ResourceValue => ({
  facts: {},
  id,
  placements: [],
  type,
});

export const authorized = <R extends string>(
  resource: ResourceValue,
  ref: { readonly id: string; readonly type: R }
): Authorized<R> => ({
  ...resource,
  type: ref.type,
});

export const denyError = (
  grants: Grants,
  resource: ResourceValue,
  decision: Decision
): Effect.Effect<never, Forbidden | NotFound> => {
  const readAction = model.readActionFor(resource.type);

  const [second] =
    readAction === undefined
      ? []
      : model.check(grants, [{ action: readAction, resource }]);

  if (second?.allowed === true) {
    return Effect.fail(
      new Forbidden({
        decisionId: grants.version,
        message: "Forbidden",
        rules: decision.reasons,
      })
    );
  }

  return Effect.fail(
    new NotFound({ id: resource.id, resourceType: resource.type })
  );
};

export const evaluate = (
  grants: Grants,
  action: ActionName<Config>,
  resource: ResourceValue,
  context?: ConditionValue
): Decision => {
  const [decision] = model.check(grants, [{ action, context, resource }]);

  return (
    decision ??
    DeniedSchema.make({
      allowed: false,
      decision: false,
      reasons: ["no_grant"],
    })
  );
};

export interface DigestResource {
  readonly hierarchy?: string | undefined;
  readonly id?: string | undefined;
  readonly ids?: readonly string[] | undefined;
  readonly type: string;
}

export const stripApproval = (
  context: Readonly<Record<string, ConditionValue>> | undefined
) => {
  if (context === undefined) {
    return {};
  }

  return Rec.fromEntries(
    Arr.filter(Rec.toEntries(context), ([key]) => key !== "approvalId")
  );
};

export const approvalDigestInput = (input: {
  readonly action: string;
  readonly resource: DigestResource;
  readonly context: object;
  readonly payloadJson: string;
  readonly delegationId: string;
}): Effect.Effect<string, Schema.SchemaError> =>
  Effect.gen(function* buildDigestInput() {
    const contextJson = yield* Schema.encodeEffect(
      Schema.fromJsonString(Schema.Unknown)
    )(input.context);

    const resourceJson = yield* Schema.encodeEffect(
      Schema.fromJsonString(Schema.Unknown)
    )(input.resource);

    return `${input.action}|${input.delegationId}|${contextJson}|${input.payloadJson}|${resourceJson}`;
  });
