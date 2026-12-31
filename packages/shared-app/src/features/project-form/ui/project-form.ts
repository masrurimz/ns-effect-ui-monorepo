import { HueSchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Router, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { Check, Plus } from "lucide";

import { Device } from "../../../shared/device/index.ts";
import {
  AddRowButton,
  compactInputFor,
  DateRow,
  DiscardDialog,
  dueDraftForValue,
  endQuickPicks,
  FormActions,
  FormActionsSpacer,
  FormCard,
  formPlacementFor,
  FormPair,
  FormRowFrame,
  FormRowLabel,
  FormSection,
  HuePicker,
  MoneyRow,
  pickerSurface,
  startQuickPicks,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";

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
const DateFieldSchema = Schema.Literals(["endsOn", "startsOn"]);

const DatePickerSchema = Schema.Struct({
  draft: Schema.NullOr(Schema.String),
  month: Schema.String,
  open: Schema.Boolean,
});

type DatePicker = typeof DatePickerSchema.Type;

const ProjectFormMessageSchema = UiSchema.TaggedEnum({
  ChangedBudget: { value: Schema.NullOr(Schema.Finite) },
  ChangedField: { name: FieldNameSchema, value: Schema.String },
  ClickedCancel: {},
  DateDraftChanged: {
    name: DateFieldSchema,
    value: Schema.NullOr(Schema.String),
  },
  DateMonthChanged: { month: Schema.String, name: DateFieldSchema },
  DateOpened: { name: DateFieldSchema, open: Schema.Boolean },
  DatePicked: { name: DateFieldSchema, value: Schema.String },
  DiscardConfirmed: {},
  KeepEditing: {},
  RevealedNote: {},
  Leaving: { attempt: Router.Attempt },
  PickedHue: { hue: HueSchema },
  Submitted: {},
});

const ProjectFormEventsSchema = UiSchema.TaggedEnum({
  Cancelled: {},
  Submitted: { draft: ProjectDraftSchema },
});

const dateOrNull = (value: string): string | null =>
  value === "" ? null : value;

const monthOf = (value: string): string => `${Str.slice(value, 0, 7)}-01`;

const datePickerInit = (value: string | null): DatePicker => ({
  draft: null,
  month: value === null || value === "" ? "" : monthOf(value),
  open: false,
});

interface FieldValues {
  readonly endsOn: string;
  readonly name: string;
  readonly note: string;
  readonly startsOn: string;
}

const fieldValues = (
  form: typeof ProjectValidation.State.Type
): FieldValues => {
  const { fields } = ProjectValidation.validate(form);

  return {
    endsOn: fields.endsOn.value,
    name: fields.name.value,
    note: fields.note.value,
    startsOn: fields.startsOn.value,
  };
};

const isDirty = (
  draft: ProjectDraft,
  values: FieldValues,
  budget: number | null,
  hue: ProjectDraft["hue"]
): boolean =>
  values.name !== draft.name ||
  values.note !== draft.note ||
  values.startsOn !== (draft.startsOn ?? "") ||
  values.endsOn !== (draft.endsOn ?? "") ||
  budget !== draft.budget ||
  hue !== draft.hue;

const formHues = {
  blue: "hue-blue",
  honey: "hue-honey",
  indigo: "hue-indigo",
  none: "",
  plum: "hue-plum",
  slate: "hue-slate",
  violet: "hue-violet",
} as const;

export const ProjectForm = Html.component({
  events: ProjectFormEventsSchema,
  message: ProjectFormMessageSchema,
  model: Schema.Struct({
    budget: Schema.NullOr(Schema.Finite),
    dirty: Schema.Boolean,
    discardOpen: Schema.Boolean,
    endPicker: DatePickerSchema,
    form: ProjectValidation.State,
    hue: Schema.NullOr(HueSchema),
    leaving: Schema.NullOr(Router.Attempt),
    noteOpen: Schema.Boolean,
    startPicker: DatePickerSchema,
  }),
  name: "ProjectForm",
  props: Schema.Struct({
    draft: ProjectDraftSchema,
    failure: Schema.String,
    saving: Schema.Boolean,
    showBudget: Schema.Boolean,
    submitLabel: Schema.String,
  }),
  reads: { device: Device },
}).make({
  init: ({ props: { draft } }) => ({
    budget: draft.budget,
    dirty: false,
    discardOpen: false,
    endPicker: datePickerInit(draft.endsOn),
    form: ProjectValidation.init({
      endsOn: draft.endsOn ?? "",
      name: draft.name,
      note: draft.note,
      startsOn: draft.startsOn ?? "",
    }),
    hue: draft.hue,
    leaving: null,
    noteOpen: draft.note !== "",
    startPicker: datePickerInit(draft.startsOn),
  }),
  subscriptions: ({ model, props }) =>
    model.dirty && !props.saving
      ? [
          Router.blocked("project-form", (attempt) =>
            ProjectFormMessageSchema.Leaving({ attempt })
          ),
        ]
      : [],
  update: {
    ChangedBudget: ($, { value }) =>
      $.evolve({
        budget: value,
        dirty: isDirty(
          $.props.draft,
          fieldValues($.model.form),
          value,
          $.model.hue
        ),
      }),
    ChangedField: ($, { name, value }) => {
      const form = ProjectValidation.change($.model.form, name, value);

      return $.evolve({
        dirty: isDirty(
          $.props.draft,
          fieldValues(form),
          $.model.budget,
          $.model.hue
        ),
        form,
      });
    },
    ClickedCancel: ($) =>
      $.model.dirty
        ? $.evolve({ discardOpen: true })
        : $.emit(ProjectFormEventsSchema.Cancelled()),
    DateDraftChanged: ($, { name, value }) =>
      name === "endsOn"
        ? $.evolve({
            endPicker: { ...$.model.endPicker, draft: value },
          })
        : $.evolve({
            startPicker: { ...$.model.startPicker, draft: value },
          }),
    DateMonthChanged: ($, { month, name }) =>
      name === "endsOn"
        ? $.evolve({ endPicker: { ...$.model.endPicker, month } })
        : $.evolve({ startPicker: { ...$.model.startPicker, month } }),
    DateOpened: ($, { name, open }) => {
      const current = fieldValues($.model.form)[name];

      const picker =
        name === "endsOn" ? $.model.endPicker : $.model.startPicker;

      const next: DatePicker = open
        ? {
            draft: current === "" ? null : current,
            month: current === "" ? picker.month : monthOf(current),
            open,
          }
        : { ...picker, open };

      return name === "endsOn"
        ? $.evolve({ endPicker: next })
        : $.evolve({ startPicker: next });
    },
    DatePicked: ($, { name, value }) => {
      const form = ProjectValidation.change($.model.form, name, value);

      const picker =
        name === "endsOn" ? $.model.endPicker : $.model.startPicker;

      const next: DatePicker = {
        draft: value === "" ? null : value,
        month: value === "" ? picker.month : monthOf(value),
        open: false,
      };

      const dirty = isDirty(
        $.props.draft,
        fieldValues(form),
        $.model.budget,
        $.model.hue
      );

      return name === "endsOn"
        ? $.evolve({ dirty, endPicker: next, form })
        : $.evolve({ dirty, form, startPicker: next });
    },
    DiscardConfirmed: ($) => {
      const attempt = $.model.leaving;

      return attempt === null
        ? $.evolve({ dirty: false, discardOpen: false }).emit(
            ProjectFormEventsSchema.Cancelled()
          )
        : $.evolve({ dirty: false, discardOpen: false, leaving: null }).run(
            Router.Retry.make({ attempt }).pipe(Command.asNoop)
          );
    },
    KeepEditing: ($) => $.evolve({ discardOpen: false, leaving: null }),
    RevealedNote: ($) => $.evolve({ noteOpen: true }),
    Leaving: ($, { attempt }) =>
      $.evolve({ discardOpen: true, leaving: attempt }),
    PickedHue: ($, { hue }) =>
      $.evolve({
        dirty: isDirty(
          $.props.draft,
          fieldValues($.model.form),
          $.model.budget,
          hue
        ),
        hue,
      }),
    Submitted: ($) => {
      const form = ProjectValidation.submit($.model.form);

      return Option.match(ProjectValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: (value) =>
          $.props.saving
            ? $.evolve({ form })
            : $.evolve({
                dirty: false,
                discardOpen: false,
                form,
                leaving: null,
              }).emit(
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

    const { device } = h.reads;
    const surface = pickerSurface(compactInputFor(device));
    const placement = formPlacementFor(device);

    const today = DateTime.formatIsoDateUtc(
      dueDraftForValue(null, device.timeZone, DateTime.nowUnsafe()).month
    );

    const errorOf = (name: typeof FieldNameSchema.Type) => {
      const field = fields[name];

      return Predicate.isTagged("Invalid")(field) ? field.errors[0] : undefined;
    };

    const dateRow = (name: "endsOn" | "startsOn", label: string) => {
      const picker = name === "endsOn" ? model.endPicker : model.startPicker;

      return DateRow(h, {
        draft: picker.draft,
        error: errorOf(name),
        id: `project-${name}`,
        label,
        month: picker.month,
        onChange: (value) =>
          ProjectFormMessageSchema.DatePicked({ name, value }),
        onDraftChange: (value) =>
          ProjectFormMessageSchema.DateDraftChanged({ name, value }),
        onMonthChange: (month) =>
          ProjectFormMessageSchema.DateMonthChanged({ month, name }),
        onOpenChange: (open) =>
          ProjectFormMessageSchema.DateOpened({ name, open }),
        open: picker.open,
        optional: name === "endsOn",
        picks:
          name === "endsOn"
            ? endQuickPicks(
                fields.startsOn.value === "" ? today : fields.startsOn.value
              )
            : startQuickPicks(today),
        surface,
        value: fields[name].value,
      });
    };

    const noteVisible = model.noteOpen || fields.note.value !== "";

    return Form(h, {
      onEmit: { Submitted: () => ProjectFormMessageSchema.Submitted() },
      view: (form) =>
        h.div.class(formHues[model.hue ?? "none"]).children(
          form.root(h.form.class("flex flex-col gap-4")).children(
            FormCard(h, {
              children: [
                TextRow(h, {
                  error: errorOf("name"),
                  id: "project-name",
                  label: "Name",
                  name: "name",
                  onInput: (value) =>
                    ProjectFormMessageSchema.ChangedField({
                      name: "name",
                      value,
                    }),
                  size: "hero",
                  value: fields.name.value,
                }),
              ],
            }),
            FormCard(h, {
              children: [
                FormRowFrame(h, {
                  label: h.label
                    .class(
                      "text-rowlabel text-muted-foreground group-has-[:focus-visible]/row:text-brand"
                    )
                    .children(FormRowLabel(h, { label: "Colour" })),
                  control: HuePicker(h, {
                    label: "Colour",
                    name: "project-hue",
                    onPicked: (hue) =>
                      ProjectFormMessageSchema.PickedHue({ hue }),
                    shapeOf: fields.name.value,
                    value: model.hue,
                    variant: "compact",
                  }),
                }),
              ],
            }),
            FormSection(h, {
              children: [
                FormCard(h, {
                  children: [
                    FormPair(h, {
                      children: [
                        dateRow("startsOn", "Start"),
                        dateRow("endsOn", "End"),
                      ],
                    }),
                    ...(h.props.showBudget
                      ? [
                          MoneyRow(h, {
                            id: "project-budget",
                            label: "Budget",
                            name: "budget",
                            onInput: (value) =>
                              ProjectFormMessageSchema.ChangedBudget({
                                value: value === "" ? null : Number(value),
                              }),
                            optional: true,
                            value:
                              model.budget === null ? "" : String(model.budget),
                          }),
                        ]
                      : []),
                    ...(noteVisible
                      ? [
                          TextRow(h, {
                            autofocus:
                              model.noteOpen && fields.note.value === "",
                            error: errorOf("note"),
                            id: "project-note",
                            label: "Note",
                            multiline: true,
                            name: "note",
                            onInput: (value) =>
                              ProjectFormMessageSchema.ChangedField({
                                name: "note",
                                value,
                              }),
                            optional: true,
                            value: fields.note.value,
                          }),
                        ]
                      : []),
                  ],
                }),
                ...(noteVisible
                  ? []
                  : [
                      AddRowButton(h, {
                        label: "Add a note",
                        onPress: ProjectFormMessageSchema.RevealedNote(),
                      }),
                    ]),
              ],
              title: "Time and money",
            }),
            h.props.failure === ""
              ? null
              : h.p
                  .attr("role", "alert")
                  .class("m-0 text-sm text-destructive")
                  .children(h.props.failure),
            FormActionsSpacer(h, {
              insetBottom: device.insetBottom,
              keyboardHeight: device.keyboardHeight,
              placement,
            }),
            FormActions(h, {
              cancel: {
                label: "Cancel",
                onPress: ProjectFormMessageSchema.ClickedCancel(),
              },
              insetBottom: device.insetBottom,
              keyboardHeight: device.keyboardHeight,
              placement,
              submit: {
                busy: h.props.saving,
                icon: h.props.submitLabel === "Create" ? Plus : Check,
                id: "submit-project-btn",
                label: h.props.submitLabel,
              },
            }),
            DiscardDialog(h, {
              id: "project-discard",
              onDiscard: ProjectFormMessageSchema.DiscardConfirmed(),
              onKeepEditing: ProjectFormMessageSchema.KeepEditing(),
              open: model.discardOpen,
            })
          )
        ),
    });
  },
});
