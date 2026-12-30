import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { TeamTag } from "./team-query.ts";

export class RetryTeam extends Command.Service<RetryTeam>()("app/RetryTeam", {
  invalidates: () => [TeamTag],
}) {
  static readonly layer = this.toLayer(() => Effect.void);
}
