import * as Hash from "effect/Hash";

const ownHue = "hue-violet";

const otherHues = [
  "hue-blue",
  "hue-honey",
  "hue-indigo",
  "hue-plum",
  "hue-slate",
] as const;

export type HueClass = typeof ownHue | (typeof otherHues)[number];

/** The app's own workspace wears the app colour. Others hash over the remaining hues. */
export const hueClassFor = (id: string): HueClass =>
  id === ""
    ? ownHue
    : (otherHues[Math.abs(Hash.string(id)) % otherHues.length] ?? ownHue);
