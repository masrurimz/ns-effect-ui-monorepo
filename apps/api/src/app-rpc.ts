import { AppRpc, CurrentUserRpcLive } from "@ns-effect-ui/contracts";
import { Layer } from "effect";
import { RpcSerialization, RpcServer } from "effect/rpc";

import { alertsRpcLive } from "./alerts/alerts-rpc-live.ts";
import { filesRpcLive } from "./files/files-rpc-live.ts";
import { moneyRpcLive } from "./money/money-rpc-live.ts";
import { projectsRpcLive } from "./projects/projects-rpc-live.ts";
import { tasksRpcLive } from "./tasks/tasks-rpc-live.ts";
import { teamRpcLive } from "./team/team-rpc-live.ts";
import { workspaceRpcLive } from "./workspace/workspace-rpc-live.ts";

export const appRpcLayers = [
  alertsRpcLive,
  filesRpcLive,
  moneyRpcLive,
  projectsRpcLive,
  tasksRpcLive,
  teamRpcLive,
  workspaceRpcLive,
] as const;

export const appRpcLive = RpcServer.layerHttp({
  group: AppRpc,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(Layer.mergeAll(...appRpcLayers)),
  Layer.provide(CurrentUserRpcLive),
  Layer.provide(
    Layer.succeed(RpcSerialization.RpcSerialization, RpcSerialization.json)
  )
);
