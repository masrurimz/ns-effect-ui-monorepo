import { DateTime } from "effect";

import { countNews, formatDay } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

const daysBetween = (fromDay: string, toDay: string): number =>
  Math.round(
    (DateTime.makeUnsafe(`${toDay}T00:00:00Z`).epochMilliseconds -
      DateTime.makeUnsafe(`${fromDay}T00:00:00Z`).epochMilliseconds) /
      86_400_000
  );

export const projectTimelineNews = (
  endsOn: string | null,
  now: DateTime.Utc,
  timeZone: string
): PageNews | null => {
  if (endsOn === null) {
    return null;
  }

  const today = DateTime.formatIsoDate(
    DateTime.setZoneNamedUnsafe(now, timeZone)
  );

  const days = daysBetween(today, endsOn);

  if (days < 0) {
    return countNews(
      -days,
      {
        many: ["days", "over"],
        none: "Ends today",
        one: ["day", "over"],
      },
      `Ended ${formatDay(endsOn)}`
    );
  }

  if (days === 0) {
    return { text: "Ends today" };
  }

  return countNews(
    days,
    {
      many: ["days", "to go"],
      none: "Ends today",
      one: ["day", "to go"],
    },
    `Ends ${formatDay(endsOn)}`
  );
};
