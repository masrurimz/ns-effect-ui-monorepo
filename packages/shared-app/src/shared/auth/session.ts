import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { TokenStore } from "./token-store.ts";

export const SessionUserSchema = Schema.Struct({
  email: Schema.String,
  emailVerified: Schema.Boolean,
  name: Schema.String,
});

export class SessionQuery extends Query.Service<SessionQuery>()("app/Session", {
  args: { cycle: Schema.Finite },
  error: Schema.Never,
  staleTime: "30 seconds",
  success: Schema.Boolean,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      return () =>
        tokenStore.get.pipe(Effect.map((token) => Option.isSome(token)));
    })
  );
}
