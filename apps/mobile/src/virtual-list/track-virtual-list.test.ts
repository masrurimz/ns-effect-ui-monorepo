import type { MasonHost } from "@effect/ui-nativescript";
import * as MasonHostNs from "@effect/ui-nativescript/MasonHost";
import { TestMasonView } from "@effect/ui-nativescript/testing";
import { describe, it } from "@effect/vitest";
import type { View as NSView } from "@nativescript/core";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { TestClock } from "effect/testing";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { VirtualList } from "effect/ui/kit";
import * as Virtualizer from "effect/ui/Virtualizer";
import { expect, vi } from "vitest";

import type { NativeLayoutView } from "./layout-pass.ts";
import { withVirtualListMounts } from "./virtual-list-mounts.ts";

type MountRunner = Exclude<
  NonNullable<MasonHost.MakeHostOptions["runsMounts"]>,
  boolean
>;

interface Fake extends TestMasonView.TestMasonView {
  android?: NativeLayoutView;
  parent: Fake | null;
  scrollTop: number;
  scrollLeft: number;
  clientHeight: number;
  clientWidth: number;
  scrollHeight: number;
  scrollWidth: number;
  eachChild: (callback: (child: Fake) => boolean) => void;
  getActualSize: () => { width: number; height: number };
  getLocationRelativeTo: (other: Fake) => { x: number; y: number };
  addEventListener: (event: string, listener: () => void) => void;
  removeEventListener: (event: string, listener: () => void) => void;
  scrollTo: (options: {
    top?: number;
    left?: number;
    behavior?: string;
  }) => void;
}

const scrollState = new WeakMap<object, { left: number; top: number }>();

const stateOf = (view: Fake) => {
  let state = scrollState.get(view);

  if (state === undefined) {
    state = { left: 0, top: 0 };
    scrollState.set(view, state);
  }

  return state;
};

const isFake = (value: unknown): value is Fake =>
  Predicate.isObject(value) && "nativeChildren" in value;

const viewChildren = (view: Fake): Fake[] =>
  Arr.filter(view.nativeChildren, isFake);

const parentOf = (view: Fake): Fake | null =>
  isFake(view.parent) ? view.parent : null;

const styleOf = (view: Fake): Record<string, string | number> => {
  const styleCandidate: unknown = view.style;

  // SAFETY: fake views only ever store string or number style values
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test fake style bag
  return styleCandidate as Record<string, string | number>;
};

const styleNum = (view: Fake, ...keys: string[]): number | undefined => {
  const style = styleOf(view);

  for (const key of keys) {
    const value = style[key];

    if (Predicate.isNumber(value)) {
      return value;
    }

    if (Predicate.isString(value)) {
      const parsed = Option.getOrUndefined(Num.parse(value));

      if (parsed !== undefined) {
        return parsed;
      }
    }
  }

  return undefined;
};

const padTop = (view: Fake) =>
  styleNum(view, "paddingBlockStart", "paddingTop", "padding") ?? 0;

const padBottom = (view: Fake) =>
  styleNum(view, "paddingBlockEnd", "paddingBottom", "padding") ?? 0;

const padLeft = (view: Fake) =>
  styleNum(view, "paddingInlineStart", "paddingLeft", "padding") ?? 0;

const marginTop = (view: Fake) =>
  styleNum(view, "marginBlockStart", "marginTop") ?? 0;

const isItem = (view: Fake) => view["data-virtual-list-item"] !== undefined;

const isScroller = (view: Fake) => {
  const overflow = styleOf(view).overflowY ?? styleOf(view).overflowX;

  return (
    overflow === "auto" || overflow === "scroll" || view.cssType === "scroll"
  );
};

const heightOf = (view: Fake): number => {
  const explicit = styleNum(view, "height");

  if (isItem(view)) {
    return explicit ?? 40;
  }

  if (isScroller(view)) {
    return explicit ?? 400;
  }

  if (explicit !== undefined) {
    return explicit;
  }

  let total = padTop(view) + padBottom(view);

  for (const child of viewChildren(view)) {
    total += marginTop(child) + heightOf(child);
  }

  return total;
};

const widthOf = (view: Fake): number => {
  const explicit = styleNum(view, "width");

  if (explicit !== undefined) {
    return explicit;
  }

  const parent = parentOf(view);

  return parent === null ? 360 : widthOf(parent);
};

const docTop = (view: Fake): number => {
  const parent = parentOf(view);

  if (parent === null) {
    return 0;
  }

  let top = docTop(parent) + padTop(parent) + marginTop(view);

  for (const sibling of viewChildren(parent)) {
    if (sibling === view) {
      break;
    }

    top += marginTop(sibling) + heightOf(sibling);
  }

  return top;
};

const docLeft = (view: Fake): number => {
  const parent = parentOf(view);

  return parent === null ? 0 : docLeft(parent) + padLeft(parent);
};

const bottomOf = (view: Fake): number => {
  let bottom = docTop(view) + heightOf(view);

  for (const child of viewChildren(view)) {
    bottom = Math.max(bottom, bottomOf(child));
  }

  return bottom;
};

const scrollHeightOf = (view: Fake) =>
  Math.max(heightOf(view), bottomOf(view) - docTop(view));

const setScroll = (view: Fake, top: number) => {
  const state = stateOf(view);

  const maxTop = Math.max(0, scrollHeightOf(view) - heightOf(view));

  state.top = Num.clamp(top, { maximum: maxTop, minimum: 0 });

  view.emit("scroll", { left: state.left, top: state.top });

  view.emit("scrollend", { left: state.left, top: state.top });
};

const makeFake = (tag: string): Fake => {
  const candidate: unknown = TestMasonView.make(tag);

  // SAFETY: augmenting the host's fake view with layout reads
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test fake views
  const view = candidate as Fake;

  view.parent = null;

  const insertBefore = view.insertBefore.bind(view);

  const addChild = view.addChild.bind(view);

  const removeChild = view.removeChild.bind(view);

  view.insertBefore = (child, ref) => {
    insertBefore(child, ref);

    if (isFake(child)) {
      child.parent = view;
    }
  };

  view.addChild = (child) => {
    addChild(child);

    if (isFake(child)) {
      child.parent = view;
    }
  };

  view.removeChild = (child) => {
    removeChild(child);

    if (isFake(child) && child.parent === view) {
      child.parent = null;
    }
  };

  view.eachChild = (visitor) => {
    for (const child of viewChildren(view)) {
      if (!visitor(child)) {
        break;
      }
    }
  };

  view.getActualSize = () => ({ height: heightOf(view), width: widthOf(view) });

  view.getLocationRelativeTo = (relative) => {
    let x = docLeft(view) - docLeft(relative);

    let y = docTop(view) - docTop(relative);

    if (isScroller(relative) && relative !== view) {
      const state = stateOf(relative);

      y -= state.top;
      x -= state.left;
    }

    return { x, y };
  };

  view.addEventListener = (event, listener) => {
    view.on(event, listener);
  };

  view.removeEventListener = (event, listener) => {
    view.off(event, listener);
  };

  view.scrollTo = (options) => {
    setScroll(view, options.top ?? stateOf(view).top);
  };

  Object.defineProperties(view, {
    clientHeight: { get: () => heightOf(view) },
    clientWidth: { get: () => widthOf(view) },
    scrollHeight: { get: () => scrollHeightOf(view) },
    scrollLeft: {
      get: () => stateOf(view).left,
    },
    scrollTop: {
      get: () => stateOf(view).top,
      set: (value: number) => {
        setScroll(view, value);
      },
    },
    scrollWidth: { get: () => widthOf(view) },
  });

  return view;
};

const walk = (view: Fake): Fake[] => [
  view,
  ...Arr.flatMap(viewChildren(view), walk),
];

const itemsOf = (root: Fake) => Arr.filter(walk(root), isItem);

const indicesOf = (root: Fake) =>
  Arr.map(itemsOf(root), (view) => Number(view["data-index"]));

const byKey = (root: Fake, key: string) =>
  Option.getOrUndefined(
    Arr.findFirst(walk(root), (view) => view["data-key"] === key)
  );

const viewportOf = (root: Fake) =>
  Option.getOrUndefined(
    Arr.findFirst(
      walk(root),
      (view) =>
        view !== root && view["data-virtual-list-viewport"] !== undefined
    )
  ) ??
  Option.getOrUndefined(
    Arr.findFirst(walk(root), (view) => view !== root && isScroller(view))
  );

const must = <T>(value: T | undefined): T => {
  if (value === undefined) {
    throw new Error("missing fake view");
  }

  return value;
};

const emitLayout = (root: Fake) => {
  for (const view of walk(root)) {
    view.emit("layoutChanged");
  }
};

const waitForCondition = (root: Fake, check: () => boolean) =>
  Effect.gen(function* poll() {
    for (let round = 0; round < 300; round += 1) {
      if (check()) {
        return;
      }

      emitLayout(root);

      yield* Effect.yieldNow;

      yield* TestClock.adjust("1 millis");
    }
  });

const ScreenMessage = UiSchema.TaggedEnum({
  Prepended: { count: Schema.Finite },
  RequestedKey: { key: Schema.String },
});

const Screen = Html.component({
  message: ScreenMessage,
  model: Schema.Struct({
    keys: Schema.Array(Schema.String),
    scrollTo: Schema.NullOr(Virtualizer.ScrollTo),
    variable: Schema.Boolean,
  }),
  name: "VirtualListScreen",
  props: Schema.Struct({
    keys: Schema.Array(Schema.String),
    variable: Schema.Boolean,
  }),
}).make({
  init: ($) => ({
    keys: $.props.keys,
    scrollTo: null,
    variable: $.props.variable,
  }),
  update: {
    Prepended: ($, { count }) =>
      $.evolve({
        keys: [
          ...Array.from({ length: count }, (_, index) => `new-${index}`),
          ...$.model.keys,
        ],
      }),
    RequestedKey: ($, { key }) =>
      $.evolve({ scrollTo: { target: Virtualizer.ScrollTarget.Key({ key }) } }),
  },
  view: (h, model) =>
    VirtualList(h, {
      props: {
        initialCount: 24,
        itemSize: 40,
        keys: model.keys,
        overscan: 3,
        scrollTo: model.scrollTo ?? undefined,
      },
      view: (virtualList) =>
        virtualList
          .viewport(h.div.attrs({ style: "overflow-y:auto;height:400px" }))
          .children(
            virtualList.list(h.div).children(
              Arr.map(virtualList.items, (index) =>
                virtualList
                  .item({
                    element: h.div.key(must(model.keys[index])).attrs({
                      style: `height:${model.variable && index % 2 === 1 ? 80 : 40}px`,
                    }),
                    index,
                  })
                  .children(`Row ${index}`)
              )
            )
          ),
    }),
});

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => `row-${index}`);

const mountScreen = (root: Fake, variable: boolean) => {
  const rootCandidate: unknown = root;

  // SAFETY: fake views stand in for Mason views at the host boundary
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-widen-then-assert -- test fake views at the host boundary
  const container = rootCandidate as NSView;

  return MasonHostNs.mountEffect(
    Screen,
    { keys: rows(1000), variable },
    container,
    {
      host: {
        createElement: (tag: string) => {
          const candidate: unknown = makeFake(tag);

          // SAFETY: fake views stand in for Mason views at the host boundary
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test fake views at the host boundary
          return candidate as NSView;
        },
        runsMounts: withVirtualListMounts(() => Effect.void),
      },
    }
  );
};

const relativeY = (view: Fake, relative: Fake) =>
  view.getLocationRelativeTo(relative).y;

describe("VirtualList on MasonHost", () => {
  it.effect("renders only a window of rows and follows a deep scroll", () =>
    Effect.scoped(
      Effect.gen(function* run() {
        const root = makeFake("scroll");

        yield* mountScreen(root, false);

        yield* waitForCondition(root, () => itemsOf(root).length >= 10);

        const initial = indicesOf(root);

        expect(initial.length).toBeLessThan(40);

        expect(initial).toContain(0);

        const viewport = must(viewportOf(root));

        viewport.scrollTop = 20_000;

        yield* waitForCondition(root, () => indicesOf(root).includes(500));

        const after = indicesOf(root);

        expect(after.length).toBeLessThan(60);

        expect(
          Arr.isReadonlyArrayNonEmpty(after)
            ? Arr.min(after, Num.Order)
            : Number.POSITIVE_INFINITY
        ).toBeGreaterThanOrEqual(480);

        expect(
          Arr.isReadonlyArrayNonEmpty(after)
            ? Arr.max(after, Num.Order)
            : Number.NEGATIVE_INFINITY
        ).toBeLessThan(560);

        for (let index = 500; index < 510; index += 1) {
          expect(after).toContain(index);
        }
      })
    )
  );

  it.effect(
    "keeps the on-screen keyed row in place when rows are prepended",
    () =>
      Effect.scoped(
        Effect.gen(function* run() {
          const root = makeFake("scroll");

          const mounted = yield* mountScreen(root, false);

          yield* waitForCondition(root, () => indicesOf(root).includes(50));

          const viewport = must(viewportOf(root));

          viewport.scrollTop = 2000;

          yield* waitForCondition(
            root,
            () => byKey(root, "row-50") !== undefined
          );

          const before = relativeY(must(byKey(root, "row-50")), viewport);

          expect(viewport.scrollTop).toBe(2000);

          mounted.send(ScreenMessage.Prepended({ count: 20 }));

          yield* waitForCondition(root, () => viewport.scrollTop === 2800);

          expect(relativeY(must(byKey(root, "row-50")), viewport)).toBe(before);
        })
      )
  );

  it.effect(
    "waits for Android to finish a layout pass before it moves the scroll",
    () =>
      Effect.scoped(
        Effect.gen(function* run() {
          interface PreDraw {
            readonly onPreDraw: () => boolean;
          }

          const waiting = new Set<PreDraw>();

          class OnPreDrawListener {
            readonly onPreDraw: () => boolean;

            constructor(listener: PreDraw) {
              this.onPreDraw = listener.onPreDraw;
            }
          }

          yield* Effect.acquireRelease(
            Effect.sync(() => {
              // oxlint-disable-next-line landmines/no-test-doubles -- the android global exists only on a device
              vi.stubGlobal("android", {
                view: { ViewTreeObserver: { OnPreDrawListener } },
              });
            }),
            () =>
              Effect.sync(() => {
                vi.unstubAllGlobals();
              })
          );

          const root = makeFake("scroll");

          const mounted = yield* mountScreen(root, false);

          yield* waitForCondition(root, () => indicesOf(root).includes(50));

          const viewport = must(viewportOf(root));

          viewport.scrollTop = 2000;

          yield* waitForCondition(
            root,
            () => byKey(root, "row-50") !== undefined
          );

          let laying = true;

          viewport.android = {
            getViewTreeObserver: () => ({
              addOnPreDrawListener: (listener) => {
                waiting.add(listener);
              },
              isAlive: () => true,
              removeOnPreDrawListener: (listener) => {
                waiting.delete(listener);
              },
            }),
            isInLayout: () => laying,
          };

          mounted.send(ScreenMessage.Prepended({ count: 20 }));

          yield* waitForCondition(root, () => viewport.scrollTop !== 2000);

          expect(viewport.scrollTop).toBe(2000);

          expect(waiting.size).toBe(1);

          laying = false;

          for (const listener of waiting) {
            listener.onPreDraw();
          }

          yield* waitForCondition(root, () => viewport.scrollTop === 2800);

          expect(viewport.scrollTop).toBe(2800);

          expect(waiting.size).toBe(0);
        })
      )
  );

  it.effect("scrolls to a row by key", () =>
    Effect.scoped(
      Effect.gen(function* run() {
        const root = makeFake("scroll");

        const mounted = yield* mountScreen(root, false);

        yield* waitForCondition(root, () => itemsOf(root).length >= 10);

        mounted.send(ScreenMessage.RequestedKey({ key: "row-500" }));

        yield* waitForCondition(
          root,
          () => Math.abs(must(viewportOf(root)).scrollTop - 20_000) < 1
        );

        const target = must(byKey(root, "row-500"));

        expect(relativeY(target, must(viewportOf(root)))).toBeCloseTo(0, 0);
      })
    )
  );

  it.effect(
    "keeps a row jumped to by key in place when rows are prepended",
    () =>
      Effect.scoped(
        Effect.gen(function* run() {
          const root = makeFake("scroll");

          const mounted = yield* mountScreen(root, false);

          yield* waitForCondition(root, () => itemsOf(root).length >= 10);

          mounted.send(ScreenMessage.RequestedKey({ key: "row-500" }));

          yield* waitForCondition(
            root,
            () => Math.abs(must(viewportOf(root)).scrollTop - 20_000) < 1
          );

          mounted.send(ScreenMessage.Prepended({ count: 20 }));

          yield* waitForCondition(
            root,
            () => Math.abs(must(viewportOf(root)).scrollTop - 20_800) < 1
          );

          expect(
            relativeY(must(byKey(root, "row-500")), must(viewportOf(root)))
          ).toBeCloseTo(0, 0);
        })
      )
  );

  it.effect("measures variable row heights into the total scroll length", () =>
    Effect.scoped(
      Effect.gen(function* run() {
        const root = makeFake("scroll");

        yield* mountScreen(root, true);

        yield* waitForCondition(root, () => itemsOf(root).length >= 10);

        const viewport = must(viewportOf(root));

        viewport.scrollTop = 30_000;

        yield* waitForCondition(root, () => indicesOf(root).includes(500));

        viewport.scrollTop = viewport.scrollHeight - viewport.clientHeight;

        yield* waitForCondition(root, () => indicesOf(root).includes(999));

        expect(viewport.scrollHeight).toBeGreaterThan(58_000);

        expect(viewport.scrollHeight).toBeLessThan(62_000);
      })
    )
  );

  it.effect("delegates other mounts to the next runner", () =>
    Effect.gen(function* run() {
      const seen: string[] = [];

      const runner = withVirtualListMounts((hostMount) => {
        seen.push(hostMount.mount.name);

        return Effect.void;
      });

      // oxlint-disable-next-line anti-slop/no-known-value-widening -- delegation test double passes through unknown at the boundary
      const candidate: unknown = { mount: { name: "OtherMount" } };

      // SAFETY: minimal host mount carrying only the name the delegation reads
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-widen-then-assert -- delegation test double
      const hostMount = candidate as Parameters<MountRunner>[0];

      yield* runner(hostMount, () => Effect.void, Stream.empty);

      expect(seen).toEqual(["OtherMount"]);
    })
  );
});
