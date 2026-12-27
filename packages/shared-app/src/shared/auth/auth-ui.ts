import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Check, CircleAlert, Eye, EyeOff, Link2Off, Mail } from "lucide";

import { FIELD_CLASS, FIELD_LABEL_CLASS } from "../ui/index.ts";
import { LucideIcon } from "../ui/lucide-icon.ts";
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

export const AuthMark = <Msg>(h: Html.H<Msg>, variant: AuthMarkVariant) => {
  let className =
    "flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-destructive";

  let icon = Link2Off;

  if (variant === "brand") {
    className =
      "flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground";
    icon = Check;
  } else if (variant === "mail") {
    className =
      "flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-foreground";
    icon = Mail;
  }

  return h.div
    .attr("aria-hidden", "true")
    .class(className)
    .children(LucideIcon(h, icon, "size-6 shrink-0"));
};

export const AuthFieldError = <Msg>(h: Html.H<Msg>, id: string, text: string) =>
  h.p
    .id(id)
    .attr("role", "alert")
    .class("flex gap-1.5 text-sm text-destructive")
    .children(
      LucideIcon(h, CircleAlert, "mt-0.5 size-4 shrink-0"),
      h.span.children(text)
    );

const errorClass = (error: string) =>
  error === ""
    ? ""
    : " aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/40";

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
) => {
  const errorId = `${options.id}-error`;

  return h.div.class("flex min-w-0 flex-col gap-1.5").children(
    h.label
      .attr("for", options.id)
      .class(FIELD_LABEL_CLASS)
      .children(options.label),
    h.input
      .id(options.id)
      .attr("aria-invalid", options.error === "" ? "false" : "true")
      .attr("aria-describedby", options.error === "" ? undefined : errorId)
      .attr("autocomplete", options.autocomplete)
      .attr("name", options.name)
      .attr("type", options.inputType)
      .attr("placeholder", options.placeholder)
      .class(`${FIELD_CLASS}${errorClass(options.error)}`)
      .value(options.value)
      .on("input", ({ value }) => options.onInput(value)),
    options.error === "" ? null : AuthFieldError(h, errorId, options.error)
  );
};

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
  const errorId = `${options.id}-error`;

  const hintId = `${options.id}-hint`;

  const longEnough = options.value.length >= MIN_PASSWORD_LENGTH;

  let describedBy: string | undefined;

  if (options.error !== "") {
    describedBy = errorId;
  } else if (options.showLengthHint) {
    describedBy = hintId;
  }

  let below = null;

  if (options.error !== "") {
    below = AuthFieldError(h, errorId, options.error);
  } else if (options.showLengthHint) {
    below = h.p
      .id(hintId)
      .class("flex items-center gap-1.5 text-sm text-muted-foreground")
      .children(
        longEnough ? LucideIcon(h, Check, "size-4 shrink-0") : null,
        `At least ${MIN_PASSWORD_LENGTH} characters`
      );
  }

  return h.div.class("flex min-w-0 flex-col gap-1.5").children(
    h.div
      .class("flex items-center justify-between gap-3")
      .children(
        h.label
          .attr("for", options.id)
          .class(FIELD_LABEL_CLASS)
          .children(options.label),
        options.labelAsideText === undefined ||
          options.onLabelAside === undefined
          ? null
          : h.button
              .attr("type", "button")
              .class(
                "flex items-center justify-center -my-2.5 min-h-11 rounded-md px-1 text-sm font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              )
              .on("click", options.onLabelAside)
              .children(options.labelAsideText)
      ),
    h.div.class("relative min-w-0").children(
      h.input
        .id(options.id)
        .attr("aria-invalid", options.error === "" ? "false" : "true")
        .attr("aria-describedby", describedBy)
        .attr("autocomplete", options.autocomplete)
        .attr("name", options.name)
        .attr("type", options.showPassword ? "text" : "password")
        .attr("placeholder", options.placeholder)
        .class(`${FIELD_CLASS} pe-12${errorClass(options.error)}`)
        .value(options.value)
        .on("input", ({ value }) => options.onInput(value)),
      h.button
        .id(`${options.id}-toggle`)
        .attr("type", "button")
        .attr(
          "aria-label",
          options.showPassword ? "Hide password" : "Show password"
        )
        .attr("aria-pressed", options.showPassword ? "true" : "false")
        .class(
          "absolute top-1 right-1 flex size-10 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
        )
        .on("click", options.onToggleVisibility)
        .children(
          LucideIcon(h, options.showPassword ? EyeOff : Eye, "size-5 shrink-0")
        )
    ),
    below
  );
};
