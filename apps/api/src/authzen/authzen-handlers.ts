import { Access } from "@ns-effect-ui/contracts";
import {
  AuthZenEvaluationSchema,
  Forbidden,
  InvalidEvaluation,
  model,
  subjectUserId,
} from "@ns-effect-ui/domain";
import type {
  ActionName,
  AuthZenConfiguration,
  AuthZenEvaluation,
  AuthZenEvaluationResponse,
  AuthZenEvaluationSemantic,
  AuthZenEvaluationsRequest,
  AuthZenEvaluationsResponse,
  Decision,
  DatabaseError,
} from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";
import type { ConfigError } from "effect/Config";
import * as Rec from "effect/Record";
import type { SqlError } from "effect/sql/SqlError";

import { CurrentSubject } from "../access/current-subject.ts";

export type AuthZenEvaluationError =
  | ConfigError
  | DatabaseError
  | Forbidden
  | InvalidEvaluation
  | SqlError;

type Action = ActionName<typeof model.config>;

type ActionDefinition = (typeof model.config.actions)[Action];

type ResourceDefinition =
  (typeof model.config.resources)[keyof typeof model.config.resources];

const isActionName = (name: string): name is Action => {
  const actions: Readonly<Record<string, ActionDefinition>> =
    model.config.actions;

  return Rec.has(actions, name);
};

const decodeContext = Effect.fn("authzen.decodeContext")(
  function* decodeContext(
    action: Action,
    context: AuthZenEvaluation["context"]
  ) {
    const definition = model.config.actions[action];
    const schema = "context" in definition ? definition.context : undefined;

    if (schema === undefined) {
      return yield* Effect.void;
    }

    if (context === undefined) {
      return yield* new InvalidEvaluation({
        message: `${action} requires a context`,
      });
    }

    return yield* Schema.decodeUnknownEffect(schema)(context).pipe(
      Effect.mapError(
        () =>
          new InvalidEvaluation({
            message: `context does not match ${action}`,
          })
      )
    );
  }
);

const toCheckItem = Effect.fn("authzen.toCheckItem")(function* toCheckItem(
  callerId: string,
  evaluation: AuthZenEvaluation
) {
  const { action, context, resource, subject } = evaluation;

  if (subject.type !== "user" || subject.id !== callerId) {
    return yield* new Forbidden({
      decisionId: "authzen.subject",
      message: "Forbidden",
      rules: ["authzen:other-subject"],
    });
  }

  const { name } = action;

  if (!isActionName(name)) {
    return yield* new InvalidEvaluation({
      message: `unknown action ${name}`,
    });
  }

  const { type } = resource;

  const resources: Readonly<Record<string, ResourceDefinition>> =
    model.config.resources;

  if (!Rec.has(resources, type)) {
    return yield* new InvalidEvaluation({
      message: `unknown resource type ${type}`,
    });
  }

  const decoded = yield* decodeContext(name, context);
  const ref = { id: resource.id, type };

  return decoded === undefined
    ? { action: name, ref }
    : { action: name, context: decoded, ref };
});

const toResponse = (decision: Decision): AuthZenEvaluationResponse => ({
  context: { reasons: decision.reasons },
  decision: decision.allowed,
});

const decideAll = Effect.fn("authzen.decideAll")(function* decideAll(
  evaluations: readonly AuthZenEvaluation[],
  semantic: AuthZenEvaluationSemantic
) {
  const current = yield* CurrentSubject;
  const access = yield* Access;
  const callerId = subjectUserId(current.subject);

  const items = [];

  for (const evaluation of evaluations) {
    items.push(yield* toCheckItem(callerId, evaluation));
  }

  if (semantic === "execute_all") {
    const decisions = yield* access.check(items);

    return Arr.map(decisions, toResponse);
  }

  const stopOn = semantic === "permit_on_first_permit";
  const responses: AuthZenEvaluationResponse[] = [];

  for (const item of items) {
    const decisions = yield* access.check([item]);

    responses.push(...Arr.map(decisions, toResponse));

    if (Arr.some(decisions, (decision) => decision.allowed === stopOn)) {
      break;
    }
  }

  return responses;
});

export const evaluate = Effect.fn("authzen.evaluate")(function* evaluate(
  evaluation: AuthZenEvaluation
) {
  const responses = yield* decideAll([evaluation], "execute_all");
  const [response] = responses;

  if (response === undefined) {
    return yield* Effect.die("access check returned no decision");
  }

  return response;
});

export const evaluateMany = Effect.fn("authzen.evaluateMany")(
  function* evaluateMany(request: AuthZenEvaluationsRequest) {
    const items = request.evaluations ?? [];

    if (items.length === 0) {
      const single = yield* Schema.decodeUnknownEffect(AuthZenEvaluationSchema)(
        request
      ).pipe(
        Effect.mapError(
          (error) => new InvalidEvaluation({ message: error.message })
        )
      );

      return yield* evaluate(single);
    }

    const evaluations: AuthZenEvaluation[] = [];

    for (const item of items) {
      const decoded = yield* Schema.decodeUnknownEffect(
        AuthZenEvaluationSchema
      )({
        action: item.action ?? request.action,
        context: item.context ?? request.context,
        resource: item.resource ?? request.resource,
        subject: item.subject ?? request.subject,
      }).pipe(
        Effect.mapError(
          (error) => new InvalidEvaluation({ message: error.message })
        )
      );

      evaluations.push(decoded);
    }

    const responses = yield* decideAll(
      evaluations,
      request.options?.evaluations_semantic ?? "execute_all"
    );

    return { evaluations: responses } satisfies AuthZenEvaluationsResponse;
  }
);

export const authZenConfiguration = (origin: string): AuthZenConfiguration => ({
  access_evaluation_endpoint: `${origin}/access/v1/evaluation`,
  access_evaluations_endpoint: `${origin}/access/v1/evaluations`,
  policy_decision_point: origin,
});
