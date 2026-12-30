import type { Html } from "effect/ui/html";
import { Field } from "effect/ui/kit";
import { CircleAlert } from "lucide";

import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
import { Input } from "#ui/input";

import { LucideIcon } from "./lucide-icon.ts";

export interface TextFieldOptions<Msg> {
  readonly autocomplete?: string | undefined;
  readonly autofocus?: boolean | undefined;
  readonly error?: string | undefined;
  readonly id: string;
  readonly inputType?: string | undefined;
  readonly label: string;
  readonly name?: string | undefined;
  readonly onInput: (value: string) => Msg;
  readonly placeholder?: string | undefined;
  readonly value: string;
}

export const TextField = <Msg>(
  h: Html.H<Msg>,
  options: TextFieldOptions<Msg>
) => {
  const hasError = options.error !== undefined && options.error !== "";

  return Field(h, {
    key: options.id,
    props: { id: options.id, invalid: hasError },
    view: (field) =>
      FieldRoot(h, field).children(
        FieldLabel(h, field).children(options.label),
        field
          .control(
            Input(h, {
              onUpdate: ({ value }) => options.onInput(value),
              props: { value: options.value },
              size: "touch",
            })
          )
          .attrs({
            autocomplete: options.autocomplete,
            autofocus: options.autofocus === true ? "" : undefined,
            name: options.name,
            placeholder: options.placeholder,
            type: options.inputType ?? "text",
          }),
        hasError
          ? (FieldError(h, field)?.children(
              h.span.class("flex gap-1.5 text-sm text-destructive").children(
                LucideIcon(h, {
                  class: "mt-0.5 size-4 shrink-0",
                  icon: CircleAlert,
                }),
                h.span.children(options.error ?? "")
              )
            ) ?? null)
          : null
      ),
  });
};
