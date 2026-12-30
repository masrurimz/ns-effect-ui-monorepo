import type { Html } from "effect/ui/html";
import { ChevronLeft } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";

import { LucideIcon } from "./lucide-icon.ts";

export interface PageOptions<Action = never> {
  readonly action?: Action | undefined;
  readonly eyebrow?: string | undefined;
  readonly title?: string | undefined;
  readonly wide?: boolean | undefined;
}

const isActionElement = <Msg>(value: unknown): value is Html.Element<Msg> =>
  typeof value === "object" && value !== null;

export const Page = <Msg, Action>(
  h: Html.H<Msg>,
  options?: PageOptions<Action>
) => {
  const action = isActionElement<Msg>(options?.action)
    ? options.action
    : undefined;

  const header =
    options?.title === undefined
      ? null
      : h.div
          .class("flex min-h-11 flex-wrap items-center justify-between gap-3")
          .children(
            h.div
              .class("min-w-0")
              .children(
                options.eyebrow === undefined
                  ? null
                  : h.p
                      .class(
                        "m-0 mb-0.5 hidden text-[12.5px] leading-4 font-[560] text-muted-foreground sm:block"
                      )
                      .children(options.eyebrow),
                h.h1
                  .class("m-0 text-title text-foreground")
                  .children(options.title)
              ),
            action ?? null
          );

  const narrow = options?.wide !== true && options?.title !== undefined;

  return h.main
    .id("main-content")
    .class(
      cn(
        "bg-background text-foreground mx-auto flex w-full min-w-0 flex-col gap-5.5 px-4 pt-3.5 pb-16 sm:px-6 sm:pt-6.5 @min-[860px]:gap-6 @min-[860px]:px-9 @min-[860px]:pt-7.5",
        narrow || options?.wide === true ? "max-w-265" : "max-w-180",
        narrow && "[&>*]:max-w-180"
      )
    )
    .children(header === null ? [] : [header]);
};

export interface BackButtonOptions<Msg> {
  readonly id?: string | undefined;
  readonly label: string;
  readonly onClick: Msg;
}

export const BackButton = <Msg>(
  h: Html.H<Msg>,
  options: BackButtonOptions<Msg>
) => {
  const button = Button(h, {
    onPress: options.onClick,
    size: "touch-icon",
    variant: "surface",
  })
    .attr("aria-label", options.label)
    .children(LucideIcon(h, { class: "size-5 shrink-0", icon: ChevronLeft }));

  return options.id === undefined ? button : button.id(options.id);
};

export const PageTitle = <Msg>(h: Html.H<Msg>, title: string) =>
  h.h1.class("m-0 text-title").children(title);

export const SectionTitle = <Msg>(h: Html.H<Msg>, title: string) =>
  h.h2.class("m-0 text-bar-title").children(title);

export interface ScrollViewOptions {
  readonly insetBottom: number;
  readonly insetTop: number;
}

export const ScrollView = <Msg>(h: Html.H<Msg>, options: ScrollViewOptions) =>
  h.div.class("h-full w-full overflow-y-auto bg-background").style({
    paddingBottom: `${options.insetBottom}px`,
    paddingTop: `${options.insetTop}px`,
  });

export interface RowTextOptions {
  readonly detail: string | null;
  readonly title: string;
}

export const RowText = <Msg>(h: Html.H<Msg>, options: RowTextOptions) =>
  h.div
    .class("flex min-w-0 grow basis-32 flex-col text-start")
    .children(
      h.p
        .class(
          "m-0 min-h-0 wrap-anywhere text-base leading-snug font-semibold text-foreground"
        )
        .children(options.title),
      options.detail === null
        ? null
        : h.p
            .class(
              "m-0 min-h-0 wrap-anywhere text-sm leading-5 text-muted-foreground"
            )
            .children(options.detail)
    );
