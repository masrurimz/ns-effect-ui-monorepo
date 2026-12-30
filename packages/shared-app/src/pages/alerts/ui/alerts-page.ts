import type { AlertItem, AlertPrefs, AlertsView } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Bell, CalendarClock, ChevronRight, Mail, ReceiptText } from "lucide";

import { Badge } from "#ui/badge";
import { Button } from "#ui/button";
import { Card } from "#ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#ui/empty";
import { Skeleton } from "#ui/skeleton";
import { Switch } from "#ui/switch";

import {
  AlertsQuery,
  RetryAlerts,
  SetAlertPrefs,
} from "../../../shared/api/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  GroupedSeparator,
  LucideIcon,
  Page,
  RowText,
} from "../../../shared/ui/blocks/index.ts";

export const AlertsPageModelSchema = Schema.Struct({
  error: Schema.String,
  notice: Schema.String,
  pendingKind: Schema.NullOr(
    Schema.Literals(["invoices", "invites", "tasksDue"])
  ),
});

export const AlertsPageMessageSchema = UiSchema.TaggedEnum({
  PrefChangeFailed: {
    kind: Schema.Literals(["invoices", "invites", "tasksDue"]),
    message: Schema.String,
  },
  PrefChangeSucceeded: {
    checked: Schema.Boolean,
    kind: Schema.Literals(["invoices", "invites", "tasksDue"]),
  },
  Retried: {},
  ToggledPref: {
    checked: Schema.Boolean,
    kind: Schema.Literals(["invoices", "invites", "tasksDue"]),
  },
});

export type AlertsPageMessage = typeof AlertsPageMessageSchema.Type;

type PrefKind = "invoices" | "invites" | "tasksDue";

const prefLabels: Readonly<Record<PrefKind, string>> = {
  invoices: "Invoices waiting",
  invites: "New invites",
  tasksDue: "Tasks due today",
};

const prefDetails: Readonly<Record<PrefKind, string>> = {
  invoices: "Invoices you may decide",
  invites: "Invites you may manage",
  tasksDue: "Due and overdue tasks",
};

const prefOrder: readonly PrefKind[] = ["tasksDue", "invites", "invoices"];

const prefKindOf = (kind: AlertItem["kind"]): PrefKind =>
  Match.value(kind).pipe(
    Match.when("task", (): PrefKind => "tasksDue"),
    Match.when("invite", (): PrefKind => "invites"),
    Match.orElse((): PrefKind => "invoices")
  );

const itemHref = (item: AlertItem): string =>
  Match.value(item.kind).pipe(
    Match.when("task", () =>
      AppRoute.TaskDetail.href({
        params: { taskId: item.id, view: "all" },
      })
    ),
    Match.when("invite", () => AppRoute.MembersInvites.href()),
    Match.orElse(() => {
      if (item.projectId === undefined) {
        return AppRoute.Projects.href();
      }

      return AppRoute.ProjectMoneyInvoices.href({
        params: { projectId: item.projectId },
      });
    })
  );

const itemIcon = (kind: AlertItem["kind"]) =>
  Match.value(kind).pipe(
    Match.when("task", () => CalendarClock),
    Match.when("invite", () => Mail),
    Match.orElse(() => ReceiptText)
  );

const AlertRow = (h: Html.H<AlertsPageMessage>, item: AlertItem) =>
  h.a
    .key(item.id)
    .attr("href", itemHref(item))
    .class(
      "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2 no-underline text-foreground"
    )
    .attr("aria-label", item.label)
    .children(
      LucideIcon(h, {
        class: "size-5 shrink-0 text-muted-foreground",
        icon: itemIcon(item.kind),
      }),
      RowText(h, {
        detail:
          item.dueAt === null
            ? null
            : DateTime.formatUtc(item.dueAt, {
                day: "numeric",
                month: "short",
                year: "numeric",
              }),
        title: item.label,
      }),
      LucideIcon(h, {
        class: "ms-auto size-5 shrink-0 text-muted-foreground",
        icon: ChevronRight,
      })
    );

const AlertsSkeleton = (h: Html.H<AlertsPageMessage>) =>
  Card(h, { size: "list" }).children(
    Arr.map(Arr.make(3), () =>
      h.div
        .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
        .children(
          Skeleton(h, { class: "h-5 w-40" }),
          Skeleton(h, { class: "ms-auto h-6 w-11", shape: "circle" })
        )
    )
  );

export const AlertsPageNoDeps = Html.component({
  message: AlertsPageMessageSchema,
  model: AlertsPageModelSchema,
  name: "AlertsPage",
  props: Schema.Struct({ tenantId: Schema.String }),
  queries: {
    alerts: {
      args: ({ props }) => ({
        tenantId: props.tenantId,
      }),
      dropPrevious: true,
      query: AlertsQuery,
    },
  },
  restore: (model) => ({ ...model, pendingKind: null }),
}).make({
  init: () => ({
    error: "",
    notice: "",
    pendingKind: null,
  }),
  update: {
    PrefChangeFailed: ($, { message }) =>
      $.evolve({
        error: message,
        pendingKind: null,
      }),
    PrefChangeSucceeded: ($, { checked, kind }) =>
      $.evolve({
        error: "",
        notice: `${prefLabels[kind]} ${checked ? "on" : "off"}.`,
        pendingKind: null,
      }),
    Retried: ($) => $.run(RetryAlerts.make().pipe(Command.asNoop)),
    ToggledPref: ($, { checked, kind }) => {
      if ($.model.pendingKind !== null) {
        return $.model;
      }

      const run = (patch: {
        readonly invoices?: boolean;
        readonly invites?: boolean;
        readonly tasksDue?: boolean;
      }) =>
        $.evolve({ error: "", pendingKind: kind }).run(
          SetAlertPrefs.make(patch).pipe(
            Command.match({
              onFailure: (error) =>
                AlertsPageMessageSchema.PrefChangeFailed({
                  kind,
                  message: Match.value(error).pipe(
                    Match.tag("Forbidden", (refusal) => refusal.message),
                    Match.orElse(() => "Could not save alerts. Try again.")
                  ),
                }),
              onSuccess: () =>
                AlertsPageMessageSchema.PrefChangeSucceeded({
                  checked,
                  kind,
                }),
            }),
            Command.afterRefetch("5 seconds")
          )
        );

      return Match.value(kind).pipe(
        Match.when("tasksDue", () => run({ tasksDue: checked })),
        Match.when("invites", () => run({ invites: checked })),
        Match.orElse(() => run({ invoices: checked }))
      );
    },
  },
  view(h, model) {
    const result = h.queries.alerts;
    const loaded = AsyncResult.isSuccess(result);
    const view: AlertsView | null = loaded ? result.value : null;
    const prefs: AlertPrefs | null = view?.prefs ?? null;

    const items =
      view === null
        ? []
        : Arr.filter(view.items, (item) => view.prefs[prefKindOf(item.kind)]);

    const totalCount =
      view === null
        ? 0
        : view.counts.openTasks + view.counts.invites + view.counts.invoices;

    return Page(h, { title: "Alerts" }).children(
      AsyncResult.isInitial(result) ? AlertsSkeleton(h) : null,
      AsyncResult.isFailure(result)
        ? Card(h, { size: "list" }).children(
            h.div
              .class(
                "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
              )
              .children(
                RowText(h, {
                  detail: "Try again in a moment.",
                  title: "Could not load alerts.",
                }),
                Button(h, {
                  onPress: AlertsPageMessageSchema.Retried(),
                  size: "touch",
                  variant: "secondary",
                })
                  .id("retry-alerts-btn")
                  .children("Retry")
              )
          )
        : null,
      loaded && prefs !== null
        ? Card(h, { size: "list" }).children(
            Arr.flatMap(prefOrder, (kind, index) => [
              index === 0 ? null : GroupedSeparator(h),
              h.div
                .class(
                  "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
                )
                .children(
                  RowText(h, {
                    detail: prefDetails[kind],
                    title: prefLabels[kind],
                  }),
                  h.div.class("flex min-h-11 shrink-0 items-center").children(
                    Switch(h, {
                      onToggle: ({ checked }) =>
                        AlertsPageMessageSchema.ToggledPref({
                          checked,
                          kind,
                        }),
                      props: {
                        checked: prefs[kind],
                        disabled: model.pendingKind !== null,
                        name: `alert-pref-${kind}`,
                      },
                    })
                      .id(`switch-alert-${kind}`)
                      .attr("aria-label", prefLabels[kind])
                  )
                ),
            ])
          )
        : null,
      loaded && prefs !== null
        ? h.div.class("flex min-w-0 flex-col gap-5.5").children(
            Arr.map(prefOrder, (kind) => {
              const kindItems = Arr.filter(
                items,
                (item) => prefKindOf(item.kind) === kind
              );

              return kindItems.length === 0
                ? null
                : h.section.children(
                    h.h2
                      .class(
                        "m-0 mb-2 flex items-baseline gap-2 text-base font-semibold text-foreground"
                      )
                      .children(
                        prefLabels[kind],
                        Badge(h, { variant: "secondary" }).children(
                          `${kindItems.length}`
                        )
                      ),
                    Card(h, { size: "list" }).children(
                      Arr.flatMap(kindItems, (item, itemIndex) => [
                        itemIndex === 0 ? null : GroupedSeparator(h),
                        AlertRow(h, item),
                      ])
                    )
                  );
            })
          )
        : null,
      loaded && prefs !== null && totalCount === 0
        ? Empty(h, { variant: "outline" }).children(
            EmptyHeader(h).children(
              EmptyMedia(h, { variant: "icon" }).children(
                LucideIcon(h, { class: "size-5 shrink-0", icon: Bell })
              ),
              EmptyTitle(h).children("No alerts"),
              EmptyDescription(h).children(
                "Due tasks, invites and invoices you may decide will appear here."
              )
            )
          )
        : null,
      h.p
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive")
        .children(model.error === "" ? null : model.error),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground")
        .children(model.notice === "" ? null : model.notice)
    );
  },
});
