import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";

export const ProjectFilesPageMessageSchema = UiSchema.TaggedEnum({
  CancelDelete: {},
  DeleteClicked: { id: Schema.String },
  DeleteConfirmed: {},
  DeleteFailed: {},
  DeleteSucceeded: {},
  Downloaded: { id: Schema.String },
  DownloadFailed: {},
  DownloadClicked: { id: Schema.String },
  FileMenuRequestedClose: {},
  FileMenuRequestedOpen: { id: Schema.String },
  PickedFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  RejectedFiles: { reason: Schema.String },
  RequestedHome: {},
  Retried: {},
  RetryUpload: {},
  UploadFailed: {},
  UploadPicked: {
    bytes: Schema.Uint8Array,
    name: Schema.String,
    projectId: Schema.String,
    type: Schema.String,
  },
  UploadSucceeded: {},
});

export type ProjectFilesPageMessage = typeof ProjectFilesPageMessageSchema.Type;

export type ProjectFilesPageH = Html.H<ProjectFilesPageMessage>;

export const ProjectFilesPageEventsSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
});

export const ProjectFilesPageModelSchema = Schema.Struct({
  confirmingDeleteId: Schema.NullOr(Schema.String),
  deleting: Schema.Boolean,
  downloadingId: Schema.String,
  error: Schema.String,
  menuFileId: Schema.String,
  notice: Schema.String,
  stagedFile: Schema.NullOr(
    Schema.Struct({
      bytes: Schema.Uint8Array,
      name: Schema.String,
      projectId: Schema.String,
      size: Schema.Int,
      type: Schema.String,
    })
  ),
  uploading: Schema.Boolean,
});

export type ProjectFilesPageModel = typeof ProjectFilesPageModelSchema.Type;
