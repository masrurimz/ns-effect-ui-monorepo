import {
  RadioGroupRadio,
  RadioGroupRoot,
} from "@ns-effect-ui/shared/ui/radio-group";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { Html } from "effect/ui/html";
import { RadioGroup } from "effect/ui/kit";

export interface SegmentsOptions<Msg, Item extends string> {
  /** As wide as its words, or as wide as the space it is in. */
  readonly fit: "content" | "full";
  readonly items: readonly Item[];
  readonly label: string;
  readonly labelOf: (item: Item) => string;
  readonly name: string;
  readonly onPicked: (item: Item) => Msg;
  readonly value: Item;
}

/** The app's segmented control over a fixed list. */
export const Segments = <Msg, Item extends string>(
  h: Html.H<Msg>,
  options: SegmentsOptions<Msg, Item>
) =>
  RadioGroup(h, {
    key: options.name,
    onEmit: {
      Picked: ({ value }) =>
        Option.getOrUndefined(
          Option.map(
            Arr.findFirst(options.items, (item) => item === value),
            options.onPicked
          )
        ),
    },
    props: {
      items: Arr.map(options.items, (item) => ({ value: item })),
      name: options.name,
      value: options.value,
    },
    view: (radioGroup) =>
      RadioGroupRoot(h, radioGroup, {
        class: options.fit === "content" ? "w-max" : "w-full",
        orientation: "segments",
      })
        .attr("aria-label", options.label)
        .children(
          Arr.map(options.items, (item) =>
            RadioGroupRadio(h, radioGroup, {
              class:
                options.fit === "content"
                  ? "flex-none px-3 whitespace-nowrap"
                  : "px-3 whitespace-nowrap",
              value: item,
              variant: "segment",
            }).children(options.labelOf(item))
          )
        ),
  });
