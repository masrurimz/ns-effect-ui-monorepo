import { MembersViewSchema } from "@ns-effect-ui/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AccessClient } from "./access-client.ts";
import { AccessApiFailure } from "./access-failure.ts";

export class MembersQuery extends Query.Service<MembersQuery>()("app/Members", {
  args: { cycle: Schema.Finite },
  error: AccessApiFailure,
  staleTime: "30 seconds",
  success: MembersViewSchema,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* buildMembers() {
      const client = yield* AccessClient;

      return () => client.listMembers();
    })
  );
}
