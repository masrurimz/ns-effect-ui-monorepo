import { assert, it } from "@effect/vitest";
import { TaskNotFound } from "@ns-effect-ui/domain";
import type { Task, UpdateTask } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { Router } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { TimeOfDay } from "effect/ui/kit";
import { Locator, Story, TestHost } from "effect/ui/testing";

import { ProjectsTag, UpdateTaskCommand } from "../../../shared/api/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import { TaskDetailModelSchema } from "./task-detail-schema.ts";
import {
  TaskDetail,
  TaskDetailEventsSchema,
  TaskDetailMessageSchema,
} from "./task-detail.ts";

const storyLayer = Layer.mergeAll(
  TestHost.layer(),
  UpdateTaskCommand.toLayer(Effect.succeed(() => Effect.die("story"))),
  Router.memory({ routes: AppRoute, url: "/" })
);

const seedAt = DateTime.makeUnsafe("2026-12-01T10:00:00Z");

const baseTask: Task = {
  canDelete: true,
  canEdit: true,
  createdAt: seedAt,
  done: false,
  dueAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
  id: "t-1",
  notes: "old notes",
  orgId: "root",
  priority: "normal",
  startedAt: null,
  tag: "General",
  title: "Old title",
};

const props = (selected: Task | null, timeZone = "UTC") => ({
  insetBottom: 0,
  keyboardHeight: 0,
  locale: "en-US",
  panel: false,
  placement: "footer" as const,
  selected,
  selectedTaskId: selected?.id ?? "missing",
  surface: "popover" as const,
  tasksState: "ready" as const,
  timeZone,
});

const Jakarta = "Asia/Jakarta";

const jakartaNoon = DateTime.makeUnsafe("2026-12-20T04:00:00Z");

const committedTask: Task = {
  ...baseTask,
  dueAt: DateTime.makeUnsafe("2026-12-21T04:00:00Z"),
  notes: "new notes",
  priority: "high",
  startedAt: seedAt,
  tag: "Work",
  title: "New title",
};

it.effect("shows a missing task state", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, props(null));

    yield* play.expect(Locator.text("Task not found")).toExist();
  }).pipe(Effect.provide(storyLayer))
);

it.effect("loading says loading, not missing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, {
      ...props(null),
      tasksState: "loading" as const,
    });

    yield* play.expect(Locator.text("Loading task")).toExist();
    yield* play.expect(Locator.text("Task not found")).toBeAbsent();
  }).pipe(Effect.provide(storyLayer))
);

it.effect("a failed load says so, not missing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, {
      ...props(null),
      tasksState: "failed" as const,
    });

    yield* play.expect(Locator.text("Could not load tasks")).toExist();
    yield* play.expect(Locator.text("Task not found")).toBeAbsent();
  }).pipe(Effect.provide(storyLayer))
);

it.effect("saves each edited field through tasks.update", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask, Jakarta));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.UpdatedDraftNotes({ value: "new notes" }))
      .send(TaskDetailMessageSchema.UpdatedDraftTag({ value: "Work" }))
      .send(
        TaskDetailMessageSchema.CommittedDue({
          now: DateTime.nowUnsafe(),
          timeZone: Jakarta,
          value: DateTime.makeUnsafe("2026-12-21T04:00:00Z"),
        })
      )
      .send(TaskDetailMessageSchema.SelectedDraftPriority({ priority: "high" }))
      .send(TaskDetailMessageSchema.SelectedDraftStage({ stage: "doing" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    assert.deepStrictEqual(story.pending[0]?.command.args, {
      dueAt: DateTime.makeUnsafe("2026-12-21T04:00:00Z"),
      id: "t-1",
      notes: "new notes",
      priority: "high",
      stage: "doing",
      tag: "Work",
      title: "New title",
    });

    story.resolve(UpdateTaskCommand, committedTask);

    story.emitted(TaskDetailEventsSchema.Updated({ task: committedTask }));
  }).pipe(Effect.provide(storyLayer))
);

it.effect("editing only the title sends only the title", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    assert.deepStrictEqual(story.pending[0]?.command.args, {
      id: "t-1",
      title: "New title",
    });

    story.resolve(UpdateTaskCommand, {
      ...baseTask,
      title: "New title",
    } satisfies Task);
    story.emitted(
      TaskDetailEventsSchema.Updated({
        task: { ...baseTask, title: "New title" },
      })
    );
  }).pipe(Effect.provide(storyLayer))
);

it.effect("does not rewrite the due time when only the title changes", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(
      TaskDetail,
      props({ ...baseTask, dueAt: jakartaNoon }, Jakarta)
    );

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    assert.deepStrictEqual(story.pending[0]?.command.args, {
      id: "t-1",
      title: "New title",
    });

    story.resolve(UpdateTaskCommand, { ...baseTask, title: "New title" });
    story.emitted(
      TaskDetailEventsSchema.Updated({
        task: { ...baseTask, title: "New title" },
      })
    );
  }).pipe(Effect.provide(storyLayer))
);

it.effect("clears the due date with null", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(
        TaskDetailMessageSchema.CommittedDue({
          now: DateTime.nowUnsafe(),
          timeZone: "UTC",
          value: null,
        })
      )
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    assert.deepStrictEqual(story.pending[0]?.command.args, {
      dueAt: null,
      id: "t-1",
    });

    story.resolve(UpdateTaskCommand, { ...baseTask, dueAt: null });
    story.emitted(
      TaskDetailEventsSchema.Updated({ task: { ...baseTask, dueAt: null } })
    );
  }).pipe(Effect.provide(storyLayer))
);

it.effect(
  "opening the due picker seeds tomorrow 09:00 in Jakarta after nine",
  () =>
    Effect.gen(function* test() {
      const story = yield* Story.make(
        TaskDetail,
        props({ ...baseTask, dueAt: null }, Jakarta)
      );

      const now = DateTime.makeUnsafe("2026-12-25T10:00:00Z");

      story.send(
        TaskDetailMessageSchema.ToggledDue({
          now,
          open: true,
          timeZone: Jakarta,
        })
      );

      assert.strictEqual(story.model.draftDueAt, null);
      assert.strictEqual(
        story.model.due.date?.epochMilliseconds,
        DateTime.makeUnsafe("2026-12-26T00:00:00Z").epochMilliseconds
      );
      assert.strictEqual(story.model.due.time, "09:00");

      story
        .send(
          TaskDetailMessageSchema.DueDraftChanged({
            draft: {
              date: DateTime.makeUnsafe("2026-12-26T00:00:00Z"),
              time: TimeOfDay.make("14:00"),
            },
          })
        )
        .send(
          TaskDetailMessageSchema.CommittedDue({
            now,
            timeZone: Jakarta,
            value: DateTime.makeUnsafe("2026-12-26T07:00:00Z"),
          })
        );

      assert.strictEqual(
        story.model.draftDueAt?.epochMilliseconds,
        DateTime.makeUnsafe("2026-12-26T07:00:00Z").epochMilliseconds
      );
    }).pipe(Effect.provide(storyLayer))
);

it.effect("closing the due picker without Done keeps the old due date", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask, Jakarta));
    const now = DateTime.makeUnsafe("2026-12-25T10:00:00Z");
    const before = story.model.draftDueAt;

    story
      .send(
        TaskDetailMessageSchema.ToggledDue({
          now,
          open: true,
          timeZone: Jakarta,
        })
      )
      .send(
        TaskDetailMessageSchema.DueDraftChanged({
          draft: {
            date: DateTime.makeUnsafe("2026-12-26T00:00:00Z"),
            time: TimeOfDay.make("14:00"),
          },
        })
      )
      .send(
        TaskDetailMessageSchema.ToggledDue({
          now,
          open: false,
          timeZone: Jakarta,
        })
      );

    assert.strictEqual(story.model.draftDueAt, before);
    assert.strictEqual(story.model.dueOpen, false);
  }).pipe(Effect.provide(storyLayer))
);

it.effect("a blank title keeps the draft and sends nothing", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "" }))
      .send(TaskDetailMessageSchema.SubmittedDetail());

    assert.strictEqual(story.pending.length, 0);
    assert.strictEqual(story.model.saving, false);
  }).pipe(Effect.provide(storyLayer))
);

it.effect("a background refetch keeps a dirty draft", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story.send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "Draft" }));

    story.props((current) => ({
      ...current,
      selected: { ...baseTask, notes: "server notes", title: "Server title" },
    }));

    assert.strictEqual(story.model.form.values.title, "Draft");
    assert.strictEqual(story.model.draftNotes, "old notes");
  }).pipe(Effect.provide(storyLayer))
);

it.effect("switching tasks loads that task", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story.send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "Draft" }));

    const other: Task = {
      ...baseTask,
      id: "t-2",
      notes: "other notes",
      title: "Other title",
    };

    story.props((current) => ({ ...current, selected: other }));

    assert.strictEqual(story.model.form.values.title, "Other title");
    assert.strictEqual(story.model.draftNotes, "other notes");
  }).pipe(Effect.provide(storyLayer))
);

it.effect("shows a refused save and keeps the draft", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    story.fail(UpdateTaskCommand, new TaskNotFound({ id: "t-1" }));

    assert.strictEqual(story.model.saving, false);
    assert.strictEqual(story.model.error, "The task could not be saved.");
    assert.strictEqual(story.model.form.values.title, "New title");
  }).pipe(Effect.provide(storyLayer))
);

it.effect("pressing Save sends the edit", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, props(baseTask));

    yield* play.expect(Locator.attr("id", "save-task-btn")).toBeDisabled();
    yield* play.type(HtmlLocator.label("Title"), "New title");
    yield* play.expect(Locator.attr("id", "save-task-btn")).toBeEnabled();
    yield* play.click(Locator.attr("id", "save-task-btn"));

    assert.strictEqual(play.root.model()?.draftNotes, "saved notes");
    assert.isFalse(play.root.model()?.saving ?? true);
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        TestHost.layer(),
        UpdateTaskCommand.toLayer(
          Effect.succeed((args: UpdateTask) =>
            Effect.succeed({
              ...baseTask,
              ...args,
              notes: "saved notes",
            })
          )
        ),
        Router.memory({ routes: AppRoute, url: "/" })
      )
    )
  )
);

it.effect("saving a task invalidates the projects tag", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    const command = story.pending[0]?.command;

    assert.isTrue(
      command !== undefined && command.invalidates.includes(ProjectsTag)
    );

    story.resolve(UpdateTaskCommand, {
      ...baseTask,
      title: "New title",
    } satisfies Task);
    story.emitted(
      TaskDetailEventsSchema.Updated({
        task: { ...baseTask, title: "New title" } satisfies Task,
      })
    );
  }).pipe(Effect.provide(storyLayer))
);

it.effect("restore clears the saving flag", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    assert.strictEqual(story.model.saving, true);

    const { restore } = TaskDetail.definition;

    if (restore === false || restore === undefined) {
      assert.fail("TaskDetail has no restore function");
    }

    const restored = Schema.decodeUnknownEffect(TaskDetailModelSchema)(
      restore(story.model, props(baseTask))
    );

    const restoredModel = yield* restored;

    assert.strictEqual(restoredModel.saving, false);

    story.resolve(UpdateTaskCommand, {
      ...baseTask,
      title: "New title",
    } satisfies Task);
    story.emitted(
      TaskDetailEventsSchema.Updated({
        task: { ...baseTask, title: "New title" } satisfies Task,
      })
    );
  }).pipe(Effect.provide(storyLayer))
);

it.effect("picking a day in the due picker keeps the pick", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, props(baseTask));

    yield* play.click(HtmlLocator.role("radio", { name: /Pick|Dec/u }));
    yield* play.click(
      HtmlLocator.role("button", { name: /December 25, 2026/u })
    );
    yield* play.expect(Locator.attr("aria-label", "Choose Due")).toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Done" }));
    yield* play
      .expect(HtmlLocator.role("radio", { name: /25/u }))
      .toHaveAttribute("aria-checked", "true");
  }).pipe(Effect.provide(storyLayer))
);

it.effect("a person who cannot edit cannot save", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(
      TaskDetail,
      props({ ...baseTask, canEdit: false })
    );

    story.send(TaskDetailMessageSchema.SubmittedDetail());
    assert.strictEqual(story.pending.length, 0);
  }).pipe(Effect.provide(storyLayer))
);

it.effect("a read-only member sees the same rows locked, with no Save", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, {
      ...props({ ...baseTask, canEdit: false }),
      placement: "footer" as const,
    });

    yield* play.expect(HtmlLocator.label("Title")).toHaveAttribute("readonly");
    yield* play
      .expect(HtmlLocator.role("radio", { name: "Normal" }))
      .toBeDisabled();
    yield* play
      .expect(HtmlLocator.role("radio", { name: "To do" }))
      .toBeDisabled();
    yield* play.expect(Locator.attr("id", "save-task-btn")).toBeAbsent();
    yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Old title");
  }).pipe(Effect.provide(storyLayer))
);

it.effect("closing a clean detail asks nothing", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story.send(TaskDetailMessageSchema.ClosedDetail());

    assert.strictEqual(story.model.discard, null);
    story.emitted(TaskDetailEventsSchema.Closed());
  }).pipe(Effect.provide(storyLayer))
);

it.effect("closing a dirty detail asks before it closes", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "Draft" }))
      .send(TaskDetailMessageSchema.ClosedDetail());

    assert.isNotNull(story.model.discard);
    assert.throws(() => {
      story.emitted(TaskDetailEventsSchema.Closed());
    });

    story.send(TaskDetailMessageSchema.DiscardKept());

    assert.strictEqual(story.model.discard, null);
    assert.strictEqual(story.model.form.values.title, "Draft");
    assert.throws(() => {
      story.emitted(TaskDetailEventsSchema.Closed());
    });

    story
      .send(TaskDetailMessageSchema.ClosedDetail())
      .send(TaskDetailMessageSchema.DiscardConfirmed());

    assert.strictEqual(story.model.discard, null);
    story.emitted(TaskDetailEventsSchema.Closed());
  }).pipe(Effect.provide(storyLayer))
);

it.effect("closing after a save asks nothing", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskDetail, props(baseTask));

    story
      .send(TaskDetailMessageSchema.UpdatedFormTitle({ value: "New title" }))
      .send(TaskDetailMessageSchema.SubmittedDetail())
      .expectExact(UpdateTaskCommand);

    story.resolve(UpdateTaskCommand, {
      ...baseTask,
      title: "New title",
    } satisfies Task);

    story.emitted(
      TaskDetailEventsSchema.Updated({
        task: { ...baseTask, title: "New title" } satisfies Task,
      })
    );

    story.props((current) => ({
      ...current,
      selected: { ...baseTask, title: "New title" },
    }));

    story.send(TaskDetailMessageSchema.ClosedDetail());

    assert.strictEqual(story.model.discard, null);
    story.emitted(TaskDetailEventsSchema.Closed());
  }).pipe(Effect.provide(storyLayer))
);

it.effect("an existing note shows directly in the edit form", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, props(baseTask));

    yield* play
      .expect(Locator.attr("id", "detail-notes-input"))
      .toHaveValue("old notes");
    yield* play
      .expect(HtmlLocator.role("button", { name: "Add notes" }))
      .toBeAbsent();
  }).pipe(Effect.provide(storyLayer))
);

it.effect("an empty note starts behind Add notes", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(TaskDetail, {
      ...props({ ...baseTask, notes: "" }),
    });

    yield* play.expect(Locator.attr("id", "detail-notes-input")).toBeAbsent();
    yield* play.click(HtmlLocator.role("button", { name: "Add notes" }));
    yield* play.type(Locator.attr("id", "detail-notes-input"), "Fresh note");
    yield* play
      .expect(Locator.attr("id", "detail-notes-input"))
      .toHaveValue("Fresh note");
  }).pipe(Effect.provide(storyLayer))
);
