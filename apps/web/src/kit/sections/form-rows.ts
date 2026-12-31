import {
  AddRowButton,
  DatePicker,
  dueQuickPicks,
  FormCard,
  FormPair,
  FormRowFrame,
  FormRowLabel,
  FormSection,
  HuePicker,
  MoneyRow,
  pickerSurface,
  TextRow,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

const FormRowsMessage = UiSchema.TaggedEnum({
  DateChanged: { value: Schema.String },
  DateDraft: { value: Schema.NullOr(Schema.String) },
  DateOpen: { open: Schema.Boolean },
  EmailChanged: { value: Schema.String },
  MoneyChanged: { value: Schema.String },
  NoteChanged: { value: Schema.String },
  PhoneChanged: { value: Schema.String },
  RemindChanged: { value: Schema.String },
  SpecimenChanged: { value: Schema.String },
  Submitted: {},
  SurfaceToggled: {},
  TitleChanged: { value: Schema.String },
});

const FormRowsModel = Schema.Struct({
  dateDraft: Schema.NullOr(Schema.String),
  dateOpen: Schema.Boolean,
  dateValue: Schema.String,
  email: Schema.String,
  money: Schema.String,
  note: Schema.String,
  phone: Schema.String,
  phoneSurface: Schema.Boolean,
  remind: Schema.String,
  submitted: Schema.Boolean,
  title: Schema.String,
});

export const FormRowsSection = Html.component({
  message: FormRowsMessage,
  model: FormRowsModel,
  name: "FormRowsSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    dateDraft: null,
    dateOpen: false,
    dateValue: "2026-12-31",
    email: "raka@example",
    money: "",
    note: "Roof first, then the kitchen",
    phone: "812 3456 7890",
    phoneSurface: false,
    remind: "3",
    submitted: false,
    title: "",
  }),
  update: {
    DateChanged: ($, { value }) =>
      $.evolve({
        dateDraft: value === "" ? null : value,
        dateOpen: false,
        dateValue: value,
      }),
    DateDraft: ($, { value }) => $.evolve({ dateDraft: value }),
    DateOpen: ($, { open }) => {
      let { dateDraft } = $.model;

      if (open) {
        dateDraft = $.model.dateValue === "" ? null : $.model.dateValue;
      }

      return $.evolve({ dateDraft, dateOpen: open });
    },
    EmailChanged: ($, { value }) => $.evolve({ email: value }),
    MoneyChanged: ($, { value }) => $.evolve({ money: value }),
    NoteChanged: ($, { value }) => $.evolve({ note: value }),
    PhoneChanged: ($, { value }) => $.evolve({ phone: value }),
    RemindChanged: ($, { value }) => $.evolve({ remind: value }),
    SpecimenChanged: ($) => $.model,
    Submitted: ($) => $.evolve({ submitted: true }),
    SurfaceToggled: ($) => $.evolve({ phoneSurface: (surface) => !surface }),
    TitleChanged: ($, { value }) => $.evolve({ title: value }),
  },
  view: (h, model) => {
    const surface = pickerSurface({
      host: "web",
      pointer: model.phoneSurface ? "coarse" : "fine",
      width: model.phoneSurface ? 390 : 1024,
    });

    const specimenOpen = (open: boolean) =>
      FormRowsMessage.SpecimenChanged({ value: String(open) });

    const galleryPicks = dueQuickPicks("2026-12-15");

    return h.div.class("flex min-w-0 flex-col gap-6").children(
      Button(h, {
        onPress: FormRowsMessage.SurfaceToggled(),
        size: "touch",
        variant: "secondary",
      }).children(
        model.phoneSurface
          ? "Date surface: sheet (phone)"
          : "Date surface: popover (wide)"
      ),
      FormSection(h, {
        children: [
          FormCard(h, {
            children: [
              TextRow(h, {
                autofocus: true,
                error:
                  model.submitted && model.title === ""
                    ? "Give the task a title"
                    : undefined,
                id: "gallery-hero-title",
                label: "Title",
                onInput: (value) => FormRowsMessage.TitleChanged({ value }),
                placeholder: "What needs doing?",
                size: "hero",
                value: model.title,
              }),
              TextRow(h, {
                id: "gallery-hero-filled",
                label: "Title",
                locked: true,
                onInput: (value) => FormRowsMessage.SpecimenChanged({ value }),
                size: "hero",
                value: "Order the lamps",
              }),
              TextRow(h, {
                id: "gallery-hero-pencil",
                label: "Title",
                onInput: (value) => FormRowsMessage.SpecimenChanged({ value }),
                size: "hero",
                value: "Order the lamps",
              }),
              TextRow(h, {
                error: "Give the task a title",
                id: "gallery-hero-wrong",
                label: "Title",
                onInput: (value) => FormRowsMessage.TitleChanged({ value }),
                placeholder: "What needs doing?",
                size: "hero",
                value: model.title,
              }),
            ],
          }),
          AddRowButton(h, {
            label: "Add notes",
            onPress: FormRowsMessage.SpecimenChanged({ value: "add-note" }),
          }),
          Button(h, {
            onPress: FormRowsMessage.Submitted(),
            size: "touch",
          }).children("Submit hero"),
        ],
        title: "Big first value",
        trailing: h.span
          .class("text-sm text-muted-foreground")
          .children("Submit while empty"),
      }),
      FormSection(h, {
        children: [
          FormCard(h, {
            children: [
              TextRow(h, {
                help: "They must sign in with this email",
                id: "gallery-email",
                label: "Email",
                onClear: () => FormRowsMessage.EmailChanged({ value: "" }),
                onInput: (value) => FormRowsMessage.EmailChanged({ value }),
                placeholder: "name@example.com",
                value: model.email,
              }),
              TextRow(h, {
                error: "Add the part after the dot, like .com",
                id: "gallery-email-wrong",
                label: "Email",
                onInput: (value) => FormRowsMessage.EmailChanged({ value }),
                value: model.email,
              }),
              TextRow(h, {
                help: "Only the project chair can edit",
                id: "gallery-email-locked",
                label: "Email",
                locked: true,
                onInput: (value) => FormRowsMessage.SpecimenChanged({ value }),
                value: "raka@example.com",
              }),
              TextRow(h, {
                help: "Keep it short",
                id: "gallery-note",
                label: "Note",
                maxLength: 120,
                multiline: true,
                onInput: (value) => FormRowsMessage.NoteChanged({ value }),
                optional: true,
                placeholder: "Roof first, then the kitchen",
                value: model.note,
              }),
              TextRow(h, {
                id: "gallery-phone",
                inputType: "tel",
                label: "Phone",
                onInput: (value) => FormRowsMessage.PhoneChanged({ value }),
                prefix: "+62",
                value: model.phone,
              }),
              TextRow(h, {
                id: "gallery-remind",
                label: "Remind me",
                onInput: (value) => FormRowsMessage.RemindChanged({ value }),
                suffix: "days before",
                value: model.remind,
              }),
            ],
          }),
        ],
        title: "Text",
      }),
      FormSection(h, {
        children: [
          FormCard(h, {
            children: [
              MoneyRow(h, {
                id: "gallery-money",
                label: "Budget",
                onClear: () => FormRowsMessage.MoneyChanged({ value: "" }),
                onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
                optional: true,
                value: model.money,
              }),
              MoneyRow(h, {
                error:
                  model.money === "" ? "Enter an amount above 0" : undefined,
                id: "gallery-money-wrong",
                label: "Amount",
                onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
                value: model.money,
              }),
              MoneyRow(h, {
                id: "gallery-money-locked",
                label: "Budget",
                locked: true,
                onInput: (value) => FormRowsMessage.SpecimenChanged({ value }),
                optional: true,
                value: "240000000",
              }),
              MoneyRow(h, {
                id: "gallery-money-hero",
                label: "Amount",
                onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
                size: "hero",
                value: model.money,
              }),
            ],
          }),
        ],
        title: "Money",
      }),
      FormSection(h, {
        children: [
          FormCard(h, {
            children: [
              DatePicker(h, {
                draft: model.dateDraft,
                id: "gallery-date",
                precision: "day",
                label: "Due",
                max: "2027-12-31",
                min: "2026-01-01",
                onChange: (value) => FormRowsMessage.DateChanged({ value }),
                onDraftChange: (value) => FormRowsMessage.DateDraft({ value }),
                onOpenChange: (open) => FormRowsMessage.DateOpen({ open }),
                open: model.dateOpen,
                optional: true,
                picks: galleryPicks,
                surface,
                value: model.dateValue,
              }),
              DatePicker(h, {
                draft: model.dateDraft,
                id: "gallery-date-empty",
                precision: "day",
                label: "Due",
                onChange: (value) => FormRowsMessage.DateChanged({ value }),
                onDraftChange: (value) =>
                  FormRowsMessage.SpecimenChanged({ value: value ?? "" }),
                onOpenChange: specimenOpen,
                open: false,
                optional: true,
                picks: galleryPicks,
                surface,
                value: "",
              }),
              DatePicker(h, {
                draft: model.dateDraft,
                error: "Pick a day after the start, 12 Nov",
                id: "gallery-date-wrong",
                precision: "day",
                label: "End",
                onChange: (value) => FormRowsMessage.DateChanged({ value }),
                onDraftChange: (value) =>
                  FormRowsMessage.SpecimenChanged({ value: value ?? "" }),
                onOpenChange: specimenOpen,
                open: false,
                picks: galleryPicks,
                surface,
                value: model.dateValue,
              }),
              DatePicker(h, {
                draft: model.dateDraft,
                id: "gallery-date-locked",
                precision: "day",
                label: "Due",
                locked: true,
                onChange: (value) => FormRowsMessage.SpecimenChanged({ value }),
                onDraftChange: (value) =>
                  FormRowsMessage.SpecimenChanged({ value: value ?? "" }),
                onOpenChange: specimenOpen,
                open: false,
                picks: galleryPicks,
                surface,
                value: "2026-12-31",
              }),
            ],
          }),
        ],
        title: "Date",
      }),
      FormSection(h, {
        children: [
          FormCard(h, {
            children: [
              FormRowFrame(h, {
                label: h.span
                  .class(
                    "text-[12.5px] leading-4 font-medium text-muted-foreground"
                  )
                  .children(FormRowLabel(h, { label: "Colour" })),
                control: HuePicker(h, {
                  label: "Colour",
                  name: "gallery-colour",
                  onPicked: (hue) =>
                    FormRowsMessage.SpecimenChanged({ value: hue }),
                  shapeOf: "Rumah Lestari",
                  value: "plum",
                  variant: "compact",
                }),
              }),
            ],
          }),
        ],
        title: "Colour",
      }),
      FormSection(h, {
        children: [
          FormCard(h, {
            children: [
              FormPair(h, {
                children: [
                  DatePicker(h, {
                    draft: model.dateDraft,
                    id: "gallery-pair-start",
                    precision: "day",
                    label: "Start",
                    onChange: (value) => FormRowsMessage.DateChanged({ value }),
                    onDraftChange: (value) =>
                      FormRowsMessage.SpecimenChanged({
                        value: value ?? "",
                      }),
                    onOpenChange: specimenOpen,
                    open: false,
                    picks: galleryPicks,
                    surface,
                    value: model.dateValue,
                  }),
                  DatePicker(h, {
                    draft: model.dateDraft,
                    id: "gallery-pair-end",
                    precision: "day",
                    label: "End",
                    onChange: (value) => FormRowsMessage.DateChanged({ value }),
                    onDraftChange: (value) =>
                      FormRowsMessage.SpecimenChanged({
                        value: value ?? "",
                      }),
                    onOpenChange: specimenOpen,
                    open: false,
                    optional: true,
                    picks: galleryPicks,
                    surface,
                    value: "",
                  }),
                ],
              }),
              MoneyRow(h, {
                id: "gallery-pair-money",
                label: "Budget",
                onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
                optional: true,
                value: model.money,
              }),
            ],
            label: "Booking",
          }),
        ],
        title: "Pairs and groups",
        trailing: h.span
          .class("text-sm text-muted-foreground")
          .children("Fieldset card"),
      })
    );
  },
});
