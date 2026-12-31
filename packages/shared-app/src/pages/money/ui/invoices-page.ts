import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Plus } from "lucide";

import { ButtonLink } from "#ui/button";

import {
  CreateInvoiceCommand,
  DecideInvoiceCommand,
  InvoicesQuery,
  MoneySummaryQuery,
  RetryInvoices,
} from "../../../shared/api/index.ts";
import { Device } from "../../../shared/device/index.ts";
import {
  isForbiddenFailure,
  isNotFoundFailure,
} from "../../../shared/lib/rpc-failure.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  ForbiddenBody,
  LoadFailedCard,
  LoadingRows,
  LucideIcon,
  NotFoundBody,
  Page,
} from "../../../shared/ui/blocks/index.ts";
import {
  invoicesEmpty,
  invoicesFilterEmpty,
  invoicesFilterSelect,
  invoicesForm,
  invoicesList,
} from "./invoices-parts.ts";
import {
  InvoicesPageMessageSchema,
  InvoicesPageModelSchema,
  InvoiceFormValidation,
  blankInvoiceForm,
} from "./invoices-schema.ts";
import type { InvoicesPageH } from "./invoices-schema.ts";
import { decisionErrorText, invoiceCreateErrorText } from "./money-helpers.ts";

export const InvoicesPageEventsSchema = UiSchema.TaggedEnum({
  ClosedForm: {},
  RequestedHome: {},
});

const homeBody = (h: InvoicesPageH) =>
  NotFoundBody(h, {
    onHome: InvoicesPageMessageSchema.RequestedHome(),
  });

const forbiddenBody = (h: InvoicesPageH) =>
  ForbiddenBody(h, {
    detail:
      "This project does not allow your role to see money. Ask a chair for access.",
    heading: "You cannot view invoices here",
    onHome: InvoicesPageMessageSchema.RequestedHome(),
    title: "Invoices",
  });

export const InvoicesPageNoDeps = Html.component({
  events: InvoicesPageEventsSchema,
  message: InvoicesPageMessageSchema,
  model: InvoicesPageModelSchema,
  name: "InvoicesPage",
  props: Schema.Struct({
    adding: Schema.Boolean,
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
  queries: {
    invoices: {
      args: ({ props }) => ({
        projectId: props.projectId,
        tenantId: props.tenantId,
      }),
      query: InvoicesQuery,
    },
    summary: {
      args: ({ props }) => ({
        projectId: props.projectId,
        tenantId: props.tenantId,
      }),
      query: MoneySummaryQuery,
    },
  },
  reads: { device: Device },
  restore: (model) => ({ ...model, deciding: false, saving: false }),
}).make({
  init: () => ({
    deciding: false,
    error: "",
    filter: "all" as const,
    form: blankInvoiceForm,
    notice: "",
    pendingDecision: null,
    picker: {
      categoryOpen: false,
      filterOpen: false,
      supplierOpen: false,
      supplierQuery: "",
    },
    saving: false,
  }),
  update: {
    CancelDecision: ($) => $.evolve({ pendingDecision: null }),
    ChangedField: ($, { name, value }) =>
      $.evolve({
        form: InvoiceFormValidation.change($.model.form, name, value),
      }),
    DecisionClicked: ($, { decision, id }) =>
      $.evolve({
        pendingDecision: { decision, id, projectId: $.props.projectId },
        error: "",
      }),
    DecisionConfirmed: ($) => {
      const pending = $.model.pendingDecision;

      if (
        pending === null ||
        $.model.deciding ||
        pending.projectId !== $.props.projectId
      ) {
        return $.model;
      }

      return $.evolve({ deciding: true, error: "" }).run(
        DecideInvoiceCommand.make({
          decision: pending.decision,
          id: pending.id,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              InvoicesPageMessageSchema.DecisionFailed({
                reason: decisionErrorText(error),
              }),
            onSuccess: () => InvoicesPageMessageSchema.DecisionSucceeded(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    DecisionFailed: ($, { reason }) =>
      $.evolve({
        pendingDecision: null,
        deciding: false,
        error: reason,
      }),
    DecisionSucceeded: ($) =>
      $.evolve({
        pendingDecision: null,
        deciding: false,
        error: "",
        notice: "Invoice decision saved.",
      }),
    FilterPicked: ($, { value }) =>
      $.evolve({
        filter: value,
        picker: { ...$.model.picker, filterOpen: false },
      }),
    FilterToggled: ($, { open }) =>
      $.evolve({ picker: { ...$.model.picker, filterOpen: open } }),
    InvoiceCreated: ($) =>
      $.evolve({
        error: "",
        form: blankInvoiceForm,
        notice: "Invoice added.",
        saving: false,
      }).emit(InvoicesPageEventsSchema.ClosedForm()),
    InvoiceFailed: ($, { reason }) =>
      $.evolve({
        error: reason,
        saving: false,
      }),
    LeftField: ($, { name }) =>
      $.evolve({ form: InvoiceFormValidation.blur($.model.form, name) }),
    OpenedCloseAdd: ($) =>
      $.evolve({ error: "", form: blankInvoiceForm }).emit(
        InvoicesPageEventsSchema.ClosedForm()
      ),
    PickedCategory: ($, { value }) =>
      $.evolve({
        picker: { ...$.model.picker, categoryOpen: false },
        form: InvoiceFormValidation.change($.model.form, "category", value),
      }),
    PickedSupplier: ($, { value }) =>
      $.evolve({
        form: InvoiceFormValidation.change($.model.form, "supplier", value),
        picker: {
          ...$.model.picker,
          supplierOpen: false,
          supplierQuery: "",
        },
      }),
    RequestedCloseCategory: ($) =>
      $.evolve({ picker: { ...$.model.picker, categoryOpen: false } }),
    RequestedCloseSupplier: ($) =>
      $.evolve({
        picker: { ...$.model.picker, supplierOpen: false, supplierQuery: "" },
      }),
    RequestedHome: ($) => $.emit(InvoicesPageEventsSchema.RequestedHome()),
    RequestedOpenCategory: ($) =>
      $.evolve({ picker: { ...$.model.picker, categoryOpen: true } }),
    RequestedOpenSupplier: ($) =>
      $.evolve({ picker: { ...$.model.picker, supplierOpen: true } }),
    Retried: ($) => $.run(RetryInvoices.make({})),
    SubmittedInvoice: ($) => {
      const form = InvoiceFormValidation.submit($.model.form);
      const values = InvoiceFormValidation.validate(form).value;

      if (Option.isNone(values) || $.model.saving) {
        return $.evolve({ form });
      }

      const { amount, category, description, issuedOn, supplier } =
        values.value;

      if (category !== "materials" && category !== "labour") {
        return $.evolve({ form, error: "Pick a category." });
      }

      return $.evolve({ form, saving: true, error: "" }).run(
        CreateInvoiceCommand.make({
          amount: Number(amount),
          category,
          description,
          issuedOn,
          projectId: $.props.projectId,
          supplier,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              InvoicesPageMessageSchema.InvoiceFailed({
                reason: invoiceCreateErrorText(error),
              }),
            onSuccess: () => InvoicesPageMessageSchema.InvoiceCreated(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    UpdatedSupplierQuery: ($, { value }) =>
      $.evolve({ picker: { ...$.model.picker, supplierQuery: value } }),
  },
  view(h, model) {
    const invoicesResult = h.queries.invoices;

    if (isNotFoundFailure(invoicesResult)) {
      return homeBody(h);
    }

    if (isForbiddenFailure(invoicesResult)) {
      return forbiddenBody(h);
    }

    const summary = AsyncResult.match(h.queries.summary, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: (success) => success.value,
    });

    const invoices = Option.getOrElse(
      AsyncResult.value(invoicesResult),
      () => []
    );

    const suppliers = Arr.dedupe(
      Arr.map(invoices, (invoice) => invoice.supplier)
    );

    const { device } = h.reads;
    const canCreate = summary?.canCreateInvoice === true;

    const addHref = AppRoute.NewInvoice.href({
      params: { projectId: h.props.projectId },
    });

    const errorLine = h.p
      .attr("role", "alert")
      .class("m-0 text-sm text-destructive empty:hidden")
      .children(model.error === "" ? null : model.error);

    if (
      h.props.adding &&
      (canCreate || AsyncResult.isInitial(h.queries.summary))
    ) {
      return Page(h, { eyebrow: "Money", title: "Add invoice" }).children(
        errorLine,
        canCreate
          ? invoicesForm(h, model, { device, suppliers })
          : LoadingRows(h, "Loading…")
      );
    }

    const forYou = Arr.filter(invoices, (invoice) => invoice.canDecide).length;

    const statuses = Arr.dedupe(Arr.map(invoices, (invoice) => invoice.status));

    const filtered =
      model.filter === "all"
        ? invoices
        : Arr.filter(invoices, (invoice) => invoice.status === model.filter);

    const list = () => {
      if (invoices.length === 0) {
        return invoicesEmpty(h, canCreate ? addHref : null);
      }

      return filtered.length === 0
        ? invoicesFilterEmpty(h)
        : invoicesList(h, model, filtered, device.timeZone);
    };

    return Page(h, {
      action:
        canCreate && invoices.length > 0
          ? ButtonLink(h, {
              href: addHref,
              size: "touch",
              variant: "brand",
            })
              .id("add-invoice-btn")
              .children(LucideIcon(h, { icon: Plus }), "Add invoice")
          : undefined,
      eyebrow: "Money",
      subtitle:
        forYou > 0
          ? `${forYou} waiting for you`
          : "Suppliers, amounts and decisions",
      title: "Invoices",
    }).children(
      errorLine,
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground empty:hidden")
        .children(model.notice === "" ? null : model.notice),
      statuses.length > 1
        ? h.div
            .class("flex flex-row")
            .children(invoicesFilterSelect(h, model, device))
        : null,
      AsyncResult.match(invoicesResult, {
        onFailure: () =>
          LoadFailedCard(h, {
            buttonId: "retry-invoices-btn",
            onRetry: InvoicesPageMessageSchema.Retried(),
            title: "Could not load invoices.",
          }),
        onInitial: () => LoadingRows(h, "Loading invoices…"),
        onSuccess: list,
      })
    );
  },
});
