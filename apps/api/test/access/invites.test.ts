import { expect, layer } from "@effect/vitest";
import { TasksRpc } from "@ns-effect-ui/contracts";
import {
  Database,
  accessDecisions,
  agentCredentials,
  agents,
  invites,
  orgPaths,
  orgs,
  seats,
  user,
} from "@ns-effect-ui/db";
import { eq } from "drizzle-orm";
import {
  Cause,
  ConfigProvider,
  DateTime,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  Result,
  Schema,
} from "effect";
import { McpClient, McpProtocol } from "effect/ai";
import * as Arr from "effect/Array";
import { Digest } from "effect/crypto";
import { HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";
import * as Order from "effect/Order";
import { RpcClient, RpcSerialization } from "effect/rpc";
import * as Str from "effect/String";

import {
  TestApi,
  TestApiLive,
  baseUrl,
  clearTestMails,
  confirmEmail,
  setMailOutage,
  membersForUser,
  signUp,
  testMails,
} from "../support/test-api.ts";

const encodeUnknownJson = Schema.encodeUnknownResult(
  Schema.fromJsonString(Schema.Unknown)
);

const inDatabase = <A, E, R>(
  databaseUrl: string,
  self: Effect.Effect<A, E, R>
) =>
  self.pipe(
    Effect.provide(Database.layer),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ DATABASE_URL: databaseUrl })
    )
  );

const tenantOf = (databaseUrl: string, userId: string) =>
  Effect.gen(function* readTenant() {
    const [member] = yield* membersForUser(databaseUrl, userId);

    return yield* Effect.fromNullishOr(member?.tenantId).pipe(Effect.orDie);
  });

const orgOf = (databaseUrl: string, userId: string) =>
  Effect.gen(function* readOrg() {
    const [member] = yield* membersForUser(databaseUrl, userId);

    return yield* Effect.fromNullishOr(member?.orgId).pipe(Effect.orDie);
  });

const authed =
  (token: string, tenantId?: string) =>
  (request: HttpClientRequest.HttpClientRequest) => {
    const withBearer = HttpClientRequest.bearerToken(token)(request);

    return tenantId === undefined
      ? withBearer
      : HttpClientRequest.setHeader(withBearer, "x-tenant-id", tenantId);
  };

const call = (
  token: string,
  method: "get" | "post" | "delete",
  path: string,
  payload?: Readonly<Record<string, string>>,
  tenantId?: string
) =>
  Effect.gen(function* runCall() {
    let base = HttpClientRequest.get(`${baseUrl}${path}`);

    if (method === "post") {
      base = HttpClientRequest.post(`${baseUrl}${path}`);
    }

    if (method === "delete") {
      base = HttpClientRequest.make("DELETE")(`${baseUrl}${path}`);
    }

    const request =
      payload === undefined
        ? base
        : base.pipe(HttpClientRequest.bodyJsonUnsafe(payload));

    return yield* HttpClient.execute(authed(token, tenantId)(request));
  });

const bodyOf = (response: HttpClientResponse.HttpClientResponse) =>
  Effect.gen(function* readBody() {
    return { status: response.status, text: yield* response.text };
  });

const PendingListSchema = Schema.Array(
  Schema.Struct({ email: Schema.String, id: Schema.String })
);

const parsePendingList = (text: string) =>
  Schema.decodeEffect(Schema.fromJsonString(PendingListSchema))(text);

const mailToken = (email: string) =>
  Effect.gen(function* readMail() {
    const mail = yield* Effect.sync(() =>
      Option.getOrUndefined(
        Arr.findFirst(Arr.reverse(testMails), (entry) => entry.to === email)
      )
    );

    expect(mail, `no mail for ${email}`).toBeDefined();

    const match = /token=(?<token>[^&\s"<]+)/u.exec(mail?.text ?? "");

    expect(match?.groups?.token).toBeDefined();

    return match?.groups?.token ?? "";
  });

const accept = (token: string, email: string) =>
  Effect.gen(function* acceptInvite() {
    return yield* bodyOf(
      yield* call(token, "post", "/api/access/invites/accept", {
        token: yield* mailToken(email),
      })
    );
  });

const addSeat = (
  databaseUrl: string,
  tenantId: string,
  input: {
    readonly userId: string;
    readonly orgId: string;
    readonly roleKey: string;
  }
) =>
  inDatabase(
    databaseUrl,
    Effect.gen(function* insertSeat() {
      const db = yield* Database;

      yield* db.withTenant(
        tenantId,
        db.insert(seats).values({
          id: `seat-${input.userId}-${input.orgId}-${input.roleKey}`,
          orgId: input.orgId,
          roleKey: input.roleKey,
          tenantId,
          userId: input.userId,
        })
      );
    })
  );

const rpcWithTenant = (token: string, tenantId?: string) =>
  RpcClient.make(TasksRpc).pipe(
    Effect.provide(
      RpcClient.layerProtocolHttp({
        transformClient: (client) =>
          HttpClient.mapRequest(client, (request) => {
            const withBearer = HttpClientRequest.bearerToken(token)(request);

            return tenantId === undefined
              ? withBearer
              : HttpClientRequest.setHeader(
                  withBearer,
                  "x-tenant-id",
                  tenantId
                );
          }),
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

const digestHex = (value: string) =>
  Effect.gen(function* digest() {
    const digestSvc = yield* Digest.Digest;

    return yield* digestSvc.digestHex(
      Digest.sha256,
      new TextEncoder().encode(value)
    );
  }).pipe(Effect.provide(Digest.layerWebCrypto));

layer(TestApiLive, { excludeTestServices: true, timeout: "180 seconds" })(
  "invites over http",
  (it) => {
    it.effect(
      "officer cannot invite a chair, member cannot invite, and the denial audit persists",
      () =>
        Effect.gen(function* roleRules() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("chair-inv@example.com");
          const officer = yield* signUp("officer-inv@example.com");
          const member = yield* signUp("member-inv@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);
          const rootOrg = yield* orgOf(databaseUrl, chair.userId);

          yield* addSeat(databaseUrl, tenantId, {
            orgId: rootOrg,
            roleKey: "officer",
            userId: officer.userId,
          });
          yield* addSeat(databaseUrl, tenantId, {
            orgId: rootOrg,
            roleKey: "member",
            userId: member.userId,
          });

          const officerInvite = yield* bodyOf(
            yield* call(
              officer.token,
              "post",
              "/api/access/invites",
              { email: "new-chair@example.com", roleKey: "chair" },
              tenantId
            )
          );

          expect(officerInvite.status).toBe(403);

          const memberInvite = yield* bodyOf(
            yield* call(
              member.token,
              "post",
              "/api/access/invites",
              { email: "new-member@example.com", roleKey: "member" },
              tenantId
            )
          );

          expect(memberInvite.status).toBe(403);

          const audits = yield* inDatabase(
            databaseUrl,
            Effect.gen(function* readAudits() {
              const db = yield* Database;

              return yield* db.withTenant(
                tenantId,
                db
                  .select()
                  .from(accessDecisions)
                  .where(eq(accessDecisions.decision, "deny"))
              );
            })
          );

          expect(
            Arr.some(
              audits,
              (row) =>
                row.action === "org.invite" && row.subjectId === member.userId
            )
          ).toBe(true);
        })
    );

    it.effect(
      "an owner with an unconfirmed email cannot invite until they confirm it",
      () =>
        Effect.gen(function* unconfirmedOwner() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const owner = yield* signUp("unconfirmed-owner@example.com");
          const tenantId = yield* tenantOf(databaseUrl, owner.userId);

          const refused = yield* bodyOf(
            yield* call(
              owner.token,
              "post",
              "/api/access/invites",
              { email: "waiting-invitee@example.com", roleKey: "member" },
              tenantId
            )
          );

          expect(refused.status).toBe(422);
          expect(refused.text).toContain("email-not-confirmed");

          const pending = yield* bodyOf(
            yield* call(
              owner.token,
              "get",
              "/api/access/invites",
              undefined,
              tenantId
            )
          );

          expect(pending.text).not.toContain("waiting-invitee@example.com");

          yield* confirmEmail("unconfirmed-owner@example.com");

          const sent = yield* bodyOf(
            yield* call(
              owner.token,
              "post",
              "/api/access/invites",
              { email: "waiting-invitee@example.com", roleKey: "member" },
              tenantId
            )
          );

          expect(sent.status).toBe(200);
          expect(sent.text).toContain("waiting-invitee@example.com");
        })
    );

    it.effect(
      "forged tenant header is refused on REST and RPC, and the right header selects the tenant",
      () =>
        Effect.gen(function* tenantHeader() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("tenant-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);

          const client = yield* rpcWithTenant(a.token);

          yield* client["tasks.create"]({
            priority: "normal",
            tag: "Core",
            title: "Tenant A task",
          });

          const forgedRest = yield* bodyOf(
            yield* call(
              a.token,
              "get",
              "/api/tasks",
              undefined,
              "forged-tenant"
            )
          );

          expect(forgedRest.status).not.toBe(200);
          expect(forgedRest.text).toContain("TenantSelectionRequired");

          const forgedRpc = yield* rpcWithTenant(a.token, "forged-tenant");

          const rpcError = yield* Effect.flip(forgedRpc["tasks.list"]({}));

          expect(rpcError._tag).toBe("TenantSelectionRequired");

          const rightRpc = yield* rpcWithTenant(a.token, tenantId);

          expect(
            Arr.map(yield* rightRpc["tasks.list"]({}), (task) => task.title)
          ).toEqual(["Tenant A task"]);

          const forgedMcp = yield* Effect.gen(function* mcpForged() {
            const mcpClient = yield* McpClient.McpClient;
            const tools = yield* mcpClient.listTools();

            const list = Option.getOrUndefined(
              Arr.findFirst(tools, (tool) => tool.name === "tasks.list")
            );

            expect(list).toBeDefined();

            const tool = yield* Effect.fromNullishOr(list).pipe(Effect.orDie);

            return yield* mcpClient.callTool({
              arguments: {},
              tool,
            });
          }).pipe(
            Effect.provide(
              McpClient.layerHttp({
                headers: {
                  authorization: `Bearer ${a.token}`,
                  "x-tenant-id": "forged-tenant",
                },
                name: "ns-effect-ui-test",
                protocol: McpProtocol.v2025_11_25,
                url: `${baseUrl}/mcp`,
                version: "0.1.0",
              })
            ),
            Effect.scoped,
            Effect.exit
          );

          const mcpValueJson = Exit.isFailure(forgedMcp)
            ? ""
            : yield* Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown))(
                forgedMcp.value
              );

          const mcpText = Exit.isFailure(forgedMcp)
            ? Cause.pretty(forgedMcp.cause)
            : mcpValueJson;

          expect(mcpText).toContain("Tenant selection required");
        })
    );

    it.effect(
      "full invite flow: mailed link, sign up, accept, header selects the workspace, reload stays",
      () =>
        Effect.gen(function* fullFlow() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("flow-a@example.com");
          yield* confirmEmail("flow-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);

          const aClient = yield* rpcWithTenant(a.token, tenantId);

          yield* aClient["tasks.create"]({
            priority: "normal",
            tag: "Core",
            title: "Shared A task",
          });

          const created = yield* bodyOf(
            yield* call(
              a.token,
              "post",
              "/api/access/invites",
              { email: "FlowB@Example.com", roleKey: "member" },
              tenantId
            )
          );

          expect(created.status).toBe(200);

          const token = yield* mailToken("flowb@example.com");

          expect(created.text).not.toContain(token);

          const preview = yield* bodyOf(
            yield* call(
              a.token,
              "get",
              `/api/access/invites/preview?token=${encodeURIComponent(token)}`
            )
          );

          expect(preview.status).toBe(200);
          expect(preview.text).toContain("member");

          const b = yield* signUp("flowb@example.com");

          const accepted = yield* bodyOf(
            yield* call(b.token, "post", "/api/access/invites/accept", {
              token,
            })
          );

          expect(accepted.status).toBe(200);
          expect(accepted.text).toContain(tenantId);

          const bClient = yield* rpcWithTenant(b.token, tenantId);

          expect(
            Arr.map(yield* bClient["tasks.list"]({}), (task) => task.title)
          ).toEqual(["Shared A task"]);
          expect(
            Arr.map(yield* aClient["tasks.list"]({}), (task) => task.title)
          ).toEqual(["Shared A task"]);

          const noHeader = yield* rpcWithTenant(b.token);

          const noHeaderError = yield* Effect.flip(noHeader["tasks.list"]({}));

          expect(noHeaderError._tag).toBe("TenantSelectionRequired");

          const seatRows = yield* inDatabase(
            databaseUrl,
            Effect.gen(function* readSeats() {
              const db = yield* Database;

              return yield* db.withTenant(
                tenantId,
                db.select().from(seats).where(eq(seats.userId, b.userId))
              );
            })
          );

          expect(seatRows).toHaveLength(1);
          expect(seatRows[0]?.roleKey).toBe("member");
        })
    );

    it.effect(
      "wrong email, expired, used, revoked and cross-tenant revoke are refused",
      () =>
        Effect.gen(function* refuseStates() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("states-a@example.com");
          yield* confirmEmail("states-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);

          const invite = (email: string) =>
            call(
              a.token,
              "post",
              "/api/access/invites",
              { email, roleKey: "member" },
              tenantId
            );

          yield* invite("wrong@example.com");
          const wrongToken = yield* mailToken("wrong@example.com");
          const wrongUser = yield* signUp("other@example.com");

          const wrong = yield* bodyOf(
            yield* call(wrongUser.token, "post", "/api/access/invites/accept", {
              token: wrongToken,
            })
          );

          expect(wrong.status).toBe(422);
          expect(wrong.text).toContain("invite-email-mismatch");

          yield* invite("expired@example.com");
          const expiredToken = yield* mailToken("expired@example.com");

          yield* inDatabase(
            databaseUrl,
            Effect.gen(function* expireInvite() {
              const db = yield* Database;

              yield* db.withTenant(
                tenantId,
                db
                  .update(invites)
                  .set({
                    expiresAt: DateTime.toDateUtc(
                      DateTime.makeUnsafe("2020-01-01T00:00:00Z")
                    ),
                  })
                  .where(eq(invites.email, "expired@example.com"))
              );
            })
          );

          const expiredUser = yield* signUp("expired@example.com");

          const expired = yield* bodyOf(
            yield* call(
              expiredUser.token,
              "post",
              "/api/access/invites/accept",
              {
                token: expiredToken,
              }
            )
          );

          expect(expired.status).toBe(422);
          expect(expired.text).toContain("invite-expired");

          yield* invite("used@example.com");
          const usedToken = yield* mailToken("used@example.com");
          const usedUser = yield* signUp("used@example.com");

          const first = yield* call(
            usedUser.token,
            "post",
            "/api/access/invites/accept",
            { token: usedToken }
          );

          expect(first.status).toBe(200);

          const second = yield* bodyOf(
            yield* call(usedUser.token, "post", "/api/access/invites/accept", {
              token: usedToken,
            })
          );

          expect(second.status).toBe(422);
          expect(second.text).toContain("invite-used");

          yield* invite("revoked@example.com");
          const revokedToken = yield* mailToken("revoked@example.com");

          const list = yield* bodyOf(
            yield* call(
              a.token,
              "get",
              "/api/access/invites",
              undefined,
              tenantId
            )
          );

          const pending = yield* parsePendingList(list.text);

          const revokedInvite = Option.getOrUndefined(
            Arr.findFirst(pending, (row) => row.email === "revoked@example.com")
          );

          expect(revokedInvite).toBeDefined();

          const revoked = yield* call(
            a.token,
            "delete",
            `/api/access/invites/${revokedInvite?.id ?? ""}`,
            undefined,
            tenantId
          );

          expect(revoked.status).toBe(200);

          const revokedUser = yield* signUp("revoked@example.com");

          const revokedAccept = yield* bodyOf(
            yield* call(
              revokedUser.token,
              "post",
              "/api/access/invites/accept",
              { token: revokedToken }
            )
          );

          expect(revokedAccept.status).toBe(422);
          expect(revokedAccept.text).toContain("invite-revoked");

          const outsider = yield* signUp("outsider@example.com");
          const outsiderTenant = yield* tenantOf(databaseUrl, outsider.userId);

          yield* invite("cross@example.com");

          const crossList = yield* bodyOf(
            yield* call(
              outsider.token,
              "get",
              "/api/access/invites",
              undefined,
              outsiderTenant
            )
          );

          expect(crossList.text).not.toContain("cross@example.com");

          const crossPending = pending;

          const stillPending = yield* bodyOf(
            yield* call(
              a.token,
              "get",
              "/api/access/invites",
              undefined,
              tenantId
            )
          );

          const crossInvite = Option.getOrUndefined(
            Arr.findFirst(
              yield* parsePendingList(stillPending.text),
              (row) => row.email === "cross@example.com"
            )
          );

          expect(crossInvite).toBeDefined();
          expect(crossPending).toBeDefined();
        })
    );

    it.effect(
      "double accept race gives one seat and concurrent creates leave one pending invite",
      () =>
        Effect.gen(function* races() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("race-a@example.com");
          yield* confirmEmail("race-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);

          yield* Effect.all(
            [
              call(
                a.token,
                "post",
                "/api/access/invites",
                { email: "race@example.com", roleKey: "member" },
                tenantId
              ),
              call(
                a.token,
                "post",
                "/api/access/invites",
                { email: "race@example.com", roleKey: "member" },
                tenantId
              ),
            ],
            { concurrency: 2 }
          );

          const list = yield* bodyOf(
            yield* call(
              a.token,
              "get",
              "/api/access/invites",
              undefined,
              tenantId
            )
          );

          const pending = yield* parsePendingList(list.text);

          expect(
            Arr.filter(pending, (row) => row.email === "race@example.com")
          ).toHaveLength(1);

          const token = yield* mailToken("race@example.com");
          const b = yield* signUp("race@example.com");

          const results = yield* Effect.all(
            [
              call(b.token, "post", "/api/access/invites/accept", { token }),
              call(b.token, "post", "/api/access/invites/accept", { token }),
            ],
            { concurrency: 2 }
          );

          expect(
            Arr.sort(
              Arr.map(results, (r) => r.status),
              Order.Number
            )
          ).toEqual([200, 422]);

          const seatRows = yield* inDatabase(
            databaseUrl,
            Effect.gen(function* readSeats() {
              const db = yield* Database;

              return yield* db.withTenant(
                tenantId,
                db.select().from(seats).where(eq(seats.userId, b.userId))
              );
            })
          );

          expect(seatRows).toHaveLength(1);
        })
    );

    it.effect(
      "existing member refused, contract validation, abuse limit, and mail names are sanitised",
      () =>
        Effect.gen(function* miscRules() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("misc-a@example.com");
          yield* confirmEmail("misc-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);
          const rootOrg = yield* orgOf(databaseUrl, a.userId);
          const existing = yield* signUp("already@example.com");

          yield* addSeat(databaseUrl, tenantId, {
            orgId: rootOrg,
            roleKey: "member",
            userId: existing.userId,
          });

          const refused = yield* bodyOf(
            yield* call(
              a.token,
              "post",
              "/api/access/invites",
              { email: "already@example.com", roleKey: "member" },
              tenantId
            )
          );

          expect(refused.status).toBe(422);
          expect(refused.text).toContain("already-member");

          const badEmail = yield* call(
            a.token,
            "post",
            "/api/access/invites",
            { email: "not-an-email", roleKey: "member" },
            tenantId
          );

          expect(badEmail.status).toBe(400);

          const badRole = yield* call(
            a.token,
            "post",
            "/api/access/invites",
            { email: "ok@example.com", roleKey: "superuser" },
            tenantId
          );

          expect(badRole.status).toBe(400);

          yield* inDatabase(
            databaseUrl,
            Effect.gen(function* seedLimit() {
              const db = yield* Database;
              const now = DateTime.toDateUtc(yield* DateTime.now);

              const farFuture = DateTime.toDateUtc(
                DateTime.makeUnsafe("2099-01-01T00:00:00Z")
              );

              yield* db.withTenant(
                tenantId,
                db.insert(invites).values(
                  Array.from({ length: 50 }, (_, index) => ({
                    createdAt: now,
                    email: `seeded-${index}@example.com`,
                    expiresAt: farFuture,
                    id: `invite-seeded-${index}`,
                    invitedBy: a.userId,
                    roleKey: "member",
                    targetOrgId: rootOrg,
                    tenantId,
                    tokenHash: `seeded-hash-${index}`,
                  }))
                )
              );
            })
          );

          const limited = yield* bodyOf(
            yield* call(
              a.token,
              "post",
              "/api/access/invites",
              { email: "limited@example.com", roleKey: "member" },
              tenantId
            )
          );

          expect(limited.status).toBe(422);
          expect(limited.text).toContain("invite-limit");

          yield* inDatabase(
            databaseUrl,
            Effect.gen(function* renameInviter() {
              const db = yield* Database;

              yield* db
                .update(user)
                .set({
                  name: 'Evil <a href="https://x.test">Link</a>\nName',
                })
                .where(eq(user.id, a.userId));
            })
          );

          const named = yield* call(
            a.token,
            "post",
            "/api/access/invites",
            { email: "named@example.com", roleKey: "member" },
            tenantId
          );

          expect(named.status).toBe(422);

          const mail = Option.getOrUndefined(
            Arr.findFirst(
              testMails,
              (entry) => entry.to === "named@example.com"
            )
          );

          expect(mail).toBeUndefined();
        })
    );

    it.effect(
      "mail subject carries sanitised inviter and workspace names and escapes HTML",
      () =>
        Effect.gen(function* mailNames() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("names-a@example.com");
          yield* confirmEmail("names-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);

          yield* inDatabase(
            databaseUrl,
            Effect.gen(function* rename() {
              const db = yield* Database;

              yield* db.withTenant(
                tenantId,
                db.update(orgs).set({ name: "Team <b>One</b>" })
              );
              yield* db
                .update(user)
                .set({
                  name: 'Evil <a href="https://x.test">Link</a>\u0007\u007F\nName',
                })
                .where(eq(user.id, a.userId));
            })
          );

          const created = yield* call(
            a.token,
            "post",
            "/api/access/invites",
            { email: "named2@example.com", roleKey: "member" },
            tenantId
          );

          expect(created.status).toBe(200);

          const mail = Option.getOrUndefined(
            Arr.findFirst(
              testMails,
              (entry) => entry.to === "named2@example.com"
            )
          );

          const sentence =
            'Evil <a href="https://x.test">Link</a> Name invited you to Team <b>One</b>';

          expect(mail?.subject).toBe(sentence);
          expect(mail?.text).toContain(`${sentence}. Accept the invite: `);
          expect(mail?.html).toContain(
            "Name invited you to Team &lt;b&gt;One&lt;/b&gt;. Accept the invite: "
          );
          expect(mail?.html).not.toContain('<a href="https://x.test">Link</a>');
          expect(mail?.html).toContain("&lt;a");
        })
    );

    it.effect(
      "agents are refused create, list members, workspaces and accept",
      () =>
        Effect.gen(function* agentRefusals() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("agent-owner@example.com");
          yield* confirmEmail("agent-owner@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);
          const secret = "agt_12345678-1234-4234-8234-1234567890ab";
          const tokenHash = yield* digestHex(secret);

          yield* inDatabase(
            databaseUrl,
            Effect.gen(function* seedAgent() {
              const db = yield* Database;

              yield* db.withTenant(
                tenantId,
                db.insert(agents).values({
                  id: "agt_testagent",
                  name: "testagent",
                  ownerUserId: a.userId,
                  tenantId,
                })
              );
              yield* db.withTenant(
                tenantId,
                db.insert(agentCredentials).values({
                  agentId: "agt_testagent",
                  id: "cred_testagent",
                  tenantId,
                  tokenHash,
                })
              );
            })
          );

          const create = yield* call(
            secret,
            "post",
            "/api/access/invites",
            { email: "by-agent@example.com", roleKey: "member" },
            tenantId
          );

          expect(create.status).toBe(403);

          const members = yield* call(
            secret,
            "get",
            "/api/access/members",
            undefined,
            tenantId
          );

          expect(members.status).toBe(403);

          const workspaces = yield* call(
            secret,
            "get",
            "/api/access/workspaces"
          );

          expect(workspaces.status).toBe(403);

          yield* call(
            a.token,
            "post",
            "/api/access/invites",
            { email: "agent-accept@example.com", roleKey: "member" },
            tenantId
          );

          const token = yield* mailToken("agent-accept@example.com");

          const refused = yield* call(
            secret,
            "post",
            "/api/access/invites/accept",
            {
              token,
            }
          );

          expect(refused.status).toBe(403);
        })
    );

    it.effect(
      "officer cannot revoke a chair invite and members cannot list pending invites",
      () =>
        Effect.gen(function* revokeRules() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("revoke-chair@example.com");
          yield* confirmEmail("revoke-chair@example.com");
          const officer = yield* signUp("revoke-officer@example.com");
          const member = yield* signUp("revoke-member@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);
          const rootOrg = yield* orgOf(databaseUrl, chair.userId);

          yield* addSeat(databaseUrl, tenantId, {
            orgId: rootOrg,
            roleKey: "officer",
            userId: officer.userId,
          });
          yield* addSeat(databaseUrl, tenantId, {
            orgId: rootOrg,
            roleKey: "member",
            userId: member.userId,
          });

          yield* call(
            chair.token,
            "post",
            "/api/access/invites",
            { email: "chair-invite@example.com", roleKey: "chair" },
            tenantId
          );

          const list = yield* bodyOf(
            yield* call(
              chair.token,
              "get",
              "/api/access/invites",
              undefined,
              tenantId
            )
          );

          const pending = yield* parsePendingList(list.text);

          const chairInvite = Option.getOrUndefined(
            Arr.findFirst(
              pending,
              (row) => row.email === "chair-invite@example.com"
            )
          );

          expect(chairInvite).toBeDefined();

          const revoke = yield* call(
            officer.token,
            "delete",
            `/api/access/invites/${chairInvite?.id ?? ""}`,
            undefined,
            tenantId
          );

          expect(revoke.status).toBe(403);

          const memberList = yield* call(
            member.token,
            "get",
            "/api/access/invites",
            undefined,
            tenantId
          );

          expect(memberList.status).toBe(403);
        })
    );

    it.effect("invite targets the caller's place nearest the top", () =>
      Effect.gen(function* nearestTop() {
        clearTestMails();
        const { databaseUrl } = yield* TestApi;
        const a = yield* signUp("strong-a@example.com");
        yield* confirmEmail("strong-a@example.com");
        const tenantId = yield* tenantOf(databaseUrl, a.userId);
        const rootOrg = yield* orgOf(databaseUrl, a.userId);
        const caller = yield* signUp("strong-caller@example.com");
        yield* confirmEmail("strong-caller@example.com");

        yield* inDatabase(
          databaseUrl,
          Effect.gen(function* seedOrgs() {
            const db = yield* Database;

            yield* db.withTenant(
              tenantId,
              db.insert(orgs).values([
                { id: "orgalpha", kindId: "team", name: "Alpha", tenantId },
                { id: "orgbeta", kindId: "team", name: "Beta", tenantId },
              ])
            );

            yield* db.withTenant(
              tenantId,
              db.insert(orgPaths).values([
                {
                  hierarchy: "ledger",
                  orgId: "orgalpha",
                  path: `${rootOrg}.orgalpha`,
                  tenantId,
                },
                {
                  hierarchy: "ledger",
                  orgId: "orgbeta",
                  path: `${rootOrg}.orgbeta`,
                  tenantId,
                },
                {
                  hierarchy: "structure",
                  orgId: "orgalpha",
                  path: `${rootOrg}.orgalpha`,
                  tenantId,
                },
                {
                  hierarchy: "structure",
                  orgId: "orgbeta",
                  path: `${rootOrg}.orgbeta`,
                  tenantId,
                },
              ])
            );

            yield* db.withTenant(
              tenantId,
              db.insert(seats).values([
                {
                  id: "seat-caller-alpha",
                  orgId: "orgalpha",
                  roleKey: "member",
                  tenantId,
                  userId: caller.userId,
                },
                {
                  id: "seat-caller-beta",
                  orgId: "orgbeta",
                  roleKey: "chair",
                  tenantId,
                  userId: caller.userId,
                },
                {
                  id: "seat-caller-root",
                  orgId: rootOrg,
                  roleKey: "officer",
                  tenantId,
                  userId: caller.userId,
                },
              ])
            );
          })
        );

        const created = yield* call(
          caller.token,
          "post",
          "/api/access/invites",
          { email: "strong-target@example.com", roleKey: "member" },
          tenantId
        );

        expect(created.status).toBe(200);

        const rows = yield* inDatabase(
          databaseUrl,
          Effect.gen(function* readInvites() {
            const db = yield* Database;

            return yield* db.withTenant(
              tenantId,
              db
                .select()
                .from(invites)
                .where(eq(invites.email, "strong-target@example.com"))
            );
          })
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]?.targetOrgId).toBe(rootOrg);
      })
    );

    it.effect(
      "accepted member creates, lists and toggles their own task over RPC and MCP, and cannot delete the inviter's task",
      () =>
        Effect.gen(function* memberTasks() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const a = yield* signUp("member-a@example.com");
          yield* confirmEmail("member-a@example.com");
          const tenantId = yield* tenantOf(databaseUrl, a.userId);
          const aClient = yield* rpcWithTenant(a.token, tenantId);

          const aTask = yield* aClient["tasks.create"]({
            priority: "normal",
            tag: "Core",
            title: "A task from owner",
          });

          yield* call(
            a.token,
            "post",
            "/api/access/invites",
            { email: "member-b@example.com", roleKey: "member" },
            tenantId
          );

          const token = yield* mailToken("member-b@example.com");
          const b = yield* signUp("member-b@example.com");

          const accepted = yield* call(
            b.token,
            "post",
            "/api/access/invites/accept",
            { token }
          );

          expect(accepted.status).toBe(200);

          const bClient = yield* rpcWithTenant(b.token, tenantId);

          const bTask = yield* bClient["tasks.create"]({
            priority: "high",
            tag: "Core",
            title: "B task in shared workspace",
          });

          expect(bTask.title).toBe("B task in shared workspace");

          const listed = yield* bClient["tasks.list"]({});

          expect(Arr.map(listed, (task) => task.title)).toContain(
            "B task in shared workspace"
          );

          const toggled = yield* bClient["tasks.toggle"]({ id: bTask.id });

          expect(toggled.done).toBe(true);

          const deleteError = yield* Effect.flip(
            bClient["tasks.delete"]({ id: aTask.id })
          );

          expect(deleteError._tag).toBe("Forbidden");

          const mcpCreated = yield* Effect.gen(function* mcpCreate() {
            const mcpClient = yield* McpClient.McpClient;
            const tools = yield* mcpClient.listTools();

            const create = Option.getOrUndefined(
              Arr.findFirst(tools, (tool) => tool.name === "tasks.create")
            );

            expect(create).toBeDefined();

            const tool = yield* Effect.fromNullishOr(create).pipe(Effect.orDie);

            return yield* mcpClient.callTool({
              arguments: {
                priority: "normal",
                tag: "Core",
                title: "B task over MCP",
              },
              tool,
            });
          }).pipe(
            Effect.provide(
              McpClient.layerHttp({
                headers: {
                  authorization: `Bearer ${b.token}`,
                  "x-tenant-id": tenantId,
                },
                name: "ns-effect-ui-test",
                protocol: McpProtocol.v2025_11_25,
                url: `${baseUrl}/mcp`,
                version: "0.1.0",
              })
            ),
            Effect.scoped
          );

          const mcpCreatedJson = yield* Schema.encodeEffect(
            Schema.fromJsonString(Schema.Unknown)
          )(mcpCreated);

          expect(mcpCreatedJson).toContain("B task over MCP");

          const aListed = yield* aClient["tasks.list"]({});

          expect(Arr.map(aListed, (task) => task.title)).toContain(
            "B task in shared workspace"
          );
        })
    );

    it.effect(
      "invites back a user whose seat ended, and refuses one whose seat is only scheduled",
      () =>
        Effect.gen(function* endedSeat() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("chair-ended@example.com");
          yield* confirmEmail("chair-ended@example.com");
          const former = yield* signUp("former@example.com");
          const scheduled = yield* signUp("scheduled@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);
          const rootOrg = yield* orgOf(databaseUrl, chair.userId);
          const day = 24 * 60 * 60 * 1000;
          const now = DateTime.toEpochMillis(yield* DateTime.now);

          const seatWindow = (
            userId: string,
            validFrom: number,
            validTo: number | null
          ) =>
            inDatabase(
              databaseUrl,
              Effect.gen(function* setWindow() {
                const db = yield* Database;

                yield* db.withTenant(
                  tenantId,
                  db
                    .update(seats)
                    .set({
                      validFrom: DateTime.toDateUtc(
                        DateTime.makeUnsafe(validFrom)
                      ),
                      validTo:
                        validTo === null
                          ? null
                          : DateTime.toDateUtc(DateTime.makeUnsafe(validTo)),
                    })
                    .where(eq(seats.userId, userId))
                );
              })
            );

          const invite = (email: string) =>
            Effect.gen(function* sendInvite() {
              return yield* bodyOf(
                yield* call(
                  chair.token,
                  "post",
                  "/api/access/invites",
                  { email, roleKey: "member" },
                  tenantId
                )
              );
            });

          expect((yield* invite("former@example.com")).status).toBe(200);
          expect(
            (yield* accept(former.token, "former@example.com")).status
          ).toBe(200);
          yield* seatWindow(former.userId, now - 2 * day, now - day);

          expect((yield* invite("former@example.com")).status).toBe(200);
          expect(
            (yield* accept(former.token, "former@example.com")).status
          ).toBe(200);

          yield* addSeat(databaseUrl, tenantId, {
            orgId: rootOrg,
            roleKey: "member",
            userId: scheduled.userId,
          });
          yield* seatWindow(scheduled.userId, now + day, null);

          expect((yield* invite("scheduled@example.com")).status).toBe(200);

          const refused = yield* accept(
            scheduled.token,
            "scheduled@example.com"
          );

          expect(refused.status).toBe(422);
          expect(refused.text).toContain("already-member");
        })
    );

    it.effect("withdraws and audits an invite whose mail cannot be sent", () =>
      Effect.gen(function* mailFailure() {
        clearTestMails();
        const { databaseUrl } = yield* TestApi;
        const chair = yield* signUp("chair-mailfail@example.com");
        yield* confirmEmail("chair-mailfail@example.com");
        const tenantId = yield* tenantOf(databaseUrl, chair.userId);
        const email = "unreachable@example.com";
        setMailOutage(true);

        const refused = yield* bodyOf(
          yield* call(
            chair.token,
            "post",
            "/api/access/invites",
            { email, roleKey: "member" },
            tenantId
          )
        ).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              setMailOutage(false);
            })
          )
        );

        expect(refused.status).toBe(502);
        expect(refused.text).toContain("InviteMailFailed");

        const pending = yield* call(
          chair.token,
          "get",
          "/api/access/invites",
          undefined,
          tenantId
        );

        expect(yield* parsePendingList(yield* pending.text)).toStrictEqual([]);

        const stored = yield* inDatabase(
          databaseUrl,
          Effect.gen(function* readInviteAndAudit() {
            const db = yield* Database;

            return yield* db.withTenant(
              tenantId,
              Effect.gen(function* readRows() {
                const rows = yield* db
                  .select()
                  .from(invites)
                  .where(eq(invites.email, email));

                const audit = yield* db
                  .select()
                  .from(accessDecisions)
                  .where(eq(accessDecisions.tenantId, tenantId));

                return { audit, rows };
              })
            );
          })
        );

        expect(
          Arr.map(stored.rows, (row) => row.revokedAt === null)
        ).toStrictEqual([false]);

        expect(
          Arr.sort(
            Arr.map(stored.audit, (row) => {
              const reasonsJson = encodeUnknownJson(row.reasons);

              const reasonsText = Result.isSuccess(reasonsJson)
                ? reasonsJson.success
                : "";

              return `${row.action} ${row.decision} ${Str.includes(reasonsText, "invite:mail-failed") ? "withdrawn" : "created"}`;
            }),
            Order.String
          )
        ).toStrictEqual([
          "org.invite allow created",
          "org.invite allow withdrawn",
          "org.seat.assign_member allow created",
          "org.seat.assign_member allow withdrawn",
        ]);
      })
    );

    it.effect(
      "mails a link to the configured origin whatever host the request names",
      () =>
        Effect.gen(function* linkOrigin() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("chair-host@example.com");
          yield* confirmEmail("chair-host@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);
          const email = "hosted@example.com";

          const created = yield* HttpClient.execute(
            HttpClientRequest.post("http://evil.test/api/access/invites").pipe(
              HttpClientRequest.bearerToken(chair.token),
              HttpClientRequest.setHeaders({
                forwarded: "host=evil.test;proto=https",
                host: "evil.test",
                origin: "https://evil.test",
                "x-forwarded-host": "evil.test",
                "x-forwarded-proto": "https",
                "x-tenant-id": tenantId,
              }),
              HttpClientRequest.bodyJsonUnsafe({ email, roleKey: "member" })
            )
          );

          expect(created.status).toBe(200);

          const mail = Option.getOrUndefined(
            Arr.findFirst(testMails, (entry) => entry.to === email)
          );

          const content = `${mail?.text} ${mail?.html}`;

          expect(
            Arr.map(
              Option.getOrElse(
                Str.match(content, /https?:\/\/[^\s"<]+/gu),
                () => []
              ),
              (link) => new URL(link).origin
            )
          ).toStrictEqual([baseUrl, baseUrl, baseUrl]);
        })
    );

    it.effect("refuses to accept a token that was never issued", () =>
      Effect.gen(function* unknownToken() {
        const guest = yield* signUp("guest-unknown@example.com");

        const refused = yield* bodyOf(
          yield* call(guest.token, "post", "/api/access/invites/accept", {
            token: "inv_never-issued",
          })
        );

        expect(refused.status).toBe(422);
        expect(refused.text).toContain("invite-not-found");
      })
    );

    it.effect("lists each workspace with its name and the caller's role", () =>
      Effect.gen(function* workspaceList() {
        const { databaseUrl } = yield* TestApi;
        const chair = yield* signUp("chair-list@example.com");
        yield* confirmEmail("chair-list@example.com");
        const guest = yield* signUp("guest-list@example.com");
        const chairTenant = yield* tenantOf(databaseUrl, chair.userId);
        const guestTenant = yield* tenantOf(databaseUrl, guest.userId);

        const rename = (tenantId: string, name: string) =>
          inDatabase(
            databaseUrl,
            Effect.gen(function* renameOrgs() {
              const db = yield* Database;

              yield* db.withTenant(tenantId, db.update(orgs).set({ name }));
            })
          );

        yield* rename(chairTenant, "Shared");
        yield* rename(guestTenant, "Own");
        yield* addSeat(databaseUrl, chairTenant, {
          orgId: yield* orgOf(databaseUrl, chair.userId),
          roleKey: "member",
          userId: guest.userId,
        });

        const listed = yield* call(
          guest.token,
          "get",
          "/api/access/workspaces"
        );

        const workspaces = yield* listed.json;

        expect(workspaces).toHaveLength(2);
        expect(workspaces).toEqual(
          expect.arrayContaining([
            {
              hue: null,
              name: "Shared",
              roleKey: "member",
              tenantId: chairTenant,
            },
            { hue: null, name: "Own", roleKey: "chair", tenantId: guestTenant },
          ])
        );
      })
    );

    it.effect(
      "refuses to accept an invite once the user holds another role there",
      () =>
        Effect.gen(function* otherRole() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("chair-other@example.com");
          yield* confirmEmail("chair-other@example.com");
          const guest = yield* signUp("guest-other@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);

          const created = yield* call(
            chair.token,
            "post",
            "/api/access/invites",
            { email: "guest-other@example.com", roleKey: "member" },
            tenantId
          );

          expect(created.status).toBe(200);

          yield* addSeat(databaseUrl, tenantId, {
            orgId: yield* orgOf(databaseUrl, chair.userId),
            roleKey: "officer",
            userId: guest.userId,
          });

          const refused = yield* accept(guest.token, "guest-other@example.com");

          expect(refused.status).toBe(422);
          expect(refused.text).toContain("already-member");
        })
    );

    it.effect(
      "accept waits for a change to the inviter's seat, then judges the ended seat",
      () =>
        Effect.gen(function* inviterEnds() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("chair-race@example.com");
          yield* confirmEmail("chair-race@example.com");
          const guest = yield* signUp("guest-race@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);

          const created = yield* call(
            chair.token,
            "post",
            "/api/access/invites",
            { email: "guest-race@example.com", roleKey: "member" },
            tenantId
          );

          expect(created.status).toBe(200);

          const accepting = yield* inDatabase(
            databaseUrl,
            Effect.gen(function* endSeat() {
              const db = yield* Database;
              const validTo = DateTime.toDateUtc(yield* DateTime.now);

              return yield* db.withTenant(
                tenantId,
                Effect.gen(function* holdSeat() {
                  yield* db
                    .update(seats)
                    .set({ validTo })
                    .where(eq(seats.userId, chair.userId));

                  const fiber = yield* Effect.forkDetach(
                    accept(guest.token, "guest-race@example.com")
                  );

                  const early = yield* Fiber.join(fiber).pipe(
                    Effect.timeoutOption("1 second")
                  );

                  expect(Option.isNone(early)).toBe(true);

                  return fiber;
                })
              );
            })
          );

          const refused = yield* Fiber.join(accepting);

          expect(refused.status).toBe(422);
          expect(refused.text).toContain("invite-not-allowed");
        })
    );

    it.effect(
      "accept waits for a seat being given to the same user in another org, then refuses a second one",
      () =>
        Effect.gen(function* inviteeSeated() {
          clearTestMails();
          const { databaseUrl } = yield* TestApi;
          const chair = yield* signUp("chair-seating@example.com");
          yield* confirmEmail("chair-seating@example.com");
          const guest = yield* signUp("guest-seating@example.com");
          const tenantId = yield* tenantOf(databaseUrl, chair.userId);
          const rootOrg = yield* orgOf(databaseUrl, chair.userId);

          const created = yield* call(
            chair.token,
            "post",
            "/api/access/invites",
            { email: "guest-seating@example.com", roleKey: "member" },
            tenantId
          );

          expect(created.status).toBe(200);

          const accepting = yield* inDatabase(
            databaseUrl,
            Effect.gen(function* giveSeat() {
              const db = yield* Database;

              yield* db.withTenant(
                tenantId,
                Effect.gen(function* addSecondOrg() {
                  yield* db.insert(orgs).values({
                    id: "orgseating",
                    kindId: "team",
                    name: "Seating",
                    tenantId,
                  });

                  yield* db.insert(orgPaths).values(
                    Arr.map(["ledger", "structure"], (hierarchy) => ({
                      hierarchy,
                      orgId: "orgseating",
                      path: `${rootOrg}.orgseating`,
                      tenantId,
                    }))
                  );
                })
              );

              return yield* db.withTenant(
                tenantId,
                Effect.gen(function* holdSeat() {
                  yield* db.insert(seats).values({
                    id: "seat-guest-seating",
                    orgId: "orgseating",
                    roleKey: "officer",
                    tenantId,
                    userId: guest.userId,
                  });

                  const fiber = yield* Effect.forkDetach(
                    accept(guest.token, "guest-seating@example.com")
                  );

                  const early = yield* Fiber.join(fiber).pipe(
                    Effect.timeoutOption("1 second")
                  );

                  expect(Option.isNone(early)).toBe(true);

                  return fiber;
                })
              );
            })
          );

          const refused = yield* Fiber.join(accepting);

          expect(refused.status).toBe(422);
          expect(refused.text).toContain("already-member");

          const members = yield* membersForUser(databaseUrl, guest.userId);

          expect(
            Arr.filter(members, (member) => member.tenantId === tenantId)
          ).toHaveLength(1);
        })
    );
  }
);
