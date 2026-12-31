import { assert, it } from "@effect/vitest";

import { invoiceBudgetAfter } from "./invoices-schema.ts";

it("subtracts spent and this amount from the budget", () => {
  assert.deepStrictEqual(invoiceBudgetAfter(91_200_000, 0, 12_500_000), {
    amount: 12_500_000,
    left: 78_700_000,
    over: 0,
    percent: (12_500_000 / 91_200_000) * 100,
  });
});

it("counts what is already spent before this invoice", () => {
  const status = invoiceBudgetAfter(240_000_000, 150_000_000, 1_500_000);

  assert.strictEqual(status?.left, 88_500_000);
  assert.strictEqual(status?.over, 0);
});

it("reports the amount over budget and clamps the bar", () => {
  const status = invoiceBudgetAfter(10_000_000, 9_000_000, 2_500_000);

  assert.strictEqual(status?.left, 0);
  assert.strictEqual(status?.over, 1_500_000);
  assert.strictEqual(status?.percent, 100);
});

it("lands exactly on the budget with nothing left or over", () => {
  const status = invoiceBudgetAfter(10_000_000, 7_500_000, 2_500_000);

  assert.strictEqual(status?.left, 0);
  assert.strictEqual(status?.over, 0);
  assert.strictEqual(status?.percent, 100);
});

it("shows nothing when there is no budget", () => {
  assert.strictEqual(invoiceBudgetAfter(null, 0, 12_500_000), null);
  assert.strictEqual(invoiceBudgetAfter(0, 0, 12_500_000), null);
});

it("treats an empty amount as zero", () => {
  const status = invoiceBudgetAfter(240_000_000, 150_000_000, 0);

  assert.strictEqual(status?.amount, 0);
  assert.strictEqual(status?.left, 90_000_000);
});
