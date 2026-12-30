import { Component, UiSchema } from "effect/ui";

import {
  defaultPreferences,
  PreferencesSchema,
  watchPreferences,
} from "./preferences.ts";

export const SettingsMessageSchema = UiSchema.TaggedEnum({
  PreferencesChanged: { preferences: PreferencesSchema },
});

export const Settings = Component.define({
  message: SettingsMessageSchema,
  model: PreferencesSchema,
  name: "Settings",
  shares: { value: ({ model }) => model },
}).make({
  init: () => defaultPreferences,
  subscriptions: () => [
    watchPreferences((preferences) =>
      SettingsMessageSchema.PreferencesChanged({ preferences })
    ),
  ],
  update: {
    PreferencesChanged: ($, { preferences }) => $.evolve(preferences),
  },
});
