import type { InvoiceSummary, MoneySummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import { FileText } from "lucide";

import { Badge } from "#ui/badge";
import { Button, ButtonLink } from "#ui/button";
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
  ConfirmDialog,
  FilterBar,
  Filters,
  formatDay,
  formatDueDate,
  GroupedSeparator,
  LucideIcon,
  RowText,
} from "../../../shared/ui/blocks/index.ts";
import type {
  FilterDefinition,
  FilterValue,
} from "../../../shared/ui/blocks/index.ts";
import { InvoiceForm } from "./invoice-form.ts";
import {
  InvoicesPageMessageSchema,
  InvoiceFormValidation,
} from "./invoices-schema.ts";
import type { InvoicesPageH, InvoicesPageModel } from "./invoices-schema.ts";

export const statusLabel = (status: InvoiceSummary["status"]): string =>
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

export const categoryLabel = (category: InvoiceSummary["category"]): string =>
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

export const invoicesEmpty = (h: InvoicesPageH, addHref: string | null) =>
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
      addHref === null
        ? null
        : ButtonLink(h, { href: addHref, size: "touch" })
            .id("add-invoice-from-empty-btn")
            .children("Add invoice")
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
      EmptyTitle(h).children("No invoices match these filters"),
      EmptyDescription(h).children("Try another status, category or supplier.")
    ),
    EmptyContent(h).children(
      Button(h, {
        onPress: InvoicesPageMessageSchema.ClearedFilters(),
        size: "touch",
        variant: "secondary",
      })
        .id("clear-invoice-filters-btn")
        .children("Clear filters")
    )
  );

/** Filter definitions over the real invoice fields, from the loaded rows. */
export const invoiceFilterDefinitions = (
  invoices: readonly InvoiceSummary[]
): readonly FilterDefinition[] => {
  const statuses = Arr.dedupe(Arr.map(invoices, (invoice) => invoice.status));

  const categories = Arr.dedupe(
    Arr.map(invoices, (invoice) => invoice.category)
  );

  const suppliers = Arr.dedupe(
    Arr.map(invoices, (invoice) => invoice.supplier)
  );

  return [
    {
      id: "status",
      kind: "one",
      label: "Status",
      options: Arr.map(statuses, (status) => ({
        label: statusLabel(status),
        value: status,
      })),
    },
    {
      id: "category",
      kind: "one",
      label: "Category",
      options: Arr.map(categories, (category) => ({
        label: categoryLabel(category),
        value: category,
      })),
    },
    {
      id: "supplier",
      kind: "many",
      label: "Supplier",
      options: Arr.map(suppliers, (supplier) => ({
        label: supplier,
        value: supplier,
      })),
      searchLabel: "suppliers",
    },
  ];
};

const matchesFilter = (
  selected: readonly string[] | undefined,
  field: string
): boolean =>
  selected === undefined || selected.length === 0 || selected.includes(field);

/** Client-side filtering over the loaded invoices; filters combine. */
export const filterInvoices = (
  invoices: readonly InvoiceSummary[],
  value: FilterValue
): readonly InvoiceSummary[] =>
  Arr.filter(
    invoices,
    (invoice) =>
      matchesFilter(value.status, invoice.status) &&
      matchesFilter(value.category, invoice.category) &&
      matchesFilter(value.supplier, invoice.supplier)
  );

const ignoreFilterEvent = (): undefined => undefined;

export const invoicesFilters = (
  h: InvoicesPageH,
  model: InvoicesPageModel,
  options: {
    readonly definitions: readonly FilterDefinition[];
    readonly device: DeviceModel;
    readonly resultText: string;
  }
) =>
  h.div.class("flex min-w-0 flex-row items-center gap-2").children(
    Filters(h, {
      key: "invoice-filters",
      onEmit: {
        Changed: ({ value }) =>
          InvoicesPageMessageSchema.FiltersChanged({ value }),
        Retried: ignoreFilterEvent,
        SearchedOptions: ignoreFilterEvent,
      },
      props: {
        definitions: options.definitions,
        resultText: options.resultText,
        surface:
          options.device.viewportNative || options.device.viewportWidth < 600
            ? "phone"
            : "desktop",
        value: model.filters,
      },
    }),
    FilterBar(h, {
      definitions: options.definitions,
      onChange: (value) => InvoicesPageMessageSchema.FiltersChanged({ value }),
      value: model.filters,
    })
  );

export const invoicesForm = (
  h: InvoicesPageH,
  model: InvoicesPageModel,
  options: {
    readonly device: DeviceModel;
    readonly summary: MoneySummary | null;
    readonly suppliers: readonly InvoiceSummary[];
  }
) =>
  InvoiceForm(h, {
    device: options.device,
    fields: InvoiceFormValidation.validate(model.form).fields,
    model,
    summary: options.summary,
    suppliers: options.suppliers,
  });
