import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  AppearanceSchema,
  Device,
  Settings,
  UpdatePreferences,
} from "../../../shared/device/index.ts";
import type { Appearance } from "../../../shared/device/index.ts";
import {
  ChoiceRow,
  FormCard,
  Page,
  SwitchRow,
} from "../../../shared/ui/blocks/index.ts";

export const LookMessageSchema = UiSchema.TaggedEnum({
  AppearancePicked: { appearance: AppearanceSchema },
  ToggledCompactList: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
});

const appearanceLabels: Readonly<Record<Appearance, string>> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

const appearances = ["system", "light", "dark"] as const;

const isAppearance = Schema.is(AppearanceSchema);

export const LookPageNoDeps = Html.component({
  message: LookMessageSchema,
  model: Schema.Struct({}),
  name: "LookPage",
  reads: { device: Device, settings: Settings },
}).make({
  init: () => ({}),
  update: {
    AppearancePicked: ($, { appearance }) =>
      $.run(UpdatePreferences.make({ appearance })),
    ToggledCompactList: ($, { checked }) =>
      $.run(UpdatePreferences.make({ compactList: checked })),
    ToggledHaptics: ($, { checked }) =>
      $.run(UpdatePreferences.make({ haptics: checked })),
  },
  view: (h) => {
    const { appearance, compactList, haptics } = h.reads.settings;
    const vibrates = h.reads.device.viewportNative;

    return Page(h, { title: "Look" }).children(
      FormCard(h, {
        children: [
          ChoiceRow(h, {
            help: "Your device decides until you change it",
            label: "Appearance",
            name: "appearance",
            onPicked: (value) =>
              isAppearance(value)
                ? LookMessageSchema.AppearancePicked({ appearance: value })
                : LookMessageSchema.AppearancePicked({ appearance }),
            options: Arr.map(appearances, (value) => ({
              label: appearanceLabels[value],
              value,
            })),
            value: appearance,
          }),
          SwitchRow(h, {
            checked: compactList,
            description: "Show more tasks at once",
            id: "switch-compact-list",
            label: "Compact list",
            onToggle: (checked) =>
              LookMessageSchema.ToggledCompactList({ checked }),
          }),
          ...(vibrates
            ? [
                SwitchRow(h, {
                  checked: haptics,
                  description: "Vibrate when you tap",
                  id: "switch-haptics",
                  label: "Haptics",
                  onToggle: (checked) =>
                    LookMessageSchema.ToggledHaptics({ checked }),
                }),
              ]
            : []),
        ],
      })
    );
  },
});
