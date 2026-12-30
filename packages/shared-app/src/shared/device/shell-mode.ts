import * as Schema from "effect/Schema";

export const ShellModeSchema = Schema.Literals(["bar", "open", "over", "rail"]);

export type ShellMode = typeof ShellModeSchema.Type;

export interface ShellModeInput {
  readonly height: number;
  readonly isNative: boolean;
  readonly sidebarClosed: boolean;
  readonly sidebarOverOpen: boolean;
  readonly width: number;
}

export const shellModeFor = (input: ShellModeInput): ShellMode => {
  if (input.isNative || input.width < 600) {
    return "bar";
  }

  if (input.width >= 1024 && input.height >= 480) {
    return input.sidebarClosed ? "rail" : "open";
  }

  return input.sidebarOverOpen ? "over" : "rail";
};

export const isCompactRail = (input: ShellModeInput): boolean =>
  shellModeFor(input) === "rail" && input.height < 480 && input.width >= 600;
