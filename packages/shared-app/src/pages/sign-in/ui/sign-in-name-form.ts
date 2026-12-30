import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import { Button } from "#ui/button";

import {
  AuthFailureReasonSchema,
  AuthStepTextField,
  SetName,
  authFailureMessage,
} from "../../../shared/auth/index.ts";

const SignInNameValidation = Validation.make({
  name: {
    required: "Enter your name.",
  },
});

const blankNameForm = SignInNameValidation.init({ name: "" });

export const SignInNameFormModelSchema = Schema.Struct({
  error: Schema.String,
  form: SignInNameValidation.State,
  saving: Schema.Boolean,
});

export const SignInNameFormEventsSchema = UiSchema.TaggedEnum({
  NameSaved: {},
});

export const SignInNameFormMessageSchema = UiSchema.TaggedEnum({
  ChangedName: { value: Schema.String },
  NameSaveFailed: { reason: AuthFailureReasonSchema },
  NameSaved: {},
  SubmittedForm: {},
});

export const SignInNameFormNoDeps = Html.component({
  events: SignInNameFormEventsSchema,
  message: SignInNameFormMessageSchema,
  model: SignInNameFormModelSchema,
  name: "SignInNameForm",
  props: Schema.Struct({}),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({ error: "", form: blankNameForm, saving: false }),
  update: {
    ChangedName: ($, { value }) =>
      $.evolve({
        error: "",
        form: SignInNameValidation.change($.model.form, "name", value),
      }),
    NameSaveFailed: ($, { reason }) =>
      $.evolve({
        error: authFailureMessage(reason),
        saving: false,
      }),
    NameSaved: ($) => $.emit(SignInNameFormEventsSchema.NameSaved()),
    SubmittedForm: ($) => {
      const form = SignInNameValidation.submit($.model.form);

      return Option.match(SignInNameValidation.validate(form).value, {
        onNone: () => $.evolve({ error: "", form }),
        onSome: ({ name }) =>
          $.model.saving
            ? $.model
            : $.evolve({ error: "", form, saving: true }).run(
                SetName.make({ name: Str.trim(name) }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      SignInNameFormMessageSchema.NameSaveFailed({
                        reason: error.reason,
                      }),
                    onSuccess: () => SignInNameFormMessageSchema.NameSaved(),
                  })
                )
              ),
      });
    },
  },
  view(h, model) {
    const { fields } = SignInNameValidation.validate(model.form);

    return Form(h, {
      onEmit: { Submitted: () => SignInNameFormMessageSchema.SubmittedForm() },
      view: (form) =>
        form.root(h.form.class("flex flex-col gap-5")).children(
          AuthStepTextField(h, {
            autocomplete: "name",
            error: model.error,
            field: fields.name,
            id: "name-input",
            inputType: "text",
            label: "Name",
            name: "name",
            onInput: (value) =>
              SignInNameFormMessageSchema.ChangedName({ value }),
            placeholder: "Your name",
            value: fields.name.value,
          }),
          Button(h, {
            class: "w-full",
            loading: model.saving,
            props: { type: "submit" },
            size: "touch-lg",
          })
            .id("sign-in-name-btn")
            .children(model.saving ? "Starting…" : "Start")
        ),
    });
  },
});

export const SignInNameForm = SignInNameFormNoDeps.pipe(
  Component.provide(SetName.layer)
);
