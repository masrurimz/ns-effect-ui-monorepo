import { it } from "@effect/vitest";
import type { Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { dueLabeller } from "./task-groups.ts";
import type { ViewTasks } from "./task-groups.ts";
import { viewRows } from "./task-row.ts";
import type { TaskListOptions } from "./task-row.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";

const timeZone = "Asia/Jakarta";
const now = DateTime.makeUnsafe("2026-12-28T10:00:00Z");

const taskOf = (input: {
  readonly dueAt: string;
  readonly id: string;
  readonly priority: Task["priority"];
  readonly tag: string;
  readonly title: string;
}): Task => ({
  canDelete: false,
  canEdit: false,
  createdAt: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
  done: false,
  dueAt: DateTime.makeUnsafe(input.dueAt),
  id: input.id,
  notes: "",
  orgId: "root",
  priority: input.priority,
  startedAt: null,
  tag: input.tag,
  title: input.title,
});

const tasks: readonly Task[] = [
  taskOf({
    dueAt: "2026-12-29T02:00:00Z",
    id: "t-high",
    priority: "high",
    tag: "Rumah Lestari",
    title: "Order the lamps",
  }),
  taskOf({
    dueAt: "2026-12-26T10:30:00Z",
    id: "t-normal",
    priority: "normal",
    tag: "General",
    title: "Call the electrician",
  }),
];

const Fixture = Html.component({
  message: TasksPageMessageSchema,
  model: Schema.Struct({ action: Schema.String }),
  name: "TaskRowFixture",
  props: Schema.Struct({ compactRows: Schema.Boolean }),
}).make({
  init: () => ({ action: "" }),
  update: {
    ClickedOpenComposer: ($) => $.evolve({ action: $.model.action }),
    ClickedSyncFeed: ($) => $.evolve({ action: $.model.action }),
    ClosedTaskDetail: ($) => $.evolve({ action: $.model.action }),
    CreatedTask: ($) => $.evolve({ action: $.model.action }),
    DeletedTask: ($, { id }) => $.evolve({ action: `deleted:${id}` }),
    FailedTask: ($) => $.evolve({ action: $.model.action }),
    OpenedTaskDetail: ($, { id }) => $.evolve({ action: `opened:${id}` }),
    RequestedCloseComposer: ($) => $.evolve({ action: $.model.action }),
    SubmittedDraft: ($) => $.evolve({ action: $.model.action }),
    ToggledTask: ($, { id }) => $.evolve({ action: `toggled:${id}` }),
    UpdatedTask: ($) => $.evolve({ action: $.model.action }),
  },
  view: (h, model) => {
    const options: TaskListOptions = {
      compact: true,
      compactRows: h.props.compactRows,
      dueLabel: dueLabeller({ locale: "en-US", now, timeZone }),
      itemSize: 79,
      justFinishedTaskId: null,
      renderAll: true,
      selectedTaskId: null,
    };

    const viewTasks: ViewTasks = {
      done: [],
      groups: [{ key: "overdue", tasks, title: "Overdue" }],
    };

    const rows = viewRows(h, viewTasks, options);

    return h.div.children([
      h.p.id("harness-log").children(model.action),
      ...Arr.map(rows, (row) => row.view()),
    ]);
  },
});

const services = TestHost.layer();

const log = Locator.attr("id", "harness-log");

it.effect("shows the tag, due text and high priority at the end", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, { compactRows: false });

    yield* play.expect(Locator.text("Rumah Lestari")).toExist();
    yield* play.expect(Locator.text("Tomorrow")).toExist();
    yield* play.expect(Locator.text("Sat, 5:30 PM")).toExist();
    yield* play.expect(Locator.text("High")).toExist();
    yield* play.expect(Locator.text("Normal")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("compact rows drop the tag but keep the due text", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, { compactRows: true });

    yield* play.expect(Locator.text("Rumah Lestari")).toBeAbsent();
    yield* play.expect(Locator.text("Tomorrow")).toExist();
  }).pipe(Effect.provide(services))
);

it.effect("opens, toggles and deletes a task from its row", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, { compactRows: false });

    yield* play.click(HtmlLocator.role("button", { name: "Order the lamps" }));
    yield* play.expect(log).toHaveText(/opened:t-high/u);

    yield* play.click(
      HtmlLocator.role("checkbox", { name: "Mark Order the lamps done" })
    );
    yield* play.expect(log).toHaveText(/toggled:t-high/u);

    yield* play.click(
      HtmlLocator.role("button", { name: "Delete Order the lamps" })
    );
    yield* play.expect(log).toHaveText(/deleted:t-high/u);
  }).pipe(Effect.provide(services))
);
