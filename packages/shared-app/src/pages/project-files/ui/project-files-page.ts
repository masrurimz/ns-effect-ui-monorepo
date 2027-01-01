import {
  FileNameSchema,
  MAX_FILE_BYTES,
  MAX_FILE_NAME_LENGTH,
  MAX_MIME_TYPE_LENGTH,
  MimeTypeSchema,
} from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";
import { Html, HtmlFiles } from "effect/ui/html";

import {
  DeleteFileCommand,
  DownloadFile,
  FilesQuery,
  RetryFiles,
  UploadFileCommand,
} from "../../../shared/api/index.ts";
import { Device } from "../../../shared/device/index.ts";
import { formatFileSize } from "../../../shared/lib/idr.ts";
import {
  isForbiddenFailure,
  isNotFoundFailure,
} from "../../../shared/lib/rpc-failure.ts";
import {
  ForbiddenBody,
  LoadFailedCard,
  LoadingRows,
  NotFoundBody,
  Page,
} from "../../../shared/ui/blocks/index.ts";
import {
  ProjectFilesPageEventsSchema,
  ProjectFilesPageMessageSchema,
  ProjectFilesPageModelSchema,
} from "./project-files-messages.ts";
import type { ProjectFilesPageH } from "./project-files-messages.ts";
import { projectFilesNews } from "./project-files-page-news.ts";
import { filesSuccess, filesUploadProgress } from "./project-files-parts.ts";

export const ReadPickedFile = Command.make(
  "projectFiles/ReadPickedFile",
  { args: { file: Schema.instanceOf(File), projectId: Schema.String } },
  ({ file, projectId }) =>
    HtmlFiles.readAsBytes(file).pipe(
      Effect.match({
        onFailure: () => ProjectFilesPageMessageSchema.UploadFailed(),
        onSuccess: (bytes) =>
          ProjectFilesPageMessageSchema.UploadPicked({
            bytes,
            name: file.name,
            projectId,
            type: file.type,
          }),
      })
    )
);

const homeBody = (h: ProjectFilesPageH) =>
  NotFoundBody(h, {
    onHome: ProjectFilesPageMessageSchema.RequestedHome(),
  });

const forbiddenBody = (h: ProjectFilesPageH) =>
  ForbiddenBody(h, {
    detail:
      "This project does not allow your role to see files. Ask a chair for access.",
    heading: "You cannot view files here",
    onHome: ProjectFilesPageMessageSchema.RequestedHome(),
    title: "Files",
  });

export const ProjectFilesPageNoDeps = Html.component({
  events: ProjectFilesPageEventsSchema,
  message: ProjectFilesPageMessageSchema,
  model: ProjectFilesPageModelSchema,
  name: "ProjectFilesPage",
  props: Schema.Struct({
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
  queries: {
    files: {
      args: ({ props }) => ({
        projectId: props.projectId,
        tenantId: props.tenantId,
      }),
      query: FilesQuery,
    },
  },
  reads: { device: Device },
  restore: (model) => ({
    ...model,
    confirmingDeleteId: null,
    deleting: false,
    downloadingId: "",
    menuFileId: "",
    stagedFile: null,
    uploading: false,
  }),
}).make({
  init: () => ({
    confirmingDeleteId: null,
    deleting: false,
    downloadingId: "",
    error: "",
    menuFileId: "",
    notice: "",
    stagedFile: null,
    uploading: false,
  }),
  update: {
    CancelDelete: ($) => $.evolve({ confirmingDeleteId: null }),
    DeleteClicked: ($, { id }) =>
      $.evolve({ confirmingDeleteId: id, error: "", menuFileId: "" }),
    FileMenuRequestedClose: ($) => $.evolve({ menuFileId: "" }),
    FileMenuRequestedOpen: ($, { id }) => $.evolve({ menuFileId: id }),
    DeleteConfirmed: ($) => {
      const id = $.model.confirmingDeleteId;

      if (id === null || $.model.deleting) {
        return $.model;
      }

      return $.evolve({ deleting: true, error: "" }).run(
        DeleteFileCommand.make({ id }).pipe(
          Command.match({
            onFailure: () => ProjectFilesPageMessageSchema.DeleteFailed(),
            onSuccess: () => ProjectFilesPageMessageSchema.DeleteSucceeded(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    DeleteFailed: ($) =>
      $.evolve({
        confirmingDeleteId: null,
        deleting: false,
        error: "Could not delete that file. Try again.",
      }),
    DeleteSucceeded: ($) =>
      $.evolve({
        confirmingDeleteId: null,
        deleting: false,
        error: "",
        notice: "File deleted.",
      }),
    Downloaded: ($) =>
      $.evolve({ downloadingId: "", error: "", notice: "Download started." }),
    DownloadFailed: ($) =>
      $.evolve({
        downloadingId: "",
        error: "Could not download that file. Try again.",
      }),
    DownloadClicked: ($, { id }) =>
      $.evolve({ downloadingId: id, error: "", menuFileId: "" }).run(
        DownloadFile.make({ id }).pipe(
          Command.match({
            onFailure: () => ProjectFilesPageMessageSchema.DownloadFailed(),
            onSuccess: () => ProjectFilesPageMessageSchema.Downloaded({ id }),
          })
        )
      ),
    PickedFiles: ($, { files: [file] }) => {
      if (file === undefined || $.model.uploading) {
        return $.model;
      }

      if (file.size > MAX_FILE_BYTES) {
        return $.evolve({
          error: `That file is over the ${formatFileSize(MAX_FILE_BYTES)} limit. Choose a smaller file.`,
          stagedFile: null,
          uploading: false,
        });
      }

      if (
        Option.isNone(Schema.decodeOption(FileNameSchema)(file.name)) ||
        (file.type !== "" &&
          Option.isNone(Schema.decodeOption(MimeTypeSchema)(file.type)))
      ) {
        if (file.name.length > MAX_FILE_NAME_LENGTH || file.name.length === 0) {
          return $.evolve({
            error: `Use a file name of 1 to ${MAX_FILE_NAME_LENGTH} characters.`,
            stagedFile: null,
            uploading: false,
          });
        }

        if (file.type.length > MAX_MIME_TYPE_LENGTH) {
          return $.evolve({
            error: "That file type is not supported.",
            stagedFile: null,
            uploading: false,
          });
        }

        return $.evolve({
          error: "That file name is not allowed. Choose another file.",
          stagedFile: null,
          uploading: false,
        });
      }

      return $.evolve({
        error: "",
        notice: "",
        uploading: true,
      }).run(ReadPickedFile.make({ file, projectId: $.props.projectId }));
    },
    UploadPicked: ($, { bytes, name, projectId, type }) =>
      Option.isNone(Schema.decodeOption(FileNameSchema)(name)) ||
      (type !== "" && Option.isNone(Schema.decodeOption(MimeTypeSchema)(type)))
        ? $.evolve({
            error: "That file name is not allowed. Choose another file.",
            stagedFile: null,
            uploading: false,
          })
        : $.evolve({
            stagedFile: {
              bytes,
              name,
              projectId,
              size: bytes.byteLength,
              type,
            },
          }).run(
            UploadFileCommand.make({
              bytes,
              mime: type === "" ? "application/octet-stream" : type,
              name,
              projectId,
            }).pipe(
              Command.match({
                onFailure: () => ProjectFilesPageMessageSchema.UploadFailed(),
                onSuccess: () =>
                  ProjectFilesPageMessageSchema.UploadSucceeded(),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    RejectedFiles: ($, { reason }) =>
      $.evolve({
        error:
          reason === "file-too-large"
            ? `That file is over the ${formatFileSize(MAX_FILE_BYTES)} limit. Choose a smaller file.`
            : "Choose one file at a time.",
        stagedFile: null,
        uploading: false,
      }),
    RequestedHome: ($) => $.emit(ProjectFilesPageEventsSchema.RequestedHome()),
    Retried: ($) => $.run(RetryFiles.make({})),
    RetryUpload: ($) => {
      const staged = $.model.stagedFile;

      if (
        staged === null ||
        $.model.uploading ||
        staged.projectId !== $.props.projectId
      ) {
        return $.model;
      }

      return $.evolve({ error: "", uploading: true }).run(
        UploadFileCommand.make({
          bytes: staged.bytes,
          mime: staged.type === "" ? "application/octet-stream" : staged.type,
          name: staged.name,
          projectId: staged.projectId,
        }).pipe(
          Command.match({
            onFailure: () => ProjectFilesPageMessageSchema.UploadFailed(),
            onSuccess: () => ProjectFilesPageMessageSchema.UploadSucceeded(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    UploadFailed: ($) =>
      $.evolve({
        error: "Upload failed. Try again.",
        uploading: false,
      }),
    UploadSucceeded: ($) =>
      $.evolve({
        error: "",
        notice: "File uploaded.",
        stagedFile: null,
        uploading: false,
      }),
  },
  view(h, model) {
    const result = h.queries.files;

    if (isNotFoundFailure(result)) {
      return homeBody(h);
    }

    if (isForbiddenFailure(result)) {
      return forbiddenBody(h);
    }

    return Page(h, {
      news: AsyncResult.match(result, {
        onFailure: () => null,
        onInitial: () => null,
        onSuccess: (success) => projectFilesNews(success.value.files),
      }),
      title: "Files",
    }).children(
      h.p
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive empty:hidden")
        .children(model.error === "" ? null : model.error),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground empty:hidden")
        .children(model.notice === "" ? null : model.notice),
      AsyncResult.match(result, {
        onFailure: () => [
          LoadFailedCard(h, {
            buttonId: "retry-files-btn",
            onRetry: ProjectFilesPageMessageSchema.Retried(),
            title: "Could not load files.",
          }),
        ],
        onInitial: () => [LoadingRows(h, "Loading files…")],
        onSuccess: (success) =>
          filesSuccess(h, model, success.value, h.reads.device),
      }),
      filesUploadProgress(h, model, h.props.projectId)
    );
  },
});
