import type { WorkspaceSummary } from "@ns-effect-ui/domain";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { CountWords, PageNews } from "../../../shared/ui/blocks/index.ts";

const words: CountWords = {
  many: ["workspaces", "to work in"],
  none: "",
  one: ["workspace", "to work in"],
};

/** `null` while loading or failed, and when the empty state already says it. */
export const spacesNews = (
  workspaces: readonly WorkspaceSummary[] | null
): PageNews | null =>
  workspaces === null || workspaces.length === 0
    ? null
    : countNews(workspaces.length, words);
