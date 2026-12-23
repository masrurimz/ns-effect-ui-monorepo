import { InvitePreviewSchema } from "@ns-effect-ui/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AccessApiFailure, AccessClient } from "../../../shared/api/index.ts";

export class InvitePreviewQuery extends Query.Service<InvitePreviewQuery>()(
  "app/InvitePreview",
  {
    args: { token: Schema.String },
    error: AccessApiFailure,
    staleTime: "30 seconds",
    success: Schema.NullOr(InvitePreviewSchema),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const client = yield* AccessClient;

      return ({ token }: { readonly token: string }) =>
        client.previewInvite(token);
    })
  );
}
