import type { InvoiceSummary, MoneySummary } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";
import { Check } from "lucide";

import { Button } from "#ui/button";
import type { ButtonSize, ButtonVariant } from "#ui/button";

import { formatIdr, groupDigits } from "../../../shared/lib/idr.ts";
import {
  ConfirmDialog,
  dueDraftForValue,
  ListCard,
  ListDecision,
  ListFact,
  ListRow,
  LucideIcon,
} from "../../../shared/ui/blocks/index.ts";
import type { ListRowTone } from "../../../shared/ui/blocks/index.ts";
import { categoryLabel, statusLabel } from "./invoices-parts.ts";
import {
  InvoicesPageMessageSchema,
  invoiceBudgetAfter,
} from "./invoices-schema.ts";
import type { InvoicesPageH, InvoicesPageModel } from "./invoices-schema.ts";

type Decision = "approved" | "rejected";

type Placement = "panel" | "trailing";

const decisionButtons: Record<
  Placement,
  Record<
    Decision,
    { readonly size: ButtonSize; readonly variant: ButtonVariant }
  >
> = {
  panel: {
    approved: { size: "decision", variant: "brand-solid" },
    rejected: { size: "decision", variant: "track" },
  },
  trailing: {
    approved: { size: "decision-sm", variant: "brand" },
    rejected: { size: "decision-sm", variant: "muted" },
  },
};

const dayMonth = (
  epochMilliseconds: number,
  timeZone: string,
  withYear: boolean
): string => {
  const options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    timeZone,
  };

  if (withYear) {
    options.year = "numeric";
  }

  return new Intl.DateTimeFormat("en-GB", options).format(epochMilliseconds);
};

interface ListContext {
  readonly phone: boolean;
  readonly summary: MoneySummary | null;
  readonly timeZone: string;
  readonly todayIso: string;
  readonly yesterdayIso: string;
}

const issuedDetail = (
  invoice: InvoiceSummary,
  context: ListContext
): string => {
  if (invoice.issuedOn === context.todayIso) {
    return "Issued today";
  }

  if (invoice.issuedOn === context.yesterdayIso) {
    return "Issued yesterday";
  }

  const withYear =
    Number(Str.slice(invoice.issuedOn, 0, 4)) !==
    Number(Str.slice(context.todayIso, 0, 4));

  const issuedUtc = DateTime.makeUnsafe(`${invoice.issuedOn}T00:00:00Z`);

  return `Issued ${dayMonth(issuedUtc.epochMilliseconds, "UTC", withYear)}`;
};

const invoiceDetail = (
  invoice: InvoiceSummary,
  context: ListContext
): string => {
  if (invoice.status === "waiting" || invoice.decidedAt === null) {
    return issuedDetail(invoice, context);
  }

  const when = dayMonth(
    invoice.decidedAt.epochMilliseconds,
    context.timeZone,
    false
  );

  const name =
    invoice.decidedBy !== null && Str.trim(invoice.decidedBy) !== ""
      ? invoice.decidedBy
      : null;

  return name === null ? `Decided ${when}` : `By ${name}, ${when}`;
};

const decidedStatus = (
  invoice: InvoiceSummary
): { readonly text: string; readonly tone: ListRowTone } | undefined => {
  if (invoice.status === "approved") {
    return { text: statusLabel(invoice.status), tone: "muted" };
  }

  if (invoice.status === "rejected") {
    return { text: statusLabel(invoice.status), tone: "destructive" };
  }

  return undefined;
};

const decisionDialog = (
  h: InvoicesPageH,
  invoice: InvoiceSummary,
  model: InvoicesPageModel,
  decision: Decision,
  placement: Placement
) => {
  const approve = decision === "approved";
  const verb = approve ? "approve" : "reject";
  const pending = model.pendingDecision;
  const panel = placement === "panel";
  const buttonStyle = decisionButtons[placement][decision];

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
      class: panel ? "w-full" : undefined,
      size: buttonStyle.size,
      variant: buttonStyle.variant,
    })
      .id(`${verb}-invoice-${invoice.id}`)
      .attr(
        "aria-label",
        `${approve ? "Approve" : "Reject"} ${invoice.supplier}`
      )
      .children(
        approve && panel ? LucideIcon(h, { icon: Check }) : null,
        approve ? "Approve" : "Reject"
      ),
  });
};

const decisionPanel = (
  h: InvoicesPageH,
  invoice: InvoiceSummary,
  model: InvoicesPageModel,
  summary: MoneySummary | null
) => {
  const budget =
    summary === null
      ? null
      : invoiceBudgetAfter(summary.budget, summary.spent, invoice.amount);

  let fact = null;

  if (budget !== null && budget.over > 0) {
    fact = ListFact(h, {
      label: "Over budget after this",
      tone: "destructive",
      value: formatIdr(budget.over),
    });
  } else if (budget !== null) {
    fact = ListFact(h, {
      label: "Left in budget after this",
      value: formatIdr(budget.left),
    });
  }

  return h.div.class("flex flex-col gap-3").children(
    fact,
    ListDecision(h, {
      approve: decisionDialog(h, invoice, model, "approved", "panel"),
      reject: decisionDialog(h, invoice, model, "rejected", "panel"),
    })
  );
};

const invoiceListRow = (
  h: InvoicesPageH,
  invoice: InvoiceSummary,
  model: InvoicesPageModel,
  context: ListContext,
  openId: string | null
) => {
  if (context.phone) {
    if (!invoice.canDecide) {
      return ListRow(h, {
        detail: invoiceDetail(invoice, context),
        eyebrow: categoryLabel(invoice.category),
        status: decidedStatus(invoice),
        title: invoice.supplier,
        value: groupDigits(String(invoice.amount)),
      }).key(invoice.id);
    }

    const open = openId === invoice.id;

    return ListRow(h, {
      detail: invoiceDetail(invoice, context),
      expand: {
        id: `review-invoice-${invoice.id}`,
        label: "Review",
        onToggle: InvoicesPageMessageSchema.ReviewToggled({
          id: invoice.id,
          open,
        }),
        open,
        panel: decisionPanel(h, invoice, model, context.summary),
      },
      eyebrow: categoryLabel(invoice.category),
      title: invoice.supplier,
      value: groupDigits(String(invoice.amount)),
    }).key(invoice.id);
  }

  return ListRow(h, {
    detail: invoiceDetail(invoice, context),
    eyebrow: categoryLabel(invoice.category),
    layout: "columns",
    status: decidedStatus(invoice),
    title: invoice.supplier,
    trailing: invoice.canDecide
      ? h.div
          .class("flex shrink-0 flex-row items-center gap-2")
          .children(
            decisionDialog(h, invoice, model, "rejected", "trailing"),
            decisionDialog(h, invoice, model, "approved", "trailing")
          )
      : undefined,
    value: groupDigits(String(invoice.amount)),
  }).key(invoice.id);
};

const derivedOpenId = (
  review: InvoicesPageModel["review"],
  decidableIds: readonly string[]
): string | null => {
  if (review.kind === "closed") {
    return null;
  }

  if (review.kind === "chosen" && decidableIds.includes(review.id)) {
    return review.id;
  }

  return decidableIds[0] ?? null;
};

const groupInvoices = (invoices: readonly InvoiceSummary[]) => ({
  decided: Arr.filter(
    invoices,
    (invoice) => !invoice.canDecide && invoice.status !== "waiting"
  ),
  forYou: Arr.filter(invoices, (invoice) => invoice.canDecide),
  waitingApproval: Arr.filter(
    invoices,
    (invoice) => !invoice.canDecide && invoice.status === "waiting"
  ),
});

export const invoicesList = (
  h: InvoicesPageH,
  model: InvoicesPageModel,
  options: {
    readonly filtered: readonly InvoiceSummary[];
    readonly phone: boolean;
    readonly summary: MoneySummary | null;
    readonly timeZone: string;
  }
) => {
  const today = dueDraftForValue(
    null,
    options.timeZone,
    DateTime.nowUnsafe()
  ).month;

  const context: ListContext = {
    phone: options.phone,
    summary: options.summary,
    timeZone: options.timeZone,
    todayIso: DateTime.formatIsoDateUtc(today),
    yesterdayIso: DateTime.formatIsoDateUtc(
      DateTime.makeUnsafe(today.epochMilliseconds - 86_400_000)
    ),
  };

  const groups = groupInvoices(options.filtered);
  const decidableIds = Arr.map(groups.forYou, (invoice) => invoice.id);
  const openId = derivedOpenId(model.review, decidableIds);

  const rowsFor = (invoices: readonly InvoiceSummary[]) =>
    Arr.map(invoices, (invoice) =>
      invoiceListRow(h, invoice, model, context, openId)
    );

  const card = (
    title: string,
    invoices: readonly InvoiceSummary[],
    count?: number
  ) => {
    if (invoices.length === 0) {
      return null;
    }

    if (count === undefined) {
      return ListCard(h, { rows: rowsFor(invoices), title });
    }

    return ListCard(h, { count, rows: rowsFor(invoices), title });
  };

  return h.div
    .class("flex flex-col gap-5")
    .children(
      card("Waiting for you", groups.forYou, groups.forYou.length),
      card("Waiting for approval", groups.waitingApproval),
      card("Decided", groups.decided)
    );
};
