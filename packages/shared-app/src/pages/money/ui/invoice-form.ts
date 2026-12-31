import * as Arr from "effect/Array";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import type { DeviceModel } from "../../../shared/device/index.ts";
import {
  ChoiceRow,
  compactInputFor,
  DateRow,
  DiscardDialog,
  FormActions,
  FormActionsSpacer,
  FormCard,
  formPlacementFor,
  MoneyRow,
  PickerCombobox,
  pickerSurface,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import {
  InvoicesPageMessageSchema,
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
    readonly suppliers: readonly string[];
  }
) => {
  const { device, fields, model, suppliers } = options;
  const surface = pickerSurface(compactInputFor(device));
  const placement = formPlacementFor(device);

  const fieldError = (field: (typeof fields)["amount"]): string | undefined =>
    Predicate.isTagged("Invalid")(field) ? field.errors[0] : undefined;

  const issuedOn = issuedOnOrToday(fields.issuedOn.value, device.timeZone);

  const errorLine = h.p
    .attr("role", "alert")
    .class("m-0 text-sm text-destructive empty:hidden")
    .children(model.error === "" ? null : model.error);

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
              ],
            }),
            FormCard(h, {
              children: [
                PickerCombobox(h, {
                  error: fieldError(fields.supplier),
                  id: "invoice-supplier-combobox",
                  insetBottom: device.insetBottom,
                  items: Arr.map(suppliers, (supplier) => ({
                    label: supplier,
                    value: supplier,
                  })),
                  keyboardHeight: device.keyboardHeight,
                  label: "Supplier",
                  look: "row",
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
                  surface,
                  value: issuedOn,
                }),
                TextRow(h, {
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
              ],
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
