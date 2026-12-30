import {
  AuthBackendError,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
  Unauthorized,
} from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command, UiRpc } from "effect/ui";
import { HtmlFiles } from "effect/ui/html";

import { DownloadFileRpcCommand } from "./files-download-rpc.ts";

export class DownloadFile extends Command.Service<DownloadFile>()(
  "app/DownloadFile",
  {
    args: { id: Schema.String },
    error: Schema.Union([
      AuthBackendError,
      Forbidden,
      NotFound,
      TenantSelectionRequired,
      Unauthorized,
      UiRpc.UiRpcError,
    ]),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const download = yield* DownloadFileRpcCommand;

      return ({ id }: { readonly id: string }) =>
        Effect.gen(function* downloadFile() {
          const file = yield* download({ id });
          const buffer = new ArrayBuffer(file.bytes.byteLength);
          new Uint8Array(buffer).set(file.bytes);
          yield* HtmlFiles.download(
            new File([buffer], file.name, { type: file.mime })
          );
        });
    })
  );
}
