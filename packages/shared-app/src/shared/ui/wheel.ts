import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { cn } from "#lib/cn";

export interface WheelItem {
  readonly label: string;
  readonly value: string;
}

const rowHeight = 42;
const settleDelay = 120;
const pageSize = 10;

type TimerHandle = ReturnType<typeof globalThis.setTimeout>;

const rowDistances = {
  far: "text-[15px] opacity-20",
  near: "text-[17px] opacity-45",
  selected: "text-[20px] font-semibold opacity-100",
} as const;

const rowDistanceClass = (distance: number): string =>
  distance === 0
    ? rowDistances.selected
    : distance === 1
      ? rowDistances.near
      : rowDistances.far;

const widths = {
  narrow: "w-16",
  wide: "w-[136px]",
} as const;

interface WheelScrollNode {
  readonly addEventListener?:
    | ((type: string, listener: () => void) => void)
    | undefined;
  readonly removeEventListener?:
    | ((type: string, listener: () => void) => void)
    | undefined;
  readonly scrollTo?:
    | ((options: {
        readonly behavior: "auto" | "smooth";
        readonly top: number;
      }) => void)
    | undefined;
  scrollTop: number;
}

const WheelScrollArgs = Schema.Struct({
  index: Schema.Finite,
  value: Schema.String,
  values: Schema.Array(Schema.String),
});

/**
 * Keeps the scroll position on the picked row. Only a finger or a mouse wheel
 * reports a new value: a scroll this mount starts never does, even when the
 * next one cuts it short. Phones send no touch events, and cancel the pointer
 * once a drag scrolls, so there `scrollend` marks the release.
 */
export const WheelScroll = Mount.makeStream(
  "WheelScroll",
  { args: WheelScrollArgs },
  (node: WheelScrollNode & Element, initial, changes) =>
    Stream.callback<string>((queue) =>
      Effect.gen(function* runWheel() {
        let current = initial;
        let userScroll = false;
        let touching = false;
        let timer: TimerHandle | undefined = undefined;

        const scrollToIndex = (index: number, smooth: boolean): void => {
          const top = index * rowHeight;

          const reducedMotion =
            typeof globalThis.matchMedia === "function" &&
            globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;

          userScroll = false;

          if (node.scrollTo === undefined) {
            node.scrollTop = top;
          } else {
            node.scrollTo({
              behavior: smooth && !reducedMotion ? "smooth" : "auto",
              top,
            });
          }
        };

        const returnToPicked = (): void => {
          if (!userScroll) {
            scrollToIndex(current.index, true);
          }
        };

        const settle = (): void => {
          if (!userScroll || touching) {
            return;
          }

          userScroll = false;

          const picked = current.values[Math.round(node.scrollTop / rowHeight)];

          if (picked !== undefined && picked !== current.value) {
            Queue.offerUnsafe(queue, picked);
            timer = globalThis.setTimeout(returnToPicked, settleDelay);
          }
        };

        const settleSoon = (): void => {
          globalThis.clearTimeout(timer);
          timer = globalThis.setTimeout(settle, settleDelay);
        };

        const onScroll = (): void => {
          if (userScroll) {
            settleSoon();
          }
        };

        const onWheel = (): void => {
          userScroll = true;
        };

        const onPress = (): void => {
          userScroll = true;
          touching = true;
        };

        const onRelease = (): void => {
          touching = false;
          settleSoon();
        };

        const listeners = [
          ["scroll", onScroll],
          ["wheel", onWheel],
          ["pointerdown", onPress],
          ["pointerup", onRelease],
          ["touchstart", onPress],
          ["touchend", onRelease],
          ["touchcancel", onRelease],
          ["scrollend", onRelease],
        ] as const;

        yield* Effect.acquireRelease(
          Effect.sync(() => {
            for (const [type, listener] of listeners) {
              node.addEventListener?.(type, listener);
            }

            scrollToIndex(current.index, false);
          }),
          () =>
            Effect.sync(() => {
              globalThis.clearTimeout(timer);

              for (const [type, listener] of listeners) {
                node.removeEventListener?.(type, listener);
              }
            })
        );

        yield* Stream.runForEach(changes, (args) =>
          Effect.sync(() => {
            const moved =
              args.value !== current.value || args.index !== current.index;

            current = args;

            if (moved) {
              scrollToIndex(args.index, true);
            }
          })
        );
      })
    )
);

export const WheelGroup = <Msg>(
  h: Html.H<Msg>,
  options: { readonly class?: string | undefined } = {}
) =>
  h.div
    .class(
      cn(
        "relative flex justify-center gap-2 [&>*:not(:first-child)]:relative",
        options.class
      )
    )
    .children(
      h.div.class(
        "pointer-events-none absolute inset-x-0 top-[84px] h-[42px] rounded-[14px] squircle bg-track"
      )
    );

export const Wheel = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly id: string;
    readonly label: string;
    readonly items: readonly WheelItem[];
    readonly value: string;
    readonly onPicked: (value: string) => Msg;
    readonly size?: "narrow" | "wide" | undefined;
  }
) => {
  const items = options.items;

  let selectedIndex = -1;

  for (let index = 0; index < items.length; index += 1) {
    if (items[index]?.value === options.value && selectedIndex === -1) {
      selectedIndex = index;
    }
  }

  const optionId = (index: number): string =>
    `${options.id}-option-${index}`;

  const keydown = (payload: Html.KeyPayload): Msg | undefined => {
    if (payload.composing || items.length === 0) {
      return undefined;
    }

    const current = Math.max(0, selectedIndex);
    let target: number | undefined;

    if (payload.key === "ArrowDown") {
      target = current + 1;
    } else if (payload.key === "ArrowUp") {
      target = current - 1;
    } else if (payload.key === "Home") {
      target = 0;
    } else if (payload.key === "End") {
      target = items.length - 1;
    } else if (payload.key === "PageDown") {
      target = current + pageSize;
    } else if (payload.key === "PageUp") {
      target = current - pageSize;
    }

    if (target === undefined) {
      return undefined;
    }

    const clamped = Math.max(0, Math.min(target, items.length - 1));

    if (clamped === current) {
      return undefined;
    }

    const item = items[clamped];

    return item === undefined ? undefined : options.onPicked(item.value);
  };

  const rows = Arr.map(items, (item, index) =>
    h.div
      .id(optionId(index))
      .key(String(index))
      .class(
        cn(
          "flex h-[42px] snap-center items-center justify-center whitespace-nowrap tabular-nums",
          widths[options.size ?? "narrow"],
          rowDistanceClass(Math.abs(index - selectedIndex))
        )
      )
      .attr("role", "option")
      .attr("aria-selected", `${index === selectedIndex}`)
      .on("click", () =>
        index === selectedIndex ? undefined : options.onPicked(item.value)
      )
      .children(item.label)
  );

  const activeIndex =
    selectedIndex >= 0 ? selectedIndex : items.length === 0 ? -1 : 0;

  const scroller = h.div
    .id(options.id)
    .class(
      "h-[210px] snap-y snap-mandatory overflow-y-auto overscroll-contain touch-pan-y text-foreground outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-2 focus-visible:outline-ring"
    )
    .attr("role", "listbox")
    .attr("aria-label", options.label)
    .attr("tabindex", "0")
    .attr(
      "aria-activedescendant",
      activeIndex >= 0 ? optionId(activeIndex) : undefined
    )
    .attr("data-swipe-ignore", "")
    .on("keydown", keydown, { preventDefault: true })
    .onMount(
      WheelScroll({
        index: Math.max(0, selectedIndex),
        value: options.value,
        values: Arr.map(items, (item) => item.value),
      }).pipe(Mount.map((value) => options.onPicked(value)))
    )
    .children(
      h.div.class("h-[84px] shrink-0"),
      ...rows,
      h.div.class("h-[84px] shrink-0")
    );

  return h.div
    .key(options.id)
    .class(cn("relative shrink-0", widths[options.size ?? "narrow"]))
    .children(scroller);
};
