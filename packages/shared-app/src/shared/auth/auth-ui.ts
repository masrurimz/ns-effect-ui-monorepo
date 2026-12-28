import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Field } from "effect/ui/kit";
import { Check, CircleAlert, Eye, EyeOff, Link2Off, Mail } from "lucide";

import { Button } from "#ui/button";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "#ui/field";
import { Input, InputGroup } from "#ui/input";

import { TextField } from "../ui/blocks/form-field.ts";
import { LucideIcon } from "../ui/blocks/lucide-icon.ts";
import type { AuthFailureReason } from "./auth-failure.ts";
import { MIN_PASSWORD_LENGTH } from "./password.ts";

export interface AuthFailureErrors {
  readonly emailError: string;
  readonly formError: string;
  readonly passwordError: string;
}

export const authFailureErrors = (
  reason: AuthFailureReason
): AuthFailureErrors =>
  Match.value(reason).pipe(
    Match.tag("DecodeFailed", () => ({
      emailError: "",
      formError: "The server returned an unexpected response.",
      passwordError: "",
    })),
    Match.tag("Forbidden", (failure) => ({
      emailError: "",
      formError:
        failure.rules.length > 0
          ? `Not allowed: ${Arr.join(failure.rules, ", ")}`
          : "You are not allowed to sign in.",
      passwordError: "",
    })),
    Match.tag("Network", () => ({
      emailError: "",
      formError: "Cannot reach the server. Check your connection.",
      passwordError: "",
    })),
    Match.tag("RateLimited", (failure) => ({
      emailError: "",
      formError: failure.message,
      passwordError: "",
    })),
    Match.tag("Rejected", (failure) =>
      Str.includes(failure.message, "already has an account")
        ? { emailError: failure.message, formError: "", passwordError: "" }
        : { emailError: "", formError: failure.message, passwordError: "" }
    ),
    Match.tag("Unauthorized", (failure) => ({
      emailError: "",
      formError: "",
      passwordError: failure.message,
    })),
    Match.exhaustive
  );

export type AuthMarkVariant = "brand" | "mail" | "warn";

const markLooks = {
  brand:
    "flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground",
  mail: "flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-foreground",
  warn: "flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-destructive",
} as const;

const markIcons = { brand: Check, mail: Mail, warn: Link2Off } as const;

export const AuthMark = <Msg>(h: Html.H<Msg>, variant: AuthMarkVariant) =>
  h.div
    .attr("aria-hidden", "true")
    .class(markLooks[variant])
    .children(
      LucideIcon(h, { class: "size-6 shrink-0", icon: markIcons[variant] })
    );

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
  readonly error: string;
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
) =>
  TextField(h, {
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

export interface AuthPasswordFieldOptions<Msg> {
  readonly autocomplete: string;
  readonly error: string;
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
  readonly value: string;
}

export const AuthPasswordField = <Msg>(
  h: Html.H<Msg>,
  options: AuthPasswordFieldOptions<Msg>
) => {
  const hasError = options.error !== "";

  const showsHint = !hasError && options.showLengthHint;

  const longEnough = options.value.length >= MIN_PASSWORD_LENGTH;

  return Field(h, {
    key: options.id,
    props: {
      described: showsHint,
      id: options.id,
      invalid: hasError,
    },
    view: (field) => {
      let below = null;

      if (hasError) {
        below =
          FieldError(h, field)?.children(
            h.span.class("flex gap-1.5 text-sm text-destructive").children(
              LucideIcon(h, {
                class: "mt-0.5 size-4 shrink-0",
                icon: CircleAlert,
              }),
              h.span.children(options.error)
            )
          ) ?? null;
      } else if (showsHint) {
        below = FieldDescription(h, field).children(
          h.span
            .class("flex items-center gap-1.5 text-sm text-muted-foreground")
            .children(
              longEnough
                ? LucideIcon(h, { class: "size-4 shrink-0", icon: Check })
                : null,
              `At least ${MIN_PASSWORD_LENGTH} characters`
            )
        );
      }

      return FieldRoot(h, field).children(
        h.div.class("flex items-center justify-between gap-3").children(
          FieldLabel(h, field).children(options.label),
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
          .attr("data-invalid", (options.error ?? "") === "" ? undefined : "")
          .children(
            field
              .control(
                Input(h, {
                  onUpdate: ({ value }) => options.onInput(value),
                  props: { value: options.value },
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
        below
      );
    },
  });
};
