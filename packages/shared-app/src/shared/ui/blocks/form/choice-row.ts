import * as Arr from "effect/Array";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field, RadioGroup } from "effect/ui/kit";

import { FieldDescription, FieldError, FieldLegend } from "#ui/field";
import { RadioGroupRadio, RadioGroupRoot } from "#ui/radio-group";

import { FormRowFrame, FormRowLabel, FormRowMessage } from "./form-row.ts";

export interface ChoiceRowOption {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
  /** Pressing this option again reports it again, to reopen what it opened. */
  readonly repeats?: boolean | undefined;
}

export interface ChoiceRowOptions<Msg> {
  readonly error?: string | undefined;
  readonly help?: string | undefined;
  readonly id?: string | undefined;
  readonly label: string;
  readonly leading?: View.Content<Msg> | undefined;
  readonly locked?: boolean | undefined;
  readonly name?: string | undefined;
  readonly onPicked: (value: string) => Msg;
  readonly optional?: boolean | undefined;
  /** Two to four options, shown side by side with equal widths. */
  readonly options: readonly ChoiceRowOption[];
  readonly value: string | null;
}

/**
 * A few-choice field: two to four options shown directly as segments in a
 * form row, one value of the form, so the group keeps radio semantics. The
 * kit group owns arrow keys, roving focus and the picked value; this block
 * owns the label, the message and the row.
 */
export const ChoiceRow = <Msg>(
  h: Html.H<Msg>,
  options: ChoiceRowOptions<Msg>
) => {
  const hasError = options.error !== undefined && options.error !== "";

  const help =
    options.help !== undefined && options.help !== ""
      ? options.help
      : undefined;

  return Field(h, {
    key: options.id ?? options.name ?? "choice-row",
    props: {
      described: !hasError && help !== undefined,
      disabled: options.locked ?? false,
      id: options.id,
      invalid: hasError,
    },
    view: (field) => {
      const control = RadioGroup(h, {
        onEmit: {
          Picked: ({ value }) => options.onPicked(value),
        },
        props: {
          disabled: field.disabled,
          items: Arr.map(options.options, (option) =>
            option.disabled === undefined
              ? { value: option.value }
              : { disabled: option.disabled, value: option.value }
          ),
          name: options.name,
          value: options.value,
        },
        view: (radioGroup) =>
          field
            .group(RadioGroupRoot(h, radioGroup, { orientation: "segments" }))
            .children(
              Arr.map(options.options, (option) => {
                const segment = field.member(
                  RadioGroupRadio(h, radioGroup, {
                    value: option.value,
                    variant: "segment",
                  })
                );

                return (
                  option.repeats === true && option.value === options.value
                    ? segment.on("click", options.onPicked(option.value))
                    : segment
                ).children(option.label);
              })
            ),
      });

      let message: View.Content<Msg> | null = null;

      if (hasError) {
        message =
          FieldError(h, field)?.children(
            FormRowMessage(h, { error: options.error })
          ) ?? null;
      } else if (help !== undefined) {
        message = FieldDescription(h, field).children(
          FormRowMessage(h, { help })
        );
      }

      const frame = FormRowFrame(h, {
        label: FieldLegend(h, field, { size: "row" }).children(
          FormRowLabel(h, {
            label: options.label,
            optional: options.optional ?? false,
          })
        ),
        control,
        leading: options.leading,
        message: message ?? undefined,
        invalid: hasError,
        locked: options.locked ?? false,
      });

      return field.root(frame);
    },
  });
};
