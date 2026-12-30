import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ToastProvider } from "effect/ui/kit";

import { Button } from "#ui/button";

import {
  PendingDelete,
  PendingDeleteMessageSchema,
} from "../pages/tasks/index.ts";
import { closeUndoToast } from "./undo-toast.ts";

const UndoButtonMessageSchema = UiSchema.TaggedEnum({ ClickedUndo: {} });

export const UndoButton = Html.component({
  message: UndoButtonMessageSchema,
  model: Schema.Null,
  name: "UndoButton",
  reads: { pendingDelete: PendingDelete },
}).make({
  init: () => null,
  update: {
    ClickedUndo: ($) =>
      $.send(PendingDelete, PendingDeleteMessageSchema.UndoRequested()).send(
        ToastProvider,
        closeUndoToast
      ),
  },
  view: (h) =>
    Button(h, {
      onPress: UndoButtonMessageSchema.ClickedUndo(),
      props: { disabled: h.reads.pendingDelete.undoTask === null },
      size: "sm",
    }).children("Undo"),
});
