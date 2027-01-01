import {
  Stepper,
  StepperContent,
  StepperDescription,
  StepperHeader,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperText,
  StepperTitle,
  StepperTrigger,
  stepperStatus,
} from "@ns-effect-ui/shared/ui/stepper";
import type {
  StepperLook,
  StepperOrientation,
  StepperStatus,
} from "@ns-effect-ui/shared/ui/stepper";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { CreditCard, FileText, Footprints, MapPin, Users } from "lucide";
import type { IconNode } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

interface StepSample {
  readonly icon: IconNode;
  readonly label: string;
  readonly status: StepperStatus;
  readonly detail?: string | undefined;
}

const renovationSteps: readonly StepSample[] = [
  {
    detail: "Toko Bangunan Jaya",
    icon: FileText,
    label: "Materials",
    status: "complete",
  },
  { detail: "Pak Asep", icon: Users, label: "Labour", status: "current" },
  { detail: "Fri, 1 Jan", icon: MapPin, label: "Schedule", status: "upcoming" },
  {
    detail: "IDR 19.800.000",
    icon: CreditCard,
    label: "Payment",
    status: "upcoming",
  },
];

const scrollableStepper = <Msg>(h: Html.H<Msg>, child: View.Content<Msg>) =>
  h.div
    .class("overflow-x-auto")
    .children(h.div.class("min-w-[640px] w-max").children(child));

const horizontal: KitView = (h) =>
  scrollableStepper(
    h,
    Stepper(h, { orientation: "horizontal" })
      .attr("aria-label", "Renovation")
      .children(
        Arr.map(renovationSteps, (step, index) =>
          StepperItem(h, { status: step.status })
            .key(`stepper-horizontal-${step.label}`)
            .children(
              StepperHeader(h).children(
                StepperIndicator(h, { step: index + 1 }),
                StepperText(h).children(
                  StepperTitle(h).children(step.label),
                  step.detail === undefined
                    ? null
                    : StepperDescription(h).children(step.detail)
                )
              ),
              StepperSeparator(h)
            )
        )
      )
  );

const vertical: KitView = (h) =>
  Stepper(h, { orientation: "vertical" })
    .attr("aria-label", "Renovation")
    .children(
      Arr.map(renovationSteps, (step, index) =>
        StepperItem(h, { status: step.status })
          .key(`stepper-vertical-${step.label}`)
          .children(
            StepperHeader(h).children(
              StepperIndicator(h, { step: index + 1 }),
              StepperText(h).children(
                StepperTitle(h).children(step.label),
                step.detail === undefined
                  ? null
                  : StepperDescription(h).children(step.detail)
              )
            ),
            StepperSeparator(h)
          )
      )
    );

const looks: KitView = (h) => {
  const lookList: readonly StepperLook[] = ["default", "strip", "panel"];

  return h.div.class("flex flex-col gap-5").children(
    Arr.map(lookList, (look) =>
      look === "strip"
        ? Stepper(h, {
            look,
            orientation: "horizontal",
          })
            .key(`stepper-look-${look}`)
            .attr("aria-label", `Renovation ${look}`)
            .children(
              Arr.map(renovationSteps, (step) =>
                StepperItem(h, { status: step.status })
                  .key(`stepper-${look}-${step.label}`)
                  .children(
                    StepperIndicator(h, { icon: step.icon }),
                    step.status === "current"
                      ? StepperTitle(h).children(step.label)
                      : null
                  )
              )
            )
        : scrollableStepper(
            h,
            Stepper(h, {
              look,
              orientation: look === "panel" ? "vertical" : "horizontal",
            })
              .key(`stepper-look-${look}`)
              .attr("aria-label", `Renovation ${look}`)
              .children(
                Arr.map(renovationSteps, (step) =>
                  StepperItem(h, { status: step.status })
                    .key(`stepper-${look}-${step.label}`)
                    .children(
                      StepperHeader(h).children(
                        StepperIndicator(h, { icon: step.icon }),
                        StepperText(h).children(
                          StepperTitle(h).children(step.label),
                          step.detail === undefined
                            ? null
                            : StepperDescription(h).children(step.detail)
                        )
                      ),
                      StepperSeparator(h)
                    )
                )
              )
          )
    )
  );
};

const statuses: KitView = (h) =>
  scrollableStepper(
    h,
    Stepper(h, { orientation: "horizontal" })
      .attr("aria-label", "Status examples")
      .children(
        Arr.map(
          [
            "complete",
            "current",
            "upcoming",
            "error",
          ] satisfies readonly StepperStatus[],
          (status, index) =>
            StepperItem(h, { status })
              .key(`stepper-status-${status}`)
              .children(
                StepperHeader(h).children(
                  StepperIndicator(h, {
                    badge: status === "error" ? "!" : undefined,
                    step: index + 1,
                  }),
                  StepperText(h).children(
                    StepperTitle(h).children(status),
                    StepperDescription(h).children("Status example")
                  )
                ),
                StepperSeparator(h)
              )
        )
      )
  );

const StepperWalkMessageSchema = UiSchema.TaggedEnum({
  Walked: { step: Schema.Finite },
});

const StepperWalkModelSchema = Schema.Struct({
  step: Schema.Finite,
});

const StepperWalkComponent = Html.component({
  message: StepperWalkMessageSchema,
  model: StepperWalkModelSchema,
  name: "StepperWalk",
  props: Schema.Struct({}),
}).make({
  init: () => ({ step: 1 }),
  update: {
    Walked: ($, { step }) => $.evolve({ step }),
  },
  view: (h, model) =>
    scrollableStepper(
      h,
      Stepper(h, { orientation: "horizontal" })
        .attr("aria-label", "Renovation")
        .children(
          Arr.map(renovationSteps, (step, index) => {
            const status = stepperStatus(index, model.step);

            return StepperItem(h, { status })
              .key(`stepper-walk-${step.label}`)
              .children(
                StepperTrigger(h, {
                  current: index === model.step,
                })
                  .on("click", StepperWalkMessageSchema.Walked({ step: index }))
                  .attr("aria-label", step.label)
                  .children(
                    StepperIndicator(h, { step: index + 1 }),
                    StepperText(h).children(
                      StepperTitle(h).children(step.label),
                      step.detail === undefined
                        ? null
                        : StepperDescription(h).children(step.detail)
                    )
                  ),
                StepperSeparator(h)
              );
          })
        )
    ),
});

const interactive: KitView = (h) =>
  StepperWalkComponent(h, { key: "stepper-walk", props: {} });

const StepperStripMessageSchema = UiSchema.TaggedEnum({
  Stripped: { step: Schema.Finite },
});

const StepperStripModelSchema = Schema.Struct({
  step: Schema.Finite,
});

const StepperStripComponent = Html.component({
  message: StepperStripMessageSchema,
  model: StepperStripModelSchema,
  name: "StepperStrip",
  props: Schema.Struct({}),
}).make({
  init: () => ({ step: 2 }),
  update: {
    Stripped: ($, { step }) => $.evolve({ step }),
  },
  view: (h, model) =>
    Stepper(h, { look: "strip", scrollable: true })
      .attr("aria-label", "Renovation")
      .children(
        Arr.map(renovationSteps, (step, index) => {
          const status = stepperStatus(index, model.step);

          return StepperItem(h, { status })
            .key(`stepper-strip-${step.label}`)
            .children(
              StepperTrigger(h, {
                current: index === model.step,
              })
                .on(
                  "click",
                  StepperStripMessageSchema.Stripped({ step: index })
                )
                .attr("aria-label", step.label)
                .children(
                  StepperIndicator(h, { icon: step.icon }),
                  index === model.step
                    ? StepperTitle(h).children(step.label)
                    : null
                )
            );
        })
      ),
});

const strip: KitView = (h) =>
  StepperStripComponent(h, { key: "stepper-strip", props: {} });

const panel: KitView = (h) =>
  Stepper(h, { look: "panel", orientation: "vertical" })
    .attr("aria-label", "Renovation")
    .children(
      Arr.map(renovationSteps, (step) =>
        StepperItem(h, { status: step.status })
          .key(`stepper-panel-${step.label}`)
          .children(
            StepperHeader(h).children(
              StepperIndicator(h, { icon: step.icon }),
              StepperText(h).children(
                StepperTitle(h).children(step.label),
                step.detail === undefined
                  ? null
                  : StepperDescription(h).children(step.detail)
              )
            )
          )
      )
    );

const orientations: KitView = (h) => {
  const orientationList: readonly StepperOrientation[] = [
    "horizontal",
    "vertical",
  ];

  return h.div.class("flex flex-col gap-5").children(
    Arr.map(orientationList, (orientation) =>
      orientation === "horizontal"
        ? scrollableStepper(
            h,
            Stepper(h, { orientation })
              .key(`stepper-orientation-${orientation}`)
              .attr("aria-label", `Renovation ${orientation}`)
              .children(
                Arr.map(renovationSteps, (step, index) =>
                  StepperItem(h, { status: step.status })
                    .key(`stepper-orientation-${orientation}-${step.label}`)
                    .children(
                      StepperHeader(h).children(
                        StepperIndicator(h, { step: index + 1 }),
                        StepperText(h).children(
                          StepperTitle(h).children(step.label),
                          step.detail === undefined
                            ? null
                            : StepperDescription(h).children(step.detail)
                        )
                      ),
                      StepperSeparator(h)
                    )
                )
              )
          )
        : Stepper(h, { orientation })
            .key(`stepper-orientation-${orientation}`)
            .attr("aria-label", `Renovation ${orientation}`)
            .children(
              Arr.map(renovationSteps, (step, index) =>
                StepperItem(h, { status: step.status })
                  .key(`stepper-orientation-${orientation}-${step.label}`)
                  .children(
                    StepperHeader(h).children(
                      StepperIndicator(h, { step: index + 1 }),
                      StepperText(h).children(
                        StepperTitle(h).children(step.label),
                        step.detail === undefined
                          ? null
                          : StepperDescription(h).children(step.detail)
                      )
                    ),
                    StepperSeparator(h)
                  )
              )
            )
    )
  );
};

const withContent: KitView = (h) =>
  Stepper(h, { orientation: "vertical" })
    .attr("aria-label", "Renovation")
    .children(
      StepperItem(h, { status: "complete" }).children(
        StepperHeader(h).children(
          StepperIndicator(h, { step: 1 }),
          StepperText(h).children(StepperTitle(h).children("Materials"))
        ),
        StepperSeparator(h)
      ),
      StepperItem(h, { status: "current" }).children(
        StepperHeader(h).children(
          StepperIndicator(h, { step: 2 }),
          StepperText(h).children(StepperTitle(h).children("Labour"))
        ),
        StepperContent(h).children("Pak Asep starts Fri, 1 Jan.")
      )
    );

const cover: KitView = (h) =>
  Stepper(h, { orientation: "horizontal" })
    .attr("aria-label", "Renovation")
    .children(
      Arr.map(renovationSteps, (step, index) =>
        StepperItem(h, { status: step.status })
          .key(`stepper-cover-${step.label}`)
          .children(
            StepperHeader(h).children(
              StepperIndicator(h, { step: index + 1 }),
              StepperText(h).children(StepperTitle(h).children(step.label))
            ),
            StepperSeparator(h)
          )
      )
    );

export const stepperPage: PartPage = {
  cover,
  files: ["stepper"],
  group: "Display",
  icon: Footprints,
  id: "stepper",
  level: "parts",
  specimens: [
    { name: "horizontal", title: "Horizontal", view: horizontal },
    { name: "vertical", title: "Vertical", view: vertical },
    { name: "looks", title: "Looks", view: looks },
    { name: "statuses", title: "Statuses", view: statuses },
    { name: "orientations", title: "Orientations", view: orientations },
    { name: "withContent", title: "Content under a step", view: withContent },
    {
      name: "interactive",
      note: "Press a step to move the current one. A real page sets it from its own state.",
      title: "Pressable steps",
      view: interactive,
    },
    {
      name: "strip",
      note: "The strip scrolls sideways. Press a step to move the current one.",
      title: "Strip",
      view: strip,
    },
    {
      name: "panel",
      note: "The panel is rows on a side panel. It takes the vertical orientation.",
      title: "Panel",
      view: panel,
    },
  ],
  summary: "The steps of a task, and where it stands.",
  title: "Stepper",
  usage: [
    {
      good: true,
      text: "One current step, with a description.",
      view: (h) =>
        Stepper(h, { orientation: "horizontal" })
          .attr("aria-label", "Renovation")
          .children(
            StepperItem(h, { status: "current" }).children(
              StepperHeader(h).children(
                StepperIndicator(h, { step: 1 }),
                StepperText(h).children(
                  StepperTitle(h).children("Labour"),
                  StepperDescription(h).children("Pak Asep")
                )
              )
            )
          ),
    },
    {
      good: false,
      text: "Every step marked done hides where you are.",
      view: (h) =>
        Stepper(h, { orientation: "horizontal" })
          .attr("aria-label", "Renovation")
          .children(
            StepperItem(h, { status: "complete" }).children(
              StepperHeader(h).children(
                StepperIndicator(h, { step: 1 }),
                StepperText(h).children(StepperTitle(h).children("Materials"))
              )
            ),
            StepperItem(h, { status: "complete" }).children(
              StepperHeader(h).children(
                StepperIndicator(h, { step: 2 }),
                StepperText(h).children(StepperTitle(h).children("Labour"))
              )
            )
          ),
    },
  ],
};
