import type { FileSummary } from "@ns-effect-ui/domain";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Menu } from "effect/ui/kit";
import { Download, Ellipsis, FileText, Image, Trash2 } from "lucide";

import { Button } from "#ui/button";
import { MenuItem, MenuPopup, MenuPositioner, MenuTrigger } from "#ui/menu";

import { formatFileSize } from "../../../shared/lib/idr.ts";
import {
  ConfirmDialog,
  formatDueDate,
  IconTile,
  ListRow,
  LucideIcon,
} from "../../../shared/ui/blocks/index.ts";
import { ProjectFilesPageMessageSchema } from "./project-files-messages.ts";
import type {
  ProjectFilesPageH,
  ProjectFilesPageModel,
} from "./project-files-messages.ts";

const imageExtensions = new Set([
  "avif",
  "gif",
  "heic",
  "jpeg",
  "jpg",
  "png",
  "svg",
  "webp",
]);

const documentExtensions = new Set([
  "csv",
  "doc",
  "docx",
  "md",
  "odt",
  "ppt",
  "pptx",
  "rtf",
  "txt",
  "xls",
  "xlsx",
]);

const extensionOf = (name: string): string => {
  const dot = Option.getOrElse(Str.lastIndexOf(name, "."), () => -1);

  return dot === -1 ? "" : Str.toLowerCase(Str.slice(name, dot + 1));
};

const isPhoto = (file: Pick<FileSummary, "mime" | "name">): boolean =>
  Str.startsWith(file.mime, "image/") ||
  imageExtensions.has(extensionOf(file.name));

export const fileTypeLabel = (
  file: Pick<FileSummary, "mime" | "name">
): string => {
  const extension = extensionOf(file.name);

  if (isPhoto(file)) {
    return "Photo";
  }

  if (file.mime === "application/pdf" || extension === "pdf") {
    return "PDF";
  }

  if (
    Str.startsWith(file.mime, "text/") ||
    documentExtensions.has(extension) ||
    Str.includes(file.mime, "word") ||
    Str.includes(file.mime, "spreadsheet") ||
    Str.includes(file.mime, "presentation")
  ) {
    return "Document";
  }

  return "File";
};

const downloadButton = (
  h: ProjectFilesPageH,
  file: FileSummary,
  model: ProjectFilesPageModel
) =>
  Button(h, {
    loading: model.downloadingId === file.id,
    onPress: ProjectFilesPageMessageSchema.DownloadClicked({ id: file.id }),
    size: "touch-icon",
    variant: "ghost",
  })
    .id(`download-file-${file.id}`)
    .attr("aria-label", `Download ${file.name}`)
    .children(LucideIcon(h, { class: "size-5", icon: Download }));

const deleteDialog = (
  h: ProjectFilesPageH,
  file: FileSummary,
  model: ProjectFilesPageModel
) =>
  ConfirmDialog(h, {
    confirmLabel: "Delete",
    description: `${file.name} is removed for everyone on this project.`,
    id: `delete-file-${file.id}`,
    onCancel: ProjectFilesPageMessageSchema.CancelDelete(),
    onConfirm: ProjectFilesPageMessageSchema.DeleteConfirmed(),
    onOpen: ProjectFilesPageMessageSchema.DeleteClicked({ id: file.id }),
    open: model.confirmingDeleteId === file.id,
    saving: model.deleting,
    title: "Delete this file?",
  });

const actionsMenu = (
  h: ProjectFilesPageH,
  file: FileSummary,
  model: ProjectFilesPageModel
) =>
  Menu(h, {
    key: file.id,
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: ({ value }) =>
        value === "delete"
          ? ProjectFilesPageMessageSchema.DeleteClicked({ id: file.id })
          : ProjectFilesPageMessageSchema.DownloadClicked({ id: file.id }),
      RequestedClose: () =>
        ProjectFilesPageMessageSchema.FileMenuRequestedClose(),
      RequestedOpen: () =>
        ProjectFilesPageMessageSchema.FileMenuRequestedOpen({ id: file.id }),
      RequestedQuery: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      items: [
        { label: `Download ${file.name}`, value: "download" },
        { label: `Delete ${file.name}`, value: "delete" },
      ],
      open: model.menuFileId === file.id,
    },
    view: (menu) =>
      h.div.class("contents").children(
        MenuTrigger(h, menu, { size: "touch-icon", variant: "ghost" })
          .id(`file-actions-${file.id}`)
          .attr("aria-label", `Actions for ${file.name}`)
          .children(LucideIcon(h, { class: "size-5", icon: Ellipsis })),
        MenuPositioner(h, menu).children(
          MenuPopup(h, menu).children(
            MenuItem(h, menu, { value: "download" })
              .id(`download-file-${file.id}`)
              .attr("aria-label", `Download ${file.name}`)
              .children([LucideIcon(h, { icon: Download }), "Download"]),
            MenuItem(h, menu, { value: "delete", variant: "destructive" })
              .id(`delete-file-${file.id}`)
              .attr("aria-label", `Delete ${file.name}`)
              .children([LucideIcon(h, { icon: Trash2 }), "Delete"])
          )
        )
      ),
  });

export const fileRow = (
  h: ProjectFilesPageH,
  file: FileSummary,
  model: ProjectFilesPageModel,
  timeZone: string
) =>
  ListRow(h, {
    detail: `${formatFileSize(file.size)} · ${formatDueDate(file.createdAt, timeZone)}`,
    eyebrow: fileTypeLabel(file),
    leading: IconTile(h, { icon: isPhoto(file) ? Image : FileText }),
    title: file.name,
    trailing: file.canDelete
      ? h.div
          .class("contents")
          .children(actionsMenu(h, file, model), deleteDialog(h, file, model))
      : downloadButton(h, file, model),
  }).key(file.id);
