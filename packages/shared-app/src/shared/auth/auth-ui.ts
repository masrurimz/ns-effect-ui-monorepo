import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Field } from "effect/ui/kit";
import type * as Validation from "effect/ui/Validation";
import { Check, CircleAlert, Eye, EyeOff } from "lucide";

import { Button } from "#ui/button";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "#ui/field";
import type { FieldParts } from "#ui/field";
import { Input, InputGroup } from "#ui/input";

import { TextField } from "../ui/blocks/form-field.ts";
import { LucideIcon } from "../ui/blocks/lucide-icon.ts";
import type { AuthFailureReason } from "./auth-failure.ts";
import { MIN_PASSWORD_LENGTH } from "./password.ts";

export const emailLooksValid = (value: string) => {
  const email = Str.trim(value);

  return email !== "" && Str.includes(email, "@");
};

export const authFailureMessage = (reason: AuthFailureReason): string =>
  Match.value(reason).pipe(
    Match.tag(
      "DecodeFailed",
      () => "The server returned an unexpected response."
    ),
    Match.tag("ExpiredCode", (failure) => failure.message),
    Match.tag("Forbidden", (failure) =>
      failure.rules.length > 0
        ? `Not allowed: ${Arr.join(failure.rules, ", ")}`
        : "You are not allowed to sign in."
    ),
    Match.tag("InvalidCode", (failure) => failure.message),
    Match.tag(
      "Network",
      () => "Cannot reach the server. Check your connection."
    ),
    Match.tag("RateLimited", (failure) => failure.message),
    Match.tag("Rejected", (failure) => failure.message),
    Match.tag("TooManyAttempts", (failure) => failure.message),
    Match.tag("Unauthorized", (failure) => failure.message),
    Match.exhaustive
  );

export const authFailureTarget = (
  reason: AuthFailureReason
): "email" | "password" =>
  Predicate.isTagged("Rejected")(reason) &&
  Str.includes(reason.message, "already has an account")
    ? "email"
    : "password";

export interface AuthFieldErrorOptions {
  readonly id: string;
  readonly text: string;
}

export const AuthFieldError = <Msg>(
  h: Html.H<Msg>,
  options: AuthFieldErrorOptions
) =>
  h.p
    .id(options.id)
    .attr("role", "alert")
    .class("flex gap-1.5 text-sm text-destructive")
    .children(
      LucideIcon(h, { class: "mt-0.5 size-4 shrink-0", icon: CircleAlert }),
      h.span.children(options.text)
    );

export interface AuthTextFieldOptions<Msg> {
  readonly autocomplete: string;
  readonly field?: Validation.Field<string> | undefined;
  readonly error?: string | undefined;
  readonly id: string;
  readonly inputType: string;
  readonly label: string;
  readonly name: string;
  readonly onInput: (value: string) => Msg;
  readonly placeholder: string;
  readonly value: string;
}

export const AuthTextField = <Msg>(
  h: Html.H<Msg>,
  options: AuthTextFieldOptions<Msg>
) => {
  if (options.field === undefined) {
    return TextField(h, {
      autocomplete: options.autocomplete,
      error: options.error,
      id: options.id,
      inputType: options.inputType,
      label: options.label,
      name: options.name,
      onInput: options.onInput,
      placeholder: options.placeholder,
      value: options.value,
    });
  }

  const { field } = options;

  const hasError = Predicate.isTagged("Invalid")(field);

  const textFieldProps = {
    id: options.id,
    invalid: hasError ? true : undefined,
  };

  return Field(h, {
    key: options.id,
    props: textFieldProps,
    view: (fieldParts) =>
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
                h.span.children(field.errors[0])
              )
            ) ?? null)
          : null
      ),
  });
};

export interface AuthPasswordFieldOptions<Msg> {
  readonly autocomplete: string;
  readonly field: Validation.Field<Redacted.Redacted>;
  readonly id: string;
  readonly label: string;
  readonly labelAsideText?: string | undefined;
  readonly name: string;
  readonly onInput: (value: string) => Msg;
  readonly onLabelAside?: Msg | undefined;
  readonly onToggleVisibility: Msg;
  readonly placeholder: string;
  readonly showLengthHint: boolean;
  readonly showPassword: boolean;
  readonly value: Redacted.Redacted;
}

export const AuthPasswordField = <Msg>(
  h: Html.H<Msg>,
  options: AuthPasswordFieldOptions<Msg>
) => {
  const { field } = options;

  const error = Predicate.isTagged("Invalid")(field) ? field.errors[0] : "";

  const hasError = error !== "";

  const showsHint = !hasError && options.showLengthHint;

  const longEnough =
    Redacted.value(options.value).length >= MIN_PASSWORD_LENGTH;

  const below = (fieldParts: FieldParts) => {
    if (hasError) {
      return (
        FieldError(h, fieldParts)?.children(
          h.span.class("flex gap-1.5 text-sm text-destructive").children(
            LucideIcon(h, {
              class: "mt-0.5 size-4 shrink-0",
              icon: CircleAlert,
            }),
            h.span.children(error)
          )
        ) ?? null
      );
    }

    if (!showsHint) {
      return null;
    }

    return FieldDescription(h, fieldParts).children(
      h.span
        .class("flex items-center gap-1.5 text-sm text-muted-foreground")
        .children(
          longEnough
            ? LucideIcon(h, { class: "size-4 shrink-0", icon: Check })
            : null,
          `At least ${MIN_PASSWORD_LENGTH} characters`
        )
    );
  };

  const passwordFieldProps = {
    described: showsHint,
    id: options.id,
    invalid: hasError ? true : undefined,
  };

  return Field(h, {
    key: options.id,
    props: passwordFieldProps,
    view: (fieldParts) =>
      FieldRoot(h, fieldParts).children(
        h.div.class("flex items-center justify-between gap-3").children(
          FieldLabel(h, fieldParts).children(options.label),
          options.labelAsideText === undefined ||
            options.onLabelAside === undefined
            ? null
            : Button(h, {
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
        below(fieldParts)
      ),
  });
};
