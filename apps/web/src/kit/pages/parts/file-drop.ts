import { LucideIcon } from "@ns-effect-ui/shared/kit";
import {
  FileDropButton,
  FileDropHint,
  FileDropIcon,
  FileDropTitle,
  FileDropTrigger,
  FileDropZone,
} from "@ns-effect-ui/shared/ui/file-drop";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { FileDrop } from "effect/ui/kit";
import { FileUp } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const FileDropMessage = UiSchema.TaggedEnum({
  Picked: { names: Schema.Array(Schema.String) },
  Rejected: { reason: Schema.String },
});

const FileDropModel = Schema.Struct({
  last: Schema.String,
});

const FileDropComponent = Html.component({
  message: FileDropMessage,
  model: FileDropModel,
  name: "FileDropSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ last: "" }),
  update: {
    Picked: ($, { names }) =>
      $.evolve({
        last:
          names.length === 0
            ? "No files."
            : `Picked ${names[0]}${names.length > 1 ? ` and ${names.length - 1} more` : ""}`,
      }),
    Rejected: ($, { reason }) => $.evolve({ last: `Rejected: ${reason}` }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-2").children(
      FileDrop(h, {
        key: "file-drop-specimen",
        onEmit: {
          Picked: ({ files }) =>
            FileDropMessage.Picked({
              names: Arr.map(files, (file) => file.name),
            }),
          Rejected: ({ reason }) => FileDropMessage.Rejected({ reason }),
        },
        props: { multiple: true },
        view: (fileDrop) =>
          FileDropZone(h, fileDrop).children(
            FileDropIcon(h).children(
              LucideIcon(h, { class: "size-4.5", icon: FileUp })
            ),
            FileDropTitle(h).children("Drop files here"),
            FileDropHint(h).children("PDF or photo, up to 10 MB each."),
            FileDropTrigger(h, fileDrop).children("Choose files")
          ),
      }),
      model.last === ""
        ? null
        : h.p.class("m-0 text-sm text-muted-foreground").children(model.last)
    ),
});

const interactive: KitView = (h) =>
  FileDropComponent(h, { key: "file-drop-specimen", props: {} });

const button: KitView = (h) =>
  FileDrop(h, {
    key: "file-drop-button",
    onEmit: {
      Picked: (): undefined => undefined,
      Rejected: (): undefined => undefined,
    },
    props: { multiple: false },
    view: (fileDrop) =>
      FileDropButton(h, fileDrop, {
        size: "touch",
        variant: "outline",
      }).children("Upload receipt"),
  });

const disabled: KitView = (h) =>
  FileDrop(h, {
    key: "file-drop-disabled",
    onEmit: {
      Picked: (): undefined => undefined,
      Rejected: (): undefined => undefined,
    },
    props: { disabled: true, multiple: false },
    view: (fileDrop) =>
      FileDropZone(h, fileDrop).children(
        FileDropIcon(h).children(
          LucideIcon(h, { class: "size-4.5", icon: FileUp })
        ),
        FileDropTitle(h).children("Drop files here"),
        FileDropHint(h).children("Locked while the form saves."),
        FileDropTrigger(h, fileDrop).children("Choose files")
      ),
  });

const cover: KitView = (h) =>
  FileDrop(h, {
    key: "file-drop-cover",
    onEmit: {
      Picked: (): undefined => undefined,
      Rejected: (): undefined => undefined,
    },
    props: { multiple: true },
    view: (fileDrop) =>
      FileDropZone(h, fileDrop).children(
        FileDropIcon(h).children(
          LucideIcon(h, { class: "size-4.5", icon: FileUp })
        ),
        FileDropTitle(h).children("Drop files here"),
        FileDropHint(h).children("PDF or photo, up to 10 MB each."),
        FileDropTrigger(h, fileDrop).children("Choose files")
      ),
  });

export const fileDropPage: PartPage = {
  cover,
  files: ["file-drop"],
  group: "Inputs",
  icon: FileUp,
  id: "file-drop",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Press Choose files, or drop files on the zone.",
      title: "Interactive",
      view: interactive,
    },
    { name: "button", title: "As one button", view: button },
    { name: "disabled", title: "Disabled", view: disabled },
  ],
  summary: "Drop files, or open the file picker.",
  title: "File drop",
  usage: [
    {
      good: true,
      text: "One zone for the files, with the size limit under it.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("PDF or photo, up to 10 MB each."),
    },
    {
      good: false,
      text: "A drop zone with no limit hides what gets rejected.",
      view: (h) =>
        h.span.class("text-sm text-muted-foreground").children("Drop files"),
    },
  ],
};
