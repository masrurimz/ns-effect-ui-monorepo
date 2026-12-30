import * as Arr from "effect/Array";
import * as Hash from "effect/Hash";
import type { Html } from "effect/ui/html";

import { cn } from "#lib/cn";
import type { HueClass } from "#lib/hue";

import { initialsFor } from "./shell/shell-types.ts";

const tileSizes = {
  lg: "size-11",
  md: "size-9 text-[12.5px]",
  sm: "size-7.5 text-[10.5px]",
  xs: "size-6.5 text-[9.5px]",
} as const;

const hueKinds: Readonly<Record<HueClass, string>> = {
  "hue-blue": "hue-blue",
  "hue-honey": "hue-honey",
  "hue-indigo": "hue-indigo",
  "hue-plum": "hue-plum",
  "hue-slate": "hue-slate",
  "hue-violet": "hue-violet",
};

export type TileSize = keyof typeof tileSizes;

const lobes = [
  { count: 6, depth: 0.1 },
  { count: 4, depth: 0.13 },
  { count: 8, depth: 0.065 },
  { count: 3, depth: 0.07 },
  { count: 12, depth: 0.04 },
  { count: 5, depth: 0.1 },
] as const;

const outlineSteps = 120;

const outlineOf = ({ count, depth }: (typeof lobes)[number]): string => {
  const points = Arr.makeBy(outlineSteps, (step) => {
    const angle = (step / outlineSteps) * 2 * Math.PI;
    const radius = (48 * (1 + depth * Math.cos(count * angle))) / (1 + depth);
    const x = 50 + radius * Math.sin(angle);
    const y = 50 - radius * Math.cos(angle);

    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });

  return `M${Arr.join(points, "L")}Z`;
};

const outlines = Arr.map(lobes, outlineOf);

const outlineFor = (name: string): string =>
  outlines[Math.abs(Hash.string(name)) % outlines.length] ?? outlines[0];

export interface WorkspaceShapeOptions {
  readonly hue?: HueClass | undefined;
  readonly name: string;
  readonly size?: TileSize | undefined;
}

export const WorkspaceShape = <Msg>(
  h: Html.H<Msg>,
  options: WorkspaceShapeOptions
) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      cn(
        "text-primary relative grid shrink-0 place-items-center font-bold",
        tileSizes[options.size ?? "md"],
        options.hue === undefined ? null : hueKinds[options.hue]
      )
    )
    .children(
      h
        .el("svg")
        .attrs({
          class: "absolute inset-0 size-full min-h-full min-w-full",
          fill: "currentColor",
          viewBox: "0 0 100 100",
        })
        .children(h.el("path").attrs({ d: outlineFor(options.name) }))
    );

export const WorkspaceTile = <Msg>(
  h: Html.H<Msg>,
  options: WorkspaceShapeOptions
) =>
  WorkspaceShape(h, options).children(
    h.span
      .class("relative text-primary-foreground")
      .children(initialsFor(options.name))
  );
