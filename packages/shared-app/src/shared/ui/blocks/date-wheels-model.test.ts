import { describe, expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import type { WheelItem } from "#ui/wheel";

import {
  addDays,
  addMonths,
  clampDate,
  dayItems,
  dueQuickPicks,
  endQuickPicks,
  formatSheetTitle,
  hourItems,
  minuteItems,
  monthItems,
  nearDayItems,
  pastQuickPicks,
  startQuickPicks,
  withDatePart,
  parseTypedDateTime,
  parseTypedMonth,
  yearItems,
} from "./date-wheels-model.ts";

describe("parseTypedDateTime", () => {
  const today = "2027-01-01";

  const due = (text: string, baseDay = "2027-01-01") =>
    parseTypedDateTime(text, {
      baseDay,
      missingYear: "next",
      today,
      withTime: true,
    });

  const dateOnly = (text: string, baseDay = "2027-01-01") =>
    parseTypedDateTime(text, {
      baseDay,
      missingYear: "current",
      today,
      withTime: false,
    });

  it("parses a named date with weekday and time", () => {
    expect(due("Fri 1 Jan 2027, 14:35")).toEqual({
      day: "2027-01-01",
      hour: 14,
      minute: 35,
    });
  });

  it("parses ISO and slash dates, slash read as day/month/year", () => {
    expect(due("2027-01-01 14:35")).toEqual({
      day: "2027-01-01",
      hour: 14,
      minute: 35,
    });
    expect(due("1/1/2027")).toEqual({
      day: "2027-01-01",
      hour: null,
      minute: null,
    });
    expect(due("31/12/2027")).toEqual({
      day: "2027-12-31",
      hour: null,
      minute: null,
    });
  });

  it("keeps the base date for a bare time", () => {
    expect(due("14:37", "2027-01-02")).toEqual({
      day: "2027-01-02",
      hour: 14,
      minute: 37,
    });
  });

  it("rejects a bare time in date-only mode", () => {
    expect(dateOnly("14:37")).toBeNull();
  });

  it("resolves a missing year to the next such date for due dates", () => {
    expect(due("1 Jan, 14:35")).toEqual({
      day: "2027-01-01",
      hour: 14,
      minute: 35,
    });
    expect(due("31 Dec, 14:35")).toEqual({
      day: "2027-12-31",
      hour: 14,
      minute: 35,
    });
  });

  it("resolves a missing year to the current year for date only", () => {
    expect(dateOnly("31 Dec")).toEqual({
      day: "2027-12-31",
      hour: null,
      minute: null,
    });
  });

  it("rejects impossible dates, bad times and weekday mismatches", () => {
    expect(due("31 Feb 2027, 14:35")).toBeNull();
    expect(due("1 Jan 2027, 25:00")).toBeNull();
    expect(due("Mon 1 Jan 2027, 14:35")).toBeNull();
    expect(due("tomorrow 14:35")).toBeNull();
  });

  it("parses without a time, keeping null hour and minute", () => {
    expect(due("1 Jan 2027")).toEqual({
      day: "2027-01-01",
      hour: null,
      minute: null,
    });
  });
});

describe("minuteItems steps", () => {
  it("steps minutes by fifteen when asked", () => {
    expect(Arr.map(minuteItems("09:00", 15), (item) => item.value)).toEqual([
      "00",
      "15",
      "30",
      "45",
    ]);
  });

  it("inserts an off-step minute in order", () => {
    expect(Arr.map(minuteItems("14:37", 15), (item) => item.value)).toEqual([
      "00",
      "15",
      "30",
      "37",
      "45",
    ]);
  });
});

const labelOf = (
  items: readonly WheelItem[],
  value: string
): string | undefined =>
  Option.getOrUndefined(Arr.findFirst(items, (item) => item.value === value))
    ?.label;

describe("addMonths and withDatePart clamping", () => {
  it("clamps 31 March to 30 April when the month changes", () => {
    expect(withDatePart("2027-03-31", "month", 4)).toBe("2027-04-30");
    expect(addMonths("2027-03-31", 1)).toBe("2027-04-30");
  });

  it("clamps 29 February 2028 to 28 February 2027 when the year changes", () => {
    expect(withDatePart("2028-02-29", "year", 2027)).toBe("2027-02-28");
  });

  it("clamps the day when it is set past the end of the month", () => {
    expect(withDatePart("2027-02-10", "day", 31)).toBe("2027-02-28");
    expect(withDatePart("2028-02-10", "day", 31)).toBe("2028-02-29");
  });

  it("adds months across a year boundary", () => {
    expect(addMonths("2026-12-15", 2)).toBe("2027-02-15");
    expect(addMonths("2027-11-30", 3)).toBe("2028-02-29");
    expect(addMonths("2026-01-31", 13)).toBe("2027-02-28");
  });
});

describe("addDays and clampDate", () => {
  it("adds and subtracts days across the year", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2027-01-01", 7)).toBe("2027-01-08");
  });

  it("clamps a date into the inclusive range", () => {
    const range = { max: "2027-06-30", min: "2027-01-01" };

    expect(clampDate("2026-12-25", range)).toBe("2027-01-01");
    expect(clampDate("2027-07-04", range)).toBe("2027-06-30");
    expect(clampDate("2027-03-15", range)).toBe("2027-03-15");
    expect(clampDate("2027-03-15", {})).toBe("2027-03-15");
  });
});

describe("nearDayItems", () => {
  it("labels 1 January 2027 with the Friday weekday across the year", () => {
    const items = nearDayItems("2026-12-31", "2027-01-01", "en-GB");

    expect(labelOf(items, "2026-12-31")).toBe("Today");
    expect(labelOf(items, "2027-01-01")).toBe("Fri 1 Jan");
    expect(labelOf(items, "2026-12-30")).toBe("Wed 30 Dec");
  });

  it("runs from 30 days before today to 366 days after", () => {
    const items = nearDayItems("2027-01-01", "2027-01-01", "en-GB");

    expect(items.at(0)).toEqual({ label: "Wed 2 Dec", value: "2026-12-02" });
    expect(items.at(-1)?.value).toBe("2028-01-02");
    expect(items.length).toBe(397);
  });

  it("still lists an old value outside the window", () => {
    const items = nearDayItems("2027-01-01", "2026-01-01", "en-GB");

    expect(items.at(0)?.value).toBe("2026-01-01");
    expect(labelOf(items, "2026-01-01")).toBe("Thu 1 Jan 2026");
  });

  it("still lists a far future value outside the window", () => {
    const items = nearDayItems("2027-01-01", "2028-06-01", "en-GB");

    expect(items.at(-1)?.value).toBe("2028-06-01");
  });

  it("adds the year only when it differs and the day is over 60 days away", () => {
    const items = nearDayItems("2026-12-31", "2026-12-31", "en-GB");

    expect(labelOf(items, "2027-01-15")).toBe("Fri 15 Jan");
    expect(labelOf(items, "2027-06-01")).toBe("Tue 1 Jun 2027");
  });
});

describe("date wheel items", () => {
  it("lists the days of the month including leap day", () => {
    expect(dayItems("2028-02-01").length).toBe(29);
    expect(dayItems("2027-02-01").length).toBe(28);
    expect(dayItems("2027-04-01").length).toBe(30);
    expect(labelOf(dayItems("2027-04-01"), "30")).toBe("30");
  });

  it("lists the twelve months by name", () => {
    const items = monthItems("en-GB");

    expect(items.length).toBe(12);
    expect(labelOf(items, "1")).toBe("January");
    expect(labelOf(items, "4")).toBe("April");
    expect(labelOf(items, "12")).toBe("December");
  });

  it("lists ten years either side of today", () => {
    const items = yearItems("2027-01-01", "2027-06-15");

    expect(items.at(0)?.value).toBe("2017");
    expect(items.at(-1)?.value).toBe("2037");
  });

  it("extends the year wheel to include an older value", () => {
    const items = yearItems("2027-01-01", "2010-05-01");

    expect(items.at(0)?.value).toBe("2010");
    expect(items.at(-1)?.value).toBe("2037");
  });
});

describe("hourItems and minuteItems", () => {
  it("lists every hour of the day padded", () => {
    const items = hourItems();

    expect(items.length).toBe(24);
    expect(items.at(0)).toEqual({ label: "00", value: "00" });
    expect(items.at(9)).toEqual({ label: "09", value: "09" });
    expect(items.at(23)).toEqual({ label: "23", value: "23" });
  });

  it("steps minutes by five and keeps a value such as 07 in order", () => {
    expect(Arr.map(minuteItems("09:07"), (item) => item.value)).toEqual([
      "00",
      "05",
      "07",
      "10",
      "15",
      "20",
      "25",
      "30",
      "35",
      "40",
      "45",
      "50",
      "55",
    ]);
  });

  it("does not duplicate a minute that is already a step", () => {
    const items = minuteItems("09:30");

    expect(items.length).toBe(12);
    expect(labelOf(items, "07")).toBeUndefined();
  });
});

describe("quick picks", () => {
  it("gives the due dates from today", () => {
    expect(dueQuickPicks("2026-12-31")).toEqual([
      { date: "2026-12-31", label: "Today" },
      { date: "2027-01-01", label: "Tomorrow" },
      { date: "2027-01-07", label: "Next week" },
    ]);
  });

  it("gives the past picks from today", () => {
    expect(pastQuickPicks("2027-01-01")).toEqual([
      { date: "2027-01-01", label: "Today" },
      { date: "2026-12-31", label: "Yesterday" },
      { date: "2026-12-25", label: "Last week" },
    ]);
  });

  it("clamps next month at a month end", () => {
    expect(startQuickPicks("2027-01-31")).toEqual([
      { date: "2027-01-31", label: "Today" },
      { date: "2027-02-07", label: "Next week" },
      { date: "2027-02-28", label: "Next month" },
    ]);
  });

  it("gives one, three and six months after the start, clamped at a month end", () => {
    expect(endQuickPicks("2027-01-31")).toEqual([
      { date: "2027-02-28", label: "1 month" },
      { date: "2027-04-30", label: "3 months" },
      { date: "2027-07-31", label: "6 months" },
    ]);
  });
});

describe("parseTypedMonth", () => {
  it("parses a named month and year", () => {
    expect(parseTypedMonth("Feb 2028")).toBe("2028-02");
    expect(parseTypedMonth("february 2028")).toBe("2028-02");
  });

  it("parses ISO and slash months", () => {
    expect(parseTypedMonth("2028-02")).toBe("2028-02");
    expect(parseTypedMonth("02/2028")).toBe("2028-02");
  });

  it("rejects bad months and day forms", () => {
    expect(parseTypedMonth("13/2028")).toBeNull();
    expect(parseTypedMonth("2028-13")).toBeNull();
    expect(parseTypedMonth("Feb 2028 1")).toBeNull();
    expect(parseTypedMonth("1 Feb 2028")).toBeNull();
  });
});

describe("formatSheetTitle", () => {
  it("shows the near value with its time and no year", () => {
    expect(formatSheetTitle("2027-01-01", "09:00", "2026-12-31", "en-GB")).toBe(
      "Fri, 1 Jan at 09:00"
    );
  });

  it("shows the year on a far near value", () => {
    expect(formatSheetTitle("2028-03-14", "14:30", "2026-12-31", "en-GB")).toBe(
      "Tue, 14 Mar 2028 at 14:30"
    );
  });

  it("shows the year for a date-only value", () => {
    expect(formatSheetTitle("2026-12-31", null, "2026-12-31", "en-GB")).toBe(
      "Thu, 31 Dec 2026"
    );
  });
});
