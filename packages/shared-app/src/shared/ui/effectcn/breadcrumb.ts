import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

interface ClassOption {
  readonly class?: string | undefined;
}

export const Breadcrumb = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly label?: string | undefined } = {}
) =>
  h.nav
    .class(cn(options.class))
    .attr("aria-label", options.label ?? "Breadcrumb");

export const BreadcrumbList = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.ol.class(
    cn(
      "text-muted-foreground m-0 flex list-none flex-wrap items-center gap-1.5 p-0 text-[13px] break-words",
      options.class
    )
  );

export const BreadcrumbItem = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.li.class(
    cn(
      "inline-flex min-w-0 items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:shrink-0",
      options.class
    )
  );

export const BreadcrumbLink = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly href: string }
) =>
  h.a
    .class(
      cn(
        "text-muted-foreground inline-flex min-w-0 items-center gap-1.5 rounded-xs no-underline outline-none",
        "hover:text-foreground focus-visible:ring-ring/40 transition-colors duration-150 focus-visible:ring-2",
        options.class
      )
    )
    .attr("href", options.href);

export const BreadcrumbPage = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.span
    .class(
      cn(
        "text-foreground inline-flex min-w-0 items-center gap-1.5 font-medium",
        options.class
      )
    )
    .attr("aria-current", "page");

export const BreadcrumbSeparator = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.li
    .attrs({ role: "presentation", "aria-hidden": "true" })
    .class(
      cn(
        "text-muted-foreground/70 inline-flex items-center select-none [&_svg]:size-3.5",
        "empty:after:size-1.5 empty:after:-translate-x-px empty:after:rotate-45 empty:after:border-t-[1.5px]",
        "empty:after:border-r-[1.5px] empty:after:border-current empty:after:content-['']",
        options.class
      )
    );

export const BreadcrumbEllipsis = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.span
    .attrs({ role: "presentation", "aria-hidden": "true" })
    .class(cn("inline-flex size-5 items-center justify-center", options.class))
    .children(
      h
        .el("svg")
        .attrs({
          viewBox: "0 0 24 24",
          fill: "currentColor",
          class: "size-3.5",
        })
        .children(
          h.el("circle").attrs({ cx: "5", cy: "12", r: "1.75" }),
          h.el("circle").attrs({ cx: "12", cy: "12", r: "1.75" }),
          h.el("circle").attrs({ cx: "19", cy: "12", r: "1.75" })
        )
    );
