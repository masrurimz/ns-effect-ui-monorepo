import type { FilesList } from "@ns-effect-ui/domain";
import { MAX_FILE_BYTES } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import { FileDrop, Progress } from "effect/ui/kit";
import { FileUp } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#ui/empty";
import {
  FileDropHint,
  FileDropIcon,
  FileDropTitle,
  FileDropTrigger,
  FileDropZone,
} from "#ui/file-drop";
import {
  ProgressIndicator,
  ProgressLabel,
  ProgressRoot,
  ProgressTrack,
  ProgressValue,
} from "#ui/progress";

import type { DeviceModel } from "../../../shared/device/index.ts";
import { formatFileSize } from "../../../shared/lib/idr.ts";
import {
  GroupedSeparator,
  LucideIcon,
} from "../../../shared/ui/blocks/index.ts";
import { ProjectFilesPageMessageSchema } from "./project-files-messages.ts";
import type {
  ProjectFilesPageH,
  ProjectFilesPageModel,
} from "./project-files-messages.ts";
import { fileRow } from "./project-files-row.ts";

const filesEmpty = (
  h: ProjectFilesPageH,
  options: {
    readonly canUpload: boolean;
    readonly nativeDevice: boolean;
  }
) =>
  Empty(h, { variant: "outline" }).children(
    EmptyHeader(h).children(
      EmptyMedia(h, { variant: "icon" }).children(
        LucideIcon(h, {
          class: "size-5 shrink-0 text-muted-foreground",
          icon: FileUp,
        })
      ),
      EmptyTitle(h).children("No files yet"),
      EmptyDescription(h).children("Drawings and photos will live here.")
    ),
    EmptyContent(h).children(
      options.canUpload && !options.nativeDevice
        ? h.p
            .class("m-0 text-sm text-muted-foreground")
            .children("Use the upload box below to add a file.")
        : null
    )
  );

const filesList = (
  h: ProjectFilesPageH,
  model: ProjectFilesPageModel,
  files: FilesList["files"],
  timeZone: string
) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(files, (file, index) => [
      index === 0 ? null : GroupedSeparator(h),
      fileRow(h, file, model, timeZone),
    ])
  );

const uploadArea = (h: ProjectFilesPageH) =>
  FileDrop(h, {
    props: {
      multiple: false,
    },
    onEmit: {
      Picked: ({ files: picked }) =>
        ProjectFilesPageMessageSchema.PickedFiles({ files: picked }),
      Rejected: ({ reason }) =>
        ProjectFilesPageMessageSchema.RejectedFiles({
          reason:
            reason === "file-too-large" ? "file-too-large" : "too-many-files",
        }),
    },
    view: (fileDrop) =>
      FileDropZone(h, fileDrop).children(
        FileDropIcon(h).children(
          LucideIcon(h, { class: "size-4.5", icon: FileUp })
        ),
        FileDropTitle(h).children("Drop a file here"),
        FileDropHint(h).children(
          `Files up to ${formatFileSize(MAX_FILE_BYTES)}.`
        ),
        FileDropTrigger(h, fileDrop).children("Choose a file")
      ),
  });

const uploadBlock = (
  h: ProjectFilesPageH,
  canUpload: boolean,
  nativeDevice: boolean
) => {
  if (!canUpload) {
    return null;
  }

  if (nativeDevice) {
    return h.p
      .attr("role", "status")
      .class("m-0 text-sm text-muted-foreground")
      .children("File upload is not available on this device yet.");
  }

  return uploadArea(h);
};

export const filesSuccess = (
  h: ProjectFilesPageH,
  model: ProjectFilesPageModel,
  list: FilesList,
  device: DeviceModel
) => {
  const { files } = list;
  const nativeDevice = device.viewportNative;

  return [
    files.length === 0
      ? filesEmpty(h, {
          canUpload: list.canUpload,
          nativeDevice,
        })
      : filesList(h, model, files, device.timeZone),
    uploadBlock(h, list.canUpload, nativeDevice),
  ];
};

export const filesUploadProgress = (
  h: ProjectFilesPageH,
  model: ProjectFilesPageModel,
  projectId: string
) => {
  const staged = model.stagedFile;

  if (staged === null || staged.projectId !== projectId) {
    return null;
  }

  return h.div.class("flex min-w-0 flex-col gap-2").children(
    h.p
      .class("m-0 text-sm text-foreground")
      .children(
        model.uploading
          ? `Uploading ${staged.name} (${formatFileSize(staged.size)})`
          : `Upload failed for ${staged.name} (${formatFileSize(staged.size)})`
      ),
    model.uploading
      ? Progress(h, {
          props: { value: null },
          view: (progress) =>
            ProgressRoot(h, progress).children(
              ProgressLabel(h, progress).children("Uploading"),
              ProgressValue(h, progress),
              ProgressTrack(h, progress).children(
                ProgressIndicator(h, progress)
              )
            ),
        })
      : Button(h, {
          onPress: ProjectFilesPageMessageSchema.RetryUpload(),
          size: "touch",
          variant: "secondary",
        })
          .id("retry-upload-btn")
          .children("Retry upload")
  );
};
