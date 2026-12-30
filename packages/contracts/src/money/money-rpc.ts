import {
  ApprovalPending,
  CreateInvoiceSchema,
  DecideInvoiceSchema,
  Forbidden,
  InvoiceSummarySchema,
  MoneySummarySchema,
  NotFound,
  TenantSelectionRequired,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CurrentUserRpc } from "../current-user/current-user.ts";

const errors = Schema.Union([Forbidden, NotFound, TenantSelectionRequired]);

const writeErrors = Schema.Union([
  ApprovalPending,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
]);

export const MoneyRpc = RpcGroup.make(
  Rpc.make("money.summary", {
    error: errors,
    payload: Schema.Struct({ projectId: Schema.String }),
    success: MoneySummarySchema,
  }),
  Rpc.make("invoices.list", {
    error: errors,
    payload: Schema.Struct({ projectId: Schema.String }),
    success: Schema.Array(InvoiceSummarySchema),
  }),
  Rpc.make("invoices.create", {
    error: writeErrors,
    payload: CreateInvoiceSchema,
    success: InvoiceSummarySchema,
  }),
  Rpc.make("invoices.decide", {
    error: writeErrors,
    payload: DecideInvoiceSchema,
    success: Schema.Boolean,
  })
).middleware(CurrentUserRpc);
