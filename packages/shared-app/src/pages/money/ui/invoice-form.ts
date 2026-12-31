import type { InvoiceSummary, MoneySummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { Check, HardHat, Store } from "lucide";

import type { DeviceModel } from "../../../shared/device/index.ts";
import { digitsOnly, formatIdr } from "../../../shared/lib/idr.ts";
import {
  AddRowButton,
  ChoiceRow,
  compactInputFor,
  DateRow,
  DiscardDialog,
  FormActions,
  FormActionsSpacer,
  FormCard,
  formPlacementFor,
  MoneyRow,
  pastQuickPicks,
  PickerCombobox,
  pickerSurface,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import {
  InvoicesPageMessageSchema,
  invoiceBudgetAfter,
  issuedOnOrToday,
} from "./invoices-schema.ts";
import type {
  InvoiceFormValidation,
  InvoicesPageMessage,
  InvoicesPageModel,
} from "./invoices-schema.ts";

export const InvoiceForm = (
  h: Html.H<InvoicesPageMessage>,
  options: {
    readonly device: DeviceModel;
    readonly fields: ReturnType<
      typeof InvoiceFormValidation.validate
    >["fields"];
    readonly model: InvoicesPageModel;
    readonly summary: MoneySummary | null;
    readonly suppliers: readonly InvoiceSummary[];
  }
) => {
  const { device, fields, model, summary, suppliers } = options;
  const surface = pickerSurface(compactInputFor(device));
  const placement = formPlacementFor(device);

  const fieldError = (field: (typeof fields)["amount"]): string | undefined =>
    Predicate.isTagged("Invalid")(field) ? field.errors[0] : undefined;

  const issuedOn = issuedOnOrToday(fields.issuedOn.value, device.timeZone);

  const today = issuedOnOrToday("", device.timeZone);

  const errorLine = h.p
    .attr("role", "alert")
    .class("m-0 text-sm text-destructive empty:hidden")
    .children(model.error === "" ? null : model.error);

  const amount = Number(digitsOnly(fields.amount.value));

  const budget =
    summary === null
      ? null
      : invoiceBudgetAfter(summary.budget, summary.spent, amount);

  const notesVisible = model.noteOpen || fields.description.value !== "";

  const budgetBlock =
    budget === null
      ? null
      : h.div
          .class("flex flex-col gap-1.5 px-4 pt-2.5 pb-3")
          .children(
            h.div
              .class("h-1.5 w-full overflow-hidden rounded-full bg-muted")
              .children(
                h.div
                  .class(
                    budget.over > 0
                      ? "h-full rounded-full bg-destructive"
                      : "h-full rounded-full bg-brand"
                  )
                  .style({ width: `${Math.round(budget.percent)}%` })
              ),
            h.p
              .class(
                budget.over > 0
                  ? "m-0 text-sm text-destructive"
                  : "m-0 text-sm text-muted-foreground"
              )
              .children(
                budget.over > 0
                  ? `${formatIdr(budget.over)} over budget`
                  : `${formatIdr(budget.left)} left after this`
              )
          );

  return h.div.class("flex flex-col gap-4").children(
    Form(h, {
      onEmit: {
        Submitted: () => InvoicesPageMessageSchema.SubmittedInvoice(),
      },
      view: (form) =>
        form.root(
          h.form.class("flex flex-col gap-4").children(
            FormCard(h, {
              children: [
                h.div.class("flex flex-col").children(
                  MoneyRow(h, {
                    error: fieldError(fields.amount),
                    id: "invoice-amount-input",
                    label: "Amount",
                    name: "amount",
                    onBlur: () =>
                      InvoicesPageMessageSchema.LeftField({ name: "amount" }),
                    onClear: () =>
                      InvoicesPageMessageSchema.ChangedField({
                        name: "amount",
                        value: "",
                      }),
                    onInput: (value) =>
                      InvoicesPageMessageSchema.ChangedField({
                        name: "amount",
                        value,
                      }),
                    placeholder: "0",
                    size: "hero",
                    value: fields.amount.value,
                  }),
                  budgetBlock
                ),
              ],
            }),
            FormCard(h, {
              children: [
                PickerCombobox(h, {
                  clearable: false,
                  error: fieldError(fields.supplier),
                  id: "invoice-supplier-combobox",
                  insetBottom: device.insetBottom,
                  items: Arr.map(suppliers, ({ category, supplier }) => ({
                    description: category === "labour" ? "Labour" : "Materials",
                    icon: category === "labour" ? HardHat : Store,
                    label: supplier,
                    value: supplier,
                  })),
                  keyboardHeight: device.keyboardHeight,
                  label: "Supplier",
                  look: "row",
                  newItemFields: () => ({
                    description: "New supplier",
                    icon: fields.category.value === "labour" ? HardHat : Store,
                  }),
                  onCleared: () =>
                    InvoicesPageMessageSchema.ChangedField({
                      name: "supplier",
                      value: "",
                    }),
                  onInputValue: (value) =>
                    InvoicesPageMessageSchema.ChangedField({
                      name: "supplier",
                      value,
                    }),
                  onOpenChange: (open) =>
                    open
                      ? InvoicesPageMessageSchema.RequestedOpenSupplier()
                      : InvoicesPageMessageSchema.RequestedCloseSupplier(),
                  onPicked: (value) =>
                    InvoicesPageMessageSchema.PickedSupplier({
                      value,
                    }),
                  onQuery: (value) =>
                    InvoicesPageMessageSchema.UpdatedSupplierQuery({
                      value,
                    }),
                  open: model.picker.supplierOpen,
                  placeholder: "Pick or add a supplier",
                  query: model.picker.supplierQuery,
                  searchPlaceholder: "Search or add a supplier",
                  surface,
                  value:
                    fields.supplier.value === "" ? null : fields.supplier.value,
                }),
                ChoiceRow(h, {
                  error: fieldError(fields.category),
                  id: "invoice-category-row",
                  label: "Category",
                  name: "category",
                  onPicked: (value) =>
                    InvoicesPageMessageSchema.ChangedField({
                      name: "category",
                      value,
                    }),
                  options: [
                    { label: "Materials", value: "materials" },
                    { label: "Labour", value: "labour" },
                  ],
                  value:
                    fields.category.value === "" ? null : fields.category.value,
                }),
                DateRow(h, {
                  draft: model.picker.issuedDraft,
                  error: fieldError(fields.issuedOn),
                  id: "invoice-issued-on-input",
                  label: "Issued on",
                  month:
                    model.picker.issuedMonth === ""
                      ? issuedOn
                      : model.picker.issuedMonth,
                  onChange: (value) =>
                    InvoicesPageMessageSchema.ChangedField({
                      name: "issuedOn",
                      value,
                    }),
                  onDraftChange: (value) =>
                    InvoicesPageMessageSchema.IssuedDraftChanged({ value }),
                  onMonthChange: (month) =>
                    InvoicesPageMessageSchema.IssuedMonthChanged({ month }),
                  onOpenChange: (open) =>
                    InvoicesPageMessageSchema.IssuedOpenChanged({ open }),
                  open: model.picker.issuedOpen,
                  picks: pastQuickPicks(today),
                  surface,
                  value: issuedOn,
                }),
                ...(notesVisible
                  ? [
                      TextRow(h, {
                        autofocus:
                          model.noteOpen && fields.description.value === "",
                        error: fieldError(fields.description),
                        id: "invoice-description-input",
                        label: "Note",
                        multiline: true,
                        name: "description",
                        onBlur: () =>
                          InvoicesPageMessageSchema.LeftField({
                            name: "description",
                          }),
                        onInput: (value) =>
                          InvoicesPageMessageSchema.ChangedField({
                            name: "description",
                            value,
                          }),
                        optional: true,
                        value: fields.description.value,
                      }),
                    ]
                  : []),
              ],
            }),
            notesVisible
              ? null
              : AddRowButton(h, {
                  label: "Add a note",
                  onPress: InvoicesPageMessageSchema.RevealNote(),
                }),
            errorLine,
            FormActions(h, {
              cancel: {
                label: "Cancel",
                onPress: InvoicesPageMessageSchema.CancelPressed(),
              },
              insetBottom: device.insetBottom,
              keyboardHeight: device.keyboardHeight,
              placement,
              submit: {
                busy: model.saving,
                busyLabel: "Adding...",
                icon: Check,
                id: "submit-invoice-btn",
                label: "Save",
              },
            }),
            FormActionsSpacer(h, {
              insetBottom: device.insetBottom,
              keyboardHeight: device.keyboardHeight,
              placement,
            })
          )
        ),
    }),
    DiscardDialog(h, {
      description: "Your changes to this invoice will be lost.",
      id: "discard-invoice",
      onDiscard: InvoicesPageMessageSchema.DiscardConfirmed(),
      onKeepEditing: InvoicesPageMessageSchema.DiscardKept(),
      open: model.discardOpen,
      saving: model.saving,
    })
  );
};
