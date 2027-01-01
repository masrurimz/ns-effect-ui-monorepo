import type { MoneySummary } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import { formatIdr } from "../../../shared/lib/idr.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

/**
 * The headline for the monthly report: the total spent in the most recent
 * month with spending. The year rides along only when that month is not in
 * `now`'s year. Null until the summary has loaded or nothing was spent.
 */
export const monthlyNews = (
  summary: MoneySummary | null,
  now: DateTime.Utc
): PageNews | null => {
  if (summary === null) {
    return null;
  }

  const latest = Option.getOrUndefined(
    Arr.reduce<
      MoneySummary["byMonth"][number],
      Option.Option<MoneySummary["byMonth"][number]>
    >(
      Arr.filter(summary.byMonth, (row) => row.materials + row.labour > 0),
      Option.none(),
      (current, row) =>
        Option.match(current, {
          onNone: () => Option.some(row),
          onSome: (currentRow) =>
            row.month > currentRow.month ? Option.some(row) : current,
        })
    )
  );

  if (latest === undefined) {
    return null;
  }

  const year = Str.slice(0, 4)(latest.month);
  const nowYear = Str.slice(0, 4)(DateTime.toDateUtc(now).toISOString());

  const name = new Intl.DateTimeFormat("en-US", {
    month: "long",
    timeZone: "UTC",
  }).format(
    DateTime.makeUnsafe(`${latest.month}-01T00:00:00Z`).epochMilliseconds
  );

  return {
    strong: formatIdr(latest.materials + latest.labour),
    text: `spent in ${name}${year === nowYear ? "" : ` ${year}`}`,
  };
};

/**
 * The headline for the suppliers report: who was paid the most overall.
 * A tie goes to the first supplier in the summary's order. Null until the
 * summary has loaded or nobody was paid yet.
 */
export const suppliersNews = (
  summary: MoneySummary | null
): PageNews | null => {
  if (summary === null) {
    return null;
  }

  const top = Option.getOrUndefined(
    Arr.reduce<
      MoneySummary["bySupplier"][number],
      Option.Option<MoneySummary["bySupplier"][number]>
    >(summary.bySupplier, Option.none(), (current, row) =>
      Option.match(current, {
        onNone: () => Option.some(row),
        onSome: (leader) =>
          row.amount > leader.amount ? Option.some(row) : current,
      })
    )
  );

  return top === undefined
    ? null
    : {
        detail: `${formatIdr(top.amount)} so far`,
        strong: top.supplier,
        text: "was paid the most",
      };
};
