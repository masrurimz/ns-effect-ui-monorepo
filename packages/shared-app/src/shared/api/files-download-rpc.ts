import { FilesRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";

export class DownloadFileRpcCommand extends UiRpc.CommandService<DownloadFileRpcCommand>()(
  "app/DownloadFileRpc",
  {
    client: ApiClient,
    group: FilesRpc,
    tag: "files.download",
  }
) {}
