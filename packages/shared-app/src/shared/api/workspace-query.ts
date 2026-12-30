import { WorkspaceRpc } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const WorkspaceTag = Query.Tag("app/workspace");

export class WorkspaceViewQuery extends UiRpc.QueryService<WorkspaceViewQuery>()(
  "app/WorkspaceView",
  {
    args: { tenantId: Schema.String },
    client: ApiClient,
    group: WorkspaceRpc,
    request: () => ({ payload: {} }),
    staleTime: "30 seconds",
    tag: "workspace.get",
    tags: [WorkspaceTag, UserScopedTag],
  }
) {}
