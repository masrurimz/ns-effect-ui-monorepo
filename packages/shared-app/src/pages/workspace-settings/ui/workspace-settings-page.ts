import { HueSchema } from "@ns-effect-ui/domain";
import type { Hue } from "@ns-effect-ui/domain";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Router, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Skeleton } from "#ui/skeleton";

import {
  UpdateWorkspace,
  RetryWorkspaceView,
  WorkspaceViewQuery,
} from "../../../shared/api/index.ts";
import { Device } from "../../../shared/device/index.ts";
import {
  DiscardDialog,
  FormActions,
  FormCard,
  FormSection,
  GroupedSeparator,
  hueLabels,
  HuePicker,
  Page,
  RowText,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";

export const WorkspaceSettingsValidation = Validation.make({
  name: {
    value: Schema.String,
    required: "Give the workspace a name",
    rules: [
      Validation.Rule.maxLength(120, "Use 120 characters or fewer"),
      [(value) => Str.trim(value).length > 0, "Give the workspace a name"],
    ],
  },
});

const ReadOnlyFacts = (
  h: Html.H<WorkspaceSettingsPageMessage>,
  options: {
    readonly hue: Hue | null;
    readonly name: string;
  }
) =>
  Card(h, { size: "list" }).children(
    h.div
      .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
      .children(
        RowText(h, {
          detail: options.hue === null ? null : hueLabels[options.hue],
          title: options.name,
        })
      ),
    GroupedSeparator(h),
    h.div
      .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
      .children(
        RowText(h, {
          detail: "Only people who can update this workspace can change it.",
          title: "Workspace",
        })
      )
  );

export const WorkspaceSettingsPageModelSchema = Schema.Struct({
  dirty: Schema.Boolean,
  discardOpen: Schema.Boolean,
  error: Schema.String,
  form: WorkspaceSettingsValidation.State,
  hue: Schema.NullOr(HueSchema),
  leaving: Schema.NullOr(Router.Attempt),
  notice: Schema.String,
  saving: Schema.Boolean,
});

export const WorkspaceSettingsPageMessageSchema = UiSchema.TaggedEnum({
  ChangedName: { value: Schema.String },
  ClickedCancel: {},
  DiscardConfirmed: {},
  HuePicked: { hue: Schema.NullOr(HueSchema) },
  KeepEditing: {},
  Leaving: { attempt: Router.Attempt },
  Retried: {},
  SaveFailed: { message: Schema.String },
  SaveSucceeded: { hue: Schema.NullOr(HueSchema), name: Schema.String },
  Submitted: {},
});

interface SavedWorkspace {
  readonly hue: Hue | null;
  readonly name: string;
}

const isDirty = (
  form: typeof WorkspaceSettingsValidation.State.Type,
  hue: Hue | null,
  saved: SavedWorkspace | null
): boolean => {
  if (saved === null) {
    return false;
  }

  const name = form.edited.includes("name")
    ? WorkspaceSettingsValidation.validate(form).fields.name.value
    : saved.name;

  return name !== saved.name || (hue ?? saved.hue) !== saved.hue;
};

export type WorkspaceSettingsPageMessage =
  typeof WorkspaceSettingsPageMessageSchema.Type;

const blankForm = WorkspaceSettingsValidation.init({ name: "" });

export const WorkspaceSettingsPageNoDeps = Html.component({
  message: WorkspaceSettingsPageMessageSchema,
  model: WorkspaceSettingsPageModelSchema,
  name: "WorkspaceSettingsPage",
  props: Schema.Struct({ tenantId: Schema.String }),
  queries: {
    workspace: {
      args: ({ props }) => ({
        tenantId: props.tenantId,
      }),
      dropPrevious: true,
      query: WorkspaceViewQuery,
    },
  },
  reads: { device: Device },
  restore: (model) => ({
    ...model,
    discardOpen: false,
    leaving: null,
    saving: false,
  }),
}).make({
  init: () => ({
    dirty: false,
    discardOpen: false,
    error: "",
    form: blankForm,
    hue: null,
    leaving: null,
    notice: "",
    saving: false,
  }),
  subscriptions: ({ model }) =>
    model.dirty && !model.saving
      ? [
          Router.blocked("workspace-settings", (attempt) =>
            WorkspaceSettingsPageMessageSchema.Leaving({ attempt })
          ),
        ]
      : [],
  update: {
    ChangedName: ($, { value }) => {
      const saved = AsyncResult.isSuccess($.queries.workspace)
        ? $.queries.workspace.value
        : null;

      const form = WorkspaceSettingsValidation.change(
        $.model.form,
        "name",
        value
      );

      return $.evolve({
        dirty: isDirty(form, $.model.hue, saved),
        form,
      });
    },
    ClickedCancel: ($) =>
      $.model.dirty ? $.evolve({ discardOpen: true }) : $.model,
    DiscardConfirmed: ($) => {
      const attempt = $.model.leaving;

      const saved = AsyncResult.isSuccess($.queries.workspace)
        ? $.queries.workspace.value
        : null;

      const reset = {
        dirty: false,
        discardOpen: false,
        form: WorkspaceSettingsValidation.init({
          name: saved?.name ?? "",
        }),
        hue: null,
        leaving: null,
      };

      return attempt === null
        ? $.evolve(reset)
        : $.evolve(reset).run(
            Router.Retry.make({ attempt }).pipe(Command.asNoop)
          );
    },
    HuePicked: ($, { hue }) => {
      const saved = AsyncResult.isSuccess($.queries.workspace)
        ? $.queries.workspace.value
        : null;

      return $.evolve({
        dirty: isDirty($.model.form, hue, saved),
        hue,
      });
    },
    KeepEditing: ($) => $.evolve({ discardOpen: false, leaving: null }),
    Leaving: ($, { attempt }) =>
      $.evolve({ discardOpen: true, leaving: attempt }),
    Retried: ($) => $.run(RetryWorkspaceView.make().pipe(Command.asNoop)),
    SaveFailed: ($, { message }) =>
      $.evolve({
        error: message,
        saving: false,
      }),
    SaveSucceeded: ($, { hue, name }) =>
      $.evolve({
        dirty: false,
        discardOpen: false,
        error: "",
        form: WorkspaceSettingsValidation.init({ name }),
        hue,
        leaving: null,
        notice: "Workspace saved.",
        saving: false,
      }),
    Submitted: ($) => {
      const current = AsyncResult.isSuccess($.queries.workspace)
        ? $.queries.workspace.value
        : null;

      const base =
        current === null || $.model.form.edited.includes("name")
          ? $.model.form
          : WorkspaceSettingsValidation.change(
              $.model.form,
              "name",
              current.name
            );

      const submitted = WorkspaceSettingsValidation.submit(base);

      const value = Option.getOrUndefined(
        WorkspaceSettingsValidation.validate(submitted).value
      );

      if ($.model.saving || value === undefined || current === null) {
        return $.evolve({ form: submitted });
      }

      return $.evolve({ form: submitted, saving: true }).run(
        UpdateWorkspace.make({
          hue: $.model.hue ?? current.hue,
          name: value.name,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              WorkspaceSettingsPageMessageSchema.SaveFailed({
                message: Predicate.isTagged("Forbidden")(error)
                  ? error.message
                  : "Could not save the workspace. Try again.",
              }),
            onSuccess: (saved) =>
              WorkspaceSettingsPageMessageSchema.SaveSucceeded({
                hue: saved.hue,
                name: saved.name,
              }),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
  },
  view(h, model) {
    const result = h.queries.workspace;

    const workspace = AsyncResult.match(result, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const loaded = AsyncResult.isSuccess(result);

    const { fields } = WorkspaceSettingsValidation.validate(model.form);

    const nameError = Predicate.isTagged("Invalid")(fields.name)
      ? fields.name.errors[0]
      : undefined;

    const nameEdited = model.form.edited.includes("name");

    const nameValue = nameEdited
      ? fields.name.value
      : (workspace?.name ?? fields.name.value);

    const selectedHue = model.hue ?? workspace?.hue ?? null;

    return Page(h, { title: "Settings" }).children(
      AsyncResult.isInitial(result)
        ? Card(h, { size: "list" }).children(
            h.div
              .class(
                "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2"
              )
              .children(Skeleton(h, { class: "h-5 w-48" }))
          )
        : null,
      AsyncResult.isFailure(result)
        ? Card(h, { size: "list" }).children(
            h.div
              .class(
                "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
              )
              .children(
                RowText(h, {
                  detail: "Try again in a moment.",
                  title: "Could not load the workspace.",
                }),
                Button(h, {
                  onPress: WorkspaceSettingsPageMessageSchema.Retried(),
                  size: "touch",
                  variant: "secondary",
                })
                  .id("retry-workspace-btn")
                  .children("Retry")
              )
          )
        : null,
      loaded && workspace !== null && workspace.can.update
        ? Form(h, {
            onEmit: {
              Submitted: () => WorkspaceSettingsPageMessageSchema.Submitted(),
            },
            view: (form) =>
              form
                .root(
                  h.form
                    .id("workspace-settings-form")
                    .class("flex flex-col gap-5.5")
                )
                .children(
                  FormCard(h, {
                    children: [
                      TextRow(h, {
                        error: nameError,
                        id: "workspace-name-input",
                        label: "Workspace name",
                        name: "workspace-name",
                        onInput: (value) =>
                          WorkspaceSettingsPageMessageSchema.ChangedName({
                            value,
                          }),
                        size: "hero",
                        value: nameValue,
                      }),
                    ],
                  }),
                  FormSection(h, {
                    children: [
                      FormCard(h, {
                        children: [
                          h.div.class("px-4 py-3").children(
                            HuePicker(h, {
                              label: `Colour of ${workspace.name}`,
                              name: "workspace-hue",
                              onPicked: (hue) =>
                                WorkspaceSettingsPageMessageSchema.HuePicked({
                                  hue,
                                }),
                              shapeOf: workspace.name,
                              value: selectedHue,
                            })
                          ),
                        ],
                      }),
                      h.p
                        .class("m-0 text-sm text-muted-foreground")
                        .children(
                          `Everyone in ${workspace.name} sees this colour.`
                        ),
                    ],
                    title: `Colour of ${workspace.name}`,
                  }),
                  FormActions(h, {
                    cancel: model.dirty
                      ? {
                          label: "Cancel",
                          onPress:
                            WorkspaceSettingsPageMessageSchema.ClickedCancel(),
                        }
                      : undefined,
                    insetBottom: h.reads.device.insetBottom,
                    keyboardHeight: h.reads.device.keyboardHeight,
                    placement: "footer",
                    submit: {
                      busy: model.saving,
                      id: "save-workspace-btn",
                      label: "Save",
                    },
                  }),
                  DiscardDialog(h, {
                    id: "workspace-discard",
                    onDiscard:
                      WorkspaceSettingsPageMessageSchema.DiscardConfirmed(),
                    onKeepEditing:
                      WorkspaceSettingsPageMessageSchema.KeepEditing(),
                    open: model.discardOpen,
                  })
                ),
          })
        : null,
      loaded && workspace !== null && !workspace.can.update
        ? ReadOnlyFacts(h, { hue: workspace.hue, name: workspace.name })
        : null,
      h.p
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive")
        .children(model.error === "" ? null : model.error),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground")
        .children(model.notice === "" ? null : model.notice)
    );
  },
});
