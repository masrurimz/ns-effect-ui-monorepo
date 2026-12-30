import { HueSchema } from "@ns-effect-ui/domain";
import type { Hue } from "@ns-effect-ui/domain";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema, Validation } from "effect/ui";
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
import {
  GroupedSeparator,
  hueLabels,
  HuePicker,
  Page,
  RowText,
  TextField,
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
  error: Schema.String,
  form: WorkspaceSettingsValidation.State,
  hue: Schema.NullOr(HueSchema),
  notice: Schema.String,
  saving: Schema.Boolean,
});

export const WorkspaceSettingsPageMessageSchema = UiSchema.TaggedEnum({
  ChangedName: { value: Schema.String },
  HuePicked: { hue: Schema.NullOr(HueSchema) },
  Retried: {},
  SaveFailed: { message: Schema.String },
  SaveSucceeded: { hue: Schema.NullOr(HueSchema), name: Schema.String },
  Submitted: {},
});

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
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({
    error: "",
    form: blankForm,
    hue: null,
    notice: "",
    saving: false,
  }),
  update: {
    ChangedName: ($, { value }) =>
      $.evolve({
        form: WorkspaceSettingsValidation.change($.model.form, "name", value),
      }),
    HuePicked: ($, { hue }) => $.evolve({ hue }),
    Retried: ($) => $.run(RetryWorkspaceView.make().pipe(Command.asNoop)),
    SaveFailed: ($, { message }) =>
      $.evolve({
        error: message,
        saving: false,
      }),
    SaveSucceeded: ($, { hue, name }) =>
      $.evolve({
        error: "",
        form: WorkspaceSettingsValidation.init({ name }),
        hue,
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
                  TextField(h, {
                    error: nameError,
                    id: "workspace-name-input",
                    label: "Workspace name",
                    onInput: (value) =>
                      WorkspaceSettingsPageMessageSchema.ChangedName({
                        value,
                      }),
                    value: nameValue,
                  }),
                  h.section.class("flex flex-col gap-2.5").children(
                    h.h2
                      .class("m-0 text-bar-title")
                      .children(`Colour of ${workspace.name}`),
                    Card(h, { size: "list" }).children(
                      h.div.class("p-2").children(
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
                      )
                    ),
                    h.p
                      .class("m-0 text-sm text-muted-foreground")
                      .children(
                        `Everyone in ${workspace.name} sees this colour.`
                      )
                  ),
                  Button(h, {
                    loading: model.saving,
                    onPress: WorkspaceSettingsPageMessageSchema.Submitted(),
                    size: "touch-lg",
                    variant: "default",
                  })
                    .id("save-workspace-btn")
                    .children("Save workspace")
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
