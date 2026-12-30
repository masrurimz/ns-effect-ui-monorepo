import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { ToastData } from "effect/ui/kit";

const ToastRequest = UiSchema.TaggedEnum({
  RequestedAdd: { toast: ToastData },
  RequestedClose: { id: Schema.String },
});

export const undoToastId = "undo-delete";

export const openUndoToast = (title: string) =>
  ToastRequest.RequestedAdd({
    toast: {
      id: undoToastId,
      timeout: 6000,
      title: `Deleted “${title}”`,
      type: "info",
    },
  });

export const closeUndoToast = ToastRequest.RequestedClose({ id: undoToastId });
