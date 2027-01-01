import {
  CheckboxIndicator,
  CheckboxLabel,
  CheckboxRoot,
} from "@ns-effect-ui/shared/ui/checkbox";
import {
  CheckboxGroupChip,
  CheckboxGroupItem,
  CheckboxGroupLegend,
  CheckboxGroupMembers,
  CheckboxGroupRoot,
} from "@ns-effect-ui/shared/ui/checkbox-group";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Checkbox, CheckboxGroup } from "effect/ui/kit";
import { SquareCheck } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const roomLabel = (value: string): string =>
  Match.value(value).pipe(
    Match.when("roof", () => "Roof"),
    Match.when("kitchen", () => "Kitchen"),
    Match.orElse(() => "Paint")
  );

const CheckboxMessage = UiSchema.TaggedEnum({
  BoxToggled: { checked: Schema.Boolean },
  GroupUpdated: { value: Schema.Array(Schema.String) },
  ParentToggled: { checked: Schema.Boolean },
});

const CheckboxModel = Schema.Struct({
  checked: Schema.Boolean,
  parent: Schema.Boolean,
  selected: Schema.Array(Schema.String),
});

const CheckboxComponent = Html.component({
  message: CheckboxMessage,
  model: CheckboxModel,
  name: "CheckboxSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ checked: true, parent: false, selected: ["roof"] }),
  update: {
    BoxToggled: ($, { checked }) => $.evolve({ checked }),
    GroupUpdated: ($, { value }) => $.evolve({ selected: value }),
    ParentToggled: ($, { checked }) =>
      $.evolve({
        parent: checked,
        selected: checked ? ["roof", "kitchen"] : [],
      }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-4").children(
      CheckboxLabel(h).children(
        Checkbox(h, {
          key: "checkbox-specimen",
          onEmit: {
            Toggled: ({ checked }) => CheckboxMessage.BoxToggled({ checked }),
          },
          props: { checked: model.checked },
          view: (checkbox) =>
            CheckboxRoot(h, checkbox).children(CheckboxIndicator(h, checkbox)),
        }),
        "Email me when an invoice is approved"
      ),
      h.div.class("flex min-w-0 flex-col gap-2").children(
        CheckboxLabel(h).children(
          Checkbox(h, {
            key: "checkbox-indeterminate",
            onEmit: { Toggled: (): undefined => undefined },
            props: { checked: false, indeterminate: true },
            view: (checkbox) =>
              CheckboxRoot(h, checkbox).children(
                CheckboxIndicator(h, checkbox)
              ),
          }),
          "Some, but not all, rooms are done"
        ),
        CheckboxLabel(h).children(
          Checkbox(h, {
            key: "checkbox-disabled",
            onEmit: { Toggled: (): undefined => undefined },
            props: { checked: true, disabled: true },
            view: (checkbox) =>
              CheckboxRoot(h, checkbox).children(
                CheckboxIndicator(h, checkbox)
              ),
          }),
          "Locked by the site office"
        ),
        CheckboxLabel(h).children(
          Checkbox(h, {
            key: "checkbox-readonly",
            onEmit: { Toggled: (): undefined => undefined },
            props: { checked: true, readOnly: true },
            view: (checkbox) =>
              CheckboxRoot(h, checkbox).children(
                CheckboxIndicator(h, checkbox)
              ),
          }),
          "Already signed"
        )
      ),
      CheckboxGroup(h, {
        key: "checkbox-group",
        onEmit: {
          Updated: ({ value }) => CheckboxMessage.GroupUpdated({ value }),
        },
        props: { name: "checkbox-group", value: model.selected },
        view: (group) =>
          CheckboxGroupRoot(h, group, { orientation: "vertical" })
            .children(CheckboxGroupLegend(h).children("Rooms to check"))
            .children(
              ...Arr.map(["roof", "kitchen", "paint"], (value) =>
                CheckboxGroupItem(h).children(
                  Checkbox(h, {
                    key: `checkbox-group-${value}`,
                    onEmit: { Toggled: (): undefined => undefined },
                    props: {
                      checked: Arr.contains(model.selected, value),
                      value,
                    },
                    view: (checkbox) =>
                      CheckboxRoot(h, checkbox).children(
                        CheckboxIndicator(h, checkbox)
                      ),
                  }),
                  roomLabel(value)
                )
              )
            ),
      }),
      CheckboxGroup(h, {
        key: "checkbox-parent",
        onEmit: {
          Updated: ({ value }) => CheckboxMessage.GroupUpdated({ value }),
        },
        props: { name: "checkbox-parent", value: model.selected },
        view: (group) =>
          CheckboxGroupRoot(h, group)
            .children(
              CheckboxGroupItem(h).children(
                Checkbox(h, {
                  key: "checkbox-parent",
                  onEmit: {
                    Toggled: ({ checked }) =>
                      CheckboxMessage.ParentToggled({ checked }),
                  },
                  props: { checked: model.parent, parent: true },
                  view: (checkbox) =>
                    CheckboxRoot(h, checkbox).children(
                      CheckboxIndicator(h, checkbox)
                    ),
                }),
                "All rooms"
              )
            )
            .children(
              CheckboxGroupMembers(h).children(
                ...Arr.map(["roof", "kitchen"], (value) =>
                  CheckboxGroupItem(h).children(
                    Checkbox(h, {
                      key: `checkbox-parent-${value}`,
                      onEmit: { Toggled: (): undefined => undefined },
                      props: {
                        checked: Arr.contains(model.selected, value),
                        value,
                      },
                      view: (checkbox) =>
                        CheckboxRoot(h, checkbox).children(
                          CheckboxIndicator(h, checkbox)
                        ),
                    }),
                    value === "roof" ? "Roof" : "Kitchen"
                  )
                )
              )
            ),
      }),
      CheckboxGroup(h, {
        key: "checkbox-chips",
        onEmit: {
          Updated: ({ value }) => CheckboxMessage.GroupUpdated({ value }),
        },
        props: { name: "checkbox-chips", value: model.selected },
        view: (group) =>
          CheckboxGroupRoot(h, group, { orientation: "horizontal" }).children(
            ...Arr.map(["roof", "kitchen", "paint"], (value) =>
              Checkbox(h, {
                key: `checkbox-chip-${value}`,
                onEmit: { Toggled: (): undefined => undefined },
                props: { checked: Arr.contains(model.selected, value), value },
                view: (checkbox) =>
                  CheckboxGroupChip(h, checkbox).children(roomLabel(value)),
              })
            )
          ),
      })
    ),
});

const interactive: KitView = (h) =>
  CheckboxComponent(h, { key: "checkbox-specimen", props: {} });

const cover: KitView = (h) =>
  h.div.class("flex flex-col gap-2").children(
    CheckboxLabel(h).children(
      Checkbox(h, {
        key: "checkbox-cover",
        onEmit: { Toggled: (): undefined => undefined },
        props: { checked: true },
        view: (checkbox) =>
          CheckboxRoot(h, checkbox).children(CheckboxIndicator(h, checkbox)),
      }),
      "Email me when an invoice is approved"
    ),
    CheckboxLabel(h).children(
      Checkbox(h, {
        key: "checkbox-cover-off",
        onEmit: { Toggled: (): undefined => undefined },
        props: { checked: false },
        view: (checkbox) =>
          CheckboxRoot(h, checkbox).children(CheckboxIndicator(h, checkbox)),
      }),
      "Text updates"
    )
  );

export const checkboxPage: PartPage = {
  cover,
  files: ["checkbox", "checkbox-group"],
  group: "Inputs",
  icon: SquareCheck,
  id: "checkbox",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Press the boxes. The group, the parent with members, and the chips all share one list.",
      title: "Interactive",
      view: interactive,
    },
  ],
  summary: "Tick one or more choices.",
  title: "Checkbox",
  usage: [
    {
      good: true,
      text: "Tick as many rooms as need checking.",
      view: (h) =>
        CheckboxLabel(h).children(
          Checkbox(h, {
            key: "checkbox-usage-good",
            onEmit: { Toggled: (): undefined => undefined },
            props: { checked: true },
            view: (checkbox) =>
              CheckboxRoot(h, checkbox).children(
                CheckboxIndicator(h, checkbox)
              ),
          }),
          "Roof"
        ),
    },
    {
      good: false,
      text: "One choice does not fit a checkbox. Use a radio.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("Roof or kitchen?"),
    },
  ],
};
