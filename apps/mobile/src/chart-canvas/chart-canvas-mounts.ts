import type { MasonHost } from "@effect/ui-nativescript";
import {
  MeasureChartWidth,
  ReadChartColors,
  WheelScroll,
} from "@ns-effect-ui/shared";
import * as Effect from "effect/Effect";
import * as Str from "effect/String";

import { ChartCanvasView } from "./chart-canvas-view.ts";

type MountRunner = Exclude<
  NonNullable<MasonHost.MakeHostOptions["runsMounts"]>,
  boolean
>;

type RunnerParameters = Parameters<MountRunner>;

type HostMount = RunnerParameters[0];

type Send = RunnerParameters[1];

type Changes = RunnerParameters[2];

type MountArgs = HostMount["mount"]["args"];

interface RunnableMount {
  readonly args: MountArgs;
  readonly name: string;
  readonly run: (
    node: never,
    args: MountArgs,
    changes: Changes,
    send: Send
  ) => Effect.Effect<void>;
}

export const runsChartMounts: MountRunner = (
  hostMount: HostMount,
  send: Send,
  changes: Changes
) => {
  // SAFETY: host mounts carry their issued args and runner; the runner signature is the host boundary contract.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions -- issued mounts expose run at the host boundary
  const mount = hostMount.mount as unknown as RunnableMount;

  if (
    mount.name === "Canvas.Paint" &&
    hostMount.node instanceof ChartCanvasView
  ) {
    // SAFETY: Canvas.Paint only calls canvas members that ChartCanvasView.canvas implements for this facade.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the mount declares a DOM canvas node
    return mount.run(hostMount.node.canvas as never, mount.args, changes, send);
  }

  if (
    mount.name === MeasureChartWidth.name ||
    mount.name === ReadChartColors.name ||
    mount.name === WheelScroll.name ||
    Str.startsWith(mount.name, "@effect/ui-nativescript/")
  ) {
    // SAFETY: the mount was issued for this Mason node, which is the node its body receives.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the mount declares a DOM node type
    return mount.run(hostMount.node as never, mount.args, changes, send);
  }

  return Effect.void;
};
