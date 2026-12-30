import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { MembersQuery } from "../../../shared/api/index.ts";

export class RetryMembers extends Command.Service<RetryMembers>()(
  "app/RetryMembers",
  {
    invalidates: () => [MembersQuery],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
