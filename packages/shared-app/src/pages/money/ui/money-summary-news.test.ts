import { assert, it } from "@effect/vitest";
import type { MoneySummary } from "@ns-effect-ui/domain";

import { summaryNews } from "./money-summary-news.ts";

const summary = (overrides: Partial<MoneySummary>): MoneySummary => ({
  budget: null,
  byMonth: [],
  bySupplier: [],
  canCreateInvoice: false,
  left: null,
  spent: 0,
  waiting: 0,
  ...overrides,
});

it("says nothing before the summary loads", () => {
  assert.isNull(summaryNews(null));
});

it("says what is left when the budget covers spending", () => {
  assert.deepStrictEqual(
    summaryNews(summary({ budget: 240_000_000, spent: 148_800_000 })),
    {
      detail: "Of IDR 240.000.000",
      strong: "IDR 91.200.000",
      text: "left to spend",
    }
  );
});

it("says how far over budget when spending passes it", () => {
  assert.deepStrictEqual(
    summaryNews(summary({ budget: 10_000_000, spent: 12_500_000 })),
    {
      detail: "Of IDR 10.000.000",
      strong: "IDR 2.500.000",
      text: "over budget",
    }
  );
});

it("says nothing left at exactly the budget", () => {
  assert.deepStrictEqual(
    summaryNews(summary({ budget: 10_000_000, spent: 10_000_000 })),
    {
      detail: "Of IDR 10.000.000",
      strong: "IDR 0",
      text: "left to spend",
    }
  );
});

it("says what was spent when there is no budget", () => {
  assert.deepStrictEqual(summaryNews(summary({ spent: 12_400_000 })), {
    strong: "IDR 12.400.000",
    text: "spent so far",
  });
});
