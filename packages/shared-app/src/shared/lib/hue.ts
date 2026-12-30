import * as Hash from "effect/Hash";

const elsewhereHues = [
  "hue-blue",
  "hue-honey",
  "hue-indigo",
  "hue-plum",
  "hue-slate",
] as const;

export const ownHue = "hue-violet";

export const hueClasses = [ownHue, ...elsewhereHues] as const;

export type HueClass = (typeof hueClasses)[number];

export const hueClassFor = (workspace: {
  readonly roleKey: string | null;
  readonly tenantId: string | null;
}): HueClass => {
  if (
    workspace.tenantId === null ||
    workspace.roleKey === null ||
    workspace.roleKey === "chair"
  ) {
    return ownHue;
  }

  return (
    elsewhereHues[
      Math.abs(Hash.string(workspace.tenantId)) % elsewhereHues.length
    ] ?? ownHue
  );
};
