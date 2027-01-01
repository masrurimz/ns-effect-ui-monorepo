import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { CountWords, PageNews } from "../../../shared/ui/blocks/index.ts";
import type { PendingRow } from "./members-schema.ts";

const words: CountWords = {
  many: ["invites", "not accepted yet"],
  none: "",
  one: ["invite", "not accepted yet"],
};

/**
 * Counts only pending invites: the query behind the page lists nothing else.
 * `null` while loading or failed, and when there is nothing to count.
 */
export const invitesNews = (
  pending: readonly PendingRow[] | null
): PageNews | null =>
  pending === null || pending.length === 0
    ? null
    : countNews(pending.length, words);
