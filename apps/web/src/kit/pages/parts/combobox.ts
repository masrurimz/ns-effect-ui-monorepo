import {
  AutocompleteClear,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteInputGroup,
  AutocompleteItem,
  AutocompleteList,
  AutocompletePanel,
  AutocompleteSearchIcon,
  AutocompleteStatus,
  AutocompleteTrigger,
} from "@ns-effect-ui/shared/ui/autocomplete";
import {
  ComboboxButton,
  ComboboxClear,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxList,
  ComboboxPopup,
  ComboboxPositioner,
  ComboboxSearchInput,
  ComboboxSeparator,
  ComboboxSpinner,
  ComboboxStatus,
  ComboboxTrigger,
} from "@ns-effect-ui/shared/ui/combobox";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Autocomplete, Combobox } from "effect/ui/kit";
import { Search } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const ComboboxMessage = UiSchema.TaggedEnum({
  Closed: {},
  InputChanged: { value: Schema.String },
  Opened: {},
  Picked: { value: Schema.String },
});

const ComboboxModel = Schema.Struct({
  inputValue: Schema.String,
  open: Schema.Boolean,
  value: Schema.String,
});

const suppliers = [
  { label: "Toko Bangunan Jaya", value: "jaya" },
  { label: "Rumah Lestari", value: "lestari" },
  { label: "Pak Asep", value: "asep" },
];

const ComboboxComponent = Html.component({
  message: ComboboxMessage,
  model: ComboboxModel,
  name: "ComboboxSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ inputValue: "", open: false, value: "" }),
  update: {
    Closed: ($) => $.evolve({ open: false }),
    InputChanged: ($, { value }) => $.evolve({ inputValue: value }),
    Opened: ($) => $.evolve({ open: true }),
    Picked: ($, { value }) => $.evolve({ open: false, value }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-2").children(
      Combobox(h, {
        key: "combobox-specimen",
        onEmit: {
          Highlighted: (): undefined => undefined,
          Picked: ({ value }) =>
            value === null
              ? undefined
              : ComboboxMessage.Picked({ value: String(value) }),
          RequestedClose: () => ComboboxMessage.Closed(),
          RequestedInputValue: ({ inputValue }) =>
            ComboboxMessage.InputChanged({ value: inputValue }),
          RequestedOpen: () => ComboboxMessage.Opened(),
          Settled: (): undefined => undefined,
        },
        props: {
          id: "combobox-supplier",
          inputValue: model.inputValue,
          items: Arr.map(suppliers, (supplier) => ({
            label: supplier.label,
            value: supplier.value,
          })),
          open: model.open,
          placeholder: "Pick a supplier",
          value: model.value,
        },
        view: (combobox) =>
          h.div.class("flex min-w-0 flex-col").children(
            ComboboxLabel(h, combobox).children("Supplier"),
            ComboboxInputGroup(h, combobox, { size: "touch" }).children(
              ComboboxInput(h, combobox, { size: "touch" })
                .attr("placeholder", "Type a supplier")
                .attr("aria-label", "Supplier"),
              ComboboxClear(h, combobox)?.attr(
                "aria-label",
                "Clear supplier"
              ) ?? null,
              ComboboxTrigger(h, combobox).attr(
                "aria-label",
                "Show supplier options"
              )
            ),
            ComboboxPositioner(h, combobox).children(
              ComboboxPopup(h, combobox).children(
                ComboboxEmpty(h, combobox).children("No suppliers match."),
                ComboboxList(h, combobox).children(
                  ...Arr.map(suppliers, (supplier) =>
                    ComboboxItem(h, combobox, {
                      size: "touch",
                      value: supplier.value,
                    }).children(
                      supplier.label,
                      ComboboxItemIndicator(h, combobox, {
                        value: supplier.value,
                      })
                    )
                  )
                )
              )
            )
          ),
      }),
      model.value === ""
        ? null
        : h.p.class("m-0 text-sm text-muted-foreground").children(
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
    ),
});

const interactive: KitView = (h) =>
  ComboboxComponent(h, { key: "combobox-specimen", props: {} });

const popupSearch: KitView = (h) =>
  Combobox(h, {
    key: "combobox-popup-search",
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedInputValue: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      id: "combobox-popup",
      inputInPopup: true,
      inputValue: "",
      items: Arr.map(suppliers, (supplier) => ({
        label: supplier.label,
        value: supplier.value,
      })),
      open: false,
      placeholder: "Pick a supplier",
    },
    view: (combobox) =>
      h.div.class("flex min-w-0 flex-col").children(
        ComboboxLabel(h, combobox).children("Supplier"),
        ComboboxButton(h, combobox),
        ComboboxPositioner(h, combobox).children(
          ComboboxPopup(h, combobox).children(
            ComboboxSearchInput(h, combobox, {
              placeholder: "Search suppliers",
            }),
            ComboboxList(h, combobox).children(
              ...Arr.map(suppliers, (supplier) =>
                ComboboxItem(h, combobox, { value: supplier.value }).children(
                  supplier.label
                )
              )
            )
          )
        )
      ),
  });

const grouped: KitView = (h) =>
  Combobox(h, {
    key: "combobox-grouped",
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedInputValue: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      id: "combobox-grouped",
      inputValue: "",
      items: [
        { label: "Toko Bangunan Jaya", value: "jaya" },
        { label: "Rumah Lestari", value: "lestari" },
        { label: "Pak Asep", value: "asep" },
      ],
      open: false,
      placeholder: "Pick a supplier",
    },
    view: (combobox) =>
      h.div.class("flex min-w-0 flex-col").children(
        ComboboxInputGroup(h, combobox).children(
          ComboboxInput(h, combobox)
            .attr("aria-label", "Supplier")
            .attr("placeholder", "Pick a supplier"),
          ComboboxTrigger(h, combobox).attr(
            "aria-label",
            "Show supplier options"
          )
        ),
        ComboboxPositioner(h, combobox).children(
          ComboboxPopup(h, combobox).children(
            ComboboxStatus(h, combobox).children("3 suppliers"),
            ComboboxList(h, combobox)
              .children(
                ComboboxGroup(h, combobox, { group: "Shops" })
                  .children(
                    ComboboxGroupLabel(h, combobox, {
                      group: "Shops",
                    }).children("Shops")
                  )
                  .children(
                    ComboboxItem(h, combobox, { value: "jaya" }).children(
                      "Toko Bangunan Jaya"
                    ),
                    ComboboxItem(h, combobox, { value: "lestari" }).children(
                      "Rumah Lestari"
                    )
                  )
              )
              .children(ComboboxSeparator(h, combobox))
              .children(
                ComboboxGroup(h, combobox, { group: "People" })
                  .children(
                    ComboboxGroupLabel(h, combobox, {
                      group: "People",
                    }).children("People")
                  )
                  .children(
                    ComboboxItem(h, combobox, { value: "asep" }).children(
                      "Pak Asep"
                    )
                  )
              )
          )
        )
      ),
  });

const autocomplete: KitView = (h) =>
  Autocomplete(h, {
    key: "autocomplete-specimen",
    onEmit: {
      Highlighted: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
      Updated: (): undefined => undefined,
    },
    props: {
      autoHighlight: "always",
      id: "autocomplete-supplier",
      inline: true,
      items: Arr.map(suppliers, (supplier) => ({
        group: "Suppliers",
        label: supplier.label,
        value: supplier.value,
      })),
      open: false,
      value: "",
    },
    view: (ac) =>
      AutocompletePanel(h).children(
        AutocompleteInputGroup(h, ac, { variant: "command" }).children(
          AutocompleteSearchIcon(h),
          AutocompleteInput(h, ac).attr("placeholder", "Search suppliers"),
          AutocompleteClear(h, ac)?.attr("aria-label", "Clear search") ?? null,
          AutocompleteTrigger(h, ac).attr("aria-label", "Show all suppliers")
        ),
        AutocompleteStatus(h, ac).children("3 suppliers"),
        AutocompleteList(h, ac).children(
          ...Arr.map(suppliers, (supplier) =>
            AutocompleteItem(h, ac, { value: supplier.value }).children(
              supplier.label
            )
          )
        ),
        AutocompleteEmpty(h, ac).children("Nothing matches.")
      ),
  });

const states: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    Combobox(h, {
      key: "combobox-disabled",
      onEmit: {
        Highlighted: (): undefined => undefined,
        Picked: (): undefined => undefined,
        RequestedClose: (): undefined => undefined,
        RequestedInputValue: (): undefined => undefined,
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: {
        disabled: true,
        id: "combobox-disabled",
        inputValue: "",
        items: Arr.map(suppliers, (supplier) => ({
          label: supplier.label,
          value: supplier.value,
        })),
        open: false,
        placeholder: "Pick a supplier",
      },
      view: (combobox) =>
        ComboboxInputGroup(h, combobox, { size: "touch" }).children(
          ComboboxInput(h, combobox, { size: "touch" })
            .attr("aria-label", "Supplier")
            .attr("placeholder", "Pick a supplier"),
          ComboboxTrigger(h, combobox).attr(
            "aria-label",
            "Show supplier options"
          )
        ),
    }),
    Combobox(h, {
      key: "combobox-loading",
      onEmit: {
        Highlighted: (): undefined => undefined,
        Picked: (): undefined => undefined,
        RequestedClose: (): undefined => undefined,
        RequestedInputValue: (): undefined => undefined,
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: {
        id: "combobox-loading",
        inputValue: "",
        items: Arr.map(suppliers, (supplier) => ({
          label: supplier.label,
          value: supplier.value,
        })),
        open: false,
        placeholder: "Pick a supplier",
      },
      view: (combobox) =>
        ComboboxInputGroup(h, combobox).children(
          ComboboxInput(h, combobox)
            .attr("aria-label", "Supplier")
            .attr("placeholder", "Pick a supplier"),
          ComboboxSpinner(h),
          ComboboxTrigger(h, combobox).attr(
            "aria-label",
            "Show supplier options"
          )
        ),
    })
  );

const cover: KitView = (h) =>
  Combobox(h, {
    key: "combobox-cover",
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedInputValue: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      id: "combobox-cover",
      inputValue: "",
      items: Arr.map(suppliers, (supplier) => ({
        label: supplier.label,
        value: supplier.value,
      })),
      open: false,
      placeholder: "Pick a supplier",
    },
    view: (combobox) =>
      ComboboxInputGroup(h, combobox).children(
        ComboboxInput(h, combobox)
          .attr("aria-label", "Supplier")
          .attr("placeholder", "Pick a supplier"),
        ComboboxTrigger(h, combobox).attr("aria-label", "Show supplier options")
      ),
  });

export const comboboxPage: PartPage = {
  cover,
  files: ["combobox", "autocomplete"],
  group: "Inputs",
  icon: Search,
  id: "combobox",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Type and pick. The clear button shows when there is text.",
      title: "Interactive",
      view: interactive,
    },
    {
      name: "popupSearch",
      note: "With inputInPopup, the search lives at the top of the list.",
      title: "Search in popup",
      view: popupSearch,
    },
    { name: "grouped", title: "Groups", view: grouped },
    {
      name: "autocomplete",
      note: "Autocomplete is the inline command form. Picking puts its label in the input.",
      title: "Autocomplete",
      view: autocomplete,
    },
    { name: "states", title: "Disabled and loading", view: states },
  ],
  summary: "Type to search a long list and pick one.",
  title: "Combobox",
  usage: [
    {
      good: true,
      text: "A long list with search, like districts.",
      view: (h) =>
        h.span
          .class("rounded-md border border-input bg-card px-3 py-2 text-sm")
          .children("Type a district"),
    },
    {
      good: false,
      text: "A short list does not need search.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("Search for Cash, Transfer or Invoice"),
    },
  ],
};
