import { DateTime } from "effect";
import * as Num from "effect/Number";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Router, UiSchema, Validation } from "effect/ui";
import type { Html } from "effect/ui/html";

import { dueDraftForValue } from "../../../shared/ui/blocks/index.ts";

export const InvoiceFieldNameSchema = Schema.Literals([
  "amount",
  "category",
  "description",
  "issuedOn",
  "supplier",
]);

export const InvoiceFormValidation = Validation.make({
  amount: {
    required: "Enter the amount",
    rules: [
      [
        (value) =>
          /^\d+$/u.test(Str.trim(value)) && Number(Str.trim(value)) > 0,
        "Enter a whole amount in rupiah, more than 0",
      ],
      [
        (value) => Number(Str.trim(value)) <= Number.MAX_SAFE_INTEGER,
        "Enter an amount below 9,007,199,254,740,992",
      ],
    ],
  },
  category: { required: "Pick a category" },
  description: {
    rules: [
      [
        (value) => Str.length(value) <= 5000,
        "Keep the note under 5,000 characters",
      ],
    ],
  },
  issuedOn: {},
  supplier: { required: "Pick a supplier" },
});

/** The day an invoice is issued. An unpicked date means today in `timeZone`. */
export const issuedOnOrToday = (issuedOn: string, timeZone: string): string =>
  issuedOn === ""
    ? DateTime.formatIsoDateUtc(
        dueDraftForValue(null, timeZone, DateTime.nowUnsafe()).month
      )
    : issuedOn;

export const blankInvoiceForm = InvoiceFormValidation.init({
  amount: "",
  category: "",
  description: "",
  issuedOn: "",
  supplier: "",
});

export interface InvoiceBudgetStatus {
  readonly amount: number;
  readonly left: number;
  readonly over: number;
  readonly percent: number;
}

/** What this invoice leaves of the budget, or null when there is no budget to show. */
export const invoiceBudgetAfter = (
  budget: number | null,
  spent: number,
  amount: number
): InvoiceBudgetStatus | null => {
  if (budget === null || budget <= 0) {
    return null;
  }

  const safeAmount =
    Number.isFinite(amount) && amount > 0 ? Math.trunc(amount) : 0;

  const total = spent + safeAmount;
  const remaining = budget - total;

  return {
    amount: safeAmount,
    left: Math.max(remaining, 0),
    over: Math.max(-remaining, 0),
    percent: Num.clamp((total / budget) * 100, { maximum: 100, minimum: 0 }),
  };
};

/** True once any field differs from the blank form. */
export const invoiceFormDirty = (form: typeof blankInvoiceForm): boolean => {
  const { fields } = InvoiceFormValidation.validate(form);

  return (
    fields.amount.value !== "" ||
    fields.category.value !== "" ||
    fields.description.value !== "" ||
    fields.issuedOn.value !== "" ||
    fields.supplier.value !== ""
  );
};

export const InvoiceFilterValueSchema = Schema.Record(
  Schema.String,
  Schema.Array(Schema.String)
);

export const InvoicesPageMessageSchema = UiSchema.TaggedEnum({
  CancelDecision: {},
  CancelPressed: {},
  ChangedField: { name: InvoiceFieldNameSchema, value: Schema.String },
  ClearedFilters: {},
  DecisionClicked: {
    decision: Schema.Literals(["approved", "rejected"]),
    id: Schema.String,
  },
  DecisionConfirmed: {},
  DecisionFailed: { reason: Schema.String },
  DecisionSucceeded: {},
  DiscardConfirmed: {},
  DiscardKept: {},
  FiltersChanged: { value: InvoiceFilterValueSchema },
  InvoiceCreated: {},
  InvoiceFailed: { reason: Schema.String },
  IssuedDraftChanged: { value: Schema.NullOr(Schema.String) },
  IssuedMonthChanged: { month: Schema.String },
  IssuedOpenChanged: { open: Schema.Boolean },
  Leaving: { attempt: Router.Attempt },
  LeftField: { name: InvoiceFieldNameSchema },
  PickedSupplier: { value: Schema.String },
  RevealNote: {},
  RequestedCloseSupplier: {},
  RequestedHome: {},
  RequestedOpenSupplier: {},
  Retried: {},
  ReviewToggled: { id: Schema.String, open: Schema.Boolean },
  SubmittedInvoice: {},
  UpdatedSupplierQuery: { value: Schema.String },
});

export type InvoicesPageMessage = typeof InvoicesPageMessageSchema.Type;

export type InvoicesPageH = Html.H<InvoicesPageMessage>;

const InvoiceReviewSchema = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("automatic") }),
  Schema.Struct({ id: Schema.String, kind: Schema.Literal("chosen") }),
  Schema.Struct({ kind: Schema.Literal("closed") }),
]);

export type InvoiceReview = typeof InvoiceReviewSchema.Type;

/** First load: the first decidable row is open until the user chooses otherwise. */
export const automaticInvoiceReview: InvoiceReview = { kind: "automatic" };

export const InvoicesPageModelSchema = Schema.Struct({
  deciding: Schema.Boolean,
  discardOpen: Schema.Boolean,
  error: Schema.String,
  filters: InvoiceFilterValueSchema,
  form: InvoiceFormValidation.State,
  leaving: Schema.NullOr(Router.Attempt),
  notice: Schema.String,
  noteOpen: Schema.Boolean,
  pendingDecision: Schema.NullOr(
    Schema.Struct({
      decision: Schema.Literals(["approved", "rejected"]),
      id: Schema.String,
      projectId: Schema.String,
    })
  ),
  picker: Schema.Struct({
    issuedDraft: Schema.NullOr(Schema.String),
    issuedMonth: Schema.String,
    issuedOpen: Schema.Boolean,
    supplierOpen: Schema.Boolean,
    supplierQuery: Schema.String,
  }),
  review: InvoiceReviewSchema,
  saving: Schema.Boolean,
});

export type InvoicesPageModel = typeof InvoicesPageModelSchema.Type;
