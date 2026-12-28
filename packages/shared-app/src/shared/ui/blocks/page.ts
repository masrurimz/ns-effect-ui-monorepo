import type { Html } from "effect/ui/html";
import { ChevronLeft } from "lucide";

import { Button } from "#ui/button";

import { LucideIcon } from "./lucide-icon.ts";

export const Page = <Msg>(h: Html.H<Msg>) =>
  h.main.class(
    "mx-auto flex w-full max-w-md min-w-0 flex-col gap-7 bg-background p-4 pb-24 text-foreground md:pt-12"
  );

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
  h.h1
    .class("m-0 text-3xl leading-9 font-semibold tracking-tight")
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
