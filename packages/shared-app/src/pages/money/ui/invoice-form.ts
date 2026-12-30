import * as Arr from "effect/Array";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";
import { Field, Form } from "effect/ui/kit";

import { Button } from "#ui/button";
import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
import { Textarea } from "#ui/textarea";

import type { DeviceModel } from "../../../shared/device/index.ts";
import {
  compactInputFor,
  PickerCombobox,
  PickerSelect,
  pickerSurface,
  SectionTitle,
  TextField,
} from "../../../shared/ui/blocks/index.ts";
import { InvoicesPageMessageSchema } from "./invoices-schema.ts";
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

  const fieldError = (field: (typeof fields)["amount"]): string | undefined =>
    Predicate.isTagged("Invalid")(field) ? field.errors[0] : undefined;

  const pickerError = (field: (typeof fields)["amount"]) => {
    const message = fieldError(field);

    return message === undefined
      ? null
      : h.p
          .attr("role", "alert")
          .class("m-0 text-xs leading-normal text-destructive")
          .children(message);
  };

  return h.div.class("flex flex-col gap-4 p-4").children(
    SectionTitle(h, "Add invoice"),
    Form(h, {
      onEmit: {
        Submitted: () => InvoicesPageMessageSchema.SubmittedInvoice(),
      },
      view: (form) =>
        form.root(
          h.form.class("flex flex-col gap-4").children(
            PickerCombobox(h, {
              id: "invoice-supplier-combobox",
              insetBottom: device.insetBottom,
              items: Arr.map(suppliers, (supplier) => ({
                label: supplier,
                value: supplier,
              })),
              keyboardHeight: device.keyboardHeight,
              label: "Supplier",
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
              placeholder: "Supplier",
              query: model.picker.supplierQuery,
              surface,
              value:
                fields.supplier.value === "" ? null : fields.supplier.value,
            }),
            pickerError(fields.supplier),
            PickerSelect(h, {
              id: "invoice-category-select",
              insetBottom: device.insetBottom,
              items: [
                { label: "Materials", value: "materials" },
                { label: "Labour", value: "labour" },
              ],
              keyboardHeight: device.keyboardHeight,
              label: "Category",
              onOpenChange: (open) =>
                open
                  ? InvoicesPageMessageSchema.RequestedOpenCategory()
                  : InvoicesPageMessageSchema.RequestedCloseCategory(),
              onPicked: (value) =>
                InvoicesPageMessageSchema.PickedCategory({
                  value,
                }),
              open: model.picker.categoryOpen,
              placeholder: "Pick a category",
              surface,
              value: fields.category.value,
            }),
            pickerError(fields.category),
            TextField(h, {
              error: fieldError(fields.amount),
              id: "invoice-amount-input",
              inputType: "number",
              label: "Amount (IDR)",
              name: "amount",
              onInput: (value) =>
                InvoicesPageMessageSchema.ChangedField({
                  name: "amount",
                  value,
                }),
              placeholder: "12500000",
              value: fields.amount.value,
            }),
            TextField(h, {
              error: fieldError(fields.issuedOn),
              id: "invoice-issued-on-input",
              inputType: "date",
              label: "Issued on",
              name: "issuedOn",
              onInput: (value) =>
                InvoicesPageMessageSchema.ChangedField({
                  name: "issuedOn",
                  value,
                }),
              value: fields.issuedOn.value,
            }),
            Field(h, {
              key: "invoice-description-field",
              props: { id: "invoice-description-input" },
              view: (field) =>
                FieldRoot(h, field).children(
                  FieldLabel(h, field).children("Description"),
                  field
                    .control(
                      Textarea(h)
                        .value(fields.description.value)
                        .on("input", ({ value }: { readonly value: string }) =>
                          InvoicesPageMessageSchema.ChangedField({
                            name: "description",
                            value,
                          })
                        )
                    )
                    .attr("id", "invoice-description-input"),
                  fieldError(fields.description) === undefined
                    ? null
                    : FieldError(h, field)?.children(
                        fieldError(fields.description) ?? ""
                      )
                ),
            }),
            Button(h, {
              props: {
                disabled: model.saving,
                type: "submit",
              },
              size: "touch",
            })
              .id("submit-invoice-btn")
              .children(model.saving ? "Adding…" : "Save invoice"),
            Button(h, {
              onPress: InvoicesPageMessageSchema.OpenedCloseAdd(),
              size: "touch",
              variant: "secondary",
            })
              .id("cancel-invoice-btn")
              .children("Cancel")
          )
        ),
    }),
    h.p
      .attr("role", "alert")
      .class("m-0 text-sm text-destructive")
      .children(model.error === "" ? null : model.error)
  );
};
