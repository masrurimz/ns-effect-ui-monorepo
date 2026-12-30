import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { RadioGroup } from "effect/ui/kit";

import { Card } from "#ui/card";
import {
  RadioGroupIndicator,
  RadioGroupLabel,
  RadioGroupRadio,
  RadioGroupRoot,
} from "#ui/radio-group";
import { Switch } from "#ui/switch";

import {
  AppearanceSchema,
  Device,
  Settings,
  UpdatePreferences,
} from "../../../shared/device/index.ts";
import type { Appearance } from "../../../shared/device/index.ts";
import {
  GroupedSeparator,
  Page,
  RowText,
} from "../../../shared/ui/blocks/index.ts";

export const LookMessageSchema = UiSchema.TaggedEnum({
  AppearancePicked: { appearance: AppearanceSchema },
  ToggledCompactList: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
});

export type LookPageMessage = typeof LookMessageSchema.Type;

const appearanceLabels: Readonly<Record<Appearance, string>> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

const SettingRow = (
  h: Html.H<LookPageMessage>,
  options: {
    readonly checked: boolean;
    readonly detail: string;
    readonly id: string;
    readonly onToggle: (checked: boolean) => LookPageMessage;
    readonly title: string;
  }
) =>
  h.div
    .class(
      "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
    )
    .children(
      RowText(h, { detail: options.detail, title: options.title }),
      h.div.class("flex min-h-11 shrink-0 items-center").children(
        Switch(h, {
          onToggle: ({ checked }) => options.onToggle(checked),
          props: { checked: options.checked, name: options.id },
        })
          .id(options.id)
          .attr("aria-label", options.title)
      )
    );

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
      Card(h, { size: "list" }).children(
        h.div.class("flex min-h-15 min-w-0 flex-col gap-3 px-4 py-3").children(
          h.div.class("flex").children(
            RowText(h, {
              detail: "Your device decides until you change it",
              title: "Appearance",
            })
          ),
          RadioGroup(h, {
            onEmit: {
              Picked: ({ value }) =>
                isAppearance(value)
                  ? LookMessageSchema.AppearancePicked({ appearance: value })
                  : undefined,
            },
            props: {
              items: Arr.map(appearances, (value) => ({ value })),
              name: "appearance",
              value: appearance,
            },
            view: (radioGroup) =>
              RadioGroupRoot(h, radioGroup, {
                orientation: "horizontal",
              }).children(
                Arr.map(appearances, (value) =>
                  RadioGroupLabel(h).children(
                    RadioGroupRadio(h, radioGroup, { value }).children(
                      RadioGroupIndicator(h, radioGroup, { value })
                    ),
                    appearanceLabels[value]
                  )
                )
              ),
          })
        ),
        GroupedSeparator(h),
        SettingRow(h, {
          checked: compactList,
          detail: "Show more tasks at once",
          id: "switch-compact-list",
          onToggle: (checked) =>
            LookMessageSchema.ToggledCompactList({ checked }),
          title: "Compact list",
        }),
        vibrates ? GroupedSeparator(h) : null,
        vibrates
          ? SettingRow(h, {
              checked: haptics,
              detail: "Vibrate when you tap",
              id: "switch-haptics",
              onToggle: (checked) =>
                LookMessageSchema.ToggledHaptics({ checked }),
              title: "Haptics",
            })
          : null
      )
    );
  },
});
