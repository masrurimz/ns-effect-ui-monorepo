import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";
import { Store } from "lucide";

import { PickerCombobox } from "../picker-combobox.ts";
import { PickerSelect } from "../picker-select.ts";
import { ChoiceRow } from "./choice-row.ts";
import { SwitchRow } from "./switch-row.ts";

const ChoiceFixtureMessage = UiSchema.TaggedEnum({
  CategoryPicked: { value: Schema.String },
  NotifyToggled: { checked: Schema.Boolean },
  PriorityPicked: { value: Schema.String },
  SupplierCleared: {},
  SupplierInput: { value: Schema.String },
  SupplierOpen: { open: Schema.Boolean },
  SupplierPicked: { value: Schema.String },
  SupplierQuery: { value: Schema.String },
});

const ChoiceFixtureModel = Schema.Struct({
  category: Schema.NullOr(Schema.String),
  notify: Schema.Boolean,
  priority: Schema.String,
  supplier: Schema.NullOr(Schema.String),
  supplierOpen: Schema.Boolean,
  supplierQuery: Schema.String,
});

const suppliers = [
  {
    description: "Materials supplier",
    icon: Store,
    label: "Toko Bangunan Jaya",
    value: "toko",
  },
  {
    description: "Labour supplier",
    icon: Store,
    label: "Granito Jaya",
    value: "granito",
  },
];

const Fixture = Html.component({
  message: ChoiceFixtureMessage,
  model: ChoiceFixtureModel,
  name: "ChoiceFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    category: "materials",
    notify: false,
    priority: "normal",
    supplier: null,
    supplierOpen: false,
    supplierQuery: "",
  }),
  update: {
    CategoryPicked: ($, { value }) => $.evolve({ category: value }),
    NotifyToggled: ($, { checked }) => $.evolve({ notify: checked }),
    PriorityPicked: ($, { value }) => $.evolve({ priority: value }),
    SupplierCleared: ($) =>
      $.evolve({ supplier: null, supplierOpen: false, supplierQuery: "" }),
    SupplierInput: ($, { value }) =>
      $.evolve({ supplier: value === "" ? null : value }),
    SupplierOpen: ($, { open }) =>
      $.evolve({
        supplierOpen: open,
        supplierQuery: open ? $.model.supplierQuery : "",
      }),
    SupplierPicked: ($, { value }) =>
      $.evolve({ supplier: value, supplierOpen: false, supplierQuery: "" }),
    SupplierQuery: ($, { value }) => $.evolve({ supplierQuery: value }),
  },
  view: (h, model) =>
    h.div.children(
      ChoiceRow(h, {
        id: "category-row",
        label: "Category",
        onPicked: (value) => ChoiceFixtureMessage.CategoryPicked({ value }),
        options: [
          { label: "Materials", value: "materials" },
          { label: "Labour", value: "labour" },
        ],
        value: model.category,
      }),
      ChoiceRow(h, {
        id: "priority-row",
        label: "Priority",
        onPicked: (value) => ChoiceFixtureMessage.PriorityPicked({ value }),
        options: [
          { label: "Low", value: "low" },
          { label: "Normal", value: "normal" },
          { disabled: true, label: "High", value: "high" },
        ],
        value: model.priority,
      }),
      SwitchRow(h, {
        checked: model.notify,
        description: "Show more rows",
        id: "notify-switch",
        label: "Compact list",
        onToggle: (checked) => ChoiceFixtureMessage.NotifyToggled({ checked }),
      }),
      PickerCombobox(h, {
        id: "supplier-combobox",
        items: suppliers,
        label: "Supplier",
        onCleared: () => ChoiceFixtureMessage.SupplierCleared(),
        onInputValue: (value) => ChoiceFixtureMessage.SupplierInput({ value }),
        onOpenChange: (open) => ChoiceFixtureMessage.SupplierOpen({ open }),
        onPicked: (value) => ChoiceFixtureMessage.SupplierPicked({ value }),
        onQuery: (value) => ChoiceFixtureMessage.SupplierQuery({ value }),
        open: model.supplierOpen,
        placeholder: "Pick or type a name",
        query: model.supplierQuery,
        surface: "popover",
        value: model.supplier,
      }),
      PickerSelect(h, {
        error: "Pick a supplier",
        id: "supplier-select",
        items: suppliers,
        label: "Supplier",
        look: "row",
        onOpenChange: () => ChoiceFixtureMessage.SupplierOpen({ open: false }),
        onPicked: (value) => ChoiceFixtureMessage.SupplierPicked({ value }),
        open: false,
        placeholder: "Pick a supplier",
        surface: "sheet",
        value: "toko",
      })
    ),
});

const services = TestHost.layer();

const optionIn = (name: string) =>
  Locator.and(HtmlLocator.role("option", { name }), Locator.tag("div"));

it.effect("picks the next segment with the arrow key", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const materials = HtmlLocator.role("radio", { name: "Materials" });

    yield* play.expect(materials).toHaveAttribute("aria-checked", "true");

    yield* play.click(materials);
    yield* play.keydown(materials, "ArrowRight");

    yield* play
      .expect(HtmlLocator.role("radio", { name: "Labour" }))
      .toHaveAttribute("aria-checked", "true");
    yield* play.expect(materials).toHaveAttribute("aria-checked", "false");
  }).pipe(Effect.provide(services))
);

it.effect("never picks a disabled segment", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const normal = HtmlLocator.role("radio", { name: "Normal" });

    const high = HtmlLocator.role("radio", { name: "High" });

    yield* play.expect(normal).toHaveAttribute("aria-checked", "true");
    yield* play.expect(high).toHaveAttribute("data-disabled", "");

    yield* play.click(normal);
    yield* play.keydown(normal, "ArrowRight");

    yield* play.expect(high).toHaveAttribute("aria-checked", "false");
    yield* play
      .expect(HtmlLocator.role("radio", { name: "Low" }))
      .toHaveAttribute("aria-checked", "true");
  }).pipe(Effect.provide(services))
);

it.effect("the second line describes the option, it is not its name", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const input = HtmlLocator.role("combobox", { name: "Supplier" });

    yield* play.click(input);

    const option = optionIn("Supplier Toko Bangunan Jaya");

    yield* play.expect(option).toExist();
    yield* play
      .expect(option)
      .toHaveAttribute(
        "aria-describedby",
        "supplier-combobox-toko-description"
      );
    yield* play
      .expect(Locator.attr("id", "supplier-combobox-toko-description"))
      .toHaveText("Materials supplier");
  }).pipe(Effect.provide(services))
);

it.effect("the row trigger is named by its label and value", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const trigger = HtmlLocator.role("button", {
      name: "Supplier Toko Bangunan Jaya",
    });

    yield* play.expect(trigger).toExist();
    yield* play.expect(trigger).toHaveText(/Toko Bangunan Jaya/u);
  }).pipe(Effect.provide(services))
);

it.effect("the row error is announced from the trigger", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const trigger = HtmlLocator.role("button", {
      name: "Supplier Toko Bangunan Jaya",
    });

    yield* play.expect(trigger).toHaveAttribute("aria-invalid", "true");
    yield* play
      .expect(trigger)
      .toHaveAttribute("aria-describedby", "supplier-select-message");
    yield* play
      .expect(Locator.attr("id", "supplier-select-message"))
      .toHaveText("Pick a supplier");
  }).pipe(Effect.provide(services))
);

it.effect("the switch row toggles from the switch", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const control = HtmlLocator.role("switch", { name: "Compact list" });

    yield* play.expect(control).toHaveAttribute("aria-checked", "false");

    yield* play.click(control);

    yield* play.expect(control).toHaveAttribute("aria-checked", "true");
  }).pipe(Effect.provide(services))
);
