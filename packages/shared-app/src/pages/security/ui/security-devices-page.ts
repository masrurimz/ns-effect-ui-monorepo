import * as Arr from "effect/Array";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { MonitorSmartphone } from "lucide";

import { Badge } from "#ui/badge";
import { Button } from "#ui/button";
import { Card } from "#ui/card";

import {
  RevokeOtherSessions,
  RevokeSession,
  SessionsQuery,
} from "../../../shared/api/index.ts";
import { formatDeviceDate } from "../../../shared/auth/index.ts";
import {
  ConfirmDialog,
  GroupedSeparator,
  IconTile,
  Page,
  RowText,
} from "../../../shared/ui/blocks/index.ts";

export const SecurityDevicesModelSchema = Schema.Struct({
  confirmingRevokeAll: Schema.Boolean,
  confirmingSessionId: Schema.NullOr(Schema.String),
  error: Schema.String,
  notice: Schema.String,
  revoking: Schema.Boolean,
});

export const SecurityDevicesMessageSchema = UiSchema.TaggedEnum({
  CancelRevokeAll: {},
  CancelRevokeSession: {},
  RevokeAllClicked: {},
  RevokeAllConfirmed: {},
  RevokeAllFailed: {},
  RevokeAllSucceeded: {},
  RevokeSessionClicked: { sessionId: Schema.String },
  RevokeSessionConfirmed: { sessionId: Schema.String },
  RevokeSessionFailed: { reason: Schema.String },
  RevokeSessionSucceeded: {},
});

export const SecurityDevicesPageNoDeps = Html.component({
  message: SecurityDevicesMessageSchema,
  model: SecurityDevicesModelSchema,
  name: "SecurityDevicesPage",
  props: Schema.Struct({}),
  queries: {
    sessions: { args: () => ({}), query: SessionsQuery },
  },
  restore: (model) => ({ ...model, revoking: false }),
}).make({
  init: () => ({
    confirmingRevokeAll: false,
    confirmingSessionId: null,
    error: "",
    notice: "",
    revoking: false,
  }),
  update: {
    CancelRevokeAll: ($) => $.evolve({ confirmingRevokeAll: false }),
    CancelRevokeSession: ($) => $.evolve({ confirmingSessionId: null }),
    RevokeAllClicked: ($) => $.evolve({ confirmingRevokeAll: true }),
    RevokeAllConfirmed: ($) =>
      $.model.revoking
        ? $.model
        : $.evolve({ revoking: true }).run(
            RevokeOtherSessions.make({}).pipe(
              Command.match({
                onFailure: () => SecurityDevicesMessageSchema.RevokeAllFailed(),
                onSuccess: () =>
                  SecurityDevicesMessageSchema.RevokeAllSucceeded(),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    RevokeAllFailed: ($) =>
      $.evolve({
        confirmingRevokeAll: false,
        error: "Could not sign out other devices. Try again.",
        revoking: false,
      }),
    RevokeAllSucceeded: ($) =>
      $.evolve({
        confirmingRevokeAll: false,
        error: "",
        notice: "Signed out of other devices.",
        revoking: false,
      }),
    RevokeSessionClicked: ($, { sessionId }) =>
      $.evolve({ confirmingSessionId: sessionId }),
    RevokeSessionConfirmed: ($, { sessionId }) =>
      $.model.revoking
        ? $.model
        : $.evolve({ revoking: true }).run(
            RevokeSession.make({ sessionId }).pipe(
              Command.match({
                onFailure: (error) =>
                  SecurityDevicesMessageSchema.RevokeSessionFailed({
                    reason: Predicate.isTagged("Rejected")(error.reason)
                      ? error.reason.message
                      : "Could not sign out that device. Try again.",
                  }),
                onSuccess: () =>
                  SecurityDevicesMessageSchema.RevokeSessionSucceeded(),
              }),
              Command.afterRefetch("5 seconds")
            )
          ),
    RevokeSessionFailed: ($, { reason }) =>
      $.evolve({ confirmingSessionId: null, error: reason, revoking: false }),
    RevokeSessionSucceeded: ($) =>
      $.evolve({
        confirmingSessionId: null,
        error: "",
        notice: "Device signed out.",
        revoking: false,
      }),
  },
  view(h, model) {
    const sessions = AsyncResult.match(h.queries.sessions, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const hasOtherSessions =
      sessions !== null && Arr.some(sessions, (session) => !session.isCurrent);

    return Page(h, {
      subtitle:
        sessions === null
          ? "Signed-in devices"
          : `${sessions.length} signed-in device${sessions.length === 1 ? "" : "s"}`,
      title: "Devices",
    }).children(
      AsyncResult.isFailure(h.queries.sessions)
        ? Card(h, { size: "list" }).children(
            h.div
              .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
              .children(
                RowText(h, {
                  detail: null,
                  title: "Could not load your devices. Reload the page.",
                })
              )
          )
        : null,
      AsyncResult.isInitial(h.queries.sessions)
        ? Card(h, { size: "list" }).children(
            h.div
              .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
              .children(
                RowText(h, { detail: null, title: "Loading your devices…" })
              )
          )
        : null,
      sessions !== null && sessions.length === 0
        ? Card(h, { size: "list" }).children(
            h.div
              .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
              .children(
                RowText(h, { detail: null, title: "No signed-in devices." })
              )
          )
        : null,
      sessions !== null && sessions.length > 0
        ? Card(h, { size: "list" }).children(
            Arr.flatMap(sessions, (session, index) => {
              const row = h.div
                .key(session.id)
                .class(
                  "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2"
                )
                .children(
                  IconTile(h, { icon: MonitorSmartphone }),
                  RowText(h, {
                    detail: `Last active ${formatDeviceDate(session.lastActiveAt)}`,
                    title: session.title,
                  }),
                  session.isCurrent
                    ? Badge(h, { variant: "secondary" }).children("This device")
                    : ConfirmDialog(h, {
                        confirmLabel: "Sign out",
                        description: `Sign out of ${session.title}? That device will need to sign in again.`,
                        id: `sign-out-${session.id}`,
                        onCancel:
                          SecurityDevicesMessageSchema.CancelRevokeSession(),
                        onConfirm:
                          SecurityDevicesMessageSchema.RevokeSessionConfirmed({
                            sessionId: session.id,
                          }),
                        onOpen:
                          SecurityDevicesMessageSchema.RevokeSessionClicked({
                            sessionId: session.id,
                          }),
                        open: model.confirmingSessionId === session.id,
                        saving: model.revoking,
                        title: `Sign out of ${session.title}?`,
                        trigger: Button(h, {
                          size: "touch",
                          variant: "secondary",
                        })
                          .id(`sign-out-${session.id}`)
                          .children("Sign out"),
                      })
                );

              return [index === 0 ? null : GroupedSeparator(h), row];
            })
          )
        : null,

      hasOtherSessions
        ? ConfirmDialog(h, {
            confirmLabel: "Sign out everywhere else",
            description:
              "This signs out every other device. This device stays signed in.",
            id: "sign-out-everywhere",
            onCancel: SecurityDevicesMessageSchema.CancelRevokeAll(),
            onConfirm: SecurityDevicesMessageSchema.RevokeAllConfirmed(),
            onOpen: SecurityDevicesMessageSchema.RevokeAllClicked(),
            open: model.confirmingRevokeAll,
            saving: model.revoking,
            title: "Sign out of other devices?",
            trigger: Button(h, { size: "touch", variant: "secondary" })
              .id("sign-out-everywhere-btn")
              .children("Sign out everywhere else"),
          })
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
