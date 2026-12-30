import { TeamRpc } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const TeamTag = Query.Tag("app/team");

export class TeamQuery extends UiRpc.QueryService<TeamQuery>()("app/Team", {
  args: { orgId: Schema.String, tenantId: Schema.String },
  client: ApiClient,
  group: TeamRpc,
  request: ({ orgId }) => ({ payload: { orgId } }),
  staleTime: "30 seconds",
  tag: "team.list",
  tags: [TeamTag, UserScopedTag],
}) {}
