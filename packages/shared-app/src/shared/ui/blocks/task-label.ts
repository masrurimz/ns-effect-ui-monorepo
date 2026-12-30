import type { Priority, TaskStage } from "@ns-effect-ui/domain";

export const stageLabel: Record<TaskStage, string> = {
  done: "Done",
  doing: "Doing",
  todo: "To do",
};

export const stages: readonly TaskStage[] = ["todo", "doing", "done"];

export const priorityLabel: Record<Priority, string> = {
  high: "High",
  low: "Low",
  normal: "Normal",
};

export const priorities: readonly Priority[] = ["high", "normal", "low"];
