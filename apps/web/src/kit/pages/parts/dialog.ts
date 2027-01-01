import {
  AlertDialogBackdrop,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogViewport,
} from "@ns-effect-ui/shared/ui/alert-dialog";
import type { AlertDialogSize } from "@ns-effect-ui/shared/ui/alert-dialog";
import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  DialogBackdrop,
  DialogBody,
  DialogCloseIcon,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogViewport,
} from "@ns-effect-ui/shared/ui/dialog";
import type { DialogSize, DialogTone } from "@ns-effect-ui/shared/ui/dialog";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog, Dialog } from "effect/ui/kit";
import { AppWindow } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const dialogSizes: readonly DialogSize[] = ["sm", "default", "lg", "full"];
const dialogTones: readonly DialogTone[] = ["popover", "background"];
const alertSizes: readonly AlertDialogSize[] = ["sm", "default", "sheet"];

const alertTriggerLabels: Readonly<Record<AlertDialogSize, string>> = {
  default: "Approve invoice",
  sheet: "Approve invoice, bottom sheet",
  sm: "Approve invoice, small",
};

const dialogTriggerLabels: Readonly<
  Record<`${DialogSize}-${DialogTone}`, string>
> = {
  "default-background": "Default, grey",
  "default-popover": "Default",
  "full-background": "Full page, grey",
  "full-popover": "Full page",
  "lg-background": "Large, grey",
  "lg-popover": "Large",
  "sm-background": "Small, grey",
  "sm-popover": "Small",
};

const DialogMessageSchema = UiSchema.TaggedEnum({
  DialogOpened: { id: Schema.String },
  DialogClosed: { id: Schema.String },
  DialogConfirmed: { id: Schema.String },
});

const DialogModelSchema = Schema.Struct({
  openId: Schema.NullOr(Schema.String),
});

const DialogPropsSchema = Schema.Struct({
  id: Schema.String,
  size: Schema.Literals(["sm", "default", "lg", "full"]),
  tone: Schema.Literals(["popover", "background"]),
  trigger: Schema.String,
  description: Schema.String,
  body: Schema.NullOr(
    Schema.Struct({
      scrollable: Schema.optional(Schema.Boolean),
      text: Schema.String,
    })
  ),
});

const DialogComponent = Html.component({
  message: DialogMessageSchema,
  model: DialogModelSchema,
  name: "DialogSpecimen",
  props: DialogPropsSchema,
}).make({
  init: () => ({ openId: null }),
  update: {
    DialogOpened: ($, { id: openedId }) => $.evolve({ openId: openedId }),
    DialogClosed: ($, { id: closedId }) =>
      $.model.openId === closedId ? $.evolve({ openId: null }) : $.model,
    DialogConfirmed: ($, { id: confirmedId }) =>
      $.model.openId === confirmedId ? $.evolve({ openId: null }) : $.model,
  },
  view: (h, model) => {
    const { props } = h;

    return Dialog(h, {
      key: `dialog-${props.id}`,
      onEmit: {
        RequestedClose: () =>
          DialogMessageSchema.DialogClosed({ id: props.id }),
        RequestedOpen: () => DialogMessageSchema.DialogOpened({ id: props.id }),
        Settled: (): undefined => undefined,
      },
      props: { id: `dialog-${props.id}`, open: model.openId === props.id },
      view: (dialog) =>
        h.div.children(
          dialog
            .trigger(
              Button(h, { variant: "secondary" }).id(
                `dialog-${props.id}-trigger`
              )
            )
            .children(props.trigger),
          dialog.portal(h.div)?.children(
            DialogBackdrop(h, dialog),
            DialogViewport(h, dialog, { size: props.size }).children(
              DialogPopup(h, dialog, {
                size: props.size,
                tone: props.tone,
              }).children(
                DialogCloseIcon(h, dialog),
                DialogHeader(h).children(
                  DialogTitle(h, dialog).children(props.trigger),
                  DialogDescription(h, dialog).children(props.description)
                ),
                props.body === null
                  ? null
                  : DialogBody(h, {
                      scrollable: props.body.scrollable,
                    }).children(props.body.text),
                DialogFooter(h).children(
                  dialog
                    .close(
                      Button(h, { variant: "secondary" }).id(
                        `dialog-${props.id}-cancel`
                      )
                    )
                    .children("Cancel"),
                  Button(h, {
                    onPress: DialogMessageSchema.DialogConfirmed({
                      id: props.id,
                    }),
                    variant: "brand-solid",
                  })
                    .id(`dialog-${props.id}-confirm`)
                    .children("Confirm")
                )
              )
            )
          )
        ),
    });
  },
});

const AlertDialogPropsSchema = Schema.Struct({
  id: Schema.String,
  size: Schema.Literals(["sm", "default", "sheet"]),
  sheet: Schema.Boolean,
});

const AlertDialogComponent = Html.component({
  message: DialogMessageSchema,
  model: DialogModelSchema,
  name: "AlertDialogSpecimen",
  props: AlertDialogPropsSchema,
}).make({
  init: () => ({ openId: null }),
  update: {
    DialogOpened: ($, { id: openedId }) => $.evolve({ openId: openedId }),
    DialogClosed: ($, { id: closedId }) =>
      $.model.openId === closedId ? $.evolve({ openId: null }) : $.model,
    DialogConfirmed: ($, { id: confirmedId }) =>
      $.model.openId === confirmedId ? $.evolve({ openId: null }) : $.model,
  },
  view: (h, model) => {
    const { props } = h;

    return AlertDialog(h, {
      key: `alert-${props.id}`,
      onEmit: {
        RequestedClose: () =>
          DialogMessageSchema.DialogClosed({ id: props.id }),
        RequestedOpen: () => DialogMessageSchema.DialogOpened({ id: props.id }),
        Settled: (): undefined => undefined,
      },
      props: { id: `alert-${props.id}`, open: model.openId === props.id },
      view: (alert) =>
        h.div.children(
          alert
            .trigger(
              Button(h, { variant: "secondary" }).id(
                `alert-${props.id}-trigger`
              )
            )
            .children(
              props.sheet
                ? alertTriggerLabels.sheet
                : alertTriggerLabels[props.size]
            ),
          alert.portal(h.div)?.children(
            AlertDialogBackdrop(h, alert),
            AlertDialogViewport(h, alert, {
              class: props.sheet ? "max-sm:items-end" : undefined,
            }).children(
              AlertDialogPopup(h, alert, { size: props.size }).children(
                AlertDialogHeader(h, {
                  variant: props.sheet ? "sheet" : undefined,
                }).children(
                  AlertDialogTitle(h, alert, {
                    variant: props.sheet ? "sheet" : undefined,
                  }).children("Approve this invoice?"),
                  AlertDialogDescription(h, alert, {
                    variant: props.sheet ? "sheet" : undefined,
                  }).children(
                    "IDR 12.500.000 to Toko Bangunan Jaya. This counts toward the budget."
                  )
                ),
                AlertDialogFooter(h, {
                  class: props.sheet
                    ? "max-sm:flex-col max-sm:items-stretch"
                    : undefined,
                }).children(
                  alert
                    .close(
                      Button(h, {
                        class: props.sheet ? "max-sm:w-full" : undefined,
                        size: props.sheet ? "sheet-action" : "touch",
                        variant: props.sheet ? "sheet-cancel" : "secondary",
                      }).id(`alert-${props.id}-cancel`)
                    )
                    .children("Cancel"),
                  Button(h, {
                    onPress: DialogMessageSchema.DialogConfirmed({
                      id: props.id,
                    }),
                    size: props.sheet ? "sheet-action" : "touch",
                    variant: props.sheet ? "sheet-confirm" : "destructive",
                  })
                    .id(`alert-${props.id}-confirm`)
                    .children("Approve invoice")
                )
              )
            )
          )
        ),
    });
  },
});

const sizesAndTones: KitView = (h) =>
  h.div.class("flex flex-wrap gap-2").children(
    Arr.flatMap(dialogSizes, (size) =>
      Arr.map(dialogTones, (tone) =>
        DialogComponent(h, {
          key: `dialog-size-${size}-${tone}`,
          props: {
            body: null,
            description:
              "A plain dialog with a title, a description and actions in the footer.",
            id: `size-${size}-${tone}`,
            size,
            tone,
            trigger: dialogTriggerLabels[`${size}-${tone}`],
          },
        })
      )
    )
  );

const withBody: KitView = (h) =>
  DialogComponent(h, {
    key: "dialog-body",
    props: {
      body: {
        text: "The invoice covers cement, sand and bricks. Delivery is Fri, 1 Jan.",
      },
      description: "The body holds the details.",
      id: "body",
      size: "default",
      tone: "popover",
      trigger: "Invoice details",
    },
  });

const scrollableBody: KitView = (h) =>
  DialogComponent(h, {
    key: "dialog-scrollable-body",
    props: {
      body: {
        scrollable: true,
        text:
          "Cement, sand and bricks for Rumah Lestari. The delivery note lists every item, the price and the date. " +
          "Keep the note with the invoice so the budget stays clear. If anything is short, call Toko Bangunan Jaya before the truck leaves.",
      },
      description: "The body scrolls when it is taller than the screen.",
      id: "scrollable-body",
      size: "default",
      tone: "popover",
      trigger: "Delivery note",
    },
  });

const alerts: KitView = (h) =>
  h.div.class("flex flex-wrap gap-2").children(
    Arr.map(alertSizes, (size) =>
      AlertDialogComponent(h, {
        key: `alert-size-${size}`,
        props: {
          id: `alert-${size}${size === "sheet" ? "-sheet" : ""}`,
          sheet: size === "sheet",
          size,
        },
      })
    )
  );

const nested: KitView = (h) =>
  h.div.class("flex flex-wrap gap-2").children(
    DialogComponent(h, {
      key: "dialog-outer",
      props: {
        body: null,
        description: "Open the inner dialog from here.",
        id: "outer",
        size: "default",
        tone: "popover",
        trigger: "Outer dialog",
      },
    }),
    DialogComponent(h, {
      key: "dialog-inner",
      props: {
        body: null,
        description: "This dialog sits on top of the outer one.",
        id: "inner",
        size: "sm",
        tone: "popover",
        trigger: "Inner dialog",
      },
    })
  );

const cover: KitView = (h) =>
  Dialog(h, {
    key: "dialog-cover",
    onEmit: {
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: { id: "dialog-cover", open: true },
    view: (dialog) =>
      h.div.children(
        dialog
          .portal(h.div)
          ?.children(
            DialogViewport(h, dialog, { class: "relative" }).children(
              DialogPopup(h, dialog, { size: "sm" }).children(
                DialogHeader(h).children(
                  DialogTitle(h, dialog).children("Approve this invoice?"),
                  DialogDescription(h, dialog).children(
                    "IDR 12.500.000 to Toko Bangunan Jaya."
                  )
                ),
                DialogFooter(h).children(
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

export const dialogPage: PartPage = {
  cover,
  coverFramed: true,
  files: ["dialog", "alert-dialog"],
  group: "Overlays",
  icon: AppWindow,
  id: "dialog",
  keys: [{ does: "Close the open dialog", key: "Escape" }],
  level: "parts",
  specimens: [
    { name: "sizesAndTones", title: "Sizes and tones", view: sizesAndTones },
    {
      name: "withBody",
      note: "The body holds the details. The header and footer stay put.",
      title: "With a body",
      view: withBody,
    },
    {
      name: "scrollableBody",
      note: "A scrollable body keeps the header and footer visible.",
      title: "Scrollable body",
      view: scrollableBody,
    },
    { name: "alerts", title: "Alert dialogs", view: alerts },
    {
      name: "nested",
      note: "Open the outer dialog, then the inner one. The outer steps back.",
      title: "Nested",
      view: nested,
    },
  ],
  summary: "A box on top of the page that asks for a decision.",
  title: "Dialog",
  usage: [
    {
      good: true,
      text: "Ask once, with the amount and who it goes to.",
      view: (h) =>
        h.div
          .class("flex flex-col gap-1")
          .children(
            h.p
              .class("m-0 text-sm font-medium")
              .children("Approve this invoice?"),
            h.p
              .class("m-0 text-sm text-muted-foreground")
              .children("IDR 12.500.000 to Toko Bangunan Jaya.")
          ),
    },
    {
      good: false,
      text: "A bare question with no amount or name.",
      view: (h) =>
        h.p.class("m-0 text-sm font-medium").children("Are you sure?"),
    },
  ],
};
