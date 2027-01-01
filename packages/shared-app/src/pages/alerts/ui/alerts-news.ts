import type { AlertItem } from "@ns-effect-ui/domain";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { CountWords, PageNews } from "../../../shared/ui/blocks/index.ts";

const words: CountWords = {
  many: ["things", "need you"],
  none: "You're all caught up",
  one: ["thing", "needs you"],
};

export interface AlertsNewsInput {
  readonly items: readonly AlertItem[];
  /** The page already shows its own empty state, which says it instead. */
  readonly showsEmptyState: boolean;
}

/** `null` while loading or failed, and when the empty state already says it. */
export const alertsNews = (input: AlertsNewsInput | null): PageNews | null =>
  input === null || (input.items.length === 0 && input.showsEmptyState)
    ? null
    : countNews(input.items.length, words);
