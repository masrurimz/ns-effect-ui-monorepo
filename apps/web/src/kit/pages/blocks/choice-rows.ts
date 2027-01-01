import { ChoiceRow, FormCard, SwitchRow } from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { MousePointerClick } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const ChoiceRowsMessage = UiSchema.TaggedEnum({
  CategoryPicked: { value: Schema.String },
  DuePicked: { value: Schema.String },
  Ignored: { value: Schema.String },
  NotifyToggled: { checked: Schema.Boolean },
  PriorityPicked: { value: Schema.String },
});

const ChoiceRowsModel = Schema.Struct({
  category: Schema.NullOr(Schema.String),
  due: Schema.String,
  notify: Schema.Boolean,
  priority: Schema.String,
});

const initialModel = () => ({
  category: "materials",
  due: "tomorrow",
  notify: false,
  priority: "normal",
});

type ChoiceRowView = (
  h: Html.H<typeof ChoiceRowsMessage.Type>,
  model: typeof ChoiceRowsModel.Type
) => View.Content<typeof ChoiceRowsMessage.Type>;

const choiceRowComponent = (name: string, view: ChoiceRowView) =>
  Html.component({
    message: ChoiceRowsMessage,
    model: ChoiceRowsModel,
    name,
  }).make({
    init: initialModel,
    update: {
      CategoryPicked: ($, { value }) => $.evolve({ category: value }),
      DuePicked: ($, { value }) => $.evolve({ due: value }),
      Ignored: ($) => $.evolve({}),
      NotifyToggled: ($, { checked }) => $.evolve({ notify: checked }),
      PriorityPicked: ($, { value }) => $.evolve({ priority: value }),
    },
    view,
  });

const ignored = (value: string) => ChoiceRowsMessage.Ignored({ value });

const categoryOptions = [
  { label: "Materials", value: "materials" },
  { label: "Labour", value: "labour" },
];

const dueOptions = [
  { label: "Today", value: "today" },
  { label: "Tomorrow", value: "tomorrow" },
  { label: "Pick", value: "pick" },
];

const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Normal", value: "normal" },
  { label: "High", value: "high" },
];

const FilledChoiceRow = choiceRowComponent("FilledChoiceRow", (h, model) =>
  FormCard(h, {
    children: [
      ChoiceRow(h, {
        id: "choice-rows-category-filled",
        label: "Category",
        onPicked: (value) => ChoiceRowsMessage.CategoryPicked({ value }),
        options: categoryOptions,
        value: model.category,
      }),
    ],
  })
);

const EmptyChoiceRow = choiceRowComponent("EmptyChoiceRow", (h) =>
  FormCard(h, {
    children: [
      ChoiceRow(h, {
        id: "choice-rows-category-empty",
        label: "Category",
        onPicked: ignored,
        options: categoryOptions,
        value: null,
      }),
    ],
  })
);

const ChoiceRowError = choiceRowComponent("ChoiceRowError", (h) =>
  FormCard(h, {
    children: [
      ChoiceRow(h, {
        error: "Pick one",
        id: "choice-rows-category-error",
        label: "Category",
        onPicked: ignored,
        options: categoryOptions,
        value: null,
      }),
    ],
  })
);

const LockedChoiceRow = choiceRowComponent("LockedChoiceRow", (h) =>
  FormCard(h, {
    children: [
      ChoiceRow(h, {
        help: "Only the project chair can edit",
        id: "choice-rows-category-locked",
        label: "Category",
        locked: true,
        onPicked: ignored,
        options: categoryOptions,
        value: "materials",
      }),
    ],
  })
);

const MultiOptionRows = choiceRowComponent("MultiOptionRows", (h, model) =>
  FormCard(h, {
    children: [
      ChoiceRow(h, {
        id: "choice-rows-due",
        label: "Due",
        onPicked: (value) => ChoiceRowsMessage.DuePicked({ value }),
        options: dueOptions,
        value: model.due,
      }),
      ChoiceRow(h, {
        id: "choice-rows-priority",
        label: "Priority",
        onPicked: (value) => ChoiceRowsMessage.PriorityPicked({ value }),
        options: priorityOptions,
        value: model.priority,
      }),
    ],
  })
);

const SwitchOff = choiceRowComponent("SwitchOff", (h, model) =>
  FormCard(h, {
    children: [
      SwitchRow(h, {
        checked: model.notify,
        description: "Show more rows at once",
        id: "choice-rows-notify",
        label: "Compact list",
        onToggle: (checked) => ChoiceRowsMessage.NotifyToggled({ checked }),
      }),
    ],
  })
);

const SwitchOn = choiceRowComponent("SwitchOn", (h) =>
  FormCard(h, {
    children: [
      SwitchRow(h, {
        checked: true,
        description: "Vibrate on long presses",
        id: "choice-rows-haptics",
        label: "Haptics",
        onToggle: () => ignored("haptics"),
      }),
    ],
  })
);

const filledChoiceRow: KitView = (h) =>
  FilledChoiceRow(h, { key: "filled-choice-row" });

const emptyChoiceRow: KitView = (h) =>
  EmptyChoiceRow(h, { key: "empty-choice-row" });

const choiceRowError: KitView = (h) =>
  ChoiceRowError(h, { key: "choice-row-error" });

const lockedChoiceRow: KitView = (h) =>
  LockedChoiceRow(h, { key: "locked-choice-row" });

const multiOptionRows: KitView = (h) =>
  MultiOptionRows(h, { key: "multi-option-rows" });

const switchOff: KitView = (h) => SwitchOff(h, { key: "switch-off" });

const switchOn: KitView = (h) => SwitchOn(h, { key: "switch-on" });

const ChoiceRowsCover = choiceRowComponent("ChoiceRowsCover", (h) =>
  FormCard(h, {
    children: [
      ChoiceRow(h, {
        id: "choice-rows-cover",
        label: "Category",
        onPicked: (value) => ChoiceRowsMessage.CategoryPicked({ value }),
        options: categoryOptions,
        value: "materials",
      }),
    ],
  })
);

const choiceRowsCover: KitView = (h) =>
  ChoiceRowsCover(h, { key: "choice-rows-cover" });

export const choiceRowsPage: BlockPage = {
  cover: choiceRowsCover,
  exports: ["ChoiceRow", "SwitchRow"],
  group: "Forms",
  icon: MousePointerClick,
  id: "choice-rows",
  level: "blocks",
  specimens: [
    {
      name: "filledChoiceRow",
      note: "Arrow keys move and pick. The focused segment keeps its ring.",
      title: "Filled choice row",
      view: filledChoiceRow,
    },
    { name: "emptyChoiceRow", title: "Empty choice row", view: emptyChoiceRow },
    { name: "choiceRowError", title: "Choice row error", view: choiceRowError },
    {
      name: "lockedChoiceRow",
      note: "Only the project chair can edit it.",
      title: "Locked choice row",
      view: lockedChoiceRow,
    },
    {
      name: "multiOptionRows",
      note: "Three options shown directly, in two rows.",
      title: "Multi option rows",
      view: multiOptionRows,
    },
    {
      name: "switchOff",
      note: "The whole row toggles the switch.",
      title: "Switch off",
      view: switchOff,
    },
    { name: "switchOn", title: "Switch on", view: switchOn },
  ],
  summary: "A few choices shown directly, and switch settings.",
  title: "Choice rows",
};
