import { MoneyRpc } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const MoneySummaryTag = Query.Tag("app/money");

export class MoneySummaryQuery extends UiRpc.QueryService<MoneySummaryQuery>()(
  "app/MoneySummary",
  {
    args: { projectId: Schema.String, tenantId: Schema.String },
    client: ApiClient,
    group: MoneyRpc,
    request: ({ projectId }) => ({ payload: { projectId } }),
    staleTime: "30 seconds",
    tag: "money.summary",
    tags: [MoneySummaryTag, UserScopedTag],
  }
) {}
