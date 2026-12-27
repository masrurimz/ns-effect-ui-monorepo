import type { Html } from "effect/ui/html";
import { ChevronLeft } from "lucide";

import { LucideIcon } from "./lucide-icon.ts";

const focusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

export const Page = <Msg>(h: Html.H<Msg>) =>
  h.main.class(
    "mx-auto flex w-full max-w-md min-w-0 flex-col gap-7 bg-background p-4 pb-24 text-foreground md:pt-12"
  );

export const PAGE_CARD_CLASS = "min-w-0 gap-0 rounded-2xl py-0";

export const PRIMARY_BUTTON_CLASS = `flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-base font-semibold text-primary-foreground transition-colors duration-150 hover:bg-primary/85 disabled:opacity-50 ${focusRing}`;

export const SECONDARY_BUTTON_CLASS = `flex min-h-11 items-center justify-center rounded-xl bg-secondary px-4 text-sm font-semibold text-secondary-foreground transition-colors duration-150 hover:bg-accent disabled:opacity-50 ${focusRing}`;

export const ROUND_BUTTON_CLASS = `flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground transition-colors duration-150 hover:bg-accent ${focusRing}`;

export const LINK_BUTTON_CLASS = `flex items-center justify-center min-h-11 rounded-md text-sm font-semibold text-foreground underline underline-offset-4 ${focusRing}`;

export interface BackButtonOptions<Msg> {
  readonly id?: string | undefined;
  readonly label: string;
  readonly onClick: Msg;
}

export const BackButton = <Msg>(
  h: Html.H<Msg>,
  options: BackButtonOptions<Msg>
) => {
  const button = h.button
    .attr("type", "button")
    .attr("aria-label", options.label)
    .class(ROUND_BUTTON_CLASS)
    .on("click", options.onClick)
    .children(LucideIcon(h, ChevronLeft, "size-5 shrink-0"));

  return options.id === undefined ? button : button.id(options.id);
};

export const PageTitle = <Msg>(h: Html.H<Msg>, title: string) =>
  h.h1
    .class("m-0 text-[28px] leading-9 font-semibold tracking-tight")
    .children(title);

export const SectionTitle = <Msg>(h: Html.H<Msg>, title: string) =>
  h.h2.class("m-0 text-lg leading-6 font-semibold").children(title);

export interface ScrollViewOptions {
  readonly insetBottom: number;
  readonly insetTop: number;
}

export const ScrollView = <Msg>(h: Html.H<Msg>, options: ScrollViewOptions) =>
  h.div.class("h-full w-full overflow-y-auto bg-background").style({
    paddingBottom: `${options.insetBottom}px`,
    paddingTop: `${options.insetTop}px`,
  });

export const RowText = <Msg>(
  h: Html.H<Msg>,
  title: string,
  detail: string | null
) =>
  h.div
    .class("flex min-w-0 flex-1 flex-col text-left")
    .children(
      h.p
        .class(
          "m-0 truncate text-[15px] leading-snug font-semibold text-foreground"
        )
        .children(title),
      detail === null
        ? null
        : h.p
            .class("m-0 truncate text-[13px] leading-5 text-muted-foreground")
            .children(detail)
    );
