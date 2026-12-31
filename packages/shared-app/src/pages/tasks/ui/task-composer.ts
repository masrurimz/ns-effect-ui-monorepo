import { DateTime, Predicate } from "effect";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Command, Router } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, Form } from "effect/ui/kit";
import { Plus, X } from "lucide";

import { Button } from "#ui/button";
import {
  DialogBackdrop,
  DialogPopup,
  DialogTitle,
  DialogViewport,
} from "#ui/dialog";
import { FormRoot } from "#ui/form";

import { TriggerHaptic } from "../../../shared/device/index.ts";
import {
  DiscardDialog,
  FormActions,
  dueDraftForOpen,
  dueDraftForValue,
  LucideIcon,
} from "../../../shared/ui/blocks/index.ts";
import {
  TaskComposerEventsSchema,
  TaskComposerMessageSchema,
  TaskComposerModelSchema,
  TaskComposerPropsSchema,
  TaskComposerValidation,
} from "./task-composer-schema.ts";
import { composerFields } from "./task-form-rows.ts";

export {
  TaskComposerEventsSchema,
  TaskComposerMessageSchema,
  TaskComposerValidation,
} from "./task-composer-schema.ts";

const blankComposerForm = TaskComposerValidation.init({ title: "" });

const blankComposer: typeof TaskComposerModelSchema.Type = {
  discard: null,
  draftDueAt: null,
  dueDraft: {
    date: null,
    month: DateTime.makeUnsafe("1970-01-01T00:00:00Z"),
    time: null,
  },
  draftNotes: "",
  notesOpen: false,
  draftPriority: "normal" as const,
  draftTag: "General",
  dueOpen: false,
  form: blankComposerForm,
  tagOpen: false,
  tagQuery: "",
};

const composerDirty = (model: typeof TaskComposerModelSchema.Type): boolean =>
  Str.trim(model.form.values.title) !== "" ||
  model.draftDueAt !== null ||
  model.draftPriority !== "normal" ||
  (Str.trim(model.draftTag) !== "" && Str.trim(model.draftTag) !== "General") ||
  Str.trim(model.draftNotes) !== "";

export const TaskComposer = Html.component({
  events: TaskComposerEventsSchema,
  message: TaskComposerMessageSchema,
  model: TaskComposerModelSchema,
  name: "TaskComposer",
  props: TaskComposerPropsSchema,
  restore: false,
}).make({
  init: () => blankComposer,
  subscriptions: ({ model, props }) =>
    composerDirty(model) && !props.submitting
      ? [
          Router.blocked("task-composer", (attempt) =>
            TaskComposerMessageSchema.Leaving({ attempt })
          ),
        ]
      : [],
  update: {
    CommittedDraftDueDate: ($, { now, timeZone, value }) => {
      const draft = dueDraftForValue(value, timeZone, now);

      return $.evolve({
        draftDueAt: value,
        dueDraft: draft,
        dueOpen: false,
      });
    },
    PickedDraftDueShortcut: ($, { now, timeZone, value }) => {
      const draft = dueDraftForValue(value, timeZone, now);

      return $.evolve({
        draftDueAt: value,
        dueDraft: draft,
        dueOpen: false,
      });
    },
    RevealedNotes: ($) => $.evolve({ notesOpen: true }),
    DiscardConfirmed: ($) => {
      const { discard } = $.model;

      if (discard === null) {
        return $.model;
      }

      if ("close" in discard) {
        return $.set(blankComposer).emit(
          TaskComposerEventsSchema.RequestedCloseComposer()
        );
      }

      return $.set(blankComposer).run(
        Router.Retry.make({ attempt: discard }).pipe(Command.asNoop)
      );
    },
    DiscardKept: ($) => $.evolve({ discard: null }),
    Leaving: ($, { attempt }) => $.evolve({ discard: attempt }),
    PickedDraftTag: ($, { value }) =>
      $.evolve({ draftTag: value, tagOpen: false, tagQuery: "" }),
    PickedDueDraftDay: ($) => $.model,
    RequestedCloseComposer: ($) => {
      if ($.model.discard !== null) {
        return $.model;
      }

      return composerDirty($.model)
        ? $.evolve({ discard: { close: true } })
        : $.emit(TaskComposerEventsSchema.RequestedCloseComposer());
    },
    RequestedCloseDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.model.draftDueAt, timeZone, now);

      return $.evolve({
        dueDraft: draft,
        dueOpen: false,
      });
    },
    RequestedCloseTag: ($) => $.evolve({ tagOpen: false, tagQuery: "" }),
    RequestedOpenDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForOpen($.model.draftDueAt, timeZone, now);

      return $.evolve({
        dueDraft: draft,
        dueOpen: true,
      });
    },
    RequestedOpenTag: ($) => $.evolve({ tagOpen: true }),
    SelectedDraftPriority: ($, { priority }) =>
      $.evolve({ draftPriority: priority }).run(
        TriggerHaptic.make({ style: "tick" })
      ),
    SubmittedComposer: ($) => {
      const form = TaskComposerValidation.submit($.model.form);

      return Option.match(TaskComposerValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ title }) =>
          $.props.submitting
            ? $.evolve({ form })
            : $.evolve({ form }).emit(
                TaskComposerEventsSchema.SubmittedDraft({
                  dueAt: $.model.draftDueAt,
                  notes: $.model.draftNotes,
                  priority: $.model.draftPriority,
                  tag: Str.trim($.model.draftTag) || "General",
                  title: Str.trim(title),
                })
              ),
      });
    },
    UpdatedDraftTag: ($, { value }) => $.evolve({ draftTag: value }),
    UpdatedDraftNotes: ($, { value }) => $.evolve({ draftNotes: value }),
    UpdatedFormTitle: ($, { value }) =>
      $.evolve({
        form: TaskComposerValidation.change($.model.form, "title", value),
      }),
    UpdatedDueDraftDate: ($, { date }) =>
      $.evolve({
        dueDraft: {
          date,
          month: date ?? $.model.dueDraft.month,
          time: $.model.dueDraft.time,
        },
      }),
    UpdatedDueDraftDateTime: ($, { date, time }) =>
      $.evolve({ dueDraft: { date, month: date, time } }),
    UpdatedDueDraftMonth: ($, { month }) =>
      $.evolve({ dueDraft: { ...$.model.dueDraft, month } }),
    UpdatedDueDraftTime: ($, { time }) =>
      $.evolve({ dueDraft: { ...$.model.dueDraft, time } }),
    UpdatedTagQuery: ($, { value }) => $.evolve({ tagQuery: value }),
  },
  view: (h, model) => {
    const now = DateTime.nowUnsafe();
    const { phoneComposer } = h.props;
    const placement = phoneComposer ? h.props.placement : "footer";

    const titleField = TaskComposerValidation.validate(model.form).fields.title;

    const composerFieldNodes = composerFields(
      h,
      model,
      h.props,
      {
        error: Predicate.isTagged(titleField, "Invalid")
          ? titleField.errors[0]
          : undefined,
        value: titleField.value,
      },
      now
    );

    const composerForm = Form(h, {
      onEmit: {
        Submitted: () => TaskComposerMessageSchema.SubmittedComposer(),
      },
      view: (form) =>
        FormRoot(h, form, {
          class: phoneComposer
            ? "flex max-w-180 flex-col gap-4"
            : "flex max-w-none min-h-0 flex-1 flex-col gap-4",
        }).children(
          composerFieldNodes,
          h.props.failure === ""
            ? null
            : h.p
                .id("composer-error")
                .attr("role", "alert")
                .class("m-0 text-sm text-destructive")
                .children(h.props.failure),
          FormActions(h, {
            cancel:
              placement === "footer"
                ? {
                    label: "Cancel",
                    onPress: TaskComposerMessageSchema.RequestedCloseComposer(),
                  }
                : undefined,
            insetBottom: h.props.insetBottom,
            keyboardHeight: h.props.keyboardHeight,
            placement,
            submit: {
              busy: h.props.submitting,
              busyLabel: "Creating…",
              icon: Plus,
              id: "submit-task-btn",
              label: "Create",
            },
          }),
          DiscardDialog(h, {
            id: "composer-discard",
            onDiscard: TaskComposerMessageSchema.DiscardConfirmed(),
            onKeepEditing: TaskComposerMessageSchema.DiscardKept(),
            open: model.discard !== null,
          })
        ),
    });

    if (phoneComposer) {
      return h.section
        .id("task-composer")
        .class("w-full")
        .children(composerForm);
    }

    return Dialog(h, {
      onEmit: {
        RequestedClose: ({ reason }) => {
          if (
            reason === "outside-press" ||
            (!model.dueOpen && !model.tagOpen)
          ) {
            return TaskComposerMessageSchema.RequestedCloseComposer();
          }

          if (model.dueOpen) {
            return TaskComposerMessageSchema.RequestedCloseDueDate({
              now,
              timeZone: h.props.timeZone,
            });
          }

          return TaskComposerMessageSchema.RequestedCloseTag();
        },
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: { id: "task-composer-dialog", open: true },
      view: (dialog) => {
        const portal = dialog.portal(h.div);

        if (portal === undefined) {
          return h.div;
        }

        return portal.children(
          DialogBackdrop(h, dialog),
          DialogViewport(h, dialog).children(
            DialogPopup(h, dialog, {
              class: "max-w-140",
              tone: "background",
            }).children(
              h.div
                .class("flex flex-row items-center justify-between gap-2")
                .children(
                  DialogTitle(h, dialog).children("New task"),
                  Button(h, {
                    class: "-my-2 -me-3",
                    onPress: TaskComposerMessageSchema.RequestedCloseComposer(),
                    size: "touch-icon",
                    variant: "ghost",
                  })
                    .id("close-composer-btn")
                    .attr("aria-label", "Close")
                    .children(
                      LucideIcon(h, { class: "size-5 shrink-0", icon: X })
                    )
                ),
              composerForm
            )
          )
        );
      },
    });
  },
});
