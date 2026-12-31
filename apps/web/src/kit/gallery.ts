import { Device, Settings } from "@ns-effect-ui/shared";
import { HuePicker, SectionTitle } from "@ns-effect-ui/shared/kit";
import { Button, ButtonLink } from "@ns-effect-ui/shared/ui/button";
import { ButtonGroup } from "@ns-effect-ui/shared/ui/button-group";
import {
  RadioGroupIndicator,
  RadioGroupLabel,
  RadioGroupRadio,
  RadioGroupRoot,
} from "@ns-effect-ui/shared/ui/radio-group";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Component, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { RadioGroup } from "effect/ui/kit";

import { ChoiceRowsSection } from "./sections/choice-rows.ts";
import { DatePickersSection } from "./sections/date-pickers.ts";
import { FiltersSection } from "./sections/filters.ts";
import { FormActionsSection } from "./sections/form-actions.ts";
import { FormRowsSection } from "./sections/form-rows.ts";
import { KitBasicsSection } from "./sections/kit-basics.ts";
import { ListRowsSection } from "./sections/list-rows.ts";
import { StepsSection } from "./sections/steps.ts";

const sectionIds = [
  "form-rows",
  "choice-rows",
  "form-actions",
  "steps",
  "filters",
  "basics",
  "list-rows",
  "date-pickers",
] as const;

type SectionId = (typeof sectionIds)[number];

const SectionIdSchema = Schema.Literals(sectionIds);

const sectionLabels: Readonly<Record<SectionId, string>> = {
  "choice-rows": "Choice rows",
  "date-pickers": "Date pickers",
  "form-actions": "Form actions",
  "form-rows": "Form rows",
  basics: "Basics",
  filters: "Filters",
  steps: "Steps",
  "list-rows": "List rows",
};

const hues = ["violet", "blue", "honey", "indigo", "plum", "slate"] as const;

type Hue = (typeof hues)[number];

const HueSchema = Schema.Literals(hues);

const hueClasses: Readonly<Record<Hue, string>> = {
  blue: "hue-blue",
  honey: "hue-honey",
  indigo: "hue-indigo",
  plum: "hue-plum",
  slate: "hue-slate",
  violet: "hue-violet",
};

const oses = ["apple", "android", "windows", "linux"] as const;

type Os = (typeof oses)[number];

const OsSchema = Schema.Literals(oses);

const isOs = Schema.is(OsSchema);

const osLabels: Readonly<Record<Os, string>> = {
  android: "Android",
  apple: "Apple",
  linux: "Linux",
  windows: "Windows",
};

const themes = ["light", "dark"] as const;

const ThemeSchema = Schema.Literals(themes);

const isSectionId = Schema.is(SectionIdSchema);

const sectionFromHash = (): SectionId | null => {
  const hash = Str.replace(globalThis.location.hash, /^#/u, "");

  return isSectionId(hash) ? hash : null;
};

const initialModel = () => {
  const params = new URLSearchParams(globalThis.location.search);
  const hueParam = params.get("hue");
  const osParam = params.get("os");
  const onlyParam = params.get("only");
  const themeParam = params.get("theme");

  return {
    hue:
      hueParam !== null && Schema.is(HueSchema)(hueParam) ? hueParam : "violet",
    only:
      onlyParam !== null && isSectionId(onlyParam)
        ? onlyParam
        : sectionFromHash(),
    os: osParam !== null && isOs(osParam) ? osParam : "apple",
    theme:
      themeParam !== null && Schema.is(ThemeSchema)(themeParam)
        ? themeParam
        : "light",
  };
};

export const GalleryMessageSchema = UiSchema.TaggedEnum({
  HashChanged: { section: Schema.NullOr(SectionIdSchema) },
  HuePicked: { hue: HueSchema },
  OsPicked: { os: OsSchema },
  ThemePicked: { theme: ThemeSchema },
});

type GalleryMessage = typeof GalleryMessageSchema.Type;

const GalleryModelSchema = Schema.Struct({
  hue: HueSchema,
  only: Schema.NullOr(SectionIdSchema),
  os: OsSchema,
  theme: ThemeSchema,
});

const sections = [
  {
    id: "form-rows",
    render: (h: Html.H<GalleryMessage>) => FormRowsSection(h, {}),
  },
  {
    id: "choice-rows",
    render: (h: Html.H<GalleryMessage>) => ChoiceRowsSection(h, {}),
  },
  {
    id: "form-actions",
    render: (h: Html.H<GalleryMessage>) => FormActionsSection(h, {}),
  },
  { id: "steps", render: (h: Html.H<GalleryMessage>) => StepsSection(h, {}) },
  {
    id: "filters",
    render: (h: Html.H<GalleryMessage>) => FiltersSection(h, {}),
  },
  {
    id: "basics",
    render: (h: Html.H<GalleryMessage>) => KitBasicsSection(h, {}),
  },
  {
    id: "list-rows",
    render: (h: Html.H<GalleryMessage>) => ListRowsSection(h, {}),
  },
  {
    id: "date-pickers",
    render: (h: Html.H<GalleryMessage>) => DatePickersSection(h, {}),
  },
] as const;

const GalleryNoDeps = Html.component({
  message: GalleryMessageSchema,
  model: GalleryModelSchema,
  name: "KitGallery",
}).make({
  init: () => initialModel(),
  subscriptions: () => [
    Subscription.make(
      "kit/hashchange",
      Stream.fromEventListener(globalThis, "hashchange").pipe(
        Stream.map(() =>
          GalleryMessageSchema.HashChanged({ section: sectionFromHash() })
        )
      )
    ),
  ],
  update: {
    HashChanged: ($, { section }) => $.evolve({ only: section }),
    HuePicked: ($, { hue }) => $.evolve({ hue }),
    OsPicked: ($, { os }) => $.evolve({ os }),
    ThemePicked: ($, { theme }) => $.evolve({ theme }),
  },
  view: (h, model) => {
    const visible = Arr.filter(
      sections,
      (section) => model.only === null || section.id === model.only
    );

    return h.div
      .class(model.theme === "dark" ? "dark" : "")
      .attr("data-theme", "app")
      .children(
        h.div
          .class(
            `flex min-h-screen flex-col gap-6 bg-background px-4 py-6 text-foreground sm:px-6 ${hueClasses[model.hue]}`
          )
          .attr("data-os", model.os)
          .children(
            h.div.class("flex flex-col gap-4").children(
              h.div
                .class("flex flex-wrap items-end justify-between gap-4")
                .children(
                  h.div
                    .class("flex min-w-0 flex-col gap-0.5")
                    .children(
                      h.h1
                        .class("m-0 text-title text-foreground")
                        .children("Kit gallery"),
                      h.p
                        .class("m-0 text-sm text-muted-foreground")
                        .children("Every form part, in every state.")
                    ),
                  ButtonGroup(h, { label: "Theme" }).children(
                    Button(h, {
                      onPress: GalleryMessageSchema.ThemePicked({
                        theme: "light",
                      }),
                      variant:
                        model.theme === "light" ? "default" : "secondary",
                    }).children("Light"),
                    Button(h, {
                      onPress: GalleryMessageSchema.ThemePicked({
                        theme: "dark",
                      }),
                      variant: model.theme === "dark" ? "default" : "secondary",
                    }).children("Dark")
                  )
                ),
              h.div.class("flex flex-col gap-3").children(
                HuePicker(h, {
                  label: "Project colour",
                  name: "kit-hue",
                  onPicked: (hue) => GalleryMessageSchema.HuePicked({ hue }),
                  shapeOf: "K",
                  value: model.hue,
                }),
                RadioGroup(h, {
                  key: "kit-os",
                  onEmit: {
                    Picked: ({ value }) =>
                      isOs(value)
                        ? GalleryMessageSchema.OsPicked({ os: value })
                        : undefined,
                  },
                  props: {
                    items: Arr.map(oses, (value) => ({ value })),
                    name: "kit-os",
                    value: model.os,
                  },
                  view: (radioGroup) =>
                    RadioGroupRoot(h, radioGroup, {
                      orientation: "horizontal",
                    })
                      .attr("aria-label", "System look")
                      .children(
                        Arr.map(oses, (value) =>
                          RadioGroupLabel(h).children(
                            RadioGroupRadio(h, radioGroup, { value }).children(
                              RadioGroupIndicator(h, radioGroup, { value })
                            ),
                            osLabels[value]
                          )
                        )
                      ),
                })
              )
            ),
            h.div.class("flex min-w-0 flex-col gap-8 lg:flex-row").children(
              h.nav
                .attr("aria-label", "Kit sections")
                .class("flex shrink-0 flex-col gap-1 lg:w-52")
                .children(
                  Arr.map(sections, (section) =>
                    ButtonLink(h, {
                      href: `#${section.id}`,
                      size: "row",
                      variant: "option",
                    })
                      .attr(
                        "aria-current",
                        model.only === section.id ? "true" : undefined
                      )
                      .children(sectionLabels[section.id])
                  )
                ),
              h.main
                .id("main-content")
                .class("flex min-w-0 flex-1 flex-col gap-10")
                .children(
                  Arr.map(visible, (section) =>
                    h.section
                      .id(section.id)
                      .class("flex min-w-0 scroll-mt-6 flex-col gap-4")
                      .children(
                        SectionTitle(h, sectionLabels[section.id]),
                        section.render(h)
                      )
                  )
                )
            )
          )
      );
  },
});

export const Gallery = GalleryNoDeps.pipe(
  Component.provide([Device, Settings])
);
