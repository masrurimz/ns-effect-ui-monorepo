import type { MoneySummary } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Card } from "#ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "#ui/table";

import {
  MoneySummaryQuery,
  RetryMoneySummary,
} from "../../../shared/api/index.ts";
import { formatIdr } from "../../../shared/lib/idr.ts";
import {
  isForbiddenFailure,
  isNotFoundFailure,
} from "../../../shared/lib/rpc-failure.ts";
import {
  Chart,
  ChartSpec,
  ForbiddenBody,
  formatMonth,
  LoadFailedCard,
  LoadingRows,
  NotFoundBody,
  Page,
} from "../../../shared/ui/blocks/index.ts";
import type { ChartConfig, PageNews } from "../../../shared/ui/blocks/index.ts";
import { monthlyNews, suppliersNews } from "./money-reports-news.ts";

export const MoneyReportsMessageSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
  Retried: {},
});

export type MoneyReportsMessage = typeof MoneyReportsMessageSchema.Type;

export const MoneyReportsEventsSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
});

export const MoneyReportsViewSchema = Schema.Literals(["monthly", "suppliers"]);

const monthlyConfig: ChartConfig = {
  labour: { label: "Labour", tone: "chart-2" },
  materials: { label: "Materials", tone: "chart-1" },
};

const supplierConfig: ChartConfig = {
  amount: { label: "Amount", tone: "chart-1" },
};

type MonthlyRow = MoneySummary["byMonth"][number];

type SupplierRow = MoneySummary["bySupplier"][number];

const monthOrder = Order.mapInput(Order.String, (row: MonthlyRow) => row.month);

const supplierOrder = Order.mapInput(
  Order.Number,
  (row: SupplierRow) => 0 - row.amount
);

const homeBody = (h: Html.H<MoneyReportsMessage>) =>
  NotFoundBody(h, {
    onHome: MoneyReportsMessageSchema.RequestedHome(),
  });

const forbiddenBody = (h: Html.H<MoneyReportsMessage>, title: string) =>
  ForbiddenBody(h, {
    detail:
      "This project does not allow your role to see money. Ask a chair for access.",
    heading: "You cannot view this report",
    onHome: MoneyReportsMessageSchema.RequestedHome(),
    title,
  });

const monthlyReport = (
  h: Html.H<MoneyReportsMessage>,
  summary: MoneySummary
) => {
  const rows = Arr.sort(summary.byMonth, monthOrder);

  if (rows.length === 0) {
    return h.p
      .class("m-0 text-sm text-muted-foreground")
      .children("No spending yet. Approved invoices will show here by month.");
  }

  return h.div.class("flex min-w-0 flex-col gap-4").children(
    Chart(h, {
      key: "monthly-chart",
      props: {
        categoryKey: "month",
        config: monthlyConfig,
        data: Arr.map(rows, (row) => ({
          ...row,
          month: formatMonth(row.month),
        })),
        description: "Materials and labour by month",
        height: 240,
        id: "monthly-spending",
        series: ["materials", "labour"],
        spec: ChartSpec.Bar({ layout: "vertical", stacked: true }),
        title: "Spending",
      },
    }),
    Card(h, { size: "list" }).children(
      TableContainer(h).children(
        Table(h).children(
          TableCaption(h, { variant: "hidden" }).children(
            "Materials and labour by month"
          ),
          TableHeader(h).children(
            TableRow(h).children(
              TableHead(h).children("Month"),
              TableHead(h).children("Materials"),
              TableHead(h).children("Labour"),
              TableHead(h).children("Total")
            )
          ),
          TableBody(h).children(
            Arr.map(rows, (row) =>
              TableRow(h)
                .key(row.month)
                .children(
                  TableCell(h).children(formatMonth(row.month)),
                  TableCell(h).children(formatIdr(row.materials)),
                  TableCell(h).children(formatIdr(row.labour)),
                  TableCell(h).children(formatIdr(row.materials + row.labour))
                )
            )
          )
        )
      )
    )
  );
};

const supplierReport = (
  h: Html.H<MoneyReportsMessage>,
  summary: MoneySummary
) => {
  const rows = Arr.sort(summary.bySupplier, supplierOrder);

  if (rows.length === 0) {
    return h.p
      .class("m-0 text-sm text-muted-foreground")
      .children(
        "No spending yet. Approved invoices will show here by supplier."
      );
  }

  return h.div.class("flex min-w-0 flex-col gap-4").children(
    Chart(h, {
      key: "suppliers-chart",
      props: {
        categoryKey: "supplier",
        config: supplierConfig,
        data: rows,
        description: "Approved spending by supplier",
        height: 240,
        id: "supplier-spending",
        series: ["amount"],
        spec: ChartSpec.Bar({ layout: "vertical", stacked: false }),
        title: "By supplier",
      },
    }),
    Card(h, { size: "list" }).children(
      TableContainer(h).children(
        Table(h).children(
          TableCaption(h, { variant: "hidden" }).children(
            "Approved spending by supplier"
          ),
          TableHeader(h).children(
            TableRow(h).children(
              TableHead(h).children("Supplier"),
              TableHead(h).children("Amount")
            )
          ),
          TableBody(h).children(
            Arr.map(rows, (row) =>
              TableRow(h)
                .key(row.supplier)
                .children(
                  TableCell(h).children(row.supplier),
                  TableCell(h).children(formatIdr(row.amount))
                )
            )
          )
        )
      )
    )
  );
};

export const MoneyReportsPageNoDeps = Html.component({
  events: MoneyReportsEventsSchema,
  message: MoneyReportsMessageSchema,
  model: Schema.Struct({}),
  name: "MoneyReportsPage",
  props: Schema.Struct({
    projectId: Schema.String,
    tenantId: Schema.String,
    view: MoneyReportsViewSchema,
  }),
  queries: {
    summary: {
      args: ({ props }) => ({
        projectId: props.projectId,
        tenantId: props.tenantId,
      }),
      query: MoneySummaryQuery,
    },
  },
}).make({
  init: () => ({}),
  update: {
    RequestedHome: ($) => $.emit(MoneyReportsEventsSchema.RequestedHome()),
    Retried: ($) => $.run(RetryMoneySummary.make({})),
  },
  view(h) {
    const result = h.queries.summary;
    const { view } = h.props;
    const title = view === "monthly" ? "Monthly" : "Suppliers";

    if (isNotFoundFailure(result)) {
      return homeBody(h);
    }

    if (isForbiddenFailure(result)) {
      return forbiddenBody(h, title);
    }

    let news: PageNews | null = null;

    if (AsyncResult.isSuccess(result)) {
      news =
        view === "monthly"
          ? monthlyNews(result.value, DateTime.nowUnsafe())
          : suppliersNews(result.value);
    }

    return Page(h, { news, title }).children(
      AsyncResult.match(result, {
        onFailure: () =>
          LoadFailedCard(h, {
            buttonId: "retry-money-reports-btn",
            onRetry: MoneyReportsMessageSchema.Retried(),
            title: "Could not load the report.",
          }),
        onInitial: () => LoadingRows(h, "Loading report…"),
        onSuccess: (success) =>
          view === "monthly"
            ? monthlyReport(h, success.value)
            : supplierReport(h, success.value),
      })
    );
  },
});
