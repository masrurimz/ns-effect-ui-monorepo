import { ConfirmDialog } from "@ns-effect-ui/shared/kit";
import {
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogViewport,
} from "@ns-effect-ui/shared/ui/alert-dialog";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";
import { AlertTriangle } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const ConfirmDialogExampleMessage = UiSchema.TaggedEnum({
  Cancelled: {},
  Confirmed: {},
  Opened: {},
  Saving: {},
});

const ConfirmDialogExample = Html.component({
  message: ConfirmDialogExampleMessage,
  model: Schema.Struct({
    note: Schema.String,
    open: Schema.Boolean,
    saving: Schema.Boolean,
  }),
  name: "ConfirmDialogExample",
  props: Schema.Struct({
    part: Schema.Literals(["approve", "delete", "saving", "sheet"]),
  }),
}).make({
  init: () => ({ note: "", open: false, saving: false }),
  update: {
    Cancelled: ($) => $.evolve({ note: "Cancelled.", open: false }),
    Confirmed: ($) => $.evolve({ note: "Confirmed.", open: false }),
    Opened: ($) => $.evolve({ open: true }),
    Saving: ($) => $.evolve({ saving: true }),
  },
  view: (h, model) => {
    if (h.props.part === "delete") {
      return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
        ConfirmDialog(h, {
          confirmLabel: "Delete draft",
          description: "This removes the draft for good.",
          id: "kit-confirm-delete",
          onCancel: ConfirmDialogExampleMessage.Cancelled(),
          onConfirm: ConfirmDialogExampleMessage.Confirmed(),
          onOpen: ConfirmDialogExampleMessage.Opened(),
          open: model.open,
          saving: false,
          title: "Delete this draft?",
          trigger: Button(h, { variant: "destructive" }).children(
            "Delete draft"
          ),
        })
      );
    }

    if (h.props.part === "saving") {
      return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
        ConfirmDialog(h, {
          confirmLabel: "Delete invoice",
          description:
            "The invoice is already approved. This removes it for good.",
          id: "kit-confirm-saving",
          onCancel: ConfirmDialogExampleMessage.Cancelled(),
          onConfirm: ConfirmDialogExampleMessage.Confirmed(),
          onOpen: ConfirmDialogExampleMessage.Opened(),
          open: true,
          saving: true,
          title: "Delete this invoice?",
          trigger: Button(h, {
            onPress: ConfirmDialogExampleMessage.Opened(),
            variant: "destructive",
          }).children("Delete invoice"),
        })
      );
    }

    if (h.props.part === "sheet") {
      return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
        ConfirmDialog(h, {
          confirmLabel: "Approve invoice",
          description: "IDR 12.500.000 counts toward the spent total.",
          id: "kit-confirm-sheet",
          onCancel: ConfirmDialogExampleMessage.Cancelled(),
          onConfirm: ConfirmDialogExampleMessage.Confirmed(),
          onOpen: ConfirmDialogExampleMessage.Opened(),
          open: model.open,
          phoneSheet: true,
          saving: false,
          title: "Approve this invoice?",
          trigger: Button(h, {
            onPress: ConfirmDialogExampleMessage.Opened(),
            variant: "brand-solid",
          }).children("Approve invoice"),
        })
      );
    }

    return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
      ConfirmDialog(h, {
        confirmLabel: "Approve invoice",
        description: "IDR 12.500.000 counts toward the spent total.",
        destructive: false,
        id: "kit-confirm-approve",
        onCancel: ConfirmDialogExampleMessage.Cancelled(),
        onConfirm: ConfirmDialogExampleMessage.Confirmed(),
        onOpen: ConfirmDialogExampleMessage.Opened(),
        open: model.open,
        saving: false,
        title: "Approve this invoice?",
        trigger: Button(h, {
          onPress: ConfirmDialogExampleMessage.Opened(),
          variant: "brand-solid",
        }).children("Approve invoice"),
      })
    );
  },
});

const approve: KitView = (h) =>
  ConfirmDialogExample(h, { key: "approve", props: { part: "approve" } });

const deleteDraft: KitView = (h) =>
  ConfirmDialogExample(h, { key: "delete", props: { part: "delete" } });

const saving: KitView = (h) =>
  ConfirmDialogExample(h, { key: "saving", props: { part: "saving" } });

const phoneSheet: KitView = (h) =>
  ConfirmDialogExample(h, { key: "sheet", props: { part: "sheet" } });

const confirmDialogCover: KitView = (h) =>
  AlertDialog(h, {
    key: "confirm-dialog-cover",
    onEmit: {
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: { id: "confirm-dialog-cover", open: true },
    view: (dialog) =>
      h.div.children(
        dialog
          .portal(h.div)
          ?.children(
            AlertDialogViewport(h, dialog, { class: "relative" }).children(
              AlertDialogPopup(h, dialog, { size: "default" }).children(
                AlertDialogHeader(h).children(
                  AlertDialogTitle(h, dialog).children("Approve this invoice?"),
                  AlertDialogDescription(h, dialog).children(
                    "IDR 12.500.000 counts toward the spent total."
                  )
                ),
                AlertDialogFooter(h).children(
                  Button(h, { variant: "secondary" }).children("Cancel"),
                  Button(h, { variant: "brand-solid" }).children(
                    "Approve invoice"
                  )
                )
              )
            )
          )
      ),
  });

export const confirmDialogPage: BlockPage = {
  cover: confirmDialogCover,
  coverFramed: true,
  exports: ["ConfirmDialog"],
  group: "Feedback",
  icon: AlertTriangle,
  id: "confirm-dialog",
  level: "blocks",
  specimens: [
    {
      name: "approve",
      note: "A non-destructive confirm keeps the primary colour.",
      title: "Approve",
      view: approve,
    },
    {
      name: "deleteDraft",
      note: "A destructive confirm asks twice. Cancel stays first.",
      title: "Delete draft",
      view: deleteDraft,
    },
    {
      name: "saving",
      note: "While saving, the confirm button spins.",
      title: "Saving",
      view: saving,
    },
    {
      name: "phoneSheet",
      note: "On a phone the dialog rises as a sheet with the cancel button full width.",
      title: "Phone sheet",
      view: phoneSheet,
    },
  ],
  summary: "Ask once, then act. The confirm button names the action.",
  title: "Confirm dialog",
};
