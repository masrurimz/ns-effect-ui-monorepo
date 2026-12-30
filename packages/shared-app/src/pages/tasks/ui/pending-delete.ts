import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";

import {
  AccessApiFailure,
  MembersQuery,
  PendingInvitesQuery,
  SwitchWorkspace,
  TasksQuery,
  TasksTag,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import {
  AuthFailure,
  CurrentUserQuery,
  SessionQuery,
  SignOut,
} from "../../../shared/auth/index.ts";
import { TriggerHaptic } from "../../../shared/device/index.ts";
import { DeleteTaskCommand } from "./delete-task.ts";
import { UndoWindow } from "./undo-window.ts";

export const PendingDeleteModelSchema = Schema.Struct({
  error: Schema.String,
  hiddenTaskIds: Schema.Array(Schema.String),
  undoTask: Schema.NullOr(
    Schema.Struct({ id: Schema.String, title: Schema.String })
  ),
});

export const PendingDeleteMessageSchema = UiSchema.TaggedEnum({
  Cleared: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  DeleteFailed: { id: Schema.String },
  DeleteSucceeded: { id: Schema.String },
  FlushStarted: { id: Schema.String },
  RemovePending: {},
  UndoRequested: {},
  UndoWindowEnded: { id: Schema.String },
});

const without = (id: string) => (ids: readonly string[]) =>
  Arr.filter(ids, (hidden) => hidden !== id);

const removeTaskNow = (id: string) =>
  DeleteTaskCommand.make({ id }).pipe(
    Command.match({
      onFailure: () => PendingDeleteMessageSchema.DeleteFailed({ id }),
      onSuccess: () => PendingDeleteMessageSchema.DeleteSucceeded({ id }),
    }),
    Command.afterRefetch("5 seconds")
  );

export class FlushPendingDelete extends Command.Service<FlushPendingDelete>()(
  "app/FlushPendingDelete",
  {
    args: {
      action: Schema.Literals(["sign-out", "switch"]),
      id: Schema.String,
      tenantId: Schema.NullOr(Schema.String),
    },
    error: Schema.Union([AccessApiFailure, AuthFailure]),
    invalidates: ({ action }) =>
      action === "switch"
        ? [
            TasksQuery,
            TasksTag,
            WorkspacesQuery,
            MembersQuery,
            PendingInvitesQuery,
          ]
        : [
            CurrentUserQuery,
            SessionQuery,
            TasksQuery,
            TasksTag,
            WorkspacesQuery,
            MembersQuery,
            PendingInvitesQuery,
          ],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const deleteTask = yield* DeleteTaskCommand;
      const switchWorkspace = yield* SwitchWorkspace;
      const signOut = yield* SignOut;

      return ({
        action,
        id,
        tenantId,
      }: {
        readonly action: "sign-out" | "switch";
        readonly id: string;
        readonly tenantId: string | null;
      }) =>
        Effect.gen(function* flush() {
          yield* deleteTask({ id }).pipe(Effect.ignore);

          if (action === "switch") {
            if (tenantId !== null) {
              yield* switchWorkspace({ tenantId });
            }
          } else {
            yield* signOut({});
          }
        });
    })
  );
}

export const PendingDelete = Component.define({
  message: PendingDeleteMessageSchema,
  model: PendingDeleteModelSchema,
  name: "PendingDelete",
  props: Schema.Struct({ hapticsEnabled: Schema.Boolean }),
  shares: {
    receives: [
      "Cleared",
      "DeletedTask",
      "FlushStarted",
      "RemovePending",
      "UndoRequested",
    ],
    value: ({ model }) => model,
  },
}).make({
  init: () => ({ error: "", hiddenTaskIds: [], undoTask: null }),
  update: {
    Cleared: ($) => $.evolve({ error: "", hiddenTaskIds: [], undoTask: null }),
    DeletedTask: ($, { id, title }) => {
      const previous = $.model.undoTask;

      const next = $.evolve({
        error: "",
        hiddenTaskIds: (ids) => [...ids, id],
        undoTask: { id, title },
      }).run(
        UndoWindow.make({ id }).pipe(
          Command.map(() => PendingDeleteMessageSchema.UndoWindowEnded({ id }))
        ),
        TriggerHaptic.make({ enabled: $.props.hapticsEnabled, style: "thud" })
      );

      return previous === null ? next : next.run(removeTaskNow(previous.id));
    },
    DeleteFailed: ($, { id }) =>
      $.evolve({
        error: "The task could not be deleted.",
        hiddenTaskIds: without(id),
      }).run(
        TriggerHaptic.make({
          enabled: $.props.hapticsEnabled,
          style: "warning",
        })
      ),
    DeleteSucceeded: ($, { id }) => $.evolve({ hiddenTaskIds: without(id) }),
    FlushStarted: ($, { id }) =>
      $.model.undoTask?.id === id
        ? $.evolve({ undoTask: null }).run(Command.interrupt(UndoWindow))
        : $.model,
    RemovePending: ($) => {
      const pending = $.model.undoTask;

      return pending === null
        ? $.model
        : $.evolve({ undoTask: null }).run(
            Command.interrupt(UndoWindow),
            removeTaskNow(pending.id)
          );
    },
    UndoRequested: ($) => {
      const pending = $.model.undoTask;

      return pending === null
        ? $.model
        : $.evolve({
            hiddenTaskIds: without(pending.id),
            undoTask: null,
          }).run(
            Command.interrupt(UndoWindow),
            TriggerHaptic.make({
              enabled: $.props.hapticsEnabled,
              style: "tick",
            })
          );
    },
    UndoWindowEnded: ($, { id }) =>
      $.model.undoTask?.id === id
        ? $.evolve({ undoTask: null }).run(removeTaskNow(id))
        : $.model,
  },
});
