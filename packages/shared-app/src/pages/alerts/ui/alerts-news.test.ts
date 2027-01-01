import { expect, it } from "@effect/vitest";
import type { AlertItem } from "@ns-effect-ui/domain";

import { alertsNews } from "./alerts-news.ts";

const item = (id: string): AlertItem => ({
  dueAt: null,
  id,
  kind: "task",
  label: id,
  orgId: "root",
});

it("is null while loading", () => {
  expect(alertsNews(null)).toBeNull();
});

it("is null when the page shows its own empty state", () => {
  expect(alertsNews({ items: [], showsEmptyState: true })).toBeNull();
});

it("says all caught up when there is nothing and no empty state", () => {
  expect(alertsNews({ items: [], showsEmptyState: false })).toEqual({
    text: "You're all caught up",
  });
});

it("says one and many things need you", () => {
  expect(alertsNews({ items: [item("one")], showsEmptyState: false })).toEqual({
    strong: "1 thing",
    text: "needs you",
  });
  expect(
    alertsNews({ items: [item("a"), item("b")], showsEmptyState: false })
  ).toEqual({ strong: "2 things", text: "need you" });
});
