import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { FileDrop } from "effect/ui/kit";

import { buttonVariants } from "./button.ts";
import type { ButtonSize, ButtonVariant } from "./button.ts";
import { cn } from "./cn.ts";

export type FileDropParts = Component.Headless.Parts<typeof FileDrop>;

export const FileDropZone = <Msg>(
  h: Html.H<Msg>,
  fileDrop: FileDropParts,
  options: { readonly class?: string | undefined } = {}
) =>
  fileDrop.root(
    h.div.class(
      cn(
        "group border-input flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed " +
          "bg-background px-6 py-8 text-center transition-colors duration-150 " +
          "data-[drag-over]:border-brand data-[drag-over]:bg-brand-wash " +
          "data-[disabled]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60",
        options.class
      )
    )
  );

export const FileDropIcon = <Msg>(
  h: Html.H<Msg>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.span.class(
    cn(
      "bg-muted text-muted-foreground mb-1 inline-grid size-9 place-items-center rounded-full " +
        "group-data-[drag-over]:text-brand [&_svg]:size-4.5",
      options.class
    )
  );

export const FileDropTitle = <Msg>(
  h: Html.H<Msg>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.p.class(cn("text-foreground m-0 text-[13px] font-medium", options.class));

export const FileDropHint = <Msg>(
  h: Html.H<Msg>,
  options: { readonly class?: string | undefined } = {}
) => h.p.class(cn("text-muted-foreground m-0 text-xs", options.class));

export const FileDropTrigger = <Msg>(
  h: Html.H<Msg>,
  fileDrop: FileDropParts,
  options: { readonly class?: string | undefined } = {}
) =>
  fileDrop.trigger(
    h.button.class(
      cn(
        "text-foreground decoration-muted-foreground/50 rounded-xs p-0 font-medium underline underline-offset-4 " +
          "transition-colors duration-150 hover:decoration-current " +
          "data-[disabled]:hover:decoration-muted-foreground/50 data-[disabled]:cursor-not-allowed",
        options.class
      )
    )
  );

export const FileDropButton = <Msg>(
  h: Html.H<Msg>,
  fileDrop: FileDropParts,
  options: {
    readonly variant?: ButtonVariant | undefined;
    readonly size?: ButtonSize | undefined;
    readonly class?: string | undefined;
  } = {}
) =>
  fileDrop.root(
    fileDrop.trigger(
      h.button.class(
        buttonVariants({
          variant: options.variant ?? "outline",
          size: options.size,
          class: cn(
            "data-[drag-over]:border-brand data-[drag-over]:bg-brand-wash",
            options.class
          ),
        })
      )
    )
  );
