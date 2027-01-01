import * as Effect from "effect/Effect";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import type { ExampleStep, PlayStep } from "./kit-page.ts";

const PlayStepSchema = Schema.Union([
  Schema.Struct({ click: Schema.String }),
  Schema.Struct({ fill: Schema.String, value: Schema.String }),
]);

const encodePlaySteps = (play: readonly PlayStep[]): string =>
  Effect.runSync(
    Schema.encodeEffect(Schema.fromJsonString(Schema.Array(PlayStepSchema)))(
      play
    )
  );

/** The specimen name that asks a frame for the page's cover. */
export const coverName = "cover";

/** Addresses into `kit.html`: a specimen of a page, or the app at a step. */
export const frameSrc = {
  specimen: (pageId: string, name: string): string =>
    `/kit.html?${new URLSearchParams({
      frame: "specimen",
      name,
      page: pageId,
    }).toString()}`,
  step: (step: ExampleStep): string => {
    const params = new URLSearchParams({
      frame: "app",
      path: step.path,
      scene: step.scene ?? "full",
      signedIn: step.signedIn === false ? "false" : "true",
    });

    if (step.play !== undefined) {
      params.set("play", encodePlaySteps(step.play));
    }

    return `/kit.html?${params.toString()}`;
  },
};

interface MeasurableNode {
  readonly addEventListener: (type: string, listener: () => void) => void;
  readonly clientWidth?: number | undefined;
  readonly getBoundingClientRect?:
    | (() => { readonly width: number })
    | undefined;
  readonly removeEventListener: (type: string, listener: () => void) => void;
}

const measureNodeWidth = (node: MeasurableNode): number => {
  if (node.getBoundingClientRect !== undefined) {
    const { width } = node.getBoundingClientRect();

    if (width > 0) {
      return width;
    }
  }

  if (node.clientWidth !== undefined && node.clientWidth > 0) {
    return node.clientWidth;
  }

  return 0;
};

const MeasureFrameWidth = Mount.makeStream(
  "MeasureKitFrameWidth",
  { args: {} },
  (node: MeasurableNode & Element, _args, changes) =>
    Stream.callback<number>((queue) =>
      Effect.gen(function* runMeasure() {
        let lastWidth = 0;
        let observer: ResizeObserver | undefined;

        const send = () => {
          const width = Math.round(measureNodeWidth(node));

          if (width > 0 && width !== lastWidth) {
            lastWidth = width;
            Queue.offerUnsafe(queue, width);
          }
        };

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            observer?.disconnect();
            node.removeEventListener("layoutChanged", send);
          })
        );
        yield* Effect.sync(() => {
          send();

          if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(send);
            observer.observe(node);
          }

          node.addEventListener("layoutChanged", send);
        });
        yield* Stream.runForEach(changes, () => Effect.void);
      })
    )
);

const ScaledFrameMessageSchema = UiSchema.TaggedEnum({
  Measured: { width: Schema.Finite },
});

const ScaledFrameModelSchema = Schema.Struct({
  width: Schema.Finite,
});

const ScaledFramePropsSchema = Schema.Struct({
  cropHeight: Schema.NullOr(Schema.Finite),
  fill: Schema.Boolean,
  innerHeight: Schema.Finite,
  innerWidth: Schema.Finite,
  interactive: Schema.Boolean,
  src: Schema.String,
  title: Schema.String,
});

const ScaledFrame = Html.component({
  message: ScaledFrameMessageSchema,
  model: ScaledFrameModelSchema,
  name: "KitScaledFrame",
  props: ScaledFramePropsSchema,
}).make({
  init: () => ({ width: 0 }),
  update: {
    Measured: ($, { width }) => $.evolve({ width }),
  },
  view: (h, model) => {
    const {
      cropHeight,
      fill,
      innerHeight,
      innerWidth,
      interactive,
      src,
      title,
    } = h.props;

    const scale = model.width > 0 ? Math.min(1, model.width / innerWidth) : 1;

    const scaledWidth = innerWidth * scale;
    const scaledHeight = innerHeight * scale;

    const height =
      cropHeight === null ? scaledHeight : Math.min(scaledHeight, cropHeight);

    const inner = h.div
      .class(
        fill
          ? "relative h-full w-full overflow-hidden"
          : "relative mx-auto overflow-hidden"
      )
      .style({ height: `${scaledHeight}px`, width: `${scaledWidth}px` })
      .children(
        h.iframe
          .class(
            interactive
              ? "absolute top-0 left-0 border-0 bg-background"
              : "pointer-events-none absolute top-0 left-0 border-0 bg-background"
          )
          .style({
            height: `${innerHeight}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            width: `${innerWidth}px`,
          })
          .attr("src", src)
          .attr("title", title)
          .attr("loading", interactive ? "eager" : "lazy")
          .attr("tabindex", interactive ? undefined : "-1")
          .attr("aria-hidden", interactive ? undefined : "true")
      );

    return h.div
      .class(
        fill
          ? "relative w-full min-w-0 overflow-hidden"
          : "relative w-full min-w-0 overflow-hidden"
      )
      .style({ height: `${height}px` })
      .onMount(
        MeasureFrameWidth({}).pipe(
          Mount.map((width) => ScaledFrameMessageSchema.Measured({ width }))
        )
      )
      .children(inner);
  },
});

export interface FrameOptions {
  readonly bezel?: boolean | undefined;
  readonly cropHeight?: number | undefined;
  readonly interactive?: boolean | undefined;
  readonly key: string;
  /** Height of the screen inside, when the whole device is not needed. */
  readonly screenHeight?: number | undefined;
  readonly src: string;
  readonly title: string;
}

const frameProps = (
  options: FrameOptions,
  innerWidth: number,
  innerHeight: number
) => ({
  cropHeight: options.cropHeight ?? null,
  fill: false,
  innerHeight: options.screenHeight ?? innerHeight,
  innerWidth,
  interactive: options.interactive ?? false,
  src: options.src,
  title: options.title,
});

/** A phone-sized frame: the app inside lays out at 390 x 844 and scales down to fit. */
export const PhoneFrame = <Msg>(h: Html.H<Msg>, options: FrameOptions) => {
  const frame = ScaledFrame(h, {
    key: options.key,
    props: { ...frameProps(options, 390, 844), fill: options.bezel === true },
  });

  return options.bezel === true
    ? h.div
        .class(
          "min-w-0 max-w-99 overflow-hidden rounded-[30px] border-3 border-foreground/70 bg-card"
        )
        .children(frame)
    : frame;
};

/** A desktop-sized frame: the app inside lays out at 1280 x 800 and scales down to fit. */
export const DesktopFrame = <Msg>(h: Html.H<Msg>, options: FrameOptions) =>
  ScaledFrame(h, {
    key: options.key,
    props: frameProps(options, 1280, 800),
  });
