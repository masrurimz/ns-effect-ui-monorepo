import { FilesRpc } from "@ns-effect-ui/contracts";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const FilesTag = Query.Tag("app/files");

export class FilesQuery extends UiRpc.QueryService<FilesQuery>()("app/Files", {
  client: ApiClient,
  group: FilesRpc,
  staleTime: "30 seconds",
  tag: "files.list",
  tags: [FilesTag, UserScopedTag],
}) {}
