import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Field, OTPField } from "effect/ui/kit";
import type * as Validation from "effect/ui/Validation";
import { CircleAlert, Eye, EyeOff } from "lucide";

import { Button } from "#ui/button";
import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
import type { FieldParts } from "#ui/field";
import { Input, InputGroup } from "#ui/input";
import { OTPFieldInput, OTPFieldRoot } from "#ui/otp-field";

import { LucideIcon } from "../ui/blocks/lucide-icon.ts";
import type { AuthFailureReason } from "./auth-failure.ts";

export interface CodeStepFailure {
  readonly clearsCode: boolean;
  readonly text: string;
}

export const codeRequestErrorText = (
  reason: AuthFailureReason
): CodeStepFailure =>
  Match.value(reason).pipe(
    Match.tag("Network", () => ({
      clearsCode: false,
      text: "Cannot reach the server. Check your connection.",
    })),
    Match.tag("RateLimited", (failure) => ({
      clearsCode: false,
      text: failure.message,
    })),
    Match.tag("Rejected", () => ({
      clearsCode: false,
      text: "We could not send a code to that address. Check the address and try again.",
    })),
    Match.tag("InvalidCode", (failure) => ({
      clearsCode: true,
      text: failure.message,
    })),
    Match.tag("ExpiredCode", (failure) => ({
      clearsCode: true,
      text: failure.message,
    })),
    Match.tag("TooManyAttempts", (failure) => ({
      clearsCode: true,
      text: failure.message,
    })),
    Match.tag("Unauthorized", (failure) => ({
      clearsCode: false,
      text: failure.message,
    })),
    Match.tag("Forbidden", () => ({
      clearsCode: false,
      text: "We could not send a code. Try again.",
    })),
    Match.tag("DecodeFailed", () => ({
      clearsCode: false,
      text: "We could not send a code. Try again.",
    })),
    Match.exhaustive
  );

export const codeVerifyErrorText = (
  reason: AuthFailureReason
): CodeStepFailure =>
  Match.value(reason).pipe(
    Match.tag("InvalidCode", (failure) => ({
      clearsCode: true,
      text: failure.message,
    })),
    Match.tag("ExpiredCode", (failure) => ({
      clearsCode: true,
      text: failure.message,
    })),
    Match.tag("TooManyAttempts", (failure) => ({
      clearsCode: true,
      text: failure.message,
    })),
    Match.tag("Network", () => ({
      clearsCode: false,
      text: "Cannot reach the server. Check your connection.",
    })),
    Match.tag("RateLimited", (failure) => ({
      clearsCode: false,
      text: failure.message,
    })),
    Match.tag("Unauthorized", (failure) => ({
      clearsCode: false,
      text: failure.message,
    })),
    Match.tag("Rejected", (failure) => ({
      clearsCode: false,
      text: failure.message,
    })),
    Match.tag("Forbidden", () => ({
      clearsCode: false,
      text: "That code is not right. Check the code and try again.",
    })),
    Match.tag("DecodeFailed", () => ({
      clearsCode: false,
      text: "That code is not right. Check the code and try again.",
    })),
    Match.exhaustive
  );

export const formatWait = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${Str.padStart(String(seconds % 60), 2, "0")}`;

export interface AuthStepTextFieldOptions<Msg> {
  readonly autocomplete: string;
  readonly error?: string | undefined;
  readonly field: Validation.Field<string>;
  readonly id: string;
  readonly inputType: string;
  readonly label: string;
  readonly name: string;
  readonly onInput: (value: string) => Msg;
  readonly placeholder: string;
  readonly value: string;
}

export const AuthStepTextField = <Msg>(
  h: Html.H<Msg>,
  options: AuthStepTextFieldOptions<Msg>
) => {
  const { field } = options;

  const errorText = Predicate.isTagged("Invalid")(field)
    ? field.errors[0]
    : options.error;

  const hasError = errorText !== undefined && errorText !== "";

  const textFieldProps = {
    id: options.id,
    invalid: hasError ? true : undefined,
  };

  return Field(h, {
    key: options.id,
    props: textFieldProps,
    view: (fieldParts: FieldParts) =>
      FieldRoot(h, fieldParts).children(
        FieldLabel(h, fieldParts).children(options.label),
        fieldParts
          .control(
            Input(h, {
              onUpdate: ({ value }) => options.onInput(value),
              props: { value: options.value },
              size: "touch",
            })
          )
          .attrs({
            autocomplete: options.autocomplete,
            name: options.name,
            placeholder: options.placeholder,
            type: options.inputType,
          }),
        hasError
          ? (FieldError(h, fieldParts)?.children(
              h.span.class("flex gap-1.5 text-sm text-destructive").children(
                LucideIcon(h, {
                  class: "mt-0.5 size-4 shrink-0",
                  icon: CircleAlert,
                }),
                h.span.children(errorText ?? "")
              )
            ) ?? null)
          : null
      ),
  });
};

export interface AuthStepPasswordFieldOptions<Msg> {
  readonly autocomplete: string;
  readonly field: Validation.Field<Redacted.Redacted>;
  readonly id: string;
  readonly label: string;
  readonly labelAsideText: string;
  readonly name: string;
  readonly onInput: (value: string) => Msg;
  readonly onLabelAside: Msg;
  readonly onToggleVisibility: Msg;
  readonly placeholder: string;
  readonly showPassword: boolean;
  readonly value: Redacted.Redacted;
}

export const AuthStepPasswordField = <Msg>(
  h: Html.H<Msg>,
  options: AuthStepPasswordFieldOptions<Msg>
) => {
  const { field } = options;

  const hasError = Predicate.isTagged("Invalid")(field);

  const passwordFieldProps = {
    described: false,
    id: options.id,
    invalid: hasError ? true : undefined,
  };

  return Field(h, {
    key: options.id,
    props: passwordFieldProps,
    view: (fieldParts: FieldParts) =>
      FieldRoot(h, fieldParts).children(
        h.div.class("flex items-center justify-between gap-3").children(
          FieldLabel(h, fieldParts).children(options.label),
          Button(h, {
            class: "-my-2.5",
            onPress: options.onLabelAside,
            size: "touch-link",
            variant: "link",
          }).children(options.labelAsideText)
        ),
        InputGroup(h, { size: "field" })
          .attr("data-invalid", hasError ? "" : undefined)
          .children(
            fieldParts
              .control(
                Input(h, {
                  onUpdate: ({ value }) => options.onInput(value),
                  props: { value: Redacted.value(options.value) },
                  size: "grouped",
                })
              )
              .attrs({
                autocomplete: options.autocomplete,
                name: options.name,
                placeholder: options.placeholder,
                type: options.showPassword ? "text" : "password",
              }),
            Button(h, {
              onPress: options.onToggleVisibility,
              size: "touch-icon",
              variant: "ghost",
            })
              .id(`${options.id}-toggle`)
              .attr(
                "aria-label",
                options.showPassword ? "Hide password" : "Show password"
              )
              .attr("aria-pressed", options.showPassword ? "true" : "false")
              .children(
                LucideIcon(h, {
                  class: "size-5 shrink-0",
                  icon: options.showPassword ? EyeOff : Eye,
                })
              )
          ),
        hasError
          ? (FieldError(h, fieldParts)?.children(
              h.span.class("flex gap-1.5 text-sm text-destructive").children(
                LucideIcon(h, {
                  class: "mt-0.5 size-4 shrink-0",
                  icon: CircleAlert,
                }),
                h.span.children(field.errors[0])
              )
            ) ?? null)
          : null
      ),
  });
};

export interface AuthAddressPillOptions<Msg> {
  readonly email: string;
  readonly onChange?: Msg | undefined;
}

export const AuthAddressPill = <Msg>(
  h: Html.H<Msg>,
  options: AuthAddressPillOptions<Msg>
) =>
  h.div
    .class(
      "flex min-w-0 items-center justify-between gap-3 rounded-lg bg-muted px-3.5 py-1 text-foreground"
    )
    .children(
      h.span
        .class("min-w-0 truncate text-sm font-medium")
        .children(options.email),
      options.onChange === undefined
        ? null
        : Button(h, {
            class: "-my-2.5 shrink-0",
            onPress: options.onChange,
            size: "touch-link",
            variant: "link",
          })
            .id("change-email-btn")
            .children("Change")
    );

export interface AuthCodeFieldOptions<Msg> {
  readonly disabled: boolean;
  readonly field: Validation.Field<Redacted.Redacted>;
  readonly id: string;
  readonly onCompleted: Msg;
  readonly onUpdate: (value: Redacted.Redacted) => Msg;
  readonly value: Redacted.Redacted;
}

export const AuthCodeField = <Msg>(
  h: Html.H<Msg>,
  options: AuthCodeFieldOptions<Msg>
) => {
  const { field } = options;

  const hasError = Predicate.isTagged("Invalid")(field);

  const codeFieldProps = {
    described: false,
    id: options.id,
    invalid: hasError ? true : undefined,
  };

  return Field(h, {
    key: options.id,
    props: codeFieldProps,
    view: (fieldParts: FieldParts) =>
      FieldRoot(h, fieldParts).children(
        OTPField(h, {
          props: {
            autoComplete: "one-time-code",
            autoSubmit: true,
            disabled: options.disabled,
            id: options.id,
            inputMode: "numeric",
            length: 6,
            name: "code",
            required: true,
            validationType: "numeric",
            value: options.value,
          },
          onEmit: {
            Updated: ({ value }) => options.onUpdate(value),
            Completed: () => options.onCompleted,
            Rejected: () => options.onUpdate(options.value),
          },
          view: (otpField) =>
            OTPFieldRoot(h, otpField, {
              element: fieldParts.group(h.div),
            }).children(
              fieldParts.legend(h.div.class("sr-only")).children("Code"),
              Arr.map([0, 1, 2, 3, 4, 5], (index) =>
                OTPFieldInput(h, otpField, {
                  element: fieldParts.member(
                    Input(h, {
                      props: {
                        value: Redacted.value(options.value)[index] ?? "",
                      },
                    })
                  ),
                  index,
                  length: 6,
                  size: "code",
                })
              )
            ),
        }),
        hasError
          ? (FieldError(h, fieldParts)?.children(
              h.span.class("flex gap-1.5 text-sm text-destructive").children(
                LucideIcon(h, {
                  class: "mt-0.5 size-4 shrink-0",
                  icon: CircleAlert,
                }),
                h.span.children(field.errors[0])
              )
            ) ?? null)
          : null
      ),
  });
};
