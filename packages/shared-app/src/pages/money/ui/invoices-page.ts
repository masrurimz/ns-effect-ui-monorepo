import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Record from "effect/Record";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Router, UiSchema } from "effect/ui";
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
import { invoicesList } from "./invoices-list.ts";
import {
  filterInvoices,
  invoiceFilterDefinitions,
  invoicesEmpty,
  invoicesFilterEmpty,
  invoicesFilters,
  invoicesForm,
} from "./invoices-parts.ts";
import {
  automaticInvoiceReview,
  invoiceFormDirty,
  InvoicesPageMessageSchema,
  InvoicesPageModelSchema,
  InvoiceFormValidation,
  issuedOnOrToday,
  blankInvoiceForm,
} from "./invoices-schema.ts";
import type { InvoiceReview, InvoicesPageH } from "./invoices-schema.ts";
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
  restore: (model) => ({
    ...model,
    deciding: false,
    discardOpen: false,
    leaving: null,
    noteOpen: false,
    review: automaticInvoiceReview,
    saving: false,
  }),
}).make({
  init: () => ({
    deciding: false,
    discardOpen: false,
    error: "",
    filters: {},
    form: blankInvoiceForm,
    leaving: null,
    noteOpen: false,
    notice: "",
    pendingDecision: null,
    picker: {
      issuedDraft: null,
      issuedMonth: "",
      issuedOpen: false,
      supplierOpen: false,
      supplierQuery: "",
    },
    review: automaticInvoiceReview,
    saving: false,
  }),
  subscriptions: ({ model }) => [
    invoiceFormDirty(model.form) &&
      !model.saving &&
      Router.blocked("invoice-form", (attempt) =>
        InvoicesPageMessageSchema.Leaving({ attempt })
      ),
  ],
  update: {
    CancelDecision: ($) => $.evolve({ pendingDecision: null }),
    CancelPressed: ($) =>
      invoiceFormDirty($.model.form)
        ? $.evolve({ discardOpen: true })
        : $.evolve({
            discardOpen: false,
            error: "",
            form: blankInvoiceForm,
            leaving: null,
          }).emit(InvoicesPageEventsSchema.ClosedForm()),
    ChangedField: ($, { name, value }) => {
      const form = InvoiceFormValidation.change($.model.form, name, value);

      if (name !== "issuedOn") {
        return $.evolve({ form });
      }

      return $.evolve({
        form,
        picker: {
          ...$.model.picker,
          issuedDraft: value === "" ? null : value,
          issuedMonth:
            value === ""
              ? $.model.picker.issuedMonth
              : `${Str.slice(value, 0, 7)}-01`,
          issuedOpen: false,
        },
      });
    },
    ClearedFilters: ($) => $.evolve({ filters: {} }),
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
        review: automaticInvoiceReview,
      }),
    DiscardConfirmed: ($) => {
      const attempt = $.model.leaving;

      if (attempt !== null) {
        return $.evolve({
          discardOpen: false,
          error: "",
          form: blankInvoiceForm,
          leaving: null,
          noteOpen: false,
        }).run(Router.Retry.make({ attempt }).pipe(Command.asNoop));
      }

      return $.evolve({
        discardOpen: false,
        error: "",
        form: blankInvoiceForm,
        leaving: null,
        noteOpen: false,
      }).emit(InvoicesPageEventsSchema.ClosedForm());
    },
    DiscardKept: ($) => $.evolve({ discardOpen: false, leaving: null }),
    FiltersChanged: ($, { value }) => $.evolve({ filters: value }),
    InvoiceCreated: ($) =>
      $.evolve({
        discardOpen: false,
        error: "",
        form: blankInvoiceForm,
        leaving: null,
        noteOpen: false,
        notice: "Invoice added.",
        saving: false,
      }).emit(InvoicesPageEventsSchema.ClosedForm()),
    InvoiceFailed: ($, { reason }) =>
      $.evolve({
        error: reason,
        saving: false,
      }),
    IssuedDraftChanged: ($, { value }) =>
      $.evolve({ picker: { ...$.model.picker, issuedDraft: value } }),
    IssuedMonthChanged: ($, { month }) =>
      $.evolve({ picker: { ...$.model.picker, issuedMonth: month } }),
    IssuedOpenChanged: ($, { open }) => {
      if (!open) {
        return $.evolve({
          picker: { ...$.model.picker, issuedOpen: false },
        });
      }

      const current = issuedOnOrToday(
        InvoiceFormValidation.validate($.model.form).fields.issuedOn.value,
        $.reads.device.timeZone
      );

      return $.evolve({
        picker: {
          ...$.model.picker,
          issuedDraft: current,
          issuedMonth: `${Str.slice(current, 0, 7)}-01`,
          issuedOpen: true,
        },
      });
    },
    Leaving: ($, { attempt }) =>
      $.evolve({ discardOpen: true, leaving: attempt }),
    LeftField: ($, { name }) =>
      $.evolve({ form: InvoiceFormValidation.blur($.model.form, name) }),
    PickedSupplier: ($, { value }) =>
      $.evolve({
        form: InvoiceFormValidation.change($.model.form, "supplier", value),
        picker: {
          ...$.model.picker,
          supplierOpen: false,
          supplierQuery: "",
        },
      }),
    RequestedCloseSupplier: ($) =>
      $.evolve({
        picker: { ...$.model.picker, supplierOpen: false, supplierQuery: "" },
      }),
    RevealNote: ($) => $.evolve({ noteOpen: true }),
    ReviewToggled: ($, { id, open }) => {
      const review: InvoiceReview = open
        ? { kind: "closed" }
        : { id, kind: "chosen" };

      return $.evolve({ review });
    },
    RequestedHome: ($) => $.emit(InvoicesPageEventsSchema.RequestedHome()),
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
          issuedOn: issuedOnOrToday(issuedOn, $.reads.device.timeZone),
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

    const suppliers = Arr.dedupeWith(
      invoices,
      (left, right) => left.supplier === right.supplier
    );

    const { device } = h.reads;
    const phone = device.viewportNative || device.viewportWidth < 600;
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
          ? invoicesForm(h, model, { device, summary, suppliers })
          : LoadingRows(h, "Loading…")
      );
    }

    const forYou = Arr.filter(invoices, (invoice) => invoice.canDecide).length;

    const definitions = invoiceFilterDefinitions(invoices);

    const filtered = filterInvoices(invoices, model.filters);

    const resultText = `${filtered.length} ${filtered.length === 1 ? "result" : "results"}`;

    const list = () => {
      if (invoices.length === 0) {
        return invoicesEmpty(h, canCreate ? addHref : null);
      }

      return filtered.length === 0
        ? invoicesFilterEmpty(h)
        : invoicesList(h, model, {
            filtered,
            phone,
            summary,
            timeZone: device.timeZone,
          });
    };

    const hasFilters = Arr.some(
      Record.values(model.filters),
      (values) => values.length > 0
    );

    return Page(h, {
      action:
        canCreate && invoices.length > 0 && !phone
          ? ButtonLink(h, {
              href: addHref,
              size: "touch",
              variant: "brand-solid",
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
        .class("sr-only")
        .children(model.notice === "" ? null : model.notice),
      invoices.length > 0
        ? h.div
            .class("flex flex-col gap-2")
            .children(
              invoicesFilters(h, model, { definitions, device, resultText }),
              hasFilters
                ? h.p
                    .attr("role", "status")
                    .class("m-0 text-sm text-muted-foreground")
                    .children(resultText)
                : null
            )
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
