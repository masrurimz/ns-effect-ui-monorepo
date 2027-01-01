import { AppRpc } from "@ns-effect-ui/contracts";
import type { WaitingInviteSchema } from "@ns-effect-ui/contracts";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import { RpcServer } from "effect/rpc";

import { AccessClient, ApiBaseUrl, ApiClient } from "../api/index.ts";
import { AuthClient, SecurityClient, TokenStore } from "../auth/index.ts";
import { sampleTenantId, sampleUser, sampleWorkspace } from "./sample-data.ts";
import { sampleHandlers } from "./sample-handlers.ts";
import type { SampleScene } from "./sample-handlers.ts";
import { testApiHttp } from "./test-api.ts";

export { sampleProjectId } from "./sample-data.ts";

export { SampleSceneSchema } from "./sample-handlers.ts";

export type { SampleScene } from "./sample-handlers.ts";

const people = [
  {
    email: sampleUser.email,
    name: sampleUser.name,
    roleKey: "chair",
    userId: "test-user",
  },
  {
    email: "bima@example.com",
    name: "Bima Pratama",
    roleKey: "officer",
    userId: "u-bima",
  },
  {
    email: "sari@example.com",
    name: "Sari Wulandari",
    roleKey: "member",
    userId: "u-sari",
  },
];

const roles = ["officer", "member"];

const accessLayer = Layer.effect(
  AccessClient,
  Effect.gen(function* buildAccess() {
    const base = yield* AccessClient;

    const invites = yield* Ref.make<
      readonly (typeof WaitingInviteSchema.Type)[]
    >([]);

    return AccessClient.of({
      ...base,
      createInvite: ({ email, roleKey }) =>
        Effect.gen(function* createInvite() {
          const invite = {
            email,
            expiresAt: DateTime.add(yield* DateTime.now, { days: 7 }),
            id: `invite-${email}`,
            place: sampleWorkspace.name,
            roleKey,
          };

          yield* Ref.update(invites, Arr.prepend(invite));

          return invite;
        }),
      listPendingInvites: Ref.get(invites),
      revokeInvite: (id) =>
        Ref.update(
          invites,
          Arr.filter((invite) => invite.id !== id)
        ).pipe(Effect.as(true)),
    });
  })
).pipe(
  Layer.provide(
    AccessClient.layerTest({
      members: {
        assignableRoles: roles,
        canInvite: true,
        invitePlaces: [
          {
            assignableRoles: roles,
            name: sampleWorkspace.name,
            orgId: sampleTenantId,
          },
        ],
        members: people,
        myRoleKey: "chair",
      },
      workspaces: [sampleWorkspace],
    })
  )
);

const authLayer = Layer.effect(
  AuthClient,
  Effect.gen(function* buildAuth() {
    const base = yield* AuthClient;

    return AuthClient.of({
      ...base,
      getSessionUser: Effect.map(
        base.getSessionUser,
        Option.map((user) => ({ ...user, name: sampleUser.name }))
      ),
    });
  })
).pipe(Layer.provide(AuthClient.layerTest(sampleUser.email)));

/** Every service the app talks to a server through, answered in the page from sample data. */
export const sampleAppLayer = (options: {
  readonly scene: SampleScene;
  readonly signedIn: boolean;
}) =>
  Layer.mergeAll(
    ApiClient.layer.pipe(
      Layer.provide(
        testApiHttp({
          failRpcRequest: (body) =>
            options.scene === "error" &&
            /"tag":"(?:files|invoices|tasks|team)\.list|"tag":"money\.summary/u.test(
              body
            ),
          rpc: RpcServer.layerHttp({
            group: AppRpc,
            path: "/rpc",
            protocol: "http",
          }).pipe(Layer.provide(sampleHandlers(options.scene))),
          workspaces: [sampleWorkspace],
        })
      ),
      Layer.provide(Layer.succeed(ApiBaseUrl, "http://sample.local"))
    ),
    accessLayer,
    authLayer,
    SecurityClient.layerTest({ hasPassword: true })
  ).pipe(
    Layer.provideMerge(
      TokenStore.layerTest(
        options.signedIn ? sampleTenantId : undefined,
        options.signedIn ? `test-token-${sampleUser.email}` : undefined
      )
    )
  );
