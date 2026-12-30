import { HueSchema } from "@ns-effect-ui/domain";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Field, Form, NumberField } from "effect/ui/kit";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
import {
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldRoot,
} from "#ui/number-field";
import { Textarea } from "#ui/textarea";

import { HuePicker, TextField } from "../../../shared/ui/blocks/index.ts";

export const ProjectDraftSchema = Schema.Struct({
  budget: Schema.NullOr(Schema.Finite),
  endsOn: Schema.NullOr(Schema.String),
  hue: Schema.NullOr(HueSchema),
  name: Schema.String,
  note: Schema.String,
  startsOn: Schema.NullOr(Schema.String),
});

type ProjectDraft = typeof ProjectDraftSchema.Type;

export const blankProject: ProjectDraft = {
  budget: null,
  endsOn: null,
  hue: null,
  name: "",
  note: "",
  startsOn: null,
};

const ProjectValidation = Validation.make({
  endsOn: {
    rules: [
      [
        (end, values) => values.startsOn === "" || end >= values.startsOn,
        "End on or after the start date",
      ],
    ],
  },
  name: {
    required: "Give the project a name",
    rules: [
      Validation.Rule.maxLength(120, "Use 120 characters or fewer"),
      [(name) => Str.trim(name).length > 0, "Give the project a name"],
    ],
  },
  note: {
    rules: [Validation.Rule.maxLength(5000, "Use 5000 characters or fewer")],
  },
  startsOn: {},
});

const FieldNameSchema = Schema.Literals(["endsOn", "name", "note", "startsOn"]);

const ProjectFormMessageSchema = UiSchema.TaggedEnum({
  ChangedBudget: { value: Schema.NullOr(Schema.Finite) },
  ChangedField: { name: FieldNameSchema, value: Schema.String },
  ClickedCancel: {},
  PickedHue: { hue: HueSchema },
  Submitted: {},
});

const ProjectFormEventsSchema = UiSchema.TaggedEnum({
  Cancelled: {},
  Submitted: { draft: ProjectDraftSchema },
});

const dateOrNull = (value: string): string | null =>
  value === "" ? null : value;

export const ProjectForm = Html.component({
  events: ProjectFormEventsSchema,
  message: ProjectFormMessageSchema,
  model: Schema.Struct({
    budget: Schema.NullOr(Schema.Finite),
    form: ProjectValidation.State,
    hue: Schema.NullOr(HueSchema),
  }),
  name: "ProjectForm",
  props: Schema.Struct({
    draft: ProjectDraftSchema,
    failure: Schema.String,
    saving: Schema.Boolean,
    showBudget: Schema.Boolean,
    submitLabel: Schema.String,
  }),
}).make({
  init: ({ props: { draft } }) => ({
    budget: draft.budget,
    form: ProjectValidation.init({
      endsOn: draft.endsOn ?? "",
      name: draft.name,
      note: draft.note,
      startsOn: draft.startsOn ?? "",
    }),
    hue: draft.hue,
  }),
  update: {
    ChangedBudget: ($, { value }) => $.evolve({ budget: value }),
    ChangedField: ($, { name, value }) =>
      $.evolve({ form: ProjectValidation.change(name, value) }),
    ClickedCancel: ($) => $.emit(ProjectFormEventsSchema.Cancelled()),
    PickedHue: ($, { hue }) => $.evolve({ hue }),
    Submitted: ($) => {
      const form = ProjectValidation.submit($.model.form);

      return Option.match(ProjectValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: (value) =>
          $.props.saving
            ? $.evolve({ form })
            : $.evolve({ form }).emit(
                ProjectFormEventsSchema.Submitted({
                  draft: {
                    budget: $.model.budget,
                    endsOn: dateOrNull(value.endsOn),
                    hue: $.model.hue,
                    name: Str.trim(value.name),
                    note: value.note,
                    startsOn: dateOrNull(value.startsOn),
                  },
                })
              ),
      });
    },
  },
  view: (h, model) => {
    const { fields } = ProjectValidation.validate(model.form);

    const errorOf = (name: typeof FieldNameSchema.Type) => {
      const field = fields[name];

      return Predicate.isTagged("Invalid")(field) ? field.errors[0] : undefined;
    };

    const text = (
      name: "endsOn" | "name" | "startsOn",
      label: string,
      inputType: "date" | "text"
    ) =>
      TextField(h, {
        error: errorOf(name),
        id: `project-${name}`,
        inputType,
        label,
        name,
        onInput: (value) =>
          ProjectFormMessageSchema.ChangedField({ name, value }),
        value: fields[name].value,
      });

    const budget = Field(h, {
      key: "project-budget",
      props: { id: "project-budget" },
      view: (field) =>
        FieldRoot(h, field).children(
          FieldLabel(h, field).children("Budget (IDR)"),
          NumberField(h, {
            onEmit: {
              Committed: (): undefined => undefined,
              Updated: ({ value }) =>
                ProjectFormMessageSchema.ChangedBudget({ value }),
            },
            props: { min: 0, value: model.budget },
            view: (numberField) =>
              NumberFieldRoot(h, numberField, { class: "w-full" }).children(
                NumberFieldGroup(h, numberField, { size: "touch" }).children(
                  NumberFieldDecrement(h, numberField),
                  NumberFieldInput(h, numberField).attr(
                    "aria-label",
                    "Budget (IDR)"
                  ),
                  NumberFieldIncrement(h, numberField)
                )
              ),
          })
        ),
    });

    const note = Field(h, {
      key: "project-note",
      props: { id: "project-note", invalid: errorOf("note") !== undefined },
      view: (field) =>
        FieldRoot(h, field).children(
          FieldLabel(h, field).children("Note"),
          field
            .control(Textarea(h, { size: "default" }))
            .value(fields.note.value)
            .on("input", ({ value }) =>
              ProjectFormMessageSchema.ChangedField({ name: "note", value })
            ),
          errorOf("note") === undefined
            ? null
            : FieldError(h, field)?.children(errorOf("note") ?? "")
        ),
    });

    return Form(h, {
      onEmit: { Submitted: () => ProjectFormMessageSchema.Submitted() },
      view: (form) =>
        form.root(h.form.class("flex flex-col gap-4")).children(
          Card(h, { size: "list" }).children(
            h.div.class("flex flex-col gap-4 p-4").children(
              text("name", "Name", "text"),
              note,
              h.props.showBudget ? budget : null,
              h.div
                .class("grid grid-cols-1 gap-4 min-[600px]:grid-cols-2")
                .children(
                  text("startsOn", "Start date", "date"),
                  text("endsOn", "End date", "date")
                ),
              h.div.class("flex flex-col gap-1.5").children(
                h.p.class("m-0 text-sm font-semibold").children("Colour"),
                HuePicker(h, {
                  label: "Colour",
                  name: "project-hue",
                  onPicked: (hue) =>
                    ProjectFormMessageSchema.PickedHue({ hue }),
                  shapeOf: fields.name.value,
                  value: model.hue,
                })
              )
            )
          ),
          h.props.failure === ""
            ? null
            : h.p
                .attr("role", "alert")
                .class("m-0 text-sm text-destructive")
                .children(h.props.failure),
          h.div.class("flex flex-row justify-end gap-2").children(
            Button(h, {
              onPress: ProjectFormMessageSchema.ClickedCancel(),
              size: "touch",
              variant: "secondary",
            }).children("Cancel"),
            Button(h, {
              loading: h.props.saving,
              props: { type: "submit" },
              size: "touch",
            })
              .id("submit-project-btn")
              .children(h.props.submitLabel)
          )
        ),
    });
  },
});
