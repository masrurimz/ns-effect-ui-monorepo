import type { InvoiceSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";

import { formatIdr } from "../../../shared/lib/idr.ts";
import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { CountWords, PageNews } from "../../../shared/ui/blocks/index.ts";

const invoiceWords: CountWords = {
  many: ["invoices", "wait for you"],
  none: "You're all caught up",
  one: ["invoice", "waits for you"],
};

/**
 * The headline for every invoice, filtered or not: how many of them the
 * signed-in person can decide, and what those add up to. Nothing to say
 * before the first invoice exists, when the empty state says it instead.
 */
export const invoicesNews = (
  invoices: readonly InvoiceSummary[]
): PageNews | null => {
  if (invoices.length === 0) {
    return null;
  }

  const decidable = Arr.filter(invoices, (invoice) => invoice.canDecide);

  return countNews(
    decidable.length,
    invoiceWords,
    `${formatIdr(
      Arr.reduce(decidable, 0, (sum, invoice) => sum + invoice.amount)
    )} in total`
  );
};
