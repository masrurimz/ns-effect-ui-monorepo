import { Api, Invites } from "@ns-effect-ui/contracts";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import {
  acceptInviteHandler,
  createInviteHandler,
  grantsHandler,
  listInvitesHandler,
  membersHandler,
  previewInviteHandler,
  revokeInviteHandler,
  workspacesHandler,
} from "./access-handlers.ts";
import { subjectRunner } from "./request-services.ts";

export const accessApiLive = HttpApiBuilder.group(
  Api,
  "access",
  Effect.fn(function* buildAccessHandlers(handlers) {
    const invites = yield* Invites;

    const withSubject = yield* subjectRunner;

    return handlers.handleAll({
      acceptInvite: ({ payload }) =>
        Effect.provideService(acceptInviteHandler(payload), Invites, invites),
      createInvite: ({ payload }) => withSubject(createInviteHandler(payload)),
      grants: () => withSubject(grantsHandler),
      listInvites: () => withSubject(listInvitesHandler),
      members: () => withSubject(membersHandler),
      revokeInvite: ({ params }) => withSubject(revokeInviteHandler(params.id)),
      workspaces: () =>
        Effect.provideService(workspacesHandler, Invites, invites),
    });
  })
);

export const invitePreviewLive = HttpApiBuilder.group(
  Api,
  "invite-preview",
  Effect.fn(function* buildPreviewHandlers(handlers) {
    const invites = yield* Invites;

    return handlers.handle("previewInvite", ({ query }) =>
      Effect.provideService(previewInviteHandler(query.token), Invites, invites)
    );
  })
);
