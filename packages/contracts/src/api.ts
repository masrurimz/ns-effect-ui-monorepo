import { HttpApi } from "effect/http-api";

import { AccessGroup, InvitePreviewGroup } from "./access/access-api.ts";
import { HealthGroup } from "./health-api.ts";
import { TasksGroup } from "./tasks/tasks-api.ts";

export const Api = HttpApi.make("ns-effect-ui")
  .add(HealthGroup)
  .add(TasksGroup)
  .add(AccessGroup)
  .add(InvitePreviewGroup)
  .prefix("/api");
