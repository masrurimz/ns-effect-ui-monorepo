import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field } from "effect/ui/kit";
import { Pencil, X } from "lucide";

import { Button } from "#ui/button";
import { FieldDescription, FieldError, FieldLabel } from "#ui/field";
import { Input } from "#ui/input";
import { Textarea } from "#ui/textarea";

import { LucideIcon } from "../lucide-icon.ts";
import { FormRowFrame, FormRowLabel, FormRowMessage } from "./form-row.ts";
import type { FormRowSize } from "./form-row.ts";

export interface TextRowOptions<Msg> {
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
  readonly optional?: boolean | undefined;
  readonly help?: string | undefined;
  readonly locked?: boolean | undefined;
  readonly multiline?: boolean | undefined;
  readonly maxLength?: number | undefined;
  readonly prefix?: string | undefined;
  readonly suffix?: string | undefined;
  readonly size?: FormRowSize | undefined;
  readonly enterKeyHint?: string | undefined;
  readonly onBlur?: (() => Msg) | undefined;
  readonly onClear?: (() => Msg) | undefined;
}

export const TextRow = <Msg>(h: Html.H<Msg>, options: TextRowOptions<Msg>) => {
  const size = options.size ?? "row";
  const locked = options.locked === true;
  const hasError = options.error !== undefined && options.error !== "";

  const help =
    options.help !== undefined && options.help !== ""
      ? options.help
      : undefined;

  const counter =
    options.maxLength === undefined
      ? undefined
      : `${options.value.length} / ${options.maxLength}`;

  const showPencil =
    size === "hero" &&
    options.value !== "" &&
    !locked &&
    options.multiline !== true;

  return Field(h, {
    key: options.id,
    props: {
      id: options.id,
      invalid: hasError,
      described: !hasError && help !== undefined,
    },
    view: (field) => {
      const attrs = {
        autocomplete: options.autocomplete,
        autofocus: options.autofocus === true ? "" : undefined,
        enterkeyhint: options.enterKeyHint,
        maxlength:
          options.maxLength === undefined
            ? undefined
            : String(options.maxLength),
        name: options.name,
        placeholder: options.placeholder,
        readonly: locked ? "" : undefined,
      };

      const onBlur = () =>
        options.onBlur === undefined ? undefined : options.onBlur();

      const control =
        options.multiline === true
          ? field
              .control(Textarea(h, { autoResize: true, size }))
              .attrs(attrs)
              .value(options.value)
              .on("input", ({ value }) => options.onInput(value))
              .on("blur", onBlur)
          : field
              .control(
                Input(h, {
                  onUpdate: ({ value }) => options.onInput(value),
                  props: { value: options.value },
                  size,
                })
              )
              .attrs({ ...attrs, type: options.inputType ?? "text" })
              .on("blur", onBlur);

      let messageText: View.Content<Msg> | null = null;

      if (hasError) {
        messageText =
          FieldError(h, field, { size })?.children(
            FormRowMessage(h, { error: options.error })
          ) ?? null;
      } else if (help !== undefined) {
        messageText = FieldDescription(h, field, { size }).children(
          FormRowMessage(h, { help })
        );
      }

      const message =
        hasError || help !== undefined || counter !== undefined
          ? h.div
              .class("flex min-w-0 items-baseline justify-between gap-3")
              .children(
                messageText,
                counter === undefined
                  ? null
                  : h.span
                      .class(
                        "shrink-0 text-detail leading-snug text-muted-foreground tabular-nums"
                      )
                      .children(counter)
              )
          : undefined;

      const edgeSpan = (text: string | undefined) =>
        text === undefined
          ? null
          : h.span
              .class(
                size === "hero"
                  ? "shrink-0 text-lg font-semibold text-muted-foreground"
                  : "shrink-0 text-sm font-medium text-muted-foreground"
              )
              .children(text);

      const clear =
        options.onClear !== undefined && options.value !== "" && !locked
          ? Button(h, {
              onPress: options.onClear(),
              size: "icon",
              variant: "ghost",
            })
              .attr("aria-label", `Clear ${options.label}`)
              .children(LucideIcon(h, { class: "size-4", icon: X }))
          : undefined;

      const pencil =
        clear === undefined && showPencil
          ? h.span
              .class(
                "shrink-0 text-muted-foreground group-focus-within/row:hidden"
              )
              .attr("aria-hidden", "true")
              .children(LucideIcon(h, { class: "size-[18px]", icon: Pencil }))
          : undefined;

      const frame = FormRowFrame(h, {
        control: h.div
          .class("flex min-w-0 items-center gap-2")
          .children(
            edgeSpan(options.prefix),
            control,
            edgeSpan(options.suffix)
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
        trailing: clear ?? pencil,
      });

      return field.root(frame);
    },
  });
};
