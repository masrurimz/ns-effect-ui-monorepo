import { Access, Invites } from "@ns-effect-ui/contracts";
import { CurrentUser } from "@ns-effect-ui/domain";
import { Effect } from "effect";

export const grantsHandler = Effect.gen(function* getGrants() {
  const access = yield* Access;

  return yield* access.grants.pipe(
    Effect.catchTag("DatabaseError", Effect.die)
  );
});

export const workspacesHandler = Effect.gen(function* listWorkspaces() {
  const invites = yield* Invites;

  return yield* invites.listWorkspaces.pipe(
    Effect.catchTag("DatabaseError", Effect.die)
  );
});

export const membersHandler = Effect.gen(function* listMembers() {
  const access = yield* Access;

  return yield* access.listMembers.pipe(
    Effect.catchTag("DatabaseError", Effect.die)
  );
});

export const createInviteHandler = (payload: {
  readonly email: string;
  readonly orgId?: string;
  readonly roleKey: string;
}) =>
  Effect.gen(function* createInvite() {
    const access = yield* Access;

    return yield* access
      .createInvite(payload)
      .pipe(Effect.catchTag("DatabaseError", Effect.die));
  });

export const listInvitesHandler = Effect.gen(function* listInvites() {
  const access = yield* Access;

  return yield* access.listPendingInvites.pipe(
    Effect.catchTag("DatabaseError", Effect.die)
  );
});

export const revokeInviteHandler = (id: string) =>
  Effect.gen(function* revokeInvite() {
    const access = yield* Access;

    return yield* access
      .revokeInvite({ id })
      .pipe(Effect.catchTag("DatabaseError", Effect.die));
  });

export const acceptInviteHandler = (payload: { readonly token: string }) =>
  Effect.gen(function* acceptInvite() {
    const invites = yield* Invites;
    const user = yield* CurrentUser;

    return yield* invites
      .acceptInviteByToken({
        token: payload.token,
        userId: user.id,
      })
      .pipe(Effect.catchTag("DatabaseError", Effect.die));
  });

export const previewInviteHandler = (token: string) =>
  Effect.gen(function* previewInvite() {
    const invites = yield* Invites;

    return yield* invites
      .previewInvite({ token })
      .pipe(Effect.catchTag("DatabaseError", Effect.die));
  });
