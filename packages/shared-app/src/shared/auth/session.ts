import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { TokenStore } from "./token-store.ts";
import { UserScopedTag } from "./user-scoped-tag.ts";

export const SessionUserSchema = Schema.Struct({
  email: Schema.String,
  emailVerified: Schema.Boolean,
  name: Schema.String,
});

export class SessionQuery extends Query.Service<SessionQuery>()("app/Session", {
  args: {},
  error: Schema.Never,
  staleTime: "30 seconds",
  success: Schema.Boolean,
  tags: [UserScopedTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      return () =>
        tokenStore.get.pipe(Effect.map((token) => Option.isSome(token)));
    })
  );
}
