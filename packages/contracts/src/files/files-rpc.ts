import {
  ApprovalPending,
  DownloadFileSchema,
  FileSummarySchema,
  FilesListSchema,
  FileTooLarge,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
  UploadFileSchema,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CurrentUserRpc } from "../current-user/current-user.ts";

const errors = Schema.Union([Forbidden, NotFound, TenantSelectionRequired]);

const writeErrors = Schema.Union([
  ApprovalPending,
  FileTooLarge,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
]);

export const FilesRpc = RpcGroup.make(
  Rpc.make("files.list", {
    error: errors,
    payload: Schema.Struct({ projectId: Schema.String }),
    success: FilesListSchema,
  }),
  Rpc.make("files.upload", {
    error: writeErrors,
    payload: UploadFileSchema,
    success: FileSummarySchema,
  }),
  Rpc.make("files.download", {
    error: errors,
    payload: Schema.Struct({ id: Schema.String }),
    success: DownloadFileSchema,
  }),
  Rpc.make("files.delete", {
    error: writeErrors,
    payload: Schema.Struct({ id: Schema.String }),
    success: Schema.Boolean,
  })
).middleware(CurrentUserRpc);
