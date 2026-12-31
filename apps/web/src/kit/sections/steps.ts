import { StepListSheet, StepPanel, StepStrip } from "@ns-effect-ui/shared/kit";
import type { Step } from "@ns-effect-ui/shared/kit";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  CircleCheck,
  CreditCard,
  ListChecks,
  MapPin,
  Paperclip,
  Plane,
  SlidersHorizontal,
  UserPlus,
  Users,
} from "lucide";

const StepsSectionMessage = UiSchema.TaggedEnum({
  BackRequested: {},
  ListRequested: {},
  LongListRequested: {},
  LongSheetClosed: {},
  LongStepPressed: { stepId: Schema.String },
  SheetClosed: {},
  StepPressed: { stepId: Schema.String },
});

const StepsSectionModel = Schema.Struct({
  currentId: Schema.String,
  lastAction: Schema.String,
  listOpen: Schema.Boolean,
  longCurrentId: Schema.String,
  longListOpen: Schema.Boolean,
});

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

export const StepsSection = Html.component({
  message: StepsSectionMessage,
  model: StepsSectionModel,
  name: "StepsSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    currentId: "journey",
    lastAction: "Opened Journey",
    listOpen: false,
    longCurrentId: "confirmation",
    longListOpen: false,
  }),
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
  view: (h, model) => {
    const currentLabel =
      Option.getOrUndefined(
        Arr.findFirst(steps, (step) => step.id === model.currentId)
      )?.label ?? model.currentId;

    const onStepPress = (stepId: string) =>
      StepsSectionMessage.StepPressed({ stepId });

    return h.div.class("flex flex-col gap-6").children(
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Phone strip"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            `Current step: ${currentLabel}. ${model.lastAction}. Press the open step for the full list.`
          ),
        h.div.class("w-[390px] max-w-full bg-background p-4").children(
          StepStrip(h, {
            currentId: model.currentId,
            onOpenList: StepsSectionMessage.ListRequested(),
            onStepPress,
            steps,
          })
        ),
        StepListSheet(h, {
          currentId: model.currentId,
          label: "Steps",
          onCancel: StepsSectionMessage.SheetClosed(),
          onStepPress,
          onSwipeClose: StepsSectionMessage.SheetClosed(),
          open: model.listOpen,
          steps,
        })
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Desktop panel"),
        StepPanel(h, {
          backLabel: "Registration",
          currentId: model.currentId,
          onBack: StepsSectionMessage.BackRequested(),
          onStepPress,
          steps,
          subtitle: "Grand pilgrimage · 9 Jan 2027",
          title: "PC Wonokromo",
        })
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Long strip"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "Nine steps scroll sideways and keep the open step in view."
          )
          .attr("aria-hidden", "true"),
        h.div.class("w-[390px] max-w-full bg-background p-4").children(
          StepStrip(h, {
            currentId: model.longCurrentId,
            label: "Long steps",
            onOpenList: StepsSectionMessage.LongListRequested(),
            onStepPress: (stepId: string) =>
              StepsSectionMessage.LongStepPressed({ stepId }),
            steps: longSteps,
          })
        ),
        StepListSheet(h, {
          currentId: model.longCurrentId,
          label: "Long steps",
          onCancel: StepsSectionMessage.LongSheetClosed(),
          onStepPress: (stepId: string) =>
            StepsSectionMessage.LongStepPressed({ stepId }),
          onSwipeClose: StepsSectionMessage.LongSheetClosed(),
          open: model.longListOpen,
          steps: longSteps,
        })
      )
    );
  },
});
