import { MembersViewSchema } from "@ns-effect-ui/contracts";
import * as Effect from "effect/Effect";
import { Query } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { AccessClient } from "./access-client.ts";
import { AccessApiFailure } from "./access-failure.ts";

export class MembersQuery extends Query.Service<MembersQuery>()("app/Members", {
  error: AccessApiFailure,
  staleTime: "30 seconds",
  success: MembersViewSchema,
  tags: [UserScopedTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* buildMembers() {
      const client = yield* AccessClient;

      return () => client.listMembers;
    })
  );
}
