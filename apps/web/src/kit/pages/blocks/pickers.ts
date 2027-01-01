import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import {
  compactInputFor,
  FormCard,
  FormPair,
  IconTile,
  PickerCombobox,
  PickerOption,
  PickerSelect,
  pickerSurface,
} from "@ns-effect-ui/shared/kit";
import type {
  PickerComboboxItem,
  PickerSelectItem,
} from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Crown,
  Diamond,
  Flower2,
  HardHat,
  Hexagon,
  ListOrdered,
  Star,
  Store,
  User,
  UserCog,
} from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const PickersMessage = UiSchema.TaggedEnum({
  Ignored: { value: Schema.String },
  PersonCleared: {},
  PersonInput: { value: Schema.String },
  PersonOpen: { open: Schema.Boolean },
  PersonPicked: { value: Schema.String },
  PersonQuery: { value: Schema.String },
  ProjectOpen: { open: Schema.Boolean },
  ProjectPicked: { value: Schema.String },
  RoleOpen: { open: Schema.Boolean },
  RolePicked: { value: Schema.String },
  SupplierCleared: {},
  SupplierInput: { value: Schema.String },
  SupplierOpen: { open: Schema.Boolean },
  SupplierPicked: { value: Schema.String },
  SupplierQuery: { value: Schema.String },
});

const PickersModel = Schema.Struct({
  person: Schema.NullOr(Schema.String),
  personOpen: Schema.Boolean,
  personQuery: Schema.String,
  project: Schema.String,
  projectOpen: Schema.Boolean,
  role: Schema.String,
  roleOpen: Schema.Boolean,
  supplier: Schema.NullOr(Schema.String),
  supplierOpen: Schema.Boolean,
  supplierQuery: Schema.String,
});

type PickersModelType = typeof PickersModel.Type;

const initialModel = (): PickersModelType => ({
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
});

const PickersDef = Html.component({
  message: PickersMessage,
  model: PickersModel,
  name: "Pickers",
  props: Schema.Struct({}),
  reads: { device: Device },
});

type PickerView = (
  h: Component.Helper<typeof PickersDef>,
  model: PickersModelType
) => View.Content<typeof PickersMessage.Type>;

const pickerComponent = (name: string, view: PickerView) =>
  Component.provide(
    Html.component({
      message: PickersMessage,
      model: PickersModel,
      name,
      props: Schema.Struct({}),
      reads: { device: Device },
    }).make({
      init: initialModel,
      update: {
        Ignored: ($) => $.evolve({}),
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
        RolePicked: ($, { value }) =>
          $.evolve({ role: value, roleOpen: false }),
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
      view,
    }),
    [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
  );

const ignored = (value: string) => PickersMessage.Ignored({ value });

const supplierItems: readonly PickerComboboxItem[] = [
  {
    description: "Materials",
    group: "Used in this project",
    icon: Store,
    label: "Toko Bangunan Jaya",
    value: "toko",
  },
  {
    description: "Materials",
    group: "Used in this project",
    icon: Store,
    label: "Granito Jaya",
    value: "granito",
  },
  {
    description: "Labour",
    group: "Other projects",
    icon: HardHat,
    label: "Pak Asep",
    value: "asep",
  },
  {
    description: "Materials",
    group: "Other projects",
    icon: Store,
    label: "Toko Kita",
    value: "kita",
  },
  {
    description: "Materials",
    group: "Other projects",
    icon: Store,
    label: "Sinar Lampu",
    value: "sinar",
  },
];

const projectItems: readonly PickerSelectItem[] = [
  {
    eyebrow: "Studio Ruang",
    icon: Flower2,
    label: "Rumah Lestari",
    trailing: "4 open",
    value: "studio-rumah",
  },
  {
    eyebrow: "Studio Ruang",
    icon: Hexagon,
    label: "Kantor Baru",
    trailing: "2 open",
    value: "studio-kantor",
  },
  {
    eyebrow: "Warga RT 05",
    icon: Star,
    label: "Rumah Lestari",
    trailing: "9 open",
    value: "warga-rumah",
  },
  {
    eyebrow: "Warga RT 05",
    icon: Diamond,
    label: "Balai Warga",
    value: "warga-balai",
  },
];

const roleItems: readonly PickerSelectItem[] = [
  {
    description: "Runs everything, including money and people",
    icon: Crown,
    label: "Chair",
    value: "chair",
  },
  {
    description: "Invites members and manages tasks",
    icon: UserCog,
    label: "Officer",
    value: "officer",
  },
  {
    description: "Works on their own tasks",
    icon: User,
    label: "Member",
    value: "member",
  },
];

const personItems: readonly PickerComboboxItem<typeof PickersMessage.Type>[] = [
  {
    description: "dewi@example.com",
    label: "Dewi Lestari",
    trailing: "You",
    value: "Dewi Lestari",
  },
  {
    description: "dedi@example.com",
    label: "Dedi Santoso",
    value: "Dedi Santoso",
  },
  {
    description: "wulan@example.com",
    label: "Dewi Wulandari",
    value: "Dewi Wulandari",
  },
];

const supplierSelect = (
  h: Component.Helper<typeof PickersDef>,
  options: {
    readonly error?: string | undefined;
    readonly help?: string | undefined;
    readonly id: string;
    readonly locked?: boolean | undefined;
    readonly value: string;
  }
) =>
  PickerSelect(h, {
    error: options.error,
    help: options.help,
    id: options.id,
    items: supplierItems,
    label: "Supplier",
    locked: options.locked,
    look: "row",
    onOpenChange: (open) => ignored(String(open)),
    onPicked: ignored,
    open: false,
    placeholder: "Pick or type a name",
    surface: pickerSurface(compactInputFor(h.reads.device)),
    value: options.value,
  });

const SelectEmpty = pickerComponent("SelectEmpty", (h) =>
  FormCard(h, {
    children: [supplierSelect(h, { id: "pickers-supplier-empty", value: "" })],
  })
);

const SelectFilled = pickerComponent("SelectFilled", (h) =>
  FormCard(h, {
    children: [
      supplierSelect(h, { id: "pickers-supplier-filled", value: "toko" }),
    ],
  })
);

const SelectError = pickerComponent("SelectError", (h) =>
  FormCard(h, {
    children: [
      supplierSelect(h, {
        error: "Pick a supplier",
        id: "pickers-supplier-error",
        value: "",
      }),
    ],
  })
);

const SelectLocked = pickerComponent("SelectLocked", (h) =>
  FormCard(h, {
    children: [
      supplierSelect(h, {
        help: "Only the project chair can edit",
        id: "pickers-supplier-locked",
        locked: true,
        value: "toko",
      }),
    ],
  })
);

const SupplierCombobox = pickerComponent("SupplierCombobox", (h, model) => {
  const surface = pickerSurface(compactInputFor(h.reads.device));

  return FormCard(h, {
    children: [
      PickerCombobox(h, {
        id: "pickers-supplier-combobox",
        items: supplierItems,
        label: "Supplier",
        look: "row",
        onCleared: () => PickersMessage.SupplierCleared(),
        onInputValue: (value) => PickersMessage.SupplierInput({ value }),
        onOpenChange: (open) => PickersMessage.SupplierOpen({ open }),
        onPicked: (value) => PickersMessage.SupplierPicked({ value }),
        onQuery: (value) => PickersMessage.SupplierQuery({ value }),
        open: model.supplierOpen,
        placeholder: "Pick or type a name",
        query: model.supplierQuery,
        surface,
        value: model.supplier,
      }),
    ],
  });
});

const ProjectSelect = pickerComponent("ProjectSelect", (h, model) => {
  const surface = pickerSurface(compactInputFor(h.reads.device));

  return FormCard(h, {
    children: [
      PickerSelect(h, {
        id: "pickers-project",
        items: projectItems,
        label: "Project",
        look: "row",
        onOpenChange: (open) => PickersMessage.ProjectOpen({ open }),
        onPicked: (value) => PickersMessage.ProjectPicked({ value }),
        open: model.projectOpen,
        placeholder: "Pick a project",
        surface,
        value: model.project,
      }),
    ],
  });
});

const RoleSelect = pickerComponent("RoleSelect", (h, model) => {
  const surface = pickerSurface(compactInputFor(h.reads.device));

  return FormCard(h, {
    children: [
      PickerSelect(h, {
        id: "pickers-role",
        items: roleItems,
        label: "Role",
        leading: IconTile(h, { icon: User }),
        look: "row",
        onOpenChange: (open) => PickersMessage.RoleOpen({ open }),
        onPicked: (value) => PickersMessage.RolePicked({ value }),
        open: model.roleOpen,
        placeholder: "Pick a role",
        surface,
        value: model.role,
      }),
    ],
  });
});

const PersonCombobox = pickerComponent("PersonCombobox", (h, model) => {
  const surface = pickerSurface(compactInputFor(h.reads.device));

  return FormCard(h, {
    children: [
      PickerCombobox(h, {
        id: "pickers-person",
        items: personItems,
        label: "For",
        look: "row",
        onCleared: () => PickersMessage.PersonCleared(),
        onInputValue: (value) => PickersMessage.PersonInput({ value }),
        onOpenChange: (open) => PickersMessage.PersonOpen({ open }),
        onPicked: (value) => PickersMessage.PersonPicked({ value }),
        onQuery: (value) => PickersMessage.PersonQuery({ value }),
        open: model.personOpen,
        placeholder: "Pick a person",
        query: model.personQuery,
        searchLabel: "Search people",
        surface,
        value: model.person,
      }),
    ],
  });
});

const PickerPair = pickerComponent("PickerPair", (h) => {
  const surface = pickerSurface(compactInputFor(h.reads.device));

  return FormCard(h, {
    children: [
      FormPair(h, {
        children: [
          PickerSelect(h, {
            id: "pickers-pair-project",
            items: projectItems,
            label: "Project",
            look: "row",
            onOpenChange: (open) => ignored(String(open)),
            onPicked: ignored,
            open: false,
            placeholder: "Pick a project",
            surface,
            value: "studio-rumah",
          }),
          PickerSelect(h, {
            id: "pickers-pair-tag",
            items: [{ label: "General", value: "general" }],
            label: "Tag",
            look: "row",
            onOpenChange: (open) => ignored(String(open)),
            onPicked: ignored,
            open: false,
            placeholder: "Pick a tag",
            surface,
            value: "general",
          }),
        ],
      }),
    ],
  });
});

const OptionRows = pickerComponent("OptionRows", (h) =>
  h.div.class("flex flex-col gap-3").children(
    h.div
      .class("flex items-center gap-3 rounded-row bg-card px-4 py-3")
      .children(
        PickerOption(h, {
          description: "Materials",
          icon: Store,
          selected: true,
          title: "Toko Bangunan Jaya",
        })
      ),
    h.div
      .class("flex items-center gap-3 rounded-row bg-card px-4 py-3")
      .children(
        PickerOption(h, {
          eyebrow: "Studio Ruang",
          icon: Flower2,
          title: "Rumah Lestari",
          trailing: "4 open",
        })
      ),
    h.div
      .class("flex items-center gap-3 rounded-row bg-card px-4 py-3")
      .children(
        PickerOption(h, {
          description: "Works on their own tasks",
          icon: User,
          title: "Member",
        })
      )
  )
);

const selectEmpty: KitView = (h) => SelectEmpty(h, { key: "select-empty" });

const selectFilled: KitView = (h) => SelectFilled(h, { key: "select-filled" });

const selectError: KitView = (h) => SelectError(h, { key: "select-error" });

const selectLocked: KitView = (h) => SelectLocked(h, { key: "select-locked" });

const supplier: KitView = (h) =>
  SupplierCombobox(h, { key: "supplier-combobox" });

const projectSelect: KitView = (h) =>
  ProjectSelect(h, { key: "project-select" });

const roleSelect: KitView = (h) => RoleSelect(h, { key: "role-select" });

const personCombobox: KitView = (h) =>
  PersonCombobox(h, { key: "person-combobox" });

const pickerPair: KitView = (h) => PickerPair(h, { key: "picker-pair" });

const optionRows: KitView = (h) => OptionRows(h, { key: "option-rows" });

export const pickersPage: BlockPage = {
  cover: (h) => SelectFilled(h, { key: "pickers-cover" }),
  exports: [
    "PickerSelect",
    "PickerCombobox",
    "PickerOption",
    "SheetDialog",
    "SheetHeader",
  ],
  group: "Forms",
  icon: ListOrdered,
  id: "pickers",
  level: "blocks",
  specimens: [
    { name: "selectEmpty", title: "Select, empty", view: selectEmpty },
    { name: "selectFilled", title: "Select, filled", view: selectFilled },
    { name: "selectError", title: "Select, error", view: selectError },
    { name: "selectLocked", title: "Select, locked", view: selectLocked },
    { name: "supplier", title: "Supplier combobox", view: supplier },
    { name: "projectSelect", title: "Project select", view: projectSelect },
    { name: "roleSelect", title: "Role select", view: roleSelect },
    { name: "personCombobox", title: "Person combobox", view: personCombobox },
    { name: "pickerPair", title: "Picker pair", view: pickerPair },
    { name: "optionRows", title: "Option rows", view: optionRows },
  ],
  summary: "Dropdowns and type-ahead fields for lists of choices.",
  title: "Pickers",
};
