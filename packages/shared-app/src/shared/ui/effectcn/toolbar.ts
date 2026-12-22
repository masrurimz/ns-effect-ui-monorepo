import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { ButtonElement, Toolbar } from "effect/ui/kit";

import { cn } from "./cn.ts";

type ToolbarParts = Component.Headless.Parts<typeof Toolbar>;

interface ClassOption {
  readonly class?: string | undefined;
}

const control =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-sm border-0 bg-transparent text-[13px] font-medium " +
  "whitespace-nowrap text-foreground no-underline select-none transition-colors duration-150 " +
  "hover:bg-accent hover:text-accent-foreground focus-visible:outline-offset-0 " +
  "[&_svg]:size-4 [&_svg]:shrink-0";

const buttonSizes = {
  icon: "w-8 px-0",
  text: "px-2.5",
} as const;

export type ToolbarButtonSize = keyof typeof buttonSizes;

export const ToolbarRoot = <Msg>(
  h: Html.H<Msg>,
  toolbar: Pick<ToolbarParts, "root">,
  options: ClassOption & { readonly label: string }
) =>
  toolbar.root(
    h.div
      .class(
        cn(
          "group/toolbar bg-background inline-flex items-center gap-1 rounded-lg border p-1 shadow-sm",
          "data-[orientation=vertical]:flex-col",
          options.class
        )
      )
      .attr("aria-label", options.label)
  );

export const ToolbarButton = <Msg>(
  h: Html.H<Msg>,
  toolbar: Pick<ToolbarParts, "button">,
  options: ClassOption & {
    readonly value: string;
    readonly size?: ToolbarButtonSize | undefined;
    readonly label?: string | undefined;
    readonly element?: ButtonElement<Msg> | undefined;
  }
) =>
  toolbar.button({
    element: (options.element ?? h.button)
      .class(
        cn(
          control,
          "group data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[focusable]:pointer-events-auto",
          "data-[focusable]:data-[disabled]:cursor-not-allowed data-[focusable]:data-[disabled]:hover:bg-transparent",
          "data-[pressed]:bg-brand data-[pressed]:text-brand-foreground",
          "data-[popup-open]:bg-accent",
          buttonSizes[options.size ?? "icon"],
          options.class
        )
      )
      .attr("aria-label", options.label),
    value: options.value,
  });

export const ToolbarLink = <Msg>(
  h: Html.H<Msg>,
  toolbar: Pick<ToolbarParts, "link">,
  options: ClassOption & { readonly value: string; readonly href: string }
) =>
  toolbar.link({
    element: h.a
      .class(
        cn(control, "text-muted-foreground px-2.5 font-normal", options.class)
      )
      .attr("href", options.href),
    value: options.value,
  });

export const ToolbarInput = <Msg>(
  h: Html.H<Msg>,
  toolbar: Pick<ToolbarParts, "input">,
  options: ClassOption & {
    readonly value: string;
    readonly type?: string | undefined;
    readonly placeholder?: string | undefined;
    readonly label?: string | undefined;
  }
) =>
  toolbar.input({
    element: h.input
      .class(
        cn(
          "border-input bg-background text-foreground h-8 w-44 rounded-sm border px-2.5 text-[13px] outline-none",
          "placeholder:text-muted-foreground focus-visible:border-ring transition-colors duration-150",
          "data-[disabled]:opacity-50",
          options.class
        )
      )
      .attrs({
        type: options.type ?? "text",
        placeholder: options.placeholder,
        "aria-label": options.label ?? options.placeholder,
      }),
    value: options.value,
  });

export const ToolbarGroup = <Msg>(
  h: Html.H<Msg>,
  toolbar: Pick<ToolbarParts, "group">,
  options: ClassOption & {
    readonly value: string;
    readonly label?: string | undefined;
  }
) =>
  toolbar.group({
    element: h.div
      .class(
        cn(
          "flex items-center gap-0.5 data-[orientation=vertical]:flex-col",
          options.class
        )
      )
      .attr("aria-label", options.label),
    value: options.value,
  });

export const ToolbarSeparator = <Msg>(
  h: Html.H<Msg>,
  toolbar: Pick<ToolbarParts, "separator">,
  options: ClassOption = {}
) =>
  toolbar.separator(
    h.div.class(
      cn(
        "bg-border shrink-0 data-[orientation=horizontal]:my-0.5 data-[orientation=horizontal]:h-px",
        "data-[orientation=horizontal]:w-6 data-[orientation=vertical]:mx-0.5 data-[orientation=vertical]:h-5",
        "data-[orientation=vertical]:w-px",
        options.class
      )
    )
  );
