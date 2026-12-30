import { expect, layer } from "@effect/vitest";
import { TasksRpc } from "@ns-effect-ui/contracts";
import { Database, accessDecisions, seats, tasks } from "@ns-effect-ui/db";
import { Unauthorized } from "@ns-effect-ui/domain";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { RpcClient, RpcSerialization } from "effect/rpc";

import {
  TestApi,
  TestApiLive,
  baseUrl,
  membersForUser,
  signUp,
} from "./support/test-api.ts";

const rpcClient = Effect.fn("rpcClient")(function* rpcClient(token?: string) {
  return yield* RpcClient.make(TasksRpc).pipe(
    Effect.provide(
      RpcClient.layerProtocolHttp({
        transformClient: (client) =>
          token === undefined
            ? client
            : HttpClient.mapRequest(
                client,
                HttpClientRequest.bearerToken(token)
              ),
        url: `${baseUrl}/rpc`,
      }).pipe(
        Layer.provide(
          Layer.succeed(
            RpcSerialization.RpcSerialization,
            RpcSerialization.json
          )
        )
      )
    )
  );
});

const inDatabase = <A, E>(
  databaseUrl: string,
  self: Effect.Effect<A, E, Database>
) =>
  self.pipe(
    Effect.provide(Database.layer),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ DATABASE_URL: databaseUrl })
    )
  );

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "api over http",
  (it) => {
    it.effect("serves health and rejects anonymous task reads", () =>
      Effect.gen(function* healthAndAuth() {
        const health = yield* HttpClient.get(`${baseUrl}/api/health`);
        expect(health.status).toBe(200);
        const anonymous = yield* HttpClient.get(`${baseUrl}/api/tasks`);
        expect(anonymous.status).toBe(401);
      })
    );

    it.effect(
      "lets a user read their own tasks over REST but not create in another tenant",
      () =>
        Effect.gen(function* viewerRest() {
          const { databaseUrl } = yield* TestApi;
          const first = yield* signUp("viewer-rest@example.com");
          const second = yield* signUp("viewer-rest-other@example.com");

          const [firstMember] = yield* membersForUser(
            databaseUrl,
            first.userId
          );

          const firstRootOrgId = yield* Effect.fromNullishOr(
            firstMember?.orgId
          ).pipe(Effect.orDie);

          const list = yield* HttpClient.execute(
            HttpClientRequest.get(`${baseUrl}/api/tasks`).pipe(
              HttpClientRequest.bearerToken(second.token)
            )
          );

          expect(list.status).toBe(200);
          expect(yield* list.json).toEqual([]);

          const created = yield* HttpClient.execute(
            HttpClientRequest.post(`${baseUrl}/api/tasks`).pipe(
              HttpClientRequest.bearerToken(second.token),
              HttpClientRequest.bodyJsonUnsafe({
                orgId: firstRootOrgId,
                priority: "high",
                tag: "Core",
                title: "Write tests",
              })
            )
          );

          expect(created.status).toBe(404);

          const firstList = yield* HttpClient.execute(
            HttpClientRequest.get(`${baseUrl}/api/tasks`).pipe(
              HttpClientRequest.bearerToken(first.token)
            )
          );

          expect(firstList.status).toBe(200);
          expect(yield* firstList.json).toEqual([]);
        })
    );

    it.effect("requires a bearer token for tasks RPC", () =>
      Effect.gen(function* rpcAuth() {
        const { token } = yield* signUp("viewer-rpc@example.com");
        const authed = yield* rpcClient(token);
        expect(yield* authed["tasks.list"]({})).toEqual([]);
        const anonymous = yield* rpcClient();
        expect(yield* Effect.flip(anonymous["tasks.list"]({}))).toBeInstanceOf(
          Unauthorized
        );
      })
    );

    it.effect("persists a denied write after its transaction rolls back", () =>
      Effect.gen(function* deniedWriteAudit() {
        const { databaseUrl } = yield* TestApi;
        const { token, userId } = yield* signUp("denial-audit@example.com");

        const [member] = yield* membersForUser(databaseUrl, userId);

        const tenantId = yield* Effect.fromNullishOr(member?.tenantId).pipe(
          Effect.orDie
        );

        const client = yield* rpcClient(token);

        const created = yield* client["tasks.create"]({
          priority: "high",
          tag: "Core",
          title: "Denied task",
        });

        yield* inDatabase(
          databaseUrl,
          Effect.gen(function* demoteAndReassign() {
            const db = yield* Database;

            yield* db.withTenant(
              tenantId,
              Effect.gen(function* updateFacts() {
                yield* db
                  .update(seats)
                  .set({ roleKey: "member" })
                  .where(eq(seats.userId, userId));

                yield* db
                  .update(tasks)
                  .set({ ownerId: "another-user" })
                  .where(eq(tasks.id, created.id));
              })
            );
          })
        );

        const response = yield* HttpClient.execute(
          HttpClientRequest.post(
            `${baseUrl}/api/tasks/${created.id}/toggle`
          ).pipe(HttpClientRequest.bearerToken(token))
        );

        expect(response.status).toBe(403);

        const stored = yield* inDatabase(
          databaseUrl,
          Effect.gen(function* readStored() {
            const db = yield* Database;

            return yield* db.withTenant(
              tenantId,
              Effect.gen(function* readRows() {
                const [task] = yield* db
                  .select({ done: tasks.done })
                  .from(tasks)
                  .where(eq(tasks.id, created.id));

                const audit = yield* db
                  .select({
                    action: accessDecisions.action,
                    decision: accessDecisions.decision,
                    subjectId: accessDecisions.subjectId,
                    tenantId: accessDecisions.tenantId,
                  })
                  .from(accessDecisions)
                  .where(eq(accessDecisions.action, "task.toggle"));

                return { audit, task };
              })
            );
          })
        );

        expect(stored.task?.done).toBe(false);
        expect(stored.audit).toEqual([
          {
            action: "task.toggle",
            decision: "deny",
            subjectId: userId,
            tenantId,
          },
        ]);
      })
    );

    it.effect("lets a chair create, toggle and delete a task over RPC", () =>
      Effect.gen(function* chairRpc() {
        const { token } = yield* signUp("chair-rpc@example.com");

        const client = yield* rpcClient(token);

        const created = yield* client["tasks.create"]({
          priority: "high",
          tag: "Core",
          title: "Admin task",
        });

        expect(created).toMatchObject({
          done: false,
          priority: "high",
          tag: "Core",
          title: "Admin task",
        });
        expect((yield* client["tasks.toggle"]({ id: created.id })).done).toBe(
          true
        );
        yield* client["tasks.delete"]({ id: created.id });
        expect(yield* client["tasks.list"]({})).toEqual([]);
      })
    );
  }
);
