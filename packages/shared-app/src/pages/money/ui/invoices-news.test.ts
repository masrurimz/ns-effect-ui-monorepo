import { assert, it } from "@effect/vitest";
import type { InvoiceSummary } from "@ns-effect-ui/domain";

import { invoicesNews } from "./invoices-news.ts";

const invoice = (
  overrides: Partial<InvoiceSummary> & { readonly id: string }
): InvoiceSummary => ({
  amount: 1_000_000,
  canDecide: true,
  category: "materials",
  decidedAt: null,
  decidedBy: null,
  issuedOn: "2026-12-01",
  status: "waiting",
  supplier: "Alpha Build",
  ...overrides,
});

it("says nothing before the first invoice exists", () => {
  assert.isNull(invoicesNews([]));
});

it("says you are all caught up when nothing waits for you", () => {
  assert.deepStrictEqual(
    invoicesNews([
      invoice({ canDecide: false, id: "inv-1", status: "approved" }),
      invoice({ canDecide: false, id: "inv-2" }),
    ]),
    { text: "You're all caught up" }
  );
});

it("counts one waiting invoice and its amount", () => {
  assert.deepStrictEqual(
    invoicesNews([
      invoice({ amount: 12_400_000, id: "inv-1" }),
      invoice({ canDecide: false, id: "inv-2", status: "approved" }),
    ]),
    {
      detail: "IDR 12.400.000 in total",
      strong: "1 invoice",
      text: "waits for you",
    }
  );
});

it("counts many waiting invoices and sums only the decidable ones", () => {
  assert.deepStrictEqual(
    invoicesNews([
      invoice({ amount: 1_000_000, id: "inv-1" }),
      invoice({ amount: 2_500_000, id: "inv-2" }),
      invoice({ amount: 9_000_000, canDecide: false, id: "inv-3" }),
    ]),
    {
      detail: "IDR 3.500.000 in total",
      strong: "2 invoices",
      text: "wait for you",
    }
  );
});
