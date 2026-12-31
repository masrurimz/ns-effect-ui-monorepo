import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { CircleAlert, Lock } from "lucide";

import { cn } from "#lib/cn";

import { LucideIcon } from "../lucide-icon.ts";

export type FormRowSize = "row" | "hero";

export interface FormRowFrameOptions<Msg> {
  readonly label: View.Content<Msg>;
  readonly control: View.Content<Msg>;
  readonly leading?: View.Content<Msg> | undefined;
  readonly trailing?: View.Content<Msg> | undefined;
  readonly message?: View.Content<Msg> | undefined;
  readonly invalid?: boolean | undefined;
  readonly locked?: boolean | undefined;
  readonly size?: FormRowSize | undefined;
}

export interface FormRowLabelOptions {
  readonly label: string;
  readonly optional?: boolean | undefined;
}

export interface FormRowMessageOptions {
  readonly error?: string | undefined;
  readonly help?: string | undefined;
}

/** The label text: `Name`, or `Name (optional)` when the field may be left empty. */
export const FormRowLabel = <Msg>(
  h: Html.H<Msg>,
  options: FormRowLabelOptions
) =>
  h.span.children(
    options.optional === true ? `${options.label} (optional)` : options.label
  );

/** The line under the control: the error while invalid, otherwise the help. */
export const FormRowMessage = <Msg>(
  h: Html.H<Msg>,
  options: FormRowMessageOptions
) => {
  if (options.error !== undefined && options.error !== "") {
    return h.span
      .class(
        "flex items-start gap-1.5 text-detail leading-snug text-destructive"
      )
      .children(
        LucideIcon(h, { class: "mt-0.5 size-3.5 shrink-0", icon: CircleAlert }),
        h.span.children(options.error)
      );
  }

  return options.help === undefined || options.help === ""
    ? null
    : h.span
        .class("block text-detail leading-snug text-muted-foreground")
        .children(options.help);
};

const frameSizes = {
  hero: "min-h-[76px] py-3 [@media(pointer:fine)]:min-h-16",
  row: "min-h-[58px] py-2 [@media(pointer:fine)]:min-h-12",
} as const;

/**
 * One row of a form: label over control, with the focus ring on the whole
 * row, a red edge while invalid and a muted fill while locked. Rows sit in
 * a `FormCard` with hairlines between them and no gaps.
 */
export const FormRowFrame = <Msg>(
  h: Html.H<Msg>,
  options: FormRowFrameOptions<Msg>
) => {
  const size = options.size ?? "row";

  const trailing =
    options.trailing ??
    (options.locked === true
      ? h.span
          .class("shrink-0 text-muted-foreground")
          .children(LucideIcon(h, { class: "size-4", icon: Lock }))
      : undefined);

  return h.div
    .class(
      cn(
        "group/row text-foreground relative flex min-w-0 flex-col justify-center rounded-[inherit] px-3.5",
        "duration-fast focus-within:ring-brand transition-[box-shadow] focus-within:ring-2 focus-within:ring-inset",
        frameSizes[size],
        options.locked === true && "bg-muted/60"
      )
    )
    .attr("data-invalid", options.invalid === true ? "" : undefined)
    .attr("data-locked", options.locked === true ? "" : undefined)
    .attr("data-size", size)
    .children(
      options.invalid === true
        ? h.span
            .class(
              "pointer-events-none absolute inset-y-2 start-0 w-0.75 rounded-full bg-destructive"
            )
            .attr("aria-hidden", "true")
        : null,
      h.div
        .class("flex min-w-0 items-center gap-3")
        .children(
          options.leading ?? null,
          h.div
            .class("flex min-w-0 flex-1 flex-col gap-0.5")
            .children(options.label, options.control, options.message ?? null),
          trailing ?? null
        )
    );
};
