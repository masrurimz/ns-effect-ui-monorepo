import { WorkspaceRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { WorkspaceTag } from "./workspace-query.ts";
import { WorkspacesQuery } from "./workspaces-query.ts";

export class UpdateWorkspace extends UiRpc.CommandService<UpdateWorkspace>()(
  "app/UpdateWorkspace",
  {
    client: ApiClient,
    group: WorkspaceRpc,
    invalidates: () => [WorkspacesQuery, WorkspaceTag],
    tag: "workspace.update",
  }
) {}
