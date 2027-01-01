import { LucideIcon } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import { Card } from "@ns-effect-ui/shared/ui/card";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Check, Copy } from "lucide";

import { kitPages } from "./catalog.ts";
import { DesktopFrame, frameSrc, PhoneFrame } from "./device-frame.ts";
import { pageSource } from "./page-source.ts";
import { Segments } from "./segments.ts";
import { sourceOf } from "./source-of.ts";

const deviceKinds = ["phone", "desktop"] as const;

type DeviceKind = (typeof deviceKinds)[number];

const DeviceKindSchema = Schema.Literals(deviceKinds);

const deviceLabels: Readonly<Record<DeviceKind, string>> = {
  desktop: "Desktop",
  phone: "Phone",
};

const tabs = ["preview", "code"] as const;

type Tab = (typeof tabs)[number];

const TabSchema = Schema.Literals(tabs);

const tabLabels: Readonly<Record<Tab, string>> = {
  code: "Code",
  preview: "Preview",
};

const SpecimenCardMessageSchema = UiSchema.TaggedEnum({
  Copied: {},
  CopyFailed: {},
  CopyPressed: { code: Schema.String },
  DevicePicked: { device: DeviceKindSchema },
  SpecimenPicked: { name: Schema.String },
  TabPicked: { tab: TabSchema },
});

const SpecimenCardModelSchema = Schema.Struct({
  copied: Schema.Boolean,
  device: DeviceKindSchema,
  name: Schema.String,
  tab: TabSchema,
});

const CopyCode = Command.make(
  "CopyCode",
  { args: { code: Schema.String } },
  ({ code }) =>
    Effect.tryPromise(() => navigator.clipboard.writeText(code)).pipe(
      Effect.match({
        onFailure: () => SpecimenCardMessageSchema.CopyFailed(),
        onSuccess: () => SpecimenCardMessageSchema.Copied(),
      })
    )
);

const SpecimenCardComponent = Html.component({
  message: SpecimenCardMessageSchema,
  model: SpecimenCardModelSchema,
  name: "KitSpecimenCard",
  props: Schema.Struct({
    pageId: Schema.String,
    variant: Schema.Literals(["parts", "blocks"]),
  }),
}).make({
  init: ($) => {
    const page = Option.getOrUndefined(
      Arr.findFirst(kitPages, (candidate) => candidate.id === $.props.pageId)
    );

    const first =
      page !== undefined && "specimens" in page
        ? (page.specimens[0]?.name ?? "")
        : "";

    return { copied: false, device: "phone", name: first, tab: "preview" };
  },
  update: {
    Copied: ($) => $.evolve({ copied: true }),
    CopyFailed: ($) => $.evolve({ copied: false }),
    CopyPressed: ($, { code }) => $.run(CopyCode.make({ code })),
    DevicePicked: ($, { device }) => $.evolve({ device }),
    SpecimenPicked: ($, { name }) => $.evolve({ copied: false, name }),
    TabPicked: ($, { tab }) => $.evolve({ copied: false, tab }),
  },
  view: (h, model) => {
    const page = Option.getOrUndefined(
      Arr.findFirst(kitPages, (candidate) => candidate.id === h.props.pageId)
    );

    if (
      page === undefined ||
      page.level === "examples" ||
      page.level === "style"
    ) {
      return h.div
        .class("flex min-w-0 flex-col gap-3")
        .children(
          h.p
            .class("m-0 text-sm text-muted-foreground")
            .children("No specimens.")
        );
    }

    const selected = Option.getOrElse(
      Arr.findFirst(page.specimens, (specimen) => specimen.name === model.name),
      () => page.specimens[0]
    );

    if (selected === undefined) {
      return h.div
        .class("flex min-w-0 flex-col gap-3")
        .children(
          h.p
            .class("m-0 text-sm text-muted-foreground")
            .children("No specimens.")
        );
    }

    const code = sourceOf(pageSource(page), selected.name);

    const frames = (device: DeviceKind, single: boolean) =>
      h.figure
        .class(
          device === "phone"
            ? "m-0 flex min-w-0 flex-col gap-2 sm:w-72 sm:shrink-0"
            : "m-0 flex min-w-0 flex-1 flex-col gap-2"
        )
        .children(
          h.figcaption
            .class("text-sm font-semibold")
            .children(deviceLabels[device]),
          device === "phone"
            ? PhoneFrame(h, {
                bezel: true,
                key: single
                  ? `block-single-phone-${page.id}-${selected.name}`
                  : `block-phone-${page.id}-${selected.name}`,
                screenHeight: 640,
                src: frameSrc.specimen(page.id, selected.name),
                title: `${page.title} on a phone`,
              })
            : DesktopFrame(h, {
                key: single
                  ? `block-single-desktop-${page.id}-${selected.name}`
                  : `block-desktop-${page.id}-${selected.name}`,
                screenHeight: 640,
                src: frameSrc.specimen(page.id, selected.name),
                title: `${page.title} on desktop`,
              })
        );

    const preview =
      h.props.variant === "blocks"
        ? h.div.class("flex min-w-0 flex-col gap-4").children(
            h.div.class("flex min-w-0 flex-col gap-4 sm:hidden").children(
              Segments(h, {
                fit: "full",
                items: deviceKinds,
                label: "Device",
                labelOf: (device) => deviceLabels[device],
                name: `device-${page.id}`,
                onPicked: (device) =>
                  SpecimenCardMessageSchema.DevicePicked({ device }),
                value: model.device,
              }),
              frames(model.device, true)
            ),
            h.div
              .class("hidden min-w-0 flex-row items-start gap-4 sm:flex")
              .children(frames("phone", false), frames("desktop", false))
          )
        : h.div
            .class("flex min-w-0 flex-col gap-3")
            .children(
              selected.view(h),
              selected.note === undefined
                ? null
                : h.p
                    .class("m-0 text-sm text-muted-foreground")
                    .children(selected.note)
            );

    return Card(h, { size: "list" }).children(
      h.div
        .class(
          "flex min-w-0 flex-col gap-3 border-b border-border p-3 sm:flex-row sm:items-center sm:gap-3"
        )
        .children(
          h.div
            .class(
              "tab-scroll-fade min-w-0 flex-1 overflow-x-auto py-1 sm:py-0"
            )
            .children(
              Segments(h, {
                fit: "content",
                items: Arr.map(page.specimens, (specimen) => specimen.name),
                label: "Specimens",
                labelOf: (name) =>
                  Option.match(
                    Arr.findFirst(
                      page.specimens,
                      (specimen) => specimen.name === name
                    ),
                    { onNone: () => name, onSome: ({ title }) => title }
                  ),
                name: `specimen-tabs-${page.id}`,
                onPicked: (name) =>
                  SpecimenCardMessageSchema.SpecimenPicked({ name }),
                value: selected.name,
              })
            ),
          h.div.class("shrink-0").children(
            Segments(h, {
              fit: "content",
              items: tabs,
              label: "Preview or code",
              labelOf: (tab) => tabLabels[tab],
              name: `preview-code-${page.id}`,
              onPicked: (tab) => SpecimenCardMessageSchema.TabPicked({ tab }),
              value: model.tab,
            })
          )
        ),
      h.div.class("p-4 sm:p-5").children(
        model.tab === "code"
          ? h.div.class("flex min-w-0 flex-col gap-2").children(
              h.div.class("flex min-w-0 justify-end").children(
                Button(h, {
                  onPress: SpecimenCardMessageSchema.CopyPressed({ code }),
                  size: "sm",
                  variant: "outline",
                })
                  .attr("aria-label", `Copy code for ${selected.title}`)
                  .children(
                    LucideIcon(h, { icon: model.copied ? Check : Copy }),
                    model.copied ? "Copied" : "Copy"
                  )
              ),
              h.pre
                .class(
                  "m-0 max-h-96 min-w-0 overflow-auto whitespace-pre rounded-md bg-muted p-3 text-sm leading-relaxed"
                )
                .children(code === "" ? "No code for this specimen." : code)
            )
          : preview
      )
    );
  },
});

/** The one specimen card for a page: a module-level component, keyed by page id. */
export const SpecimenCard = <Msg>(
  h: Html.H<Msg>,
  pageId: string,
  variant: "parts" | "blocks" = "parts"
) =>
  SpecimenCardComponent(h, {
    key: `specimen-card-${pageId}`,
    props: { pageId, variant },
  });
