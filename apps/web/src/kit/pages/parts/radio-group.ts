import {
  RadioGroupIndicator,
  RadioGroupLabel,
  RadioGroupLegend,
  RadioGroupRadio,
  RadioGroupRoot,
} from "@ns-effect-ui/shared/ui/radio-group";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { RadioGroup } from "effect/ui/kit";
import { Circle } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const paymentLabel = (value: string): string =>
  Match.value(value).pipe(
    Match.when("cash", () => "Cash"),
    Match.when("transfer", () => "Bank transfer"),
    Match.orElse(() => "Invoice")
  );

const RadioMessage = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
});

const RadioModel = Schema.Struct({
  colour: Schema.String,
  finish: Schema.String,
  pay: Schema.String,
});

const RadioComponent = Html.component({
  message: RadioMessage,
  model: RadioModel,
  name: "RadioGroupSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ colour: "white", finish: "matte", pay: "cash" }),
  update: {
    Picked: ($, { value }) => {
      if (value === "white" || value === "cream") {
        return $.evolve({ colour: value });
      }

      if (value === "matte" || value === "gloss") {
        return $.evolve({ finish: value });
      }

      return $.evolve({ pay: value });
    },
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-4").children(
      RadioGroup(h, {
        key: "radio-pay",
        onEmit: {
          Picked: ({ value }) => RadioMessage.Picked({ value }),
        },
        props: {
          items: Arr.map(["cash", "transfer", "invoice"], (value) => ({
            value,
          })),
          name: "radio-pay",
          value: model.pay,
        },
        view: (radioGroup) =>
          RadioGroupRoot(h, radioGroup, { orientation: "vertical" })
            .children(RadioGroupLegend(h).children("How Pak Asep gets paid"))
            .children(
              ...Arr.map(["cash", "transfer", "invoice"], (value) =>
                RadioGroupLabel(h).children(
                  RadioGroupRadio(h, radioGroup, { value }).children(
                    RadioGroupIndicator(h, radioGroup, { value })
                  ),
                  paymentLabel(value)
                )
              )
            ),
      }),
      RadioGroup(h, {
        key: "radio-colour",
        onEmit: {
          Picked: ({ value }) => RadioMessage.Picked({ value }),
        },
        props: {
          items: Arr.map(["white", "cream"], (value) => ({ value })),
          name: "radio-colour",
          value: model.colour,
        },
        view: (radioGroup) =>
          RadioGroupRoot(h, radioGroup, { orientation: "tiles" })
            .children(RadioGroupLegend(h).children("Paint colour"))
            .children(
              ...Arr.map(["white", "cream"], (value) =>
                RadioGroupRadio(h, radioGroup, { value, variant: "tile" })
                  .attr("aria-label", `Colour ${value}`)
                  .children(
                    value === "white" ? "White" : "Cream",
                    RadioGroupIndicator(h, radioGroup, { value })
                  )
              )
            ),
      }),
      RadioGroup(h, {
        key: "radio-finish",
        onEmit: {
          Picked: ({ value }) => RadioMessage.Picked({ value }),
        },
        props: {
          items: Arr.map(["matte", "gloss"], (value) => ({ value })),
          name: "radio-finish",
          value: model.finish,
        },
        view: (radioGroup) =>
          RadioGroupRoot(h, radioGroup, { orientation: "hues" })
            .children(RadioGroupLegend(h).children("Finish"))
            .children(
              ...Arr.map(["matte", "gloss"], (value) =>
                RadioGroupRadio(h, radioGroup, { value, variant: "hue" })
                  .attr("aria-label", `Finish ${value}`)
                  .children(RadioGroupIndicator(h, radioGroup, { value }))
              )
            ),
      }),
      RadioGroup(h, {
        key: "radio-segments",
        onEmit: {
          Picked: ({ value }) => RadioMessage.Picked({ value }),
        },
        props: {
          items: Arr.map(["cash", "transfer"], (value) => ({ value })),
          name: "radio-segments",
          value: model.pay,
        },
        view: (radioGroup) =>
          RadioGroupRoot(h, radioGroup, { orientation: "segments" })
            .children(RadioGroupLegend(h).children("Payment"))
            .children(
              ...Arr.map(["cash", "transfer"], (value) =>
                RadioGroupRadio(h, radioGroup, {
                  value,
                  variant: "segment",
                }).children(value === "cash" ? "Cash" : "Bank transfer")
              )
            ),
      })
    ),
});

const interactive: KitView = (h) =>
  RadioComponent(h, { key: "radio-specimen", props: {} });

const disabled: KitView = (h) =>
  RadioGroup(h, {
    key: "radio-disabled",
    onEmit: {
      Picked: (): undefined => undefined,
    },
    props: {
      disabled: true,
      items: [{ value: "cash" }, { value: "transfer" }, { value: "invoice" }],
      name: "radio-disabled",
      value: "cash",
    },
    view: (radioGroup) =>
      RadioGroupRoot(h, radioGroup, { orientation: "horizontal" })
        .children(RadioGroupLegend(h).children("Locked payment"))
        .children(
          ...Arr.map(["cash", "transfer", "invoice"], (value) =>
            RadioGroupLabel(h).children(
              RadioGroupRadio(h, radioGroup, { value }).children(
                RadioGroupIndicator(h, radioGroup, { value })
              ),
              paymentLabel(value)
            )
          )
        ),
  });

const cover: KitView = (h) =>
  RadioGroup(h, {
    key: "radio-cover",
    onEmit: { Picked: (): undefined => undefined },
    props: {
      items: Arr.map(["cash", "transfer", "invoice"], (value) => ({ value })),
      name: "radio-cover",
      value: "cash",
    },
    view: (radioGroup) =>
      RadioGroupRoot(h, radioGroup, { orientation: "vertical" })
        .children(RadioGroupLegend(h).children("How Pak Asep gets paid"))
        .children(
          ...Arr.map(["cash", "transfer", "invoice"], (value) =>
            RadioGroupLabel(h).children(
              RadioGroupRadio(h, radioGroup, { value }).children(
                RadioGroupIndicator(h, radioGroup, { value })
              ),
              paymentLabel(value)
            )
          )
        ),
  });

export const radioGroupPage: PartPage = {
  cover,
  files: ["radio-group"],
  group: "Inputs",
  icon: Circle,
  id: "radio-group",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Pick one. The dot, the tile, the hue and the segment all move together.",
      title: "Interactive",
      view: interactive,
    },
    { name: "disabled", title: "Disabled", view: disabled },
  ],
  summary: "Pick one of several choices.",
  title: "Radio group",
  usage: [
    {
      good: true,
      text: "One payment method. Pick one.",
      view: (h) =>
        RadioGroup(h, {
          key: "radio-usage-good",
          onEmit: { Picked: (): undefined => undefined },
          props: {
            items: [{ value: "cash" }],
            name: "radio-usage",
            value: "cash",
          },
          view: (radioGroup) =>
            RadioGroupRoot(h, radioGroup).children(
              RadioGroupLabel(h).children(
                RadioGroupRadio(h, radioGroup, { value: "cash" }).children(
                  RadioGroupIndicator(h, radioGroup, { value: "cash" })
                ),
                "Cash"
              )
            ),
        }),
    },
    {
      good: false,
      text: "Many choices in one radio group is a list, not a choice.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("Cash, transfer, invoice, card, barter, and more?"),
    },
  ],
};
