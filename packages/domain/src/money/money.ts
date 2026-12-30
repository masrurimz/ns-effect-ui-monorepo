import * as Schema from "effect/Schema";

const SafeAmountSchema = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(0)),
  Schema.check(Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER))
);

const SafeLeftSchema = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(-Number.MAX_SAFE_INTEGER)),
  Schema.check(Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER))
);

export const MoneyByMonthSchema = Schema.Struct({
  labour: SafeAmountSchema,
  materials: SafeAmountSchema,
  month: Schema.String,
});

export type MoneyByMonth = typeof MoneyByMonthSchema.Type;

export const MoneyBySupplierSchema = Schema.Struct({
  amount: SafeAmountSchema,
  supplier: Schema.String,
});

export type MoneyBySupplier = typeof MoneyBySupplierSchema.Type;

export const MoneySummarySchema = Schema.Struct({
  budget: Schema.NullOr(SafeAmountSchema),
  byMonth: Schema.Array(MoneyByMonthSchema),
  bySupplier: Schema.Array(MoneyBySupplierSchema),
  canCreateInvoice: Schema.Boolean,
  left: Schema.NullOr(SafeLeftSchema),
  spent: SafeAmountSchema,
  waiting: SafeAmountSchema,
});

export type MoneySummary = typeof MoneySummarySchema.Type;
