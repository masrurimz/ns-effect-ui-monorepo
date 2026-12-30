import { TasksRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import {
  createHandler,
  deleteHandler,
  listHandler,
  toggleHandler,
  updateHandler,
} from "./handlers.ts";

export const tasksRpcLive = TasksRpc.toLayer(
  Effect.gen(function* buildTasksRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "tasks.create": (payload) => withSubject(createHandler(payload)),
      "tasks.delete": (payload) => withSubject(deleteHandler(payload.id)),
      "tasks.list": (payload) => withSubject(listHandler(payload)),
      "tasks.toggle": (payload) => withSubject(toggleHandler(payload.id)),
      "tasks.update": (payload) => withSubject(updateHandler(payload)),
    };
  })
);
