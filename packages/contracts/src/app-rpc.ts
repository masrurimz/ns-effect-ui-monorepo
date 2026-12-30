import { RpcGroup } from "effect/rpc";

import { AlertsRpc } from "./alerts/alerts-rpc.ts";
import { FilesRpc } from "./files/files-rpc.ts";
import { MoneyRpc } from "./money/money-rpc.ts";
import { ProjectsRpc } from "./projects/projects-rpc.ts";
import { TasksRpc } from "./tasks/tasks-rpc.ts";
import { TeamRpc } from "./team/team-rpc.ts";
import { WorkspaceRpc } from "./workspace/workspace-rpc.ts";

export const appRpcGroups = [
  AlertsRpc,
  FilesRpc,
  MoneyRpc,
  ProjectsRpc,
  TasksRpc,
  TeamRpc,
  WorkspaceRpc,
] as const;

export const AppRpc = RpcGroup.make().merge(...appRpcGroups);
