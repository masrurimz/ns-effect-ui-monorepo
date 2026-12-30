import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";

import {
  AccessApiFailure,
  MembersQuery,
  PendingInvitesQuery,
  SwitchWorkspace,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import { AuthFailure } from "../../../shared/auth/index.ts";
import { TriggerHaptic } from "../../../shared/device/index.ts";
import { DeleteTaskCommand } from "./delete-task.ts";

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
  FlushStarted: {},
  RemovePending: {},
  UndoRequested: {},
  WorkspaceSwitched: { deletedId: Schema.NullOr(Schema.String) },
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

export class FlushThenSwitch extends Command.Service<FlushThenSwitch>()(
  "app/FlushThenSwitch",
  {
    args: {
      pendingDeleteId: Schema.NullOr(Schema.String),
      tenantId: Schema.String,
    },
    error: Schema.Union([AccessApiFailure, AuthFailure]),
    invalidates: () => [WorkspacesQuery, MembersQuery, PendingInvitesQuery],
    success: Schema.Struct({ deletedId: Schema.NullOr(Schema.String) }),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const deleteTask = yield* DeleteTaskCommand;
      const switchWorkspace = yield* SwitchWorkspace;

      return ({ pendingDeleteId, tenantId }) =>
        Effect.gen(function* flushThenSwitch() {
          const deleted =
            pendingDeleteId !== null &&
            (yield* deleteTask({ id: pendingDeleteId }).pipe(Effect.isSuccess));

          yield* switchWorkspace({ tenantId });

          return { deletedId: deleted ? pendingDeleteId : null };
        });
    })
  );
}

export const PendingDelete = Component.define({
  message: PendingDeleteMessageSchema,
  model: PendingDeleteModelSchema,
  name: "PendingDelete",

  shares: {
    receives: [
      "Cleared",
      "DeletedTask",
      "FlushStarted",
      "RemovePending",
      "UndoRequested",
      "WorkspaceSwitched",
    ],
    value: ({ model }) => model,
  },
  restore: false,
}).make({
  init: () => ({ error: "", hiddenTaskIds: [], undoTask: null }),
  update: {
    Cleared: ($) => $.evolve({ error: "", hiddenTaskIds: [], undoTask: null }),
    DeletedTask: ($, { id, title }) => {
      const previous = $.model.undoTask;

      const next = $.evolve({
        error: "",
        hiddenTaskIds: (ids) => Arr.append(ids, id),
        undoTask: { id, title },
      }).run(TriggerHaptic.make({ style: "thud" }));

      return previous === null ? next : next.run(removeTaskNow(previous.id));
    },
    DeleteFailed: ($, { id }) =>
      $.evolve({
        error: "The task could not be deleted.",
        hiddenTaskIds: without(id),
      }).run(
        TriggerHaptic.make({
          style: "warning",
        })
      ),
    DeleteSucceeded: ($, { id }) => $.evolve({ hiddenTaskIds: without(id) }),
    FlushStarted: ($) => $.evolve({ undoTask: null }),
    RemovePending: ($) => {
      const pending = $.model.undoTask;

      return pending === null
        ? $.model
        : $.evolve({ undoTask: null }).run(removeTaskNow(pending.id));
    },
    WorkspaceSwitched: ($, { deletedId }) =>
      $.evolve({
        error: "",
        hiddenTaskIds: deletedId === null ? [] : [deletedId],
        undoTask: null,
      }),
    UndoRequested: ($) => {
      const pending = $.model.undoTask;

      return pending === null
        ? $.model
        : $.evolve({
            hiddenTaskIds: without(pending.id),
            undoTask: null,
          }).run(
            TriggerHaptic.make({
              style: "tick",
            })
          );
    },
  },
});
