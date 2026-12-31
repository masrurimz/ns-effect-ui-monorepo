import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { IconNode } from "lucide";

export type StepState = "todo" | "done" | "problem";

/** A step's fill-in amount, drawn as `16/45`. */
export interface StepProgress {
  readonly current: number;
  readonly total: number;
}

/**
 * One step of a multi-step form. Steps are not linear: any step can be
 * opened, whatever its state. `problem` is the spoken reason a step needs
 * attention (for example `"1 missing"`); `summary` is the second line
 * under the name.
 */
export interface Step {
  readonly id: string;
  readonly label: string;
  readonly icon: IconNode;
  readonly summary?: string | undefined;
  readonly state: StepState;
  readonly problem?: string | undefined;
  readonly progress?: StepProgress | undefined;
}

/** The step with this id, or none when no step has it. */
export const stepAt = (
  steps: readonly Step[],
  id: string
): Option.Option<Step> => Arr.findFirst(steps, (step) => step.id === id);

const neighbour = (
  steps: readonly Step[],
  currentId: string,
  offset: 1 | -1
): Option.Option<Step> => {
  const index = Arr.findFirstIndex(steps, (step) => step.id === currentId);

  if (Option.isNone(index)) {
    return Option.none();
  }

  return Option.fromUndefinedOr(steps[index.value + offset]);
};

/** The step after the current one in the list, or none at the last step. */
export const nextStep = (
  steps: readonly Step[],
  currentId: string
): Option.Option<Step> => neighbour(steps, currentId, 1);

/** The step before the current one in the list, or none at the first step. */
export const previousStep = (
  steps: readonly Step[],
  currentId: string
): Option.Option<Step> => neighbour(steps, currentId, -1);

/** How many steps are done. */
export const doneCount = (steps: readonly Step[]): number =>
  Arr.filter(steps, (step) => step.state === "done").length;

/**
 * What a step is called out loud: the name, plus its state when colour
 * alone would hide it. A problem step speaks its reason.
 */
export const stepAccessibleName = (step: Step): string => {
  switch (step.state) {
    case "done": {
      return `${step.label}, done`;
    }

    case "problem": {
      return `${step.label}, ${step.problem ?? "needs attention"}`;
    }

    case "todo": {
      return step.label;
    }

    default: {
      return step.label;
    }
  }
};

/** The second line under a step's name: its summary, else its problem. */
export const stepDetail = (step: Step): string | undefined =>
  step.summary ?? (step.state === "problem" ? step.problem : undefined);

/** A step's progress as `16/45`, or undefined when it has none. */
export const stepProgressText = (step: Step): string | undefined =>
  step.progress === undefined
    ? undefined
    : `${step.progress.current}/${step.progress.total}`;

export type StepViewStatus = "complete" | "current" | "upcoming" | "error";

/** The kit status a step is drawn with. The open step always reads current. */
export const stepStatus = (step: Step, current: boolean): StepViewStatus => {
  if (current) {
    return "current";
  }

  switch (step.state) {
    case "done": {
      return "complete";
    }

    case "problem": {
      return "error";
    }

    case "todo": {
      return "upcoming";
    }

    default: {
      return "upcoming";
    }
  }
};
