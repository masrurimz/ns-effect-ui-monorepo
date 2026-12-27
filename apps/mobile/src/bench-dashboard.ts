import { MasonHost } from "@effect/ui-nativescript";
import { Screen } from "@nativescript/core";
import type { View as NSView } from "@nativescript/core";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  VirtualList,
  VirtualListScrollTarget,
  VirtualListScrollTo,
} from "effect/ui/kit";

import { afterFrame, renderedItems, takeUntil } from "./bench-virtual-list.ts";

const CARD_COUNT = 600;

const SECTION_COUNT = 4;

const SECTION_ROWS = 150;

const GRID_TARGET = 101;

const SUMMARY_GROWTH = 200;

type Runner = NonNullable<MasonHost.MakeHostOptions["runsMounts"]>;

const DashboardRowSchema = Schema.Struct({
  header: Schema.Boolean,
  key: Schema.String,
  label: Schema.String,
});

type DashboardRow = typeof DashboardRowSchema.Type;

const dashboardRows: readonly DashboardRow[] = Array.from(
  { length: SECTION_COUNT },
  (_section, section) => [
    { header: true, key: `h${section}`, label: `Section ${section}` },
    ...Array.from({ length: SECTION_ROWS }, (_row, row) => ({
      header: false,
      key: `s${section}-${row}`,
      label: `Section ${section} row ${row}`,
    })),
  ]
).flat();

const headerIndices = Arr.flatMap(dashboardRows, (row, index) =>
  row.header ? [index] : []
);

const cardKeys = Array.from(
  { length: CARD_COUNT },
  (_card, card) => `g${card}`
);

const BenchMessage = UiSchema.TaggedEnum({
  Grew: {},
  Jumped: { key: Schema.String },
  Saw: { first: Schema.Finite, last: Schema.Finite },
});

const BenchEvents = UiSchema.TaggedEnum({
  Seen: { first: Schema.Finite, last: Schema.Finite },
});

type Seen = typeof BenchEvents.Type;

const BenchModel = Schema.Struct({
  scrollTo: VirtualListScrollTo,
  summaryHeight: Schema.Finite,
  viewportHeight: Schema.Finite,
});

const initialModel = (key: string) => ({
  scrollTo: { id: key, target: VirtualListScrollTarget.Key({ key }) },
  summaryHeight: 120,
  viewportHeight: Math.max(320, Math.round(Screen.mainScreen.heightDIPs) - 96),
});

const GridBench = Html.component({
  events: BenchEvents,
  message: BenchMessage,
  model: BenchModel,
  name: "GridBench",
}).make({
  init: () => initialModel("g0"),
  update: {
    Grew: ($) => $.model,
    Jumped: ($, { key }) =>
      $.evolve({
        scrollTo: () => ({
          id: key,
          target: VirtualListScrollTarget.Key({ key }),
        }),
      }),
    Saw: ($, { first, last }) => $.emit(BenchEvents.Seen({ first, last })),
  },
  view: (h, model) =>
    VirtualList(h, {
      onEmit: {
        Scrolled: ({ first, last }) => BenchMessage.Saw({ first, last }),
      },
      props: { itemSize: 120, keys: cardKeys, scrollTo: model.scrollTo },
      view: (virtualList) =>
        virtualList
          .viewport(
            h.div
              .class("bg-background text-foreground w-full")
              .attr(
                "style",
                `height: ${model.viewportHeight}px; overflow-y: auto`
              )
          )
          .children(
            virtualList
              .list(h.div.class("grid grid-cols-2 gap-2 p-2 w-full"))
              .children(
                Arr.map(virtualList.items, (index) =>
                  virtualList
                    .item({
                      element: h.div
                        .key(cardKeys[index] ?? `card-${index}`)
                        .class(
                          "flex flex-col gap-1 p-3 rounded-lg border border-border"
                        ),
                      index,
                    })
                    .children(
                      h.span
                        .class("text-sm font-medium")
                        .children(`Card ${index}`),
                      h.span
                        .class("text-xs text-muted-foreground")
                        .children(
                          index % 2 === 0
                            ? "Short"
                            : "Taller card body that wraps"
                        )
                    )
                )
              )
          ),
    }),
});

const DashboardBench = Html.component({
  events: BenchEvents,
  message: BenchMessage,
  model: BenchModel,
  name: "DashboardBench",
}).make({
  init: () => initialModel("h0"),
  update: {
    Grew: ($) =>
      $.evolve({ summaryHeight: (height) => height + SUMMARY_GROWTH }),
    Jumped: ($, { key }) =>
      $.evolve({
        scrollTo: () => ({
          id: key,
          target: VirtualListScrollTarget.Key({ key }),
        }),
      }),
    Saw: ($, { first, last }) => $.emit(BenchEvents.Seen({ first, last })),
  },
  view: (h, model) =>
    VirtualList(h, {
      onEmit: {
        Scrolled: ({ first, last }) => BenchMessage.Saw({ first, last }),
      },
      props: {
        itemSize: 56,
        keys: Arr.map(dashboardRows, (row) => row.key),
        scrollTo: model.scrollTo,
        sticky: headerIndices,
      },
      view: (virtualList) =>
        virtualList
          .viewport(
            h.div
              .class("bg-background text-foreground w-full")
              .attr(
                "style",
                `height: ${model.viewportHeight}px; overflow-y: auto`
              )
          )
          .children(
            h.div
              .class("flex flex-col justify-center px-4 bg-muted")
              .attr("style", `height: ${model.summaryHeight}px`)
              .children(
                h.span.class("text-lg font-semibold").children("Summary")
              ),
            virtualList.list(h.div.class("flex flex-col w-full")).children(
              Arr.map(virtualList.items, (index) => {
                const row = dashboardRows[index];

                return virtualList
                  .item({
                    element: h.div
                      .key(row?.key ?? `row-${index}`)
                      .class(
                        row?.header === true
                          ? "px-4 py-2 bg-background font-semibold border-b border-border"
                          : "px-4 py-3 border-b border-border"
                      )
                      .attr(
                        "style",
                        row?.header === true ? "position: sticky; top: 0" : ""
                      ),
                    index,
                  })
                  .children(row?.label ?? "");
              })
            )
          ),
    }),
});

export interface DashboardBenchReport {
  readonly check: (name: string, ok: boolean) => Effect.Effect<void>;
  readonly count: (metric: "M7", value: number) => Effect.Effect<void>;
}

const gridPhase = (
  container: NSView,
  runsMounts: Runner,
  report: DashboardBenchReport
): Effect.Effect<void> =>
  Effect.scoped(
    Effect.gen(function* runGrid() {
      const seen = yield* Queue.unbounded<Seen>();

      const root = yield* MasonHost.mountEffect(GridBench, {}, container, {
        host: { runsMounts },
        onEmit: (event) => {
          Queue.offerUnsafe(seen, event);
        },
      });

      yield* takeUntil(seen, () => true);
      root.send(BenchMessage.Jumped({ key: `g${GRID_TARGET}` }));

      const landed = yield* takeUntil(
        seen,
        ({ first }) => first === GRID_TARGET - 1
      );

      yield* report.check("grid-lanes", Option.isSome(landed));
      yield* afterFrame;
      yield* report.check(
        "grid-windowed",
        renderedItems(container).length <= 80
      );
    })
  );

const dashboardPhase = (
  container: NSView,
  runsMounts: Runner,
  report: DashboardBenchReport
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* runDashboard() {
    const seen = yield* Queue.unbounded<Seen>();

    const root = yield* MasonHost.mountEffect(DashboardBench, {}, container, {
      host: { runsMounts },
      onEmit: (event) => {
        Queue.offerUnsafe(seen, event);
      },
    });

    yield* takeUntil(seen, () => true);

    const target = Option.getOrElse(
      Arr.findFirstIndex(dashboardRows, (row) => row.key === "s2-100"),
      () => -1
    );

    root.send(BenchMessage.Jumped({ key: "s2-100" }));

    const landed = yield* takeUntil(seen, ({ first }) => first === target);

    yield* report.check("dashboard-jump", Option.isSome(landed));

    yield* afterFrame;
    yield* Queue.clear(seen);
    root.send(BenchMessage.Grew());

    const events: Seen[] = [];

    yield* takeUntil(
      seen,
      (event) => {
        events.push(event);

        return false;
      },
      "1500 millis"
    );

    const settled = events.at(-1);

    yield* report.count(
      "M7",
      Arr.filter(events, ({ first }) => first !== target).length
    );
    yield* report.check(
      "content-before-keeps-row",
      settled === undefined || settled.first === target
    );
    yield* afterFrame;
    yield* report.check(
      "sticky-mounted",
      Arr.some(renderedItems(container), (item) => item["data-key"] === "h2")
    );
  });

export const runDashboardBench = (
  container: NSView,
  runsMounts: Runner,
  report: DashboardBenchReport
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* dashboardBench() {
    yield* gridPhase(container, runsMounts, report);
    yield* dashboardPhase(container, runsMounts, report);
  });
