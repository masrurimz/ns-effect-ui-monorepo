import type { Html } from "effect/ui/html";

import { ProgressRing } from "./progress-ring.ts";
import type { ProgressRingOptions } from "./progress-ring.ts";

/** One fact about the page, said as a sentence in place of its name. */
export interface PageNews {
  /** A quieter second line, such as the total or what comes next. */
  readonly detail?: string | undefined;
  readonly ring?: ProgressRingOptions | undefined;
  /** The part that carries the news. It takes the page's colour. */
  readonly strong?: string | undefined;
  readonly text?: string | undefined;
}

export interface CountWords {
  readonly many: readonly [noun: string, rest: string];
  readonly none: string;
  readonly one: readonly [noun: string, rest: string];
}

/** The sentence for a count, with its own words for none, one and many. */
export const countNews = (
  count: number,
  words: CountWords,
  detail?: string
): PageNews => {
  if (count === 0) {
    return { text: words.none };
  }

  const [noun, rest] = count === 1 ? words.one : words.many;

  return { detail, strong: `${count} ${noun}`, text: rest };
};

export interface PageHeadlineOptions {
  readonly news: PageNews;
  /** The page's name. Screen readers hear it before the sentence. */
  readonly title: string;
}

export const PageHeadline = <Msg>(
  h: Html.H<Msg>,
  { news, title }: PageHeadlineOptions
) =>
  h.div.class("flex min-w-0 items-center gap-4").children(
    h.div
      .class("min-w-0 flex-1")
      .children(
        h.h1
          .class("m-0 text-title text-balance text-foreground")
          .children(
            h.span.class("sr-only").children(`${title}: `),
            news.strong === undefined
              ? null
              : h.span
                  .class("text-brand-soft-foreground")
                  .children(news.strong),
            news.strong !== undefined && news.text !== undefined ? " " : null,
            news.text ?? null
          ),
        news.detail === undefined
          ? null
          : h.p
              .class("m-0 mt-1 text-sm text-muted-foreground tabular-nums")
              .children(news.detail)
      ),
    news.ring === undefined
      ? null
      : ProgressRing(h, {
          done: news.ring.done,
          label: news.ring.label,
          total: news.ring.total,
        })
  );
