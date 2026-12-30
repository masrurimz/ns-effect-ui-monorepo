import { ProjectsRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import {
  archiveHandler,
  createHandler,
  listHandler,
  updateHandler,
} from "./handlers.ts";

export const projectsRpcLive = ProjectsRpc.toLayer(
  Effect.gen(function* buildProjectsRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "projects.archive": (payload) => withSubject(archiveHandler(payload.id)),
      "projects.create": (payload) => withSubject(createHandler(payload)),
      "projects.list": () => withSubject(listHandler()),
      "projects.update": (payload) => withSubject(updateHandler(payload)),
    };
  })
);
