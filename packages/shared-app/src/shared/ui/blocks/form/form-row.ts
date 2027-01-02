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
    options.label,
    options.optional === true
      ? h.span.class("font-normal").children(" (optional)")
      : null
  );

/** The line under the control: the error while invalid, otherwise the help. */
export const FormRowMessage = <Msg>(
  h: Html.H<Msg>,
  options: FormRowMessageOptions
) => {
  if (options.error !== undefined && options.error !== "") {
    return h.span
      .class(
        "mt-1.25 flex items-start gap-1.5 text-detail font-medium text-destructive"
      )
      .children(
        LucideIcon(h, { class: "mt-0.5 size-3.5 shrink-0", icon: CircleAlert }),
        h.span.children(options.error)
      );
  }

  return options.help === undefined || options.help === ""
    ? null
    : h.span
        .class("mt-1.25 block text-detail text-muted-foreground")
        .children(options.help);
};

const frameSizes = {
  hero: "min-h-[76px] py-3 [@media(pointer:fine)]:min-h-16",
  row: "min-h-[58px] pt-[10px] pb-[11px] [@media(pointer:fine)]:min-h-12",
} as const;

/**
 * One row of a form: label over control, a red edge while invalid and a
 * muted fill while locked. The focus ring sits 4px inside the row with four
 * equal corners, so it looks the same in any place in the card. Rows sit in a
 * `FormCard` with hairlines between them and no gaps.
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
        "after:pointer-events-none after:absolute after:inset-1 after:rounded-[calc(var(--radius-card)-4px)]",
        "after:duration-fast has-[:focus-visible]:after:ring-brand after:transition-[box-shadow] has-[:focus-visible]:after:ring-2 has-[:focus-visible]:after:ring-inset",
        frameSizes[size],
        options.locked === true && "bg-muted/60",
        options.invalid === true && "shadow-[inset_3px_0_0_var(--destructive)]"
      )
    )
    .attr("data-invalid", options.invalid === true ? "" : undefined)
    .attr("data-locked", options.locked === true ? "" : undefined)
    .attr("data-size", size)
    .children(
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
