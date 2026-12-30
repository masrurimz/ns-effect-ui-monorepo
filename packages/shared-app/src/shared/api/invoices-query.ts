import { MoneyRpc } from "@ns-effect-ui/contracts";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const InvoicesTag = Query.Tag("app/invoices");

export class InvoicesQuery extends UiRpc.QueryService<InvoicesQuery>()(
  "app/Invoices",
  {
    client: ApiClient,
    group: MoneyRpc,
    staleTime: "30 seconds",
    tag: "invoices.list",
    tags: [InvoicesTag, UserScopedTag],
  }
) {}
