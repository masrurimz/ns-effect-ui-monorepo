import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  CheckboxIndicator,
  CheckboxLabel,
  CheckboxRoot,
} from "@ns-effect-ui/shared/ui/checkbox";
import {
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldRoot,
} from "@ns-effect-ui/shared/ui/field";
import {
  FieldsetDescription,
  FieldsetLegend,
  FieldsetRoot,
} from "@ns-effect-ui/shared/ui/fieldset";
import {
  FormActions,
  FormRoot,
  FormStatus,
} from "@ns-effect-ui/shared/ui/form";
import { Input } from "@ns-effect-ui/shared/ui/input";
import { Switch, SwitchLabel } from "@ns-effect-ui/shared/ui/switch";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Checkbox, Field, Fieldset, Form } from "effect/ui/kit";
import { ClipboardList } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const FieldMessage = UiSchema.TaggedEnum({
  EmailUpdated: { value: Schema.String },
  NameUpdated: { value: Schema.String },
  Saved: {},
  ReminderToggled: { checked: Schema.Boolean },
});

const FieldModel = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
  reminder: Schema.Boolean,
  saved: Schema.Boolean,
});

const FieldComponent = Html.component({
  message: FieldMessage,
  model: FieldModel,
  name: "FieldSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    email: "dewi@lestari",
    name: "Toko Bangunan Jaya",
    reminder: true,
    saved: false,
  }),
  update: {
    EmailUpdated: ($, { value }) => $.evolve({ email: value }),
    NameUpdated: ($, { value }) => $.evolve({ name: value }),
    ReminderToggled: ($, { checked }) => $.evolve({ reminder: checked }),
    Saved: ($) => $.evolve({ saved: true }),
  },
  view: (h, model) =>
    h.div.class("flex max-w-md min-w-0 flex-col gap-4").children(
      Field(h, {
        key: "field-supplier",
        props: { described: true, id: "field-supplier" },
        view: (field) =>
          FieldRoot(h, field).children(
            FieldLabel(h, field).children("Supplier"),
            field
              .control(
                Input(h, {
                  onUpdate: ({ value }) => FieldMessage.NameUpdated({ value }),
                  props: { value: model.name },
                  size: "touch",
                })
              )
              .attrs({ id: "field-supplier", name: "supplier" }),
            FieldDescription(h, field).children(
              "The shop that supplied the material."
            )
          ),
      }),
      Field(h, {
        key: "field-email",
        props: { described: true, id: "field-email", invalid: true },
        view: (field) =>
          FieldRoot(h, field).children(
            FieldLabel(h, field).children("Email"),
            field
              .control(
                Input(h, {
                  onUpdate: ({ value }) => FieldMessage.EmailUpdated({ value }),
                  props: { value: model.email },
                })
              )
              .attrs({ id: "field-email", name: "email", type: "email" }),
            FieldError(h, field)?.children(
              "Enter the full address, such as dewi@lestari.example."
            ) ?? null
          ),
      }),
      Field(h, {
        key: "field-reminder",
        props: { described: true, id: "field-reminder" },
        view: (field) =>
          FieldRoot(h, field, { orientation: "horizontal" }).children(
            FieldContent(h).children(
              FieldLabel(h, field).children("Remind me"),
              FieldDescription(h, field).children(
                "One note the day before the visit."
              )
            ),
            SwitchLabel(h).children(
              Switch(h, {
                onToggle: ({ checked }) =>
                  FieldMessage.ReminderToggled({ checked }),
                props: { checked: model.reminder },
              }).attr("aria-label", "Remind me"),
              model.reminder ? "On" : "Off"
            )
          ),
      }),
      Form(h, {
        key: "field-form",
        onEmit: {
          Submitted: () => FieldMessage.Saved(),
        },
        view: (form) =>
          FormRoot(h, form).children(
            Field(h, {
              key: "field-form-name",
              props: { id: "field-form-name" },
              view: (field) =>
                FieldRoot(h, field).children(
                  FieldLabel(h, field).children("Supplier"),
                  field
                    .control(
                      Input(h, {
                        onUpdate: ({ value }) =>
                          FieldMessage.NameUpdated({ value }),
                        props: { value: model.name },
                      })
                    )
                    .attrs({ id: "field-form-name", name: "supplier" })
                ),
            }),
            FormActions(h).children(
              Button(h, { variant: "secondary" }).children("Cancel"),
              Button(h, { variant: "brand-solid" }).children("Save"),
              FormStatus(h).children(model.saved ? "Saved" : "")
            )
          ),
      })
    ),
});

const interactive: KitView = (h) =>
  FieldComponent(h, { key: "field-specimen", props: {} });

const groupAndFieldset: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-4").children(
    Fieldset(h, {
      key: "fieldset-card",
      view: (fieldset) =>
        FieldsetRoot(h, fieldset, { variant: "card" }).children(
          FieldsetLegend(h, fieldset, { variant: "card" }).children(
            "Site visit"
          ),
          FieldsetDescription(h).children(
            "What Pak Asep checks before the roof work starts."
          ),
          Field(h, {
            key: "fieldset-checks",
            props: { id: "fieldset-checks" },
            view: (field) =>
              FieldRoot(h, field).children(
                FieldLegend(h, field).children("Checks"),
                field.group(
                  h.div.class("flex min-w-0 flex-col gap-2").children(
                    CheckboxLabel(h).children(
                      Checkbox(h, {
                        key: "fieldset-check-roof",
                        onEmit: {
                          Toggled: (): undefined => undefined,
                        },
                        props: { checked: true, value: "roof" },
                        view: (checkbox) =>
                          CheckboxRoot(h, checkbox).children(
                            CheckboxIndicator(h, checkbox)
                          ),
                      }),
                      "Roof pitch checked"
                    ),
                    CheckboxLabel(h).children(
                      Checkbox(h, {
                        key: "fieldset-check-material",
                        onEmit: {
                          Toggled: (): undefined => undefined,
                        },
                        props: { checked: false, value: "material" },
                        view: (checkbox) =>
                          CheckboxRoot(h, checkbox).children(
                            CheckboxIndicator(h, checkbox)
                          ),
                      }),
                      "Material delivered"
                    )
                  )
                )
              ),
          })
        ),
    }),
    Fieldset(h, {
      key: "fieldset-plain",
      view: (fieldset) =>
        FieldsetRoot(h, fieldset, { variant: "default" }).children(
          FieldsetLegend(h, fieldset).children("Site visit"),
          FieldsetDescription(h).children(
            "No border. The legend names the fields below."
          )
        ),
    })
  );

const horizontal: KitView = (h) =>
  Field(h, {
    key: "field-horizontal",
    props: { described: true, id: "field-horizontal" },
    view: (field) =>
      FieldRoot(h, field, { orientation: "horizontal" }).children(
        FieldContent(h).children(
          FieldLabel(h, field).children("Notifications"),
          FieldDescription(h, field).children("Weekly report on Mondays.")
        ),
        SwitchLabel(h).children(
          Switch(h, {
            onToggle: (): undefined => undefined,
            props: { checked: true },
          }).attr("aria-label", "Notifications"),
          "On"
        )
      ),
  });

const cover: KitView = (h) =>
  Field(h, {
    key: "field-cover",
    props: { described: true, id: "field-cover" },
    view: (field) =>
      FieldRoot(h, field).children(
        FieldLabel(h, field).children("Supplier"),
        FieldContent(h).children(
          Input(h, {
            onUpdate: (): undefined => undefined,
            props: { value: "Toko Bangunan Jaya" },
          }).attr("aria-label", "Supplier"),
          FieldDescription(h, field).children("The shop for the roof work.")
        )
      ),
  });

export const fieldPage: PartPage = {
  cover,
  files: ["field", "fieldset", "form"],
  group: "Inputs",
  icon: ClipboardList,
  id: "field",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Type in the fields. The email shows an error, the switch is a horizontal field, and the form saves.",
      title: "Interactive",
      view: interactive,
    },
    {
      name: "groupAndFieldset",
      note: "A fieldset with a card look, and one with no border.",
      title: "Groups and fieldsets",
      view: groupAndFieldset,
    },
    { name: "horizontal", title: "Horizontal", view: horizontal },
  ],
  summary: "A label, a control, and help or an error under it.",
  title: "Field",
  usage: [
    {
      good: true,
      text: "Label, control, help in one field.",
      view: (h) =>
        Field(h, {
          key: "field-usage-good",
          props: { described: true, id: "field-usage-good" },
          view: (field) =>
            FieldRoot(h, field).children(
              FieldLabel(h, field).children("Supplier"),
              field
                .control(
                  Input(h, {
                    onUpdate: (): undefined => undefined,
                    props: { value: "Toko Bangunan Jaya" },
                  })
                )
                .attr("id", "field-usage-good"),
              FieldDescription(h, field).children(
                "The shop that supplied the material."
              )
            ),
        }),
    },
    {
      good: false,
      text: "A control with no label or help.",
      view: (h) =>
        Input(h, {
          onUpdate: (): undefined => undefined,
          props: { value: "Toko Bangunan Jaya" },
        }).attr("aria-label", "Supplier"),
    },
  ],
};
