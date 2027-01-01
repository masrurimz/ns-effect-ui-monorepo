import { Switch, SwitchLabel } from "@ns-effect-ui/shared/ui/switch";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ToggleLeft } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const SwitchMessage = UiSchema.TaggedEnum({
  Toggled: { id: Schema.String, checked: Schema.Boolean },
});

const SwitchModel = Schema.Struct({
  defaultOn: Schema.Boolean,
  largeOn: Schema.Boolean,
  smallOn: Schema.Boolean,
});

const SwitchComponent = Html.component({
  message: SwitchMessage,
  model: SwitchModel,
  name: "SwitchSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ defaultOn: true, largeOn: false, smallOn: true }),
  update: {
    Toggled: ($, { id, checked }) =>
      Match.value(id).pipe(
        Match.when("small", () => $.evolve({ smallOn: checked })),
        Match.when("large", () => $.evolve({ largeOn: checked })),
        Match.orElse(() => $.evolve({ defaultOn: checked }))
      ),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-3").children(
      SwitchLabel(h).children(
        Switch(h, {
          onToggle: ({ checked }) =>
            SwitchMessage.Toggled({ id: "small", checked }),
          props: { checked: model.smallOn },
          size: "sm",
        }).attr("aria-label", "Small switch"),
        "Small"
      ),
      SwitchLabel(h).children(
        Switch(h, {
          onToggle: ({ checked }) =>
            SwitchMessage.Toggled({ id: "default", checked }),
          props: { checked: model.defaultOn },
        }).attr("aria-label", "Default switch"),
        "Default"
      ),
      SwitchLabel(h).children(
        Switch(h, {
          onToggle: ({ checked }) =>
            SwitchMessage.Toggled({ id: "large", checked }),
          props: { checked: model.largeOn },
          size: "lg",
        }).attr("aria-label", "Large switch"),
        "Large"
      )
    ),
});

const interactive: KitView = (h) =>
  SwitchComponent(h, { key: "switch-specimen", props: {} });

const states: KitView = (h) =>
  h.div.class("flex min-w-0 flex-col gap-3").children(
    SwitchLabel(h).children(
      Switch(h, {
        onToggle: (): undefined => undefined,
        props: { checked: true, disabled: true },
      }).attr("aria-label", "Disabled on"),
      "Disabled, on"
    ),
    SwitchLabel(h).children(
      Switch(h, {
        onToggle: (): undefined => undefined,
        props: { checked: false, disabled: true },
      }).attr("aria-label", "Disabled off"),
      "Disabled, off"
    ),
    SwitchLabel(h).children(
      Switch(h, {
        onToggle: (): undefined => undefined,
        props: { checked: true, readOnly: true },
      }).attr("aria-label", "Read only"),
      "Read only"
    )
  );

const cover: KitView = (h) =>
  h.div.class("flex flex-col gap-2").children(
    SwitchLabel(h).children(
      Switch(h, {
        onToggle: (): undefined => undefined,
        props: { checked: true },
      }).attr("aria-label", "Reminders"),
      "Reminders"
    ),
    SwitchLabel(h).children(
      Switch(h, {
        onToggle: (): undefined => undefined,
        props: { checked: false },
      }).attr("aria-label", "Text updates"),
      "Text updates"
    )
  );

export const switchPage: PartPage = {
  cover,
  files: ["switch"],
  group: "Inputs",
  icon: ToggleLeft,
  id: "switch",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Press a switch. Small, default and large.",
      title: "Interactive",
      view: interactive,
    },
    { name: "states", title: "Disabled and read only", view: states },
  ],
  summary: "Turn one setting on or off.",
  title: "Switch",
  usage: [
    {
      good: true,
      text: "On or off, and the switch says so.",
      view: (h) =>
        SwitchLabel(h).children(
          Switch(h, {
            onToggle: (): undefined => undefined,
            props: { checked: true },
          }).attr("aria-label", "Reminders"),
          "Reminders"
        ),
    },
    {
      good: false,
      text: "A switch for many choices hides the state.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("On, off, or maybe?"),
    },
  ],
};
