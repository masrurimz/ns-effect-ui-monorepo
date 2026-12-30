import { TeamRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import {
  addHandler,
  inviteHandler,
  listHandler,
  removeHandler,
  setRoleHandler,
} from "./handlers.ts";

export const teamRpcLive = TeamRpc.toLayer(
  Effect.gen(function* buildTeamRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "team.add": (payload) => withSubject(addHandler(payload)),
      "team.invite": (payload) => withSubject(inviteHandler(payload)),
      "team.list": (payload) => withSubject(listHandler(payload)),
      "team.remove": (payload) => withSubject(removeHandler(payload)),
      "team.setRole": (payload) => withSubject(setRoleHandler(payload)),
    };
  })
);
