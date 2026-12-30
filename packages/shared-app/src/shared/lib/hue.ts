import * as Hash from "effect/Hash";

const hueClasses = [
  "hue-green",
  "hue-blue",
  "hue-plum",
  "hue-honey",
  "hue-indigo",
  "hue-teal",
  "hue-violet",
  "hue-slate",
] as const;

export type HueClass = (typeof hueClasses)[number];

export const hueClassFor = (id: string): HueClass =>
  hueClasses[Math.abs(Hash.string(id)) % hueClasses.length] ?? "hue-green";
