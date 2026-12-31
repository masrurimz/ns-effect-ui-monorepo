import {
  ChoiceRow,
  FormCard,
  FormPair,
  IconTile,
  PersonAvatar,
  PickerCombobox,
  PickerDateTime,
  PickerSelect,
  SwitchRow,
} from "@ns-effect-ui/shared/kit";
import type { PickerComboboxItem } from "@ns-effect-ui/shared/kit";
import { DateTime } from "effect";
import * as Schema from "effect/Schema";
import { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";
import { User } from "lucide";

import {
  categoryOptions,
  ChoiceRowsSectionMessage,
  ChoiceRowsSectionModel,
  projectItems,
  roleItems,
  supplierItems,
} from "./choice-rows-model.ts";

const ignored = () => ChoiceRowsSectionMessage.Ignored();

export const ChoiceRowsSection = Html.component({
  message: ChoiceRowsSectionMessage,
  model: ChoiceRowsSectionModel,
  name: "ChoiceRowsSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    category: "materials",
    notify: false,
    person: "Dewi Lestari",
    personOpen: false,
    personQuery: "",
    project: "studio-rumah",
    projectOpen: false,
    role: "member",
    roleOpen: false,
    supplier: "toko",
    supplierOpen: false,
    supplierQuery: "",
  }),
  update: {
    CategoryPicked: ($, { value }) => $.evolve({ category: value }),
    Ignored: ($) => $.evolve({}),
    NotifyToggled: ($, { checked }) => $.evolve({ notify: checked }),
    PersonCleared: ($) =>
      $.evolve({ person: null, personOpen: false, personQuery: "" }),
    PersonInput: ($, { value }) =>
      $.evolve({ person: value === "" ? null : value }),
    PersonOpen: ($, { open }) =>
      $.evolve({
        personOpen: open,
        personQuery: open ? $.model.personQuery : "",
      }),
    PersonPicked: ($, { value }) =>
      $.evolve({ person: value, personOpen: false, personQuery: "" }),
    PersonQuery: ($, { value }) => $.evolve({ personQuery: value }),
    ProjectOpen: ($, { open }) => $.evolve({ projectOpen: open }),
    ProjectPicked: ($, { value }) =>
      $.evolve({ project: value, projectOpen: false }),
    RoleOpen: ($, { open }) => $.evolve({ roleOpen: open }),
    RolePicked: ($, { value }) => $.evolve({ role: value, roleOpen: false }),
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
  view: (h, model) => {
    const personItems: readonly PickerComboboxItem<
      typeof ChoiceRowsSectionMessage.Type
    >[] = [
      {
        description: "dewi@example.com",
        label: "Dewi Lestari",
        leading: PersonAvatar(h, { id: "dewi", name: "Dewi Lestari" }),
        trailing: "You",
        value: "Dewi Lestari",
      },
      {
        description: "dedi@example.com",
        label: "Dedi Santoso",
        leading: PersonAvatar(h, { id: "dedi", name: "Dedi Santoso" }),
        value: "Dedi Santoso",
      },
      {
        description: "wulan@example.com",
        label: "Dewi Wulandari",
        leading: PersonAvatar(h, {
          id: "wulan",
          name: "Dewi Wulandari",
        }),
        value: "Dewi Wulandari",
      },
    ];

    const dueDate = DateTime.makeUnsafe("2026-01-02T00:00:00Z");

    return h.div.class("flex flex-col gap-6").children(
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Few choices"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "Two to four options shown directly. Arrow keys move and pick; the focused segment keeps its ring."
          ),
        h.div.class("flex max-w-120 flex-col gap-3").children(
          FormCard(h, {
            children: [
              ChoiceRow(h, {
                id: "category-live",
                label: "Category",
                onPicked: (value) =>
                  ChoiceRowsSectionMessage.CategoryPicked({ value }),
                options: categoryOptions,
                value: model.category,
              }),
            ],
          }),
          FormCard(h, {
            children: [
              ChoiceRow(h, {
                id: "category-empty",
                label: "Category",
                onPicked: ignored,
                options: categoryOptions,
                value: null,
              }),
            ],
          }),
          FormCard(h, {
            children: [
              ChoiceRow(h, {
                error: "Pick one",
                id: "category-wrong",
                label: "Category",
                onPicked: ignored,
                options: categoryOptions,
                value: null,
              }),
            ],
          }),
          FormCard(h, {
            children: [
              ChoiceRow(h, {
                help: "Only the project chair can edit",
                id: "category-locked",
                label: "Category",
                locked: true,
                onPicked: ignored,
                options: categoryOptions,
                value: "materials",
              }),
            ],
          }),
          FormCard(h, {
            children: [
              ChoiceRow(h, {
                id: "due-live",
                label: "Due",
                onPicked: ignored,
                options: [
                  { label: "Today", value: "today" },
                  { label: "Tomorrow", value: "tomorrow" },
                  { label: "Pick", value: "pick" },
                ],
                value: "tomorrow",
              }),
              ChoiceRow(h, {
                id: "priority-live",
                label: "Priority",
                onPicked: ignored,
                options: [
                  { label: "Low", value: "low" },
                  { label: "Normal", value: "normal" },
                  { label: "High", value: "high" },
                ],
                value: "normal",
              }),
            ],
          })
        )
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Picker row"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "The same pickers in a form row: label above the value, help or error under it, locked when it cannot change."
          ),
        h.div.class("flex max-w-120 flex-col gap-3").children(
          FormCard(h, {
            children: [
              PickerSelect(h, {
                id: "supplier-row-empty",
                items: supplierItems,
                label: "Supplier",
                look: "row",
                onOpenChange: ignored,
                onPicked: ignored,
                open: false,
                placeholder: "Pick or type a name",
                surface: "sheet",
                value: "",
              }),
            ],
          }),
          FormCard(h, {
            children: [
              PickerSelect(h, {
                id: "supplier-row-filled",
                items: supplierItems,
                label: "Supplier",
                look: "row",
                onOpenChange: ignored,
                onPicked: ignored,
                open: false,
                placeholder: "Pick or type a name",
                surface: "sheet",
                value: "toko",
              }),
            ],
          }),
          FormCard(h, {
            children: [
              PickerSelect(h, {
                error: "Pick a supplier",
                id: "supplier-row-wrong",
                items: supplierItems,
                label: "Supplier",
                look: "row",
                onOpenChange: ignored,
                onPicked: ignored,
                open: false,
                placeholder: "Pick or type a name",
                surface: "sheet",
                value: "",
              }),
            ],
          }),
          FormCard(h, {
            children: [
              PickerSelect(h, {
                help: "Only the project chair can edit",
                id: "supplier-row-locked",
                items: supplierItems,
                label: "Supplier",
                locked: true,
                look: "row",
                onOpenChange: ignored,
                onPicked: ignored,
                open: false,
                placeholder: "Pick or type a name",
                surface: "sheet",
                value: "toko",
              }),
            ],
          }),
          FormCard(h, {
            children: [
              PickerDateTime(h, {
                draftDate: dueDate,
                draftMonth: dueDate,
                draftTime: TimeOfDay.make("09:00"),
                id: "due-row",
                label: "Due",
                look: "row",
                onCommit: ignored,
                onDraftDate: ignored,
                onDraftDateTime: ignored,
                onDraftMonth: ignored,
                onDraftTime: ignored,
                onOpenChange: ignored,
                open: false,
                optional: true,
                surface: "popover",
                timeZone: "Asia/Jakarta",
                value: dueDate,
              }),
            ],
          })
        )
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Switches"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "A setting row: label, second line, switch at the end. The whole row toggles."
          ),
        h.div.class("flex max-w-120 flex-col gap-3").children(
          FormCard(h, {
            children: [
              SwitchRow(h, {
                checked: model.notify,
                description: "Show more rows at once",
                id: "notify-row",
                label: "Compact list",
                onToggle: (checked) =>
                  ChoiceRowsSectionMessage.NotifyToggled({ checked }),
              }),
              SwitchRow(h, {
                checked: true,
                description: "Vibrate on long presses",
                id: "haptics-row",
                label: "Haptics",
                onToggle: ignored,
              }),
            ],
          })
        )
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Selectors"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "Icon, name and second line from options alone. Supplier and Project open as sheets with search; Person types in its row and opens a popover."
          ),
        h.div.class("max-w-120").children(
          FormCard(h, {
            children: [
              PickerCombobox(h, {
                id: "supplier-sheet",
                items: supplierItems,
                label: "Supplier",
                look: "row",
                onCleared: () => ChoiceRowsSectionMessage.SupplierCleared(),
                onInputValue: (value) =>
                  ChoiceRowsSectionMessage.SupplierInput({ value }),
                onOpenChange: (open) =>
                  ChoiceRowsSectionMessage.SupplierOpen({ open }),
                onPicked: (value) =>
                  ChoiceRowsSectionMessage.SupplierPicked({ value }),
                onQuery: (value) =>
                  ChoiceRowsSectionMessage.SupplierQuery({ value }),
                open: model.supplierOpen,
                placeholder: "Pick or type a name",
                query: model.supplierQuery,
                surface: "sheet",
                value: model.supplier,
              }),
              PickerSelect(h, {
                id: "project-sheet",
                items: projectItems,
                label: "Project",
                look: "row",
                onOpenChange: (open) =>
                  ChoiceRowsSectionMessage.ProjectOpen({ open }),
                onPicked: (value) =>
                  ChoiceRowsSectionMessage.ProjectPicked({ value }),
                open: model.projectOpen,
                placeholder: "Pick a project",
                surface: "sheet",
                value: model.project,
              }),
              PickerSelect(h, {
                id: "role-sheet",
                items: roleItems,
                label: "Role",
                leading: IconTile(h, { icon: User }),
                look: "row",
                onOpenChange: (open) =>
                  ChoiceRowsSectionMessage.RoleOpen({ open }),
                onPicked: (value) =>
                  ChoiceRowsSectionMessage.RolePicked({ value }),
                open: model.roleOpen,
                placeholder: "Pick a role",
                surface: "sheet",
                value: model.role,
              }),
              PickerCombobox(h, {
                id: "person-popover",
                items: personItems,
                label: "For",
                searchLabel: "Search people",
                look: "row",
                onCleared: () => ChoiceRowsSectionMessage.PersonCleared(),
                onInputValue: (value) =>
                  ChoiceRowsSectionMessage.PersonInput({ value }),
                onOpenChange: (open) =>
                  ChoiceRowsSectionMessage.PersonOpen({ open }),
                onPicked: (value) =>
                  ChoiceRowsSectionMessage.PersonPicked({ value }),
                onQuery: (value) =>
                  ChoiceRowsSectionMessage.PersonQuery({ value }),
                open: model.personOpen,
                placeholder: "Pick a person",
                query: model.personQuery,
                surface: "popover",
                value: model.person,
              }),
            ],
          })
        )
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Pairs"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("Two picker rows side by side from 360px up.")
          .attr("aria-hidden", "true"),
        h.div.class("max-w-120").children(
          FormCard(h, {
            children: [
              FormPair(h, {
                children: [
                  PickerSelect(h, {
                    id: "pair-project",
                    items: projectItems,
                    label: "Project",
                    look: "row",
                    onOpenChange: ignored,
                    onPicked: ignored,
                    open: false,
                    placeholder: "Pick a project",
                    surface: "sheet",
                    value: "studio-rumah",
                  }),
                  PickerSelect(h, {
                    id: "pair-tag",
                    items: [{ label: "General", value: "general" }],
                    label: "Tag",
                    look: "row",
                    onOpenChange: ignored,
                    onPicked: ignored,
                    open: false,
                    placeholder: "Pick a tag",
                    surface: "sheet",
                    value: "general",
                  }),
                ],
              }),
            ],
          })
        )
      )
    );
  },
});
