import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

interface ClassOption {
  readonly class?: string | undefined;
}

export type TimelineOrientation = "vertical" | "horizontal";

export type TimelineAlign = "start" | "alternate";

export const Timeline = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly orientation?: TimelineOrientation | undefined;
    readonly align?: TimelineAlign | undefined;
  } = {}
) =>
  h.ol
    .class(
      cn(
        "group/timeline m-0 flex list-none p-0 text-[13px]",
        "data-[orientation=horizontal]:w-full data-[orientation=horizontal]:items-start data-[orientation=vertical]:flex-col",
        options.class
      )
    )
    .attrs({
      "data-orientation": options.orientation ?? "vertical",
      "data-align": options.align ?? "start",
    });

export const TimelineItem = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.li.class(
    cn(
      "group/item flex min-w-0 gap-3",
      "group-data-[orientation=horizontal]/timeline:flex-1 group-data-[orientation=horizontal]/timeline:flex-col",
      "group-data-[orientation=horizontal]/timeline:gap-2.5 group-data-[orientation=horizontal]/timeline:last:flex-none",
      "group-data-[align=alternate]/timeline:grid group-data-[align=alternate]/timeline:grid-cols-[1fr_auto_1fr]",
      options.class
    )
  );

export const TimelineSeparator = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div.class(
    cn(
      "flex shrink-0 flex-col items-center",
      "group-data-[orientation=horizontal]/timeline:flex-row",
      "group-data-[align=alternate]/timeline:col-start-2 group-data-[align=alternate]/timeline:row-start-1",
      options.class
    )
  );

const tones = {
  dot: {
    default: "bg-muted-foreground/45",
    brand: "bg-brand",
    success: "bg-success",
    warning: "bg-warning",
    destructive: "bg-destructive",
  },
  icon: {
    default: "border-border bg-background text-muted-foreground",
    brand: "border-transparent bg-brand-soft text-brand-soft-foreground",
    success: "border-success/30 bg-success/10 text-success",
    warning: "border-warning/30 bg-warning/10 text-warning",
    destructive: "border-destructive/30 bg-destructive/10 text-destructive",
  },
} as const;

const markers = {
  dot: "my-[5px] size-2.5 rounded-full ring-4 ring-background",
  icon: "-mt-1 grid size-7 place-items-center rounded-full border [&_svg]:size-3.5",
  avatar:
    "-mt-1 grid size-7 place-items-center overflow-hidden rounded-full ring-4 ring-background [&>*]:size-full",
} as const;

export type TimelineDotVariant = keyof typeof markers;

export type TimelineTone = keyof typeof tones.dot;

export const TimelineDot = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly variant?: TimelineDotVariant | undefined;
    readonly tone?: TimelineTone | undefined;
  } = {}
) => {
  const variant = options.variant ?? "dot";
  const tone = options.tone ?? "default";

  let toneClass = "";

  if (variant === "dot") {
    toneClass = tones.dot[tone];
  } else if (variant === "icon") {
    toneClass = tones.icon[tone];
  }

  return h.span
    .class(
      cn(
        "relative z-10 shrink-0",
        markers[variant],
        toneClass,
        "group-data-[orientation=horizontal]/timeline:my-0 group-data-[orientation=horizontal]/timeline:mt-0",
        options.class
      )
    )
    .attr("aria-hidden", variant === "avatar" ? undefined : "true");
};

export const TimelineConnector = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.span
    .class(
      cn(
        "bg-border my-1.5 block min-h-4 w-px flex-1 group-last/item:hidden",
        "group-data-[orientation=horizontal]/timeline:mx-2 group-data-[orientation=horizontal]/timeline:my-0",
        "group-data-[orientation=horizontal]/timeline:h-px group-data-[orientation=horizontal]/timeline:min-h-0",
        "group-data-[orientation=horizontal]/timeline:w-auto group-data-[orientation=horizontal]/timeline:min-w-6",
        options.class
      )
    )
    .attr("aria-hidden", "true");

export const TimelineContent = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div.class(
    cn(
      "grid min-w-0 flex-1 content-start gap-1 pb-6 group-last/item:pb-0",
      "group-data-[orientation=horizontal]/timeline:pr-4 group-data-[orientation=horizontal]/timeline:pb-0",
      "group-data-[align=alternate]/timeline:col-start-3 group-data-[align=alternate]/timeline:row-start-1",
      "group-data-[align=alternate]/timeline:group-even/item:col-start-1",
      "group-data-[align=alternate]/timeline:group-even/item:text-end",
      options.class
    )
  );

export const TimelineOpposite = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div.class(
    cn(
      "text-muted-foreground hidden pt-px text-xs leading-5 tabular-nums",
      "group-data-[align=alternate]/timeline:col-start-1 group-data-[align=alternate]/timeline:row-start-1",
      "group-data-[align=alternate]/timeline:block group-data-[align=alternate]/timeline:text-end",
      "group-data-[align=alternate]/timeline:group-even/item:col-start-3",
      "group-data-[align=alternate]/timeline:group-even/item:text-start",
      options.class
    )
  );

export const TimelineHeader = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div.class(
    cn(
      "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5",
      "group-data-[align=alternate]/timeline:group-even/item:flex-row-reverse",
      options.class
    )
  );

export const TimelineTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn("text-foreground leading-5 font-medium", options.class));

export const TimelineTime = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.time.class(
    cn(
      "text-muted-foreground text-xs whitespace-nowrap tabular-nums",
      options.class
    )
  );

export const TimelineBody = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("text-muted-foreground leading-5", options.class));
