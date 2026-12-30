import type { MoneySummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Card } from "#ui/card";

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
  ForbiddenBody,
  GroupedSeparator,
  LoadFailedCard,
  LoadingRows,
  NotFoundBody,
  Page,
  RowText,
} from "../../../shared/ui/blocks/index.ts";

export const MoneySummaryMessageSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
  Retried: {},
});

export const MoneySummaryEventsSchema = UiSchema.TaggedEnum({
  RequestedHome: {},
});

export type MoneySummaryMessage = typeof MoneySummaryMessageSchema.Type;

const detailFor = (summary: MoneySummary): string =>
  summary.budget !== null && summary.budget > 0 && summary.spent > 0
    ? `${Math.round((summary.spent / summary.budget) * 100)}% of the budget`
    : "Approved invoices";

const leftDetailFor = (summary: MoneySummary): string => {
  if (summary.budget === null || summary.left === null) {
    return "No budget set yet";
  }

  if (summary.left < 0) {
    return "Over budget";
  }

  return summary.left > 0 ? "Still to spend" : "At budget";
};

const summaryRow = (
  h: Html.H<MoneySummaryMessage>,
  options: {
    readonly detail: string;
    readonly title: string;
    readonly value: string;
  }
) =>
  h.div
    .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
    .children(
      RowText(h, { detail: options.detail, title: options.title }),
      h.span
        .class("ms-auto shrink-0 text-base font-semibold text-foreground")
        .children(options.value)
    );

export const MoneySummaryPageNoDeps = Html.component({
  events: MoneySummaryEventsSchema,
  message: MoneySummaryMessageSchema,
  model: Schema.Struct({}),
  name: "MoneySummaryPage",
  props: Schema.Struct({
    projectId: Schema.String,
    tenantId: Schema.String,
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
    RequestedHome: ($) => $.emit(MoneySummaryEventsSchema.RequestedHome()),
    Retried: ($) => $.run(RetryMoneySummary.make({})),
  },
  view(h) {
    const result = h.queries.summary;

    if (isNotFoundFailure(result)) {
      return NotFoundBody(h, {
        onHome: MoneySummaryMessageSchema.RequestedHome(),
      });
    }

    if (isForbiddenFailure(result)) {
      return ForbiddenBody(h, {
        detail:
          "This project does not allow your role to see money. Ask a chair for access.",
        heading: "You cannot view money here",
        onHome: MoneySummaryMessageSchema.RequestedHome(),
        title: "Summary",
      });
    }

    const summary = AsyncResult.isSuccess(result) ? result.value : null;

    return Page(h, { eyebrow: "Money", title: "Summary" }).children(
      AsyncResult.isInitial(result) ? LoadingRows(h, "Loading summary…") : null,
      AsyncResult.isFailure(result)
        ? LoadFailedCard(h, {
            buttonId: "retry-money-summary-btn",
            onRetry: MoneySummaryMessageSchema.Retried(),
            title: "Could not load the money summary.",
          })
        : null,
      summary === null
        ? null
        : Card(h, { size: "list" }).children(
            Arr.flatMap(
              [
                {
                  detail:
                    summary.budget === null
                      ? "Set one on the project overview"
                      : "Set for this project",
                  title: "Budget",
                  value:
                    summary.budget === null
                      ? "No budget set"
                      : formatIdr(summary.budget),
                },
                {
                  detail: detailFor(summary),
                  title: "Spent",
                  value: formatIdr(summary.spent),
                },
                {
                  detail: "Waiting for a decision",
                  title: "Waiting",
                  value: formatIdr(summary.waiting),
                },
                {
                  detail: leftDetailFor(summary),
                  title: "Left",
                  value:
                    summary.left === null
                      ? "No budget set"
                      : formatIdr(summary.left),
                },
              ],
              (row, index) => [
                index === 0 ? null : GroupedSeparator(h),
                summaryRow(h, row),
              ]
            )
          )
    );
  },
});
