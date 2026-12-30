import type { Hue } from "@ns-effect-ui/domain";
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

export const hueClassByHue: Readonly<Record<Hue, HueClass>> = {
  blue: "hue-blue",
  honey: "hue-honey",
  indigo: "hue-indigo",
  plum: "hue-plum",
  slate: "hue-slate",
  violet: "hue-violet",
};

export const hueClassFor = (workspace: {
  readonly hue?: Hue | null | undefined;
  readonly roleKey: string | null;
  readonly tenantId: string | null;
}): HueClass => {
  if (workspace.hue !== null && workspace.hue !== undefined) {
    return hueClassByHue[workspace.hue];
  }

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

export const projectHue = (project: {
  readonly hue: Hue | null;
  readonly id: string;
}): HueClass =>
  hueClassFor({ hue: project.hue, roleKey: "member", tenantId: project.id });
