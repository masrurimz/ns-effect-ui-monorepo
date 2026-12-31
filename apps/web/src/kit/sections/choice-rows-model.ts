import type {
  PickerComboboxItem,
  PickerSelectItem,
} from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import {
  Crown,
  Diamond,
  Flower2,
  HardHat,
  Hexagon,
  Lightbulb,
  Star,
  Store,
  User,
  UserCog,
} from "lucide";

export const ChoiceRowsSectionMessage = UiSchema.TaggedEnum({
  CategoryPicked: { value: Schema.String },
  Ignored: {},
  NotifyToggled: { checked: Schema.Boolean },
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

export const ChoiceRowsSectionModel = Schema.Struct({
  category: Schema.NullOr(Schema.String),
  notify: Schema.Boolean,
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

export const categoryOptions = [
  { label: "Materials", value: "materials" },
  { label: "Labour", value: "labour" },
];

export const supplierItems: readonly PickerComboboxItem[] = [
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
    icon: Lightbulb,
    label: "Sinar Lampu",
    value: "sinar",
  },
];

export const projectItems: readonly PickerSelectItem[] = [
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

export const roleItems: readonly PickerSelectItem[] = [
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
