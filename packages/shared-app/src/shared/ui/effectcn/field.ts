import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Field } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type FieldParts = Component.Headless.Parts<typeof Field>;

interface ClassOption {
  readonly class?: string | undefined;
}

const orientations = {
  vertical: "flex-col gap-1.5",
  horizontal: "flex-row items-center justify-between gap-4",
} as const;

export type FieldOrientation = keyof typeof orientations;

export const FieldRoot = <Msg>(
  h: Html.H<Msg>,
  field: FieldParts,
  options: ClassOption & {
    readonly orientation?: FieldOrientation | undefined;
  } = {}
) =>
  field.root(
    h.div.class(
      cn(
        "flex w-full min-w-0",
        orientations[options.orientation ?? "vertical"],
        options.class
      )
    )
  );

export const FieldContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("flex min-w-0 flex-col gap-0.5", options.class));

export const FieldLabel = <Msg>(
  h: Html.H<Msg>,
  field: FieldParts,
  options: ClassOption = {}
) =>
  field.label(
    h.label.class(
      cn(
        "data-[invalid]:text-destructive text-[13px] leading-snug font-medium data-[disabled]:opacity-50",
        options.class
      )
    )
  );

export const FieldLegend = <Msg>(
  h: Html.H<Msg>,
  field: FieldParts,
  options: ClassOption = {}
) =>
  field.legend(
    h.div.class(
      cn(
        "data-[invalid]:text-destructive text-[13px] leading-snug font-medium data-[disabled]:opacity-50",
        options.class
      )
    )
  );

export const FieldDescription = <Msg>(
  h: Html.H<Msg>,
  field: FieldParts,
  options: ClassOption = {}
) =>
  field.description(
    h.p.class(
      cn(
        "text-muted-foreground m-0 text-xs leading-normal data-[disabled]:opacity-50",
        options.class
      )
    )
  );

export const FieldError = <Msg>(
  h: Html.H<Msg>,
  field: FieldParts,
  options: ClassOption = {}
) =>
  field.error(
    h.div.class(cn("text-destructive text-xs leading-normal", options.class))
  );
