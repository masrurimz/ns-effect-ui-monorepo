import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema, Validation } from "effect/ui";
import type { Html } from "effect/ui/html";

export const InvoiceFieldNameSchema = Schema.Literals([
  "amount",
  "category",
  "description",
  "issuedOn",
  "supplier",
]);

export const InvoiceFormValidation = Validation.make({
  amount: {
    required: "Enter the amount",
    rules: [
      [
        (value) =>
          /^\d+$/u.test(Str.trim(value)) && Number(Str.trim(value)) > 0,
        "Enter a whole amount in rupiah, more than 0",
      ],
      [
        (value) => Number(Str.trim(value)) <= Number.MAX_SAFE_INTEGER,
        "Enter an amount below 9,007,199,254,740,992",
      ],
    ],
  },
  category: { required: "Pick a category" },
  description: {
    rules: [
      [
        (value) => Str.length(value) <= 5000,
        "Keep the note under 5,000 characters",
      ],
    ],
  },
  issuedOn: { required: "Pick the issue date" },
  supplier: { required: "Pick a supplier" },
});

export const blankInvoiceForm = InvoiceFormValidation.init({
  amount: "",
  category: "",
  description: "",
  issuedOn: "",
  supplier: "",
});

export const InvoicesFilterSchema = Schema.Literals([
  "all",
  "waiting",
  "approved",
  "rejected",
]);

export const InvoicesPageMessageSchema = UiSchema.TaggedEnum({
  CancelDecision: {},
  ChangedField: { name: InvoiceFieldNameSchema, value: Schema.String },
  DecisionClicked: {
    decision: Schema.Literals(["approved", "rejected"]),
    id: Schema.String,
  },
  DecisionFailed: { reason: Schema.String },
  DecisionSucceeded: {},
  DecisionConfirmed: {},
  LeftField: { name: InvoiceFieldNameSchema },
  OpenedAdd: {},
  OpenedCloseAdd: {},
  PickedCategory: { value: Schema.String },
  PickedSupplier: { value: Schema.String },
  RequestedCloseCategory: {},
  RequestedCloseSupplier: {},
  RequestedHome: {},
  RequestedOpenCategory: {},
  RequestedOpenSupplier: {},
  Retried: {},
  SubmittedInvoice: {},
  UpdatedSupplierQuery: { value: Schema.String },
  FilterToggled: { open: Schema.Boolean },
  FilterPicked: { value: InvoicesFilterSchema },
  InvoiceCreated: {},
  InvoiceFailed: { reason: Schema.String },
});

export type InvoicesPageMessage = typeof InvoicesPageMessageSchema.Type;

export type InvoicesPageH = Html.H<InvoicesPageMessage>;

export const InvoicesPageModelSchema = Schema.Struct({
  deciding: Schema.Boolean,
  error: Schema.String,
  filter: InvoicesFilterSchema,
  form: InvoiceFormValidation.State,
  notice: Schema.String,
  pendingDecision: Schema.NullOr(
    Schema.Struct({
      decision: Schema.Literals(["approved", "rejected"]),
      id: Schema.String,
      projectId: Schema.String,
    })
  ),
  picker: Schema.Struct({
    categoryOpen: Schema.Boolean,
    filterOpen: Schema.Boolean,
    showForm: Schema.Boolean,
    supplierOpen: Schema.Boolean,
    supplierQuery: Schema.String,
  }),
  saving: Schema.Boolean,
});

export type InvoicesPageModel = typeof InvoicesPageModelSchema.Type;
