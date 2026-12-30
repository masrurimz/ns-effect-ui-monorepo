import { Api } from "@ns-effect-ui/contracts";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { subjectRunner } from "../access/request-services.ts";
import {
  createHandler,
  deleteHandler,
  listHandler,
  toggleHandler,
  updateHandler,
} from "./handlers.ts";

export const tasksApiLive = HttpApiBuilder.group(
  Api,
  "tasks",
  Effect.fn(function* buildTasksHandlers(handlers) {
    const withSubject = yield* subjectRunner;

    return handlers.handleAll({
      create: ({ payload }) => withSubject(createHandler(payload)),
      list: ({ query }) => withSubject(listHandler(query)),
      remove: ({ params }) => withSubject(deleteHandler(params.id)),
      toggle: ({ params }) => withSubject(toggleHandler(params.id)),
      update: ({ params, payload }) =>
        withSubject(updateHandler({ ...payload, id: params.id })),
    });
  })
);
