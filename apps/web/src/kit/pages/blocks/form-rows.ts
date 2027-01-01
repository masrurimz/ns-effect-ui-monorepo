import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import {
  AddRowButton,
  compactInputFor,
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
  TextField,
  TextRow,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ClipboardList } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const HueLiteral = Schema.Literals([
  "blue",
  "honey",
  "indigo",
  "plum",
  "slate",
  "violet",
]);

const FormRowsMessage = UiSchema.TaggedEnum({
  DateChanged: { value: Schema.String },
  DateDraft: { value: Schema.NullOr(Schema.String) },
  DateOpen: { open: Schema.Boolean },
  EmailChanged: { value: Schema.String },
  EndChanged: { value: Schema.String },
  EndDraft: { value: Schema.NullOr(Schema.String) },
  EndOpen: { open: Schema.Boolean },
  HueChanged: { value: HueLiteral },
  Ignored: { value: Schema.String },
  MoneyChanged: { value: Schema.String },
  NoteChanged: { value: Schema.String },
  PhoneChanged: { value: Schema.String },
  RemindChanged: { value: Schema.String },
  Submitted: {},
  TitleChanged: { value: Schema.String },
});

const DateField = Schema.Struct({
  draft: Schema.NullOr(Schema.String),
  open: Schema.Boolean,
  value: Schema.String,
});

const FormRowsModel = Schema.Struct({
  date: DateField,
  email: Schema.String,
  end: DateField,
  hue: Schema.NullOr(HueLiteral),
  money: Schema.String,
  note: Schema.String,
  phone: Schema.String,
  remind: Schema.String,
  submitted: Schema.Boolean,
  title: Schema.String,
});

const initialModel = (): typeof FormRowsModel.Type => ({
  date: { draft: null, open: false, value: "2026-12-31" },
  email: "raka@example",
  end: { draft: null, open: false, value: "" },
  hue: "plum",
  money: "",
  note: "Roof first, then the kitchen",
  phone: "812 3456 7890",
  remind: "3",
  submitted: false,
  title: "",
});

const FormRowsDef = Html.component({
  message: FormRowsMessage,
  model: FormRowsModel,
  name: "FormRows",
  props: Schema.Struct({}),
  reads: { device: Device },
});

type FormRowView = (
  h: Component.Helper<typeof FormRowsDef>,
  model: typeof FormRowsModel.Type
) => View.Content<typeof FormRowsMessage.Type>;

const formRowsComponent = (name: string, view: FormRowView) =>
  Component.provide(
    Html.component({
      message: FormRowsMessage,
      model: FormRowsModel,
      name,
      props: Schema.Struct({}),
      reads: { device: Device },
    }).make({
      init: initialModel,
      update: {
        DateChanged: ($, { value }) =>
          $.evolve({
            date: {
              ...$.model.date,
              draft: value === "" ? null : value,
              open: false,
              value,
            },
          }),
        DateDraft: ($, { value }) =>
          $.evolve({ date: { ...$.model.date, draft: value } }),
        DateOpen: ($, { open }) =>
          $.evolve({
            date: {
              ...$.model.date,
              draft:
                open && $.model.date.value !== ""
                  ? $.model.date.value
                  : $.model.date.draft,
              open,
            },
          }),
        EmailChanged: ($, { value }) => $.evolve({ email: value }),
        EndChanged: ($, { value }) =>
          $.evolve({
            end: {
              ...$.model.end,
              draft: value === "" ? null : value,
              open: false,
              value,
            },
          }),
        EndDraft: ($, { value }) =>
          $.evolve({ end: { ...$.model.end, draft: value } }),
        EndOpen: ($, { open }) => $.evolve({ end: { ...$.model.end, open } }),
        HueChanged: ($, { value }) => $.evolve({ hue: value }),
        Ignored: ($) => $.evolve({}),
        MoneyChanged: ($, { value }) => $.evolve({ money: value }),
        NoteChanged: ($, { value }) => $.evolve({ note: value }),
        PhoneChanged: ($, { value }) => $.evolve({ phone: value }),
        RemindChanged: ($, { value }) => $.evolve({ remind: value }),
        Submitted: ($) => $.evolve({ submitted: true }),
        TitleChanged: ($, { value }) => $.evolve({ title: value }),
      },
      view,
    }),
    [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
  );

const ignored = (value: string) => FormRowsMessage.Ignored({ value });

const EmptyHeroTitle = formRowsComponent("EmptyHeroTitle", (h, model) =>
  h.div.class("flex flex-col gap-3").children(
    FormCard(h, {
      children: [
        TextRow(h, {
          autofocus: true,
          error:
            model.submitted && model.title === ""
              ? "Give the task a title"
              : undefined,
          id: "form-rows-hero-title-empty",
          label: "Title",
          onInput: (value) => FormRowsMessage.TitleChanged({ value }),
          placeholder: "What needs doing?",
          size: "hero",
          value: model.title,
        }),
      ],
    }),
    AddRowButton(h, { label: "Add notes", onPress: ignored("add-note") }),
    Button(h, {
      onPress: FormRowsMessage.Submitted(),
      size: "touch",
    }).children("Submit hero")
  )
);

const FilledHeroTitle = formRowsComponent("FilledHeroTitle", (h) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        id: "form-rows-hero-title-filled",
        label: "Title",
        onInput: (value) => FormRowsMessage.TitleChanged({ value }),
        size: "hero",
        value: "Order the lamps",
      }),
    ],
  })
);

const LockedRows = formRowsComponent("LockedRows", (h) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        id: "form-rows-hero-title-locked",
        label: "Title",
        locked: true,
        onInput: (value) => FormRowsMessage.TitleChanged({ value }),
        size: "hero",
        value: "Order the lamps",
      }),
      TextRow(h, {
        help: "Only the project chair can edit",
        id: "form-rows-email-locked",
        label: "Email",
        locked: true,
        onInput: (value) => FormRowsMessage.EmailChanged({ value }),
        value: "raka@example.com",
      }),
      MoneyRow(h, {
        id: "form-rows-money-locked",
        label: "Budget",
        locked: true,
        onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
        optional: true,
        value: "240000000",
      }),
    ],
  })
);

const HeroTitleError = formRowsComponent("HeroTitleError", (h, model) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        error: "Give the task a title",
        id: "form-rows-hero-title-error",
        label: "Title",
        onInput: (value) => FormRowsMessage.TitleChanged({ value }),
        placeholder: "What needs doing?",
        size: "hero",
        value: model.title,
      }),
    ],
  })
);

const EmailWithHelp = formRowsComponent("EmailWithHelp", (h, model) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        help: "They must sign in with this email",
        id: "form-rows-email-help",
        label: "Email",
        onClear: () => FormRowsMessage.EmailChanged({ value: "" }),
        onInput: (value) => FormRowsMessage.EmailChanged({ value }),
        placeholder: "name@example.com",
        value: model.email,
      }),
    ],
  })
);

const EmailError = formRowsComponent("EmailError", (h, model) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        error: "Add the part after the dot, like .com",
        id: "form-rows-email-error",
        label: "Email",
        onInput: (value) => FormRowsMessage.EmailChanged({ value }),
        value: model.email,
      }),
    ],
  })
);

const NoteRow = formRowsComponent("NoteRow", (h, model) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        help: "Keep it short",
        id: "form-rows-note",
        label: "Note",
        maxLength: 120,
        multiline: true,
        onInput: (value) => FormRowsMessage.NoteChanged({ value }),
        optional: true,
        placeholder: "Roof first, then the kitchen",
        value: model.note,
      }),
    ],
  })
);

const PhoneAndRemind = formRowsComponent("PhoneAndRemind", (h, model) =>
  FormCard(h, {
    children: [
      TextRow(h, {
        id: "form-rows-phone",
        inputType: "tel",
        label: "Phone",
        onInput: (value) => FormRowsMessage.PhoneChanged({ value }),
        prefix: "+62",
        value: model.phone,
      }),
      TextRow(h, {
        id: "form-rows-remind",
        label: "Remind me",
        onInput: (value) => FormRowsMessage.RemindChanged({ value }),
        suffix: "days before",
        value: model.remind,
      }),
    ],
  })
);

const EmptyMoney = formRowsComponent("EmptyMoney", (h, model) =>
  FormCard(h, {
    children: [
      MoneyRow(h, {
        id: "form-rows-money-empty",
        label: "Budget",
        onClear: () => FormRowsMessage.MoneyChanged({ value: "" }),
        onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
        optional: true,
        value: model.money,
      }),
    ],
  })
);

const MoneyError = formRowsComponent("MoneyError", (h, model) =>
  FormCard(h, {
    children: [
      MoneyRow(h, {
        error: model.money === "" ? "Enter an amount above 0" : undefined,
        id: "form-rows-money-error",
        label: "Amount",
        onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
        value: model.money,
      }),
    ],
  })
);

const HeroMoney = formRowsComponent("HeroMoney", (h, model) =>
  FormCard(h, {
    children: [
      MoneyRow(h, {
        id: "form-rows-money-hero",
        label: "Amount",
        onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
        size: "hero",
        value: model.money,
      }),
    ],
  })
);

const ColourRow = formRowsComponent("ColourRow", (h, model) =>
  FormCard(h, {
    children: [
      FormRowFrame(h, {
        control: HuePicker(h, {
          label: "Colour",
          name: "form-rows-colour",
          onPicked: (hue) => FormRowsMessage.HueChanged({ value: hue }),
          shapeOf: "Rumah Lestari",
          value: model.hue,
          variant: "compact",
        }),
        label: h.span
          .class("text-[12.5px] leading-4 font-medium text-muted-foreground")
          .children(FormRowLabel(h, { label: "Colour" })),
      }),
    ],
  })
);

const StandaloneTextField = formRowsComponent(
  "StandaloneTextField",
  (h, model) =>
    TextField(h, {
      id: "form-rows-text-field",
      label: "Email",
      onInput: (value) => FormRowsMessage.EmailChanged({ value }),
      placeholder: "name@example.com",
      value: model.email,
    })
);

const BookingPair = formRowsComponent("BookingPair", (h, model) => {
  const { device } = h.reads;

  const surface = pickerSurface(compactInputFor(device));

  const picks = dueQuickPicks("2026-12-15");

  return FormSection(h, {
    children: [
      FormCard(h, {
        children: [
          FormPair(h, {
            children: [
              DatePicker(h, {
                draft: model.date.draft,
                id: "form-rows-pair-start",
                label: "Start",
                onChange: (value) => FormRowsMessage.DateChanged({ value }),
                onDraftChange: (value) => FormRowsMessage.DateDraft({ value }),
                onOpenChange: (open) => FormRowsMessage.DateOpen({ open }),
                open: model.date.open,
                picks,
                precision: "day",
                surface,
                value: model.date.value,
              }),
              DatePicker(h, {
                draft: model.end.draft,
                id: "form-rows-pair-end",
                label: "End",
                onChange: (value) => FormRowsMessage.EndChanged({ value }),
                onDraftChange: (value) => FormRowsMessage.EndDraft({ value }),
                onOpenChange: (open) => FormRowsMessage.EndOpen({ open }),
                open: model.end.open,
                optional: true,
                picks,
                precision: "day",
                surface,
                value: model.end.value,
              }),
            ],
          }),
          MoneyRow(h, {
            id: "form-rows-pair-money",
            label: "Budget",
            onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
            optional: true,
            value: model.money,
          }),
        ],
        label: "Booking",
      }),
    ],
    title: "Booking",
  });
});

const emptyHeroTitle: KitView = (h) =>
  EmptyHeroTitle(h, { key: "empty-hero-title" });

const filledHeroTitle: KitView = (h) =>
  FilledHeroTitle(h, { key: "filled-hero-title" });

const lockedRows: KitView = (h) => LockedRows(h, { key: "locked-rows" });

const heroTitleError: KitView = (h) =>
  HeroTitleError(h, { key: "hero-title-error" });

const emailWithHelp: KitView = (h) =>
  EmailWithHelp(h, { key: "email-with-help" });

const emailError: KitView = (h) => EmailError(h, { key: "email-error" });

const noteRow: KitView = (h) => NoteRow(h, { key: "note-row" });

const phoneAndRemind: KitView = (h) =>
  PhoneAndRemind(h, { key: "phone-and-remind" });

const emptyMoney: KitView = (h) => EmptyMoney(h, { key: "empty-money" });

const moneyError: KitView = (h) => MoneyError(h, { key: "money-error" });

const heroMoney: KitView = (h) => HeroMoney(h, { key: "hero-money" });

const colourRow: KitView = (h) => ColourRow(h, { key: "colour-row" });

const standaloneTextField: KitView = (h) =>
  StandaloneTextField(h, { key: "standalone-text-field" });

const bookingPair: KitView = (h) => BookingPair(h, { key: "booking-pair" });

const formRowsCover: KitView = (h) =>
  FilledHeroTitle(h, { key: "form-rows-cover" });

export const formRowsPage: BlockPage = {
  cover: formRowsCover,
  exports: [
    "FormCard",
    "FormSection",
    "FormPair",
    "FormRowFrame",
    "FormRowLabel",
    "TextRow",
    "TextField",
    "MoneyRow",
    "AddRowButton",
  ],
  group: "Forms",
  icon: ClipboardList,
  id: "form-rows",
  level: "blocks",
  specimens: [
    { name: "emptyHeroTitle", title: "Empty hero title", view: emptyHeroTitle },
    {
      name: "filledHeroTitle",
      title: "Filled hero title",
      view: filledHeroTitle,
    },
    { name: "lockedRows", title: "Locked rows", view: lockedRows },
    { name: "heroTitleError", title: "Hero title error", view: heroTitleError },
    { name: "emailWithHelp", title: "Email with help", view: emailWithHelp },
    { name: "emailError", title: "Email error", view: emailError },
    { name: "noteRow", title: "Note", view: noteRow },
    {
      name: "phoneAndRemind",
      title: "Phone and reminder",
      view: phoneAndRemind,
    },
    { name: "emptyMoney", title: "Empty money", view: emptyMoney },
    { name: "moneyError", title: "Money error", view: moneyError },
    { name: "heroMoney", title: "Hero money", view: heroMoney },
    { name: "colourRow", title: "Colour row", view: colourRow },
    {
      name: "standaloneTextField",
      title: "Standalone text field",
      view: standaloneTextField,
    },
    { name: "bookingPair", title: "Booking pair", view: bookingPair },
  ],
  summary: "Labelled rows for titles, text, money and colour.",
  title: "Form rows",
};
