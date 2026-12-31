import * as Equal from "effect/Equal";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { ChevronRight, KeyRound, Mail } from "lucide";

import { Badge } from "#ui/badge";
import { Button } from "#ui/button";
import { Card } from "#ui/card";

import {
  ChangePassword,
  PasswordStatusQuery,
  RequestPasswordReset,
} from "../../../shared/api/index.ts";
import {
  AuthPasswordField,
  CurrentUserQuery,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
  AuthFailureReasonSchema,
} from "../../../shared/auth/index.ts";
import {
  FormActions,
  FormCard,
  GroupedSeparator,
  IconTile,
  LucideIcon,
  Page,
  RowText,
} from "../../../shared/ui/blocks/index.ts";

const Secret = Schema.Redacted(Schema.String);

const SecurityPasswordValidation = Validation.make({
  confirm: {
    value: Secret,
    required: "Repeat the new password",
    rules: [
      [
        (confirm, values) => Equal.equals(confirm, values.new),
        "The new passwords do not match.",
      ],
    ],
  },
  current: { value: Secret, required: "Enter your current password" },
  new: {
    value: Secret,
    required: "Choose a new password",
    rules: [
      [
        (next) => Redacted.value(next).length >= MIN_PASSWORD_LENGTH,
        PASSWORD_TOO_SHORT,
      ],
    ],
  },
});

const SecurityPasswordFieldName = Schema.Literals([
  "confirm",
  "current",
  "new",
]);

const blankForm = SecurityPasswordValidation.init({
  confirm: Redacted.make(""),
  current: Redacted.make(""),
  new: Redacted.make(""),
});

export const SecuritySignInModelSchema = Schema.Struct({
  editingPassword: Schema.Boolean,
  form: SecurityPasswordValidation.State,
  notice: Schema.String,
  saving: Schema.Boolean,
  showConfirmPassword: Schema.Boolean,
  showCurrentPassword: Schema.Boolean,
  showNewPassword: Schema.Boolean,
});

export const SecuritySignInMessageSchema = UiSchema.TaggedEnum({
  CancelPasswordEdit: {},
  ChangedField: {
    name: SecurityPasswordFieldName,
    value: Secret,
  },
  ChangePasswordFailed: { reason: AuthFailureReasonSchema },
  ChangePasswordSucceeded: {},
  OpenPasswordEdit: {},
  RequestResetFailed: {},
  RequestResetSent: {},
  SendResetMail: {},
  SubmitPasswordChange: {},
  ToggleConfirmPasswordVisibility: {},
  ToggleCurrentPasswordVisibility: {},
  ToggleNewPasswordVisibility: {},
});

export type SecuritySignInMessage = typeof SecuritySignInMessageSchema.Type;

const passwordRow = (
  h: Html.H<SecuritySignInMessage>,
  options: {
    readonly detail: string;
    readonly icon: typeof Mail;
    readonly title: string;
  }
) =>
  h.div
    .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
    .children(
      IconTile(h, { icon: options.icon }),
      RowText(h, { detail: options.detail, title: options.title })
    );

const passwordFailureText = Match.type<
  typeof AuthFailureReasonSchema.Type
>().pipe(
  Match.tag("Rejected", () => ({
    current: ["That current password is not right. Try again."],
    notice: "",
  })),
  Match.tag("Unauthorized", ({ message }) => ({
    current: [message],
    notice: "",
  })),
  Match.tag("Network", () => ({
    current: [],
    notice: "Cannot reach the server. Check your connection.",
  })),
  Match.orElse(() => ({
    current: [],
    notice: "Could not change the password. Try again.",
  }))
);

export const SecuritySignInPageNoDeps = Html.component({
  message: SecuritySignInMessageSchema,
  model: SecuritySignInModelSchema,
  name: "SecuritySignInPage",
  props: Schema.Struct({}),
  queries: {
    currentUser: { args: () => ({}), query: CurrentUserQuery },
    passwordStatus: {
      args: () => ({}),
      query: PasswordStatusQuery,
    },
  },
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({
    editingPassword: false,
    form: blankForm,
    notice: "",
    saving: false,
    showConfirmPassword: false,
    showCurrentPassword: false,
    showNewPassword: false,
  }),
  update: {
    CancelPasswordEdit: ($) =>
      $.evolve({
        editingPassword: false,
        form: blankForm,
        notice: "",
        showConfirmPassword: false,
        showCurrentPassword: false,
        showNewPassword: false,
      }),
    ChangedField: ($, { name, value }) =>
      $.evolve({
        form: SecurityPasswordValidation.change($.model.form, name, value),
        notice: "",
      }),
    ChangePasswordFailed: ($, { reason }) => {
      const { current, notice } = passwordFailureText(reason);

      return $.evolve({
        form: SecurityPasswordValidation.reject($.model.form, { current }),
        notice,
        saving: false,
      });
    },
    ChangePasswordSucceeded: ($) =>
      $.evolve({
        editingPassword: false,
        form: blankForm,
        notice: "Password changed. Other devices were signed out.",
        saving: false,
      }),
    OpenPasswordEdit: ($) => $.evolve({ editingPassword: true }),
    RequestResetFailed: ($) =>
      $.evolve({ notice: "Could not send the reset email. Try again." }),
    RequestResetSent: ($) =>
      $.evolve({ notice: "We sent a reset link to your email." }),
    SendResetMail: ($) => {
      const user = AsyncResult.isSuccess($.queries.currentUser)
        ? $.queries.currentUser.value
        : null;

      return user === null
        ? $.model
        : $.run(
            RequestPasswordReset.make({ email: user.email }).pipe(
              Command.match({
                onFailure: () =>
                  SecuritySignInMessageSchema.RequestResetFailed(),
                onSuccess: () => SecuritySignInMessageSchema.RequestResetSent(),
              })
            )
          );
    },
    SubmitPasswordChange: ($) => {
      const form = SecurityPasswordValidation.submit(
        SecurityPasswordValidation.reject($.model.form, {
          confirm: [],
          current: [],
          new: [],
        })
      );

      return Option.match(SecurityPasswordValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ current, new: next }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                ChangePassword.make({
                  currentPassword: current,
                  newPassword: next,
                }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      SecuritySignInMessageSchema.ChangePasswordFailed({
                        reason: error.reason,
                      }),
                    onSuccess: () =>
                      SecuritySignInMessageSchema.ChangePasswordSucceeded(),
                  })
                )
              ),
      });
    },
    ToggleConfirmPasswordVisibility: ($) =>
      $.evolve({ showConfirmPassword: !$.model.showConfirmPassword }),
    ToggleCurrentPasswordVisibility: ($) =>
      $.evolve({ showCurrentPassword: !$.model.showCurrentPassword }),
    ToggleNewPasswordVisibility: ($) =>
      $.evolve({ showNewPassword: !$.model.showNewPassword }),
  },
  view(h, model) {
    const currentUser = AsyncResult.match(h.queries.currentUser, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const hasPassword = AsyncResult.match(h.queries.passwordStatus, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const loadedUser = currentUser ?? null;

    const loaded = loadedUser !== null && hasPassword !== null;

    const user = loadedUser;

    const { fields } = SecurityPasswordValidation.validate(model.form);

    const passwordEditor =
      model.editingPassword && hasPassword === true
        ? Form(h, {
            onEmit: {
              Submitted: () =>
                SecuritySignInMessageSchema.SubmitPasswordChange(),
            },
            view: (form) =>
              form
                .root(
                  h.form.id("change-password-form").class("flex flex-col gap-4")
                )
                .children(
                  FormCard(h, {
                    children: [
                      h.div.class("px-4 py-3").children(
                        AuthPasswordField(h, {
                          autocomplete: "current-password",
                          field: fields.current,
                          id: "current-password-input",
                          label: "Current password",
                          name: "currentPassword",
                          onInput: (value) =>
                            SecuritySignInMessageSchema.ChangedField({
                              name: "current",
                              value: Redacted.make(value),
                            }),
                          onToggleVisibility:
                            SecuritySignInMessageSchema.ToggleCurrentPasswordVisibility(),
                          placeholder: "Current password",
                          showLengthHint: false,
                          showPassword: model.showCurrentPassword,
                          value: fields.current.value,
                        })
                      ),
                      h.div.class("px-4 py-3").children(
                        AuthPasswordField(h, {
                          autocomplete: "new-password",
                          field: fields.new,
                          id: "new-password-input",
                          label: "New password",
                          name: "newPassword",
                          onInput: (value) =>
                            SecuritySignInMessageSchema.ChangedField({
                              name: "new",
                              value: Redacted.make(value),
                            }),
                          onToggleVisibility:
                            SecuritySignInMessageSchema.ToggleNewPasswordVisibility(),
                          placeholder: "New password",
                          showLengthHint: true,
                          showPassword: model.showNewPassword,
                          value: fields.new.value,
                        })
                      ),
                      h.div.class("px-4 py-3").children(
                        AuthPasswordField(h, {
                          autocomplete: "new-password",
                          field: fields.confirm,
                          id: "confirm-password-input",
                          label: "Confirm new password",
                          name: "confirmPassword",
                          onInput: (value) =>
                            SecuritySignInMessageSchema.ChangedField({
                              name: "confirm",
                              value: Redacted.make(value),
                            }),
                          onToggleVisibility:
                            SecuritySignInMessageSchema.ToggleConfirmPasswordVisibility(),
                          placeholder: "Confirm new password",
                          showLengthHint: false,
                          showPassword: model.showConfirmPassword,
                          value: fields.confirm.value,
                        })
                      ),
                    ],
                  }),
                  h.div
                    .class("flex flex-row items-center justify-end gap-2")
                    .children(
                      Button(h, {
                        onPress:
                          SecuritySignInMessageSchema.CancelPasswordEdit(),
                        props: { type: "button" },
                        size: "touch",
                        variant: "secondary",
                      })
                        .id("cancel-password-edit-btn")
                        .children("Cancel"),
                      FormActions(h, {
                        placement: "footer",
                        submit: {
                          busy: model.saving,
                          id: "change-password-btn",
                          label: "Change password",
                        },
                      })
                    )
                ),
          })
        : null;

    const passwordRowView =
      hasPassword === true
        ? Button(h, {
            onPress: SecuritySignInMessageSchema.OpenPasswordEdit(),
            size: "touch-row",
            variant: "option",
          })
            .id("password-row")
            .children(
              IconTile(h, { icon: KeyRound }),
              RowText(h, { detail: "Set", title: "Password" }),
              LucideIcon(h, { class: "size-5 shrink-0", icon: ChevronRight })
            )
        : passwordRow(h, {
            detail: "Not set",
            icon: KeyRound,
            title: "Password",
          });

    return Page(h, {
      subtitle: "How you get into your account",
      title: "Sign-in",
    }).children(
      AsyncResult.isFailure(h.queries.currentUser) ||
        AsyncResult.isFailure(h.queries.passwordStatus)
        ? Card(h, { size: "list" }).children(
            h.div
              .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
              .children(
                RowText(h, {
                  detail: null,
                  title:
                    "Could not load your sign-in settings. Reload the page.",
                })
              )
          )
        : null,
      AsyncResult.isInitial(h.queries.currentUser) ||
        AsyncResult.isInitial(h.queries.passwordStatus)
        ? Card(h, { size: "list" }).children(
            h.div
              .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
              .children(
                RowText(h, {
                  detail: null,
                  title: "Loading your sign-in settings…",
                })
              )
          )
        : null,
      loaded && user !== null
        ? Card(h, { size: "list" }).children(
            h.div
              .class(
                "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2"
              )
              .children(
                IconTile(h, { icon: Mail }),
                RowText(h, { detail: user.email, title: "Email code" }),
                Badge(h, { variant: "success" }).children("On")
              ),
            passwordEditor === null ? GroupedSeparator(h) : null,
            passwordEditor === null ? passwordRowView : null
          )
        : null,
      passwordEditor,
      loaded && !hasPassword
        ? h.div.class("flex flex-wrap gap-2").children(
            Button(h, {
              onPress: SecuritySignInMessageSchema.SendResetMail(),
              size: "touch",
            })
              .id("send-reset-email-btn")
              .children("Send reset email")
          )
        : null,
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground")
        .children(model.notice === "" ? null : model.notice)
    );
  },
});
