import * as Arr from "effect/Array";
import * as Str from "effect/String";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Check } from "lucide";

import { Button } from "#ui/button";
import { Wheel, WheelGroup } from "#ui/wheel";

import {
  clampDate,
  dayItems,
  formatSheetTitle,
  hourItems,
  formatMonthSheetTitle,
  minuteItems,
  monthItems,
  monthOf,
  nearDayItems,
  partsOf,
  withDatePart,
  yearItems,
} from "./date-wheels-model.ts";
import type { IsoDate, QuickPick } from "./date-wheels-model.ts";
import { LucideIcon } from "./lucide-icon.ts";
import { SheetDialog, SheetHeader } from "./picker-surface.ts";

export const QuickPicks = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly picks: readonly QuickPick[];
    readonly value: IsoDate | null;
    readonly min?: IsoDate | undefined;
    readonly max?: IsoDate | undefined;
    readonly onPicked: (date: IsoDate) => Msg;
    readonly size?: "touch" | "sm" | undefined;
  }
) =>
  h.div.class("flex flex-row gap-2").children(
    Arr.map(options.picks, (pick) => {
      const disabled =
        (options.min !== undefined && pick.date < options.min) ||
        (options.max !== undefined && pick.date > options.max);

      const selected = options.value === pick.date;

      return Button(h, {
        class: "flex-1",
        onPress: options.onPicked(pick.date),
        props: { disabled },
        size: options.size ?? "touch",
        variant: selected ? "brand" : "track",
      })
        .attr("aria-pressed", selected ? "true" : "false")
        .children(pick.label);
    })
  );

const dateWheels = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly id: string;
    readonly today: IsoDate;
    readonly locale?: string | undefined;
    readonly draft: {
      readonly kind: "date" | "month";
      readonly date: IsoDate;
      readonly onChange: (date: IsoDate) => Msg;
    };
    readonly range: {
      readonly min?: IsoDate | undefined;
      readonly max?: IsoDate | undefined;
    };
  }
) =>
  WheelGroup(h).children(
    Wheel(h, {
      id: `${options.id}-day`,
      items: dayItems(options.draft.date),
      label: "Day",
      onPicked: (value) =>
        options.draft.onChange(
          clampDate(
            withDatePart(options.draft.date, "day", Number(value)),
            options.range
          )
        ),
      value: String(partsOf(options.draft.date).day),
    }),
    Wheel(h, {
      id: `${options.id}-month`,
      items: monthItems(options.locale),
      label: "Month",
      onPicked: (value) =>
        options.draft.onChange(
          clampDate(
            withDatePart(options.draft.date, "month", Number(value)),
            options.range
          )
        ),
      size: "wide",
      value: String(partsOf(options.draft.date).month),
    }),
    Wheel(h, {
      id: `${options.id}-year`,
      items: yearItems(options.today, options.draft.date),
      label: "Year",
      onPicked: (value) =>
        options.draft.onChange(
          clampDate(
            withDatePart(options.draft.date, "year", Number(value)),
            options.range
          )
        ),
      value: String(partsOf(options.draft.date).year),
    })
  );

const monthWheels = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly id: string;
    readonly today: IsoDate;
    readonly locale?: string | undefined;
    readonly draft: {
      readonly kind: "date" | "month";
      readonly date: IsoDate;
      readonly onChange: (date: IsoDate) => Msg;
    };
    readonly range: {
      readonly min?: IsoDate | undefined;
      readonly max?: IsoDate | undefined;
    };
  }
) =>
  WheelGroup(h).children(
    Wheel(h, {
      id: `${options.id}-month`,
      items: monthItems(options.locale),
      label: "Month",
      onPicked: (value) =>
        options.draft.onChange(
          clampDate(
            withDatePart(options.draft.date, "month", Number(value)),
            options.range
          )
        ),
      size: "wide",
      value: String(partsOf(options.draft.date).month),
    }),
    Wheel(h, {
      id: `${options.id}-year`,
      items: yearItems(options.today, options.draft.date),
      label: "Year",
      onPicked: (value) =>
        options.draft.onChange(
          clampDate(
            withDatePart(options.draft.date, "year", Number(value)),
            options.range
          )
        ),
      value: String(partsOf(options.draft.date).year),
    })
  );

const nearWheels = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly id: string;
    readonly today: IsoDate;
    readonly locale?: string | undefined;
    readonly minuteStep?: number | undefined;
    readonly draft: {
      readonly kind: "near";
      readonly date: IsoDate;
      readonly time: string;
      readonly onChange: (date: IsoDate, time: string) => Msg;
    };
    readonly range: {
      readonly min?: IsoDate | undefined;
      readonly max?: IsoDate | undefined;
    };
  }
) =>
  WheelGroup(h).children(
    Wheel(h, {
      id: `${options.id}-day`,
      items: nearDayItems(options.today, options.draft.date, options.locale),
      label: "Day",
      onPicked: (value) =>
        options.draft.onChange(
          clampDate(value, options.range),
          options.draft.time
        ),
      size: "wide",
      value: options.draft.date,
    }),
    Wheel(h, {
      id: `${options.id}-hour`,
      items: hourItems(),
      label: "Hour",
      onPicked: (value) =>
        options.draft.onChange(
          options.draft.date,
          `${value}:${Str.split(options.draft.time, ":")[1] ?? "00"}`
        ),
      value: Str.split(options.draft.time, ":")[0] ?? "00",
    }),
    h.span.class("shrink-0 self-center").children("."),
    Wheel(h, {
      id: `${options.id}-minute`,
      items: minuteItems(options.draft.time, options.minuteStep),
      label: "Minute",
      onPicked: (value) =>
        options.draft.onChange(
          options.draft.date,
          `${Str.split(options.draft.time, ":")[0] ?? "00"}:${value}`
        ),
      value: Str.split(options.draft.time, ":")[1] ?? "00",
    })
  );

export type DateWheelsDraft<Msg> =
  | {
      readonly kind: "date";
      readonly date: IsoDate;
      readonly onChange: (date: IsoDate) => Msg;
    }
  | {
      readonly kind: "month";
      readonly date: IsoDate;
      readonly onChange: (date: IsoDate) => Msg;
    }
  | {
      readonly kind: "near";
      readonly date: IsoDate;
      readonly time: string;
      readonly minuteStep?: number | undefined;
      readonly onChange: (date: IsoDate, time: string) => Msg;
    };

export const DateWheelsSheet = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly id: string;
    readonly label: string;
    readonly open: boolean;
    readonly edgeToEdge?: boolean | undefined;
    readonly insetBottom?: number | undefined;
    readonly today: IsoDate;
    readonly locale?: string | undefined;
    readonly picks: readonly QuickPick[];
    readonly min?: IsoDate | undefined;
    readonly max?: IsoDate | undefined;
    readonly draft: DateWheelsDraft<Msg>;
    readonly clear?:
      | { readonly label: string; readonly onPress: Msg }
      | undefined;
    readonly onDone: Msg;
    readonly onClose: Msg;
  }
) => {
  const { draft } = options;

  const range = { max: options.max, min: options.min };

  let title: string;

  if (draft.kind === "month") {
    title = formatMonthSheetTitle(draft.date, options.locale);
  } else if (draft.kind === "date") {
    title = formatSheetTitle(draft.date, null, options.today, options.locale);
  } else {
    title = formatSheetTitle(
      draft.date,
      draft.time,
      options.today,
      options.locale
    );
  }

  let wheels: View.Content<Msg> | null = null;

  if (options.open) {
    if (draft.kind === "date") {
      wheels = dateWheels(h, {
        draft,
        id: options.id,
        locale: options.locale,
        range,
        today: options.today,
      });
    } else if (draft.kind === "month") {
      wheels = monthWheels(h, {
        draft,
        id: options.id,
        locale: options.locale,
        range,
        today: options.today,
      });
    } else {
      wheels = nearWheels(h, {
        draft,
        id: options.id,
        locale: options.locale,
        minuteStep: draft.minuteStep,
        range,
        today: options.today,
      });
    }
  }

  const footer = h.div.class("flex flex-row gap-2").children(
    ...(options.clear === undefined
      ? []
      : [
          Button(h, {
            class: "flex-1",
            onPress: options.clear.onPress,
            size: "touch",
            variant: "track",
          })
            .attr("aria-label", `${options.label} ${options.clear.label}`)
            .children(options.clear.label),
        ]),
    Button(h, {
      class: "flex-1",
      onPress: options.onDone,
      size: "touch",
      variant: "brand-solid",
    })
      .attr("aria-label", `${options.label} Done`)
      .children(LucideIcon(h, { icon: Check }), "Done")
  );

  return SheetDialog(h, {
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    label: options.label,
    onCancel: options.onClose,
    onSwipeClose: options.onClose,
    open: options.open,
  }).children(
    h.div.class("mx-auto w-full max-w-160").children(
      SheetHeader(h, {
        label: options.label,
        onClose: options.onClose,
        value: title,
      }),
      QuickPicks(h, {
        max: options.max,
        min: options.min,
        onPicked: (date) =>
          draft.kind === "near"
            ? draft.onChange(clampDate(date, range), draft.time)
            : draft.onChange(clampDate(date, range)),
        picks: options.picks,
        value:
          draft.kind === "month" ? `${monthOf(draft.date)}-01` : draft.date,
      }),
      wheels,
      footer
    )
  );
};
