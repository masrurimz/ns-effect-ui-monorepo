import * as Arr from "effect/Array";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ChevronDown } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";

import { FormCard } from "./form/form-card.ts";
import { LucideIcon } from "./lucide-icon.ts";
import { RowText } from "./page.ts";

/** The colour a status or fact value is drawn in. The words always carry the meaning. */
export type ListRowTone = "muted" | "warning" | "destructive";

export interface ListRowOptions<Msg> {
  readonly eyebrow?: string | undefined;
  readonly title: string;
  readonly detail?: string | undefined;
  readonly leading?: View.Content<Msg> | undefined;
  readonly value?: string | undefined;
  readonly status?:
    | { readonly text: string; readonly tone?: ListRowTone | undefined }
    | undefined;
  readonly trailing?: View.Content<Msg> | undefined;
  readonly layout?: "stacked" | "columns" | undefined;
  readonly expand?:
    | {
        readonly id: string;
        readonly label: string;
        readonly open: boolean;
        readonly onToggle: Msg;
        readonly panel: View.Content<Msg>;
      }
    | undefined;
}

const toneClasses: Readonly<Record<ListRowTone, string>> = {
  destructive: "text-destructive",
  muted: "text-muted-foreground",
  warning: "text-warning-foreground",
};

const stackedValueClass =
  "m-0 text-list-title whitespace-nowrap text-foreground tabular-nums";

const columnValueClass =
  "m-0 w-27.5 shrink-0 text-end text-list-title whitespace-nowrap text-foreground tabular-nums";

const statusView = <Msg>(
  h: Html.H<Msg>,
  status: ListRowOptions<Msg>["status"]
) =>
  status === undefined
    ? null
    : h.p
        .class(cn("text-list-status m-0", toneClasses[status.tone ?? "muted"]))
        .children(status.text);

const valueView = <Msg>(
  h: Html.H<Msg>,
  value: string | undefined,
  className: string
) => (value === undefined ? null : h.p.class(className).children(value));

const rightColumn = <Msg>(
  h: Html.H<Msg>,
  value: View.Content<Msg> | null,
  secondLine: View.Content<Msg> | null
) =>
  value === null && secondLine === null
    ? null
    : h.div
        .class("flex shrink-0 flex-col items-end text-end")
        .children(value, secondLine);

const columnsRow = <Msg>(h: Html.H<Msg>, options: ListRowOptions<Msg>) => {
  const detailView =
    options.detail === undefined
      ? null
      : h.p
          .class("m-0 w-44 shrink-0 text-detail text-muted-foreground")
          .children(options.detail);

  const value = valueView(h, options.value, columnValueClass);

  const status = statusView(h, options.status);

  const end = options.trailing ?? status;

  const trailingView =
    end === null
      ? null
      : h.div.class("flex w-40 shrink-0 justify-end").children(end);

  return h.div.class("min-w-0 px-3.5 py-3").children(
    h.div.class("flex min-w-0 items-center gap-5").children(
      options.leading ?? null,
      RowText(h, {
        detail: null,
        eyebrow: options.eyebrow,
        title: options.title,
      }),
      detailView,
      value,
      trailingView
    )
  );
};

const expandableRow = <Msg>(
  h: Html.H<Msg>,
  options: ListRowOptions<Msg>,
  expand: NonNullable<ListRowOptions<Msg>["expand"]>
) => {
  const linkView = expand.open
    ? null
    : h.span
        .class("inline-flex items-center gap-0.5 text-list-review text-brand")
        .children(
          expand.label,
          LucideIcon(h, { class: "size-4 shrink-0", icon: ChevronDown })
        );

  const secondLine = linkView ?? statusView(h, options.status);

  const rightView = rightColumn(
    h,
    valueView(h, options.value, stackedValueClass),
    secondLine
  );

  const accessibleName = Arr.join(
    [
      options.title,
      ...(options.value === undefined ? [] : [options.value]),
      expand.label,
    ],
    " · "
  );

  const panel = expand.open
    ? h.div.id(`${expand.id}-panel`).class("min-w-0").children(expand.panel)
    : null;

  return h.div.class("min-w-0 px-3.5 py-3").children(
    Button(h, { onPress: expand.onToggle, size: "list-row", variant: "bare" })
      .id(expand.id)
      .attr("aria-controls", `${expand.id}-panel`)
      .attr("aria-expanded", expand.open ? "true" : "false")
      .attr("aria-label", accessibleName)
      .children(
        options.leading ?? null,
        RowText(h, {
          detail: options.detail ?? null,
          eyebrow: options.eyebrow,
          title: options.title,
        }),
        rightView
      ),
    panel
  );
};

const plainRow = <Msg>(h: Html.H<Msg>, options: ListRowOptions<Msg>) => {
  const rightView = rightColumn(
    h,
    valueView(h, options.value, stackedValueClass),
    statusView(h, options.status)
  );

  return h.div.class("min-w-0 px-3.5 py-3").children(
    h.div.class("flex min-w-0 items-center gap-3").children(
      options.leading ?? null,
      RowText(h, {
        detail: options.detail ?? null,
        eyebrow: options.eyebrow,
        title: options.title,
      }),
      rightView,
      options.trailing ?? null
    )
  );
};

/**
 * One list row: leading tile, avatar or checkbox, the text column, then the
 * value with a status or the review link under it, and one trailing action.
 * A missing part leaves no gap. With `expand` the header is a single toggle
 * button and the panel is drawn only while open; `trailing` is not used then.
 */
export const ListRow = <Msg>(h: Html.H<Msg>, options: ListRowOptions<Msg>) => {
  if (options.layout === "columns") {
    return columnsRow(h, options);
  }

  if (options.expand !== undefined) {
    return expandableRow(h, options, options.expand);
  }

  return plainRow(h, options);
};

/** A fact line above the decision buttons: muted label left, value right. */
export const ListFact = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly label: string;
    readonly tone?: ListRowTone | undefined;
    readonly value: string;
  }
) =>
  h.div
    .class("mt-2 flex min-w-0 items-center justify-between gap-3")
    .children(
      h.span.class("text-detail text-muted-foreground").children(options.label),
      h.span
        .class(
          cn(
            "text-list-fact tabular-nums",
            options.tone === undefined || options.tone === "muted"
              ? "text-foreground"
              : toneClasses[options.tone]
          )
        )
        .children(options.value)
    );

/** The two equal decision buttons, side by side with an 8px gap. */
export const ListDecision = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly approve: View.Content<Msg>;
    readonly reject: View.Content<Msg>;
  }
) =>
  h.div
    .class("grid min-w-0 grid-cols-2 gap-2 [&>*]:min-w-0")
    .children(options.reject, options.approve);

/** The card the rows sit in, with a hairline between them and an optional section heading. */
export const ListCard = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly count?: number | undefined;
    readonly rows: readonly View.Content<Msg>[];
    readonly title?: string | undefined;
  }
) => {
  const card = FormCard(h, { children: [...options.rows] });

  if (options.title === undefined) {
    return card;
  }

  return h.div
    .class("flex min-w-0 flex-col gap-2")
    .children(
      h.h2
        .class(
          "m-0 flex items-baseline gap-1.5 px-2.5 text-list-section text-muted-foreground"
        )
        .children(
          h.span.children(options.title),
          options.count === undefined
            ? null
            : h.span.children(String(options.count))
        ),
      card
    );
};
