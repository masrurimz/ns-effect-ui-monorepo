import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field } from "effect/ui/kit";
import { X } from "lucide";

import { digitsOnly, groupDigits, idrAmountWords } from "#lib/idr";
import { Button } from "#ui/button";
import { FieldDescription, FieldError, FieldLabel } from "#ui/field";
import { Input } from "#ui/input";

import { LucideIcon } from "../lucide-icon.ts";
import { FormRowFrame, FormRowLabel, FormRowMessage } from "./form-row.ts";
import type { FormRowSize } from "./form-row.ts";

export interface MoneyRowOptions<Msg> {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onInput: (value: string) => Msg;
  readonly name?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly error?: string | undefined;
  readonly help?: string | undefined;
  readonly optional?: boolean | undefined;
  readonly locked?: boolean | undefined;
  readonly size?: FormRowSize | undefined;
  readonly autofocus?: boolean | undefined;
  readonly enterKeyHint?: string | undefined;
  readonly onBlur?: (() => Msg) | undefined;
  readonly onClear?: (() => Msg) | undefined;
  readonly showWords?: boolean | undefined;
}

export const MoneyRow = <Msg>(
  h: Html.H<Msg>,
  options: MoneyRowOptions<Msg>
) => {
  const size = options.size ?? "row";
  const locked = options.locked === true;
  const digits = digitsOnly(options.value);
  const grouped = groupDigits(digits);
  const hasError = options.error !== undefined && options.error !== "";

  const words =
    options.showWords === false || digits.length < 5
      ? undefined
      : idrAmountWords(digits);

  const help = options.help ?? (words === "" ? undefined : words);

  return Field(h, {
    key: options.id,
    props: {
      id: options.id,
      invalid: hasError,
      described: !hasError && help !== undefined,
    },
    view: (field) => {
      const control = field
        .control(
          Input(h, {
            onUpdate: ({ value }) => options.onInput(digitsOnly(value)),
            props: { value: grouped },
            size,
          })
        )
        .attrs({
          autofocus: options.autofocus === true ? "" : undefined,
          enterkeyhint: options.enterKeyHint,
          inputmode: "numeric",
          name: options.name,
          placeholder: options.placeholder ?? "0",
          readonly: locked ? "" : undefined,
          type: "text",
        })
        .on("blur", () =>
          options.onBlur === undefined ? undefined : options.onBlur()
        );

      let message: View.Content<Msg> | undefined;

      if (hasError) {
        message =
          FieldError(h, field, { size })?.children(
            FormRowMessage(h, { error: options.error })
          ) ?? undefined;
      } else if (help !== undefined) {
        message = FieldDescription(h, field, { size }).children(
          FormRowMessage(h, { help })
        );
      }

      const clear =
        options.onClear !== undefined && digits !== "" && !locked
          ? Button(h, {
              onPress: options.onClear(),
              size: "icon",
              variant: "ghost",
            })
              .attr("aria-label", `Clear ${options.label}`)
              .children(LucideIcon(h, { class: "size-4", icon: X }))
          : undefined;

      const frame = FormRowFrame(h, {
        control: h.div
          .class("flex min-w-0 items-center gap-2")
          .children(
            h.span
              .class(
                size === "hero"
                  ? "shrink-0 text-lg font-semibold text-muted-foreground"
                  : "shrink-0 text-sm font-medium text-muted-foreground"
              )
              .children("IDR"),
            control
          ),
        invalid: hasError,
        label: FieldLabel(h, field, { size }).children(
          FormRowLabel(h, {
            label: options.label,
            optional: options.optional,
          })
        ),
        locked,
        message,
        size,
        trailing: clear,
      });

      return field.root(frame);
    },
  });
};
