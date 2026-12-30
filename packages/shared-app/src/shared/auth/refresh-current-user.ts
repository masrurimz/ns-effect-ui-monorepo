import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { CurrentUserQuery } from "./current-user-query.ts";

export class RefreshCurrentUser extends Command.Service<RefreshCurrentUser>()(
  "app/RefreshCurrentUser",
  {
    invalidates: () => [CurrentUserQuery],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
