import { WorkspaceRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import { getHandler, updateHandler } from "./handlers.ts";

export const workspaceRpcLive = WorkspaceRpc.toLayer(
  Effect.gen(function* buildWorkspaceRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "workspace.get": () => withSubject(getHandler()),
      "workspace.update": (payload) => withSubject(updateHandler(payload)),
    };
  })
);
