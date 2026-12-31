import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Str from "effect/String";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide";
import type { IconNode } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";
import {
  CalendarGrid,
  CalendarNext,
  CalendarPrevious,
  CalendarRoot,
} from "#ui/calendar";
import type { CalendarParts } from "#ui/calendar";

import {
  dayCellClass,
  DatePanelMessage,
  fullMonthLabel,
  hourLabel,
  ListboxCenter,
  monthLabel,
  monthStart,
} from "./date-panel-model.ts";
import type { DatePanelModelType, DatePanelProps } from "./date-panel-model.ts";
import { hourItems, minuteItems, partsOf } from "./date-wheels-model.ts";
import { LucideIcon } from "./lucide-icon.ts";

type PanelH = Html.H<typeof DatePanelMessage.Type>;

const header = (
  h: PanelH,
  options: {
    readonly arrows: View.Content<typeof DatePanelMessage.Type>[];
    readonly open: boolean;
    readonly title: string;
  }
) =>
  h.div.class("flex min-h-8 items-center gap-1").children(
    Button(h, {
      onPress: DatePanelMessage.MonthGridToggled(),
      size: "decision-sm",
      variant: options.open ? "brand" : "ghost",
    })
      .attr("aria-expanded", options.open ? "true" : "false")
      .children(
        options.title,
        LucideIcon(h, {
          class: "size-4",
          icon: options.open ? ChevronUp : ChevronDown,
        })
      ),
    h.div
      .class("ms-auto flex flex-row items-center")
      .children(...options.arrows)
  );

export const datePanelMonthGrid = (
  h: PanelH,
  model: DatePanelModelType,
  props: DatePanelProps
) => {
  const { month: shownMonth, year } = partsOf(model.viewMonth);

  const yearArrow = (label: string, step: number, icon: IconNode) =>
    Button(h, {
      onPress: DatePanelMessage.MonthViewed({
        month: `${year + step}-${hourLabel(shownMonth)}-01`,
      }),
      size: "icon-sm",
      variant: "ghost",
    })
      .attr("aria-label", label)
      .children(LucideIcon(h, { class: "size-4", icon }));

  return h.div.class("flex w-71 flex-col gap-2").children(
    header(h, {
      arrows: [
        yearArrow("Previous year", -1, ChevronLeft),
        yearArrow("Next year", 1, ChevronRight),
      ],
      open: true,
      title: String(year),
    }),
    h.div.class("grid grid-cols-3 gap-2").children(
      ...Arr.makeBy(12, (index) => {
        const month = `${year}-${hourLabel(index + 1)}-01`;

        const disabled =
          (props.min !== undefined && month < monthStart(props.min)) ||
          (props.max !== undefined && month > props.max);

        const selected = month === monthStart(model.day);

        return Button(h, {
          onPress: DatePanelMessage.MonthPicked({ month }),
          props: { disabled },
          size: "month",
          variant: selected ? "brand-solid" : "track",
        })
          .attr("aria-pressed", selected ? "true" : "false")
          .key(month)
          .children(monthLabel(index + 1, props.locale));
      })
    )
  );
};

export const datePanelCalendarBody = (
  h: PanelH,
  model: DatePanelModelType,
  props: DatePanelProps,
  calendarParts: CalendarParts
) => {
  const { month, year } = partsOf(model.viewMonth);

  return CalendarRoot(h, calendarParts, {
    class: "w-71",
    variant: "ghost",
  }).children(
    header(h, {
      arrows: [
        CalendarPrevious(h, calendarParts, { size: "sm" }),
        CalendarNext(h, calendarParts, { size: "sm" }),
      ],
      open: false,
      title: `${fullMonthLabel(month, props.locale)} ${year}`,
    }),
    CalendarGrid(h, calendarParts, { class: "mx-auto", dayClass: dayCellClass })
  );
};

export const datePanelTimeColumns = (
  h: PanelH,
  time: NonNullable<DatePanelModelType["time"]>,
  props: DatePanelProps
) => {
  const { hour, minute } = time;
  const hours = hourItems();

  const minutes = minuteItems(
    `${hourLabel(hour)}:${hourLabel(minute)}`,
    props.kind === "date-time" ? props.minuteStep : undefined
  );

  const column = (
    label: "Hour" | "Min",
    values: number[],
    selected: number,
    onPick: (value: number) => typeof DatePanelMessage.Type
  ) => {
    const selectedIndex = Num.clamp(values.indexOf(selected), {
      maximum: Math.max(0, values.length - 1),
      minimum: 0,
    });

    const keydown = (
      payload: Html.KeyPayload
    ): typeof DatePanelMessage.Type | undefined => {
      if (payload.composing) {
        return undefined;
      }

      let target: number | undefined;

      if (payload.key === "ArrowDown") {
        target = selectedIndex + 1;
      } else if (payload.key === "ArrowUp") {
        target = selectedIndex - 1;
      } else if (payload.key === "Home") {
        target = 0;
      } else if (payload.key === "End") {
        target = values.length - 1;
      } else if (payload.key === "PageDown") {
        target = selectedIndex + 10;
      } else if (payload.key === "PageUp") {
        target = selectedIndex - 10;
      }

      if (target === undefined) {
        return undefined;
      }

      const clamped = Num.clamp(target, {
        maximum: values.length - 1,
        minimum: 0,
      });

      const value = values[clamped];

      return value === undefined ? undefined : onPick(value);
    };

    return h.div.class("flex min-w-0 flex-1 flex-col text-center").children(
      h.div
        .class(
          "flex h-8 items-center justify-center text-option-detail font-medium text-muted-foreground"
        )
        .children(label),
      h.div
        .id(`${Str.toLowerCase(label)}-listbox`)
        .class(
          "h-56 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-ring [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        )
        .attr("role", "listbox")
        .attr("aria-label", label)
        .attr("tabindex", "0")
        .attr(
          "aria-activedescendant",
          `${Str.toLowerCase(label)}-option-${selectedIndex}`
        )
        .on("keydown", keydown, { preventDefault: true })
        .onMount(ListboxCenter({ index: selectedIndex }))
        .children(
          ...Arr.map(values, (value, index) =>
            h.div
              .id(`${Str.toLowerCase(label)}-option-${index}`)
              .key(`${label}-${value}`)
              .class(
                cn(
                  "text-detail flex h-8 items-center justify-center rounded-md tabular-nums",
                  index === selectedIndex
                    ? "bg-brand text-brand-foreground font-bold"
                    : "text-foreground hover:bg-accent font-medium"
                )
              )
              .attr("role", "option")
              .attr("aria-selected", `${index === selectedIndex}`)
              .on("click", () =>
                index === selectedIndex ? undefined : onPick(value)
              )
              .children(hourLabel(value))
          )
        )
    );
  };

  return h.div
    .class("flex flex-1 flex-row gap-1 border-s border-border ps-3")
    .children(
      column(
        "Hour",
        Arr.map(hours, (item) => Number(item.value)),
        hour,
        (value) => DatePanelMessage.TimePicked({ hour: value, minute })
      ),
      column(
        "Min",
        Arr.map(minutes, (item) => Number(item.value)),
        minute,
        (value) => DatePanelMessage.TimePicked({ hour, minute: value })
      )
    );
};
