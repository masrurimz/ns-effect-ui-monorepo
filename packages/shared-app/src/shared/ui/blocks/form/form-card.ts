import * as Arr from "effect/Array";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Fieldset } from "effect/ui/kit";

import { cn } from "#lib/cn";
import { FieldsetLegend, FieldsetRoot } from "#ui/fieldset";

export interface FormCardOptions<Msg> {
  readonly label?: string | undefined;
  readonly children: readonly View.Content<Msg>[];
}

export interface FormPairOptions<Msg> {
  readonly children: readonly View.Content<Msg>[];
}

export interface FormSectionOptions<Msg> {
  readonly title: string;
  readonly trailing?: View.Content<Msg> | undefined;
  readonly children: readonly View.Content<Msg>[];
}

const cardClass =
  "overflow-hidden rounded-card bg-card text-card-foreground dark:border dark:border-border";

const rowsClass =
  "flex min-w-0 flex-col divide-y divide-border " +
  "[&>*:first-child]:rounded-t-[calc(var(--radius-card)-1px)] [&>*:last-child]:rounded-b-[calc(var(--radius-card)-1px)]";

/**
 * The card rows sit in, with a hairline between them and no gaps. With a
 * `label` it is a kit `Fieldset` named by that legend; without one, a plain
 * box.
 */
export const FormCard = <Msg>(
  h: Html.H<Msg>,
  options: FormCardOptions<Msg>
) => {
  const rows = h.div.class(rowsClass).children(...options.children);

  if (options.label === undefined) {
    return h.div.class(cn(cardClass, "flex flex-col")).children(rows);
  }

  const { label } = options;

  return Fieldset(h, {
    view: (fieldset) =>
      FieldsetRoot(h, fieldset, { variant: "form-card" }).children(
        FieldsetLegend(h, fieldset, { variant: "card" }).children(label),
        rows
      ),
  });
};

/**
 * Two rows side by side from 360px up, stacked with a hairline between
 * them below that.
 */
export const FormPair = <Msg>(h: Html.H<Msg>, options: FormPairOptions<Msg>) =>
  h.div
    .class("flex min-w-0 flex-col min-[360px]:flex-row")
    .children(
      ...Arr.map(options.children, (child, index) =>
        h.div
          .class(
            cn(
              "min-w-0 min-[360px]:flex-1",
              index === 0 ? "rounded-ss-[inherit]" : "rounded-se-[inherit]",
              index > 0 &&
                "border-border border-t min-[360px]:border-s min-[360px]:border-t-0"
            )
          )
          .children(child)
      )
    );

/** A titled section: the title and its trailing slot over a card. */
export const FormSection = <Msg>(
  h: Html.H<Msg>,
  options: FormSectionOptions<Msg>
) =>
  h.div
    .class("flex min-w-0 flex-col gap-2")
    .children(
      h.div
        .class("flex min-w-0 items-center justify-between gap-3 px-0.5")
        .children(
          h.h2
            .class("m-0 min-w-0 text-sm leading-snug font-semibold")
            .children(options.title),
          options.trailing ?? null
        ),
      ...options.children
    );
