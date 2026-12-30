import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Match from "effect/Match";
import type * as Redacted from "effect/Redacted";
import * as Str from "effect/String";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field, OTPField } from "effect/ui/kit";
import { CircleAlert, Eye, EyeOff } from "lucide";

import { Button } from "#ui/button";
import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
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

const firstInputIn = (node: Element): HTMLElement | null => {
  for (let index = 0; index < node.children.length; index += 1) {
    const child = node.children.item(index);

    if (child === null) {
      continue;
    }

    if (child instanceof HTMLElement && child.tagName === "INPUT") {
      return child;
    }

    const nested = firstInputIn(child);

    if (nested !== null) {
      return nested;
    }
  }

  return null;
};

const FocusFirstFieldMountFactory = Mount.make(
  "AuthStepFocusFirstField",
  { args: {} },
  (node: Element) =>
    Effect.sync(() => {
      const input = firstInputIn(node);

      if (input !== null) {
        input.focus();
      }
    })
);

export const FocusFirstFieldMount = FocusFirstFieldMountFactory({}).pipe(
  Mount.map(() => Component.noop)
);

export const formatWait = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${Str.padStart(String(seconds % 60), 2, "0")}`;

export interface AuthStepTextFieldOptions<Msg> {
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

export const AuthStepTextField = <Msg>(
  h: Html.H<Msg>,
  options: AuthStepTextFieldOptions<Msg>
) => {
  const hasError = options.error !== "";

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
            autofocus: "",
            autocomplete: options.autocomplete,
            name: options.name,
            placeholder: options.placeholder,
            type: options.inputType,
          }),
        hasError
          ? (FieldError(h, field)?.children(
              h.span.class("flex gap-1.5 text-sm text-destructive").children(
                LucideIcon(h, {
                  class: "mt-0.5 size-4 shrink-0",
                  icon: CircleAlert,
                }),
                h.span.children(options.error)
              )
            ) ?? null)
          : null
      ),
  });
};

export interface AuthStepPasswordFieldOptions<Msg> {
  readonly autocomplete: string;
  readonly error: string;
  readonly id: string;
  readonly label: string;
  readonly labelAsideText: string;
  readonly name: string;
  readonly onInput: (value: string) => Msg;
  readonly onLabelAside: Msg;
  readonly onToggleVisibility: Msg;
  readonly placeholder: string;
  readonly showPassword: boolean;
  readonly value: string;
}

export const AuthStepPasswordField = <Msg>(
  h: Html.H<Msg>,
  options: AuthStepPasswordFieldOptions<Msg>
) => {
  const hasError = options.error !== "";

  return Field(h, {
    key: options.id,
    props: { described: false, id: options.id, invalid: hasError },
    view: (field) =>
      FieldRoot(h, field).children(
        h.div.class("flex items-center justify-between gap-3").children(
          FieldLabel(h, field).children(options.label),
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
            field
              .control(
                Input(h, {
                  onUpdate: ({ value }) => options.onInput(value),
                  props: { value: options.value },
                  size: "grouped",
                })
              )
              .attrs({
                autofocus: "",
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
          ? (FieldError(h, field)?.children(
              h.span.class("flex gap-1.5 text-sm text-destructive").children(
                LucideIcon(h, {
                  class: "mt-0.5 size-4 shrink-0",
                  icon: CircleAlert,
                }),
                h.span.children(options.error)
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
  readonly epoch: number;
  readonly id: string;
  readonly invalid: boolean;
  readonly onCompleted: Msg;
  readonly onUpdate: (value: Redacted.Redacted) => Msg;
  readonly value: Redacted.Redacted;
}

export const AuthCodeField = <Msg>(
  h: Html.H<Msg>,
  options: AuthCodeFieldOptions<Msg>
) =>
  h.div
    .key(`code-${options.epoch}`)
    .onMount(FocusFirstFieldMount)
    .children(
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
        view: (otpField) => {
          const root = OTPFieldRoot(h, otpField).attr("aria-label", "Code");

          const marked = options.invalid
            ? root.attr("aria-invalid", "true")
            : root;

          return marked.children(
            Arr.map([0, 1, 2, 3, 4, 5], (index) =>
              OTPFieldInput(h, otpField, {
                // oxlint-disable-next-line @dahaleez/design(component-contracts) -- OTP kit has no filled-slot size; slots need the filled look from the approved pictures
                class:
                  "w-9 min-[420px]:w-11 data-[filled]:border-transparent data-[filled]:bg-brand-soft data-[filled]:text-brand-soft-foreground",
                // oxlint-disable-next-line @dahaleez/design(component-contracts) -- OTP kit slots are kit-owned inputs and the kit gives no per-slot label hook
                element: h.input
                  .attr("aria-label", `Code ${index + 1} of 6`)
                  .attr("autofocus", index === 0 ? "" : undefined),
                index,
                size: "lg",
              })
            )
          );
        },
      })
    );
