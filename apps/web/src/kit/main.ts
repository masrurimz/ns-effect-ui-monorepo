import "../main.css";
import { Haptics, layerWeb } from "@effect/ui-nativescript/Platform";
import {
  FocusById,
  Insets,
  keyboardLayerWeb,
  Preferences,
  TriggerHaptic,
  UpdatePreferences,
  Viewport,
} from "@ns-effect-ui/shared";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Record_ from "effect/Record";
import * as Schema from "effect/Schema";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter, Html } from "effect/ui/html";

import { mountSampleApp } from "./app-frame.ts";
import { kitPages } from "./catalog.ts";
import { coverName } from "./device-frame.ts";
import { runPlaySteps } from "./frame-play.ts";
import { syncFrameRootAttrs } from "./frame.ts";
import { Gallery } from "./gallery.ts";
import type { KitPage, KitView, PlayStep } from "./kit-page.ts";
import { KitRoute } from "./kit-routes.ts";

const hapticsLayer = TriggerHaptic.layer.pipe(
  Layer.provideMerge(Layer.merge(Haptics.layerWeb, Preferences.layerMemory))
);

const KitLayer = Layer.mergeAll(
  Viewport.layerWeb,
  keyboardLayerWeb,
  Insets.layerWeb,
  Preferences.layerMemory,
  hapticsLayer,
  layerWeb,
  FocusById.layer
);

const GalleryLayer = KitLayer.pipe(
  Layer.provideMerge(
    Layer.provide(UpdatePreferences.layer, Preferences.layerMemory)
  )
);

const FrameQuerySchema = Schema.Struct({
  frame: Schema.Literals(["app", "specimen"]),
  name: Schema.optional(Schema.String),
  page: Schema.optional(Schema.String),
  path: Schema.optional(Schema.String),
  play: Schema.optional(Schema.String),
  scene: Schema.optional(
    Schema.Literals(["empty", "error", "forbidden", "full", "loading"])
  ),
  signedIn: Schema.optional(Schema.Literals(["false", "true"])),
});

type FrameQuery = typeof FrameQuerySchema.Type;

const parseFrameQuery = (search: string): FrameQuery | null => {
  const params = new URLSearchParams(search);

  if (!params.has("frame")) {
    return null;
  }

  const entries: [string, string][] = [];

  for (const [key, value] of params.entries()) {
    entries.push([key, value]);
  }

  const exit = Effect.runSyncExit(
    Schema.decodeUnknownEffect(FrameQuerySchema)(Record_.fromEntries(entries))
  );

  return Exit.match(exit, {
    onFailure: () => null,
    onSuccess: (value) => value,
  });
};

const findPage = (id: string): KitPage | undefined =>
  Option.getOrUndefined(Arr.findFirst(kitPages, (page) => page.id === id));

const specimenView = (page: KitPage, name: string): KitView | undefined => {
  if (page.level !== "parts" && page.level !== "blocks") {
    return undefined;
  }

  if (name === coverName) {
    return page.cover;
  }

  return Option.getOrUndefined(
    Arr.findFirst(page.specimens, (specimen) => specimen.name === name)
  )?.view;
};

const PlayStepSchema = Schema.Union([
  Schema.Struct({ click: Schema.String }),
  Schema.Struct({ fill: Schema.String, value: Schema.String }),
]);

const parsePlaySteps = (raw: string): readonly PlayStep[] =>
  Exit.match(
    Effect.runSyncExit(
      Schema.decodeEffect(Schema.fromJsonString(Schema.Array(PlayStepSchema)))(
        raw
      )
    ),
    {
      onFailure: () => [],
      onSuccess: (value) => value,
    }
  );

const launchAppFrame = (query: FrameQuery, element: Element) => {
  const mount = mountSampleApp(element, {
    path: query.path ?? "/",
    scene: query.scene ?? "full",
    signedIn: query.signedIn !== "false",
  });

  return Effect.gen(function* launchApp() {
    syncFrameRootAttrs();

    const fiber = yield* Effect.forkChild(
      Layer.launch(mount).pipe(Effect.provide(GalleryLayer))
    );

    if (query.play !== undefined) {
      yield* runPlaySteps(parsePlaySteps(query.play)).pipe(
        Effect.catchTag("PlayTargetNotFoundError", () => Effect.void)
      );
    }

    return yield* Fiber.join(fiber);
  });
};

const SpecimenShell = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "KitSpecimenShell",
  props: Schema.Struct({
    pageId: Schema.String,
    specimen: Schema.String,
  }),
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const page = findPage(h.props.pageId);

    const kitView =
      page === undefined ? undefined : specimenView(page, h.props.specimen);

    if (kitView === undefined) {
      return h.p
        .class("m-0 text-sm text-muted-foreground")
        .children("This specimen could not be shown.");
    }

    return h.div
      .class(
        "flex min-h-screen flex-col gap-6 bg-background px-4 py-6 text-foreground sm:px-6"
      )
      .children(kitView(h));
  },
});

const showFrameMessage = (
  element: Element,
  message: string
): Effect.Effect<never> => {
  const note = document.createElement("p");

  note.className = "m-0 text-sm text-muted-foreground";
  note.textContent = message;
  element.append(note);

  return Effect.never;
};

const launchSpecimenFrame = (query: FrameQuery, element: Element) => {
  syncFrameRootAttrs();

  const page = query.page === undefined ? undefined : findPage(query.page);

  const view =
    page === undefined || query.name === undefined
      ? undefined
      : specimenView(page, query.name);

  if (page === undefined) {
    return showFrameMessage(element, `No kit page ${query.page ?? ""} exists.`);
  }

  if (view === undefined || query.name === undefined) {
    return showFrameMessage(
      element,
      `No specimen ${query.name ?? ""} on ${page.id}.`
    );
  }

  return BrowserHost.mount(
    SpecimenShell,
    { pageId: page.id, specimen: query.name },
    element
  ).pipe(Layer.provide(KitLayer), Layer.launch);
};

const launchGallery = (element: Element) =>
  BrowserHost.mount(Gallery, Router.props(KitRoute), element).pipe(
    Layer.provide(KitLayer),
    Layer.provide(BrowserRouter.layer({ routes: KitRoute })),
    Layer.launch
  );

const appElement = document.querySelector("#app");

const query = parseFrameQuery(location.search);

const mainProgram = (element: Element) => {
  if (query === null) {
    return launchGallery(element);
  }

  if (query.frame === "app") {
    return launchAppFrame(query, element);
  }

  return launchSpecimenFrame(query, element);
};

const Main =
  appElement === null
    ? Effect.die(new Error("Missing #app element"))
    : mainProgram(appElement).pipe(Effect.provide(GalleryLayer));

Effect.runFork(Main);
