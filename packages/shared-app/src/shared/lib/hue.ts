import * as Hash from "effect/Hash";

export const hueClasses = [
  "hue-indigo",
  "hue-blue",
  "hue-violet",
  "hue-plum",
  "hue-honey",
  "hue-slate",
] as const;

export type HueClass = (typeof hueClasses)[number];

export const hueClassFor = (id: string): HueClass =>
  hueClasses[Math.abs(Hash.string(id)) % hueClasses.length] ?? "hue-indigo";
