import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

interface ClassOption {
  readonly class?: string | undefined;
}

const orientations = {
  horizontal:
    "flex-row [&>*:not(:first-child)]:rounded-l-none [&>*:not(:first-child)>button]:rounded-l-none " +
    "[&>*:not(:last-child)]:rounded-r-none [&>*:not(:last-child)>button]:rounded-r-none " +
    "[&>*:not(:first-child)]:border-l-0 [&>*:not(:first-child)>button]:border-l-0",
  vertical:
    "flex-col [&>*:not(:first-child)]:rounded-t-none [&>*:not(:first-child)>button]:rounded-t-none " +
    "[&>*:not(:last-child)]:rounded-b-none [&>*:not(:last-child)>button]:rounded-b-none " +
    "[&>*:not(:first-child)]:border-t-0 [&>*:not(:first-child)>button]:border-t-0",
} as const;

export type ButtonGroupOrientation = keyof typeof orientations;

export const ButtonGroup = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly orientation?: ButtonGroupOrientation | undefined;
    readonly label?: string | undefined;
  } = {}
) =>
  h.div
    .attrs({
      role: "group",
      "aria-label": options.label,
      "data-orientation": options.orientation ?? "horizontal",
    })
    .class(
      cn(
        "flex w-fit items-stretch *:focus-visible:relative *:focus-visible:z-10 [&>*>button:focus-visible]:relative",
        "[&>*:has(>button)]:flex [&>*>button:focus-visible]:z-10",
        orientations[options.orientation ?? "horizontal"],
        options.class
      )
    );

export const ButtonGroupSeparator = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly orientation?: "vertical" | "horizontal" | undefined;
  } = {}
) => {
  const orientation = options.orientation ?? "vertical";

  return h.div
    .attrs({ role: "separator", "aria-orientation": orientation })
    .class(
      cn(
        "bg-border shrink-0 self-stretch",
        orientation === "vertical" ? "w-px" : "h-px",
        options.class
      )
    );
};

export const ButtonGroupText = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.span.class(
    cn(
      "border-input bg-muted inline-flex items-center gap-1.5 rounded-md border px-3 text-[13px] whitespace-nowrap",
      "text-muted-foreground shadow-sm [&_svg]:size-[15px]",
      options.class
    )
  );
