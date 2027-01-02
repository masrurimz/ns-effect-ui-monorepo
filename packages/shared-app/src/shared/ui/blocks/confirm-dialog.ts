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
import type { ButtonVariant } from "#ui/button";

export interface ConfirmDialogOptions<Msg> {
  readonly cancelLabel?: string | undefined;
  readonly confirmLabel: string;
  readonly description: string;
  readonly destructive?: boolean | undefined;
  readonly id: string;
  readonly onCancel: Msg;
  readonly onConfirm: Msg;
  readonly onOpen?: Msg | undefined;
  readonly open: boolean;
  /** On a phone, present as a bottom sheet: centred text, primary cancel full width, confirm as red text. */
  readonly phoneSheet?: boolean | undefined;
  readonly saving: boolean;
  readonly title: string;
  /** The button that opens it. Leave it out when a message opens the dialog. */
  readonly trigger?: ButtonElement<Msg> | undefined;
}

export const ConfirmDialog = <Msg>(
  h: Html.H<Msg>,
  options: ConfirmDialogOptions<Msg>
) => {
  const sheet = options.phoneSheet === true;

  let confirmVariant: ButtonVariant = "destructive";

  if (options.destructive === false) {
    confirmVariant = "default";
  } else if (sheet) {
    confirmVariant = "sheet-confirm";
  }

  const fullWidth = sheet ? "max-sm:w-full" : undefined;

  return AlertDialog(h, {
    key: options.id,
    onEmit: {
      RequestedClose: () => options.onCancel,
      RequestedOpen: () => options.onOpen,
      Settled: (): undefined => undefined,
    },
    props: { open: options.open },
    view: (dialog) => {
      const portal = dialog.portal(h.div);

      // WARNING: MasonKit stretches an empty `contents` box over the page.
      if (portal === undefined && options.trigger === undefined) {
        return h.div.class("hidden");
      }

      return h.div
        .class(options.trigger === undefined ? "contents" : "")
        .children(
          options.trigger === undefined
            ? null
            : dialog.trigger(options.trigger),
          portal?.children(
            AlertDialogBackdrop(h, dialog),
            AlertDialogViewport(h, dialog, {
              class: sheet ? "max-sm:items-end" : undefined,
            }).children(
              AlertDialogPopup(h, dialog, {
                size: sheet ? "sheet" : "default",
              }).children(
                AlertDialogHeader(h, {
                  variant: sheet ? "sheet" : undefined,
                }).children(
                  AlertDialogTitle(h, dialog, {
                    variant: sheet ? "sheet" : undefined,
                  }).children(options.title),
                  AlertDialogDescription(h, dialog, {
                    variant: sheet ? "sheet" : undefined,
                  }).children(options.description)
                ),
                AlertDialogFooter(h, {
                  class: sheet
                    ? "max-sm:flex-col max-sm:items-stretch"
                    : undefined,
                }).children(
                  dialog
                    .close(
                      Button(h, {
                        class: fullWidth,
                        size: sheet ? "sheet-action" : "touch",
                        variant: sheet ? "sheet-cancel" : "secondary",
                      })
                    )
                    .id(`cancel-${options.id}-btn`)
                    .children(options.cancelLabel ?? "Cancel"),
                  Button(h, {
                    class: fullWidth,
                    loading: options.saving,
                    onPress: options.onConfirm,
                    size: sheet ? "sheet-action" : "touch",
                    variant: confirmVariant,
                  })
                    .id(`confirm-${options.id}-btn`)
                    .children(options.confirmLabel)
                )
              )
            )
          )
        );
    },
  });
};
