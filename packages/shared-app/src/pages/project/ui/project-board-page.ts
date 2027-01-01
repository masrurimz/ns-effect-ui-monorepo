import { stageOf } from "@ns-effect-ui/domain";
import type { Task, TaskStage } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { ArrowRightLeft, Plus } from "lucide";

import { Button, ButtonLink } from "#ui/button";
import { Card } from "#ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "#ui/empty";

import {
  CreateTaskCommand,
  RefreshProjectTasksCommand,
  TasksQuery,
  UpdateTaskCommand,
} from "../../../shared/api/index.ts";
import { Device, isPhoneDevice } from "../../../shared/device/index.ts";
import type { DeviceModel } from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  compactInputFor,
  formatShortDay,
  GroupedSeparator,
  LoadFailedCard,
  LoadingRows,
  LucideIcon,
  Page,
  PickerSelect,
  pickerSurface,
  RowText,
  stageLabel,
  stages,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import { projectBoardNews } from "./project-board-page-news.ts";

const TitleValidation = Validation.make({
  title: {
    required: "Give the task a title",
    rules: [Validation.Rule.maxLength(200, "Use at most 200 characters")],
  },
});

const blankTitle = TitleValidation.init({ title: "" });

export const ProjectBoardPageEventsSchema = UiSchema.TaggedEnum({
  ClosedForm: {},
});

export const ProjectBoardPageMessageSchema = UiSchema.TaggedEnum({
  AddCancelled: {},
  AddFailed: {},
  AddSubmitted: {},
  AddSucceeded: {},
  MoveFailed: {},
  MoveOpenChanged: { open: Schema.Boolean, taskId: Schema.String },
  MovePicked: { id: Schema.String, stage: Schema.String },
  MoveSucceeded: {},
  Retried: {},
  TitleChanged: { value: Schema.String },
});

export type ProjectBoardPageMessage = typeof ProjectBoardPageMessageSchema.Type;

const taskRow = (
  h: Html.H<ProjectBoardPageMessage>,
  options: {
    readonly device: DeviceModel;
    readonly moveOpen: boolean;
    readonly task: Task;
  }
) => {
  const { device, task } = options;

  const detail =
    task.dueAt === null || task.dueAt === undefined
      ? task.tag
      : `${task.tag} · Due ${formatShortDay(task.dueAt, device.timeZone)}`;

  return h.div
    .key(task.id)
    .class("flex min-h-15 min-w-0 flex-row items-center gap-1 pe-2")
    .children(
      h.a
        .attr(
          "href",
          AppRoute.TaskDetail.href({ params: { taskId: task.id, view: "all" } })
        )
        .class("min-w-0 flex-1 px-4 py-2 text-foreground no-underline")
        .children(RowText(h, { detail, title: task.title })),
      task.canEdit
        ? PickerSelect(h, {
            icon: ArrowRightLeft,
            id: `move-${task.id}`,
            insetBottom: device.insetBottom,
            items: Arr.map(stages, (stage) => ({
              label: stageLabel[stage],
              value: stage,
            })),
            key: `move-${task.id}`,
            keyboardHeight: device.keyboardHeight,
            label: `Move ${task.title}`,
            onOpenChange: (open) =>
              ProjectBoardPageMessageSchema.MoveOpenChanged({
                open,
                taskId: task.id,
              }),
            onPicked: (stage) =>
              ProjectBoardPageMessageSchema.MovePicked({ id: task.id, stage }),
            open: options.moveOpen,
            surface: pickerSurface(compactInputFor(device)),
            value: stageOf(task),
          })
        : null
    );
};

const addCard = (
  h: Html.H<ProjectBoardPageMessage>,
  options: {
    readonly form: typeof TitleValidation.State.Type;
    readonly saving: boolean;
  }
) => {
  const { title } = TitleValidation.validate(options.form).fields;

  return Card(h, { size: "list" }).children(
    Form(h, {
      onEmit: { Submitted: () => ProjectBoardPageMessageSchema.AddSubmitted() },
      view: (form) =>
        form.root(h.form.class("flex flex-col gap-4 p-4")).children(
          TextRow(h, {
            autofocus: true,
            error: Predicate.isTagged("Invalid")(title)
              ? title.errors[0]
              : undefined,
            id: "board-task-title",
            label: "Title",
            name: "title",
            onInput: (value) =>
              ProjectBoardPageMessageSchema.TitleChanged({ value }),
            value: title.value,
          }),
          h.div.class("flex flex-row flex-wrap justify-end gap-2").children(
            Button(h, {
              onPress: ProjectBoardPageMessageSchema.AddCancelled(),
              size: "touch",
              variant: "secondary",
            }).children("Cancel"),
            Button(h, {
              loading: options.saving,
              props: { type: "submit" },
              size: "touch",
            })
              .id("board-add-submit")
              .children("Add task")
          )
        ),
    })
  );
};

export const ProjectBoardPageNoDeps = Html.component({
  events: ProjectBoardPageEventsSchema,
  message: ProjectBoardPageMessageSchema,
  model: Schema.Struct({
    error: Schema.String,
    form: TitleValidation.State,
    moveOpenId: Schema.NullOr(Schema.String),
    moving: Schema.Boolean,
    saving: Schema.Boolean,
  }),
  name: "ProjectBoardPage",
  props: Schema.Struct({
    adding: Schema.Boolean,
    projectId: Schema.String,
    tenantId: Schema.String,
  }),
  queries: {
    tasks: {
      args: ({ props }) => ({
        orgId: props.projectId,
        tenantId: props.tenantId,
      }),
      dropPrevious: true,
      query: TasksQuery,
    },
  },
  reads: { device: Device },
  restore: (model) => ({ ...model, moving: false, saving: false }),
}).make({
  init: () => ({
    error: "",
    form: blankTitle,
    moveOpenId: null,
    moving: false,
    saving: false,
  }),
  update: {
    AddCancelled: ($) =>
      $.evolve({ error: "", form: blankTitle }).emit(
        ProjectBoardPageEventsSchema.ClosedForm()
      ),
    AddFailed: ($) =>
      $.evolve({
        error: "Could not add the task. Try again.",
        saving: false,
      }),
    AddSubmitted: ($) => {
      const form = TitleValidation.submit($.model.form);
      const { value } = TitleValidation.validate(form);

      if ($.model.saving || Option.isNone(value)) {
        return $.evolve({ form });
      }

      return $.evolve({ error: "", form, saving: true }).run(
        CreateTaskCommand.make({
          orgId: $.props.projectId,
          priority: "normal",
          tag: "General",
          title: Str.trim(value.value.title),
        }).pipe(
          Command.match({
            onFailure: () => ProjectBoardPageMessageSchema.AddFailed(),
            onSuccess: () => ProjectBoardPageMessageSchema.AddSucceeded(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    AddSucceeded: ($) =>
      $.evolve({ error: "", form: blankTitle, saving: false }).emit(
        ProjectBoardPageEventsSchema.ClosedForm()
      ),
    MoveFailed: ($) =>
      $.evolve({ error: "Could not move the task. Try again.", moving: false }),
    MoveOpenChanged: ($, { open, taskId }) =>
      $.evolve({ moveOpenId: open ? taskId : null }),
    MovePicked: ($, { id, stage }) => {
      const picked = Arr.findFirst(
        stages,
        (candidate): candidate is TaskStage => candidate === stage
      );

      if ($.model.moving || Option.isNone(picked)) {
        return $.evolve({ moveOpenId: null });
      }

      return $.evolve({ error: "", moveOpenId: null, moving: true }).run(
        UpdateTaskCommand.make({ id, stage: picked.value }).pipe(
          Command.match({
            onFailure: () => ProjectBoardPageMessageSchema.MoveFailed(),
            onSuccess: () => ProjectBoardPageMessageSchema.MoveSucceeded(),
          }),
          Command.afterRefetch("5 seconds")
        )
      );
    },
    MoveSucceeded: ($) => $.evolve({ error: "", moving: false }),
    Retried: ($) => $.run(RefreshProjectTasksCommand.make()),
    TitleChanged: ($, { value }) =>
      $.evolve({ form: TitleValidation.change($.model.form, "title", value) }),
  },
  view: (h, model) => {
    const result = h.queries.tasks;

    return Page(h, {
      action:
        h.props.adding || isPhoneDevice(h.reads.device)
          ? undefined
          : ButtonLink(h, {
              href: AppRoute.ProjectPlanBoard.href({
                params: { projectId: h.props.projectId },
                search: { new: "1" },
              }),
              size: "touch",
              variant: "brand",
            })
              .id("board-add-btn")
              .children(LucideIcon(h, { icon: Plus }), "New task"),
      news: projectBoardNews(Option.getOrNull(AsyncResult.value(result))),
      title: "Board",
      wide: true,
    }).children(
      model.error === ""
        ? null
        : h.p
            .attr("role", "alert")
            .class("m-0 text-sm text-destructive")
            .children(model.error),
      h.props.adding
        ? addCard(h, { form: model.form, saving: model.saving })
        : null,
      AsyncResult.match(result, {
        onFailure: () =>
          LoadFailedCard(h, {
            onRetry: ProjectBoardPageMessageSchema.Retried(),
            title: "Could not load tasks",
          }),
        onInitial: () => LoadingRows(h, "Loading tasks"),
        onSuccess: ({ value: tasks }) =>
          tasks.length === 0 && !h.props.adding
            ? Empty(h, { variant: "outline" }).children(
                EmptyHeader(h).children(
                  EmptyTitle(h).children("No tasks yet"),
                  EmptyDescription(h).children(
                    "Add the first task to plan this project."
                  )
                )
              )
            : h.div
                .class(
                  "grid grid-cols-1 items-start gap-5 min-[900px]:grid-cols-3"
                )
                .children(
                  Arr.map(stages, (stage) => {
                    const inStage = Arr.filter(
                      tasks,
                      (task) => stageOf(task) === stage
                    );

                    return h.section
                      .key(stage)
                      .id(`stage-${stage}`)
                      .attr(
                        "aria-label",
                        `${stageLabel[stage]}, ${inStage.length}`
                      )
                      .class("flex min-w-0 flex-col gap-2.5")
                      .children(
                        h.h2
                          .class("m-0 text-bar-title")
                          .children(
                            stageLabel[stage],
                            h.span
                              .class("ms-1.5 font-normal text-muted-foreground")
                              .children(String(inStage.length))
                          ),
                        Card(h, { size: "list" }).children(
                          inStage.length === 0
                            ? h.p
                                .class(
                                  "m-0 px-4 py-5 text-sm text-muted-foreground"
                                )
                                .children("No tasks here")
                            : Arr.flatMap(inStage, (task, index) => [
                                index === 0 ? null : GroupedSeparator(h),
                                taskRow(h, {
                                  device: h.reads.device,
                                  moveOpen: model.moveOpenId === task.id,
                                  task,
                                }),
                              ])
                        )
                      );
                  })
                ),
      })
    );
  },
});
