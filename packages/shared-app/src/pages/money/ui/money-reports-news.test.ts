import { assert, it } from "@effect/vitest";
import type { MoneySummary } from "@ns-effect-ui/domain";
import { DateTime } from "effect";

import { monthlyNews, suppliersNews } from "./money-reports-news.ts";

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

const now = DateTime.makeUnsafe("2027-01-01T00:00:00Z");

it("monthly says nothing before the summary loads or without spending", () => {
  assert.isNull(monthlyNews(null, now));
  assert.isNull(monthlyNews(summary({}), now));
  assert.isNull(
    monthlyNews(
      summary({ byMonth: [{ labour: 0, materials: 0, month: "2026-12" }] }),
      now
    )
  );
});

it("monthly names the latest month with spending", () => {
  assert.deepStrictEqual(
    monthlyNews(
      summary({
        byMonth: [
          { labour: 0, materials: 1_000_000, month: "2026-11" },
          { labour: 2_500_000, materials: 1_000_000, month: "2026-12" },
        ],
      }),
      now
    ),
    { strong: "IDR 3.500.000", text: "spent in December 2026" }
  );
});

it("monthly drops the year for a month in the current year", () => {
  assert.deepStrictEqual(
    monthlyNews(
      summary({
        byMonth: [
          { labour: 0, materials: 6_200_000, month: "2026-12" },
          { labour: 0, materials: 1_000_000, month: "2027-01" },
        ],
      }),
      now
    ),
    { strong: "IDR 1.000.000", text: "spent in January" }
  );
});

it("monthly skips a later month with no spending", () => {
  assert.deepStrictEqual(
    monthlyNews(
      summary({
        byMonth: [
          { labour: 0, materials: 0, month: "2027-01" },
          { labour: 0, materials: 6_200_000, month: "2026-12" },
        ],
      }),
      now
    ),
    { strong: "IDR 6.200.000", text: "spent in December 2026" }
  );
});

it("suppliers says nothing before the summary loads or without payments", () => {
  assert.isNull(suppliersNews(null));
  assert.isNull(suppliersNews(summary({})));
});

it("suppliers names the one paid the most", () => {
  assert.deepStrictEqual(
    suppliersNews(
      summary({
        bySupplier: [
          { amount: 48_100_000, supplier: "Toko Bangunan Jaya" },
          { amount: 62_300_000, supplier: "Granito Jaya" },
        ],
      })
    ),
    {
      detail: "IDR 62.300.000 so far",
      strong: "Granito Jaya",
      text: "was paid the most",
    }
  );
});

it("suppliers keeps the first on a tie", () => {
  assert.deepStrictEqual(
    suppliersNews(
      summary({
        bySupplier: [
          { amount: 5_000_000, supplier: "Alpha Build" },
          { amount: 5_000_000, supplier: "Beta Build" },
        ],
      })
    ),
    {
      detail: "IDR 5.000.000 so far",
      strong: "Alpha Build",
      text: "was paid the most",
    }
  );
});
