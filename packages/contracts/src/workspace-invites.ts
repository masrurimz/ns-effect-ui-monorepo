import type { DatabaseError, Forbidden } from "@ns-effect-ui/domain";
import { Context, Effect, Layer } from "effect";

import type {
  AcceptedInvite,
  InvitePreview,
  WorkspaceSummary,
} from "./access.ts";
import { InviteRejected } from "./invite-rejected.ts";

export interface InvitesService {
  readonly listWorkspaces: () => Effect.Effect<
    readonly WorkspaceSummary[],
    Forbidden | DatabaseError
  >;
  readonly previewInvite: (input: {
    readonly token: string;
  }) => Effect.Effect<InvitePreview | null, DatabaseError>;
  readonly acceptInvite: (input: {
    readonly email: string;
    readonly tokenHash: string;
    readonly userId: string;
  }) => Effect.Effect<void, Forbidden | InviteRejected | DatabaseError>;
  readonly acceptInviteByToken: (input: {
    readonly token: string;
    readonly userId: string;
  }) => Effect.Effect<
    AcceptedInvite,
    Forbidden | InviteRejected | DatabaseError
  >;
}

export class Invites extends Context.Service<Invites, InvitesService>()(
  "contracts/Invites"
) {
  static readonly layerTest = (): Layer.Layer<Invites> =>
    Layer.succeed(
      Invites,
      Invites.of({
        acceptInvite: () =>
          Effect.fail(new InviteRejected({ reason: "invite-not-found" })),
        acceptInviteByToken: () =>
          Effect.fail(new InviteRejected({ reason: "invite-not-found" })),
        listWorkspaces: () => Effect.succeed([]),
        previewInvite: () => Effect.succeed(null),
      })
    );
}
