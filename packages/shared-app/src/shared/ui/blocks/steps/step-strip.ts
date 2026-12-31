import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Component, Mount } from "effect/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ChevronDown } from "lucide";

import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperText,
  StepperTitle,
  StepperTrigger,
} from "#ui/stepper";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog, SheetHeader } from "../picker-surface.ts";
import {
  stepAccessibleName,
  stepDetail,
  stepProgressText,
  stepStatus,
} from "./steps-model.ts";
import type { Step } from "./steps-model.ts";

interface StripScrollNode {
  readonly getBoundingClientRect?:
    | (() => {
        readonly left: number;
        readonly right: number;
      })
    | undefined;
  readonly querySelector?: (selector: string) =>
    | {
        readonly getBoundingClientRect: () => {
          readonly left: number;
          readonly right: number;
        };
      }
    | null
    | undefined;
  scrollLeft?: number | undefined;
}

const scrollStepIntoView = (node: StripScrollNode): void => {
  const current = node.querySelector?.('[aria-current="step"]');
  const box = node.getBoundingClientRect?.();

  if (
    current === undefined ||
    current === null ||
    box === undefined ||
    node.scrollLeft === undefined
  ) {
    return;
  }

  const rect = current.getBoundingClientRect();

  if (rect.left < box.left) {
    node.scrollLeft -= box.left - rect.left;
  } else if (rect.right > box.right) {
    node.scrollLeft += rect.right - box.right;
  }
};

const ScrollStepIntoView = Mount.make(
  "ScrollStepIntoView",
  { args: { current: Schema.NullOr(Schema.String) } },
  (node: StripScrollNode & Element, _args, changes) =>
    Stream.runForEach(changes, () =>
      Effect.sync(() => {
        scrollStepIntoView(node);
      })
    ).pipe(Effect.as(Component.noop))
);

export interface StepStripOptions<Msg> {
  readonly currentId: string;
  readonly label?: string | undefined;
  /** Pressing the open step asks the caller to open the full list. */
  readonly onOpenList: Msg;
  readonly onStepPress: (stepId: string) => Msg;
  readonly steps: readonly Step[];
}

/**
 * The phone strip: every step in one joined card. Icon-only cells are
 * fixed; the open step is solid brand, wider, and shows its name with a
 * chevron. Pressing another step sends its id; pressing the open step
 * asks for the list. With 8 or more steps the strip scrolls sideways
 * and keeps the open step in view.
 */
export const StepStrip = <Msg>(
  h: Html.H<Msg>,
  options: StepStripOptions<Msg>
) => {
  const scrollable = options.steps.length >= 8;

  const strip = Stepper(h, {
    look: "strip",
    scrollable,
  })
    .attr("aria-label", options.label ?? "Steps")
    .children(
      Arr.map(options.steps, (step) => {
        const current = step.id === options.currentId;

        return StepperItem(h, { status: stepStatus(step, current) }).children(
          StepperTrigger(h, { current })
            .attr("aria-label", stepAccessibleName(step))
            .on(
              "click",
              current ? options.onOpenList : options.onStepPress(step.id)
            )
            .children(
              StepperIndicator(h, {
                badge: step.state === "problem" ? "!" : undefined,
                icon: step.icon,
              }),
              ...(current
                ? [
                    StepperTitle(h).children(step.label),
                    LucideIcon(h, {
                      class: "size-3.5 shrink-0",
                      icon: ChevronDown,
                    }),
                  ]
                : [])
            )
        );
      })
    );

  return scrollable
    ? strip.onMount(ScrollStepIntoView({ current: options.currentId }))
    : strip;
};

export interface StepListSheetOptions<Msg> {
  readonly currentId: string;
  readonly label: string;
  readonly onCancel: Msg;
  readonly onClose?: Msg | undefined;
  readonly onStepPress: (stepId: string) => Msg;
  readonly onSwipeClose?: Msg | undefined;
  readonly open: boolean;
  readonly steps: readonly Step[];
}

/** The full step list, opened from the strip: name, second line and progress per step. */
export const StepListSheet = <Msg>(
  h: Html.H<Msg>,
  options: StepListSheetOptions<Msg>
) =>
  SheetDialog(h, {
    label: options.label,
    onCancel: options.onCancel,
    onSwipeClose: options.onSwipeClose,
    open: options.open,
  }).children(
    SheetHeader(h, {
      label: options.label,
      onClose: options.onClose ?? options.onCancel,
    }),
    h.div.class("-mx-1").children(
      Stepper(h, { look: "panel", orientation: "vertical" })
        .attr("aria-label", options.label)
        .children(
          Arr.map(options.steps, (step) => {
            const current = step.id === options.currentId;
            const detail = stepDetail(step);
            const progress = stepProgressText(step);

            let trailing: View.Content<Msg> | null = null;

            if (step.state === "problem") {
              trailing = h.span
                .class(
                  "shrink-0 rounded-full bg-destructive px-2 py-0.5 text-caption leading-4 font-semibold whitespace-nowrap text-destructive-foreground"
                )
                .children(step.problem ?? "!");
            } else if (progress !== undefined) {
              trailing = h.span
                .class(
                  "shrink-0 rounded-full bg-secondary px-2 py-0.5 text-caption leading-4 font-medium whitespace-nowrap text-muted-foreground tabular-nums"
                )
                .children(progress);
            }

            return StepperItem(h, {
              status: stepStatus(step, current),
            }).children(
              StepperTrigger(h, { current, padded: true })
                .attr("aria-label", stepAccessibleName(step))
                .on("click", options.onStepPress(step.id))
                .children(
                  StepperIndicator(h, { icon: step.icon }),
                  StepperText(h, { class: "flex-1" }).children(
                    StepperTitle(h).children(step.label),
                    ...(detail === undefined
                      ? []
                      : [StepperDescription(h).children(detail)])
                  ),
                  trailing
                )
            );
          })
        )
    )
  );
