import { LucideIcon } from "@ns-effect-ui/shared/kit";
import {
  Input,
  InputAction,
  InputAddon,
  InputGroup,
  InputIcon,
} from "@ns-effect-ui/shared/ui/input";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Eye, Search } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const InputMessage = UiSchema.TaggedEnum({
  EmailUpdated: { value: Schema.String },
  NameUpdated: { value: Schema.String },
  SearchUpdated: { value: Schema.String },
});

const InputModel = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
  search: Schema.String,
});

const InputComponent = Html.component({
  message: InputMessage,
  model: InputModel,
  name: "InputSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    email: "",
    name: "Toko Bangunan Jaya",
    search: "",
  }),
  update: {
    EmailUpdated: ($, { value }) => $.evolve({ email: value }),
    NameUpdated: ($, { value }) => $.evolve({ name: value }),
    SearchUpdated: ($, { value }) => $.evolve({ search: value }),
  },
  view: (h, model) =>
    h.div.class("flex max-w-md min-w-0 flex-col gap-3").children(
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "input-name")
          .children("Supplier"),
        Input(h, {
          onUpdate: ({ value }) => InputMessage.NameUpdated({ value }),
          props: { value: model.name },
        }).attr("id", "input-name")
      ),
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "input-email")
          .children("Email"),
        Input(h, {
          onUpdate: ({ value }) => InputMessage.EmailUpdated({ value }),
          props: { value: model.email },
        })
          .attr("id", "input-email")
          .attr("placeholder", "dewi@lestari.example")
          .attr("type", "email")
      ),
      Input(h, {
        onUpdate: ({ value }) => InputMessage.SearchUpdated({ value }),
        props: { value: model.search },
      })
        .attr("aria-label", "Search invoices")
        .attr("placeholder", "Search invoices")
        .attr("type", "search"),
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "input-invalid")
          .children("Email"),
        Input(h, {
          onUpdate: ({ value }) => InputMessage.EmailUpdated({ value }),
          props: { value: "dewi@lestari" },
        })
          .attr("id", "input-invalid")
          .attr("aria-invalid", "true")
          .attr("type", "email"),
        h.p
          .class("m-0 text-xs text-destructive")
          .children("Enter the full address, such as dewi@lestari.example.")
      ),
      Input(h, {
        onUpdate: ({ value }) => InputMessage.NameUpdated({ value }),
        props: { disabled: true, value: "Rumah Lestari" },
      }).attr("aria-label", "Disabled supplier"),
      h.div.class("flex min-w-0 flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "input-long")
          .children("Supplier"),
        Input(h, {
          onUpdate: ({ value }) => InputMessage.NameUpdated({ value }),
          props: {
            value: "Toko Bangunan Jaya, Cabang Ruko Lestari, Jl. Merdeka",
          },
        }).attr("id", "input-long")
      )
    ),
});

const sizes: KitView = (h) =>
  h.div.class("flex max-w-md min-w-0 flex-col gap-3").children(
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "Smaller" },
      size: "sm",
    }).attr("aria-label", "Small input"),
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "Default" },
      size: "default",
    }).attr("aria-label", "Default input"),
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "Larger" },
      size: "lg",
    }).attr("aria-label", "Large input"),
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "Touch" },
      size: "touch",
    }).attr("aria-label", "Touch input")
  );

const interactive: KitView = (h) =>
  InputComponent(h, { key: "input-specimen", props: {} });

const groups: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    InputGroup(h, { size: "default" }).children(
      InputIcon(h).children(LucideIcon(h, { icon: Search })),
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Search invoices"),
      InputAction(h)
        .attr("aria-label", "Show password")
        .children(LucideIcon(h, { icon: Eye }))
    ),
    InputGroup(h, { size: "touch" }).children(
      InputAddon(h).children("IDR"),
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "12.500.000" },
        size: "grouped",
      })
        .attr("aria-label", "Amount in rupiah")
        .attr("inputmode", "numeric"),
      InputAddon(h).children(".00")
    ),
    InputGroup(h, { size: "field" }).children(
      InputAddon(h).children("https://"),
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "lestari.example" },
        size: "grouped",
      }).attr("aria-label", "Site address")
    )
  );

const groupSizes: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    InputGroup(h, { size: "search" }).children(
      InputIcon(h).children(LucideIcon(h, { icon: Search })),
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Search"),
      InputAction(h)
        .attr("aria-label", "Clear search")
        .children(LucideIcon(h, { icon: Eye }))
    ),
    InputGroup(h, { size: "touch-lg" }).children(
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Touch large"),
      InputAction(h)
        .attr("aria-label", "Show password")
        .children(LucideIcon(h, { icon: Eye }))
    ),
    InputGroup(h, { size: "filter-field" }).children(
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Filter"),
      InputAction(h)
        .attr("aria-label", "Show password")
        .children(LucideIcon(h, { icon: Eye }))
    ),
    InputGroup(h, { size: "filter-search" }).children(
      InputIcon(h).children(LucideIcon(h, { icon: Search })),
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Filter"),
      InputAction(h)
        .attr("aria-label", "Show password")
        .children(LucideIcon(h, { icon: Eye }))
    ),
    InputGroup(h, { size: "panel-field" }).children(
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Panel field"),
      InputAction(h)
        .attr("aria-label", "Show password")
        .children(LucideIcon(h, { icon: Eye }))
    ),
    InputGroup(h, { size: "sheet-search" }).children(
      InputIcon(h).children(LucideIcon(h, { icon: Search })),
      Input(h, {
        onUpdate: (): undefined => undefined,
        props: { value: "" },
        size: "grouped",
      }).attr("placeholder", "Sheet search")
    )
  );

const rowSizes: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "Toko Bangunan Jaya" },
      size: "row",
    }).attr("aria-label", "Row input"),
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "IDR 12.500.000" },
      size: "hero",
    }).attr("aria-label", "Hero input")
  );

const cover: KitView = (h) =>
  h.div.class("flex flex-col gap-2").children(
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "Toko Bangunan Jaya" },
    }).attr("aria-label", "Supplier"),
    Input(h, {
      onUpdate: (): undefined => undefined,
      props: { value: "" },
    })
      .attr("aria-label", "Email")
      .attr("placeholder", "Email address")
  );

export const inputPage: PartPage = {
  cover,
  files: ["input"],
  group: "Inputs",
  icon: Search,
  id: "input",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Type to see the value stay. Empty, invalid and disabled are shown too.",
      title: "Interactive",
      view: interactive,
    },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "groups", title: "Groups", view: groups },
    { name: "groupSizes", title: "Group sizes", view: groupSizes },
    { name: "rowSizes", title: "Row and hero", view: rowSizes },
  ],
  summary: "A one line text field.",
  title: "Input",
  usage: [
    {
      good: true,
      text: "One label above one input.",
      view: (h) =>
        h.div.class("max-w-md min-w-0 flex flex-col gap-1").children(
          h.label
            .class("text-sm leading-snug font-semibold")
            .attr("for", "input-usage-good")
            .children("Supplier"),
          Input(h, {
            onUpdate: (): undefined => undefined,
            props: { value: "Toko Bangunan Jaya" },
          }).attr("id", "input-usage-good")
        ),
    },
    {
      good: false,
      text: "Placeholder text is not a label.",
      view: (h) =>
        Input(h, {
          onUpdate: (): undefined => undefined,
          props: { value: "" },
        }).attr("placeholder", "Supplier"),
    },
  ],
};
