import type { InvoiceSummary, MoneySummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import { FileText } from "lucide";

import { Button, ButtonLink } from "#ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#ui/empty";

import type { DeviceModel } from "../../../shared/device/index.ts";
import {
  FilterBar,
  Filters,
  LucideIcon,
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

export const categoryLabel = (category: InvoiceSummary["category"]): string =>
  category === "materials" ? "Materials" : "Labour";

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
