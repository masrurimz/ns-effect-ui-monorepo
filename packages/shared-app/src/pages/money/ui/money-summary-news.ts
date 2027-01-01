import type { MoneySummary } from "@ns-effect-ui/domain";

import { formatIdr } from "../../../shared/lib/idr.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

/**
 * The headline figure against the budget: what is left to spend, how far
 * over it spending has gone, or simply everything spent so far when the
 * project has no budget. Null until the summary has loaded.
 */
export const summaryNews = (summary: MoneySummary | null): PageNews | null => {
  if (summary === null) {
    return null;
  }

  if (summary.budget === null) {
    return { strong: formatIdr(summary.spent), text: "spent so far" };
  }

  const left = summary.budget - summary.spent;

  return left >= 0
    ? {
        detail: `Of ${formatIdr(summary.budget)}`,
        strong: formatIdr(left),
        text: "left to spend",
      }
    : {
        detail: `Of ${formatIdr(summary.budget)}`,
        strong: formatIdr(-left),
        text: "over budget",
      };
};
