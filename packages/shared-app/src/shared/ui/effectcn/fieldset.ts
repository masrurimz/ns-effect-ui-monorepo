import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Fieldset } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type FieldsetParts = Component.Headless.Parts<typeof Fieldset>;

interface ClassOption {
  readonly class?: string | undefined;
}

const variants = {
  default: "border-0 p-0",
  card: "rounded-lg border border-border bg-card p-5",
} as const;

export type FieldsetVariant = keyof typeof variants;

export const FieldsetRoot = <Msg>(
  h: Html.H<Msg>,
  fieldset: FieldsetParts,
  options: ClassOption & { readonly variant?: FieldsetVariant | undefined } = {}
) =>
  fieldset.root(
    h.fieldset.class(
      cn(
        "m-0 flex min-w-0 flex-col gap-4",
        variants[options.variant ?? "default"],
        options.class
      )
    )
  );

export const FieldsetLegend = <Msg>(
  h: Html.H<Msg>,
  fieldset: FieldsetParts,
  options: ClassOption = {}
) =>
  fieldset.legend(
    h.div.class(
      cn("text-sm font-semibold data-[disabled]:opacity-50", options.class)
    )
  );

export const FieldsetDescription = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) => h.p.class(cn("text-muted-foreground m-0 mt-1 text-[13px]", options.class));
