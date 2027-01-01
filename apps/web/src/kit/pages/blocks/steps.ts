import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import { StepListSheet, StepPanel, StepStrip } from "@ns-effect-ui/shared/kit";
import type { Step } from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  CircleCheck,
  CreditCard,
  ListChecks,
  ListOrdered,
  MapPin,
  Paperclip,
  Plane,
  SlidersHorizontal,
  UserPlus,
  Users,
} from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const StepsMessage = UiSchema.TaggedEnum({
  BackRequested: {},
  ListRequested: {},
  LongListRequested: {},
  LongSheetClosed: {},
  LongStepPressed: { stepId: Schema.String },
  SheetClosed: {},
  StepPressed: { stepId: Schema.String },
});

const StepsModel = Schema.Struct({
  currentId: Schema.String,
  lastAction: Schema.String,
  listOpen: Schema.Boolean,
  longCurrentId: Schema.String,
  longListOpen: Schema.Boolean,
});

const initialModel = () => ({
  currentId: "journey",
  lastAction: "Opened Journey",
  listOpen: false,
  longCurrentId: "confirmation",
  longListOpen: false,
});

type StepsView = (
  h: Html.H<typeof StepsMessage.Type>,
  model: typeof StepsModel.Type
) => View.Content<typeof StepsMessage.Type>;

const stepsComponent = (name: string, view: StepsView) =>
  Component.provide(
    Html.component({
      message: StepsMessage,
      model: StepsModel,
      name,
      reads: { device: Device },
    }).make({
      init: initialModel,
      update: {
        BackRequested: ($) => $.evolve({ lastAction: "Back requested" }),
        ListRequested: ($) =>
          $.evolve({ lastAction: "Full list requested", listOpen: true }),
        LongListRequested: ($) =>
          $.evolve({ lastAction: "Long list requested", longListOpen: true }),
        LongSheetClosed: ($) =>
          $.evolve({ lastAction: "Long list closed", longListOpen: false }),
        LongStepPressed: ($, { stepId }) =>
          $.evolve({
            lastAction: `Long strip: ${stepId}`,
            longCurrentId: stepId,
            longListOpen: false,
          }),
        SheetClosed: ($) =>
          $.evolve({ lastAction: "List closed", listOpen: false }),
        StepPressed: ($, { stepId }) =>
          $.evolve({
            currentId: stepId,
            lastAction: `Opened ${stepId}`,
            listOpen: false,
          }),
      },
      view,
    }),
    [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
  );

const steps: readonly Step[] = [
  {
    icon: Users,
    id: "group",
    label: "Group",
    state: "done",
    summary: "PC Wonokromo",
  },
  {
    icon: UserPlus,
    id: "pilgrims",
    label: "Pilgrims",
    progress: { current: 16, total: 45 },
    state: "done",
    summary: "45 people",
  },
  {
    icon: MapPin,
    id: "origin",
    label: "Origin",
    state: "done",
    summary: "Surabaya",
  },
  {
    icon: Plane,
    id: "journey",
    label: "Journey",
    state: "todo",
    summary: "Being filled",
  },
  {
    icon: SlidersHorizontal,
    id: "preferences",
    label: "Preferences",
    state: "done",
    summary: "Standard",
  },
  {
    icon: Paperclip,
    id: "attachments",
    label: "Attachments",
    problem: "1 missing",
    state: "problem",
    summary: "Mandate letter",
  },
  {
    icon: ListChecks,
    id: "review",
    label: "Review",
    state: "todo",
    summary: "Check, then send",
  },
];

const longSteps: readonly Step[] = [
  ...steps,
  {
    icon: CreditCard,
    id: "payment",
    label: "Payment",
    state: "todo",
    summary: "Card",
  },
  {
    icon: CircleCheck,
    id: "confirmation",
    label: "Confirmation",
    state: "todo",
    summary: "Receipt sent",
  },
];

const PhoneStrip = stepsComponent("PhoneStrip", (h, model) => {
  const onStepPress = (stepId: string) => StepsMessage.StepPressed({ stepId });

  return h.div.class("flex flex-col gap-3").children(
    h.div.class("w-[390px] max-w-full bg-background p-4").children(
      StepStrip(h, {
        currentId: model.currentId,
        onOpenList: StepsMessage.ListRequested(),
        onStepPress,
        steps,
      })
    ),
    StepListSheet(h, {
      currentId: model.currentId,
      label: "Steps",
      onCancel: StepsMessage.SheetClosed(),
      onStepPress,
      onSwipeClose: StepsMessage.SheetClosed(),
      open: model.listOpen,
      steps,
    })
  );
});

const DesktopPanel = stepsComponent("DesktopPanel", (h, model) => {
  const onStepPress = (stepId: string) => StepsMessage.StepPressed({ stepId });

  return StepPanel(h, {
    backLabel: "Registration",
    currentId: model.currentId,
    onBack: StepsMessage.BackRequested(),
    onStepPress,
    steps,
    subtitle: "Grand pilgrimage · 9 Jan 2027",
    title: "PC Wonokromo",
  });
});

const LongStrip = stepsComponent("LongStrip", (h, model) =>
  h.div.class("flex flex-col gap-3").children(
    h.p
      .class("m-0 text-sm text-muted-foreground")
      .children("Nine steps scroll sideways and keep the open step in view."),
    h.div.class("w-[390px] max-w-full bg-background p-4").children(
      StepStrip(h, {
        currentId: model.longCurrentId,
        label: "Long steps",
        onOpenList: StepsMessage.LongListRequested(),
        onStepPress: (stepId: string) =>
          StepsMessage.LongStepPressed({ stepId }),
        steps: longSteps,
      })
    ),
    StepListSheet(h, {
      currentId: model.longCurrentId,
      label: "Long steps",
      onCancel: StepsMessage.LongSheetClosed(),
      onStepPress: (stepId: string) => StepsMessage.LongStepPressed({ stepId }),
      onSwipeClose: StepsMessage.LongSheetClosed(),
      open: model.longListOpen,
      steps: longSteps,
    })
  )
);

const phoneStrip: KitView = (h) => PhoneStrip(h, { key: "phone-strip" });

const desktopPanel: KitView = (h) => DesktopPanel(h, { key: "desktop-panel" });

const longStrip: KitView = (h) => LongStrip(h, { key: "long-strip" });

const StepsCover = stepsComponent("StepsCover", (h, model) =>
  StepStrip(h, {
    currentId: model.currentId,
    onOpenList: StepsMessage.ListRequested(),
    onStepPress: (stepId: string) => StepsMessage.StepPressed({ stepId }),
    steps,
  })
);

const stepsCover: KitView = (h) => StepsCover(h, { key: "steps-cover" });

export const stepsPage: BlockPage = {
  cover: stepsCover,
  exports: ["StepStrip", "StepPanel", "StepListSheet"],
  group: "Forms",
  icon: ListOrdered,
  id: "steps",
  level: "blocks",
  specimens: [
    {
      name: "phoneStrip",
      note: "Press the open step for the full list.",
      title: "Phone strip",
      view: phoneStrip,
    },
    {
      name: "desktopPanel",
      note: "The same steps as a panel with a back link.",
      title: "Desktop panel",
      view: desktopPanel,
    },
    {
      name: "longStrip",
      note: "Nine steps scroll sideways and keep the open step in view.",
      title: "Long strip",
      view: longStrip,
    },
  ],
  summary: "Step strips and panels for multi-step flows.",
  title: "Steps",
};
