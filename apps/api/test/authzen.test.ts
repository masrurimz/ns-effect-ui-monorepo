import { expect, layer } from "@effect/vitest";
import type { CreateTask } from "@ns-effect-ui/contracts";
import {
  AuthZenConfigurationSchema,
  AuthZenEvaluationResponseSchema,
  AuthZenEvaluationsResponseSchema,
} from "@ns-effect-ui/domain";
import type {
  AuthZenEvaluation,
  AuthZenEvaluationsRequest,
} from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";

import {
  TestApi,
  TestApiLive,
  baseUrl,
  membersForUser,
  signUp,
} from "./support/test-api.ts";

type RequestBody =
  | typeof CreateTask.Type
  | AuthZenEvaluation
  | AuthZenEvaluationsRequest;

const postJson = (token: string | undefined, path: string, body: RequestBody) =>
  HttpClient.execute(
    HttpClientRequest.post(`${baseUrl}${path}`).pipe(
      token === undefined
        ? (request) =>
            HttpClientRequest.setHeader(
              request,
              "content-type",
              "application/json"
            )
        : (request) => HttpClientRequest.bearerToken(request, token),
      HttpClientRequest.bodyJsonUnsafe(body)
    )
  );

const CreatedTaskSchema = Schema.Struct({ id: Schema.String });

const createTaskId = (token: string) =>
  Effect.gen(function* create() {
    const created = yield* postJson(token, "/api/tasks", {
      priority: "high",
      tag: "Core",
      title: "AuthZEN task",
    });

    expect(created.status).toBe(200);

    const body = yield* Schema.decodeUnknownEffect(CreatedTaskSchema)(
      yield* created.json
    );

    expect(body.id).toBeTruthy();

    return body.id;
  });

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "authzen over http",
  (it) => {
    it.effect("publishes the PDP metadata at the well-known path", () =>
      Effect.gen(function* metadata() {
        const response = yield* HttpClient.get(
          `${baseUrl}/.well-known/authzen-configuration`
        );

        expect(response.status).toBe(200);

        const configuration = yield* Schema.decodeUnknownEffect(
          AuthZenConfigurationSchema
        )(yield* response.json);

        expect(configuration.access_evaluation_endpoint).toBe(
          `${baseUrl}/access/v1/evaluation`
        );
        expect(configuration.access_evaluations_endpoint).toBe(
          `${baseUrl}/access/v1/evaluations`
        );
        expect(configuration.policy_decision_point).toBe(baseUrl);
      })
    );

    it.effect("allows the caller to read their own task", () =>
      Effect.gen(function* allow() {
        const { token, userId } = yield* signUp("authzen-allow@example.com");
        const taskId = yield* createTaskId(token);

        const response = yield* postJson(token, "/access/v1/evaluation", {
          action: { name: "task.read" },
          resource: { id: taskId, type: "Task" },
          subject: { id: userId, type: "user" },
        });

        expect(response.status).toBe(200);

        const decision = yield* Schema.decodeUnknownEffect(
          AuthZenEvaluationResponseSchema
        )(yield* response.json);

        expect(decision.decision).toBe(true);

        const reasons = decision.context?.["reasons"];

        if (!Arr.isArray(reasons)) {
          return yield* Effect.die("decision carried no reasons");
        }

        expect(reasons.length).toBeGreaterThan(0);

        return taskId;
      })
    );

    it.effect("denies the caller on another user's task", () =>
      Effect.gen(function* deny() {
        const owner = yield* signUp("authzen-owner@example.com");
        const reader = yield* signUp("authzen-reader@example.com");
        const taskId = yield* createTaskId(owner.token);

        const response = yield* postJson(
          reader.token,
          "/access/v1/evaluation",
          {
            action: { name: "task.read" },
            resource: { id: taskId, type: "Task" },
            subject: { id: reader.userId, type: "user" },
          }
        );

        expect(response.status).toBe(200);

        const decision = yield* Schema.decodeUnknownEffect(
          AuthZenEvaluationResponseSchema
        )(yield* response.json);

        expect(decision.decision).toBe(false);

        return taskId;
      })
    );

    it.effect("decides a batch under execute_all", () =>
      Effect.gen(function* batch() {
        const { token, userId } = yield* signUp("authzen-batch@example.com");
        const ownId = yield* createTaskId(token);
        const hiddenId = "task-hidden";

        const response = yield* postJson(token, "/access/v1/evaluations", {
          evaluations: [
            {
              action: { name: "task.read" },
              resource: { id: ownId, type: "Task" },
              subject: { id: userId, type: "user" },
            },
            {
              action: { name: "task.read" },
              resource: { id: hiddenId, type: "Task" },
              subject: { id: userId, type: "user" },
            },
          ],
          options: { evaluations_semantic: "execute_all" },
        });

        expect(response.status).toBe(200);

        const decoded = yield* Schema.decodeUnknownEffect(
          AuthZenEvaluationsResponseSchema
        )(yield* response.json);

        expect(Arr.map(decoded.evaluations, (entry) => entry.decision)).toEqual(
          [true, false]
        );

        return decoded;
      })
    );

    it.effect("stops at the first deny under deny-on-first-deny", () =>
      Effect.gen(function* shortCircuit() {
        const { token, userId } = yield* signUp("authzen-short@example.com");
        const ownId = yield* createTaskId(token);

        const response = yield* postJson(token, "/access/v1/evaluations", {
          evaluations: [
            {
              action: { name: "task.read" },
              resource: { id: "task-hidden", type: "Task" },
              subject: { id: userId, type: "user" },
            },
            {
              action: { name: "task.read" },
              resource: { id: ownId, type: "Task" },
              subject: { id: userId, type: "user" },
            },
          ],
          options: { evaluations_semantic: "deny_on_first_deny" },
        });

        expect(response.status).toBe(200);

        const decoded = yield* Schema.decodeUnknownEffect(
          AuthZenEvaluationsResponseSchema
        )(yield* response.json);

        expect(decoded.evaluations).toHaveLength(1);
        expect(decoded.evaluations[0]?.decision).toBe(false);

        return decoded;
      })
    );

    it.effect("refuses an evaluation about another subject", () =>
      Effect.gen(function* otherSubject() {
        const { token } = yield* signUp("authzen-subject@example.com");
        const other = yield* signUp("authzen-subject-other@example.com");

        const response = yield* postJson(token, "/access/v1/evaluation", {
          action: { name: "task.read" },
          resource: { id: "task-hidden", type: "Task" },
          subject: { id: other.userId, type: "user" },
        });

        expect(response.status).toBe(403);

        return response;
      })
    );

    it.effect("rejects a missing context with 400", () =>
      Effect.gen(function* missingContext() {
        const { databaseUrl } = yield* TestApi;
        const { token, userId } = yield* signUp("authzen-context@example.com");
        const [member] = yield* membersForUser(databaseUrl, userId);
        const orgId = member?.orgId;

        expect(orgId).toBeTruthy();

        const response = yield* postJson(token, "/access/v1/evaluation", {
          action: { name: "org.seat.assign_member" },
          resource: { id: orgId ?? "", type: "Org" },
          subject: { id: userId, type: "user" },
        });

        expect(response.status).toBe(400);

        return response;
      })
    );

    it.effect("refuses an anonymous caller with 401", () =>
      Effect.gen(function* anonymous() {
        const response = yield* postJson(undefined, "/access/v1/evaluation", {
          action: { name: "task.read" },
          resource: { id: "task-hidden", type: "Task" },
          subject: { id: "someone", type: "user" },
        });

        expect(response.status).toBe(401);

        return response;
      })
    );
  }
);
