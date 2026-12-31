import type { Html } from "effect/ui/html";
import type { ButtonElement } from "effect/ui/kit";

import { ConfirmDialog } from "../confirm-dialog.ts";

export interface DiscardDialogOptions<Msg> {
  readonly description?: string | undefined;
  readonly id: string;
  readonly onDiscard: Msg;
  readonly onKeepEditing: Msg;
  readonly onOpen: Msg;
  readonly open: boolean;
  readonly saving?: boolean | undefined;
  readonly trigger: ButtonElement<Msg>;
}

/** Asks before a form throws its changes away. `Keep editing` asks for nothing. */
export const DiscardDialog = <Msg>(
  h: Html.H<Msg>,
  options: DiscardDialogOptions<Msg>
) =>
  ConfirmDialog(h, {
    cancelLabel: "Keep editing",
    confirmLabel: "Discard",
    description: options.description ?? "Your changes will be lost.",
    id: options.id,
    onCancel: options.onKeepEditing,
    onConfirm: options.onDiscard,
    onOpen: options.onOpen,
    open: options.open,
    saving: options.saving ?? false,
    title: "Discard changes?",
    trigger: options.trigger,
  });
