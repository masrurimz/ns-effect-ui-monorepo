import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { DateField } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type DateFieldParts = Pick<
  Component.Headless.Parts<typeof DateField>,
  "input" | "pattern"
>;

const base =
  "h-8.5 w-44 min-w-0 rounded-md border border-input bg-background px-3 text-[13px] text-foreground " +
  "tabular-nums shadow-sm outline-none transition-[border-color,box-shadow] duration-150 " +
  "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 " +
  "data-[invalid]:border-destructive data-[invalid]:focus-visible:ring-destructive/25 " +
  "data-[readonly]:bg-muted data-[readonly]:shadow-none " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:bg-muted data-[disabled]:opacity-60";

const sizes = {
  default: "",
  sm: "h-7 w-36 rounded-sm px-2 text-xs",
  lg: "h-10 w-52 px-3.5 text-sm",
} as const;

export type DateFieldSize = keyof typeof sizes;

export const dateFieldVariants = (
  options: {
    readonly size?: DateFieldSize | undefined;
    readonly class?: string | undefined;
  } = {}
): string => cn(base, sizes[options.size ?? "default"], options.class);

export const DateFieldInput = <Msg>(
  h: Html.H<Msg>,
  dateField: DateFieldParts,
  options: {
    readonly size?: DateFieldSize | undefined;
    readonly class?: string | undefined;
    readonly element?: Html.H<Msg>["input"] | undefined;
  } = {}
) =>
  dateField
    .input((options.element ?? h.input).class(dateFieldVariants(options)))
    .attr("placeholder", dateField.pattern);
