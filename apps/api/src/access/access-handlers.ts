import { Access } from "@ns-effect-ui/contracts";
import { CurrentUser } from "@ns-effect-ui/domain";
import { Effect } from "effect";

export const grantsHandler = Effect.gen(function* getGrants() {
  const access = yield* Access;

  return yield* access.grants;
});

export const workspacesHandler = Effect.gen(function* listWorkspaces() {
  const access = yield* Access;

  return yield* access.listWorkspaces();
});

export const membersHandler = Effect.gen(function* listMembers() {
  const access = yield* Access;

  return yield* access.listMembers();
});

export const createInviteHandler = (payload: {
  readonly email: string;
  readonly roleKey: string;
}) =>
  Effect.gen(function* createInvite() {
    const access = yield* Access;

    return yield* access.createInvite(payload);
  });

export const listInvitesHandler = Effect.gen(function* listInvites() {
  const access = yield* Access;

  return yield* access.listPendingInvites();
});

export const revokeInviteHandler = (id: string) =>
  Effect.gen(function* revokeInvite() {
    const access = yield* Access;

    return yield* access.revokeInvite({ id });
  });

export const acceptInviteHandler = (payload: { readonly token: string }) =>
  Effect.gen(function* acceptInvite() {
    const access = yield* Access;
    const user = yield* CurrentUser;

    return yield* access.acceptInviteByToken({
      token: payload.token,
      userId: user.id,
    });
  });

export const previewInviteHandler = (token: string) =>
  Effect.gen(function* previewInvite() {
    const access = yield* Access;

    return yield* access.previewInvite({ token });
  });
