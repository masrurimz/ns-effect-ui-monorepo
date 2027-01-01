import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import {
  DiscardDialog,
  FormActions,
  FormActionsSpacer,
  formPlacementFor,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { Plus, Save } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const FormActionsMessage = UiSchema.TaggedEnum({
  BackPressed: {},
  CancelPressed: {},
  DiscardClosed: {},
  DiscardOpened: {},
  FooterSubmitted: {},
  NextPressed: {},
  PhoneSubmitted: {},
  SuggestionPressed: {},
  ToggledBack: {},
  ToggledBusy: {},
  ToggledFailed: {},
  ToggledKeyboard: {},
});

const FormActionsModel = Schema.Struct({
  busy: Schema.Boolean,
  discardOpen: Schema.Boolean,
  failed: Schema.Boolean,
  keyboardOpen: Schema.Boolean,
  lastAction: Schema.NullOr(Schema.String),
  withBack: Schema.Boolean,
});

const initialModel = () => ({
  busy: false,
  discardOpen: false,
  failed: false,
  keyboardOpen: false,
  lastAction: null,
  withBack: true,
});

const FormActionsDef = Html.component({
  message: FormActionsMessage,
  model: FormActionsModel,
  name: "FormActions",
  props: Schema.Struct({}),
  reads: { device: Device },
});

type FormActionsView = (
  h: Component.Helper<typeof FormActionsDef>,
  model: typeof FormActionsModel.Type
) => View.Content<typeof FormActionsMessage.Type>;

const formActionsComponent = (name: string, view: FormActionsView) =>
  Component.provide(
    Html.component({
      message: FormActionsMessage,
      model: FormActionsModel,
      name,
      props: Schema.Struct({}),
      reads: { device: Device },
    }).make({
      init: initialModel,
      update: {
        BackPressed: ($) => $.evolve({ lastAction: "Went back." }),
        CancelPressed: ($) => $.evolve({ lastAction: "Cancelled." }),
        DiscardClosed: ($) => $.evolve({ discardOpen: false }),
        DiscardOpened: ($) => $.evolve({ discardOpen: true }),
        FooterSubmitted: ($) => $.evolve({ lastAction: "Saved." }),
        NextPressed: ($) =>
          $.evolve({ lastAction: "Moved to the next field." }),
        PhoneSubmitted: ($) => $.evolve({ lastAction: "Saved." }),
        SuggestionPressed: ($) =>
          $.evolve({ lastAction: "Picked a suggestion." }),
        ToggledBack: ($) => $.evolve({ withBack: (withBack) => !withBack }),
        ToggledBusy: ($) => $.evolve({ busy: (busy) => !busy }),
        ToggledFailed: ($) => $.evolve({ failed: (failed) => !failed }),
        ToggledKeyboard: ($) => $.evolve({ keyboardOpen: (open) => !open }),
      },
      view,
    }),
    [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
  );

const toggleControl = (
  h: Html.H<typeof FormActionsMessage.Type>,
  label: string,
  active: boolean,
  onPress: typeof FormActionsMessage.Type
) =>
  Button(h, {
    onPress,
    size: "touch",
    variant: active ? "default" : "secondary",
  })
    .attr("aria-pressed", active ? "true" : "false")
    .children(label);

const PhoneFloating = formActionsComponent("PhoneFloating", (h, model) => {
  const { device } = h.reads;

  const placement = formPlacementFor(device);

  return h.div.class("flex flex-col gap-3").children(
    toggleControl(h, "Busy", model.busy, FormActionsMessage.ToggledBusy()),
    toggleControl(h, "Back", model.withBack, FormActionsMessage.ToggledBack()),
    toggleControl(
      h,
      "Keyboard open",
      model.keyboardOpen,
      FormActionsMessage.ToggledKeyboard()
    ),
    toggleControl(
      h,
      "Failed save (Retry)",
      model.failed,
      FormActionsMessage.ToggledFailed()
    ),
    model.lastAction === null
      ? null
      : h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(model.lastAction),
    Form(h, {
      key: "form-actions-phone",
      onEmit: {
        Submitted: () => FormActionsMessage.PhoneSubmitted(),
      },
      view: (form) =>
        form
          .root(h.form.class("flex flex-col gap-3 rounded-panel bg-card p-4"))
          .children(
            h.p.class("m-0").children("Name"),
            h.p.class("m-0 text-muted-foreground").children("Dewi Lestari"),
            FormActionsSpacer(h, {
              insetBottom: device.insetBottom,
              keyboardHeight: model.keyboardOpen ? 226 : 0,
              placement,
              withBack: model.withBack,
            }),
            FormActions(h, {
              back: model.withBack
                ? {
                    label: "Back",
                    onPress: FormActionsMessage.BackPressed(),
                  }
                : undefined,
              keyboardHeight: model.keyboardOpen ? 226 : 0,
              next: model.keyboardOpen
                ? { onPress: FormActionsMessage.NextPressed() }
                : undefined,
              placement,
              submit: {
                busy: model.busy,
                busyLabel: "Saving…",
                icon: Plus,
                id: "form-actions-phone-submit-btn",
                label: model.failed ? "Retry" : "Save",
              },
              suggestions: model.keyboardOpen
                ? [
                    {
                      label: "Alpha",
                      onPress: FormActionsMessage.SuggestionPressed(),
                    },
                    {
                      label: "Beta",
                      onPress: FormActionsMessage.SuggestionPressed(),
                    },
                  ]
                : undefined,
            })
          ),
    })
  );
});

const KeyboardBar = formActionsComponent("KeyboardBar", (h, model) => {
  const { device } = h.reads;

  return Form(h, {
    key: "form-actions-keyboard",
    onEmit: {
      Submitted: () => FormActionsMessage.PhoneSubmitted(),
    },
    view: (form) =>
      form
        .root(h.form.class("flex flex-col gap-3 rounded-panel bg-card p-4"))
        .children(
          h.p.class("m-0").children("Always with the keyboard up"),
          FormActions(h, {
            keyboardHeight: 226,
            next: { onPress: FormActionsMessage.NextPressed() },
            placement: formPlacementFor(device),
            submit: {
              busy: model.busy,
              busyLabel: "Saving…",
              id: "form-actions-keyboard-submit-btn",
              label: "Save",
            },
            suggestions: [
              {
                label: "City Air",
                onPress: FormActionsMessage.SuggestionPressed(),
              },
            ],
          })
        ),
  });
});

const FooterActions = formActionsComponent("FooterActions", (h, model) => {
  const { device } = h.reads;

  const placement = formPlacementFor(device);

  return h.div.class("flex flex-col gap-3").children(
    toggleControl(h, "Busy", model.busy, FormActionsMessage.ToggledBusy()),
    toggleControl(
      h,
      "Failed save (Retry)",
      model.failed,
      FormActionsMessage.ToggledFailed()
    ),
    model.lastAction === null
      ? null
      : h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(model.lastAction),
    Form(h, {
      key: "form-actions-footer",
      onEmit: {
        Submitted: () => FormActionsMessage.FooterSubmitted(),
      },
      view: (form) =>
        form
          .root(h.form.class("flex flex-col gap-3 rounded-panel bg-card p-4"))
          .children(
            h.p.class("m-0").children("Cancel, then the submit, at the end"),
            FormActions(h, {
              cancel: {
                label: "Cancel",
                onPress: FormActionsMessage.CancelPressed(),
              },
              placement,
              submit: {
                busy: model.busy,
                busyLabel: "Saving…",
                icon: Save,
                id: "form-actions-footer-submit-btn",
                label: model.failed ? "Retry" : "Save",
              },
            })
          ),
    })
  );
});

const DiscardPrompt = formActionsComponent("DiscardPrompt", (h, model) =>
  h.div.class("flex flex-col gap-3").children(
    Button(h, {
      onPress: FormActionsMessage.DiscardOpened(),
      size: "touch",
      variant: "secondary",
    }).children("Discard draft"),
    DiscardDialog(h, {
      description: "You moved the due date and have not saved it.",
      id: "form-actions-discard",
      onDiscard: FormActionsMessage.DiscardClosed(),
      onKeepEditing: FormActionsMessage.DiscardClosed(),
      open: model.discardOpen,
    })
  )
);

const phoneFloating: KitView = (h) =>
  PhoneFloating(h, { key: "phone-floating" });

const keyboardBar: KitView = (h) => KeyboardBar(h, { key: "keyboard-bar" });

const footerActions: KitView = (h) =>
  FooterActions(h, { key: "footer-actions" });

const discardPrompt: KitView = (h) =>
  DiscardPrompt(h, { key: "discard-prompt" });

const FormActionsCover = formActionsComponent("FormActionsCover", (h) =>
  h.form
    .class("flex min-w-0 flex-col gap-3 rounded-panel bg-card p-4")
    .children(
      h.p.class("m-0").children("Name"),
      h.p.class("m-0 text-muted-foreground").children("Dewi Lestari"),
      FormActions(h, {
        cancel: {
          label: "Cancel",
          onPress: FormActionsMessage.CancelPressed(),
        },
        placement: "footer",
        submit: {
          icon: Save,
          id: "form-actions-cover-submit",
          label: "Save",
        },
      })
    )
);

const formActionsCover: KitView = (h) =>
  FormActionsCover(h, { key: "form-actions-cover" });

export const formActionsPage: BlockPage = {
  cover: formActionsCover,
  exports: ["FormActions", "FormActionsSpacer", "DiscardDialog"],
  group: "Forms",
  icon: Save,
  id: "form-actions",
  level: "blocks",
  specimens: [
    {
      name: "phoneFloating",
      note: "A floating button on a phone, above the shell bar.",
      title: "Phone, floating button",
      view: phoneFloating,
    },
    {
      name: "keyboardBar",
      note: "Suggestions, then Next, then the filled submit, 36px tall above the keyboard.",
      title: "Phone, keyboard open",
      view: keyboardBar,
    },
    {
      name: "footerActions",
      note: "Cancel, then the submit, at the end. Save becomes Retry after a failed save.",
      title: "Footer",
      view: footerActions,
    },
    {
      name: "discardPrompt",
      note: "A bottom sheet on a phone, a centred dialog on desktop.",
      title: "Discard dialog",
      view: discardPrompt,
    },
  ],
  summary: "Save, cancel and discard actions at the end of a form.",
  title: "Form actions",
};
