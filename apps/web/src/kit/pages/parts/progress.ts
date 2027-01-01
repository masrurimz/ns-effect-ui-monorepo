import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  ProgressIndicator,
  ProgressLabel,
  ProgressRoot,
  ProgressTrack,
  ProgressValue,
} from "@ns-effect-ui/shared/ui/progress";
import type {
  ProgressSize,
  ProgressVariant,
} from "@ns-effect-ui/shared/ui/progress";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Progress } from "effect/ui/kit";
import { Gauge } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const progressSizes: readonly ProgressSize[] = ["sm", "md", "lg"];

const progressVariants: readonly ProgressVariant[] = [
  "default",
  "success",
  "destructive",
];

const sizes: KitView = (h) =>
  h.div.class("flex max-w-md flex-col gap-4").children(
    Arr.map(progressSizes, (size) =>
      Progress(h, {
        key: `progress-size-${size}`,
        props: { max: 100, value: 64 },
        view: (progress) =>
          ProgressRoot(h, progress, { size }).children(
            ProgressLabel(h, progress).children("Upload"),
            ProgressValue(h, progress),
            ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
          ),
      })
    )
  );

const variants: KitView = (h) =>
  h.div.class("flex max-w-md flex-col gap-4").children(
    Arr.map(progressVariants, (variant) =>
      Progress(h, {
        key: `progress-variant-${variant}`,
        props: { max: 100, value: 64 },
        view: (progress) =>
          ProgressRoot(h, progress, { variant }).children(
            ProgressLabel(h, progress).children("Upload"),
            ProgressValue(h, progress),
            ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
          ),
      })
    )
  );

const labelled: KitView = (h) =>
  h.div.class("flex max-w-md flex-col gap-4").children(
    Progress(h, {
      key: "progress-labelled",
      props: { max: 100, value: 64, valueText: "64 of 100" },
      view: (progress) =>
        ProgressRoot(h, progress).children(
          ProgressLabel(h, progress).children("Upload"),
          ProgressValue(h, progress),
          ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
        ),
    }),
    Progress(h, {
      key: "progress-unlabelled",
      props: { max: 100, value: 12 },
      view: (progress) =>
        ProgressRoot(h, progress, { class: "gap-y-1" })
          .attr("aria-label", "Budget used")
          .children(
            ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
          ),
    })
  );

const states: KitView = (h) =>
  h.div.class("flex max-w-md flex-col gap-4").children(
    Progress(h, {
      key: "progress-empty",
      props: { max: 100, value: 0 },
      view: (progress) =>
        ProgressRoot(h, progress).children(
          ProgressLabel(h, progress).children("Budget"),
          ProgressValue(h, progress),
          ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
        ),
    }),
    Progress(h, {
      key: "progress-indeterminate",
      props: { value: null },
      view: (progress) =>
        ProgressRoot(h, progress).children(
          ProgressLabel(h, progress).children("Working"),
          ProgressValue(h, progress),
          ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
        ),
    }),
    Progress(h, {
      key: "progress-complete",
      props: { max: 100, value: 100 },
      view: (progress) =>
        ProgressRoot(h, progress, { variant: "success" }).children(
          ProgressLabel(h, progress).children("Upload"),
          ProgressValue(h, progress),
          ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
        ),
    }),
    Progress(h, {
      key: "progress-nav-track",
      props: { max: 100, value: 36 },
      view: (progress) =>
        ProgressRoot(h, progress, { class: "gap-y-2" }).children(
          progress.label(h.span.class("sr-only")).children("36 of 100 done"),
          ProgressTrack(h, progress, {
            class: "h-1.5",
            variant: "nav",
          }).children(ProgressIndicator(h, progress))
        ),
    })
  );

const ProgressStepperMessageSchema = UiSchema.TaggedEnum({
  StepProgress: { step: Schema.Finite },
});

const ProgressStepperModelSchema = Schema.Struct({
  step: Schema.Finite,
});

const ProgressStepperComponent = Html.component({
  message: ProgressStepperMessageSchema,
  model: ProgressStepperModelSchema,
  name: "ProgressStepper",
  props: Schema.Struct({}),
}).make({
  init: () => ({ step: 2 }),
  update: {
    StepProgress: ($, { step }) => $.evolve({ step }),
  },
  view: (h, model) =>
    h.div.class("flex max-w-md flex-col gap-3").children(
      Progress(h, {
        key: "progress-stepper-bar",
        props: {
          max: 5,
          value: model.step,
          valueText: `Step ${model.step} of 5`,
        },
        view: (progress) =>
          ProgressRoot(h, progress).children(
            ProgressLabel(h, progress).children("Renovation"),
            ProgressValue(h, progress),
            ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
          ),
      }),
      h.div.class("flex flex-wrap gap-2").children(
        Button(h, {
          onPress: ProgressStepperMessageSchema.StepProgress({
            step: Math.max(0, model.step - 1),
          }),
          variant: "secondary",
        }).children("Back"),
        Button(h, {
          onPress: ProgressStepperMessageSchema.StepProgress({
            step: Math.min(5, model.step + 1),
          }),
          variant: "secondary",
        }).children("Next")
      )
    ),
});

const interactive: KitView = (h) =>
  ProgressStepperComponent(h, { key: "progress-stepper", props: {} });

const cover: KitView = (h) =>
  Progress(h, {
    key: "progress-cover",
    props: { max: 100, value: 64 },
    view: (progress) =>
      ProgressRoot(h, progress).children(
        ProgressLabel(h, progress).children("Upload"),
        ProgressValue(h, progress),
        ProgressTrack(h, progress).children(ProgressIndicator(h, progress))
      ),
  });

export const progressPage: PartPage = {
  cover,
  files: ["progress"],
  group: "Display",
  icon: Gauge,
  id: "progress",
  level: "parts",
  specimens: [
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "variants", title: "Variants", view: variants },
    { name: "labelled", title: "Label and value", view: labelled },
    { name: "states", title: "Empty, working and done", view: states },
    {
      name: "interactive",
      note: "Back and Next move the value. A real page sets it from its own state.",
      title: "Changing value",
      view: interactive,
    },
  ],
  summary: "How far a task has gone.",
  title: "Progress",
  usage: [
    {
      good: true,
      text: "A label and a value together.",
      view: (h) =>
        Progress(h, {
          key: "progress-usage-good",
          props: { max: 100, value: 64 },
          view: (progress) =>
            ProgressRoot(h, progress).children(
              ProgressLabel(h, progress).children("Upload"),
              ProgressValue(h, progress),
              ProgressTrack(h, progress).children(
                ProgressIndicator(h, progress)
              )
            ),
        }),
    },
    {
      good: false,
      text: "A bar alone says nothing about what is loading.",
      view: (h) =>
        Progress(h, {
          key: "progress-usage-bad",
          props: { max: 100, value: 64 },
          view: (progress) =>
            ProgressRoot(h, progress).children(
              ProgressTrack(h, progress).children(
                ProgressIndicator(h, progress)
              )
            ),
        }),
    },
  ],
};
