import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { CountWords, PageNews } from "../../../shared/ui/blocks/index.ts";
import type { MemberRow } from "./members-schema.ts";

const words: CountWords = {
  many: ["people", "work here"],
  none: "",
  one: ["person", "works here"],
};

/** `null` while loading or failed, and when the empty state already says it. */
export const peopleNews = (
  members: readonly MemberRow[] | null
): PageNews | null =>
  members === null || members.length === 0
    ? null
    : countNews(members.length, words);
