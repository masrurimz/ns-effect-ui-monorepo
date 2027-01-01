import { expect, it } from "@effect/vitest";

import { countNews } from "./page-news.ts";

const words = {
  many: ["invoices", "wait for you"],
  none: "You're all caught up",
  one: ["invoice", "waits for you"],
} as const;

it("says none, one and many in their own words", () => {
  expect(countNews(0, words, "IDR 0 in total")).toEqual({
    text: "You're all caught up",
  });

  expect(countNews(1, words)).toMatchObject({
    strong: "1 invoice",
    text: "waits for you",
  });

  expect(countNews(3, words, "IDR 25.900.000 in total")).toEqual({
    detail: "IDR 25.900.000 in total",
    strong: "3 invoices",
    text: "wait for you",
  });
});
