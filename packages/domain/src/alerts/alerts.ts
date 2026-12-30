import * as Schema from "effect/Schema";

export const AlertPrefsSchema = Schema.Struct({
  invoices: Schema.Boolean,
  invites: Schema.Boolean,
  tasksDue: Schema.Boolean,
});

export type AlertPrefs = typeof AlertPrefsSchema.Type;

export const defaultAlertPrefs: AlertPrefs = {
  invoices: true,
  invites: true,
  tasksDue: true,
};

export const AlertItemSchema = Schema.Struct({
  dueAt: Schema.NullOr(Schema.DateTimeUtc),
  id: Schema.String,
  kind: Schema.Literals(["task", "invite", "invoice"]),
  label: Schema.String,
  orgId: Schema.String,
  projectId: Schema.optionalKey(Schema.String),
});

export type AlertItem = typeof AlertItemSchema.Type;

export const AlertsViewSchema = Schema.Struct({
  counts: Schema.Struct({
    invoices: Schema.Int,
    invites: Schema.Int,
    openTasks: Schema.Int,
  }),
  items: Schema.Array(AlertItemSchema),
  prefs: AlertPrefsSchema,
});

export type AlertsView = typeof AlertsViewSchema.Type;

export const SetAlertPrefsSchema = Schema.Struct({
  invoices: Schema.optionalKey(Schema.Boolean),
  invites: Schema.optionalKey(Schema.Boolean),
  tasksDue: Schema.optionalKey(Schema.Boolean),
});

export type SetAlertPrefs = typeof SetAlertPrefsSchema.Type;
