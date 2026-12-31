import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field, Popover } from "effect/ui/kit";
import { Calendar as CalendarIcon, X } from "lucide";

import { Button } from "#ui/button";
import { FieldDescription, FieldError, FieldLabel } from "#ui/field";
import { PopoverPopup, PopoverPositioner } from "#ui/popover";
import type { PopoverParts } from "#ui/popover";

import type { DatePanelProps } from "./date-panel-model.ts";
import { DatePanel } from "./date-panel.ts";
import type { QuickPick } from "./date-wheels-model.ts";
import { DateWheelsSheet } from "./date-wheels.ts";
import type { DateWheelsDraft } from "./date-wheels.ts";
import { FormRowFrame, FormRowLabel, FormRowMessage } from "./form/form-row.ts";
import type { FormRowSize } from "./form/form-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import type { PickerSurfaceKind } from "./picker-surface.ts";

/** What every precision takes. `Value` and `Draft` follow the precision. */
export interface DatePickerBaseOptions<Msg, Value, Draft> {
  readonly id: string;
  readonly label: string;
  /** The committed value. The form owns it. */
  readonly value: Value;
  readonly onChange: (value: Value) => Msg;
  /** What the open phone sheet shows before Done. */
  readonly draft: Draft;
  readonly onDraftChange: (draft: Draft) => Msg;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly surface: PickerSurfaceKind;
  /** Opens beside this element instead of drawing a row of its own. */
  readonly anchorId?: string | undefined;
  /** Empties the field. Off unless the field is `optional` or this is set. */
  readonly clearLabel?: string | undefined;
  readonly edgeToEdge?: boolean | undefined;
  readonly error?: string | undefined;
  readonly help?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly leading?: View.Content<Msg> | undefined;
  readonly locale?: string | undefined;
  readonly locked?: boolean | undefined;
  readonly optional?: boolean | undefined;
  /** Leave out to hide the quick picks. */
  readonly picks?: readonly QuickPick[] | undefined;
  readonly placeholder?: string | undefined;
  readonly size?: FormRowSize | undefined;
}

/** What one precision shows on each surface. */
export interface DatePickerParts<Msg> {
  readonly display: string;
  readonly onCleared: Msg;
  readonly onCommitted: (picked: {
    readonly day: string;
    readonly hour: number | null;
    readonly minute: number | null;
  }) => Msg;
  readonly onDone: Msg;
  readonly panel: DatePanelProps;
  readonly wheels: DateWheelsDraft<Msg>;
}

const ignoreSettled = (): undefined => undefined;

const popoverProps = {
  align: "end",
  collisionAvoidance: { fallbackAxisSide: "end", side: "flip" },
  collisionPadding: 16,
  side: "bottom",
  sideOffset: 8,
} as const;

export const datePickerField = <Msg, Value, Draft>(
  h: Html.H<Msg>,
  options: DatePickerBaseOptions<Msg, Value, Draft>,
  parts: DatePickerParts<Msg>
) => {
  const { anchorId, id, label, open } = options;

  const { panel } = parts;

  const empty = panel.value === null;

  const sheet = () =>
    DateWheelsSheet(h, {
      clear:
        empty || panel.clearLabel === undefined
          ? undefined
          : { label: panel.clearLabel, onPress: parts.onCleared },
      draft: parts.wheels,
      edgeToEdge: options.edgeToEdge,
      id,
      insetBottom: options.insetBottom,
      label,
      locale: options.locale,
      max: panel.max,
      min: panel.min,
      onClose: options.onOpenChange(false),
      onDone: parts.onDone,
      open,
      picks: panel.picks,
      today: panel.today,
    });

  const popup = (popover: PopoverParts) =>
    popover.portal(h.div)?.children(
      PopoverPositioner(h, popover).children(
        PopoverPopup(h, popover, {
          size: panel.kind === "date-time" ? "date" : "date-narrow",
        })
          .attr("aria-label", `Choose ${label}`)
          .children(
            DatePanel(h, {
              key: `${id}-date-panel`,
              onEmit: {
                Cleared: () => parts.onCleared,
                Committed: ({ day, hour, minute }) =>
                  parts.onCommitted({ day, hour, minute }),
              },
              props: panel,
            })
          )
      )
    );

  const popoverEvents = {
    RequestedClose: () => options.onOpenChange(false),
    RequestedOpen: () => options.onOpenChange(true),
    Settled: ignoreSettled,
  };

  if (anchorId !== undefined) {
    return options.surface === "sheet"
      ? h.div.class("contents").children(sheet())
      : h.div.class("contents").children(
          Popover(h, {
            key: `${anchorId}-popover`,
            onEmit: popoverEvents,
            props: { ...popoverProps, anchor: anchorId, open },
            view: (popover) => h.div.class("contents").children(popup(popover)),
          })
        );
  }

  const size = options.size ?? "row";
  const locked = options.locked === true;
  const hasError = options.error !== undefined && options.error !== "";
  const hasHelp = options.help !== undefined && options.help !== "";

  const row = Field(h, {
    key: id,
    props: { described: !hasError && hasHelp, id, invalid: hasError },
    view: (field) => {
      let message: View.Content<Msg> | undefined;

      if (hasError) {
        message =
          FieldError(h, field, { size })?.children(
            FormRowMessage(h, { error: options.error })
          ) ?? undefined;
      } else if (hasHelp) {
        message = FieldDescription(h, field, { size }).children(
          FormRowMessage(h, { help: options.help })
        );
      }

      const clear =
        options.optional === true && !empty && !locked
          ? Button(h, {
              onPress: parts.onCleared,
              size: "icon",
              variant: "ghost",
            })
              .attr("aria-label", `Clear ${label}`)
              .children(LucideIcon(h, { class: "size-4", icon: X }))
          : undefined;

      const frame = (control: View.Content<Msg>) =>
        field.root(
          FormRowFrame(h, {
            control,
            invalid: hasError,
            label: FieldLabel(h, field, { size }).children(
              FormRowLabel(h, { label, optional: options.optional })
            ),
            leading: options.leading,
            locked,
            message,
            size,
            trailing: clear,
          })
        );

      const trigger = (onPress?: Msg) =>
        field
          .control(
            Button(h, {
              onPress,
              props: { disabled: locked },
              size: size === "hero" ? "date-trigger-hero" : "date-trigger",
              variant: "bare",
            }).attr("aria-label", `${label} ${parts.display}`)
          )
          .children(
            h.span
              .class("flex min-w-0 flex-1 items-center justify-between gap-2.5")
              .children(
                h.span
                  .class(
                    empty
                      ? "min-w-0 truncate font-normal text-muted-foreground"
                      : "min-w-0 truncate"
                  )
                  .children(parts.display),
                LucideIcon(h, {
                  class: "size-4.5 shrink-0 text-muted-foreground",
                  icon: CalendarIcon,
                })
              )
          );

      if (options.surface === "sheet") {
        return frame(
          h.div.class("min-w-0").children(
            trigger(options.onOpenChange(true))
              .attr("aria-haspopup", "dialog")
              .attr("aria-expanded", open ? "true" : "false"),
            sheet()
          )
        );
      }

      return Popover(h, {
        key: `${id}-popover`,
        onEmit: popoverEvents,
        props: { ...popoverProps, open },
        view: (popover) =>
          frame(
            h.div
              .class("min-w-0")
              .children(popover.trigger({ element: trigger() }), popup(popover))
          ),
      });
    },
  });

  return h.div.class("contents").children(row);
};
