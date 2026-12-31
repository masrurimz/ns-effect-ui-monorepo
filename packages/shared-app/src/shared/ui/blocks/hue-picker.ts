import { HueSchema } from "@ns-effect-ui/domain";
import type { Hue } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import type { Html } from "effect/ui/html";
import { RadioGroup } from "effect/ui/kit";

import { hueClassByHue } from "#lib/hue";
import { RadioGroupRadio, RadioGroupRoot } from "#ui/radio-group";

import { WorkspaceShape } from "./workspace-tile.ts";

export const hueLabels: Readonly<Record<Hue, string>> = {
  blue: "Blue",
  honey: "Honey",
  indigo: "Indigo",
  plum: "Plum",
  slate: "Slate",
  violet: "Violet",
};

const hues = HueSchema.literals;

const isHue = Schema.is(HueSchema);

export interface HuePickerOptions<Msg> {
  readonly label: string;
  readonly name: string;
  readonly onPicked: (hue: Hue) => Msg;
  readonly shapeOf: string;
  readonly value: Hue | null;
  /** `compact` is the form-row form: six 26px shapes in one row, no names under them. */
  readonly variant?: "compact" | undefined;
}

export const HuePicker = <Msg>(
  h: Html.H<Msg>,
  options: HuePickerOptions<Msg>
) =>
  RadioGroup(h, {
    key: options.name,
    onEmit: {
      Picked: ({ value }) =>
        isHue(value) ? options.onPicked(value) : undefined,
    },
    props: {
      items: Arr.map(hues, (value) => ({ value })),
      name: options.name,
      value: options.value ?? "",
    },
    view: (radioGroup) =>
      RadioGroupRoot(h, radioGroup, {
        orientation: options.variant === "compact" ? "hues" : "tiles",
      })
        .attr("aria-label", options.label)
        .children(
          Arr.map(hues, (hue) =>
            RadioGroupRadio(h, radioGroup, {
              value: hue,
              variant: options.variant === "compact" ? "hue" : "tile",
            })
              .attr("aria-label", `Colour ${hueLabels[hue]}`)
              .children(
                WorkspaceShape(h, {
                  hue: hueClassByHue[hue],
                  name: options.shapeOf,
                  size: options.variant === "compact" ? "xs" : "sm",
                }),
                options.variant === "compact"
                  ? null
                  : h.span.children(hueLabels[hue])
              )
          )
        ),
  });
