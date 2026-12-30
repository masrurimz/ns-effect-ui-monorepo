import { Database, orgKinds, orgPaths, orgs, seats } from "@ns-effect-ui/db";
import { oracleBridge } from "@ns-effect-ui/db/testing/oracle-bridge";
import { ConfigProvider, Context, Effect, Layer, Ref, Schema } from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import {
  TestApi,
  TestApiLive,
  baseUrl,
  confirmEmail,
  signUp,
  testMails,
} from "./test-api.ts";

export interface Account {
  readonly email: string;
  readonly token: string;
  readonly userId: string;
}

const accountNames = ["chair", "member", "invitee", "stranger"] as const;

export type AccountName = (typeof accountNames)[number];

export class Accounts extends Context.Service<
  Accounts,
  Record<AccountName, Account>
>()("test/OracleAccounts") {}

const Workspaces = Context.Service<Ref.Ref<number>>("test/OracleWorkspaces");

const openAccount = Effect.fn("openAccount")(function* openAccount(
  name: AccountName
) {
  const email = `oracle-${name}@example.com`;
  const signed = yield* signUp(email);

  yield* confirmEmail(email);

  return { email, ...signed };
});

const database = Layer.unwrap(
  Effect.gen(function* fixtureDatabase() {
    const { databaseUrl } = yield* TestApi;

    return Database.layer.pipe(
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({ DATABASE_URL: databaseUrl })
        )
      )
    );
  })
);

const accounts = Layer.effect(
  Accounts,
  Effect.all({
    chair: openAccount("chair"),
    invitee: openAccount("invitee"),
    member: openAccount("member"),
    stranger: openAccount("stranger"),
  })
);

export const workspaceBridge = () =>
  oracleBridge(
    Layer.mergeAll(
      accounts,
      database,
      Layer.effect(Workspaces, Ref.make(0))
    ).pipe(Layer.provideMerge(TestApiLive))
  );

export const orgPathList = ["0", "0.1", "0.1.2", "0.3"] as const;

export interface SeatSpec {
  readonly account: AccountName;
  readonly org: number;
  readonly role: string;
}

export interface Workspace {
  readonly tenantId: string;
  readonly orgIds: readonly string[];
}

export const orgIdAt = (workspace: Workspace, org: number): string => {
  const id = workspace.orgIds[org];

  if (id === undefined) {
    throw new Error(`no org ${org}`);
  }

  return id;
};

export const addSeats = (
  workspace: Workspace,
  specs: readonly SeatSpec[],
  batch: string
) =>
  Effect.gen(function* insertSeats() {
    const db = yield* Database;
    const people = yield* Accounts;

    if (specs.length === 0) {
      return;
    }

    yield* db.withTenant(
      workspace.tenantId,
      db.insert(seats).values(
        Arr.map(specs, (spec, index) => ({
          id: `${workspace.tenantId}-${batch}-${index}`,
          orgId: orgIdAt(workspace, spec.org),
          roleKey: spec.role,
          tenantId: workspace.tenantId,
          userId: people[spec.account].userId,
        }))
      )
    );
  });

export const openWorkspace = (specs: readonly SeatSpec[]) =>
  Effect.gen(function* seedWorkspace() {
    const db = yield* Database;
    const sequence = yield* Ref.updateAndGet(yield* Workspaces, Num.increment);
    const tenantId = `w${sequence}w`;

    const workspace: Workspace = {
      orgIds: [tenantId, `${tenantId}1`, `${tenantId}2`, `${tenantId}3`],
      tenantId,
    };

    yield* db.withTenant(
      tenantId,
      Effect.gen(function* seedOrgTree() {
        yield* db
          .insert(orgKinds)
          .values([{ baseKind: "team", id: "team", tenantId }]);
        yield* db.insert(orgs).values(
          Arr.map(workspace.orgIds, (id) => ({
            id,
            kindId: "team",
            name: `team ${id}`,
            tenantId,
          }))
        );
        yield* db.insert(orgPaths).values(
          Arr.flatMap(["ledger", "structure"], (hierarchy) =>
            Arr.map(orgPathList, (path, org) => ({
              hierarchy,
              orgId: orgIdAt(workspace, org),
              path: Arr.join(
                Arr.map(Str.split(path, "."), (segment) =>
                  orgIdAt(workspace, Number(segment))
                ),
                "."
              ),
              tenantId,
            }))
          )
        );
      })
    );
    yield* addSeats(workspace, specs, "seed");

    return workspace;
  });

const ProblemSchema = Schema.Struct({
  reason: Schema.optional(Schema.String),
});

export const call = (input: {
  readonly by?: AccountName;
  readonly method: "DELETE" | "GET" | "POST";
  readonly path: string;
  readonly payload?: Readonly<Record<string, string>>;
  readonly tenantId?: string;
}) =>
  Effect.gen(function* runCall() {
    const people = yield* Accounts;

    let request = HttpClientRequest.make(input.method)(
      `${baseUrl}${input.path}`
    );

    if (input.by !== undefined) {
      request = HttpClientRequest.bearerToken(people[input.by].token)(request);
    }

    if (input.tenantId !== undefined) {
      request = HttpClientRequest.setHeader(
        request,
        "x-tenant-id",
        input.tenantId
      );
    }

    if (input.payload !== undefined) {
      request = HttpClientRequest.bodyJsonUnsafe(input.payload)(request);
    }

    const response = yield* HttpClient.execute(request);
    const text = yield* response.text;

    if (response.status === 200) {
      return { outcome: "200", text };
    }

    const problem = yield* Schema.decodeEffect(
      Schema.fromJsonString(ProblemSchema)
    )(text).pipe(Effect.orElseSucceed(() => ({ reason: undefined })));

    return {
      outcome:
        problem.reason === undefined
          ? `${response.status}`
          : `${response.status} ${problem.reason}`,
      text,
    };
  });

export const decodeBody = <S extends Schema.Constraint>(
  schema: S,
  text: string
) => Schema.decodeEffect(Schema.fromJsonString(schema))(text);

export const inviteToken = (email: string): string => {
  const mail = Option.getOrUndefined(
    Arr.findLast(testMails, (entry) => entry.to === email)
  );

  const token = /token=(?<token>[^&\s"<]+)/u.exec(mail?.text ?? "")?.groups
    ?.token;

  if (token === undefined) {
    throw new Error(`no invite mail for ${email}`);
  }

  return token;
};
