import type { MasonHost } from "@effect/ui-nativescript";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import * as Virtualizer from "effect/ui/Virtualizer";

import { beforeNextDraw } from "./layout-pass.ts";
import type { NativeLayoutView } from "./layout-pass.ts";

type Runner = Exclude<
  NonNullable<MasonHost.MakeHostOptions["runsMounts"]>,
  boolean
>;

type RunnerParameters = Parameters<Runner>;

interface Args {
  readonly id: string;
  readonly epoch: number;
  readonly measure: boolean;
  readonly inset: number;
  readonly threshold: number | null;
  readonly request: Virtualizer.ScrollRequest | null;
  readonly fresh: Virtualizer.ScrollTo | null;
  readonly waiting: boolean;
  readonly horizontal: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface View {
  readonly android?: NativeLayoutView;
  readonly parent: View | null;
  readonly style: { readonly overflowY?: string; readonly overflowX?: string };
  readonly cssType?: string;
  readonly "data-index"?: string;
  readonly "data-key"?: string;
  readonly "data-virtual-list-item"?: string;
  readonly "data-virtual-list-viewport"?: string;
  readonly isLayoutValid?: boolean;
  readonly scrollTop: number;
  readonly scrollLeft: number;
  readonly scrollHeight: number;
  readonly scrollWidth: number;
  readonly clientHeight: number;
  readonly clientWidth: number;
  eachChild: (callback: (child: View) => boolean) => void;
  getActualSize: () => { width: number; height: number };
  getLocationRelativeTo: (view: View) => Point | undefined;
  on: (event: string, callback: () => void) => void;
  off: (event: string, callback: () => void) => void;
  addEventListener: (event: string, callback: () => void) => void;
  removeEventListener: (event: string, callback: () => void) => void;
  scrollTo: (options: {
    top?: number;
    left?: number;
    behavior: "instant";
  }) => void;
}

export const trackVirtualList = (
  hostMount: RunnerParameters[0],
  send: RunnerParameters[1],
  changes: RunnerParameters[2]
): Effect.Effect<void> => {
  const run = Effect.gen(function* run() {
    const services = yield* Effect.context<Scope.Scope>();

    // SAFETY: this runner only intercepts TrackVirtualList, whose args the kit issued for this node
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- private kit mount arguments at the host boundary
    let args = hostMount.mount.args as Args;

    const nodeCandidate: unknown = hostMount.node;

    // SAFETY: the kit mount is issued on the Mason list view node
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Mason view at the host boundary
    const list = nodeCandidate as View;

    let viewport: View | null = list;

    while (viewport !== null) {
      const overflow = args.horizontal
        ? viewport.style.overflowX
        : viewport.style.overflowY;

      if (
        viewport["data-virtual-list-viewport"] === args.id ||
        overflow === "auto" ||
        overflow === "scroll" ||
        (viewport.cssType !== undefined &&
          Str.toLowerCase(viewport.cssType) === "scroll")
      ) {
        break;
      }

      viewport = viewport.parent;
    }

    if (viewport === null) {
      return;
    }

    const scroller = viewport;

    let expected: number | null = null;

    let scrolling = false;

    let scheduled = false;

    let disposed = false;

    let applied: Virtualizer.ScrollTo | null = null;

    let pinned: Virtualizer.ScrollRequest | null = null;

    let gap = Infinity;

    let anchor: {
      key: string | null;
      index: number;
      top: number;
      placed: number;
    } | null = null;

    let signature = "";

    const watched = new Set<View>();

    let lastRendered = "";

    let moved = false;

    let lastReport = "";

    const laidOut = (node: View) => {
      const { height: tall, width: wide } = node.getActualSize();

      return tall > 0 || wide > 0;
    };

    const emit = (message: Virtualizer.Message) => {
      Effect.runSyncWith(services)(send(message));
    };

    const schedule = () => {
      if (!scheduled) {
        scheduled = true;

        if (scroller.android?.isInLayout() === true) {
          beforeNextDraw(scroller.android, sync);
        } else {
          queueMicrotask(sync);
        }
      }
    };

    const children = (node: View) => {
      const result: View[] = [];

      node.eachChild((child) => {
        result.push(child);

        return true;
      });

      return result;
    };

    const axis = (point: Point) => (args.horizontal ? point.x : point.y);

    const position = (node: View, relative: View) =>
      axis(node.getLocationRelativeTo(relative) ?? { x: 0, y: 0 });

    const size = (node: View) =>
      args.horizontal
        ? node.getActualSize().width
        : node.getActualSize().height;

    const offset = () =>
      args.horizontal ? scroller.scrollLeft : scroller.scrollTop;

    const height = () =>
      args.horizontal ? scroller.clientWidth : scroller.clientHeight;

    const length = () =>
      args.horizontal ? scroller.scrollWidth : scroller.scrollHeight;

    const ref = (node: View) => ({
      index: Number(node["data-index"]),
      key: node["data-key"] ?? null,
    });

    const mounted = () => {
      const result: View[] = [];

      const visit = (node: View) => {
        for (const child of children(node)) {
          if (child["data-virtual-list-item"] === args.id) {
            result.push(child);
          } else {
            visit(child);
          }
        }
      };

      visit(list);

      return result;
    };

    const items = () =>
      Arr.filter(mounted(), (item) => {
        const point = item.getLocationRelativeTo(list);

        return (
          point !== undefined && (ref(item).index === 0 || axis(point) > 0.5)
        );
      });

    const targets = (request: Virtualizer.ScrollRequest) => {
      const { target } = request.scrollTo;
      const key = Predicate.isTagged(target, "Key") ? target.key : null;

      return (node: View) =>
        key === null
          ? ref(node).index === request.index
          : ref(node).key === key;
    };

    const placement = () =>
      list === scroller ? -offset() : position(list, scroller);

    const start = () => -placement() - args.inset;

    const toEnd = () => {
      if (list === scroller) {
        return length() - offset() - height();
      }

      return position(list, scroller) + size(list) - height();
    };

    const anchorAt = () => {
      const current = start();

      for (const item of items()) {
        const top = position(item, list) - args.inset;

        if (top > current + 0.5) {
          return null;
        }

        if (top + size(item) > current + 0.5) {
          return { ...ref(item), offset: current - top };
        }
      }

      return null;
    };

    const capture = () => {
      anchor = null;

      for (const item of items()) {
        const top = position(item, scroller);

        if (anchor !== null && top > 0.5) {
          return;
        }

        if (top + size(item) > 0.5) {
          anchor = { ...ref(item), placed: placement(), top };
        }
      }
    };

    const move = (delta: number) => {
      if (Math.abs(delta) < 0.5) {
        return;
      }

      const target = Math.min(
        Math.max(offset() + delta, 0),
        Math.max(0, length() - height())
      );

      moved ||= Math.abs(target - offset()) >= 0.5;
      expected = target;

      scroller.scrollTo(
        args.horizontal
          ? { behavior: "instant", left: target }
          : { behavior: "instant", top: target }
      );
    };

    const report = (scrolled: Virtualizer.ScrollTo | null) => {
      if (
        list.getActualSize().width === 0 &&
        list.getActualSize().height === 0
      ) {
        return;
      }

      const current = start();

      const viewHeight = height();

      const total =
        list === scroller ? length() - args.inset : size(list) - args.inset;

      const atStart = current <= Virtualizer.edgeThreshold;

      const distance = toEnd();

      gap = Math.min(gap, distance);

      const atEnd = distance <= (args.threshold ?? Virtualizer.edgeThreshold);

      const overflowing =
        scroller.scrollHeight > scroller.clientHeight ||
        scroller.scrollWidth > scroller.clientWidth;

      const item = anchorAt();

      const reported = Option.getOrElse(
        Schema.encodeOption(Schema.fromJsonString(Schema.Unknown))([
          item,
          atEnd,
          atStart,
          viewHeight,
          total,
          overflowing,
          current,
          scrolling,
        ]),
        () => ""
      );

      if (scrolled === null && reported === lastReport) {
        return;
      }

      lastReport = reported;

      emit(
        Virtualizer.Message.MovedViewport({
          anchor: item,
          atEnd,
          atStart,
          height: viewHeight,
          length: total,
          overflowing,
          scrolled,
          start: current,
        })
      );

      emit(
        Virtualizer.Message.ScrolledViewport({
          anchor: item,
          height: viewHeight,
          length: total,
          offset: current,
          scrolling,
        })
      );
    };

    const go = (request: Virtualizer.ScrollRequest): boolean => {
      if (request.index !== null) {
        const item = Option.getOrUndefined(
          Arr.findFirst(items(), targets(request))
        );

        if (item === undefined || !laidOut(item)) {
          return false;
        }

        const top = position(item, scroller) + (request.offset ?? 0);

        move(
          Virtualizer.alignedStart(
            top,
            top + size(item),
            0,
            height(),
            request.scrollTo.align ?? "start"
          )
        );
      } else if (request.offset === null) {
        move(toEnd());
      } else {
        move(placement() + args.inset + request.offset);
      }

      return true;
    };

    const watchRendered = (rendered: readonly View[]) => {
      const next = new Set<View>([list, scroller, ...rendered]);

      for (
        let child: View = list;
        child.parent !== null && child !== scroller;
        child = child.parent
      ) {
        for (const sibling of children(child.parent)) {
          if (sibling === child) {
            break;
          }

          next.add(sibling);
        }
      }

      for (const node of watched) {
        if (!next.has(node)) {
          node.off("layoutChanged", schedule);
          watched.delete(node);
        }
      }

      for (const node of next) {
        if (!watched.has(node)) {
          node.on("layoutChanged", schedule);
          watched.add(node);
        }
      }
    };

    const keepPosition = (rendered: readonly View[]): boolean => {
      if (pinned !== null) {
        return go(pinned);
      }

      if (
        args.threshold !== null &&
        gap <= args.threshold &&
        toEnd() > (gap >= 0.5 ? gap + 0.5 : -0.5)
      ) {
        move(toEnd());
        gap = Infinity;

        return true;
      }

      if (anchor === null) {
        return true;
      }

      const current = anchor;

      const item = Option.getOrUndefined(
        Arr.findFirst(rendered, (node) =>
          current.key === null
            ? ref(node).index === current.index
            : ref(node).key === current.key
        )
      );

      if (item !== undefined) {
        const shift = position(item, scroller) - current.top;

        move(
          current.placed < -0.5 ? shift : shift - (placement() - current.placed)
        );
      }

      return true;
    };

    const measureRendered = (rendered: readonly View[]) => {
      if (!args.measure || !laidOut(list) || !Arr.every(rendered, laidOut)) {
        return;
      }

      const measured = Arr.map(rendered, (item) => {
        const point = item.getLocationRelativeTo(list) ?? { x: 0, y: 0 };

        return {
          ...ref(item),
          left: args.horizontal ? point.y : point.x,
          size: size(item),
          top: axis(point) - args.inset,
        };
      });

      const width = args.horizontal
        ? list.getActualSize().height
        : list.getActualSize().width;

      const nextSignature = `${args.epoch}:${width}:${Arr.join(
        Arr.map(
          measured,
          (item) =>
            `${item.key ?? item.index}:${item.size}:${item.top}:${item.left}`
        ),
        "|"
      )}`;

      if (signature !== nextSignature) {
        signature = nextSignature;
        emit(
          Virtualizer.Message.MeasuredItems({
            epoch: args.epoch,
            items: measured,
            width,
          })
        );
      }
    };

    const follow = (rendered: readonly View[]): boolean | undefined => {
      if (
        args.request !== null &&
        (applied === null ||
          !Virtualizer.sameScrollTo(applied, args.request.scrollTo))
      ) {
        applied = args.request.scrollTo;
        pinned = args.request;

        const placed = go(args.request);

        capture();
        report(args.request.scrollTo);

        return placed;
      }

      const placed = keepPosition(rendered);

      if (!placed && pinned !== null && Arr.some(mounted(), targets(pinned))) {
        return undefined;
      }

      if (!placed && args.request === null) {
        pinned = null;
      }

      capture();

      if (!moved) {
        report(null);
      }

      return placed;
    };

    const sync = () => {
      scheduled = false;

      if (disposed) {
        return;
      }

      if (scroller.isLayoutValid === false || list.isLayoutValid === false) {
        globalThis.requestAnimationFrame?.(schedule);

        return;
      }

      const rendered = items();

      watchRendered(rendered);

      if (
        args.fresh !== null &&
        (args.request === null ||
          !Virtualizer.sameScrollTo(args.request.scrollTo, args.fresh))
      ) {
        emit(Virtualizer.Message.RequestedScroll({ scrollTo: args.fresh }));
      }

      if (args.request === null) {
        applied = null;
      }

      moved = false;

      const placed = follow(rendered);

      if (placed === undefined) {
        globalThis.requestAnimationFrame?.(schedule);

        return;
      }

      measureRendered(rendered);

      const renderedKeys = Arr.join(
        Arr.map(
          rendered,
          (node) => node["data-key"] ?? node["data-index"] ?? ""
        ),
        "|"
      );

      if (
        (!placed && pinned !== null) ||
        moved ||
        renderedKeys !== lastRendered
      ) {
        lastRendered = renderedKeys;
        globalThis.requestAnimationFrame?.(schedule);
      }
    };

    const onScroll = () => {
      const user = expected === null || !Virtualizer.same(offset(), expected);

      expected = null;

      if (user) {
        pinned = null;

        if (args.waiting) {
          emit(Virtualizer.Message.ScrolledByUser());
        }
      }

      scrolling = true;
      gap = Infinity;
      capture();
      report(null);
      schedule();
    };

    const onEnd = () => {
      scrolling = false;
      report(null);
    };

    scroller.addEventListener("scroll", onScroll);

    scroller.addEventListener("scrollend", onEnd);

    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        disposed = true;

        scroller.removeEventListener("scroll", onScroll);

        scroller.removeEventListener("scrollend", onEnd);

        for (const node of watched) {
          node.off("layoutChanged", schedule);
        }
      })
    );

    schedule();

    yield* Stream.runForEach(changes, (next) =>
      Effect.sync(() => {
        // SAFETY: change values use the intercepted mount's argument schema
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- private kit mount arguments at the host boundary
        args = next as Args;
        schedule();
      })
    ).pipe(Effect.forkScoped);
  });

  const runCandidate: unknown = run;

  // SAFETY: mountRun forks this effect with Scope in its context
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- host boundary runner contract
  return runCandidate as Effect.Effect<void>;
};
