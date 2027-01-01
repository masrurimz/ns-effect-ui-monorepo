import type { Html } from "effect/ui/html";

import { cn } from "#lib/cn";

import { PageHeadline } from "./page-news.ts";
import type { PageNews } from "./page-news.ts";

interface PageFrameOptions<Action> {
  readonly action?: Action | undefined;
  readonly wide?: boolean | undefined;
}

interface PlainHeader {
  readonly eyebrow?: string | undefined;
  readonly news?: undefined;
  readonly subtitle?: string | undefined;
  readonly title?: string | undefined;
}

interface NewsHeader {
  readonly eyebrow?: undefined;
  /** `null` while the fact is loading or failed. The title shows instead. */
  readonly news: PageNews | null;
  readonly subtitle?: undefined;
  readonly title: string;
}

export type PageOptions<Action = never> = PageFrameOptions<Action> &
  (NewsHeader | PlainHeader);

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
            options.news === undefined || options.news === null
              ? h.div
                  .class("min-w-0 flex-1")
                  .children(
                    options.eyebrow === undefined
                      ? null
                      : h.p
                          .class(
                            "m-0 mb-0.5 hidden text-eyebrow text-muted-foreground sm:block"
                          )
                          .children(options.eyebrow),
                    h.h1
                      .class("m-0 text-title text-foreground")
                      .children(options.title),
                    options.subtitle === undefined
                      ? null
                      : h.p
                          .class("m-0 text-sm text-muted-foreground")
                          .children(options.subtitle)
                  )
              : h.div
                  .class("min-w-0 flex-1 basis-52")
                  .children(
                    PageHeadline(h, {
                      news: options.news,
                      title: options.title,
                    })
                  ),
            action ?? null
          );

  const narrow = options?.wide !== true && options?.title !== undefined;

  return h.main
    .id("main-content")
    .class(
      cn(
        "bg-background text-foreground mx-auto flex w-full min-w-0 flex-col gap-5.5 px-4 pt-3.5 pb-0 min-[600px]:pb-16 sm:px-6 sm:pt-6.5 lg:gap-6 lg:px-9 lg:pt-7.5",
        narrow || options?.wide === true ? "max-w-265" : "max-w-180",
        narrow && "[&>*]:max-w-180"
      )
    )
    .children(header === null ? [] : [header]);
};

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

const rowTitleLooks = {
  done: "m-0 min-h-0 line-clamp-2 break-words text-list-title text-muted-foreground line-through",
  open: "m-0 min-h-0 line-clamp-2 break-words text-list-title text-foreground",
} as const;

const rowDetailLooks = {
  destructive: "m-0 min-h-0 break-words text-detail text-destructive",
  muted: "m-0 min-h-0 break-words text-detail text-muted-foreground",
} as const;

export interface RowTextOptions {
  readonly detail: string | null;
  readonly detailTone?: keyof typeof rowDetailLooks | undefined;
  readonly done?: boolean | undefined;
  readonly eyebrow?: string | undefined;
  readonly title: string;
}

export const RowText = <Msg>(h: Html.H<Msg>, options: RowTextOptions) =>
  h.div
    .class("flex min-w-0 grow basis-32 flex-col text-start")
    .children(
      options.eyebrow === undefined
        ? null
        : h.p
            .class("m-0 text-list-eyebrow text-brand-soft-foreground")
            .children(options.eyebrow),
      h.p
        .class(rowTitleLooks[options.done === true ? "done" : "open"])
        .children(options.title),
      options.detail === null
        ? null
        : h.p
            .class(rowDetailLooks[options.detailTone ?? "muted"])
            .children(options.detail)
    );
