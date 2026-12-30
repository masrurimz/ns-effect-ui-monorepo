import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { FilesTag } from "./files-query.ts";

export class RetryFiles extends Command.Service<RetryFiles>()(
  "app/RetryFiles",
  {
    invalidates: () => [FilesTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
