import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";

import { projectTimelineNews } from "./project-timeline-page-news.ts";

it("returns null with no end date", () => {
  assert.isNull(
    projectTimelineNews(
      null,
      DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      "UTC"
    )
  );
});

it("counts days to go", () => {
  assert.deepStrictEqual(
    projectTimelineNews(
      "2027-01-10",
      DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ends Jan 10, 2027", strong: "9 days", text: "to go" }
  );
  assert.deepStrictEqual(
    projectTimelineNews(
      "2027-01-02",
      DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ends Jan 2, 2027", strong: "1 day", text: "to go" }
  );
});

it("says ends today when the end date is today", () => {
  assert.deepStrictEqual(
    projectTimelineNews(
      "2027-01-01",
      DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      "UTC"
    ),
    { text: "Ends today" }
  );
});

it("counts days over", () => {
  assert.deepStrictEqual(
    projectTimelineNews(
      "2026-12-30",
      DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ended Dec 30, 2026", strong: "2 days", text: "over" }
  );
  assert.deepStrictEqual(
    projectTimelineNews(
      "2026-12-31",
      DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ended Dec 31, 2026", strong: "1 day", text: "over" }
  );
});

it("counts calendar days in the user's time zone across midnight", () => {
  const lateEvening = DateTime.makeUnsafe("2026-12-31T16:59:00Z");

  assert.deepStrictEqual(
    projectTimelineNews("2027-01-01", lateEvening, "Asia/Jakarta"),
    { detail: "Ends Jan 1, 2027", strong: "1 day", text: "to go" }
  );
  assert.deepStrictEqual(
    projectTimelineNews("2027-01-02", lateEvening, "Asia/Jakarta"),
    { detail: "Ends Jan 2, 2027", strong: "2 days", text: "to go" }
  );
  assert.deepStrictEqual(
    projectTimelineNews(
      "2027-01-01",
      DateTime.makeUnsafe("2026-12-31T17:01:00Z"),
      "Asia/Jakarta"
    ),
    { text: "Ends today" }
  );
});

it("counts across a leap day", () => {
  assert.deepStrictEqual(
    projectTimelineNews(
      "2024-02-29",
      DateTime.makeUnsafe("2024-02-28T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ends Feb 29, 2024", strong: "1 day", text: "to go" }
  );
  assert.deepStrictEqual(
    projectTimelineNews(
      "2024-03-01",
      DateTime.makeUnsafe("2024-02-28T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ends Mar 1, 2024", strong: "2 days", text: "to go" }
  );
  assert.deepStrictEqual(
    projectTimelineNews(
      "2023-03-01",
      DateTime.makeUnsafe("2023-02-28T00:00:00Z"),
      "UTC"
    ),
    { detail: "Ends Mar 1, 2023", strong: "1 day", text: "to go" }
  );
});
