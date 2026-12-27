import { MasonHost } from "@effect/ui-nativescript";
import { Screen } from "@nativescript/core";
import type { View as NSView } from "@nativescript/core";
import * as Arr from "effect/Array";
import type * as Duration from "effect/Duration";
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

const ROW_COUNT = 1000;

const PREPEND_COUNT = 20;

const JUMP_COUNT = 20;

const MAX_RENDERED = 60;

const RowSchema = Schema.Struct({
  body: Schema.String,
  id: Schema.String,
  label: Schema.String,
});

type Row = typeof RowSchema.Type;

const makeRows = (prefix: string, title: string, length: number): Row[] =>
  Array.from({ length }, (_row, index) => ({
    body: Arr.join(
      Array.from(
        { length: (index % 3) + 1 },
        (_line, line) => `${title} ${index} detail line ${line + 1}`
      ),
      " · "
    ),
    id: `${prefix}${index}`,
    label: `${title} ${index}`,
  }));

const initialRows = makeRows("r", "Row", ROW_COUNT);

const prependedRows = makeRows("p", "Earlier", PREPEND_COUNT);

const VirtualListBenchMessage = UiSchema.TaggedEnum({
  Jumped: { index: Schema.Finite },
  Prepended: {},
  Saw: { first: Schema.Finite, last: Schema.Finite },
});

const VirtualListBenchEvents = UiSchema.TaggedEnum({
  Seen: { first: Schema.Finite, last: Schema.Finite },
});

type Seen = typeof VirtualListBenchEvents.Type;

const VirtualListBenchModel = Schema.Struct({
  rows: Schema.Array(RowSchema),
  scrollTo: VirtualListScrollTo,
  viewportHeight: Schema.Finite,
});

const VirtualListBench = Html.component({
  events: VirtualListBenchEvents,
  message: VirtualListBenchMessage,
  model: VirtualListBenchModel,
  name: "VirtualListBench",
}).make({
  init: () => ({
    rows: initialRows,
    scrollTo: {
      id: 0,
      target: VirtualListScrollTarget.Key({ key: "r0" }),
    },
    viewportHeight: Math.max(
      320,
      Math.round(Screen.mainScreen.heightDIPs) - 96
    ),
  }),
  update: {
    Jumped: ($, { index }) =>
      $.evolve({
        scrollTo: () => ({
          id: index,
          target: VirtualListScrollTarget.Key({ key: `r${index}` }),
        }),
      }),
    Prepended: ($) => $.evolve({ rows: (rows) => [...prependedRows, ...rows] }),
    Saw: ($, { first, last }) =>
      $.emit(VirtualListBenchEvents.Seen({ first, last })),
  },
  view: (h, model) =>
    VirtualList(h, {
      onEmit: {
        Scrolled: ({ first, last }) =>
          VirtualListBenchMessage.Saw({ first, last }),
      },
      props: {
        itemSize: 72,
        keys: Arr.map(model.rows, (row) => row.id),
        scrollTo: model.scrollTo,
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
            virtualList.list(h.div.class("flex flex-col w-full")).children(
              Arr.map(virtualList.items, (index) => {
                const row = model.rows[index];

                return virtualList
                  .item({
                    element: h.div
                      .key(row?.id ?? `missing-${index}`)
                      .class(
                        "flex flex-col gap-1 px-4 py-3 border-b border-border"
                      ),
                    index,
                  })
                  .children(
                    h.span
                      .class("text-sm font-medium")
                      .children(row?.label ?? ""),
                    h.span
                      .class("text-xs text-muted-foreground")
                      .children(row?.body ?? "")
                  );
              })
            )
          ),
    }),
});

export interface ItemView {
  readonly eachChildView?: (callback: (child: ItemView) => boolean) => void;
  readonly "data-index"?: unknown;
  readonly "data-key"?: unknown;
}

const descendants = (view: ItemView): ItemView[] => {
  const found: ItemView[] = [view];

  view.eachChildView?.((child) => {
    found.push(...descendants(child));

    return true;
  });

  return found;
};

export const renderedItems = (view: ItemView): ItemView[] =>
  Arr.filter(descendants(view), (item) => item["data-index"] !== undefined);

export const afterFrame: Effect.Effect<void> = Effect.callback((resume) => {
  if (globalThis.requestAnimationFrame === undefined) {
    resume(Effect.sleep("1 millis"));
  } else {
    requestAnimationFrame(() => {
      resume(Effect.void);
    });
  }
});

export interface VirtualListBenchReport {
  readonly check: (name: string, ok: boolean) => Effect.Effect<void>;
  readonly count: (metric: "M6", value: number) => Effect.Effect<void>;
  readonly time: (
    metric: "M2k" | "M4",
    value: number,
    run: number
  ) => Effect.Effect<void>;
}

export const takeUntil = <A>(
  queue: Queue.Dequeue<A>,
  predicate: (value: A) => boolean,
  timeout: Duration.Input = "3 seconds"
): Effect.Effect<Option.Option<A>> => {
  const loop: Effect.Effect<A> = Effect.filterOrElse(
    Queue.take(queue),
    predicate,
    () => loop
  );

  return Effect.timeoutOption(loop, timeout);
};

export const runVirtualListBench = (
  container: NSView,
  runsMounts: NonNullable<MasonHost.MakeHostOptions["runsMounts"]>,
  report: VirtualListBenchReport
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* virtualListBench() {
    const seen = yield* Queue.unbounded<Seen>();
    const start = performance.now();

    const root = yield* MasonHost.mountEffect(VirtualListBench, {}, container, {
      host: { runsMounts },
      onEmit: (event) => {
        Queue.offerUnsafe(seen, event);
      },
    });

    yield* afterFrame;
    yield* report.time("M2k", performance.now() - start, 1);

    const settled = yield* takeUntil(seen, () => true);

    yield* report.check("first-window", Option.isSome(settled));

    let maxRendered = renderedItems(container).length;
    let lastFirst = 0;

    for (let run = 1; run <= JUMP_COUNT; run += 1) {
      const target = run * 47;
      const sent = performance.now();

      root.send(VirtualListBenchMessage.Jumped({ index: target }));

      const landed = yield* takeUntil(seen, ({ first }) => first === target);

      yield* report.check(`jump-${target}`, Option.isSome(landed));

      if (Option.isSome(landed)) {
        yield* report.time("M4", performance.now() - sent, run);
        lastFirst = landed.value.first;
      }

      yield* afterFrame;
      maxRendered = Math.max(maxRendered, renderedItems(container).length);
    }

    root.send(VirtualListBenchMessage.Prepended());

    const kept = yield* takeUntil(
      seen,
      ({ first }) => first === lastFirst + PREPEND_COUNT
    );

    yield* report.check("prepend-keeps-row", Option.isSome(kept));
    yield* report.count("M6", maxRendered);
    yield* report.check("windowed", maxRendered <= MAX_RENDERED);
  });
