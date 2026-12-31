import type { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";
import type { ButtonElement } from "effect/ui/kit";

import {
  AlertDialogBackdrop,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogViewport,
} from "#ui/alert-dialog";
import { Button } from "#ui/button";

export interface ConfirmDialogOptions<Msg> {
  readonly cancelLabel?: string | undefined;
  readonly confirmLabel: string;
  readonly description: string;
  readonly destructive?: boolean | undefined;
  readonly id: string;
  readonly onCancel: Msg;
  readonly onConfirm: Msg;
  readonly onOpen: Msg;
  readonly open: boolean;
  readonly saving: boolean;
  readonly title: string;
  readonly trigger: ButtonElement<Msg>;
}

export const ConfirmDialog = <Msg>(
  h: Html.H<Msg>,
  options: ConfirmDialogOptions<Msg>
) =>
  AlertDialog(h, {
    key: options.id,
    onEmit: {
      RequestedClose: () => options.onCancel,
      RequestedOpen: () => options.onOpen,
      Settled: (): undefined => undefined,
    },
    props: { open: options.open },
    view: (dialog) =>
      h.div.children(
        dialog.trigger(options.trigger),
        dialog.portal(h.div)?.children(
          AlertDialogBackdrop(h, dialog),
          AlertDialogViewport(h, dialog).children(
            AlertDialogPopup(h, dialog).children(
              AlertDialogHeader(h).children(
                AlertDialogTitle(h, dialog).children(options.title),
                AlertDialogDescription(h, dialog).children(options.description)
              ),
              AlertDialogFooter(h).children(
                dialog
                  .close(Button(h, { size: "touch", variant: "secondary" }))
                  .id(`cancel-${options.id}-btn`)
                  .children(options.cancelLabel ?? "Cancel"),
                Button(h, {
                  loading: options.saving,
                  onPress: options.onConfirm,
                  size: "touch",
                  variant:
                    options.destructive === false ? "default" : "destructive",
                })
                  .id(`confirm-${options.id}-btn`)
                  .children(options.confirmLabel)
              )
            )
          )
        )
      ),
  });
