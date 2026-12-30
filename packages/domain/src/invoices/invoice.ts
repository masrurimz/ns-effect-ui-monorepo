import * as Schema from "effect/Schema";

import {
  AmountSchema,
  DateStringSchema,
  NameSchema,
  NoteSchema,
} from "../projects/project.ts";

export const InvoiceCategorySchema = Schema.Literals(["materials", "labour"]);

export type InvoiceCategory = typeof InvoiceCategorySchema.Type;

export const InvoiceStatusSchema = Schema.Literals([
  "waiting",
  "approved",
  "rejected",
]);

export type InvoiceStatus = typeof InvoiceStatusSchema.Type;

export const InvoiceSchema = Schema.Struct({
  amount: AmountSchema,
  category: InvoiceCategorySchema,
  decidedAt: Schema.NullOr(Schema.DateTimeUtc),
  decidedBy: Schema.NullOr(Schema.String),
  description: NoteSchema,
  id: Schema.String,
  issuedOn: DateStringSchema,
  orgId: Schema.String,
  ownerId: Schema.String,
  status: InvoiceStatusSchema,
  supplier: NameSchema,
});

export type Invoice = typeof InvoiceSchema.Type;

export const CreateInvoiceSchema = Schema.Struct({
  amount: AmountSchema,
  category: InvoiceCategorySchema,
  description: NoteSchema,
  issuedOn: DateStringSchema,
  projectId: Schema.String,
  supplier: NameSchema,
});

export type CreateInvoice = typeof CreateInvoiceSchema.Type;

export const DecideInvoiceSchema = Schema.Struct({
  decision: Schema.Literals(["approved", "rejected"]),
  id: Schema.String,
});

export type DecideInvoice = typeof DecideInvoiceSchema.Type;

export const InvoiceSummarySchema = Schema.Struct({
  amount: AmountSchema,
  canDecide: Schema.Boolean,
  category: InvoiceCategorySchema,
  decidedAt: Schema.NullOr(Schema.DateTimeUtc),
  decidedBy: Schema.NullOr(Schema.String),
  id: Schema.String,
  issuedOn: DateStringSchema,
  status: InvoiceStatusSchema,
  supplier: NameSchema,
});

export type InvoiceSummary = typeof InvoiceSummarySchema.Type;
