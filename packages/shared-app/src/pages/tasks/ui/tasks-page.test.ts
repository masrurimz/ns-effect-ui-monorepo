import { assert, it } from "@effect/vitest";
import type { Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { Story, TestHost } from "effect/ui/testing";

import {
  AlertsQuery,
  MembersQuery,
  ProjectsQuery,
  TasksQuery,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import {
  Device,
  Insets,
  Settings,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { PendingDelete } from "./pending-delete.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import { TasksPageEventsSchema, TasksPageNoDeps } from "./tasks-page.ts";

const task: Task = {
  canDelete: true,
  canEdit: true,
  createdAt: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
  done: false,
  dueAt: null,
  id: "t-1",
  notes: "",
  orgId: "root",
  priority: "normal",
  startedAt: null,
  tag: "General",
  title: "One",
};

const TasksPage = Component.provide(TasksPageNoDeps, [
  Device,
  Settings,
  PendingDelete,
]);

const testLayer = Layer.mergeAll(
  TestHost.layer(),
  testKeyboard().layer,
  testViewport().layer,
  Insets.layerTest,
  CurrentUserQuery.toLayer(() =>
    Effect.succeed({
      email: "user@example.com",
      emailVerified: true,
      name: "User",
    })
  ),
  TasksQuery.toLayer(
    Effect.succeed((_args: { readonly tenantId: string }) =>
      Effect.succeed([task])
    )
  ),
  WorkspacesQuery.toLayer(() =>
    Effect.succeed({ currentTenantId: "tenant-1", workspaces: [] })
  ),
  AlertsQuery.toLayer(() =>
    Effect.succeed({
      counts: { invoices: 0, invites: 0, openTasks: 0 },
      items: [],
      prefs: { invoices: true, invites: true, tasksDue: true },
    })
  ),
  MembersQuery.toLayer(() =>
    Effect.succeed({
      assignableRoles: [],
      canInvite: false,
      invitePlaces: [],
      members: [],
      myRoleKey: "member",
    })
  ),
  ProjectsQuery.toLayer(() => Effect.succeed([]))
);

const props = {
  composerOpen: false,
  insetBottom: 0,
  insetTop: 0,
  newInHeader: false,
  selectedTaskId: "t-1",
  taskError: "",
  tenantId: "tenant-1",
  view: "all" as const,
};

it.effect("deleting the open task closes the detail", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TasksPage, props);

    story
      .keepPending("currentUser")
      .keepPending("tasks")
      .keepPending("alerts")
      .keepPending("members")
      .keepPending("projects")
      .keepPending("workspaces")
      .send(TasksPageMessageSchema.DeletedTask({ id: "t-1", title: "One" }));

    story.emitted(
      TasksPageEventsSchema.DeletedTask({ id: "t-1", title: "One" }),
      TasksPageEventsSchema.ClosedTaskDetail()
    );
  }).pipe(Effect.provide(testLayer))
);

it.effect("deleting another task leaves the detail open", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TasksPage, props);

    story
      .keepPending("currentUser")
      .keepPending("tasks")
      .keepPending("alerts")
      .keepPending("members")
      .keepPending("projects")
      .keepPending("workspaces")
      .send(TasksPageMessageSchema.DeletedTask({ id: "t-2", title: "Two" }));

    story.emitted(
      TasksPageEventsSchema.DeletedTask({ id: "t-2", title: "Two" })
    );

    assert.strictEqual(story.emitted.length, 0);
  }).pipe(Effect.provide(testLayer))
);
