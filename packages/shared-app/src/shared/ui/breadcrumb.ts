import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

/** The `<nav>` landmark. Put a `BreadcrumbList` inside. */
export const Breadcrumb = <Msg>(h: Html.H<Msg>, options: ClassOption & { readonly label?: string | undefined } = {}) =>
  h.nav.class(cn(options.class)).attr("aria-label", options.label ?? "Breadcrumb")

/** The ordered list of levels: items and separators, in turn. */
export const BreadcrumbList = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.ol.class(cn(
    "m-0 flex list-none flex-wrap items-center gap-1.5 p-0 text-[13px] break-words text-muted-foreground",
    options.class
  ))

/** One level. Put a `BreadcrumbLink`, a `BreadcrumbPage` or a menu inside. */
export const BreadcrumbItem = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.li.class(cn("inline-flex min-w-0 items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:shrink-0", options.class))

/** A level above the current page. */
export const BreadcrumbLink = <Msg>(h: Html.H<Msg>, options: ClassOption & { readonly href: string }) =>
  h.a
    .class(cn(
      "inline-flex min-w-0 items-center gap-1.5 rounded-xs text-muted-foreground no-underline outline-none",
      "transition-colors duration-fast hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40",
      options.class
    ))
    .attr("href", options.href)

/** The current page, the last level. It isn't a link. */
export const BreadcrumbPage = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span
    .class(cn("inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground", options.class))
    .attr("aria-current", "page")

/**
 * The mark between two items. Left empty it draws a chevron; give it children,
 * such as `"/"`, for another mark.
 */
export const BreadcrumbSeparator = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.li
    .attrs({ role: "presentation", "aria-hidden": "true" })
    .class(cn(
      "inline-flex items-center text-muted-foreground/70 select-none [&_svg]:size-3.5",
      "empty:after:size-1.5 empty:after:-translate-x-px empty:after:rotate-45 empty:after:border-t-[1.5px]",
      "empty:after:border-r-[1.5px] empty:after:border-current empty:after:content-['']",
      options.class
    ))

/** Three dots that stand for levels left out. Put it in a menu's trigger to list them. */
export const BreadcrumbEllipsis = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span
    .attrs({ role: "presentation", "aria-hidden": "true" })
    .class(cn("inline-flex size-5 items-center justify-center", options.class))
    .children(
      h.el("svg")
        .attrs({ viewBox: "0 0 24 24", fill: "currentColor", class: "size-3.5" })
        .children(
          h.el("circle").attrs({ cx: "5", cy: "12", r: "1.75" }),
          h.el("circle").attrs({ cx: "12", cy: "12", r: "1.75" }),
          h.el("circle").attrs({ cx: "19", cy: "12", r: "1.75" })
        )
    )
