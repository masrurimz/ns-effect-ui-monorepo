import { FilesRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { FilesQuery } from "./files-query.ts";

export class UploadFileCommand extends UiRpc.CommandService<UploadFileCommand>()(
  "app/UploadFile",
  {
    client: ApiClient,
    group: FilesRpc,
    invalidates: ({ projectId }) => [FilesQuery.entry({ projectId })],
    tag: "files.upload",
  }
) {}
