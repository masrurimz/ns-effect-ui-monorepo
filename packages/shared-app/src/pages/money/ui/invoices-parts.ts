import type { InvoiceSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import { FileText } from "lucide";

import { Badge } from "#ui/badge";
import { Button } from "#ui/button";
import { Card } from "#ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#ui/empty";

import type { DeviceModel } from "../../../shared/device/index.ts";
import { formatIdr } from "../../../shared/lib/idr.ts";
import {
  compactInputFor,
  ConfirmDialog,
  formatDay,
  formatDueDate,
  GroupedSeparator,
  LucideIcon,
  PickerSelect,
  pickerSurface,
  RowText,
} from "../../../shared/ui/blocks/index.ts";
import { InvoiceForm } from "./invoice-form.ts";
import {
  InvoicesPageMessageSchema,
  InvoiceFormValidation,
} from "./invoices-schema.ts";
import type { InvoicesPageH, InvoicesPageModel } from "./invoices-schema.ts";

const statusLabel = (status: InvoiceSummary["status"]): string =>
  Match.value(status).pipe(
    Match.when("waiting", () => "Waiting"),
    Match.when("approved", () => "Approved"),
    Match.orElse(() => "Rejected")
  );

const statusVariant = (
  status: InvoiceSummary["status"]
): "default" | "secondary" | "destructive" =>
  Match.value(status).pipe(
    Match.when("approved", () => "secondary" as const),
    Match.when("rejected", () => "destructive" as const),
    Match.orElse(() => "default" as const)
  );

const categoryLabel = (category: InvoiceSummary["category"]): string =>
  category === "materials" ? "Materials" : "Labour";

const decisionDialog = (
  h: InvoicesPageH,
  invoice: InvoiceSummary,
  model: InvoicesPageModel,
  decision: "approved" | "rejected"
) => {
  const approve = decision === "approved";
  const verb = approve ? "approve" : "reject";
  const pending = model.pendingDecision;

  return ConfirmDialog(h, {
    confirmLabel: approve ? "Approve invoice" : "Reject invoice",
    description: approve
      ? `${formatIdr(invoice.amount)} to ${invoice.supplier} counts toward the spent total.`
      : `${formatIdr(invoice.amount)} to ${invoice.supplier} will not count toward the spent total.`,
    destructive: !approve,
    id: `${verb}-invoice-${invoice.id}`,
    onCancel: InvoicesPageMessageSchema.CancelDecision(),
    onConfirm: InvoicesPageMessageSchema.DecisionConfirmed(),
    onOpen: InvoicesPageMessageSchema.DecisionClicked({
      decision,
      id: invoice.id,
    }),
    open: pending?.id === invoice.id && pending.decision === decision,
    saving: model.deciding,
    title: approve ? "Approve this invoice?" : "Reject this invoice?",
    trigger: Button(h, {
      size: "touch",
      variant: approve ? "brand" : "ghost",
    })
      .id(`${verb}-invoice-${invoice.id}`)
      .attr(
        "aria-label",
        `${approve ? "Approve" : "Reject"} ${invoice.supplier}`
      )
      .children(approve ? "Approve" : "Reject"),
  });
};

const invoiceDetail = (invoice: InvoiceSummary, timeZone: string): string =>
  invoice.decidedAt === null
    ? `${categoryLabel(invoice.category)} · ${formatDay(invoice.issuedOn)}`
    : `${categoryLabel(invoice.category)} · ${statusLabel(invoice.status)} by ${invoice.decidedBy ?? "someone"}, ${formatDueDate(invoice.decidedAt, timeZone)}`;

export const invoiceRow = (
  h: InvoicesPageH,
  invoice: InvoiceSummary,
  model: InvoicesPageModel,
  timeZone: string
) =>
  h.div
    .key(invoice.id)
    .class(
      "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5"
    )
    .children(
      h.div.class("min-w-0 flex-1").children(
        RowText(h, {
          detail: invoiceDetail(invoice, timeZone),
          title: invoice.supplier,
        })
      ),
      h.div
        .class(
          "flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3"
        )
        .children(
          h.span
            .class("text-base font-semibold text-foreground tabular-nums")
            .children(formatIdr(invoice.amount)),
          invoice.canDecide
            ? null
            : Badge(h, { variant: statusVariant(invoice.status) }).children(
                statusLabel(invoice.status)
              )
        ),
      invoice.canDecide
        ? h.div
            .class("flex w-full shrink-0 flex-row justify-end gap-2 sm:w-auto")
            .children(
              decisionDialog(h, invoice, model, "rejected"),
              decisionDialog(h, invoice, model, "approved")
            )
        : null
    );

export const invoicesEmpty = (h: InvoicesPageH, canCreate: boolean) =>
  Empty(h, { variant: "outline" }).children(
    EmptyHeader(h).children(
      EmptyMedia(h, { variant: "icon" }).children(
        LucideIcon(h, {
          class: "size-5 shrink-0 text-muted-foreground",
          icon: FileText,
        })
      ),
      EmptyTitle(h).children("No invoices yet"),
      EmptyDescription(h).children(
        "Add an invoice when a supplier bills this project."
      )
    ),
    EmptyContent(h).children(
      canCreate
        ? Button(h, {
            onPress: InvoicesPageMessageSchema.OpenedAdd(),
            size: "touch",
          })
            .id("add-invoice-from-empty-btn")
            .children("Add invoice")
        : null
    )
  );

export const invoicesList = (
  h: InvoicesPageH,
  model: InvoicesPageModel,
  filtered: readonly InvoiceSummary[],
  timeZone: string
) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(filtered, (invoice, index) => [
      index === 0 ? null : GroupedSeparator(h),
      invoiceRow(h, invoice, model, timeZone),
    ])
  );

export const invoicesFilterEmpty = (h: InvoicesPageH) =>
  Empty(h, { size: "sm", variant: "outline" }).children(
    EmptyHeader(h).children(
      EmptyTitle(h).children("No invoices match this filter"),
      EmptyDescription(h).children("Try another status.")
    )
  );

const filterValueFor = (value: string): InvoicesPageModel["filter"] =>
  Match.value(value).pipe(
    Match.when("waiting", () => "waiting" as const),
    Match.when("approved", () => "approved" as const),
    Match.when("rejected", () => "rejected" as const),
    Match.orElse(() => "all" as const)
  );

export const invoicesFilterSelect = (
  h: InvoicesPageH,
  model: InvoicesPageModel,
  device: DeviceModel
) =>
  PickerSelect(h, {
    compact: true,
    id: "invoice-filter-select",
    insetBottom: device.insetBottom,
    items: [
      { label: "All invoices", value: "all" },
      { label: "Waiting", value: "waiting" },
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ],
    keyboardHeight: device.keyboardHeight,
    label: "Filter by status",
    onOpenChange: (open) => InvoicesPageMessageSchema.FilterToggled({ open }),
    onPicked: (value) =>
      InvoicesPageMessageSchema.FilterPicked({
        value: filterValueFor(value),
      }),
    open: model.picker.filterOpen,
    surface: pickerSurface(compactInputFor(device)),
    value: model.filter,
  });

export const invoicesForm = (
  h: InvoicesPageH,
  model: InvoicesPageModel,
  options: {
    readonly device: DeviceModel;
    readonly suppliers: readonly string[];
  }
) =>
  Card(h, { size: "list" }).children(
    InvoiceForm(h, {
      device: options.device,
      fields: InvoiceFormValidation.validate(model.form).fields,
      model,
      suppliers: options.suppliers,
    })
  );
