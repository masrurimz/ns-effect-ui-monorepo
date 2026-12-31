import { describe, expect, it } from "@effect/vitest";
import { DateTime } from "effect";
import { TimeOfDay } from "effect/ui/kit";

import {
  commitDueDraft,
  defaultDue,
  draftDateFromText,
  draftTimeFromText,
  dueDraftForOpen,
  dueDraftForValue,
  formatDueAt,
} from "./picker-due.ts";

const utc = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso);

const epochOf = (value: DateTime.Utc | null): number | null =>
  value === null ? null : value.epochMilliseconds;

describe("commitDueDraft", () => {
  it("converts a Jakarta wall time to UTC with no DST shift", () => {
    expect(
      epochOf(
        commitDueDraft(
          utc("2026-12-25T00:00:00Z"),
          TimeOfDay.make("09:05"),
          "Asia/Jakarta"
        )
      )
    ).toBe(epochOf(utc("2026-12-25T02:05:00Z")));
  });

  it("moves a nonexistent spring-forward wall time forward past the gap", () => {
    expect(
      epochOf(
        commitDueDraft(
          utc("2026-03-29T00:00:00Z"),
          TimeOfDay.make("02:30"),
          "Europe/Berlin"
        )
      )
    ).toBe(epochOf(utc("2026-03-29T01:30:00Z")));
  });

  it("uses the winter offset in Berlin", () => {
    expect(
      epochOf(
        commitDueDraft(
          utc("2026-12-25T00:00:00Z"),
          TimeOfDay.make("09:05"),
          "Europe/Berlin"
        )
      )
    ).toBe(epochOf(utc("2026-12-25T08:05:00Z")));
  });

  it("defaults a missing time to 09:00 and a missing date to no due date", () => {
    expect(
      epochOf(commitDueDraft(utc("2026-12-25T00:00:00Z"), null, "Asia/Jakarta"))
    ).toBe(epochOf(utc("2026-12-25T02:00:00Z")));
    expect(commitDueDraft(null, TimeOfDay.make("09:05"), "Asia/Jakarta")).toBe(
      null
    );
  });
});

describe("dueDraftForValue", () => {
  it("shows the Jakarta wall date and time", () => {
    const draft = dueDraftForValue(
      utc("2026-12-25T02:05:00Z"),
      "Asia/Jakarta",
      utc("2026-06-15T16:30:00Z")
    );

    expect(epochOf(draft.date)).toBe(epochOf(utc("2026-12-25T00:00:00Z")));
    expect(draft.time).toBe("09:05");
  });

  it("drafts no date and no time, anchored to the current month, when there is no value", () => {
    const draft = dueDraftForValue(
      null,
      "Asia/Jakarta",
      utc("2026-06-15T16:30:00Z")
    );

    expect(draft.date).toBeNull();
    expect(draft.time).toBeNull();
    expect(epochOf(draft.month)).toBe(epochOf(utc("2026-06-15T00:00:00Z")));
  });

  it("round-trips instants across a DST edge", () => {
    for (const [value, zone] of [
      ["2026-10-25T00:30:00Z", "Europe/Berlin"],
      ["2026-03-29T01:30:00Z", "Europe/Berlin"],
      ["2026-12-25T02:05:00Z", "Asia/Jakarta"],
    ] as const) {
      const instant = utc(value);

      const draft = dueDraftForValue(
        instant,
        zone,
        utc("2026-06-15T16:30:00Z")
      );

      expect(epochOf(commitDueDraft(draft.date, draft.time, zone))).toBe(
        epochOf(instant)
      );
    }
  });
});

describe("dueDraftForOpen", () => {
  it("seeds today 09:00 in Jakarta before nine", () => {
    const draft = dueDraftForOpen(
      null,
      "Asia/Jakarta",
      utc("2026-12-25T01:30:00Z")
    );

    expect(epochOf(draft.date)).toBe(epochOf(utc("2026-12-25T00:00:00Z")));
    expect(epochOf(draft.month)).toBe(epochOf(utc("2026-12-25T00:00:00Z")));
    expect(draft.time).toBe("09:00");
  });

  it("seeds tomorrow 09:00 in Jakarta once nine has passed", () => {
    const draft = dueDraftForOpen(
      null,
      "Asia/Jakarta",
      utc("2026-12-25T03:00:00Z")
    );

    expect(epochOf(draft.date)).toBe(epochOf(utc("2026-12-26T00:00:00Z")));
    expect(draft.time).toBe("09:00");
    expect(
      epochOf(commitDueDraft(draft.date, draft.time, "Asia/Jakarta"))
    ).toBe(epochOf(utc("2026-12-26T02:00:00Z")));
  });

  it("seeds tomorrow 09:00 across the Berlin spring-forward", () => {
    const draft = dueDraftForOpen(
      null,
      "Europe/Berlin",
      utc("2026-03-28T10:00:00Z")
    );

    expect(epochOf(draft.date)).toBe(epochOf(utc("2026-03-29T00:00:00Z")));
    expect(
      epochOf(commitDueDraft(draft.date, draft.time, "Europe/Berlin"))
    ).toBe(epochOf(utc("2026-03-29T07:00:00Z")));
  });

  it("keeps the wall date and time of an existing value", () => {
    const draft = dueDraftForOpen(
      utc("2026-12-25T07:00:00Z"),
      "Asia/Jakarta",
      utc("2026-12-25T03:00:00Z")
    );

    expect(epochOf(draft.date)).toBe(epochOf(utc("2026-12-25T00:00:00Z")));
    expect(draft.time).toBe("14:00");
  });

  it("defaults to today 09:00 before nine in the zone", () => {
    const seeded = defaultDue("Europe/Berlin", utc("2026-03-29T06:30:00Z"));

    expect(epochOf(seeded.date)).toBe(epochOf(utc("2026-03-29T00:00:00Z")));
    expect(seeded.time).toBe("09:00");
  });
});

describe("formatDueAt", () => {
  it("omits the year only when it is current in the user's zone", () => {
    const now = utc("2026-12-31T18:00:00Z");

    expect(
      formatDueAt(utc("2027-01-01T02:05:00Z"), "Asia/Jakarta", "en-US", now)
    ).toBe("Jan 1, 9:05 AM");
    expect(
      formatDueAt(utc("2026-12-25T02:05:00Z"), "Asia/Jakarta", "en-US", now)
    ).toBe("Dec 25, 2026, 9:05 AM");
  });
});

describe("typed draft text without a blur commit", () => {
  it("commits the typed 09:05 when Done is tapped before blur", () => {
    expect(
      epochOf(
        commitDueDraft(
          draftDateFromText("2026-12-25"),
          draftTimeFromText("09:05"),
          "Asia/Jakarta"
        )
      )
    ).toBe(epochOf(utc("2026-12-25T02:05:00Z")));
  });

  it("rejects incomplete or impossible typed text", () => {
    expect(draftTimeFromText("09:0")).toBeNull();
    expect(draftTimeFromText("24:00")).toBeNull();
    expect(draftDateFromText("2026-02-30")).toBeNull();
    expect(draftDateFromText("25/12/2026")).toBeNull();
  });
});
