import * as Arr from "effect/Array";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Progress } from "effect/ui/kit";
import { ChevronLeft } from "lucide";

import { Button } from "#ui/button";
import { ProgressIndicator, ProgressRoot, ProgressTrack } from "#ui/progress";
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
import {
  doneCount,
  stepAccessibleName,
  stepDetail,
  stepProgressText,
  stepStatus,
} from "./steps-model.ts";
import type { Step } from "./steps-model.ts";

export interface StepPanelOptions<Msg> {
  readonly backLabel: string;
  readonly currentId: string;
  readonly label?: string | undefined;
  readonly onBack: Msg;
  readonly onStepPress: (stepId: string) => Msg;
  readonly steps: readonly Step[];
  readonly subtitle?: string | undefined;
  readonly title: string;
}

/**
 * The desktop panel: 264px wide on the first menu step colour, rows
 * straight on the panel with no card and no lines. Every left edge
 * lines up at the panel's 16px inset. The current row is the stronger
 * step colour and its icon tile is solid brand.
 */
export const StepPanel = <Msg>(
  h: Html.H<Msg>,
  options: StepPanelOptions<Msg>
) => {
  const done = doneCount(options.steps);
  const total = options.steps.length;
  const doneText = `${done} of ${total} done`;

  return h.div
    .class(
      "flex w-66 shrink-0 flex-col bg-nav-1 px-4 pt-4 pb-4 text-start text-nav-foreground"
    )
    .children(
      Button(h, {
        onPress: options.onBack,
        size: "panel-back",
        variant: "ghost",
      }).children(
        LucideIcon(h, { class: "size-4.5 shrink-0", icon: ChevronLeft }),
        options.backLabel
      ),
      h.div
        .class("flex flex-col pt-1 pb-4")
        .children(
          h.h2
            .class("m-0 text-row-title font-semibold")
            .children(options.title),
          ...(options.subtitle === undefined
            ? []
            : [
                h.p
                  .class("m-0 text-xs leading-4 text-muted-foreground")
                  .children(options.subtitle),
              ])
        ),
      Progress(h, {
        key: "step-panel-progress",
        props: {
          max: Math.max(total, 1),
          value: done,
          valueText: doneText,
        },
        view: (bar) =>
          ProgressRoot(h, bar, { class: "gap-y-2" }).children(
            bar.label(h.span.class("sr-only")).children(doneText),
            ProgressTrack(h, bar, { class: "h-1.5", variant: "nav" }).children(
              ProgressIndicator(h, bar)
            )
          ),
      }),
      h.p
        .attr("aria-hidden", "true")
        .class(
          "m-0 pt-2 pb-4 text-xs leading-4 text-muted-foreground tabular-nums"
        )
        .children(doneText),
      Stepper(h, { look: "panel", orientation: "vertical" })
        .attr("aria-label", options.label ?? "Steps")
        .children(
          Arr.map(options.steps, (step) => {
            const current = step.id === options.currentId;
            const detail = stepDetail(step);
            const progress = stepProgressText(step);

            let trailing: View.Content<Msg> | null = null;

            if (step.state === "problem") {
              trailing = h.span
                .attr("aria-hidden", "true")
                .class("shrink-0 text-sm font-bold text-destructive")
                .children("!");
            } else if (progress !== undefined) {
              trailing = h.span
                .attr("aria-hidden", "true")
                .class("shrink-0 text-xs text-muted-foreground tabular-nums")
                .children(progress);
            }

            return StepperItem(h, {
              status: stepStatus(step, current),
            }).children(
              StepperTrigger(h, { current })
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
    );
};
