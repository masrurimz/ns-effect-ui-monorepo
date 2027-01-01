import { HuePicker } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import { PopoverPositioner } from "@ns-effect-ui/shared/ui/popover";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Subscription } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";

import { Segments } from "./segments.ts";

export const lookHues = [
  "blue",
  "honey",
  "indigo",
  "plum",
  "slate",
  "violet",
] as const;

export type Hue = (typeof lookHues)[number];

export const lookOses = [
  "system",
  "apple",
  "android",
  "windows",
  "linux",
] as const;

export type LookOs = (typeof lookOses)[number];

export const lookThemes = ["light", "dark", "system"] as const;

export type LookTheme = (typeof lookThemes)[number];

export const LookValueSchema = Schema.Struct({
  hue: Schema.Literals(lookHues),
  os: Schema.Literals(lookOses),
  theme: Schema.Literals(lookThemes),
});

const lookStorageKey = "kit-look";

const defaultLook: LookValue = { hue: "violet", os: "system", theme: "system" };

export const readLook = (): LookValue => {
  try {
    const stored = globalThis.localStorage.getItem(lookStorageKey);

    if (stored === null) {
      return defaultLook;
    }

    return Option.getOrElse(
      Schema.decodeOption(Schema.fromJsonString(LookValueSchema))(stored),
      () => defaultLook
    );
  } catch {
    return defaultLook;
  }
};

export const writeLook = (value: LookValue): void => {
  const encoded = Schema.encodeUnknownOption(
    Schema.fromJsonString(LookValueSchema)
  )(value);

  if (Option.isSome(encoded)) {
    try {
      globalThis.localStorage.setItem(lookStorageKey, encoded.value);
    } catch {
      void 0;
    }
  }
};

export const lookOsLabels: Readonly<Record<LookOs, string>> = {
  android: "Android",
  apple: "Apple",
  linux: "Linux",
  system: "System",
  windows: "Windows",
};

export const lookThemeLabels: Readonly<Record<LookTheme, string>> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

const resolvedOs = (os: LookOs): Exclude<LookOs, "system"> => {
  if (os !== "system") {
    return os;
  }

  const ua = globalThis.navigator.userAgent;

  if (Str.includes(ua, "Android")) {
    return "android";
  }

  if (Str.includes(ua, "Linux") && !Str.includes(ua, "Android")) {
    return "linux";
  }

  if (Str.includes(ua, "Windows")) {
    return "windows";
  }

  return "apple";
};

const applyLook = (look: LookValue, dark: boolean): void => {
  const root = document.documentElement;

  for (const hue of lookHues) {
    root.classList.toggle(`hue-${hue}`, hue === look.hue);
  }

  root.classList.toggle("dark", dark);
  root.dataset.os = resolvedOs(look.os);
};

const systemDark = Stream.suspend(() => {
  const query = globalThis.matchMedia("(prefers-color-scheme: dark)");

  return Stream.fromEventListener(query, "change").pipe(
    Stream.map(() => query.matches),
    Stream.prepend([query.matches])
  );
});

/** Keeps the page root on the picked look, and on the system's light or dark while that is picked. */
export const followLook = (look: LookValue) =>
  Subscription.make(
    `look-${look.hue}-${look.os}-${look.theme}`,
    systemDark.pipe(
      Stream.tap((dark) =>
        Effect.sync(() => {
          applyLook(
            look,
            look.theme === "system" ? dark : look.theme === "dark"
          );
        })
      ),
      Stream.drain
    )
  );

export interface LookValue {
  readonly hue: Hue;
  readonly os: LookOs;
  readonly theme: LookTheme;
}

export interface LookControlOptions<Msg> {
  readonly onPicked: (value: LookValue) => Msg;
  readonly value: LookValue;
}

const ignoreSettled = (): undefined => undefined;

export const LookPanel = <Msg>(
  h: Html.H<Msg>,
  options: LookControlOptions<Msg>
) => {
  const { onPicked, value } = options;

  return h.div.class("flex min-w-64 flex-col gap-4 p-3").children(
    HuePicker(h, {
      label: "Colour",
      name: "kit-look-hue",
      onPicked: (hue) => onPicked({ ...value, hue }),
      shapeOf: "K",
      value: value.hue,
    }),
    Segments(h, {
      fit: "full",
      items: lookOses,
      label: "System look",
      labelOf: (os) => lookOsLabels[os],
      name: "kit-look-os",
      onPicked: (os) => onPicked({ ...value, os }),
      value: value.os,
    }),
    Segments(h, {
      fit: "full",
      items: lookThemes,
      label: "Appearance",
      labelOf: (theme) => lookThemeLabels[theme],
      name: "kit-look-theme",
      onPicked: (theme) => onPicked({ ...value, theme }),
      value: value.theme,
    })
  );
};

export const LookControl = <Msg>(
  h: Html.H<Msg>,
  options: LookControlOptions<Msg> & {
    readonly onOpenChange: (open: boolean) => Msg;
    readonly open: boolean;
  }
) =>
  Popover(h, {
    key: "kit-look",
    onEmit: {
      RequestedClose: () => options.onOpenChange(false),
      RequestedOpen: () => options.onOpenChange(true),
      Settled: ignoreSettled,
    },
    props: {
      align: "end",
      open: options.open,
      side: "bottom",
      sideOffset: 8,
      topLayer: true,
    },
    view: (popover) =>
      h.div.children(
        popover
          .trigger({
            element: Button(h, { size: "pill-sm", variant: "surface" })
              .id("kit-look-trigger")
              .attr("aria-label", "Look")
              .attr("aria-expanded", options.open ? "true" : "false"),
          })
          .children(
            h.span
              .class("flex items-center gap-1.5 text-sm font-medium")
              .children(
                h.span
                  .class("size-2.5 shrink-0 rounded-full bg-brand")
                  .attr("aria-hidden", "true"),
                "Look"
              )
          ),
        popover
          .portal(h.div)
          ?.children(
            PopoverPositioner(h, popover).children(
              popover
                .popup(
                  h.div.class(
                    "relative flex w-88 origin-[var(--transform-origin)] flex-col rounded-xl bg-popover p-1.5 text-popover-foreground shadow-float transition-[opacity,scale] duration-fast ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[instant]:duration-0"
                  )
                )
                .attr("aria-label", "Look")
                .children(LookPanel(h, options))
            )
          )
      ),
  });
