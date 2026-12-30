import type { FileSummary } from "@ns-effect-ui/domain";
import * as Str from "effect/String";
import { Download, FileText, Trash2 } from "lucide";

import { Button } from "#ui/button";

import { formatFileSize } from "../../../shared/lib/idr.ts";
import {
  ConfirmDialog,
  formatDueDate,
  IconTile,
  LucideIcon,
  RowText,
} from "../../../shared/ui/blocks/index.ts";
import { ProjectFilesPageMessageSchema } from "./project-files-messages.ts";
import type {
  ProjectFilesPageH,
  ProjectFilesPageModel,
} from "./project-files-messages.ts";

export const fileTypeLabel = (mime: string): string => {
  if (Str.startsWith(mime, "image/")) {
    return "Image";
  }

  if (mime === "application/pdf") {
    return "PDF";
  }

  if (Str.startsWith(mime, "video/")) {
    return "Video";
  }

  if (Str.startsWith(mime, "audio/")) {
    return "Audio";
  }

  if (Str.startsWith(mime, "text/")) {
    return "Text";
  }

  return "File";
};

export const fileRow = (
  h: ProjectFilesPageH,
  file: FileSummary,
  model: ProjectFilesPageModel,
  timeZone: string
) =>
  h.div
    .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
    .children(
      IconTile(h, { icon: FileText }),
      h.div.class("min-w-0 flex-1").children(
        RowText(h, {
          detail: `${fileTypeLabel(file.mime)} · ${formatFileSize(file.size)} · ${formatDueDate(file.createdAt, timeZone)}`,
          title: file.name,
        })
      ),
      h.div.class("flex shrink-0 flex-row gap-1").children(
        Button(h, {
          loading: model.downloadingId === file.id,
          onPress: ProjectFilesPageMessageSchema.DownloadClicked({
            id: file.id,
          }),
          size: "touch-icon",
          variant: "ghost",
        })
          .id(`download-file-${file.id}`)
          .attr("aria-label", `Download ${file.name}`)
          .children(LucideIcon(h, { class: "size-5", icon: Download })),
        file.canDelete
          ? ConfirmDialog(h, {
              confirmLabel: "Delete",
              description: `${file.name} is removed for everyone on this project.`,
              id: `delete-file-${file.id}`,
              onCancel: ProjectFilesPageMessageSchema.CancelDelete(),
              onConfirm: ProjectFilesPageMessageSchema.DeleteConfirmed(),
              onOpen: ProjectFilesPageMessageSchema.DeleteClicked({
                id: file.id,
              }),
              open: model.confirmingDeleteId === file.id,
              saving: model.deleting,
              title: "Delete this file?",
              trigger: Button(h, { size: "touch-icon", variant: "ghost" })
                .id(`delete-file-${file.id}`)
                .attr("aria-label", `Delete ${file.name}`)
                .children(LucideIcon(h, { class: "size-5", icon: Trash2 })),
            })
          : null
      )
    );
