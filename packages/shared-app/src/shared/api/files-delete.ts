import { FilesRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { FilesTag } from "./files-query.ts";

export class DeleteFileCommand extends UiRpc.CommandService<DeleteFileCommand>()(
  "app/DeleteFile",
  {
    client: ApiClient,
    group: FilesRpc,
    invalidates: () => [FilesTag],
    tag: "files.delete",
  }
) {}
