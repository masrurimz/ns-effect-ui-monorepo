import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Checkbox, CheckboxGroup } from "effect/ui/kit";

import { cn } from "./cn.ts";

type CheckboxGroupParts = Component.Headless.Parts<typeof CheckboxGroup>;

type CheckboxParts = Component.Headless.Parts<typeof Checkbox>;

interface ClassOption {
  readonly class?: string | undefined;
}

const orientations = {
  vertical: "grid gap-2.5",
  horizontal: "flex flex-wrap items-center gap-x-4 gap-y-2",
} as const;

export const CheckboxGroupRoot = <Msg>(
  h: Html.H<Msg>,
  checkboxGroup: CheckboxGroupParts,
  options: ClassOption & {
    readonly orientation?: keyof typeof orientations | undefined;
  } = {}
) =>
  checkboxGroup.root(
    h.div.class(
      cn(
        "min-w-0",
        orientations[options.orientation ?? "vertical"],
        options.class
      )
    )
  );

export const CheckboxGroupLegend = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) => h.div.class(cn("text-[13px] leading-5 font-medium", options.class));

export const CheckboxGroupItem = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.label.class(
    cn(
      "inline-flex cursor-pointer items-center gap-2 text-[13px] leading-4 select-none " +
        "has-[[data-parent]]:font-medium " +
        "has-[[data-disabled]]:text-muted-foreground has-[[data-disabled]]:cursor-not-allowed",
      options.class
    )
  );

export const CheckboxGroupMembers = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) => h.div.class(cn("grid gap-2.5 pl-6", options.class));

export const CheckboxGroupChip = <Msg>(
  h: Html.H<Msg>,
  checkbox: CheckboxParts,
  options: ClassOption = {}
) =>
  checkbox.root(
    h.button.class(
      cn(
        "border-input bg-background inline-flex h-7.5 min-w-10 items-center justify-center rounded-full border px-2.5 " +
          "text-foreground hover:bg-accent text-xs font-medium transition-colors duration-150 " +
          "data-[checked]:border-brand data-[checked]:bg-brand data-[checked]:text-brand-foreground " +
          "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        options.class
      )
    )
  );
