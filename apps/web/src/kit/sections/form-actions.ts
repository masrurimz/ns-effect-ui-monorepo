import {
  DiscardDialog,
  FormActions,
  FormActionsSpacer,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { Plus } from "lucide";

const FormActionsSectionMessage = UiSchema.TaggedEnum({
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

export const FormActionsSection = Html.component({
  message: FormActionsSectionMessage,
  model: Schema.Struct({
    back: Schema.Finite,
    busy: Schema.Boolean,
    cancelled: Schema.Finite,
    discardOpen: Schema.Boolean,
    failed: Schema.Boolean,
    keyboardOpen: Schema.Boolean,
    next: Schema.Finite,
    submittedFooter: Schema.Finite,
    submittedPhone: Schema.Finite,
    suggested: Schema.Finite,
    withBack: Schema.Boolean,
  }),
  name: "FormActionsSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    back: 0,
    busy: false,
    cancelled: 0,
    discardOpen: false,
    failed: false,
    keyboardOpen: false,
    next: 0,
    submittedFooter: 0,
    submittedPhone: 0,
    suggested: 0,
    withBack: true,
  }),
  update: {
    BackPressed: ($) => $.evolve({ back: (count) => count + 1 }),
    CancelPressed: ($) => $.evolve({ cancelled: (count) => count + 1 }),
    DiscardClosed: ($) => $.evolve({ discardOpen: false }),
    DiscardOpened: ($) => $.evolve({ discardOpen: true }),
    FooterSubmitted: ($) => $.evolve({ submittedFooter: (count) => count + 1 }),
    NextPressed: ($) => $.evolve({ next: (count) => count + 1 }),
    PhoneSubmitted: ($) => $.evolve({ submittedPhone: (count) => count + 1 }),
    SuggestionPressed: ($) => $.evolve({ suggested: (count) => count + 1 }),
    ToggledBusy: ($) => $.evolve({ busy: (busy) => !busy }),
    ToggledFailed: ($) => $.evolve({ failed: (failed) => !failed }),
    ToggledKeyboard: ($) => $.evolve({ keyboardOpen: (open) => !open }),
    ToggledBack: ($) => $.evolve({ withBack: (withBack) => !withBack }),
  },
  view: (h, model) => {
    const toggle = (
      label: string,
      active: boolean,
      onPress: typeof FormActionsSectionMessage.Type
    ) =>
      Button(h, {
        onPress,
        size: "touch",
        variant: active ? "default" : "secondary",
      })
        .attr("aria-pressed", active ? "true" : "false")
        .children(label);

    return h.div.class("flex flex-col gap-6").children(
      h.div
        .class("flex flex-wrap gap-2")
        .children(
          toggle("Busy", model.busy, FormActionsSectionMessage.ToggledBusy()),
          toggle(
            "Back",
            model.withBack,
            FormActionsSectionMessage.ToggledBack()
          ),
          toggle(
            "Keyboard open",
            model.keyboardOpen,
            FormActionsSectionMessage.ToggledKeyboard()
          ),
          toggle(
            "Failed save (Retry)",
            model.failed,
            FormActionsSectionMessage.ToggledFailed()
          )
        ),
      h.section.class("flex flex-col gap-3").children(
        h.h3
          .class("text-base font-semibold")
          .children("Phone — floating button and keyboard bar"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            `Submitted ${model.submittedPhone} times · back ${model.back} times · next ${model.next} times · suggestion ${model.suggested} times`
          ),
        Form(h, {
          key: "form-1",
          onEmit: {
            Submitted: () => FormActionsSectionMessage.PhoneSubmitted(),
          },
          view: (form) =>
            form
              .root(
                h.form.class("flex flex-col gap-3 rounded-panel bg-card p-4")
              )
              .children(
                h.p.class("m-0").children("Name"),
                h.p.class("m-0 text-muted-foreground").children("Dewi Lestari"),
                FormActionsSpacer(h, {
                  insetBottom: 0,
                  keyboardHeight: model.keyboardOpen ? 226 : 0,
                  placement: "phone",
                  withBack: model.withBack,
                }),
                FormActions(h, {
                  back: model.withBack
                    ? {
                        label: "Back",
                        onPress: FormActionsSectionMessage.BackPressed(),
                      }
                    : undefined,
                  keyboardHeight: model.keyboardOpen ? 226 : 0,
                  next: model.keyboardOpen
                    ? {
                        onPress: FormActionsSectionMessage.NextPressed(),
                      }
                    : undefined,
                  placement: "phone",
                  submit: {
                    busy: model.busy,
                    busyLabel: "Saving…",
                    icon: Plus,
                    id: "gallery-phone-submit-btn",
                    label: "Save",
                  },
                  suggestions: model.keyboardOpen
                    ? [
                        {
                          label: "Alpha",
                          onPress:
                            FormActionsSectionMessage.SuggestionPressed(),
                        },
                        {
                          label: "Beta",
                          onPress:
                            FormActionsSectionMessage.SuggestionPressed(),
                        },
                      ]
                    : undefined,
                })
              ),
        })
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("text-base font-semibold").children("Phone — keyboard open"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "Suggestions, then Next, then the filled submit, 36px tall above the keyboard."
          ),
        Form(h, {
          key: "form-2",
          onEmit: {
            Submitted: () => FormActionsSectionMessage.PhoneSubmitted(),
          },
          view: (form) =>
            form
              .root(
                h.form.class("flex flex-col gap-3 rounded-panel bg-card p-4")
              )
              .children(
                h.p.class("m-0").children("Always with the keyboard up"),
                FormActions(h, {
                  keyboardHeight: 226,
                  next: {
                    onPress: FormActionsSectionMessage.NextPressed(),
                  },
                  placement: "phone",
                  submit: {
                    busy: model.busy,
                    busyLabel: "Saving…",
                    id: "gallery-keyboard-submit-btn",
                    label: "Save",
                  },
                  suggestions: [
                    {
                      label: "City Air",
                      onPress: FormActionsSectionMessage.SuggestionPressed(),
                    },
                  ],
                })
              ),
        })
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("text-base font-semibold").children("Footer"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            `Submitted ${model.submittedFooter} times · cancelled ${model.cancelled} times`
          ),
        Form(h, {
          key: "form-3",
          onEmit: {
            Submitted: () => FormActionsSectionMessage.FooterSubmitted(),
          },
          view: (form) =>
            form
              .root(
                h.form.class("flex flex-col gap-3 rounded-panel bg-card p-4")
              )
              .children(
                h.p
                  .class("m-0")
                  .children("Cancel, then the submit, at the end"),
                FormActions(h, {
                  cancel: {
                    label: "Cancel",
                    onPress: FormActionsSectionMessage.CancelPressed(),
                  },
                  placement: "footer",
                  submit: {
                    busy: model.busy,
                    busyLabel: "Saving…",
                    id: "gallery-footer-submit-btn",
                    label: model.failed ? "Retry" : "Save",
                  },
                })
              ),
        })
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("text-base font-semibold").children("Discard dialog"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("A bottom sheet on a phone, a centred dialog on desktop."),
        Button(h, {
          onPress: FormActionsSectionMessage.DiscardOpened(),
          size: "touch",
          variant: "secondary",
        }).children("Discard draft"),
        DiscardDialog(h, {
          description: "You moved the due date and have not saved it.",
          id: "gallery-discard",
          onDiscard: FormActionsSectionMessage.DiscardClosed(),
          onKeepEditing: FormActionsSectionMessage.DiscardClosed(),
          open: model.discardOpen,
        })
      )
    );
  },
});
