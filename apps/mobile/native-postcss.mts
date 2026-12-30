import { MasonPostcss } from "@effect/ui-nativescript/node";
import type { AcceptedPlugin, AtRule, Declaration, Plugin } from "postcss";

export const dropStartingStyle: Plugin = {
  Once(root) {
    root.walkAtRules("starting-style", (atRule) => {
      atRule.remove();
    });
  },
  postcssPlugin: "ns-drop-starting-style",
};

export const fractionPercentOpacity: Plugin = {
  Once(root) {
    root.walkDecls("opacity", (decl) => {
      const match = /^(?<value>[+-]?(?:\d+(?:\.\d+)?|\.\d+))%$/u.exec(
        decl.value.trim()
      );

      if (match?.groups !== undefined) {
        decl.value = String(Number(match.groups.value ?? "0") / 100);
      }
    });
  },
  postcssPlugin: "ns-fraction-percent-opacity",
};

export const dropAnimations: Plugin = {
  Once(root) {
    const animations: Declaration[] = [];

    root.walkDecls((decl) => {
      if (decl.prop.toLowerCase().startsWith("animation")) {
        animations.push(decl);
      }
    });

    for (const decl of animations) {
      decl.remove();
    }

    const keyframes: AtRule[] = [];

    root.walkAtRules(/keyframes/u, (atRule) => {
      keyframes.push(atRule);
    });

    for (const atRule of keyframes) {
      atRule.remove();
    }
  },
  postcssPlugin: "ns-drop-animations",
};

export const nativeCssPlugins = (projectRoot: string): AcceptedPlugin[] => [
  ...MasonPostcss.plugins({ projectRoot }),
  dropStartingStyle,
  fractionPercentOpacity,
  dropAnimations,
];
