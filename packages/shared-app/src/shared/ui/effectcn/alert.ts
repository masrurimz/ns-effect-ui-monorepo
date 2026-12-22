import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

const base =
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-1 rounded-lg border px-3.5 py-3 text-[13px] text-foreground " +
  "has-[>svg]:grid-cols-[16px_1fr] has-[>svg]:gap-x-2.5 has-[>[data-slot=alert-close]]:pr-10 " +
  "[&>svg]:size-4 [&>svg]:translate-y-0.5";

const variants = {
  default: "border-border bg-card [&>svg]:text-muted-foreground",
  info: "border-brand/25 bg-brand-wash [&>svg]:text-brand",
  success: "border-success/30 bg-success/8 [&>svg]:text-success",
  warning: "border-warning/35 bg-warning/8 [&>svg]:text-warning",
  destructive:
    "border-destructive/30 bg-destructive/6 [&>svg]:text-destructive [&>[data-slot=alert-title]]:text-destructive",
} as const;

export type AlertVariant = keyof typeof variants;

interface ClassOption {
  readonly class?: string | undefined;
}

export const alertVariants = (
  options: ClassOption & { readonly variant?: AlertVariant | undefined } = {}
): string => cn(base, variants[options.variant ?? "default"], options.class);

export const Alert = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly variant?: AlertVariant | undefined } = {}
) => h.div.class(alertVariants(options));

export const AlertTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.p
    .class(cn("col-start-2 leading-5 font-medium", options.class))
    .attr("data-slot", "alert-title");

export const AlertDescription = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div.class(
    cn(
      "text-muted-foreground [&_a]:text-foreground col-start-2 leading-5 [&_a]:underline [&_a]:underline-offset-3 [&_p+p]:mt-1",
      options.class
    )
  );

export const AlertActions = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn("col-start-2 mt-2 flex flex-wrap items-center gap-2", options.class)
  );

export const AlertClose = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly label?: string | undefined } = {}
) =>
  h.button
    .class(
      cn(
        "text-muted-foreground absolute top-2.5 right-2.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-sm outline-none",
        "hover:bg-foreground/8 hover:text-foreground transition-colors duration-150",
        "focus-visible:ring-ring/20 focus-visible:ring-3 [&_svg]:size-3.5",
        options.class
      )
    )
    .attrs({
      type: "button",
      "aria-label": options.label ?? "Dismiss",
      "data-slot": "alert-close",
    })
    .children(
      h
        .el("svg")
        .attrs({
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "2",
          "stroke-linecap": "round",
          "aria-hidden": "true",
        })
        .children(h.el("path").attr("d", "M6 6l12 12M18 6L6 18"))
    );
