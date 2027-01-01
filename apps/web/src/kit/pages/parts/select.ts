import { LucideIcon } from "@ns-effect-ui/shared/kit";
import {
  SelectGroup,
  SelectGroupLabel,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectList,
  SelectPopup,
  SelectPositioner,
  SelectScrollDownArrow,
  SelectScrollUpArrow,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@ns-effect-ui/shared/ui/select";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Select } from "effect/ui/kit";
import { ChevronDown } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const SelectMessage = UiSchema.TaggedEnum({
  Closed: {},
  Opened: {},
  Picked: { value: Schema.String },
});

const SelectModel = Schema.Struct({
  open: Schema.Boolean,
  picked: Schema.Boolean,
  value: Schema.String,
});

const suppliers = [
  { label: "Toko Bangunan Jaya", value: "jaya" },
  { label: "Rumah Lestari", value: "lestari" },
  { label: "Pak Asep", value: "asep" },
];

const SelectComponent = Html.component({
  message: SelectMessage,
  model: SelectModel,
  name: "SelectSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ open: false, picked: false, value: "jaya" }),
  update: {
    Closed: ($) => $.evolve({ open: false }),
    Opened: ($) => $.evolve({ open: true }),
    Picked: ($, { value }) => $.evolve({ open: false, picked: true, value }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-2").children(
      Select(h, {
        key: "select-specimen",
        onEmit: {
          Picked: ({ value }) => SelectMessage.Picked({ value: String(value) }),
          RequestedClose: () => SelectMessage.Closed(),
          RequestedOpen: () => SelectMessage.Opened(),
          Settled: (): undefined => undefined,
        },
        props: {
          id: "select-supplier",
          items: Arr.map(suppliers, (supplier) => ({
            label: supplier.label,
            value: supplier.value,
          })),
          open: model.open,
          placeholder: "Pick a supplier",
          value: model.value,
        },
        view: (select) =>
          h.div.class("flex min-w-0 flex-col").children(
            SelectLabel(h, select).children("Supplier"),
            SelectTrigger(h, select, { size: "touch" }).children(
              SelectValue(h, select),
              SelectIcon(h, select)
            ),
            SelectPositioner(h, select).children(
              SelectPopup(h, select, { size: "touch" }).children(
                SelectList(h, select).children(
                  ...Arr.map(suppliers, (supplier) =>
                    SelectItem(h, select, { value: supplier.value }).children(
                      SelectItemText(h, select).children(supplier.label),
                      SelectItemIndicator(h, select, {
                        value: supplier.value,
                      })
                    )
                  )
                )
              )
            )
          ),
      }),
      model.picked
        ? h.p.class("m-0 text-sm text-muted-foreground").children(
            `Picked ${Option.match(
              Arr.findFirst(
                suppliers,
                (supplier) => supplier.value === model.value
              ),
              {
                onNone: () => model.value,
                onSome: (supplier) => supplier.label,
              }
            )}.`
          )
        : null
    ),
});

const interactive: KitView = (h) =>
  SelectComponent(h, { key: "select-specimen", props: {} });

const sizes: KitView = (h) =>
  h.div.class("flex max-w-md min-w-0 flex-wrap items-start gap-3").children(
    ...Arr.map(["sm", "default", "lg", "touch", "bare"] as const, (size) =>
      Select(h, {
        key: `select-size-${size}`,
        onEmit: {
          Picked: (): undefined => undefined,
          RequestedClose: (): undefined => undefined,
          RequestedOpen: (): undefined => undefined,
          Settled: (): undefined => undefined,
        },
        props: {
          id: `select-size-${size}`,
          items: Arr.map(suppliers, (supplier) => ({
            label: supplier.label,
            value: supplier.value,
          })),
          open: false,
          value: "jaya",
        },
        view: (select) =>
          SelectTrigger(h, select, { size }).children(
            SelectValue(h, select),
            SelectIcon(h, select)
          ),
      })
    ),
    Select(h, {
      key: "select-size-icon",
      onEmit: {
        Picked: (): undefined => undefined,
        RequestedClose: (): undefined => undefined,
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: {
        id: "select-size-icon",
        items: Arr.map(suppliers, (supplier) => ({
          label: supplier.label,
          value: supplier.value,
        })),
        open: false,
        value: "jaya",
      },
      view: (select) =>
        SelectTrigger(h, select, { size: "icon" }).children(
          LucideIcon(h, { icon: ChevronDown })
        ),
    })
  );

const groups: KitView = (h) =>
  Select(h, {
    key: "select-groups",
    onEmit: {
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      id: "select-groups",
      items: [
        { label: "Toko Bangunan Jaya", value: "jaya" },
        { label: "Rumah Lestari", value: "lestari" },
        { label: "Pak Asep", value: "asep" },
      ],
      open: false,
      value: "jaya",
    },
    view: (select) =>
      h.div.class("flex min-w-0 flex-col").children(
        SelectLabel(h, select, { size: "row" }).children("Supplier"),
        SelectTrigger(h, select, { size: "touch" }).children(
          SelectValue(h, select),
          SelectIcon(h, select)
        ),
        SelectPositioner(h, select).children(
          SelectPopup(h, select, { size: "touch" }).children(
            SelectScrollUpArrow(h, select),
            SelectList(h, select)
              .children(
                SelectGroup(h, select, { group: "Shops" })
                  .children(
                    SelectGroupLabel(h, select, { group: "Shops" }).children(
                      "Shops"
                    )
                  )
                  .children(
                    SelectItem(h, select, { value: "jaya" }).children(
                      SelectItemText(h, select).children("Toko Bangunan Jaya"),
                      SelectItemIndicator(h, select, { value: "jaya" })
                    ),
                    SelectItem(h, select, { value: "lestari" }).children(
                      SelectItemText(h, select).children("Rumah Lestari"),
                      SelectItemIndicator(h, select, { value: "lestari" })
                    )
                  )
              )
              .children(SelectSeparator(h, select))
              .children(
                SelectGroup(h, select, { group: "People" })
                  .children(
                    SelectGroupLabel(h, select, { group: "People" }).children(
                      "People"
                    )
                  )
                  .children(
                    SelectItem(h, select, { value: "asep" }).children(
                      SelectItemText(h, select).children("Pak Asep"),
                      SelectItemIndicator(h, select, { value: "asep" })
                    )
                  )
              ),
            SelectScrollDownArrow(h, select)
          )
        )
      ),
  });

const states: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    Select(h, {
      key: "select-disabled",
      onEmit: {
        Picked: (): undefined => undefined,
        RequestedClose: (): undefined => undefined,
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: {
        disabled: true,
        id: "select-disabled",
        items: Arr.map(suppliers, (supplier) => ({
          label: supplier.label,
          value: supplier.value,
        })),
        open: false,
        value: "jaya",
      },
      view: (select) =>
        SelectTrigger(h, select, { size: "touch" }).children(
          SelectValue(h, select),
          SelectIcon(h, select)
        ),
    }),
    Select(h, {
      key: "select-empty",
      onEmit: {
        Picked: (): undefined => undefined,
        RequestedClose: (): undefined => undefined,
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: {
        id: "select-empty",
        items: Arr.map(suppliers, (supplier) => ({
          label: supplier.label,
          value: supplier.value,
        })),
        open: false,
        placeholder: "Pick a supplier",
      },
      view: (select) =>
        SelectTrigger(h, select, { size: "touch" }).children(
          SelectValue(h, select),
          SelectIcon(h, select)
        ),
    })
  );

const cover: KitView = (h) =>
  Select(h, {
    key: "select-cover",
    onEmit: {
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      id: "select-cover",
      items: Arr.map(suppliers, (supplier) => ({
        label: supplier.label,
        value: supplier.value,
      })),
      open: false,
      value: "jaya",
    },
    view: (select) =>
      SelectTrigger(h, select).children(
        SelectValue(h, select),
        SelectIcon(h, select)
      ),
  });

export const selectPage: PartPage = {
  cover,
  files: ["select"],
  group: "Inputs",
  icon: ChevronDown,
  id: "select",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Open it and pick. The trigger shows the pick.",
      title: "Interactive",
      view: interactive,
    },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "groups", title: "Groups and scroll arrows", view: groups },
    { name: "states", title: "Disabled and empty", view: states },
  ],
  summary: "Pick one value from a list.",
  title: "Select",
  usage: [
    {
      good: true,
      text: "A short list of known values.",
      view: (h) =>
        h.div
          .class("flex min-w-0 flex-col")
          .children(
            h.label
              .class("mb-1.5 text-sm leading-snug font-semibold")
              .children("Supplier"),
            h.span
              .class("rounded-md border border-input bg-card px-3 py-2 text-sm")
              .children("Toko Bangunan Jaya")
          ),
    },
    {
      good: false,
      text: "Searching a long list needs a combobox.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("153 districts in one dropdown"),
    },
  ],
};
