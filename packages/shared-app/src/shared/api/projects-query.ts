import { ProjectsRpc } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const ProjectsTag = Query.Tag("app/projects");

export class ProjectsQuery extends UiRpc.QueryService<ProjectsQuery>()(
  "app/Projects",
  {
    args: { tenantId: Schema.String },
    client: ApiClient,
    group: ProjectsRpc,
    request: () => ({}),
    staleTime: "30 seconds",
    tag: "projects.list",
    tags: [ProjectsTag, UserScopedTag],
  }
) {}
