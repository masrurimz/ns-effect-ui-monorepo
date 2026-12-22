import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { RadioGroup } from "effect/ui/kit";

import { cn } from "./cn.ts";

type RadioGroupParts = Component.Headless.Parts<typeof RadioGroup>;

interface ClassOption {
  readonly class?: string | undefined;
}

const orientations = {
  vertical: "grid gap-2.5",
  horizontal: "flex flex-wrap items-center gap-x-5 gap-y-2",
} as const;

export const RadioGroupRoot = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & {
    readonly orientation?: keyof typeof orientations | undefined;
  } = {}
) =>
  radioGroup.root(
    h.div.class(
      cn(
        "group/radio-group min-w-0",
        orientations[options.orientation ?? "vertical"],
        options.class
      )
    )
  );

export const RadioGroupRadio = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly value: string }
) =>
  radioGroup.radio({
    element: h.button.class(
      cn(
        "border-input bg-background inline-grid size-4 shrink-0 place-items-center rounded-full border p-0 shadow-sm " +
          "hover:border-muted-foreground data-[checked]:border-brand transition-colors duration-150 " +
          "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[readonly]:cursor-default " +
          "group-aria-[invalid=true]/radio-group:border-destructive",
        options.class
      )
    ),
    value: options.value,
  });

export const RadioGroupIndicator = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly value: string }
) =>
  radioGroup.indicator({
    element: h.span.class(
      cn(
        "bg-brand size-2 rounded-full transition-[scale] duration-150 " +
          "data-[ending-style]:scale-0 data-[starting-style]:scale-0",
        options.class
      )
    ),
    value: options.value,
  });

export const RadioGroupLegend = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) => h.div.class(cn("text-[13px] leading-5 font-medium", options.class));

export const RadioGroupLabel = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.label.class(
    cn(
      "inline-flex cursor-pointer items-center gap-2 text-[13px] leading-4 select-none " +
        "has-[[data-disabled]]:text-muted-foreground has-[[data-disabled]]:cursor-not-allowed",
      options.class
    )
  );
